"""Run HA Core's actual flow/entry managers, HTTP middleware and frontend registry locally."""

import os
import sys
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.umask(0o077)
work = ROOT / ".test-data"
work.mkdir(mode=0o700, exist_ok=True)
TEMP = Path(tempfile.mkdtemp(prefix="core-", dir=work))
for env in ("TMPDIR", "TEMP", "TMP", "XDG_CACHE_HOME", "PYTHONPYCACHEPREFIX"):
    os.environ[env] = str(TEMP)
tempfile.tempdir = str(TEMP)

from homeassistant import auth, config_entries, loader
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.components.config import config_entries as config_views
from homeassistant.components.http import HomeAssistantHTTP
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry, entity_registry, frame, translation
from homeassistant.setup import async_setup_component

from custom_components import tv_time_watch as integration


async def headers(hass, admin):
    group = GROUP_ID_ADMIN if admin else GROUP_ID_USER
    user = await hass.auth.async_create_user("local test", group_ids=[group])
    refresh = await hass.auth.async_create_refresh_token(user, client_id="http://127.0.0.1/")
    return {"Authorization": "Bearer " + hass.auth.async_create_access_token(refresh)}


@asynccontextmanager
async def core(folder):
    hass = HomeAssistant(str(folder))
    try:
        loader.async_setup(hass)
        frame.async_setup(hass)
        translation.async_setup(hass)
        device_registry.async_setup(hass)
        await device_registry.async_load(hass)
        store = auth.auth_store.AuthStore(hass)
        await store.async_load()
        hass.auth = auth.AuthManager(hass, store, {}, {})
        hass.config_entries = config_entries.ConfigEntries(hass, {})
        await hass.config_entries.async_initialize()
        await entity_registry.async_get(hass).async_load()
        hass.http = HomeAssistantHTTP(hass, None, None, None, ["127.0.0.1"], 0, [], "modern")
        await hass.http.async_initialize(cors_origins=[], use_x_forwarded_for=False, login_threshold=-1,
                                         is_ban_enabled=False, use_x_frame_options=True)
        hass.http.register_view(config_views.ConfigManagerAvailableFlowView())
        hass.http.register_view(config_views.ConfigManagerFlowIndexView(hass.config_entries.flow))
        hass.http.register_view(config_views.ConfigManagerFlowResourceView(hass.config_entries.flow))
        hass.http.register_view(config_views.OptionManagerFlowIndexView(hass.config_entries.options))
        hass.http.register_view(config_views.OptionManagerFlowResourceView(hass.config_entries.options))
        component = (await loader.async_get_custom_components(hass))[integration.DOMAIN]
        assert component.config_flow and component.single_config_entry
        # Do not start discovery, external HTTP listeners, frontend downloads or a production profile.
        hass.config.components.update({"http", "panel_custom", "frontend", integration.DOMAIN})
        assert await async_setup_component(hass, "brands", {})
        await hass.async_start()
        yield hass
    finally:
        await hass.async_stop(force=True)
