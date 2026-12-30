"""Test configuration, pairing, lifecycle and access control with local HA Core."""

import asyncio
import base64
import importlib.metadata
import os
import ssl
import stat
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from aiohttp.test_utils import TestClient, TestServer
from core import TEMP, core, headers, integration
from cryptography import x509
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from homeassistant import loader
from homeassistant.components import frontend
from homeassistant.components.brands import BrandsIntegrationView
from homeassistant.config_entries import ConfigEntryState
from homeassistant.helpers import device_registry, translation

from custom_components.tv_time_watch import client, pairing
from custom_components.tv_time_watch.const import CONF_SIDEBAR, DOMAIN, PANEL
from custom_components.tv_time_watch.entity import MonitorEntity

HOST = "192.168.50.42"
checks = []


def check(condition, name):
    if not condition:
        raise AssertionError(name)
    checks.append(name)
    print("OK", name, flush=True)


def sample():
    return {
        "instance": "a"*24, "version": 7, "enabled": True, "locked": False, "lock_reason": None, "ready": True,
        "degraded": False, "tracking": False, "calendar": True, "recovered": False, "show_remaining": True,
        "daily_quota_seconds": 3600, "session_limit_seconds": 1800, "extra_step_seconds": 600,
        "reset_minute": 0, "used_seconds_today": 100, "session_used_seconds": 30, "remaining_seconds": 3500,
        "session_remaining_seconds": 1770, "available_seconds": 1770, "extra_seconds": 0, "manual_lock": False,
        "background": "mountains", "message": "Take a break", "last_reset_date": "2026-11-28",
    }


def panels(hass, admin):
    results = []
    connection = SimpleNamespace(user=SimpleNamespace(is_admin=admin), hass=hass, send_message=results.append)
    hass.data.setdefault(frontend.DATA_PANELS_CONFIG, {})
    frontend.websocket_get_panels(hass, connection, {"id": 1, "type": "get_panels"})
    return results[0]["result"]


async def unload_with_waiter(hass, entry, http, url, admin, req):
    """Hold one slot until both an actual POST and the unload are waiting."""
    waiting = asyncio.Event()

    class ObservedLock(asyncio.Lock):
        async def acquire(self):
            if self.locked():
                waiting.set()
            return await super().acquire()

    runtime = entry.runtime_data
    runtime.lock = ObservedLock()
    before = req.call_count
    async with asyncio.timeout(5):
        async with runtime.lock:
            body = {"instance":"a"*24, "protocol":3, "version":7, "op":"grant", "value":60}
            write = asyncio.create_task(http.post(url, headers=admin, json=body))
            await waiting.wait()
            waiting.clear()
            unloading = asyncio.create_task(hass.config_entries.async_unload(entry.entry_id))
            await waiting.wait()
        response = await write
        assert await unloading
        check(response.status == 404 and req.call_count == before, "unload discards queued write before TV contact")


