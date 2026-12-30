"""Monitor flags, without a local policy engine."""

from homeassistant.components.binary_sensor import BinarySensorEntity

from .entity import MonitorEntity


class WatchFlag(MonitorEntity, BinarySensorEntity):
    @property
    def is_on(self):
        return (self.runtime.snapshot or {}).get(self.key)


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities(WatchFlag(entry, key) for key in ("locked", "parent_free", "tracking"))
