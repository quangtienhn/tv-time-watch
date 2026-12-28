"use strict";

// Asia/Ho_Chi_Minh is UTC+07 all year. No dependency on ICU, TV TZ or event timestamps.
const {validVerifier} = require("./pin.cjs");
const {validApps, validStoredApps, apps} = require("./apps.cjs");
const DAY = 86400000, OFFSET = 7 * 3600000, CHECKPOINT = 5000;
const iso = ms => new Date(ms).toISOString();
const day = (ms, reset = 0) => iso(ms + OFFSET - reset * 60000).slice(0, 10);
const validDay = s => typeof s === "string" && /^20[2-9]\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && iso(Date.parse(s)).slice(0, 10) === s;
const natural = v => Number.isSafeInteger(v) && v >= 0;
const validQuota = v => natural(v) && v >= 1 && v <= 86400;
const validBoot = v => typeof v === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(v);
const anchor = now => ({boot: now.boot, up: now.up, utc: now.wall});
const daily = s => Math.max(0, (s.daily_quota_seconds + s.extra_seconds) * 1000 - s.used_ms);
const session = s => Math.max(0, s.session_limit_seconds * 1000 - s.session_ms);
const remaining = s => Math.min(daily(s), session(s));
const validReset = n => natural(n) && n < 1440;
const settings = {
  enabled: v => typeof v === "boolean", session_limit_seconds: validQuota, daily_quota_seconds: validQuota,
  reset_minute: validReset, extra_step_seconds: validQuota, show_remaining: v => typeof v === "boolean",
  background: v => ["mountains", "ocean", "night", "custom"].includes(v),
  message: v => typeof v === "string" && v.trim().length > 0 && v.length <= 120 && !/[\x00-\x1f]/.test(v)
};
function validPatch(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0 &&
    Object.entries(value).every(([k,v]) => k === "apps" ? validApps(v) : Object.prototype.hasOwnProperty.call(settings, k) && settings[k](v));
}
function reason(s) {
  return s.recovery ? "recovery" : s.manual_lock ? "manual" : !daily(s) ? "daily_quota" :
    !session(s) ? "session_limit" : null;
}

function calculate(s) {
  s.lock_reason = reason(s);
  s.locked = !!s.lock_reason;
}

function initial(now, pin, patch = {enabled: false}) {
  if (!validPatch(patch) || !validVerifier(pin) || !validDay(day(now.wall))) throw Error("invalid initialization");
  const state = {schema: 2, revision: 1, applied: 1, enabled: false, daily_quota_seconds: 4200,
    session_limit_seconds: 1800, extra_step_seconds: 600, reset_minute: 0, show_remaining: true,
    message: "Hãy nhờ bố mẹ nhập mã để tiếp tục.", background: "mountains", ...patch,
    used_ms: 0, session_ms: 0, extra_seconds: 0, reserved_ms: 0, manual_lock: false, pin,
    last_reset_date: day(now.wall, patch.reset_minute), last_state_update: iso(now.wall),
    anchor: anchor(now), verified_utc: now.wall};
  calculate(state);
  return state;
}

function validate(s) {
  if (!s || s.schema !== 2 || !natural(s.revision) || !s.revision || !natural(s.applied) || !s.applied ||
      (s.apps !== undefined && !validStoredApps(s.apps)) ||
      !Object.entries(settings).every(([k, check]) => check(s[k])) || !validVerifier(s.pin) || s.recovery ||
      !natural(s.used_ms) || s.used_ms > 2 * DAY || !natural(s.session_ms) || s.session_ms > DAY ||
      !natural(s.extra_seconds) || s.extra_seconds > 86400 || typeof s.manual_lock !== "boolean" ||
      !natural(s.reserved_ms) || s.reserved_ms > Math.min(CHECKPOINT, remaining(s)) ||
      ((s.locked || !s.enabled) && s.reserved_ms !== 0) || s.locked !== !!reason(s) ||
      s.lock_reason !== reason(s) || !validDay(s.last_reset_date) ||
      typeof s.last_state_update !== "string" || !Number.isFinite(Date.parse(s.last_state_update)) ||
      !validBoot(s.anchor?.boot) || !natural(s.anchor.up) || !natural(s.anchor.utc) ||
      !natural(s.verified_utc) || s.verified_utc < s.anchor.utc || day(s.verified_utc) < s.last_reset_date)
    throw Error("invalid state");
  return s;
}

function publicState(s) {
  const config = Object.fromEntries(Object.keys(settings).map(k => [k, s[k]]));
  return {...config, apps: apps(s).map(a => ({...a})), version: s.applied, used_seconds_today: s.used_ms / 1000, session_used_seconds: s.session_ms / 1000,
    remaining_seconds: daily(s) / 1000, session_remaining_seconds: session(s) / 1000,
    available_seconds: s.locked ? 0 : remaining(s) / 1000, extra_seconds: s.extra_seconds, locked: s.locked,
    lock_reason: s.lock_reason, manual_lock: s.manual_lock, last_reset_date: s.last_reset_date};
}

function validCommand(c, s) {
  if (!c || c.version !== s.applied || s.recovery) return false;
  switch (c.op) {
    case "configure": return validPatch(c.value);
    case "grant": return validQuota(c.value) && s.extra_seconds + c.value <= 86400;
    case "reset_pin": return validVerifier(c.value);
    case "confirm_date": return validDay(c.value);
    case "new_session": return c.value === undefined && !s.manual_lock && daily(s) > 0;
    case "unlock": case "lock": return c.value === undefined;
    default: return false;
  }
}

