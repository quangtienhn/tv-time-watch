"""HA-only TV power provenance, observations, options and durable-cache restart."""
import asyncio
import json
import ssl
from contextlib import AsyncExitStack
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch

from aiohttp.test_utils import TestClient, TestServer
from core import TEMP, core, headers, integration
from flows import sample
from homeassistant.helpers import entity_registry

from custom_components.tv_time_watch import pairing
from custom_components.tv_time_watch.cache import valid_changes
from custom_components.tv_time_watch.client import PairingError, _status, valid_command
from custom_components.tv_time_watch.const import CONF_POWER_ENTITY, DOMAIN
from custom_components.tv_time_watch.entity import power_observation, valid_power_entity

HOST = "192.168.50.42"
POWER = "binary_sensor.fixture_tv_power"
APP = "org.example.player"
checks = []


def check(ok, label):
    if not ok:
        raise AssertionError(label)
    checks.append(label)
    print("OK", label, flush=True)


def snapshot():
    return _status({**sample(), "protocol": 3, "apps": [{"id": APP, "name": "Fixture player", "track": True}],
        "foreground": APP, "selectable": True, "tracking": True,
        "daily_quota_weekday_seconds": 3600, "daily_quota_weekend_seconds": 4200,
        "session_limit_weekday_seconds": 1800, "session_limit_weekend_seconds": 2400,
        "sleep_enabled": False, "sleep_start": "21:00", "sleep_end": "07:00", "session_gap_minutes": 5,
        "bonus_options": [5, 10, 15], "parent_free": False, "paired": True, "sleep_active": False,
        "weekend": False, "free_remaining_seconds": 0, "parent_free_until": 0, "warnings": 0})


class Client:
    def __init__(self, lab, host, *, online):
        self.lab, self.host, self.binding = lab, host, "fixture-public-identity"
        self.latest = deepcopy(lab.state) if online else None

    def request(self, command=None):
        assert command is None, "power observations must never send a monitor write"
        self.lab.reads += 1
        if getattr(self.lab, "error", None):
            raise self.lab.error
        if not self.lab.online:
            raise ConnectionRefusedError
        self.latest = deepcopy(self.lab.state)
        return 200, self.latest


