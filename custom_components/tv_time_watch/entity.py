"""Read-only projections of one authenticated monitor snapshot."""

import re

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


def valid_power_entity(hass, entity_id):
    """Only an explicitly chosen power sensor, never connectivity/media_player."""
    if not isinstance(entity_id, str) or not re.fullmatch(r"binary_sensor\.[a-z0-9_]+", entity_id):
        return False
    state = hass.states.get(entity_id) if hass else None
    return bool(state and state.attributes.get("device_class") == "power")


def power_observation(hass, entity_id):
    """HA-side evidence only. Never infer TV power from monitor health or cache."""
    result = {"power": "unknown", "source": entity_id, "updated_at": None,
              "evidence": "unverified", "reason": "not_configured"}
    if not entity_id:
        return result
    if not valid_power_entity(hass, entity_id):
        return {**result, "reason": "invalid_power_sensor"}
    state = hass.states.get(entity_id)
    result["updated_at"] = state.last_updated.isoformat()
    if state.attributes.get("restored"):
        return {**result, "reason": "restored"}
    if state.state not in ("on", "off"):
        return {**result, "reason": "unavailable"}
    return {**result, "power": state.state, "evidence": "configured_power_sensor", "reason": None}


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
            return bool(self.runtime.data is not None and data.get("ready") and data.get("foreground")
                        and getattr(self.runtime, "tv", {}).get("power") != "off")
        # ready/degraded describe webOS observation and enforcement, not the
        # authenticated policy snapshot. tracking=False is useful while idle.
        return not (self.key == "tracking" and (self.runtime.data is None or
                                               getattr(self.runtime, "tv", {}).get("power") == "off"))

    @property
    def extra_state_attributes(self):
        observational = self.key in ("foreground", "tracking")
        if not self.available and not observational:
            return None
        data = getattr(self.runtime, "snapshot", self.runtime.data) or {}
        fields = ATTRIBUTES.get(self.key, ())
        attributes = {k: data[k] for k in fields if k in data}
        cache = getattr(self.runtime, "cache", None)
        if cache:
            attributes.update(last_known=self.runtime.data is None, monitor_online=self.runtime.data is not None,
                              last_updated=cache.state["updated_at"], pending_config=len(cache.pending))
        if observational:
            tv = getattr(self.runtime, "tv", {})
            attributes.update(tv_power=tv.get("power", "unknown"), tv_power_source=tv.get("source"),
                              tv_power_updated_at=tv.get("updated_at"),
                              foreground_current=bool(self.available and tv.get("power") == "on"
                                                      and data.get("ready") and data.get("foreground")),
                              last_known_foreground=data.get("foreground"))
        return attributes or None

    async def async_added_to_hass(self):
        await super().async_added_to_hass()

        @callback
        def update():
            self.async_write_ha_state()

        self.runtime.listeners.add(update)
        self.async_on_remove(lambda: self.runtime.listeners.discard(update))
