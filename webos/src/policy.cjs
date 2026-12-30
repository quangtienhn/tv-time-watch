"use strict";
const {ledger,free} = require("./quota.cjs");
const {YT, HOME, APP, isHome, managed} = require("./apps.cjs");

// Adapted from phase1g/policy.cjs: exact ID, early resident path, foreground
// fallback, single sequenced flight and independent stop/removal confirmation.
function policy({state, save, log, close, notify, onLock}) {
  const account = ledger(state, save, log, notify), s = account.state;
  let ready = false, running = new Set(), front = null, pending, inFlight;
  let nextAllowed = 0, seq = 0, attempts = 0, retryAt, degraded = false, retryId;
  const stopped = new Set();
  const residents = row => new Set(row.ids || (row.resident ? [YT] : [])); // single-app trace compatibility
  const recent = [];
  let standby=false;
  const counted = () => ready && running.has(front) && managed(s,front);
  const watching = () => counted() && s.enabled && !s.locked && !free(s);
  const denied = () => s.enabled && s.locked;
  function clearEntry() {
    pending = retryAt = retryId = null;
    attempts = 0;
    degraded = false;
  }
  function fail(ms, cause) {
    const failed = inFlight;
    pending = inFlight = null;
    if (failed.id !== front || !managed(s,failed.id)) return clearEntry();
    retryId = failed.id;
    degraded = true;
    retryAt = attempts >= 3 ? null : ms + (attempts === 1 ? 2000 : 5000);
    log("enforcement_degraded", {cause, seq: failed.seq, attempts, retry: retryAt !== null});
  }
  function issue(ms) {
    if (!ready || !denied() || inFlight || retryAt != null || attempts >= 3 || ms < nextAllowed) return;
    if (pending && (ms - pending.start >= 8000 || !managed(s,pending.id))) pending = null;
    if (managed(s,front) && running.has(front) && !pending) pending = {id:front, start: ms, path: attempts ? "retry" : "foreground"};
    if (!pending || !running.has(pending.id) || (front !== pending.id && pending.path !== "resident")) return;
    while (recent.length && ms - recent[0] >= 30000) recent.shift();
    if (recent.length >= 6) {
      nextAllowed = recent[0] + 30000;
      pending = null;
      log("rate_limited");
      return;
    }
    inFlight = {...pending, sent: ms, seq: ++seq};
    pending = null;
    attempts++;
    recent.push(ms);
    nextAllowed = ms + 1500;
    close({id: inFlight.id, seq, path: inFlight.path, detected: inFlight.start, serial: s.applied});
  }
  function step(now, row = {source: "tick"}) {
    const {source, appId, event} = row, {ms} = now;
    const wasTracking = watching(), wasDenied = denied();
    const reasonBefore=s.lock_reason;
    account.advance(now, wasTracking && !row.skipInterval, row.command, counted() && !row.skipInterval,
      !!row.skipInterval || (source==="gap" && !row.standby));
    if (denied() && (!wasDenied || reasonBefore!==s.lock_reason || (row.command?.accepted && row.command.op==="lock")))
      onLock?.(front);
    if (!denied() || !wasDenied || (inFlight && !managed(s,inFlight.id))) { clearEntry(); inFlight = null; }
    if (retryId && !managed(s,retryId)) clearEntry();
    if (source === "gap" || source === "shutdown") {
      if (inFlight) fail(ms, "reader_lost");
      ready = false; front = null; running.clear(); stopped.clear();
      pending = null;
      standby=row.source==="gap" && row.standby===true;
      account.observe(now,standby,false,false);
      account.commit(now);
      return;
    }
    if (source === "snapshot") {
      if ((!Array.isArray(row.ids) && typeof row.resident !== "boolean") || !appId || appId === "none")
        throw Error("inconsistent snapshot");
      ready = true;standby=false;
      stopped.clear(); running = residents(row); front = appId;
      if (!managed(s,front) || (retryId && retryId !== front)) clearEntry();
      if (retryAt != null && ms >= retryAt) retryAt = null;
    } else if (source !== "tick" && !ready) return;
    else if (source === "reply") {
      if (inFlight && row.seq === inFlight.seq) {
        if (row.returnValue !== true || appId !== inFlight.id) fail(ms, "close_reply");
        else inFlight.ok = true;
      }
    } else if (source === "running") {
      if (!Array.isArray(row.ids) && typeof row.resident !== "boolean") throw Error("invalid running list");
      const next = residents(row);
      if (running.has(front) && !next.has(front)) {
        front = null;
        if (!inFlight) clearEntry();
      }
      running = next;
    } else if (source === "foreground") {
      // On webOS a late foreground notification can follow stop and list removal.
      // Do not carry that edge forward into another resident-only update.
      front = !appId || appId === "none" || stopped.has(appId) ? null : appId;
      if (pending && pending.id !== front) pending = null;
      if (!inFlight && front && (!managed(s,front) || (retryId && front !== retryId))) clearEntry();
    } else if (source === "events") {
      if (pending && appId !== pending.id && ["launch", "foreground"].includes(event)) pending = null;
      if (event === "foreground" && appId !== front) front = null;
      if (["launch", "relaunch"].includes(event) || (event === "foreground" && running.has(appId))) stopped.delete(appId);
      if (["stop", "close", "background", "suspend", "suspended", "crash"].includes(event)) {
        if (pending?.id === appId) pending = null;
        if (front === appId) front = null;
        if (["stop","crash"].includes(event)) {
          if (managed(s,appId)) stopped.add(appId);
          if (inFlight?.id === appId) inFlight.stop = true;
        }
        if (!inFlight && retryId === appId && event !== "close") clearEntry();
      }
      if (managed(s,appId) && ["launch", "relaunch"].includes(event) && denied() && !inFlight &&
          !pending && !attempts && ms >= nextAllowed)
        pending = {id:appId, start: ms, path: running.has(appId) && front !== appId ? "resident" : "cold"};
    } else if (source !== "tick") throw Error("invalid source");

    const known=ready && !!front && (running.has(front)||isHome(front)||front===APP);
    account.observe(now,standby || (known && !managed(s,front)),watching(),known,
      ready && known && !degraded && !inFlight);
    account.commit(now, watching());
    if (inFlight) {
      if (inFlight.ok && inFlight.stop && !running.has(inFlight.id)) {
        log("confirmed", {seq: inFlight.seq, elapsed: ms - inFlight.start});
        nextAllowed = Math.max(inFlight.sent + 1500, ms + 500);
        if (front === inFlight.id) front = null;
        inFlight = null;
        clearEntry();
      } else if (ms - inFlight.sent >= 5000) fail(ms, "unconfirmed_close");
      return;
    }
    if (ready && retryAt != null && ms >= retryAt) return "reconcile";
    issue(ms);
  }
  return {step, state: s, watching, trusted: account.trusted, foreground: () => front,
    notice:account.notice, restStatus:account.restStatus, delay: () => s.recovery ? 1000 : account.nextTick(watching()),
    status: () => ({ready, running:running.has(front), front:managed(s,front), watching: watching(), degraded, attempts, flight: inFlight?.seq})};
}
module.exports = {policy, YT, HOME};
