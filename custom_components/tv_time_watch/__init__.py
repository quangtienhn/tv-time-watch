"""TV Time Watch: one admin panel and one paired TV per Home Assistant installation."""

import asyncio
import logging
import ssl
from dataclasses import dataclass, field
from datetime import UTC, datetime
from http.client import HTTPException
from pathlib import Path

import probatio as vol
from aiohttp import web
from homeassistant.components import frontend
from homeassistant.components.http import KEY_HASS_USER, HomeAssistantView
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.const import CONF_HOST, Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import (
    ConfigEntryError,
    ConfigEntryNotReady,
    HomeAssistantError,
    Unauthorized,
)
from homeassistant.helpers import device_registry
from homeassistant.helpers.event import async_track_state_change_event

from .cache import ConfigCache
from .client import Client, PairingError, address, valid_command
from .const import (
    CONF_POLL_INTERVAL,
    CONF_POWER_ENTITY,
    CONF_SIDEBAR,
    DEFAULT_POLL_INTERVAL,
    DOMAIN,
    MODULE,
    NAME,
    PANEL,
    VERSION,
)
from .entity import power_observation
from .pairing import connect, offline_client
from .wallpaper import MAX_BYTES, validate_image

_LOGGER = logging.getLogger(__name__)
PLATFORMS = [Platform.SENSOR, Platform.BINARY_SENSOR]
CONFIG_SCHEMA = vol.Schema(
    {vol.Optional(DOMAIN): {vol.Required(CONF_HOST): str}}, extra=vol.ALLOW_EXTRA
)


