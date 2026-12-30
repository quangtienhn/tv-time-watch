"""Time values are seconds reported by the TV. Unlimited has no finite value."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.const import UnitOfTime

from .entity import MonitorEntity

LIMITS = {"session_remaining_seconds": "session_limit_seconds", "remaining_seconds": "daily_quota_seconds"}


class WatchSensor(MonitorEntity, SensorEntity):
    def __init__(self, entry, key):
        super().__init__(entry, key)
        if key.endswith("seconds") or key == "used_seconds_today":
            self._attr_device_class = SensorDeviceClass.DURATION
            self._attr_native_unit_of_measurement = UnitOfTime.SECONDS

    @property
    def native_value(self):
        data = self.runtime.snapshot or {}
        if self.key in LIMITS and data.get(LIMITS[self.key]) == 0:
            return None
        if self.key == "lock_reason" and self.available:
            return data[self.key] or "none"
        return data.get(self.key)


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities(WatchSensor(entry, key) for key in (*LIMITS, "used_seconds_today", "foreground", "lock_reason"))
