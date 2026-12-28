"""TV Time Watch: one admin panel and one paired TV per Home Assistant installation."""

import asyncio
import logging
from dataclasses import dataclass, field
from http.client import HTTPException
from pathlib import Path

import probatio as vol
from aiohttp import web
from homeassistant.components import frontend
from homeassistant.components.http import KEY_HASS_USER, HomeAssistantView
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.const import CONF_HOST
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryError, ConfigEntryNotReady
from homeassistant.helpers import device_registry

from .client import Client, PairingError, address, valid_command
from .const import CONF_SIDEBAR, DOMAIN, MODULE, NAME, PANEL, VERSION
from .pairing import connect

_LOGGER = logging.getLogger(__name__)
CONFIG_SCHEMA = vol.Schema(
    {vol.Optional(DOMAIN): {vol.Required(CONF_HOST): str}}, extra=vol.ALLOW_EXTRA
)


@dataclass(slots=True)
class Runtime:
    client: Client
    module: bytes
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    panel: object | None = None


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
            try:
                code, data = await self.hass.async_add_executor_job(runtime.client.request, body)
            except (OSError, HTTPException, ValueError, RecursionError):
                code, data = 503, {"error": "offline"}
            if self.routes.active is not runtime:
                raise web.HTTPNotFound
            return self.json(data, status_code=code, headers={"Cache-Control": "no-store"})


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
    runtime = getattr(entry, "runtime_data", None)
    if not runtime or hass.data[DOMAIN].active is not runtime:
        return
    if runtime.client.host != entry.data[CONF_HOST]:
        hass.config_entries.async_schedule_reload(entry.entry_id)
    else:
        _panel(hass, entry, runtime)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Keep a single inert dispatcher, including when YAML and UI coexist."""
    if DOMAIN not in hass.data:
        routes = Routes()
        hass.http.register_view(TVTimeWatchView(hass, routes))
        hass.http.register_view(ModuleView(routes))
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
        client = await hass.async_add_executor_job(connect, host, hass.config.path(DOMAIN))
        module = await hass.async_add_executor_job(Path(__file__).with_name("panel.js").read_bytes)
    except (KeyError, ValueError):
        raise ConfigEntryError(f"{NAME} requires a private IPv4 address") from None
    except OSError:
        raise ConfigEntryError(f"{NAME} panel.js unavailable; check the installation") from None
    except PairingError as err:
        raise ConfigEntryNotReady(translation_domain=DOMAIN, translation_key=str(err)) from None
    if routes.active:
        raise ConfigEntryError(f"{NAME} already active")
    runtime = Runtime(client, module)
    _register_device(hass, entry)
    _panel(hass, entry, runtime)
    entry.runtime_data = routes.active = runtime
    entry.async_on_unload(entry.add_update_listener(_options_changed))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry[Runtime]) -> bool:
    runtime = entry.runtime_data
    routes = hass.data[DOMAIN]
    if routes.active is not runtime:
        return False
    routes.active = None
    if hass.data.get(frontend.DATA_PANELS, {}).get(PANEL) is runtime.panel:
        frontend.async_remove_panel(hass, PANEL)
    # Each HTTPS connection closes in finally. Drain any in-flight operation
    # before HA discards runtime_data and runs the registered listener cleanup.
    async with runtime.lock:
        runtime.panel = None
    return True