@dataclass(slots=True)
class Runtime:
    client: Client
    module: bytes
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    panel: object | None = None
    data: dict | None = None
    listeners: set = field(default_factory=set)
    timer: asyncio.TimerHandle | None = None
    interval: int = DEFAULT_POLL_INTERVAL
    updated: float = 0
    reads: int = 0
    scan: asyncio.Future | None = None
    uploading: bool = False
    cache: ConfigCache | None = None
    hass: HomeAssistant | None = None
    power_entity: str | None = None
    power_unsubscribe: object | None = None
    checked: float | None = None
    checked_at: str | None = None
    connection_state: str = "unknown"
    connection_reason: str = "not_checked"
    connection_lifetime: int = DEFAULT_POLL_INTERVAL

    def connection(self, hass, state, reason):
        self.hass = hass
        self.checked, self.checked_at = hass.loop.time(), datetime.now(UTC).isoformat()
        self.connection_state, self.connection_reason = state, reason
        self.connection_lifetime = self.interval

    @property
    def monitor(self):
        age = max(0, int((self.hass.loop.time() - self.checked) * 1000)) if self.checked is not None and self.hass else None
        state, reason = self.connection_state, self.connection_reason
        if state == "connected" and (age is None or age >= self.connection_lifetime * 1000):
            state, reason = "unknown", "expired"
        return {"state": state, "reason": reason, "checked_at": self.checked_at, "age_ms": age,
                "valid_for_ms": self.connection_lifetime * 1000}

    @property
    def tv(self):
        return power_observation(self.hass, self.power_entity)

    def notify(self):
        for listener in tuple(self.listeners):
            listener()

    def stop_power(self):
        if self.power_unsubscribe:
            self.power_unsubscribe()
            self.power_unsubscribe = None

    def watch_power(self, hass, routes, entity_id):
        self.stop_power()
        self.hass, self.power_entity = hass, entity_id

        @callback
        def update(_event):
            if routes.active is self:
                self.notify()  # No monitor request, policy mutation or polling deadline change.

        if entity_id:
            self.power_unsubscribe = async_track_state_change_event(hass, [entity_id], update)
        self.notify()

    @property
    def snapshot(self):
        return self.data if self.data is not None else self.cache.snapshot if self.cache else None

    def response(self):
        snapshot = self.snapshot
        if snapshot is None:
            return 503, {"error": "offline", "ha_monitor": self.monitor}
        online = self.data is not None and self.monitor["state"] == "connected"
        return 200, {**snapshot, "ha_tv": self.tv, "ha_monitor": self.monitor,
                     **({"ha_cache": self.cache.metadata(online)} if self.cache else {})}

    def publish(self, hass, routes, data):
        if routes.active is not self:
            return
        self.data = data
        self.updated = hass.loop.time()
        self.schedule(hass, routes)
        self.notify()

    def schedule(self, hass, routes):
        """A single deadline for the entry, including when no dashboard is open."""
        if self.timer:
            self.timer.cancel()

        def due():
            hass.async_create_task(self.poll(hass, routes, timer))

        self.timer = timer = hass.loop.call_at(self.updated + self.interval, due)

    async def poll(self, hass, routes, timer):
        async with self.lock:
            # A read, command or options change may have superseded this tick
            # while it was waiting for the same lock as the HTTP view.
            if routes.active is self and self.timer is timer:
                await self.exchange(hass, routes)

    async def network(self, hass, command=None, image=None):
        observation = None
        try:
            if image is None:
                code, data = await hass.async_add_executor_job(self.client.request, command)
            else:
                code, data = await hass.async_add_executor_job(self.client.wallpaper, command, image)
        except ssl.SSLError:
            observation = ("disconnected", "tls_error")
            code, data = 503, {"error": "offline"}
        except TimeoutError:
            observation = ("disconnected", "timeout")
            code, data = 503, {"error": "offline"}
        except (OSError, HTTPException):
            observation = ("disconnected", "transport_error")
            code, data = 503, {"error": "offline"}
        except (ValueError, RecursionError):
            observation = ("unavailable", "invalid_response")
            code, data = 503, {"error": "offline"}
        if observation is not None:
            self.connection(hass, *observation)
        elif code == 200:
            self.connection(hass, "connected", "validated_response")
        elif command is None or code >= 500:
            self.connection(hass, "unavailable", "http_error")
        return code, data

    async def sync_pending(self, hass, routes):
        if not self.cache or not self.data or not self.data.get("version") or self.data.get("protocol") != 3:
            return
        for key in tuple(self.cache.pending):
            item = self.cache.pending[key]
            # GET equality is not a write ACK. An interrupted write stays unknown
            # across reads/restarts until an administrator explicitly resolves it.
            if item["phase"] in ("sending", "uncertain"):
                continue
            if self.data.get(key) != item["base"]:
                if item["phase"] != "conflict":
                    await self.cache.mark(key, "conflict")
                continue
            if item["phase"] != "queued" or not self.data.get("ready") or self.data.get("lock_reason") == "recovery":
                continue
            # Persist BEFORE sending. Restart or a lost response cannot blindly replay.
            await self.cache.mark(key, "sending")
            command = {name: self.data[name] for name in ("protocol", "instance", "version")}
            command.update(op="configure", value={key: item["value"]})
            code, data = await self.network(hass, command)
            if routes.active is not self:
                return  # Durable 'sending' is reconciled by a future authenticated GET.
            if code == 200:
                await self.cache.record(data)
                self.publish(hass, routes, data)
            acknowledged = (code == 200 and data.get("protocol") == 3
                            and data.get("instance") == command["instance"]
                            and data.get("version", 0) > command["version"]
                            and data.get(key) == item["value"])
            if not acknowledged:
                unknown = code == 200 or code >= 500
                await self.cache.mark(key, "uncertain" if unknown else "failed")
                if unknown:
                    self.publish(hass, routes, None)
                    break
                continue
            await self.cache.mark(key, remove=True)

    async def exchange(self, hass, routes, command=None, image=None, *, synchronize=True):
        if command is not None and (self.data is None or (self.cache and self.cache.pending)):
            return 409, {"error": "pending_or_offline"}
        code, data = await self.network(hass, command, image)
        if command is None:
            self.reads += 1
        if routes.active is not self:
            return code, data
        if code == 200 and self.cache:
            try:
                await self.cache.record(data)
            except (OSError, ValueError):
                self.publish(hass, routes, None)
                return 503, {"error": "cache_storage"}
        if command is None or code == 200 or code >= 500:
            self.publish(hass, routes, data if code == 200 else None)
        if code == 200 and command is None and synchronize:
            try:
                await self.sync_pending(hass, routes)
            except OSError:
                self.publish(hass, routes, None)
                return 503, {"error": "cache_storage"}
            if self.data is not None:
                return 200, self.data
        return code, data


