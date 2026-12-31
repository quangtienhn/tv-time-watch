"""TV Time Watch config, legacy import, reconfiguration and sidebar options."""

import probatio as vol
from homeassistant import config_entries
from homeassistant.const import CONF_HOST
from homeassistant.core import callback
from homeassistant.helpers import selector

from . import pairing
from .client import PairingError, address
from .const import (
    CONF_POLL_INTERVAL,
    CONF_POWER_ENTITY,
    CONF_SIDEBAR,
    DEFAULT_POLL_INTERVAL,
    DOMAIN,
    MAX_POLL_INTERVAL,
    MIN_POLL_INTERVAL,
    NAME,
)
from .entity import valid_power_entity


class TVTimeWatchConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1
    _offer = None
    _expiry = None

    @callback
    def _discard(self):
        self._offer = None
        if self._expiry:
            self._expiry.cancel()
            self._expiry = None

    @callback
    def async_remove(self):
        self._discard()
        super().async_remove()

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return TVTimeWatchOptionsFlow()

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")
        return await self._pair("user", user_input)

    async def async_step_reconfigure(self, user_input=None):
        return await self._pair("reconfigure", user_input)

    async def _pair(self, step, user_input):
        errors = {}
        self._entry = self._get_reconfigure_entry() if step == "reconfigure" else None
        suggested = self._entry.data.get(CONF_HOST) if self._entry else None
        if user_input is not None:
            try:
                suggested = self._host = address(user_input[CONF_HOST])
            except (KeyError, ValueError):
                errors[CONF_HOST] = "invalid_host"
            else:
                if user_input.get("replace") is True:
                    return await self.async_step_pair()
                try:
                    await self.hass.async_add_executor_job(pairing.connect, self._host, self.hass.config.path(DOMAIN))
                except PairingError as err:
                    if str(err) == "missing_files":
                        return await self.async_step_pair()
                    errors["base"] = str(err)
                else:
                    return await self._complete()
        fields = {vol.Required(CONF_HOST): str}
        if self._entry or "base" in errors:
            fields[vol.Optional("replace", default=False)] = bool
        schema = vol.Schema(fields)
        if suggested:
            schema = self.add_suggested_values_to_schema(schema, {CONF_HOST: suggested})
        return self.async_show_form(step_id=step, data_schema=schema, errors=errors)

    async def async_step_pair(self, user_input=None):
        errors = {}
        if user_input is not None:
            if not self._entry:
                await self.async_set_unique_id(DOMAIN)
                self._abort_if_unique_id_configured()
            try:
                self._offer = await self.hass.async_add_executor_job(pairing.begin, self._host)
            except PairingError as err:
                errors["base"] = str(err)
            else:
                self._expiry = self.hass.loop.call_later(90, self._discard)
                return await self.async_step_confirm()
        return self.async_show_form(step_id="pair", data_schema=vol.Schema({}), errors=errors,
                                    description_placeholders={"host": self._host})

    async def async_step_confirm(self, user_input=None):
        offer = self._offer
        if not offer:
            return self.async_abort(reason="pair_expired")
        if user_input is not None:
            self._discard()
            if user_input.get("approved") is not True:
                return self.async_abort(reason="pair_cancelled")
            if not self._entry and self._async_current_entries():
                return self.async_abort(reason="already_configured")
            try:
                await self.hass.async_add_executor_job(pairing.finish, offer, self.hass.config.path(DOMAIN))
            except PairingError as err:
                return self.async_abort(reason="pair_expired" if str(err) == "pair_expired" else "pair_incomplete")
            return await self._complete()
        return self.async_show_form(step_id="confirm", description_placeholders={"code": offer.code},
                                    data_schema=vol.Schema({vol.Required("approved", default=False): bool}))

    async def _complete(self):
        if self._entry:
            if self._entry.data.get(CONF_HOST) == self._host or not hasattr(self._entry, "runtime_data"):
                self.hass.config_entries.async_schedule_reload(self._entry.entry_id)
            return self.async_update_and_abort(self._entry, data_updates={CONF_HOST: self._host})
        return await self._create(self._host)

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


class TVTimeWatchOptionsFlow(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        options = self.config_entry.options
        errors = {}
        if user_input is not None:
            clear = user_input.get("clear_power_sensor") is True
            entity_id = None if clear else user_input.get(CONF_POWER_ENTITY, options.get(CONF_POWER_ENTITY))
            if entity_id and not valid_power_entity(self.hass, entity_id):
                errors[CONF_POWER_ENTITY] = "invalid_power_sensor"
            else:
                updated = {**options, **user_input}
                updated.pop("clear_power_sensor", None)
                if not entity_id:
                    updated.pop(CONF_POWER_ENTITY, None)
                return self.async_create_entry(title="", data=updated)
        return self.async_show_form(step_id="init", data_schema=vol.Schema({
            vol.Required(CONF_SIDEBAR, default=options.get(CONF_SIDEBAR, True)): bool,
            vol.Required(CONF_POLL_INTERVAL, default=options.get(CONF_POLL_INTERVAL, DEFAULT_POLL_INTERVAL)):
                vol.All(vol.Coerce(int), vol.Range(min=MIN_POLL_INTERVAL, max=MAX_POLL_INTERVAL)),
            vol.Optional(CONF_POWER_ENTITY, description={"suggested_value": options.get(CONF_POWER_ENTITY)}):
                selector.EntitySelector(selector.EntitySelectorConfig(filter=[
                    selector.EntityWithDeviceFilterSelectorConfig(domain="binary_sensor", device_class="power"),
                    selector.EntityWithDeviceFilterSelectorConfig(domain="media_player"),
                ])),
            vol.Optional("clear_power_sensor", default=False): bool,
        }), errors=errors)
