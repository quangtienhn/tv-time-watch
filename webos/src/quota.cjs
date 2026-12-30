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
const weekend = utc => [0,6].includes(new Date(utc+OFFSET).getUTCDay());
const limit = (s,key) => s[`${key}_${weekend(s.verified_utc)?"weekend":"weekday"}_seconds`];
const balance = (seconds,bonus,used) => seconds ? Math.max(0,(seconds+bonus)*1000-used) : Infinity;
const daily = s => balance(limit(s,"daily_quota"),s.extra_seconds,s.used_ms);
const session = s => balance(limit(s,"session_limit"),s.extra_seconds,s.session_ms);
const remaining = s => Math.min(daily(s), session(s));
const free = s => !s.recovery && s.parent_free_until>s.verified_utc && !s.clock_held;
const hhmm = x => typeof x==="string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const minute = value => +value.slice(0,2)*60 + +value.slice(3);
const localMs = s => (s.verified_utc+OFFSET)%DAY;
function sleeping(s) {
  if(!s.sleep_enabled || s.sleep_start===s.sleep_end)return false;
  const m=localMs(s)/60000, start=minute(s.sleep_start), end=minute(s.sleep_end);
  return start<end ? m>=start && m<end : m>=start || m<end;
}
const quota = v => v===0 || validQuota(v);
const options = v => Array.isArray(v) && v.length>0 && v.length<=8 && new Set(v).size===v.length &&
  v.every(x=>Number.isInteger(x) && x>0 && x<=1440);
const validReset = n => natural(n) && n < 1440;
const settings = {
  enabled: v => typeof v === "boolean", session_limit_seconds: quota, daily_quota_seconds: quota,
  daily_quota_weekday_seconds:quota, daily_quota_weekend_seconds:quota,
  session_limit_weekday_seconds:quota, session_limit_weekend_seconds:quota,
  sleep_enabled:v=>typeof v==="boolean", sleep_start:hhmm, sleep_end:hhmm,
  session_gap_minutes:v=>natural(v) && v<=60, bonus_options:options,
  reset_minute: validReset, extra_step_seconds: validQuota, show_remaining: v => typeof v === "boolean",
  background: v => ["mountains", "ocean", "night", "custom"].includes(v),
  message: v => typeof v === "string" && v.trim().length > 0 && v.length <= 120 && !/[\x00-\x1f]/.test(v)
};
function validPatch(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0 &&
    !["daily_quota","session_limit"].some(k=>k+"_seconds" in value && (k+"_weekday_seconds" in value || k+"_weekend_seconds" in value)) &&
    Object.entries(value).every(([k,v]) => k === "apps" ? validApps(v) : Object.prototype.hasOwnProperty.call(settings, k) && settings[k](v));
}
function reason(s) {
  return s.recovery ? "recovery" : s.manual_lock ? "manual" : free(s) ? null : sleeping(s) ? "sleep" : !daily(s) ? "daily_quota" :
    !session(s) ? "session_limit" : null;
}

function calculate(s) {
  s.lock_reason = reason(s);
  s.locked = !!s.lock_reason;
}

// Extend schema 2 in memory; only the next normal commit upgrades the bytes on disk.
function extension(s) {
  return {policy_version:3,daily_quota_weekday_seconds:s.daily_quota_seconds,daily_quota_weekend_seconds:s.daily_quota_seconds,
    session_limit_weekday_seconds:s.session_limit_seconds,session_limit_weekend_seconds:s.session_limit_seconds,
    sleep_enabled:false,sleep_start:"21:00",sleep_end:"07:00",session_gap_minutes:5,
    bonus_options:[5,10,15,20,30,45],parent_free_until:0,clock_held:false,warnings:0};
}
function upgrade(s) {
  const oldDay=(s.daily_quota_seconds+s.extra_seconds)*1000-s.used_ms, oldSession=s.session_limit_seconds*1000-s.session_ms;
  const oldReason=s.manual_lock?"manual":oldDay<=0?"daily_quota":oldSession<=0?"session_limit":null;
  if(!validQuota(s.daily_quota_seconds) || !validQuota(s.session_limit_seconds) || s.lock_reason!==oldReason ||
    s.locked!==!!oldReason || s.session_ms>DAY || s.used_ms>2*DAY ||
    (s.reserved_ms>0 && s.reserved_ms>Math.min(oldDay,oldSession)) ||
    Object.hasOwn(s,"wallpaper") || Object.keys(extension(s)).some(k=>Object.hasOwn(s,k))) throw Error("invalid state");
  const next={...s,...extension(s)};
  calculate(next);
  return next;
}
function configure(s,patch) {
  for(const k of ["daily_quota","session_limit"]) {
    const legacy=patch[k+"_seconds"];
    if(legacy!==undefined)s[k+"_weekday_seconds"]=s[k+"_weekend_seconds"]=legacy;
  }
  Object.assign(s,patch);
  s.daily_quota_seconds=s.daily_quota_weekday_seconds;
  s.session_limit_seconds=s.session_limit_weekday_seconds;
  if(patch.bonus_options)s.bonus_options=[...patch.bonus_options];
  if(patch.apps)s.apps=patch.apps.map(a=>({...a}));
}