@dataclass(slots=True)
class Routes:
    """HA's HTTP router outlives config entries. Retain no unloaded client."""

    active: Runtime | None = None


class ModuleView(HomeAssistantView):
    # ES module imports do not send HA's bearer token. This route returns only
    # the static JS asset, never configuration, credentials or status.
    url = MODULE
    name = "tv_time_watch:module"
    requires_auth = False

    def __init__(self, routes):
        self.routes = routes

    async def get(self, request):
        if (runtime := self.routes.active) is None:
            raise web.HTTPNotFound
        return web.Response(body=runtime.module, content_type="text/javascript", charset="utf-8",
                            headers={"Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"})


class TVTimeWatchView(HomeAssistantView):
    url = "/api/tv_time_watch"
    name = "api:tv_time_watch"
    requires_auth = True

    def __init__(self, hass, routes):
        self.hass = hass
        self.routes = routes

    async def get(self, request):
        return await self._call(request, False)

    async def post(self, request):
        return await self._call(request, True)

    async def _call(self, request, write):
        if not request[KEY_HASS_USER].is_admin:
            return self.json({"error": "denied"}, status_code=403)
        if (runtime := self.routes.active) is None:
            raise web.HTTPNotFound
        automatic = not write and request.query.get("poll") == "1"
        reads = runtime.reads
        body = None
        if write:
            if (request.content_type != "application/json" or request.headers.get("Content-Encoding")
                    or not 0 < (request.content_length or 0) <= 4096):
                return self.json({"error": "invalid"}, status_code=400)
            try:
                body = await request.json()
            except (LookupError, ValueError, RecursionError, web.HTTPBadRequest):
                return self.json({"error": "invalid"}, status_code=400)
            if not valid_command(body):
                return self.json({"error": "invalid"}, status_code=400)
        # Fail queued requests across unload/reload. Never replay a write.
        async with runtime.lock:
            if self.routes.active is not runtime:
                raise web.HTTPNotFound
            if write and (runtime.data is None or (runtime.cache and runtime.cache.pending)):
                return self.json({"error": "pending_or_offline"}, status_code=409)
            # Automatic panel updates share the coordinator's latest sample.
            # Plain GET always reads the TV or joins a GET already in flight.
            if not write and (reads != runtime.reads or
                              (automatic and self.hass.loop.time() < runtime.timer.when())):
                code, data = (200, runtime.data) if runtime.data is not None else (503, {"error": "offline"})
            else:
                if write:
                    code, data = await runtime.exchange(self.hass, self.routes)
                    if code == 200:
                        code, data = await runtime.exchange(self.hass, self.routes, body)
                else:
                    code, data = await runtime.exchange(self.hass, self.routes)
            if self.routes.active is not runtime or not request[KEY_HASS_USER].is_admin:
                raise web.HTTPNotFound
            if not write:
                code, data = runtime.response()
            if automatic and code == 200:
                # HA-only timing; never send these fields back to the monitor.
                age = max(0, self.hass.loop.time() - runtime.updated) if runtime.data is not None else 0
                data = {**data, "poll_interval": runtime.interval, "sample_age_ms": int(age * 1000)}
            if code == 200:
                data = {**data, "ha_tv": runtime.tv, "ha_monitor": runtime.monitor}
            return self.json(data, status_code=code, headers={"Cache-Control": "no-store"})


