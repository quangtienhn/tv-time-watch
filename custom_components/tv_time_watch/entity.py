"""Read-only projections of one authenticated monitor snapshot."""

from homeassistant.core import callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity

from .const import DOMAIN


class MonitorEntity(Entity):
    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, entry, key):
        self.runtime = entry.runtime_data
        self.key = key
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.unique_id or DOMAIN)})

    @property
    def available(self):
        return self.key in (self.runtime.data or {})

    async def async_added_to_hass(self):
        await super().async_added_to_hass()

        @callback
        def update():
            self.async_write_ha_state()

        self.runtime.listeners.add(update)
        self.async_on_remove(lambda: self.runtime.listeners.discard(update))