async def main():
    lab = SimpleNamespace(state=snapshot(), online=True, reads=0)

    def connect(host, _directory):
        assert host == HOST
        if not lab.online:
            raise PairingError("cannot_connect")
        return Client(lab, host, online=True)

    def offline(host, _directory):
        assert host == HOST
        return Client(lab, host, online=False)

    folder = TEMP / "tv-state-core"
    saved_usage = {k: lab.state[k] for k in ("used_seconds_today", "session_used_seconds", "extra_seconds", "version")}
    entry_id = None
    with patch.object(pairing, "connect", connect), patch.object(integration, "connect", connect), patch.object(integration, "offline_client", offline):
        for cycle in range(2):
            async with core(folder) as hass, AsyncExitStack() as stack:
                await integration.async_setup(hass, {})
                http = await stack.enter_async_context(TestClient(TestServer(hass.http.app, host="127.0.0.1")))
                admin = await headers(hass, True)
                if cycle:
                    hass.states.async_set(POWER, "off", {"device_class": "power", "restored": True})
                    entry = hass.config_entries.async_get_entry(entry_id)
                    assert await hass.config_entries.async_setup(entry_id)
                else:
                    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
                    entry = (await hass.config_entries.flow.async_configure(flow["flow_id"], {"host": HOST}))["result"]
                    entry_id = entry.entry_id
                    await hass.async_block_till_done()
                runtime = entry.runtime_data

                async def read(*, automatic=False, _http=http, _admin=admin):
                    async with _http.get("/api/tv_time_watch" + ("?poll=1" if automatic else ""), headers=_admin) as response:
                        assert response.status == 200
                        return await response.json()

                async def options(values, _hass=hass, _entry=entry):
                    flow = await _hass.config_entries.options.async_init(_entry.entry_id)
                    result = await _hass.config_entries.options.async_configure(flow["flow_id"], values)
                    await _hass.async_block_till_done()
                    return result

                entities = entity_registry.async_entries_for_config_entry(entity_registry.async_get(hass), entry_id)

                def entity(key, _hass=hass, _entities=entities, _entry_id=entry_id):
                    item = next(e for e in _entities if e.unique_id == _entry_id + "_" + key)
                    return _hass.states.get(item.entity_id)

                if cycle:
                    restored = await read()
                    check(restored["ha_monitor"]["state"] == "disconnected",
                          "restart never restores successful Monitor connectivity from durable cache")
                    check(restored["ha_tv"]["power"] == "unknown" and restored["ha_tv"]["reason"] == "restored"
                          and restored["ha_cache"]["stale"] and entity("foreground").state == "unavailable",
                          "HA restart: cached app and restored OFF cannot become live power or a running app")
                    check(runtime.cache.snapshot["foreground"] == "org.example.new_player" and "ha_tv" not in runtime.cache.snapshot
                          and restored["foreground"] == "org.example.new_player",
                          "restart retains last-known diagnostic app, never persists HA power evidence in monitor cache")
                    hass.states.async_set(POWER, "off", {"device_class": "power"})
                    await hass.async_block_till_done()
                    confirmed = await read()
                    check(confirmed["ha_tv"]["power"] == "off" and not confirmed["ha_cache"]["online"]
                          and confirmed["remaining_seconds"] == lab.state["remaining_seconds"],
                          "fresh selected power OFF is independent of disconnected monitor and preserves cached quota")
                    reads = lab.reads
                    assert (await options({"clear_power_sensor": True}))["type"] == "create_entry"
                    check(CONF_POWER_ENTITY not in entry.options and runtime.power_unsubscribe is None
                          and runtime.tv["power"] == "unknown" and lab.reads == reads,
                          "explicitly removing power source unsubscribes and returns unknown without monitor I/O")
                    assert await hass.config_entries.async_unload(entry_id)
                    continue

                first = await read()
                check(first["ha_monitor"]["state"] == "connected" and first["ha_tv"]["power"] == "unknown",
                      "validated Monitor GET is connected without a power sensor")
                stamp, reads = first["ha_monitor"]["checked_at"], lab.reads
                shared = await read(automatic=True)
                check(shared["ha_monitor"]["checked_at"] == stamp and lab.reads == reads,
                      "shared coordinator sample never invents a new network-check timestamp")
                runtime.checked -= runtime.connection_lifetime + 1
                expired = await read(automatic=True)
                check(expired["ha_monitor"]["state"] == "unknown" and expired["ha_cache"]["stale"]
                      and expired["ha_monitor"]["checked_at"] == stamp and lab.reads == reads,
                      "expired successful sample is unverified, not current connectivity or a new GET")
                await read()
                check(first["ha_tv"]["power"] == "unknown" and first["ha_tv"]["reason"] == "not_configured"
                      and not entity("foreground").attributes["foreground_current"],
                      "no source: enabled, ready, tracking and foreground never prove TV ON or OFF")
                for attrs in ({"ready": False, "degraded": True, "tracking": False, "foreground": None, "selectable": False},
                              {"enabled": False}, {"foreground": None, "selectable": False}):
                    lab.state = _status({**snapshot(), **attrs})
                    observation = await read()
                    assert observation["ha_tv"]["power"] == "unknown" and observation["ha_monitor"]["state"] == "connected"
                check(True, "degraded, no foreground and disabled management cannot fabricate OFF")
                lab.state = snapshot()
                await read()
                hass.states.async_set("binary_sensor.fixture_ping", "off", {"device_class": "connectivity"})
                rejected = await options({CONF_POWER_ENTITY: "binary_sensor.fixture_ping"})
                check(rejected["errors"] == {CONF_POWER_ENTITY: "invalid_power_sensor"} and runtime.power_entity is None,
                      "options reject a connectivity sensor rather than treating lost network as OFF")
                media = "media_player.lg_webos_tv_65qned80sra_playing"
                hass.states.async_set(media, "off")
                check(valid_power_entity(hass, media)
                      and power_observation(hass, media)["power"] == "off"
                      and power_observation(hass, media)["evidence"] == "configured_media_player",
                      "explicit media_player OFF is verified power evidence, not a connectivity guess")
                assert (await options({CONF_POWER_ENTITY: media}))["type"] == "create_entry"
                media_off = await read(automatic=True)
                check(media_off["ha_tv"]["power"] == "off" and media_off["ha_tv"]["media_state"] == "off"
                      and entity("foreground").state == "unavailable",
                      "selected media_player OFF hides current app without deleting the Monitor snapshot")
                lab.state = snapshot()
                await read()
                for state_name, app_id, current in (
                        ("playing", APP, True), ("playing", None, False),
                        ("paused", APP, True), ("idle", None, False),
                        ("on", APP, True), ("buffering", "org.other.player", False)):
                    attrs = {"app_id": app_id} if app_id else {}
                    hass.states.async_set(media, state_name, attrs)
                    await hass.async_block_till_done()
                    observed = await read(automatic=True)
                    assert observed["ha_tv"]["power"] == "on" and observed["ha_tv"]["media_state"] == state_name \
                        and observed["ha_tv"]["app_id"] == app_id \
                        and entity("foreground").attributes["foreground_current"] is current, (state_name, app_id)
                check(True, "media_player activity states prove power; only a matching app_id proves the current app")
                for state_name, attrs in (("unavailable", {}), ("unknown", {}), ("off", {"restored": True})):
                    hass.states.async_set(media, state_name, attrs)
                    await hass.async_block_till_done()
                    assert (await read(automatic=True))["ha_tv"]["power"] == "unknown"
                check(True, "unavailable, unknown or restored media_player states remain unverified")
                hass.states.async_set(media, "off")
                hass.states.async_set(POWER, "on", {"device_class": "power"})
                reads, deadline = lab.reads, runtime.timer.when()
                assert (await options({CONF_POWER_ENTITY: POWER}))["type"] == "create_entry"
                active = await read(automatic=True)
                check(active["ha_tv"]["power"] == "on" and active["ha_tv"]["source"] == POWER
                      and active["foreground"] == APP and entity("foreground").attributes["foreground_current"]
                      and lab.reads == reads and runtime.timer.when() == deadline,
                      "explicit verified ON plus live monitor foreground is current; no extra poll or deadline reset")
                cached = deepcopy(runtime.cache.state)
                hass.states.async_set(POWER, "off", {"device_class": "power"})
                await hass.async_block_till_done()
                off = await read(automatic=True)
                check(off["ha_tv"]["power"] == "off" and off["foreground"] == APP
                      and entity("foreground").state == entity("tracking").state == "unavailable"
                      and runtime.cache.state == cached and lab.reads == reads,
                      "OFF with old app: hide active foreground/counting projections without deleting snapshot or I/O")
                check(all(off[k] == v for k, v in saved_usage.items()) and entity("remaining_seconds").state != "unavailable",
                      "power-only changes preserve quota, session/day usage, bonus, version and policy projections")
                check(off["ha_monitor"]["state"] == "connected" and off["ha_tv"]["power"] == "off",
                      "Monitor reachable plus power OFF stays connected, not a combined boolean")
                for error, reason in ((TimeoutError(), "timeout"), (ssl.SSLError(), "tls_error"),
                                      (ValueError(), "invalid_response")):
                    lab.error = error
                    failure = await read()
                    check(failure["ha_monitor"]["reason"] == reason and failure["ha_monitor"]["state"] != "connected"
                          and failure["ha_tv"]["power"] == "off" and failure["ha_cache"]["stale"],
                          "failed API evidence is explicit and independent of power: " + reason)
                lab.error = None
                check((await read())["ha_monitor"]["state"] == "connected", "fresh GET reconnects after transport/TLS/validation failures")
                lab.state = _status({**snapshot(), "foreground": None, "selectable": False, "tracking": False})
                empty = await read()
                check(empty["ha_tv"]["power"] == "off" and empty["foreground"] is None,
                      "OFF with no last app returns a valid status")
                lab.state = _status({**snapshot(), "foreground": "org.example.new_player", "selectable": True})
                hass.states.async_set(POWER, "on", {"device_class": "power"})
                fresh = await read()
                check(fresh["ha_tv"]["power"] == "on" and entity("foreground").state == "org.example.new_player"
                      and entity("foreground").attributes["foreground_current"],
                      "OFF to ON refreshes actual foreground after the monitor confirms its new app")
                lab.online = False
                disconnected = await read()
                check(not disconnected["ha_cache"]["online"] and disconnected["ha_tv"]["power"] == "on"
                      and disconnected["ha_monitor"]["state"] == "disconnected"
                      and entity("foreground").state == "unavailable" and disconnected["foreground"] == "org.example.new_player",
                      "monitor timeout is disconnected, not OFF; last app survives only as diagnostic data")
                for state, attributes in (("unavailable", {}), ("unknown", {}), ("off", {"restored": True})):
                    hass.states.async_set(POWER, state, {"device_class": "power", **attributes})
                    await hass.async_block_till_done()
                    assert (await read())["ha_tv"]["power"] == "unknown"
                check(True, "unavailable, unknown or restored power values cannot claim ON/OFF")
                forged = {"power": "off", "ha_tv": {"power": "off"}}
                check(_status({**snapshot(), **forged}) == snapshot()
                      and not valid_changes({CONF_POWER_ENTITY: POWER})
                      and not valid_changes({CONF_POWER_ENTITY: media})
                      and not valid_command({"op": "configure", "protocol": 3, "instance": "a"*24, "version": 7,
                                             "value": {CONF_POWER_ENTITY: POWER}}),
                      "HA power metadata is neither trusted from monitor payload nor queued/sent as configuration")
                disk = json.loads((folder / ".storage" / f"{DOMAIN}.{entry_id}.cache").read_text(encoding="utf-8"))
                check("ha_tv" not in json.dumps(disk) and "ha_monitor" not in json.dumps(disk),
                      "durable cache never contains replayable power or connectivity evidence")
                assert await hass.config_entries.async_unload(entry_id)
                check(runtime.power_unsubscribe is None, "unload removes the power state subscription")
    print("PASS", len(checks))


if __name__ == "__main__":
    asyncio.run(main())