class ConfigView(HomeAssistantView):
    """HA-only intents. Never accepts a monitor op, PIN, allowance or raw command."""

    url = "/api/tv_time_watch/config"
    name = "api:tv_time_watch:config"
    requires_auth = True

    def __init__(self, hass, routes):
        self.hass, self.routes = hass, routes

    async def post(self, request):
        if not request[KEY_HASS_USER].is_admin:
            raise web.HTTPForbidden
        runtime = self.routes.active
        if not runtime or not runtime.cache:
            raise web.HTTPConflict
        if (request.content_type != "application/json" or request.headers.get("Content-Encoding")
                or request.query_string or not 0 < (request.content_length or 0) <= 8192):
            raise web.HTTPBadRequest
        try:
            body = await request.json()
            if not isinstance(body, dict) or type(body.get("revision")) is not int:
                raise ValueError("invalid")
            async with runtime.lock:
                if self.routes.active is not runtime or not request[KEY_HASS_USER].is_admin:
                    raise web.HTTPNotFound
                if set(body) == {"revision", "changes"}:
                    await runtime.cache.stage(body["changes"], body["revision"])
                    # Offline saving never sends a write, or requires TV availability.
                    if runtime.data is not None:
                        await runtime.exchange(self.hass, self.routes)
                elif set(body) == {"revision", "field", "choice"}:
                    code, fresh = await runtime.exchange(self.hass, self.routes, synchronize=False)
                    if code != 200:
                        raise ValueError("offline")
                    await runtime.cache.resolve(body["field"], body["choice"], body["revision"], fresh)
                    await runtime.sync_pending(self.hass, self.routes)
                else:
                    raise ValueError("invalid")
                for listener in tuple(runtime.listeners):
                    listener()
                code, result = runtime.response()
                return self.json(result, status_code=202 if runtime.cache.pending else code,
                                 headers={"Cache-Control": "no-store"})
        except (ValueError, TypeError, RecursionError, KeyError):
            return self.json({"error": "config_conflict_or_invalid"}, status_code=409)
        except OSError:
            return self.json({"error": "cache_storage"}, status_code=503)


class AppsView(HomeAssistantView):
    url = "/api/tv_time_watch/apps"
    name = "api:tv_time_watch:apps"
    requires_auth = True

    def __init__(self, hass, routes):
        self.hass, self.routes = hass, routes

    async def get(self, request):
        if not request[KEY_HASS_USER].is_admin:
            raise web.HTTPForbidden
        if request.query_string or request.can_read_body:
            raise web.HTTPBadRequest
        if (runtime := self.routes.active) is None:
            raise web.HTTPNotFound
        state = runtime.data or {}
        if runtime.data is None or not state.get("ready") or state.get("capabilities", {}).get("appCatalog") != 1:
            raise web.HTTPConflict
        # The catalog is optional, never hold the command queue while scanning.
        if runtime.scan is None or runtime.scan.done():
            runtime.scan = self.hass.async_add_executor_job(runtime.client.apps)
        try:
            code, data = await asyncio.shield(runtime.scan)
        except (OSError, HTTPException, ValueError, RecursionError):
            code, data = 503, {"error": "unavailable"}
        if self.routes.active is not runtime or not request[KEY_HASS_USER].is_admin:
            raise web.HTTPNotFound
        if code == 200 and (not runtime.data or not runtime.data.get("ready") or
                            data["instance"] != state["instance"] or data["instance"] != runtime.data["instance"]):
            raise web.HTTPConflict
        return self.json(data, status_code=code, headers={"Cache-Control": "no-store"})


class WallpaperView(HomeAssistantView):
    url = "/api/tv_time_watch/wallpaper"
    name = "api:tv_time_watch:wallpaper"
    requires_auth = True

    def __init__(self, hass, routes):
        self.hass, self.routes = hass, routes

    async def post(self, request):
        if not request[KEY_HASS_USER].is_admin:
            raise web.HTTPForbidden
        if (runtime := self.routes.active) is None:
            raise web.HTTPNotFound
        if runtime.uploading:
            raise web.HTTPTooManyRequests
        size = request.content_length
        remove = request.headers.get("X-TV-Action") == "remove"
        if (request.query_string or request.headers.get("Content-Encoding") or request.content_type != "application/octet-stream"
                or size is None or size > MAX_BYTES or (size == 0) != remove
                or request.headers.get("X-TV-Action") not in ("remove", "upload")):
            raise web.HTTPBadRequest
        state = runtime.data or {}
        if not state.get("version") or state.get("protocol") != 3 or any(
            request.headers.get("X-TV-" + key) != str(state[key]) for key in ("protocol", "instance", "version")
        ):
            raise web.HTTPConflict
        runtime.uploading = True
        try:
            async with asyncio.timeout(20):
                raw = b"" if remove else await request.content.readexactly(size)
            if not remove and not await self.hass.async_add_executor_job(validate_image, raw):
                raise web.HTTPBadRequest
            async with runtime.lock:
                if self.routes.active is not runtime or not request[KEY_HASS_USER].is_admin:
                    raise web.HTTPNotFound
                code, data = await runtime.exchange(self.hass, self.routes, state, raw)
                if self.routes.active is not runtime:
                    raise web.HTTPNotFound
                if code == 200:
                    data = {**data, "ha_tv": runtime.tv, "ha_monitor": runtime.monitor}
                return self.json(data, status_code=code, headers={"Cache-Control": "no-store"})
        except (TimeoutError, asyncio.IncompleteReadError):
            raise web.HTTPBadRequest from None
        finally:
            runtime.uploading = False