function initial(now, pin, patch = {enabled: false}) {
  if (!validPatch(patch) || !validVerifier(pin) || !validDay(day(now.wall))) throw Error("invalid initialization");
  const state = {schema: 2, revision: 1, applied: 1, enabled: false, daily_quota_seconds: 4200,
    session_limit_seconds: 1800, extra_step_seconds: 600, reset_minute: 0, show_remaining: true,
    message: "Hãy nhờ bố mẹ nhập mã để tiếp tục.", background: "mountains",
    used_ms: 0, session_ms: 0, extra_seconds: 0, reserved_ms: 0, manual_lock: false, pin,
    last_reset_date: day(now.wall, patch.reset_minute), last_state_update: iso(now.wall),
    anchor: anchor(now), verified_utc: now.wall};
  Object.assign(state,extension(state));
  configure(state,patch);
  for(const k of ["daily_quota","session_limit"]) if(patch[k+"_weekend_seconds"]===undefined)
    state[k+"_weekend_seconds"]=state[k+"_weekday_seconds"];
  calculate(state);
  return state;
}

function validate(s) {
  if(s && s.schema===2 && s.policy_version===undefined)s=upgrade(s);
  if (!s || s.schema !== 2 || !natural(s.revision) || !s.revision || !natural(s.applied) || !s.applied ||
      s.policy_version!==3 || !natural(s.parent_free_until) || s.parent_free_until>s.verified_utc+10800000 ||
      (s.wallpaper != null && (typeof s.wallpaper!=="string" || !/^[0-9a-f]{24}$/.test(s.wallpaper))) ||
      !natural(s.warnings) || s.warnings>3 || typeof s.clock_held!=="boolean" ||
      (s.rest_until!==undefined && (!natural(s.rest_until) || s.rest_until>s.verified_utc+3600000)) ||
      s.daily_quota_seconds!==s.daily_quota_weekday_seconds || s.session_limit_seconds!==s.session_limit_weekday_seconds ||
      (s.apps !== undefined && !validStoredApps(s.apps)) ||
      !Object.entries(settings).every(([k, check]) => check(s[k])) || !validVerifier(s.pin) || s.recovery ||
      !natural(s.used_ms) || !natural(s.session_ms) ||
      !natural(s.extra_seconds) || s.extra_seconds > 86400 || typeof s.manual_lock !== "boolean" ||
      !natural(s.reserved_ms) || s.reserved_ms > Math.min(CHECKPOINT, remaining(s)) ||
      ((s.locked || !s.enabled || free(s)) && s.reserved_ms !== 0) || s.locked !== !!reason(s) ||
      s.lock_reason !== reason(s) || !validDay(s.last_reset_date) ||
      typeof s.last_state_update !== "string" || !Number.isFinite(Date.parse(s.last_state_update)) ||
      !validBoot(s.anchor?.boot) || !natural(s.anchor.up) || !natural(s.anchor.utc) ||
      !natural(s.verified_utc) || s.verified_utc < s.anchor.utc || day(s.verified_utc) < s.last_reset_date)
    throw Error("invalid state");
  return s;
}

function publicState(s) {
  const config = Object.fromEntries(Object.keys(settings).map(k => [k, s[k]]));
  const seconds=ms=>Number.isFinite(ms)?ms/1000:0;
  return {...config, bonus_options:[...s.bonus_options],weekend:weekend(s.verified_utc),
    daily_quota_seconds:limit(s,"daily_quota"),session_limit_seconds:limit(s,"session_limit"),
    parent_free:free(s) && !s.manual_lock,parent_free_until:s.parent_free_until,
    free_remaining_seconds:free(s) ? Math.ceil((s.parent_free_until-s.verified_utc)/1000) : 0,
    sleep_active:sleeping(s) && !free(s),warnings:s.warnings,
    apps: apps(s).map(a => ({...a})), version: s.applied, used_seconds_today: s.used_ms / 1000, session_used_seconds: s.session_ms / 1000,
    remaining_seconds: seconds(daily(s)), session_remaining_seconds: seconds(session(s)),
    available_seconds: s.locked ? 0 : seconds(remaining(s)), extra_seconds: s.extra_seconds, locked: s.locked,
    lock_reason: s.lock_reason, manual_lock: s.manual_lock, last_reset_date: s.last_reset_date};
}

