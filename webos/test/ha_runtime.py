"""Local HA Core, real auth/HTTP/panel, real mTLS, simulated webOS and clock."""
import asyncio
import hashlib
import json
import os
import secrets
import ssl
import sys
import tempfile
from http.client import HTTPSConnection
from importlib.metadata import version
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
os.umask(0o077)
(ROOT / '.local').mkdir(exist_ok=True, mode=0o700)
TEMP = Path(tempfile.mkdtemp(prefix='ha-', dir=ROOT / '.local'))
for env in ('TMPDIR', 'TEMP', 'TMP', 'XDG_CACHE_HOME'):
    os.environ[env] = str(TEMP)
tempfile.tempdir = str(TEMP)
sys.path.insert(0, str(ROOT.parent))

from aiohttp.test_utils import TestClient, TestServer
from certificates import issue
from homeassistant import auth, config_entries, loader
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.components import frontend
from homeassistant.components.http import HomeAssistantHTTP
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers import device_registry, entity_registry, frame, translation
from PIL import Image, PngImagePlugin

import custom_components
from custom_components import tv_time_watch as integration
from custom_components.tv_time_watch import client as client_module


def require(value, label):
    if not value:
        raise AssertionError(label)
    print('OK', label, flush=True)


class Bridge:
    async def start(self):
        self.child = await asyncio.create_subprocess_exec(
            os.environ.get('TV_TIME_WATCH_NODE', 'node'), str(ROOT / 'test/bridge.cjs'), str(TEMP / 'tv'),
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
        self.port = await self.send('online')

    async def send(self, op, **kwargs):
        self.child.stdin.write((json.dumps(dict(op=op, **kwargs)) + '\n').encode())
        await self.child.stdin.drain()
        return json.loads(await asyncio.wait_for(self.child.stdout.readline(), timeout=10))

    async def stop(self):
        self.child.stdin.close()
        require(await asyncio.wait_for(self.child.wait(), timeout=10) == 0, 'test bridge shutdown')


def certificates(port, certs):
    ctx = ssl.create_default_context(cafile=str(TEMP / 'ha/ca.pem'))
    if certs:
        ctx.load_cert_chain(certs / 'ha.pem', certs / 'ha.key')
    conn = HTTPSConnection('127.0.0.1', port, context=ctx, timeout=3)
    try:
        conn.request('GET', '/status')
        conn.getresponse().read()
    except (ssl.SSLError, ConnectionResetError):
        return True
    finally:
        conn.close()
    return False


async def exercise(bridge, tv_first):
    if not tv_first:
        await bridge.send('offline')
    folder = TEMP / ('tv-first' if tv_first else 'ha-first')
    folder.mkdir()
    hass = HomeAssistant(str(folder))
    try:
        device_registry.async_setup(hass)
        await device_registry.async_load(hass)
        loader.async_setup(hass)
        frame.async_setup(hass)
        translation.async_setup(hass)
        hass.config_entries = config_entries.ConfigEntries(hass, {})
        await hass.config_entries.async_initialize()
        await entity_registry.async_get(hass).async_load()
        component = await hass.async_add_executor_job(loader.Integration.resolve_from_root, hass, custom_components, integration.DOMAIN)
        hass.data[loader.DATA_INTEGRATIONS][integration.DOMAIN] = component
        hass.config.components.update({'http', 'panel_custom', 'frontend', integration.DOMAIN})
        store = auth.auth_store.AuthStore(hass)
        await store.async_load()
        hass.auth = auth.AuthManager(hass, store, {}, {})
        hass.http = HomeAssistantHTTP(hass, None, None, None, ['127.0.0.1'], 0, [], 'modern')
        await hass.http.async_initialize(cors_origins=[], use_x_forwarded_for=False, login_threshold=-1,
                                         is_ban_enabled=False, use_x_frame_options=True)
        await hass.async_start()
        pairing=folder/integration.DOMAIN
        pairing.mkdir(mode=0o700)
        for name in ('ca.pem','ha.pem','ha.key'):
            (pairing/name).write_bytes((TEMP/'ha'/name).read_bytes())
            (pairing/name).chmod(0o600)
        original = {file.name:file.read_bytes() for file in pairing.iterdir()}
        legacy = {integration.DOMAIN: {'host':'192.168.10.12'}}
        require(await integration.async_setup(hass, {} if tv_first else legacy),
                'async_setup: ' + ('TV first' if tv_first else 'HA first'))
        if tv_first:
            flow = await hass.config_entries.flow.async_init(integration.DOMAIN, context={'source':'user'})
            result = await hass.config_entries.flow.async_configure(flow['flow_id'],legacy[integration.DOMAIN])
            require(result['type']=='create_entry', 'new config flow validates real mTLS without YAML')
        await hass.async_block_till_done()
        entry, = hass.config_entries.async_entries(integration.DOMAIN)
        if not tv_first:
            require(entry.state==config_entries.ConfigEntryState.SETUP_RETRY and not hass.data[integration.DOMAIN].active,
                    'offline HA startup waits for a verified TV')
            await bridge.send('online')
            require(await hass.config_entries.async_reload(entry.entry_id), 'retry with original certificates')
        panel = hass.data[frontend.DATA_PANELS]['tv-time-watch']
        require(original == {file.name:file.read_bytes() for file in pairing.iterdir()},
                'legacy files unchanged: ' + ('config flow' if tv_first else 'YAML import and retry'))
        require(panel.require_admin and panel.sidebar_title=='TV Time Watch' and panel.sidebar_icon=='mdi:television', 'admin-only custom panel registered')

        contexts = {}

        async def headers(group):
            user = await hass.auth.async_create_user('test', group_ids=[group])
            contexts[group] = Context(user_id=user.id)
            refresh = await hass.auth.async_create_refresh_token(user, client_id='http://127.0.0.1/')
            return {'Authorization': 'Bearer ' + hass.auth.async_create_access_token(refresh)}

        admin, member = await headers(GROUP_ID_ADMIN), await headers(GROUP_ID_USER)
        async with TestClient(TestServer(hass.http.app, host='127.0.0.1')) as http:
            url = '/api/tv_time_watch'
            require((await http.get(url)).status == 401, 'anonymous denied by HA')
            require((await http.get(url, headers=member)).status == 403 and
                    (await http.post(url, json={}, headers=member)).status == 403, 'non-admin read and write denied')
            js = await http.get(integration.MODULE, headers=admin)
            require(js.status == 200 and 'tv-time-watch-panel' in await js.text(), 'panel JS served by HA')

            async def request(data=None, status=200):
                res = await (http.get(url, headers=admin) if data is None else http.post(url, headers=admin, json=data))
                if res.status != status:
                    raise AssertionError(f'HTTP {res.status} expected {status}')
                value = await res.json()
                cache = value.pop('ha_cache', None)  # Durable-cache assertions are in offline.py.
                if status == 200:
                    assert value.pop('ha_tv') == entry.runtime_data.tv
                    observation = value.pop('ha_monitor')
                    assert observation['state'] == entry.runtime_data.monitor['state']
                    assert observation['checked_at'] == entry.runtime_data.checked_at
                    if cache is not None:
                        assert cache['online'] == (entry.runtime_data.data is not None and observation['state'] == 'connected')
                if {'pin', 'salt', 'digest', 'access'} & value.keys():
                    raise AssertionError('sensitive field returned')
                return value

            def cmd(state, op, value=None):
                result = {k: state[k] for k in ('instance', 'version', 'protocol')}
                result['op'] = op
                if value is not None:
                    result['value'] = value
                return result

            if not tv_first:
                restored = await request()
                require(restored['extra_seconds'] == 60, 'read persisted TV configuration after reconnect')
                require(restored['apps'][1]['id']=='org.example.player' and not restored['apps'][1]['track'] and
                        restored['used_seconds_today']==4.5, 'selected apps and shared usage survive HA restart')
                await hass.config_entries.async_unload(entry.entry_id)
                return
            s = await request()
            require(not s['enabled'] and s['remaining_seconds'] == 4200, 'default status')
            require(s['apps']==[{'id':'youtube.leanback.v4','name':'YouTube','track':True}], 'default app selection')
            entities = entity_registry.async_entries_for_config_entry(entity_registry.async_get(hass), entry.entry_id)
            require(len(entities) == 8 and len({e.device_id for e in entities}) == 1 and all(e.device_id and
                    e.unique_id.startswith(entry.entry_id+'_') for e in entities), 'eight entities on the paired device with permanent IDs')

            def sensor(key):
                return hass.states.get(next(e.entity_id for e in entities if e.unique_id == entry.entry_id+'_'+key)).state

            require(float(sensor('remaining_seconds')) == 4200 and sensor('tracking') == 'off' and
                    sensor('lock_reason') == 'none', 'sensors project the actual snapshot')
            catalog_url = url + '/apps'
            require((await http.get(catalog_url, headers=member)).status == 403 and
                    (await http.get(catalog_url)).status == 401 and
                    (await http.get(catalog_url+'?q=test', headers=admin)).status == 400, 'catalog admin and input checks')
            first = await (await http.get(catalog_url, headers=admin)).json()
            second = await (await http.get(catalog_url, headers=admin)).json()
            require(first['items'] == second['items'] == [] and not first['cached'] and second['cached'] and
                    first['instance'] == s['instance'] and await request() == s, 'on-demand cached mTLS catalog does not mutate policy')

            async def service(name, values=None, user=GROUP_ID_ADMIN):
                await hass.services.async_call(integration.DOMAIN, name, values or {}, blocking=True, context=contexts.get(user))

            for group in (GROUP_ID_USER, None):
                try:
                    await service('lock', user=group)
                except Unauthorized:
                    continue
                raise AssertionError('service authorization')
            require(await request() == s, 'member and anonymous services refused before mutation')
            legacy = {key:v for key,v in s.items() if key not in {'protocol','capabilities'}}
            legacy = client_module._status(legacy)
            with patch.object(entry.runtime_data.client, 'request', return_value=(200,legacy)) as old:
                try:
                    await service('grant', {'minutes':1})
                except HomeAssistantError:
                    pass
                else:
                    raise AssertionError('service accepted missing protocol')
                require(old.call_count == 1 and old.call_args.args == (None,) and
                        (await http.get(catalog_url, headers=admin)).status == 409,
                        'legacy status only: service stops before writing and catalog disabled')
            require(await request() == s, 'return from legacy status leaves usage and version intact')
            await service('lock')
            require(sensor('lock_reason') == 'manual' and sensor('locked') == 'on', 'admin service lock and entity update')
            await service('unlock')
            await service('new_session')
            await service('grant', {'minutes': 5})
            require(float(sensor('session_remaining_seconds')) == 2100 and float(sensor('remaining_seconds')) == 4500,
                    'service grant increases both limits')
            await service('reset_day')
            await service('parent_free')
            require(sensor('parent_free') == 'on' and float(sensor('remaining_seconds')) == 4200, 'service reset and free viewing')
            s = await request(cmd(await request(), 'stop_parent_free'))
            await service('parent_free', {'minutes':'30'})
            require((await request())['free_remaining_seconds']==1800, 'frontend selector value maps to 30 minutes')
            s = await request(cmd(await request(), 'stop_parent_free'))
            await request({k:v for k,v in cmd(s, 'lock').items() if k!='protocol'}, status=400)
            require(await request() == s, 'missing write protocol fails closed')
            for bad in ({'sleep_end':'24:00'}, {'session_gap_minutes':True}, {'bonus_options':[1,1]},
                        {'daily_quota_seconds':0,'daily_quota_weekend_seconds':60}):
                await request(cmd(s,'configure',bad), status=400)
            require(await request() == s, 'invalid mixed settings never apply')
            image_url = url + '/wallpaper'

            async def photo(state, raw, status=200, user=admin):
                headers = {**user, 'Content-Type':'application/octet-stream', 'X-TV-Action':'upload' if raw else 'remove',
                           **{'X-TV-'+k: str(state[k]) for k in ('version','protocol','instance')}}
                reply = await http.post(image_url, headers=headers, data=raw)
                assert reply.status == status, (reply.status, status)
                if status == 200:
                    value = await reply.json()
                    assert value.pop('ha_tv') == entry.runtime_data.tv
                    observation = value.pop('ha_monitor')
                    assert observation['state'] == 'connected' and observation['checked_at'] == entry.runtime_data.checked_at
                    return value

            await photo(s, b'bad', 403, member)
            await photo(s, b'bad', 400)
            for kind in ('JPEG','PNG','WEBP'):
                raw = BytesIO()
                meta = PngImagePlugin.PngInfo()
                meta.add_text('note','private-tag')
                Image.new('RGB', (32, 16), 'navy').save(raw, kind, pnginfo=meta, exif=b'Exif\0\0private-tag',
                                                         xmp=b'private-tag', comment=b'private-tag')
                prev = s
                s = await photo(s, raw.getvalue())
                await photo(prev, b'', 409)
                await photo(s, raw.getvalue()[:25], 400)
                saved = await bridge.send('image')
                require(saved == {'format': 'image/'+kind.lower(), 'clean': True} and s['background']=='custom'
                        and await request() == s, kind+' stripped, corrupted and stale writes preserve last image')
            require(await hass.config_entries.async_reload(entry.entry_id), 'reload while custom wallpaper is installed')
            s = await request()
            require(s['background']=='custom' and await bridge.send('image')==saved,
                    'custom wallpaper survives HA reload on the Monitor')
            s = await photo(s, b'')
            require(s['background']=='mountains' and not await bridge.send('image'), 'remove custom image returns to default')
            selected = [*s['apps'],{'id':'org.example.player','name':'Phim gia đình','track':True}]
            s=await request(cmd(s,'configure',{'apps':selected}))
            require(s['apps']==selected and s['remaining_seconds']==4200, 'select a second app over mTLS')
            await request(cmd(s,'configure',{'apps':[{'id':'com.webos.app.home','name':'Home','track':True}]}),status=400)
            require((await request())['apps']==selected, 'protected ID refused, no change')
            s = await request(cmd(s, 'configure', {'enabled': True, 'session_limit_seconds':600,
                              'daily_quota_seconds':2400, 'reset_minute':360, 'message':'Đến giờ nghỉ'}))
            require(s['enabled'] and s['session_remaining_seconds'] == 600 and s['reset_minute'] == 360,
                    'enable, settings and times')
            s = await request(cmd(s, 'lock'))
            require(s['locked'] and s['manual_lock'], 'manual lock')
            s = await request(cmd(s, 'unlock'))
            require(not s['locked'], 'manual unlock')
            s = await request(cmd(s, 'new_session'))
            require(not s['session_used_seconds'] and s['remaining_seconds']==2400, 'start session over mTLS')
            await bridge.send('offline')
            await request(cmd(s, 'grant', 500), status=503)
            require(all(hass.states.get(e.entity_id).attributes.get('last_known') for e in entities
                        if not e.unique_id.endswith(('_foreground','_tracking')))
                    and sensor('foreground') == sensor('tracking') == 'unavailable',
                    'offline policy remains last-known; current app/counting are unavailable, not cached active states')
            try:
                await service('grant', {'minutes':1})
            except HomeAssistantError:
                require(True, 'offline service fails without retaining the command')
            else:
                raise AssertionError('offline service succeeded')
            require(await bridge.send('view') == 2.5, 'local metering with HA connection lost')
            await bridge.send('online')
            s = await request()
            require(s['remaining_seconds'] == 2397.5 and s['extra_seconds'] == 0, 'no retained commands after reconnect')
            responses = await asyncio.gather(*(http.post(url, headers=admin, json=cmd(s,'grant',60)) for _ in range(3)))
            require(sorted(r.status for r in responses) == [200,409,409], 'concurrent writes: one accepted, two conflicts')
            for res in responses:
                await res.read()
            await request(cmd(s, 'lock'), status=409)
            s = await request()
            require(s['extra_seconds'] == 60 and not s['locked'], 'stale write ignored, grant applied once')
            pin = str(secrets.randbelow(1000000)).zfill(6)
            salt = secrets.token_bytes(16)
            digest = hashlib.pbkdf2_hmac('sha256', pin.encode(), salt, 600000)
            await request(cmd(s, 'reset_pin', 'invalid'), status=400)
            s = await request(cmd(s, 'reset_pin', {'salt':salt.hex(), 'digest':digest.hex()}))
            require(await bridge.send('verify', pin=pin) and s['used_seconds_today'] == 2.5, 'HA PIN reset and TV verification')
            require(await bridge.send('player'), 'second app tracked after PIN reset')
            s = await request()
            require(s['tracking'] and s['foreground']==selected[1]['id'] and s['selectable'] and
                    s['session_used_seconds']==s['used_seconds_today']==4.5, 'live foreground and shared timers over mTLS')
            selected[1]['track'] = False
            s = await request(cmd(s,'configure',{'apps':selected}))
            require(not s['tracking'] and s['apps']==selected and not await bridge.send('player'), 'toggle takes effect in place')
            require(await hass.config_entries.async_reload(entry.entry_id) and (await request())['apps']==selected and
                    original == {file.name:file.read_bytes() for file in pairing.iterdir()}, 'reload with unchanged mTLS and apps')
            s = await request(cmd(s, 'configure', {'enabled':False}))
            require(not s['enabled'] and s['extra_seconds'] == 60, 'disable preserves usage and grant')
            await bridge.send('timeout')
            require((await request())['version'] == s['version'] and entry.runtime_data.data is None,
                    'real five-second TLS timeout returns marked last-known snapshot, not live data')
            await bridge.send('online')
            require((await request())['version'] == s['version'], 'online after timeout')
            require(await hass.config_entries.async_unload(entry.entry_id), 'unload after TLS operations')
    finally:
        await hass.async_stop(force=True)


async def main():
    print('HA Core', version('homeassistant'), 'Python', sys.version.split()[0])
    require(integration.DOMAIN == 'tv_time_watch', 'component import')
    issue(TEMP, '127.0.0.1')
    other = TEMP / 'other'
    other.mkdir()
    issue(other, '127.0.0.1')
    bridge = Bridge()
    await bridge.start()
    try:
        require(await asyncio.to_thread(certificates, bridge.port, None), 'missing client certificate refused')
        require(await asyncio.to_thread(certificates, bridge.port, other / 'ha'), 'foreign client certificate refused')
        try:
            await asyncio.to_thread(certificates_with_wrong_ca, bridge.port, other/'ha')
        except ssl.SSLCertVerificationError:
            require(True, 'untrusted TV certificate refused')
        else:
            raise AssertionError('untrusted TV accepted')
        # Only the final TCP endpoint is substituted. Never send a request to a LAN address.
        def loopback(client):
            assert client.host == '192.168.10.12'
            return HTTPSConnection('127.0.0.1', bridge.port, context=client.context, timeout=5)
        with patch.object(client_module.Client,'_connection',loopback):
            await exercise(bridge, True)
            await exercise(bridge, False)
    finally:
        await bridge.stop()


def certificates_with_wrong_ca(port, folder):
    ctx = client_module._context(folder)
    conn = HTTPSConnection('127.0.0.1', port, context=ctx, timeout=3)
    try:
        conn.request('GET','/status')
        conn.getresponse().read()
    finally:
        conn.close()


if __name__ == '__main__':
    asyncio.run(main())