def _register_services(hass, routes):
    async def service(call):
        # Only explicit admin contexts. An anonymous event or automation must
        # not gain the authority of the administrator who installed the entry.
        user_id = call.context.user_id
        user = await hass.auth.async_get_user(user_id) if user_id else None
        if user is None or not user.is_active or not user.is_admin:
            raise Unauthorized
        runtime = routes.active
        if runtime is None:
            raise HomeAssistantError("TV Time Watch is offline")
        async with runtime.lock:
            if routes.active is not runtime:
                raise HomeAssistantError("TV Time Watch was reloaded")
            code, state = await runtime.exchange(hass, routes)
            if code != 200 or routes.active is not runtime:
                raise HomeAssistantError("Cannot read the TV")
            if state.get("protocol") != 3 or not state.get("version"):
                raise HomeAssistantError("Check monitor 1.3.0 and recovery status")
            command = {key: state[key] for key in ("protocol", "instance", "version")}
            command["op"] = call.service
            if call.service == "grant":
                command["value"] = call.data["minutes"] * 60
            elif call.service == "parent_free":
                command["value"] = call.data["minutes"]
            code, _ = await runtime.exchange(hass, routes, command)
            if code != 200 or routes.active is not runtime:
                raise HomeAssistantError("Command unconfirmed. Read TV status before retrying")

    def minutes(v):
        if type(v) is not int or not 1 <= v <= 1440:
            raise vol.Invalid("Expected whole minutes")
        return v

    for op in ("lock", "unlock", "grant", "new_session", "parent_free", "reset_day"):
        schema = {}
        if op == "grant":
            schema = {vol.Required("minutes"): minutes}
        elif op == "parent_free":
            schema = {vol.Optional("minutes", default=120): vol.Any(
                vol.All(minutes, vol.In((30, 60, 120, 180))),
                vol.All(vol.In(("30", "60", "120", "180")), vol.Coerce(int)),
            )}
        hass.services.async_register(DOMAIN, op, service, schema=vol.Schema(schema))


@callback
def _panel(hass, entry, runtime):
    visible = entry.options.get(CONF_SIDEBAR, True) is True
    existing = hass.data.get(frontend.DATA_PANELS, {}).get(PANEL)
    if existing is not None and existing is not runtime.panel:
        raise ConfigEntryError(f"{NAME} panel URL already in use")
    # panel_custom's wrapper does not expose show_in_sidebar or atomic updates.
    # Use the frontend registration API with its custom-panel configuration.
    frontend.async_register_built_in_panel(
        hass, "custom", frontend_url_path=PANEL,
        sidebar_title=NAME if visible else None, sidebar_icon="mdi:television",
        show_in_sidebar=visible, sidebar_default_visible=visible, require_admin=True,
        update=existing is not None,
        config={"_panel_custom": {
            "name": "tv-time-watch-panel", "module_url": f"{MODULE}?v={VERSION}",
            "embed_iframe": False, "trust_external": False, "handle_safe_area": False,
        }},
    )
    runtime.panel = hass.data[frontend.DATA_PANELS][PANEL]


@callback
def _register_device(hass, entry):
    """Register the paired TV once; the Marketplace service device is separate."""
    return device_registry.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, entry.unique_id or DOMAIN)},
        name=NAME,
        manufacturer="LG",
        model="LG TV (webOS)",
        configuration_url=f"homeassistant://config/integrations/integration/{DOMAIN}",
    )