function validCommand(c, s) {
  if (!c || c.version !== s.applied || s.recovery || Object.keys(c).some(k=>!["op","value","version","instance","protocol"].includes(k))) return false;
  switch (c.op) {
    case "wallpaper": return c.value === null || (typeof c.value === "string" && /^[0-9a-f]{24}$/.test(c.value));
    case "configure": return validPatch(c.value);
    case "grant": return validQuota(c.value) && s.extra_seconds + c.value <= 86400;
    case "reset_pin": return validVerifier(c.value);
    case "confirm_date": return validDay(c.value);
    case "new_session": return c.value === undefined && !s.manual_lock && daily(s) > 0;
    case "parent_free": return !s.manual_lock && !s.clock_held && [undefined,30,60,120,180].includes(c.value);
    case "reset_day": case "reset_bonus": case "stop_parent_free":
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
    configure(s,c.value);
  } else if (c.op === "wallpaper") {
    s.wallpaper=c.value;
    s.background=c.value ? "custom" : "mountains";
  } else if (c.op === "grant") {s.extra_seconds += c.value;s.warnings=0;}
  else if (c.op === "reset_bonus") s.extra_seconds=0;
  else if (c.op === "reset_day") s.used_ms=s.session_ms=s.extra_seconds=s.warnings=0;
  else if (c.op === "parent_free") s.parent_free_until=s.verified_utc+(c.value??120)*60000;
  else if (c.op === "stop_parent_free") s.parent_free_until=0;
  else if (c.op === "lock") s.manual_lock = true;
  else if (c.op === "unlock") {
    if(s.lock_reason==="session_limit" && daily(s)>0)s.session_ms=s.warnings=0;
    s.manual_lock = false;
  }
  else if (c.op === "new_session") s.session_ms=s.warnings=0;
  else if (c.op === "reset_pin") s.pin = c.value;
  else if (c.op === "confirm_date") {
    if (c.value !== day(now.wall) || c.value < s.last_reset_date) throw Error("invalid");
    // A correction backwards cannot extend or reactivate an allowance.
    if (now.wall < s.verified_utc || now.wall >= s.parent_free_until) s.parent_free_until=0;
    s.anchor = anchor(now); s.verified_utc = now.wall;
  }
  s.applied++;
  calculate(s);
}

