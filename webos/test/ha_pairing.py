"""HA Config Flow to the actual Node network stack. TCP is loopback-only."""

import asyncio
import json
import logging
import os
import socket
import sys
from contextlib import AsyncExitStack
from datetime import UTC, datetime, timedelta
from importlib.metadata import version
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "tests"))
from aiohttp.test_utils import TestClient, TestServer
from core import TEMP, core, headers, integration
from homeassistant.config_entries import ConfigEntryState

from custom_components.tv_time_watch import client, pairing
from custom_components.tv_time_watch.const import DOMAIN

HOST = "192.168.50.42"
FOLDER = TEMP / "paired-core"
STORE = FOLDER / DOMAIN
checks = []


def check(ok, label):
    if not ok:
        raise AssertionError(label)
    checks.append(label)
    print("OK", label, flush=True)


async def run():
    FOLDER.mkdir()
    print("Home Assistant", version("homeassistant"))
    tv = await asyncio.create_subprocess_exec(
        os.environ.get("TV_TIME_WATCH_NODE", "node"), str(ROOT / "test/pairing-bridge.cjs"),
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE
    )
    ports = {}
    loop = asyncio.get_running_loop()
    create = socket.create_connection
    messages = []

    class Logs(logging.Handler):
        def emit(self, record):
            messages.append(record.getMessage())
            if record.levelno >= logging.ERROR:
                messages.append("unexpected error")

    def loopback(endpoint, *args, **kwargs):
        host, port = endpoint
        assert host == HOST and port in (17832, 17833)
        if port == 17832 and port not in ports:
            # The first normal listener opens during the TV's commit.
            asyncio.run_coroutine_threadsafe(screen("state"), loop).result(10)
        if port not in ports:
            raise ConnectionRefusedError
        return create(("127.0.0.1", ports[port]), *args, **kwargs)

    async def screen(op, code=None):
        tv.stdin.write((json.dumps({"op":op, "code":code}) + "\n").encode())
        await tv.stdin.drain()
        result = json.loads(await asyncio.wait_for(tv.stdout.readline(), 10))
        ports.clear()
        ports.update({int(k): v for k, v in result["ports"].items()})
        return result["state"]

    log = Logs()
    logging.root.addHandler(log)
    try:
        with patch.object(socket, "create_connection", loopback):
            async with core(FOLDER) as hass, AsyncExitStack() as stack:
                await integration.async_setup(hass, {})
                http = await stack.enter_async_context(TestClient(TestServer(hass.http.app, host="127.0.0.1")))
                ce = hass.config_entries
                admin = await headers(hass, True)
                url = "/api/config/config_entries/flow"

                async def post(endpoint, data):
                    response = await http.post(endpoint, headers=admin, json=data)
                    assert response.status == 200
                    result = await response.json()
                    assert not any(s in json.dumps(result) for s in ("PRIVATE KEY", "CERTIFICATE", "ha.key", '"pin"'))
                    return result

                flow = await post(url, {"handler":DOMAIN})
                check([field["name"] for field in flow["data_schema"]] == ["host"],
                      "Add Integration over authenticated HTTP shows only the IP field")

                async def submit(**data):
                    return await post(f'{url}/{flow["flow_id"]}', data)

                step = await submit(host=HOST)
                check(step["step_id"] == "pair" and not STORE.exists(), "clean install, no existing files")
                check((await submit())["errors"] == {"base":"pair_unavailable"}, "closed window gives retry guidance")
                check((await screen("start"))["phase"] == "waiting", "parent opens the window on the TV")
                confirm = await submit()
                assert confirm["step_id"] == "confirm", confirm.get("errors")
                code = confirm["description_placeholders"]["code"]
                check(code == (await screen("state"))["code"] and len(code.split()) == 8,
                      "independent certificate comparison on the two screens")
                check(not STORE.exists() and not ce.async_entries(DOMAIN), "unconfirmed requests are RAM-only")
                check((await submit(approved=False))["reason"] == "pair_cancelled" and not STORE.exists(),
                      "declined comparison leaves no key or entry")
                await screen("cancel")
                check(17833 not in ports, "TV cancellation closes pairing listener")
                flow = await post(url, {"handler":DOMAIN})
                await submit(host=HOST)
                confirm = await submit()
                check(confirm["errors"] == {"base":"pair_unavailable"} and not STORE.exists(),
                      "canceled TV session cannot issue a stale credential")
                await screen("start")
                with patch.object(pairing, "datetime") as dates:
                    dates.now.return_value = datetime.now(UTC) - timedelta(days=370)
                    expired = await submit()
                check(expired["errors"] == {"base":"pair_failed"} and not STORE.exists(), "expired proposal refused")
                confirm = await submit()
                code = confirm["description_placeholders"]["code"]
                assert code == (await screen("state"))["code"]
                try:
                    await hass.async_add_executor_job(pairing.begin, HOST)
                except client.PairingError as err:
                    check(str(err) == "pair_failed" and (await screen("state"))["code"] == code,
                          "a second offer cannot displace the displayed certificates")
                else:
                    raise AssertionError("unexpected second offer")
                check((await screen("approve", code))["phase"] == "approved" and not STORE.exists(),
                      "TV approval enables only the provisional mTLS endpoint")
                result = await submit(approved=True)
                await hass.async_block_till_done()
                assert result["type"] == "create_entry", result.get("reason")
                check((await screen("state"))["phase"] == "done" and set(ports) == {17832},
                      "after confirmation only the normal mTLS listener remains")
                entry, = ce.async_entries(DOMAIN)
                check(entry.state == ConfigEntryState.LOADED and dict(entry.data) == {"host":HOST},
                      "real mTLS, verified status, activated entry stores only IP")
                first = pairing._profile(STORE, "active")
                saved = {p.name:p.read_bytes() for p in first.iterdir()}
                check(set(saved) == {"ca.pem", "ha.pem", "ha.key"} and not (STORE/"pending").exists(),
                      "HA retains one client key, no CA or TV key")
                check(await ce.async_reload(entry.entry_id), "reload uses generated credentials")
                await screen("restart")
                check(await ce.async_reload(entry.entry_id), "TV network restart restores the new pair")
                flow = await post(url, {"handler":DOMAIN, "entry_id":entry.entry_id})
                await submit(host=HOST, replace=True)
                await screen("start")
                confirm = await submit()
                code = confirm["description_placeholders"]["code"]
                check(code == (await screen("state"))["code"], "explicit replacement requires new comparison")
                premature = await submit(approved=True)
                check(premature["reason"] == "pair_incomplete" and pairing._profile(STORE, "active") == first
                      and await ce.async_reload(entry.entry_id), "without TV approval, old pairing still works")
                await screen("cancel")
                flow = await post(url, {"handler":DOMAIN, "entry_id":entry.entry_id})
                await submit(host=HOST, replace=True)
                await screen("start")
                confirm = await submit()
                code = confirm["description_placeholders"]["code"]
                assert code == (await screen("state"))["code"]
                await screen("approve", code)
                with patch.object(pairing, "_activate", side_effect=OSError()):
                    interrupted = await submit(approved=True)
                check(interrupted["reason"] == "pair_incomplete" and (STORE/"pending").exists(),
                      "interruption after TV commit keeps recoverable credentials")
                check(await ce.async_reload(entry.entry_id) and pairing._profile(STORE, "active") != first
                      and not (STORE/"pending").exists(), "read-only recovery after same-IP rotation")
                try:
                    await hass.async_add_executor_job(client.connect, HOST, first)
                except client.PairingError:
                    check(all((first/name).read_bytes() == data for name, data in saved.items()),
                          "TV retires old trust, HA preserves previous files byte for byte")
                else:
                    raise AssertionError("old trust still active")
                await ce.async_unload(entry.entry_id)
            async with core(FOLDER) as hass:
                await integration.async_setup(hass, {})
                entry, = hass.config_entries.async_entries(DOMAIN)
                check(await hass.config_entries.async_setup(entry.entry_id) and entry.state == ConfigEntryState.LOADED,
                      "a new Core instance reconnects without pairing")
                await hass.config_entries.async_unload(entry.entry_id)
            check("unexpected error" not in messages and
                  not any("PRIVATE KEY" in text or "CERTIFICATE" in text or code in text for text in messages),
                  "no keys, certificates or comparison code in captured logs")
    finally:
        logging.root.removeHandler(log)
        tv.stdin.close()
        assert await asyncio.wait_for(tv.wait(), 10) == 0
    print("PASS", len(checks))


if __name__ == "__main__":
    asyncio.run(run())