async def _options_changed(hass, entry):
    routes = hass.data[DOMAIN]
    runtime = getattr(entry, "runtime_data", None)
    if not runtime or routes.active is not runtime:
        return
    if runtime.client.host != entry.data[CONF_HOST]:
        hass.config_entries.async_schedule_reload(entry.entry_id)
    else:
        interval = entry.options.get(CONF_POLL_INTERVAL, DEFAULT_POLL_INTERVAL)
        if runtime.interval != interval:
            runtime.interval = interval
            runtime.schedule(hass, routes)
        if runtime.power_entity != entry.options.get(CONF_POWER_ENTITY):
            runtime.watch_power(hass, routes, entry.options.get(CONF_POWER_ENTITY))
        _panel(hass, entry, runtime)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Keep a single inert dispatcher, including when YAML and UI coexist."""
    if DOMAIN not in hass.data:
        routes = Routes()
        hass.http.register_view(TVTimeWatchView(hass, routes))
        hass.http.register_view(ConfigView(hass, routes))
        hass.http.register_view(AppsView(hass, routes))
        hass.http.register_view(WallpaperView(hass, routes))
        hass.http.register_view(ModuleView(routes))
        _register_services(hass, routes)
        hass.data[DOMAIN] = routes
    if DOMAIN in config:
        _LOGGER.warning("TV Time Watch: legacy YAML detected. The config entry takes precedence. "
                        "Remove the YAML block only after verifying the entry and panel")
        if not hass.config_entries.async_entries(DOMAIN):
            hass.async_create_task(hass.config_entries.flow.async_init(
                DOMAIN, context={"source": SOURCE_IMPORT}, data=config[DOMAIN]
            ))
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry[Runtime]) -> bool:
    routes = hass.data[DOMAIN]
    if routes.active or frontend.async_panel_exists(hass, PANEL):
        raise ConfigEntryError(f"{NAME} already active or panel URL in use")
    try:
        host = address(entry.data[CONF_HOST])
        disconnected = False
        try:
            client = await hass.async_add_executor_job(connect, host, hass.config.path(DOMAIN))
        except PairingError as err:
            if str(err) != "cannot_connect":
                raise
            client = await hass.async_add_executor_job(offline_client, host, hass.config.path(DOMAIN))
            disconnected = True
        cache = None
        if getattr(client, "binding", None):
            cache = ConfigCache(hass, entry.entry_id, client.binding, host)
            await cache.load()
        if disconnected and (not cache or not cache.snapshot):
            raise PairingError("cannot_connect")
        module = await hass.async_add_executor_job(Path(__file__).with_name("panel.js").read_bytes)
    except (KeyError, ValueError):
        raise ConfigEntryError(f"{NAME} requires a private IPv4 address") from None
    except OSError:
        raise ConfigEntryError(f"{NAME} panel.js unavailable; check the installation") from None
    except PairingError as err:
        raise ConfigEntryNotReady(translation_domain=DOMAIN, translation_key=str(err)) from None
    if routes.active:
        raise ConfigEntryError(f"{NAME} already active")
    runtime = Runtime(client, module, cache=cache, interval=entry.options.get(CONF_POLL_INTERVAL, DEFAULT_POLL_INTERVAL))
    _register_device(hass, entry)
    _panel(hass, entry, runtime)
    entry.runtime_data = routes.active = runtime
    runtime.watch_power(hass, routes, entry.options.get(CONF_POWER_ENTITY))
    runtime.connection(hass, "connected" if client.latest else "disconnected",
                       "validated_setup" if client.latest else "startup_offline")
    if cache and client.latest:
        await cache.record(client.latest)
    runtime.publish(hass, routes, client.latest)
    try:
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    except BaseException:
        runtime.stop_power()
        routes.active = None
        runtime.timer.cancel()
        frontend.async_remove_panel(hass, PANEL)
        raise
    entry.async_on_unload(entry.add_update_listener(_options_changed))
    entry.async_on_unload(runtime.stop_power)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry[Runtime]) -> bool:
    runtime = entry.runtime_data
    routes = hass.data[DOMAIN]
    if routes.active is not runtime:
        return False
    routes.active = None
    runtime.timer.cancel()
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        routes.active = runtime
        runtime.schedule(hass, routes)
        return False
    if hass.data.get(frontend.DATA_PANELS, {}).get(PANEL) is runtime.panel:
        frontend.async_remove_panel(hass, PANEL)
    runtime.stop_power()
    # Each HTTPS connection closes in finally. Drain any in-flight operation
    # before HA discards runtime_data and runs the registered listener cleanup.
    async with runtime.lock:
        runtime.panel = None
    return True
