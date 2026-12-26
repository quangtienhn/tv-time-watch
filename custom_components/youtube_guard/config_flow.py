"""YGuard config, legacy import, reconfiguration and sidebar options."""

import probatio as vol
from homeassistant import config_entries
from homeassistant.const import CONF_HOST
from homeassistant.core import callback

from .client import PairingError, address, connect
from .const import CONF_SIDEBAR, DOMAIN, NAME


class YGuardConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return YGuardOptionsFlow()

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")
        return await self._pair("user", user_input)

    async def async_step_reconfigure(self, user_input=None):
        return await self._pair("reconfigure", user_input)

    async def _pair(self, step, user_input):
        errors = {}
        entry = self._get_reconfigure_entry() if step == "reconfigure" else None
        suggested = entry.data[CONF_HOST] if entry else None
        if user_input is not None:
            try:
                host = address(user_input[CONF_HOST])
                suggested = host
                await self.hass.async_add_executor_job(connect, host, self.hass.config.path(DOMAIN))
            except ValueError:
                errors[CONF_HOST] = "invalid_host"
            except PairingError as err:
                errors["base"] = str(err)
            else:
                if entry:
                    # A changed host is reloaded by the entry listener. A newly
                    # provisioned certificate can also change at the same IP.
                    if entry.data[CONF_HOST] == host or not hasattr(entry, "runtime_data"):
                        self.hass.config_entries.async_schedule_reload(entry.entry_id)
                    return self.async_update_and_abort(entry, data_updates={CONF_HOST: host})
                return await self._create(host)
        schema = vol.Schema({vol.Required(CONF_HOST): str})
        if suggested:
            schema = self.add_suggested_values_to_schema(schema, {CONF_HOST: suggested})
        return self.async_show_form(step_id=step, data_schema=schema, errors=errors)

    async def async_step_import(self, user_input):
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")
        try:
            host = address(user_input[CONF_HOST])
        except (KeyError, ValueError):
            return self.async_abort(reason="invalid_host")
        # Preserve an offline legacy installation as a pending entry. Actual
        # activation always checks mTLS in async_setup_entry, with HA retries.
        return await self._create(host)

    async def _create(self, host):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        return self.async_create_entry(title=NAME, data={CONF_HOST: host}, options={CONF_SIDEBAR: True})


class YGuardOptionsFlow(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        if user_input is not None:
            return self.async_create_entry(title="", data={CONF_SIDEBAR: user_input[CONF_SIDEBAR]})
        return self.async_show_form(step_id="init", data_schema=vol.Schema({
            vol.Required(CONF_SIDEBAR, default=self.config_entry.options.get(CONF_SIDEBAR, True)): bool,
        }))
