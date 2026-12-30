"""Offline state/config regression: real HA Core, persistence and loopback mTLS."""

import asyncio
import json
import sys
from contextlib import AsyncExitStack
from http.client import HTTPSConnection
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests"))

from aiohttp.test_utils import TestClient, TestServer
from certificates import issue
from core import core, headers, integration
from ha_runtime import TEMP, Bridge, client_module, require
from homeassistant.helpers import entity_registry

from custom_components.tv_time_watch.cache import ConfigCache
from custom_components.tv_time_watch.const import DOMAIN

HOST = "192.168.50.42"
URL = "/api/tv_time_watch"


async def exercise(bridge, wire):
    folder = TEMP / "offline-core"
    profile = folder / DOMAIN
    profile.mkdir(parents=True, mode=0o700)
    for p in (TEMP/"ha").iterdir():
        (profile/p.name).write_bytes(p.read_bytes())
        (profile/p.name).chmod(0o600)
    originals = {p.name:p.read_bytes() for p in profile.iterdir()}
    entry_id = None
    for cycle in range(3):
        async with core(folder) as hass, AsyncExitStack() as stack:
            await integration.async_setup(hass, {})
            http = await stack.enter_async_context(TestClient(TestServer(hass.http.app, host="127.0.0.1")))
            if not cycle:
                flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source":"user"})
                entry = (await hass.config_entries.flow.async_configure(flow["flow_id"], {"host":HOST}))["result"]
                entry_id = entry.entry_id
                await hass.async_block_till_done()
            else:
                entry = hass.config_entries.async_get_entry(entry_id)
                assert await hass.config_entries.async_setup(entry_id)
            runtime = entry.runtime_data
            admin, member = await headers(hass, True), await headers(hass, False)

            async def read(_http=http, _admin=admin):
                async with _http.get(URL, headers=_admin) as response:
                    assert response.status == 200
                    return await response.json()

            async def config(*, _runtime=runtime, _http=http, _admin=admin, **body):
                body.setdefault("revision", _runtime.cache.state["revision"])
                async with _http.post(URL+"/config", headers=_admin, json=body) as response:
                    return response.status, await response.json()

            entities = entity_registry.async_entries_for_config_entry(entity_registry.async_get(hass), entry_id)

            def state(key, _entities=entities, _entry_id=entry_id):
                e = next(e for e in _entities if e.unique_id == _entry_id+"_"+key)
                return hass.states.get(e.entity_id)

            if not cycle:
                await bridge.send("player")
                fresh = await read()
                require(runtime.cache.snapshot and fresh["ha_cache"]["online"], "authenticated sample is persisted without credentials")
                await bridge.send("offline")
                offline = await read()
                require(not offline["ha_cache"]["online"] and offline["ha_cache"]["stale"] and offline["ha_cache"]["source"] == "cache"
                        and offline["ha_cache"]["updated_at"] == fresh["ha_cache"]["updated_at"]
                        and offline["session_remaining_seconds"] == fresh["session_remaining_seconds"]
                        and state("foreground").state == state("tracking").state == "unavailable"
                        and offline["foreground"] == runtime.cache.snapshot["foreground"] == fresh["foreground"]
                        and state("remaining_seconds").attributes["last_known"],
                        "offline UI/entities retain timestamped last-known policy and app, not live data")
                before = list(wire)
                apps = [{"id":"youtube.leanback.v4", "name":"YouTube", "track":True},
                        {"id":"org.example.player", "name":"Phim", "track":True}]
                status, result = await config(changes={"daily_quota_weekend_seconds":4800, "apps":apps})
                require(status == 202 and list(wire) == before and len(result["ha_cache"]["pending"]) == 2
                        and result["daily_quota_weekend_seconds"] != 4800,
                        "offline quota/app changes persist separately without a TV request or overwriting last-known")
                for invalid in ({"op":"unlock"}, {"changes":{"used_seconds_today":0}}, {"changes":{"pin":"forbidden"}},
                                {"changes":{"extra_seconds":600}}, {"changes":{"parent_free":True}}):
                    assert (await config(**invalid))[0] == 409
                async with http.post(URL+"/config", headers=member, json={"revision":0,"changes":{"enabled":True}}) as response:
                    assert response.status == 403
                require(list(wire) == before, "unsafe queue fields/commands and non-admin config are rejected before network access")
                assert await hass.config_entries.async_unload(entry_id)
                continue

            require(runtime.data is None and len(runtime.cache.pending) == 2 and state("remaining_seconds").attributes["last_known"],
                    "new HA Core starts offline from durable cache and retains pending intent")
            await bridge.send("online")
            before = len([x for x in wire if x[0] == "POST"])
            if cycle == 2:
                unknown = await read()
                require(all(p["phase"] == "uncertain" for p in unknown["ha_cache"]["pending"].values())
                        and unknown["message"] == "TV nhận nhưng ACK mất"
                        and len([x for x in wire if x[0] == "POST"]) == before,
                        "HA restart converts durable sending to unknown and never treats GET equality as a write ACK")
                await config(field="background", choice="tv")
                await config(field="message", choice="ha")
                require(not runtime.cache.pending and len([x for x in wire if x[0] == "POST"]) == before,
                        "explicit administrator resolution can accept observed TV state without replay")
                await bridge.send("offline")
                await read()
                count = len([x for x in wire if x[0] == "POST"])
                actions = [{"op":op} for op in ("lock", "unlock", "new_session", "reset_day", "reset_bonus", "stop_parent_free")]
                actions += [{"op":"grant", "value":60}, {"op":"parent_free", "value":30},
                            {"op":"reset_pin", "value":{"salt":"a"*32,"digest":"b"*64}},
                            {"op":"confirm_date", "value":"2026-12-30"}]
                for action in actions:
                    async with http.post(URL, headers=admin, json={**action, "protocol":3,
                            "instance":runtime.cache.snapshot["instance"], "version":runtime.cache.snapshot["version"]}) as response:
                        assert response.status == 409
                    assert (await config(**action))[0] == 409
                await bridge.send("online")
                await read()
                require(not runtime.cache.pending and len([x for x in wire if x[0] == "POST"]) == count,
                        "bonus/reset/unlock/new-session/free/PIN/usage actions are never queued or replayed on reconnect")
                require(originals == {p.name:p.read_bytes() for p in profile.iterdir()},
                        "pairing files remain byte-identical after cache, HA restart and synchronization")
                other = ConfigCache(hass, entry_id, "other-public-identity", HOST)
                await other.load()
                require(other.snapshot is None and not other.pending, "cache and pending changes are scoped to pairing identity")
                assert await hass.config_entries.async_unload(entry_id)
                continue
            synced = await read()
            require(synced["ha_cache"]["online"] and not synced["ha_cache"]["stale"] and synced["ha_cache"]["source"] == "monitor"
                    and not synced["ha_cache"]["pending"] and synced["daily_quota_weekend_seconds"] == 4800
                    and len(synced["apps"]) == 2 and len([x for x in wire if x[0] == "POST"]) == before+2,
                    "reconnect GET applies two field patches in order and clears only confirmed intents")
            require(synced["ha_cache"]["sync"] == "synced" and not state("remaining_seconds").attributes["last_known"],
                    "successful reconciliation returns entities to live state")
            await bridge.send("offline")
            await read()
            await config(changes={"message":"HA muốn đổi", "show_remaining":False})
            await bridge.send("configure", value={"message":"TV đã đổi", "background":"ocean"})
            await bridge.send("online")
            conflict = await read()
            require(conflict["message"] == "TV đã đổi" and conflict["background"] == "ocean"
                    and conflict["ha_cache"]["pending"]["message"]["phase"] == "conflict"
                    and conflict["show_remaining"] is False and "show_remaining" not in conflict["ha_cache"]["pending"],
                    "same-field TV edit conflicts without blocking independent pending fields or overwriting TV background")
            await config(field="message", choice="tv")
            after = await read()
            require(after["message"] == "TV đã đổi" and after["show_remaining"] is False and not after["ha_cache"]["pending"],
                    "per-field TV resolution preserves other pending HA fields")
            await bridge.send("offline")
            await read()
            await config(changes={"message":"Cùng giá trị ở hai nơi"})
            await bridge.send("configure", value={"message":"Cùng giá trị ở hai nơi"})
            await bridge.send("online")
            same = await read()
            require(same["ha_cache"]["pending"]["message"]["phase"] == "conflict",
                    "TV and HA changing the same field to an equal value still requires explicit conflict resolution")
            await config(field="message", choice="tv")
            original = runtime.client.request
            fail = [True]

            def fail_once(command=None, _fail=fail, _original=original):
                if command and _fail[0]:
                    _fail[0] = False
                    raise TimeoutError("test lost write")
                return _original(command)

            with patch.object(runtime.client, "request", fail_once):
                status, result = await config(changes={"message":"Lưu sau lỗi"})
            require(status == 202 and result["ha_cache"]["pending"]["message"]["phase"] == "uncertain",
                    "failed/ambiguous write retains durable pending instead of claiming synced")
            before = len([x for x in wire if x[0] == "POST"])
            for _ in range(3):
                await read()
            require(len([x for x in wire if x[0] == "POST"]) == before and runtime.cache.pending,
                    "repeated reconnect reads do not replay an uncertain write")
            await config(field="message", choice="retry")
            require(not runtime.cache.pending and runtime.data["message"] == "Lưu sau lỗi", "explicit retry reads first and confirms exact field")
            ambiguous = [True]

            def lose_ack(command=None, _ambiguous=ambiguous, _original=original):
                result = _original(command)
                if command and _ambiguous[0]:
                    _ambiguous[0] = False
                    raise TimeoutError("test lost ACK")
                return result

            with patch.object(runtime.client, "request", lose_ack):
                await config(changes={"message":"TV nhận nhưng ACK mất"})
            before = len([x for x in wire if x[0] == "POST"])
            for _ in range(3):
                await read()
            require(runtime.cache.pending["message"]["phase"] == "uncertain"
                    and len([x for x in wire if x[0] == "POST"]) == before,
                    "lost ACK stays unknown despite matching GET; no implicit clear or blind replay")
            await runtime.cache.stage({"background":"night"}, runtime.cache.state["revision"])
            await runtime.cache.mark("background", "sending")  # Crash window: persisted before any write.
            await bridge.send("offline")
            await read()
            assert await hass.config_entries.async_unload(entry_id)
    stored = list((folder/".storage").glob("tv_time_watch.*.cache"))
    require(len(stored) == 1 and "ha.key" not in stored[0].read_text() and json.loads(stored[0].read_text()),
            "private HA Store persists only typed public snapshot and declarative fields")


async def main():
    issue(TEMP, "127.0.0.1")
    bridge, wire = Bridge(), []

    class Connection(HTTPSConnection):
        def request(self, method, path, *args, **kwargs):
            wire.append((method, path))
            return super().request(method, path, *args, **kwargs)

    def loopback(client):
        assert client.host == HOST
        return Connection("127.0.0.1", bridge.port, context=client.context, timeout=5)

    await bridge.start()
    try:
        with patch.object(client_module.Client, "_connection", loopback):
            await exercise(bridge, wire)
    finally:
        await bridge.stop()


if __name__ == "__main__":
    asyncio.run(main())
