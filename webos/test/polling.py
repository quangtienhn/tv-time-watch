"""Focused HA polling test: actual Core, HTTP, mTLS and simulated webOS, loopback only."""

import asyncio
import sys
from contextlib import AsyncExitStack
from http.client import HTTPSConnection
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests"))

import probatio as vol
from aiohttp.test_utils import TestClient, TestServer
from certificates import issue
from core import core, headers, integration
from ha_runtime import TEMP, Bridge, client_module, require
from homeassistant.helpers import entity_registry

from custom_components.tv_time_watch.const import (
    CONF_POLL_INTERVAL,
    CONF_SIDEBAR,
    DOMAIN,
)

HOST = "192.168.50.42"
URL = "/api/tv_time_watch"


async def exercise(bridge, requests):
    folder = TEMP / "core"
    profile = folder / DOMAIN
    profile.mkdir(mode=0o700, parents=True)
    for file in (TEMP / "ha").iterdir():
        target = profile / file.name
        target.write_bytes(file.read_bytes())
        target.chmod(0o600)

    async with core(folder) as hass, AsyncExitStack() as stack:
        await integration.async_setup(hass, {})
        http = await stack.enter_async_context(TestClient(TestServer(hass.http.app, host="127.0.0.1")))
        routes, ce = hass.data[DOMAIN], hass.config_entries
        flow = await ce.flow.async_init(DOMAIN, context={"source": "user"})
        entry = (await ce.flow.async_configure(flow["flow_id"], {"host": HOST}))["result"]
        await hass.async_block_till_done()
        runtime = routes.active
        require(runtime.interval == 20 and runtime.timer.when() == runtime.updated + 20
                and dict(entry.options) == {CONF_SIDEBAR: True}, "old entry defaults to one 20 s deadline")
        entities = entity_registry.async_entries_for_config_entry(entity_registry.async_get(hass), entry.entry_id)

        def sensor(name):
            entity = next(e for e in entities if e.unique_id == entry.entry_id + "_" + name)
            return hass.states.get(entity.entity_id)

        admin = await headers(hass, True)
        member = await headers(hass, False)

        async def get(automatic=True, status=200):
            async with http.get(URL + ("?poll=1" if automatic else ""), headers=admin) as response:
                assert response.status == status and response.headers["Cache-Control"] == "no-store"
                data = await response.json()
                data.pop("ha_cache", None)  # Metadata assertions live in offline.py.
                data.pop("ha_tv", None)  # HA-only power evidence is verified in tests/tv_state.py.
                data.pop("ha_monitor", None)  # Network provenance is verified in tests/tv_state.py.
                return data

        async def due(*, natural=False):
            # Observe one real 20 s cycle. Advance only this entry's deadline for
            # the remaining cases, always using Core's actual timer callback.
            seen = asyncio.Event()
            runtime.listeners.add(seen.set)
            previous = runtime.timer
            if not natural:
                runtime.updated = hass.loop.time() - runtime.interval
                runtime.schedule(hass, routes)
            try:
                await asyncio.wait_for(seen.wait(), runtime.interval + 9 if natural else 9)
            finally:
                runtime.listeners.discard(seen.set)
            assert previous.cancelled() and not runtime.timer.cancelled()

        before = len(requests)
        initial = runtime.data.copy()
        panels = await asyncio.gather(get(), get(), get())
        require(len(requests) == before and all(p["poll_interval"] == 20 and 0 <= p["sample_age_ms"] < 20000
                for p in panels) and "poll_interval" not in runtime.data, "multiple panels use one dated snapshot")
        require((await http.get(URL + "?poll=1")).status == 401 and
                (await http.get(URL + "?poll=1", headers=member)).status == 403, "shared reads require an admin")
        await bridge.send("player")
        fresh = await get(False)
        require(len(requests) == before + 1 and fresh["foreground"] == sensor("foreground").state == "org.example.player"
                and fresh == runtime.data, "manual GET bypasses cache, publishes to all entities")
        require(sensor("remaining_seconds").attributes["daily_quota_seconds"] == 4200 and
                sensor("tracking").attributes["enabled"] is False, "attributes are from the TV snapshot")

        # Queue real HTTP requests behind one barrier so fast loopback TLS also
        # exercises the in-flight path deterministically.
        waiting = asyncio.Queue()

        class ObservedLock(asyncio.Lock):
            async def acquire(self):
                if self.locked():
                    waiting.put_nowait(True)
                return await super().acquire()

        before = len(requests)
        old_timer = runtime.timer
        with patch.object(runtime, "lock", ObservedLock()):
            async with asyncio.timeout(10):
                async with runtime.lock:
                    first = asyncio.create_task(get(False))
                    await waiting.get()
                    other = asyncio.create_task(get(False))
                    panel = asyncio.create_task(get())
                    await waiting.get()
                    await waiting.get()
                one, two, shared = await asyncio.gather(first, other, panel)
        require(one == two == fresh and shared["foreground"] == fresh["foreground"] and
                old_timer.cancelled() and len(requests) == before + 1, "concurrent refreshes share one mTLS GET")
        old_timer = runtime.timer
        before = len(requests)
        async with runtime.lock:
            queued = asyncio.create_task(runtime.poll(hass, routes, old_timer))
            await runtime.exchange(hass, routes)
        await queued
        require(old_timer.cancelled() and len(requests) == before + 1, "superseded poll cannot read twice")
        before = len(requests)
        deadline = runtime.timer.when()
        with patch.object(type(runtime), "poll", wraps=runtime.poll) as poll:
            await due(natural=True)
            await hass.async_block_till_done()
            require(poll.await_count == 1 and len(requests) == before + 1 and runtime.data == fresh and
                    runtime.updated >= deadline - 0.05, "one background task and GET after 20 s without a panel")

        old_timer = runtime.timer
        async with http.post("/api/config/config_entries/options/flow", headers=admin,
                             json={"handler": entry.entry_id}) as response:
            form = await response.json()
        require(response.status == 200 and form["type"] == "form" and
                any(f["name"] == CONF_POLL_INTERVAL and f["default"] == 20 for f in form["data_schema"]),
                "HA serializes the polling option for the frontend")
        ce.options.async_abort(form["flow_id"])
        options = await ce.options.async_init(entry.entry_id)
        schema = options["data_schema"]
        assert schema({})[CONF_POLL_INTERVAL] == 20
        for value in (9, 61):
            try:
                schema({CONF_POLL_INTERVAL: value})
            except vol.Invalid:
                continue
            raise AssertionError("out-of-range poll interval accepted")
        require(all(schema({CONF_POLL_INTERVAL: n})[CONF_POLL_INTERVAL] == n for n in (10, 60)),
                "options accept both boundaries and reject values outside 10-60 s")
        await ce.options.async_configure(options["flow_id"], {CONF_SIDEBAR: False, CONF_POLL_INTERVAL: 30})
        await hass.async_block_till_done()
        require(routes.active is runtime and old_timer.cancelled() and runtime.timer.when() == runtime.updated + 30
                and (await get())["poll_interval"] == 30, "options replace the deadline in place")
        await bridge.send("timeout")
        started, before = hass.loop.time(), len(requests)
        await due()
        elapsed = hass.loop.time() - started
        require(4.5 <= elapsed < 8 and len(requests) == before + 1 and not runtime.lock.locked()
                and runtime.timer.when() == runtime.updated + 30,
                "five-second socket timeout releases coordinator and keeps one next deadline")
        require(runtime.data is None and sensor("tracking").state == "unavailable" and
                sensor("remaining_seconds").attributes["last_known"] and
                (await get())["foreground"] == fresh["foreground"], "real TLS timeout marks retained data last-known and schedules retry")
        await bridge.send("offline")
        await due()
        require(sensor("foreground").state == "unavailable" and (await get())["foreground"] == fresh["foreground"],
                "offline current app is unavailable; diagnostic snapshot retains the last app")
        await bridge.send("online")
        await due()
        require(runtime.data == fresh and sensor("foreground").state == fresh["foreground"], "automatic recovery")
        await bridge.send("stall")
        started, before = hass.loop.time(), len(requests)
        await due()
        require(4.5 <= hass.loop.time() - started < 8 and len(requests) == before + 1
                and runtime.data is None and not runtime.lock.locked()
                and all(hass.states.get(e.entity_id).attributes.get("last_known") for e in entities
                        if not e.unique_id.endswith(("_foreground", "_tracking")))
                and sensor("foreground").state == sensor("tracking").state == "unavailable",
                "completed mTLS with a stalled HTTP response times out without retaining live entities")
        await bridge.send("online")
        await due()
        require(runtime.data == fresh and sensor("remaining_seconds").state != "unavailable",
                "next GET succeeds after a stalled HTTP request without replaying a command")
        assert not await bridge.send("screenSaver")
        await due()
        idle = await get()
        require(not idle["ready"] and idle["degraded"] and idle["foreground"] is None and not idle["tracking"] and
                float(sensor("remaining_seconds").state) == idle["remaining_seconds"] and
                float(sensor("session_remaining_seconds").state) == idle["session_remaining_seconds"] and
                float(sensor("used_seconds_today").state) == idle["used_seconds_today"] and
                sensor("locked").state == sensor("tracking").state == sensor("parent_free").state == "off" and
                sensor("lock_reason").state == "none" and
                sensor("foreground").state == "unavailable",
                "screen saver via mTLS: confirmed policy survives unknown foreground")
        before = len(requests)
        reread = await get(False)
        async with http.get(URL + "/apps", headers=admin) as response:
            require(response.status == 409 and len(requests) == before + 1 and reread["remaining_seconds"] == idle["remaining_seconds"],
                    "idle refresh reads policy; unready discovery is rejected without a catalog request")
        assert await bridge.send("wake")
        await due()
        require(runtime.data["ready"] and not runtime.data["degraded"] and
                sensor("foreground").state == fresh["foreground"], "automatic polling restores the app after wake")
        require(runtime.data["used_seconds_today"] == initial["used_seconds_today"] and
                runtime.data["version"] == initial["version"] and sensor("tracking").state == "off", "retry preserves usage")
        previous = runtime.data.copy()
        await bridge.send("restart")
        await due()
        require(runtime.data["instance"] != previous["instance"] and runtime.data["version"] == previous["version"]
                and runtime.data["used_seconds_today"] == previous["used_seconds_today"]
                and sensor("remaining_seconds").state != "unavailable",
                "fixture monitor restart reloads the same ledger and reconnects through real mTLS")
        assert await bridge.send("unknown")
        await due()
        require(runtime.data["foreground"] is None and runtime.data["ready"]
                and sensor("foreground").state == "unavailable" and sensor("remaining_seconds").state != "unavailable",
                "healthy monitor with unknown app retains policy entities")
        async with http.get(URL + "/apps", headers=admin) as response:
            require(response.status == 200 and (await response.json())["instance"] == runtime.data["instance"],
                    "ready catalog remains usable when the current app is unknown")
        old_timer = runtime.timer
        assert await ce.async_reload(entry.entry_id)
        require(old_timer.cancelled() and not runtime.listeners and routes.active is not runtime and
                routes.active.interval == 30 and not entry.options[CONF_SIDEBAR], "reload releases old timer and listeners")
        require(routes.active.data["foreground"] is None and sensor("remaining_seconds").state != "unavailable",
                "HA reload with unknown foreground reads a fresh policy snapshot")
        before = len(requests)
        await runtime.poll(hass, routes, old_timer)
        timer = routes.active.timer
        assert await ce.async_unload(entry.entry_id)
        require(len(requests) == before and timer.cancelled() and routes.active is None, "no reads after unload")
        require(set(requests) == {("GET", "/status"), ("GET", "/apps")}, "only read-only mTLS status and catalog requests")

    before = len(requests)
    async with core(folder) as hass:
        await integration.async_setup(hass, {})
        entry, = hass.config_entries.async_entries(DOMAIN)
        assert await hass.config_entries.async_setup(entry.entry_id)
        runtime = hass.data[DOMAIN].active
        require(len(requests) == before + 1 and runtime.data["foreground"] is None
                and runtime.interval == 30 and runtime.timer.when() == runtime.updated + 30
                and sensor("remaining_seconds").state != "unavailable" and sensor("foreground").state == "unavailable",
                "new HA Core instance reconnects with unknown foreground and one polling deadline")
        assert await hass.config_entries.async_unload(entry.entry_id)


async def main():
    issue(TEMP, "127.0.0.1")
    bridge = Bridge()
    requests = []

    class LocalConnection(HTTPSConnection):
        def request(self, method, url, *args, **kwargs):
            requests.append((method, url))
            assert method == "GET" and url in ("/status", "/apps")
            return super().request(method, url, *args, **kwargs)

    def loopback(client):
        assert client.host == HOST
        return LocalConnection("127.0.0.1", bridge.port, context=client.context, timeout=5)

    await bridge.start()
    try:
        with patch.object(client_module.Client, "_connection", loopback):
            await exercise(bridge, requests)
    finally:
        await bridge.stop()


if __name__ == "__main__":
    asyncio.run(main())