function apply(s, c, now) {
  if (!validCommand(c, s)) throw Error("invalid");
  if (c.op === "configure") {
    const reset = c.value.reset_minute;
    if (reset != null && reset !== s.reset_minute) {
      // Changing the cut-off must not itself grant time or replay today's reset.
      const effective = day(s.verified_utc, reset);
      if (effective > s.last_reset_date) s.last_reset_date = effective;
    }
    Object.assign(s, c.value);
    if (c.value.apps) s.apps = c.value.apps.map(a => ({...a}));
  } else if (c.op === "grant") s.extra_seconds += c.value;
  else if (c.op === "lock") s.manual_lock = true;
  else if (c.op === "unlock") s.manual_lock = false;
  else if (c.op === "new_session") s.session_ms = 0;
  else if (c.op === "reset_pin") s.pin = c.value;
  else if (c.op === "confirm_date") {
    if (c.value !== day(now.wall) || c.value < s.last_reset_date) throw Error("invalid");
    s.anchor = anchor(now); s.verified_utc = now.wall;
  }
  s.applied++;
  calculate(s);
}

// Only the monitor writes the ledger after initialization. Exactly one elapsed interval
// is consumed per callback, before applying its transition. Never restore a live timer.
function ledger(state, save, log) {
  const s = state.recovery ? {...state} : validate({...state});
  let previous, dirty = false, renewAt = Infinity, trusted, mustSave = false;
  if (s.reserved_ms) {
    // A 5 s slice was precommitted before viewing. Consume only that slice on
    // abrupt death, never infer usage from the duration of the outage.
    s.used_ms += s.reserved_ms; s.session_ms += s.reserved_ms; s.reserved_ms = 0;
    calculate(s); dirty = mustSave = true;
    log("reserved_slice_recovered");
  }

  function calendar(now) {
    if (s.anchor.boot !== now.boot) {
      // No continuous uptime across boots. Only the validated system-time getter
      // on a fresh snapshot or an explicit parent confirmation can re-anchor it.
      if (!natural(now.serviceUtc) || Math.abs(now.wall - now.serviceUtc) > 2000 || now.serviceUtc < s.verified_utc ||
          now.wall < s.verified_utc || now.wall - s.verified_utc > 7 * DAY) return null;
      s.anchor = anchor({...now, wall: Math.min(now.wall, now.serviceUtc)});
      dirty = true;
    }
    const projected = s.anchor.utc + now.up - s.anchor.up;
    if (now.up < s.anchor.up || projected < s.verified_utc || Math.abs(now.wall - projected) > 10000)
      return null;
    // A forward wall-clock change alone can never cross midnight.
    s.verified_utc = projected;
    return Math.min(projected, now.wall);
  }

  function commit(now, watching = false) {
    if (s.recovery) return;
    if (!mustSave && !!s.reserved_ms === watching && (!dirty || now.ms < renewAt)) return;
    const left = remaining(s);
    s.reserved_ms = watching ? Math.min(left <= CHECKPOINT ? 1000 : CHECKPOINT, left) : 0;
    s.revision++;
    s.last_state_update = iso(now.wall);
    save(validate({...s})); // synchronous: an I/O error aborts the decision
    dirty = mustSave = false;
    // A burst of foreground events must never postpone the checkpoint. Renew a
    // little early to absorb scheduling jitter, except for the final slice.
    renewAt = watching && left > s.reserved_ms ? now.ms + s.reserved_ms - 100 : Infinity;
  }

  function advance(now, tracking, command) {
    if (s.recovery) return;
    if (![now.up, now.ms, now.wall].every(natural) || !validBoot(now.boot) ||
        (previous && (now.ms < previous.ms || now.boot !== previous.boot))) throw Error("invalid clock");
    const beforeBoot = s.anchor.boot;
    const t = calendar(now);
    if (trusted !== (t !== null)) {
      trusted = t !== null;
      log(trusted ? "calendar_verified" : "calendar_held");
    }
    const dt = previous && tracking && s.enabled ? now.ms - previous.ms : 0;
    previous = now;
    const enabling = !s.enabled && command?.op === "configure" && command.value.enabled === true && command.version === s.applied;
    const reset = (s.enabled || enabling) && trusted && day(t, s.reset_minute) > s.last_reset_date;
    const after = reset ? Math.min(dt, (t + OFFSET - s.reset_minute * 60000) % DAY) : 0;
    const expired = [];
    function charge(ms) {
      if (!ms || s.locked) return;
      const delta = Math.min(remaining(s), ms);
      s.used_ms += delta; s.session_ms += delta;
      dirty = true;
      calculate(s);
      if (s.locked) { expired.push(s.lock_reason); s.applied++; }
    }
    charge(dt - after);
    if (reset) {
      s.last_reset_date = day(t, s.reset_minute);
      s.used_ms = s.extra_seconds = 0;
      // Re-enabling after a day spent disabled is one atomic operation. Do not
      // dispatch against yesterday's lock or reject the enabling command.
      if (!enabling) s.applied++;
      dirty = true;
      calculate(s);
      charge(after);
    }
    if (command && command.version === s.applied) {
      apply(s, command, now);
      dirty = mustSave = true;
      command.accepted = true;
    }
    if (reset || beforeBoot !== s.anchor.boot || expired.length) mustSave = true;
    for (const reason of expired) log("quota_expired", {reason});
    if (reset) log("daily_reset", {date: s.last_reset_date});
  }
  const nextTick = () => Math.min(1000, remaining(s), renewAt - previous.ms);
  return {state: s, advance, commit, trusted: () => trusted, nextTick};
}

module.exports = {initial, validate, validCommand, validQuota, validDay, day, ledger, publicState, CHECKPOINT};
