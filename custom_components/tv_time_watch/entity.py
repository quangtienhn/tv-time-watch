"""Read-only projections of one authenticated monitor snapshot."""

from homeassistant.core import callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity

from .const import DOMAIN

ATTRIBUTES = {
    "session_remaining_seconds": ("session_limit_seconds", "extra_seconds"),
    "remaining_seconds": ("daily_quota_seconds", "extra_seconds"),
    "tracking": ("enabled",),
    "locked": ("manual_lock",),
}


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
        data = getattr(self.runtime, "snapshot", self.runtime.data) or {}
        if self.key not in data or not data.get("version") or data.get("lock_reason") == "recovery":
            return False
        if self.key.endswith("seconds") or self.key == "parent_free":
            return bool(data.get("calendar"))
        if self.key == "foreground":
            return bool(data.get("ready") and data.get("foreground"))
        # ready/degraded describe webOS observation and enforcement, not the
        # authenticated policy snapshot. tracking=False is useful while idle.
        return True

    @property
    def extra_state_attributes(self):
        if not self.available:
            return None
        data = getattr(self.runtime, "snapshot", self.runtime.data) or {}
        fields = ATTRIBUTES.get(self.key, ())
        attributes = {k: data[k] for k in fields if k in data}
        cache = getattr(self.runtime, "cache", None)
        if cache:
            attributes.update(last_known=self.runtime.data is None, monitor_online=self.runtime.data is not None,
                              last_updated=cache.state["updated_at"], pending_config=len(cache.pending))
        return attributes or None

    async def async_added_to_hass(self):
        await super().async_added_to_hass()

        @callback
        def update():
            self.async_write_ha_state()

        self.runtime.listeners.add(update)
        self.async_on_remove(lambda: self.runtime.listeners.discard(update))