// Only the monitor writes the ledger after initialization. Exactly one elapsed interval
// is consumed per callback, before applying its transition. Never restore a live timer.
function ledger(state, save, log, notify=()=>{}) {
  const s = state.recovery ? {...state} : validate({...state});
  let previous, dirty = false, renewAt = Infinity, trusted, mustSave = false;
  let restStart, notice, noticeUntil=0,previousLeft,restVerified=false,restBlock;
  const blockers=()=>[!trusted&&"calendar",!s.enabled&&"management_disabled",s.manual_lock&&"manual",
    !daily(s)&&"daily_quota",sleeping(s)&&"sleep",free(s)&&"parent_free",!restVerified&&"observation"].filter(Boolean);
  function beginRest() {
    if(trusted && s.enabled && s.session_ms && !session(s) && s.session_gap_minutes && !s.rest_until) {
      s.rest_until=s.verified_utc+s.session_gap_minutes*60000;mustSave=true;
      log("session_rest_started");
    }
  }
  function restStatus() {
    const until=s.rest_until || (restStart===undefined?0:restStart+s.session_gap_minutes*60000);
    const left=until?Math.max(0,Math.ceil((until-s.verified_utc)/1000)):0;
    return {state:!s.session_gap_minutes?"disabled":!until?"idle":left?"resting":"waiting",
      remaining_seconds:left,until,blocked_by:until?blockers():[]};
  }
  function announce(text) {
    notice=text;noticeUntil=previous.ms+12000;
    try {notify(text);} catch {log("warning_unavailable");}
  }
  function observe(now,rest,watching,awake,confirmed=awake) {
    if(s.recovery)return;
    restVerified=!!(rest && confirmed);
    // Exhaustion is a durable policy transition, unlike an idle observation.
    // Reader loss may defer eligibility, but must not restart its cooldown.
    if(restVerified)beginRest();
    if(!rest || !trusted || !s.enabled || !s.session_ms || !s.session_gap_minutes)restStart=undefined;
    else restStart??=s.verified_utc;
    const until=s.rest_until || (restStart===undefined?0:restStart+s.session_gap_minutes*60000);
    if(until && trusted && s.verified_utc>=until) {
      const blocked=blockers();
      if(!blocked.length) {
        s.session_ms=s.warnings=0;s.rest_until=0;restStart=undefined;mustSave=true;restBlock=undefined;
        s.applied++;calculate(s);log("session_gap");announce("Đã bắt đầu phiên mới sau thời gian nghỉ.");
      } else if(restBlock!==blocked.join(",")) {
        restBlock=blocked.join(",");log("session_rest_waiting",{blockers:restBlock});
      }
    }
    if(!trusted || !s.enabled || s.locked || free(s) || !awake)return;
    const untilSleep=s.sleep_enabled && s.sleep_start!==s.sleep_end ?
      (minute(s.sleep_start)*60000-localMs(s)+DAY)%DAY : Infinity;
    const left=Math.min(watching?remaining(s):Infinity,untilSleep);
    const crossing=threshold=>left===threshold || (previousLeft>=threshold && left<threshold && left>threshold-5000);
    const mask=crossing(120000)?3:crossing(600000)?1:0;
    previousLeft=left;
    if(mask && (mask&s.warnings)!==mask) {
      s.warnings|=mask;mustSave=true;
      announce(`${left===untilSleep?"Đến giờ ngủ sau":"Thời gian xem còn"} ${mask===3?2:10} phút.`);
    }
  }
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
    return projected;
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

  function advance(now, tracking, command, counted=false, uncertain=false) {
    if (s.recovery) return;
    if (uncertain) restStart=undefined;
    if (![now.up, now.ms, now.wall].every(natural) || !validBoot(now.boot) ||
        (previous && (now.ms < previous.ms || now.boot !== previous.boot))) throw Error("invalid clock");
    const beforeBoot = s.anchor.boot, oldTime=s.verified_utc, wasFree=free(s), oldReason=s.lock_reason;
    const t = calendar(now);
    if (trusted !== (t !== null)) {
      trusted = t !== null;
      log(trusted ? "calendar_verified" : "calendar_held");
    }
    let dt = previous && tracking && s.enabled ? now.ms - previous.ms : 0;
    if(wasFree && trusted && counted && s.enabled && !s.manual_lock && t>=s.parent_free_until)
      dt=Math.min(previous?now.ms-previous.ms:0,t-s.parent_free_until);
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
    // Split an interval at local midnight, the quota reset and sleep boundaries.
    function interval(start,end) {
      if(!trusted){charge(end-start);return;}
      for(let time=start;time<end;){
        s.verified_utc=time;
        calculate(s);
        let span=Math.min(end-time,DAY-localMs(s));
        if(s.sleep_enabled && s.sleep_start!==s.sleep_end) {
          for(const edge of [s.sleep_start,s.sleep_end])span=Math.min(span,(minute(edge)*60000-localMs(s)+DAY)%DAY||DAY);
        }
        charge(span);time+=span;
      }
    }
    s.clock_held=!trusted;
    const end=t??oldTime;
    interval(end-dt,end-after);
    s.verified_utc=end;
    if (reset) {
      s.last_reset_date = day(t, s.reset_minute);
      s.used_ms = s.extra_seconds = s.warnings = 0;
      // Re-enabling after a day spent disabled is one atomic operation. Do not
      // dispatch against yesterday's lock or reject the enabling command.
      if (!enabling) s.applied++;
      dirty = true;
      calculate(s);
      interval(t-after,t);
      s.verified_utc=t;
    }
    if(trusted && s.parent_free_until && t>=s.parent_free_until) {
      s.parent_free_until=0;mustSave=true;
    }
    calculate(s);
    if((oldReason!==s.lock_reason || wasFree!==free(s)) && !reset && !expired.length){
      s.applied++;mustSave=true;
    }
    if (command && command.version === s.applied && validCommand(command,s)) {
      apply(s, command, now);
      if(command.op==="configure" && Object.hasOwn(command.value,"session_gap_minutes")) {
        restStart=undefined;s.rest_until=0;restBlock=undefined;
      }
      dirty = mustSave = true;
      command.accepted = true;
    }
    if (reset || beforeBoot !== s.anchor.boot || expired.length) mustSave = true;
    if(!s.enabled || !s.session_gap_minutes || session(s)>0) {
      if(s.rest_until){s.rest_until=0;mustSave=true;}
    } else if(expired.length || command?.accepted)beginRest();
    for (const reason of expired) log("quota_expired", {reason});
    if (reset) log("daily_reset", {date: s.last_reset_date});
  }
  const nextTick = watching => Math.min(1000, watching?remaining(s):Infinity, renewAt - previous.ms,
    free(s)?s.parent_free_until-s.verified_utc:Infinity,
    (s.rest_until || (restStart===undefined?0:restStart+s.session_gap_minutes*60000))>s.verified_utc ?
      (s.rest_until || restStart+s.session_gap_minutes*60000)-s.verified_utc : Infinity,
    s.sleep_enabled?60000-localMs(s)%60000:Infinity);
  return {state: s, advance, observe, commit, trusted: () => trusted, nextTick, restStatus,
    notice:()=>previous?.ms<noticeUntil?notice:null};
}

module.exports = {initial, validate, validCommand, validQuota, validDay, day, ledger, publicState, CHECKPOINT, free, sleeping};