async def run():
    version = importlib.metadata.version('homeassistant')
    print("Core", version)
    for ip in (HOST, "172.16.0.1", "172.31.255.254", "10.0.0.1"):
        assert client.address(ip) == ip
    for ip in (None, 123, True, "127.0.0.1", "::1", "localhost", "10.0.0.1:17832", "http://10.0.0.1",
               "169.254.1.1", "172.32.0.1", "1.1.1.1", "0.0.0.0", "192.168.1.500", "::ffff:10.0.0.1"):
        try:
            client.address(ip)
        except ValueError:
            continue
        raise AssertionError("unrestricted host")
    check(True, "RFC1918 only, four valid and thirteen invalid hosts")
    cleaned = client._status({**sample(), "unexpected": True, "pin": {}, "access": False})
    check(cleaned == sample(), "status projects only the public monitor fields")
    player = {"id":"org.example.movies", "name":"Phim", "track":True}
    full = {**sample(), "apps":[player], "foreground":player["id"], "selectable":True}
    check(client._status(full)==full and "apps" not in cleaned, "1.2 foreground and legacy monitor are distinguished")
    runtime = SimpleNamespace(data=None)
    stub = SimpleNamespace(runtime_data=runtime, entry_id="readiness", unique_id=DOMAIN)
    keys = ("remaining_seconds", "session_remaining_seconds", "used_seconds_today", "lock_reason", "locked", "tracking")
    projections = {key: MonitorEntity(stub, key) for key in (*keys, "foreground")}
    for ready, degraded in ((True, False), (True, True), (False, True), (False, False)):
        runtime.data = client._status({**full, "foreground":None, "selectable":False,
                                      "ready":ready, "degraded":degraded})
        check(all(projections[key].available for key in keys) and not projections["foreground"].available,
              f"valid policy, unknown foreground: ready={ready}, degraded={degraded}")
    runtime.data = client._status({**full, "calendar":False})
    check(not projections["remaining_seconds"].available and not projections["session_remaining_seconds"].available
          and projections["locked"].available, "untrusted clock hides countdown, not confirmed lock state")
    for data in (None, {**full, "version":0, "locked":True, "lock_reason":"recovery"}):
        runtime.data = data
        assert not any(entity.available for entity in projections.values())
    check(True, "offline or recovery never exposes cached policy as live")
    def select(items):
        return client.valid_command({"instance":full["instance"], "protocol":3, "version":7, "op":"configure", "value":{"apps":items}})
    long_id = "a" * 64
    check(select([]) and select([player]) and select([{**player,"id":long_id,"name":long_id}]),
          "empty selection, named application and full-length ID fallback")
    for invalid in (None, {}, [player,player], [{"id":"a"}],
                    [{**player,"id":"p"+str(i)} for i in range(13)],
                    *[[{**player,"id":v}] for v in (None, 1, "com.webos.tv","com.local.tvtimewatch","org.launcher",
                                                       "org..test","org.example/hi",long_id+"b","com.homebrew.openlauncher",
                                                       "com.mbs.communityhome", "COM.MBS.COMMUNITYHOMEHELPER")],
                    *[[{**player,**v}] for v in ({"name":"\u202eOops"},{"track":1},{"name":"🌱"*17},{"url":"x"})]):
        assert not select(invalid)
        try:
            client._status({**full,"apps":invalid})
        except ValueError:
            continue
        raise AssertionError("invalid application list accepted")
    check(True, "invalid app IDs, labels, duplicates, extra fields and protected apps refused in both directions")
    for surface in ("com.mbs.communityhome", "com.mbs.communityhomehelper"):
        assert client._status({**full,"foreground":surface,"selectable":False})["foreground"] == surface
        for patch_data in ({"foreground":surface}, {"detected":[surface]}):
            try:
                client._status({**full, **patch_data})
            except ValueError:
                continue
            raise AssertionError("launcher exposed as selectable or suggested")
    check(True, "Community Home and Home Helper are read-only foreground surfaces")
    for patch_data in ({"foreground":None}, {"foreground":"com.webos.app.home"}, {"selectable":1}):
        try:
            client._status({**full, **patch_data})
        except ValueError:
            continue
        raise AssertionError("invalid transition accepted")
    check(True, "unselectable, absent or malformed foreground fails closed")
    assert client._status({**full, "detected":[player["id"]]})["detected"] == [player["id"]]
    for detected in (False, ["app"]*2, ["com.palm.app.home"], [[]], [f"app{i}" for i in range(7)]):
        try:
            client._status({**full, "detected":detected})
        except ValueError:
            continue
        raise AssertionError("invalid suggestion list")
    check(True, "suggestions accept at most six distinct eligible application IDs")
    for invalid in ({"locked": 1}, {"version": 0}, {"message": "🌱"*61}, {"last_reset_date":"2026-11-31"},
                    {"session_used_seconds":float("nan")}, {"instance":""}, {"lock_reason":"other"}):
        try:
            client._status({**sample(), **invalid})
        except ValueError:
            continue
        raise AssertionError("invalid status accepted")
    check(True, "invalid and out-of-range TV fields refused")
    tv_key = ec.generate_private_key(ec.SECP256R1()).public_key()
    spki = tv_key.public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)

    def exchange(host, public=None):
        assert host == HOST
        if public is None:
            return {"key": base64.b64encode(spki).decode(), "bind": HOST}
        assert set(public) == {"ca", "tv"}
        tv = x509.load_der_x509_certificate(base64.b64decode(public["tv"]))
        tv.verify_directly_issued_by(x509.load_der_x509_certificate(base64.b64decode(public["ca"])))
        assert tv.public_key() == tv_key
        assert str(tv.extensions.get_extension_for_class(x509.SubjectAlternativeName).value[0].value) == host
        return {"ok": True}

    with patch.object(pairing, "_exchange", exchange):
        offer = pairing.begin(HOST)
    check("PRIVATE" not in repr(offer) and len(offer.code.split()) == 8,
          "only public certificates exchanged, TV owns key and IP SAN matches")
    fresh = TEMP/"generation"
    with patch.object(client.Client, "request", return_value=(200, sample())), patch.object(os, "open", wraps=os.open) as opened:
        pairing.finish(offer, fresh)
    profile = pairing._profile(fresh, "active")
    writes = [c.args for c in opened.call_args_list if c.args[1] & os.O_CREAT]
    check(len(writes) == 4 and all(flags & os.O_EXCL and mode == 0o600 for _, flags, mode in writes),
          "credential and pointer creation is exclusive with owner-only permissions")
    if os.name == "posix":
        check(all(stat.S_IMODE(p.stat().st_mode) == 0o700 for p in (fresh, profile)) and
              all(stat.S_IMODE(p.stat().st_mode) == 0o600 for p in profile.iterdir()), "POSIX private storage")
    check(client._context(profile).verify_mode == ssl.CERT_REQUIRED and client._context(profile).check_hostname,
          "certificate verification and hostname check required")
    before = {p.name:p.read_bytes() for p in profile.iterdir()}
    for target, method, error in ((client.Client, "request", ConnectionRefusedError()), (pairing, "_write", OSError())):
        with patch.object(target, method, side_effect=error):
            try:
                pairing.finish(offer, fresh)
                raise AssertionError("unexpected activation")
            except client.PairingError as err:
                assert str(err) in ("cannot_connect", "unsafe_files")
        check(pairing._profile(fresh, "active") == profile and {p.name for p in fresh.iterdir()} == {profile.name, "active"}
              and all((profile/name).read_bytes() == data for name,data in before.items()),
              f"failed {method} preserves old credentials and removes staging")
    bad = TEMP/"bad-pointer"
    bad.mkdir(mode=0o700)
    (bad/"active").write_bytes(b"../invalid")
    try:
        pairing.connect(HOST, bad)
        raise AssertionError("invalid pointer accepted")
    except client.PairingError as err:
        check(str(err) == "invalid_files", "unsafe profile selector refused")
    f = TEMP/"flow"
    f.mkdir()
    async with core(f) as hass:
        ce = hass.config_entries
        await integration.async_setup(hass, {})
        routes = hass.data[DOMAIN]
        async with TestClient(TestServer(hass.http.app,host="127.0.0.1")) as http:
            url = "/api/tv_time_watch"
            admin, user = await headers(hass,True), await headers(hass,False)
            base = "/api/config/config_entries/"
            available = await http.get(base + "flow_handlers", headers=admin)
            check(DOMAIN in await available.json(), "unfiltered HTTP flow list includes TV Time Watch")
            descriptions = await loader.async_get_integration_descriptions(hass)
            item = descriptions["custom"]["integration"][DOMAIN]
            check(item["name"] == "TV Time Watch" and item["config_flow"] and item["single_config_entry"] and
                  item["integration_type"] == "device", "Add Integration metadata: TV Time Watch device flow")
            if not version.startswith("2026.10."):
                check(item["categories"] == ["media_entertainment.tv_streaming"] and item["connectivity"] == ["network"],
                      "Marketplace categories and connectivity")
            component = (await loader.async_get_custom_components(hass))[DOMAIN]
            brand_view = BrandsIntegrationView(hass)
            brand_dir = Path(component.file_path) / "brand"
            for image in ("icon.png", "icon@2x.png", "dark_icon.png", "dark_icon@2x.png", "logo.png", "dark_logo.png"):
                response = await http.get(f"/api/brands/integration/{DOMAIN}/{image}?placeholder=no", headers=admin)
                check(response.status == 200 and response.content_type == "image/png" and
                      await response.read() == (brand_dir / image).read_bytes(),
                      "authenticated HA brand URL serves packaged " + image)
            dark_icon = await brand_view._serve_from_custom_integration(DOMAIN, "dark_icon@2x.png")
            dark_logo = await brand_view._serve_from_custom_integration(DOMAIN, "dark_logo.png")
            check(component.has_branding and dark_icon is not None and dark_logo is not None and
                  dark_icon.body == (brand_dir / "dark_icon@2x.png").read_bytes() and
                  dark_logo.body == (brand_dir / "dark_logo.png").read_bytes(),
                  "Brands view serves custom dark icon and dark logo")
            for language, label in (("en","Show TV Time Watch in the sidebar"), ("vi","Hiện TV Time Watch trên thanh bên")):
                options_text = await translation.async_get_translations(hass, language, "options", [DOMAIN])
                setup_text = await translation.async_get_translations(hass, language, "config", [DOMAIN])
                check(options_text.get(f"component.{DOMAIN}.options.step.init.data.{CONF_SIDEBAR}") == label and
                      f"component.{DOMAIN}.config.error.tls_error" in setup_text and
                      "{code}" in setup_text[f"component.{DOMAIN}.config.step.confirm.description"] and
                      "{host}" in setup_text[f"component.{DOMAIN}.config.step.pair.description"],
                      f"Core loads {language} config, pairing and options labels")
            denied = await http.post(base + "flow", headers=user, json={"handler":DOMAIN})
            check(denied.status in (401,403), "non-admin cannot start setup")
            check((await http.get(url,headers=admin)).status == 404, "inactive route has no entry")
            response = await http.post(base + "flow", headers=admin, json={"handler":DOMAIN})
            flow = await response.json()
            check(flow["type"]=="form" and flow["step_id"]=="user" and
                  [field["name"] for field in flow["data_schema"]] == ["host"], "admin gets just the TV address field")
            async def submit(host):
                return await ce.flow.async_configure(flow["flow_id"], {"host":host})
            check((await submit("8.8.8.8"))["errors"]=={"host":"invalid_host"}, "private LAN validation in flow")
            check((await submit(HOST))["step_id"] == "pair", "missing files lead to guided pairing")
            ce.flow.async_abort(flow["flow_id"])
            flow = await ce.flow.async_init(DOMAIN,context={"source":"user"})
            pair=f/DOMAIN
            pair.mkdir(mode=0o700)
            (pair/"ha.key").mkdir()
            for name in ("ca.pem", "ha.pem"):
                (pair/name).write_text("not PEM")
                (pair/name).chmod(0o600)
            check((await submit(HOST))["errors"]=={"base":"unsafe_files"}, "non-regular private key refused")
            # Preserve the negative fixture and use a separate test directory for bad PEM.
            pair.rename(f/"unsafe-pair")
            pair.mkdir(mode=0o700)
            for name in ("ca.pem","ha.pem","ha.key"):
                (pair/name).write_text("not PEM")
                (pair/name).chmod(0o600)
            check((await submit(HOST))["errors"]=={"base":"invalid_files"}, "bad PEM rejected")
            with patch.object(client,"_context",return_value=object()), patch.object(client.Client,"request",side_effect=ssl.SSLError()):
                check((await submit(HOST))["errors"]=={"base":"tls_error"}, "TLS error translation")
            with patch.object(client,"_context",return_value=object()), patch.object(client.Client,"request",side_effect=ConnectionRefusedError()):
                check((await submit(HOST))["errors"]=={"base":"cannot_connect"}, "offline setup refused")
            with patch.object(client,"_context",return_value=object()), patch.object(client.Client,"request",return_value=(200,sample())) as req:
                result=await submit(HOST)
                entry=result["result"]
                await hass.async_block_till_done()
                check(entry.state==ConfigEntryState.LOADED and req.call_count==2,"validate then activate via read-only status")
                check(dict(entry.data)=={"host":HOST} and dict(entry.options)=={CONF_SIDEBAR:True},"minimal entry, visible by default")
                registry = device_registry.async_get(hass)
                device = registry.async_get_device_by_identifier((DOMAIN, DOMAIN), entry.entry_id)
                check(device is not None and device.name == "TV Time Watch" and entry.title == "TV Time Watch" and
                      device.config_entry_id == entry.entry_id and
                      sum(item.config_entry_id == entry.entry_id for item in registry.devices) == 1,
                      "TV Time Watch registers its own single device")
                def panel():
                    return hass.data[frontend.DATA_PANELS][PANEL].to_response()
                check(panel()["title"]=="TV Time Watch" and panel()["require_admin"] and panel()["show_in_sidebar"],"admin sidebar registration")
                check(panels(hass,True)[PANEL]["icon"]=="mdi:television" and
                          panel()["config"]["_panel_custom"]["module_url"].endswith("?v=1.3.4"),"sidebar icon and module via get_panels")
                check(PANEL in panels(hass, True) and PANEL not in panels(hass, False), "frontend filters non-admin panel list")
                options_url = base + "options/flow"
                denied = await http.post(options_url, headers=user, json={"handler":entry.entry_id})
                check(denied.status in (401,403), "non-admin cannot start options flow")
                check((await ce.flow.async_init(DOMAIN,context={"source":"user"}))["type"]=="abort","second setup refused")
                check((await http.get(url)).status==401 and (await http.get(url,headers=user)).status==403 and
                      (await http.post(url,headers=user,json={})).status==403,"anonymous and member denied")
                check((await http.get(integration.MODULE)).status==200,"static module without credentials")
                sent = req.call_count
                for body in ([], {}, {"op":"reset_pin", "value":"bad"}, {"op":"lock", "instance":"a"*24,
                             "version":7,"extra":True}, {"op":"grant", "instance":"a"*24,"version":7,"value":False}):
                    assert (await http.post(url,headers=admin,json=body)).status==400
                assert (await http.post(url,headers=admin,data=b"x"*4097)).status==400
                check(req.call_count==sent, "invalid bodies rejected before TV contact")
                before=len(list(hass.http.app.router.routes()))
                for index, visible in enumerate([False,True,False]):
                    options=await ce.options.async_init(entry.entry_id)
                    if index == 0:
                        denied = await http.post(options_url + "/" + options["flow_id"], headers=user,
                                                 json={CONF_SIDEBAR: False})
                        check(denied.status in (401,403) and entry.options[CONF_SIDEBAR], "non-admin cannot submit sidebar option")
                    check(options["step_id"]=="init" and options["data_schema"]({})[CONF_SIDEBAR] is not visible,
                          f"options default before setting {visible}")
                    active=routes.active
                    await ce.options.async_configure(options["flow_id"],{CONF_SIDEBAR:visible})
                    await hass.async_block_till_done()
                    check(entry.options[CONF_SIDEBAR]==visible and panel()["show_in_sidebar"]==visible and
                          panel()["require_admin"] and panel()["title"]==("TV Time Watch" if visible else None) and
                          panels(hass,True)[PANEL]["icon"]=="mdi:television" and
                          routes.active is active and (await http.get(url,headers=admin)).status==200,
                          f"sidebar {visible}, live API and panel preserved")
                check(await ce.async_reload(entry.entry_id) and not panel()["show_in_sidebar"],"reload keeps hidden preference")
                check(await ce.async_reload(entry.entry_id) and entry.title=="TV Time Watch" and
                      registry.async_get_device_by_identifier((DOMAIN,DOMAIN),entry.entry_id).id==device.id and
                      not panel()["show_in_sidebar"] and entry.data["host"]==HOST, "TV Time Watch identity survives reload")
                ce.async_update_entry(entry,title="Living room")
                await hass.async_block_till_done()
                check(await ce.async_reload(entry.entry_id) and entry.title=="Living room", "custom config entry title survives")
                check(PANEL in panels(hass,True) and PANEL not in panels(hass,False) and
                      not panels(hass,True)[PANEL]["show_in_sidebar"], "hidden panel remains routable for admins")
                await integration.async_setup(hass,{DOMAIN:{"host":"192.168.10.2"}})
                await hass.async_block_till_done()
                check(len(ce.async_entries(DOMAIN))==1 and entry.data["host"]==HOST,"existing entry takes precedence over YAML")
                reconf=await ce.flow.async_init(DOMAIN,context={"source":"reconfigure","entry_id":entry.entry_id})
                response=await ce.flow.async_configure(reconf["flow_id"],{"host":"10.1.2.3"})
                await hass.async_block_till_done()
                check(response["type"]=="abort" and routes.active.client.host=="10.1.2.3" and not panel()["show_in_sidebar"],"reconfigure address without losing options")
                active=routes.active
                reconf=await ce.flow.async_init(DOMAIN,context={"source":"reconfigure","entry_id":entry.entry_id})
                with patch.object(client.Client,"request",side_effect=ssl.SSLError()):
                    response=await ce.flow.async_configure(reconf["flow_id"],{"host":"10.1.2.4"})
                check(response["errors"]=={"base":"tls_error"} and routes.active is active and
                      entry.data["host"]=="10.1.2.3", "failed reconfigure preserves original runtime")
                await ce.flow.async_configure(reconf["flow_id"],{"host":"10.1.2.3"})
                await hass.async_block_till_done()
                check(routes.active is not active and not panel()["show_in_sidebar"], "same-host reconfigure reloads pairing")
                check(await ce.async_unload(entry.entry_id) and not frontend.async_panel_exists(hass,PANEL) and
                      routes.active is None and not hasattr(entry,'runtime_data') and not entry.update_listeners,
                      "unload drops panel, runtime, client and listeners")
                check((await http.get(url,headers=admin)).status==404 and (await http.get(integration.MODULE)).status==404,
                      "both routes inactive after unload")
                check(await ce.async_setup(entry.entry_id) and len(list(hass.http.app.router.routes()))==before and
                      len(entry.update_listeners)==1 and len(hass.data[frontend.DATA_PANELS])==1,"reload without duplicate panel, routes or listener")
                await unload_with_waiter(hass, entry, http, url, admin, req)
    async with core(f) as hass:
        await integration.async_setup(hass, {})
        entry, = hass.config_entries.async_entries(DOMAIN)
        with patch.object(client,"_context",return_value=object()), patch.object(client.Client,"request",return_value=(200,sample())):
            await hass.config_entries.async_setup(entry.entry_id)
            check(entry.data["host"]=="10.1.2.3" and entry.options[CONF_SIDEBAR] is False and
                  not panels(hass,True)[PANEL]["show_in_sidebar"], "stored host and hidden preference survive a new Core instance")
            removed_id = entry.entry_id
            await hass.config_entries.async_remove(removed_id)
            await hass.async_block_till_done()
            check(not hass.config_entries.async_entries(DOMAIN) and not frontend.async_panel_exists(hass,PANEL)
                  and hass.data[DOMAIN].active is None, "removing the entry detaches panel and runtime")
    async with core(f) as hass:
        await integration.async_setup(hass, {})
        check(not hass.config_entries.async_entries(DOMAIN) and not frontend.async_panel_exists(hass,PANEL),
              "removed entry stays absent after a new Core instance")
    import_dir = TEMP/"legacy"
    import_dir.mkdir()
    async with core(import_dir) as hass:
        await integration.async_setup(hass,{})
        for bad in ({}, {"host":"not-an-ip"}):
            refused = await hass.config_entries.flow.async_init(DOMAIN, context={"source":"import"}, data=bad)
            assert refused["type"] == "abort" and refused["reason"] == "invalid_host"
        check(not hass.config_entries.async_entries(DOMAIN), "incomplete or invalid legacy config never creates an entry")
        legacy = {DOMAIN: {"host": HOST}}
        ce = hass.config_entries
        await integration.async_setup(hass, legacy)
        await hass.async_block_till_done()
        entry, = ce.async_entries(DOMAIN)
        check(entry.source == "import" and entry.state == ConfigEntryState.SETUP_RETRY and not frontend.async_panel_exists(hass,PANEL),
              "offline YAML import stays pending, never exposes a broken panel")
        with patch.object(client,"_context",return_value=object()), patch.object(client.Client,"request",return_value=(200,sample())):
            await ce.async_reload(entry.entry_id)
            await integration.async_setup(hass,legacy)
            await hass.async_block_till_done()
            check(entry.state==ConfigEntryState.LOADED and len(ce.async_entries(DOMAIN))==1 and entry.data["host"]==HOST,
                  "YAML retry imports exactly one entry without writing files")
            check(not (import_dir/DOMAIN).exists() and legacy=={DOMAIN:{"host":HOST}},"migration leaves storage and YAML unchanged")
            await ce.async_unload(entry.entry_id)
    # The cross-stack test in webos/test also exercises this without
    # mocking the public exchange, the TV controller or TLS.
    fresh_dir = TEMP/"fresh-install"
    fresh_dir.mkdir()
    async with core(fresh_dir) as hass:
        await integration.async_setup(hass, {})
        ce = hass.config_entries
        flow = await ce.flow.async_init(DOMAIN, context={"source": "user"})
        await ce.flow.async_configure(flow["flow_id"], {"host":HOST})
        with patch.object(pairing, "_exchange", exchange), patch.object(pairing, "_issue", side_effect=ValueError()):
            refused = await ce.flow.async_configure(flow["flow_id"], {})
            check(refused["errors"] == {"base":"pair_failed"} and not (fresh_dir/DOMAIN).exists(),
                  "issuance failure is retryable and writes nothing")
        with patch.object(pairing, "_exchange", exchange), patch.object(client.Client, "request", return_value=(200, sample())):
            confirm = await ce.flow.async_configure(flow["flow_id"], {})
            check(confirm["step_id"] == "confirm" and set(confirm["description_placeholders"]) == {"code"}
                  and not (fresh_dir/DOMAIN).exists(), "comparison form exposes only the public fingerprint")
            paired = await ce.flow.async_configure(flow["flow_id"], {"approved":True})
            await hass.async_block_till_done()
            active = pairing._profile(fresh_dir/DOMAIN, "active")
            check(paired["type"] == "create_entry" and {p.name for p in active.iterdir()} == set(pairing._FILES),
                  "fresh setup persists only the three HA files")
            fresh_entry = paired["result"]
            check(fresh_entry.state == ConfigEntryState.LOADED,
                  "automatically paired entry loads")
            await ce.async_unload(fresh_entry.entry_id)
    async with core(fresh_dir) as hass:
        await integration.async_setup(hass, {})
        fresh_entry, = hass.config_entries.async_entries(DOMAIN)
        with patch.object(client.Client, "request", return_value=(200, sample())):
            await hass.config_entries.async_setup(fresh_entry.entry_id)
            check(fresh_entry.state == ConfigEntryState.LOADED and
                  pairing._profile(fresh_dir/DOMAIN, "active") == active,
                  "generated credentials persist across a new Core instance")
            await hass.config_entries.async_unload(fresh_entry.entry_id)
    print("PASS",len(checks))


if __name__ == "__main__":
    asyncio.run(run())
