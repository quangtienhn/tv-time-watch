"""Durable HA display cache and declarative, field-scoped configuration intents.

This is not a policy engine or a command outbox. No PIN, key, allowance, usage,
lock action or replayable monitor command is stored here.
"""

from copy import deepcopy
from datetime import UTC, datetime

from homeassistant.helpers.storage import Store

from .client import _setting, _status
from .const import DOMAIN

FIELDS = frozenset({
    "enabled", "apps", "daily_quota_weekday_seconds", "daily_quota_weekend_seconds",
    "session_limit_weekday_seconds", "session_limit_weekend_seconds", "sleep_enabled",
    "sleep_start", "sleep_end", "session_gap_minutes", "bonus_options", "extra_step_seconds",
    "reset_minute", "background", "message", "show_remaining",
})
PHASES = {"queued", "sending", "failed", "uncertain", "conflict"}


def valid_changes(changes):
    return (isinstance(changes, dict) and bool(changes) and not changes.keys() - FIELDS
            and all(_setting(key, value) for key, value in changes.items()))


class ConfigCache:
    def __init__(self, hass, entry_id, binding, host):
        self.store = Store(hass, 1, f"{DOMAIN}.{entry_id}.cache", private=True, atomic_writes=True)
        self.binding, self.host = binding, host
        self.state = {"snapshot": None, "updated_at": None, "pending": {}, "revision": 0, "sync": "idle"}

    @property
    def snapshot(self):
        return self.state["snapshot"]

    @property
    def pending(self):
        return self.state["pending"]

    async def load(self):
        raw = await self.store.async_load()
        if not isinstance(raw, dict) or raw.get("binding") != self.binding or raw.get("host") != self.host:
            return
        try:
            snapshot = _status(raw["snapshot"])
            stamp = datetime.fromisoformat(raw["updated_at"])
            if stamp.tzinfo is None or type(raw["revision"]) is not int or raw["revision"] < 0:
                raise ValueError("invalid cache")
            pending = raw["pending"]
            if not isinstance(pending, dict) or len(pending) > len(FIELDS):
                raise ValueError("invalid pending")
            for key, item in pending.items():
                if (not isinstance(item, dict) or set(item) != {"base", "value", "phase"}
                        or not valid_changes({key: item["value"]}) or not _setting(key, item["base"])
                        or item["phase"] not in PHASES):
                    raise ValueError("invalid pending")
                if item["phase"] == "sending":
                    item["phase"] = "uncertain"
            self.state = {"snapshot": snapshot, "updated_at": stamp.isoformat(), "pending": pending,
                          "revision": raw["revision"], "sync": "pending" if pending else "idle"}
        except (KeyError, TypeError, ValueError, RecursionError):
            # Never recover corrupt cache as a new policy, or replay its contents.
            self.state = {"snapshot": None, "updated_at": None, "pending": {}, "revision": 0, "sync": "failed"}

    async def replace(self, state):
        await self.store.async_save({**deepcopy(state), "binding": self.binding, "host": self.host})
        self.state = state

    async def record(self, snapshot):
        await self.replace({**deepcopy(self.state), "snapshot": _status(snapshot),
                            "updated_at": datetime.now(UTC).isoformat()})

    async def stage(self, changes, revision):
        if type(revision) is not int or revision != self.state["revision"]:
            raise ValueError("revision")
        if not valid_changes(changes) or not self.snapshot or self.snapshot.get("protocol") != 3 or not self.snapshot.get("version"):
            raise ValueError("invalid")
        state = deepcopy(self.state)
        for key, value in changes.items():
            previous = state["pending"].get(key)
            if previous and previous["phase"] in ("sending", "uncertain"):
                raise ValueError("uncertain")
            base = previous["base"] if previous else self.snapshot[key]
            if value == base:
                state["pending"].pop(key, None)
            else:
                state["pending"][key] = {"base": deepcopy(base), "value": deepcopy(value), "phase": "queued"}
        state["revision"] += 1
        state["sync"] = "pending" if state["pending"] else "synced"
        await self.replace(state)

    async def mark(self, key, phase=None, *, remove=False):
        state = deepcopy(self.state)
        if remove:
            state["pending"].pop(key, None)
        else:
            state["pending"][key]["phase"] = phase
        state["revision"] += 1
        state["sync"] = ("synced" if not state["pending"] else
                         "failed" if any(v["phase"] != "queued" for v in state["pending"].values()) else "pending")
        await self.replace(state)

    async def resolve(self, key, choice, revision, fresh):
        if type(revision) is not int or revision != self.state["revision"] or key not in self.pending:
            raise ValueError("revision")
        if choice not in ("ha", "tv", "retry") or not fresh or not fresh.get("version"):
            raise ValueError("invalid")
        state = deepcopy(self.state)
        item = state["pending"][key]
        if choice == "tv" or fresh.get(key) == item["value"]:
            del state["pending"][key]
        else:
            if choice == "retry" and fresh.get(key) != item["base"]:
                raise ValueError("conflict")
            item.update(base=deepcopy(fresh[key]), phase="queued")
        state["revision"] += 1
        state["sync"] = "pending" if state["pending"] else "synced"
        await self.replace(state)

    def metadata(self, online):
        return {"online": online, "stale": not online, "source": "monitor" if online else "cache",
                "updated_at": self.state["updated_at"], "revision": self.state["revision"],
                "sync": self.state["sync"], "pending": deepcopy(self.pending)}
