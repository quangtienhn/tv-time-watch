"use strict";
const {policy, YT} = require("./policy.cjs");
const {publicState, validCommand, day, sleeping, free} = require("./quota.cjs");
const {luna, feeds} = require("./luna.cjs");
const {APP, eligible, isHome, managed, validApps} = require("./apps.cjs");
const {navigation} = require("./navigation.cjs");
const BACKOFF = [2000, 5000, 15000, 60000];

// No SSH heartbeat in persistent mode. Timers check the local policy only.
function watch({db, clock, log, alive, exit, makeBus = luna, health = () => {}, notify, scan,
                later = setTimeout, cancel = clearTimeout}) {
  const {state, recovered} = db.startup();
  if (recovered) log("state_recovered");
  if (state.recovery) log("recovery_locked");
  let session, tick, reconnect, failures = 0, last, stopping = false, draining;
  const nav = navigation(clock);
  const catalog=require("./catalog.cjs").catalog(scan,()=>clock().ms);
  // Short-lived suggestions for the paired HA admin. Do not record times,
  // persist a history or expose the list on the public PIN screen.
  const detected = new Set();
  let promptUntil = 0, promptTimer, lastForeground, awaitingHome = false, closingId;
  let revoke=()=>{},lastApp, foregroundName, nextSleepPrompt=0, sleepPending=false;
  const engine = policy({state, save: db.save, close: dispatch, notify, onLock(id) {
    revoke(); nextSleepPrompt=0;
    if (id!==APP) lastApp=engine.state.apps?.find(a=>a.id===id)?.name || (id===YT?"YouTube":eligible(id)?id:null);
  }, log(event, fields) {
    if (event === "confirmed" && awaitingHome) promptUntil = last.ms + 7000;
    if (event === "enforcement_degraded") clearPrompt();
    log(event, fields);
  }});
  function clearPrompt() { awaitingHome = false; promptUntil = 0; cancel(promptTimer); }
  // Do not close Home or an unmetered application. Request the native PIN UI
  // only while a new foreground and power snapshot still agree.
  function bedtime() {
    const s=engine.state;
    return !s.recovery && s.enabled && s.locked && sleeping(s) && !free(s);
  }
  function sleepPrompt() {
    const link=session,front=engine.foreground();
    if(!link?.ready || !bedtime() || !front || front===APP || awaitingHome || engine.status().flight ||
       sleepPending || last.ms<nextSleepPrompt || stopping)return;
    sleepPending=true;nextSleepPrompt=last.ms+2500;
    link.bus.snapshot(false).then(async snap=>{
      if(link!==session || !link.ready || stopping || !alive() || db.stopped() || !bedtime() ||
         engine.foreground()!==front || snap.appId!==front || awaitingHome)return;
      await link.bus.prompt();
    }).catch(()=>log("sleep_prompt_unavailable")).finally(()=>{sleepPending=false;});
  }
  function maybePrompt(row) {
    if (!engine.state.enabled || !engine.state.locked || !session?.ready) return clearPrompt();
    if (!awaitingHome) return;
    if (!promptUntil && !engine.status().flight) return clearPrompt();
    if (row.source === "foreground") lastForeground = row.appId;
    const other = id => id && !isHome(id) && id !== closingId && id !== "none";
    if (other(lastForeground) || !managed(engine.state,closingId) || (row.source === "events" && other(row.appId) &&
        ["launch", "relaunch", "foreground"].includes(row.event))) return clearPrompt();
    if (promptUntil && (last.ms >= promptUntil || (row.source === "events" && row.appId === closingId &&
        ["launch", "relaunch"].includes(row.event)))) return clearPrompt();
    // Home can arrive before the close reply. Both observations must refer to
    // this dispatch, and a fresh, uncontested snapshot must still show Home.
    if (!promptUntil || !isHome(lastForeground) || row.source === "tick") return;
    const link = session;
    cancel(promptTimer);
    promptTimer = later(safe(() => {
      if (!promptUntil || session !== link || !link.ready || !isHome(lastForeground)) return;
      const version = link.version;
      link.bus.snapshot(false).then(safe(s => {
        if (session !== link || !link.ready || link.version !== version || !isHome(s.appId) || s.ids.includes(closingId) ||
            !managed(engine.state, closingId) ||
            clock().ms >= promptUntil || !alive() || db.stopped() || !engine.state.enabled || !engine.state.locked) return;
        clearPrompt();
        nav.expect(closingId);
        link.bus.prompt().then(() => log("prompt_requested"), () => {
          if (session === link) nav.reset();
          log("prompt_unavailable");
        });
      }), () => log("prompt_skipped"));
    }), 350);
  }
  const gapSinceLast = now => last && (now.ms - last.ms > 4000 ||
    Math.abs((now.up - last.up) - (now.ms - last.ms)) > 2000);
  function safe(fn) {
    return (...args) => {
      if (stopping) return;
      try { return fn(...args); } catch { stop("runtime_or_storage_fault", 1); }
    };
  }
  function drain(link) {
    if (!link) return draining || Promise.resolve();
    cancel(link.deadline);
    cancel(link.refresh);
    draining = link.bus.dispose();
    return draining;
  }
  function stop(why = "stop", code = 0) {
    if (stopping) return;
    stopping = true;
    catalog.clear();
    nav.reset();
    cancel(tick); cancel(reconnect); clearPrompt();
    const link = session;
    session = null;
    if (!code) {
      try {
        const now = clock();
        engine.step(now, {source: "shutdown", skipInterval: gapSinceLast(now)});
      } catch { code = 1; }
    }
    log("stopping", {why, code});
    const deadline = later(() => exit(1), 1800);
    drain(link).then(() => { cancel(deadline); exit(code); }, () => exit(1));
  }
  function dispatch(d) {
    const link = session;
    const disk = state.recovery ? state : db.load().state;
    if (!link?.ready || !eligible(d.id) || !managed(disk,d.id) || db.stopped() || !alive() ||
        disk.applied !== d.serial || !disk.enabled || !disk.locked) {
      if (db.stopped() || !alive()) return stop("parent_stop");
      throw Error("unsafe dispatch");
    }
    lastApp=engine.state.apps?.find(a=>a.id===d.id)?.name || (d.id===YT?"YouTube":d.id);
    clearPrompt(); awaitingHome = true; lastForeground = null; closingId = d.id;
    const version = link.version;
    const reply = safe(r => {
      if (session === link && link.ready) input({...r, source: "reply", seq: d.seq});
    });
    async function send() {
      if (d.id !== YT) {
        await link.bus.info(d.id);
        const current = db.load().state;
        if (session !== link || !link.ready || engine.status().flight !== d.seq || db.stopped() || !alive() ||
            current.applied !== d.serial || !current.enabled || !current.locked || !managed(current,d.id) ||
            (engine.foreground() !== d.id && (d.path !== "resident" || version !== link.version))) throw Error("cancelled");
      }
      log("dispatch", {seq: d.seq, path: d.path});
      return link.bus.close(d.id);
    }
    send().then(reply, () => reply({returnValue: false}));
  }
  function input(row = {source: "tick"}) {
    if (db.stopped() || !alive()) return stop("parent_stop");
    const now = clock();
    const missed = gapSinceLast(now);
    last = now;
    if (missed && session) return disconnect(session, "scheduler_gap", true);
    const prior=engine.state.enabled && engine.state.lock_reason;
    const result = engine.step(row.source === "snapshot" ? {...now, serviceUtc: row.serviceUtc} : now, row);
    if (stopping) return;
    // A settings edit or automatic expiry can end a lock without a return.
    // Do not carry that old target into an unrelated later lock on this card.
    if(prior && !engine.state.locked && (!row.command || (row.command.op==="configure" &&
       row.command.value.enabled!==false && !(prior==="sleep" && row.command.value.sleep_enabled===false))))nav.reset();
    if(!engine.state.locked)lastApp=null;
    nav.observe(row, now.ms);
    maybePrompt(row);
    sleepPrompt();
    if (row.source === "foreground" || row.source === "snapshot") {
      foregroundName=row.title ? {id:row.appId,name:row.title} : null;
      if (eligible(engine.foreground())) {
        detected.delete(row.appId);
        detected.add(row.appId);
        if (detected.size > 6) detected.delete(detected.values().next().value);
      }
      log("foreground", {app: row.appId === YT ? "youtube" : isHome(row.appId) ? "home" : "other"});
    }
    if (result === "reconcile" && session?.ready) synchronize(session);
    if (session?.ready) {
      if (engine.watching()) observePower(session);
      scheduleRefresh(session);
    }
    health({...engine.status(), calendar: engine.trusted(), serial: engine.state.applied});
    cancel(tick);
    tick = later(safe(() => input()), Math.max(1, engine.delay() - (clock().ms - now.ms)));
  }
  function disconnect(link, reason, skip = false) {
    if (!link || session !== link || stopping) return;
    clearPrompt(); nav.reset(); detected.clear(); foregroundName=null;
    catalog.clear();
    session = null;
    const now = clock();
    skip = skip || gapSinceLast(now);
    last = now;
    const disposed = drain(link);
    engine.step(now, {source: "gap", skipInterval: skip, standby:reason==="standby"});
    if (link.readySince != null && now.ms - link.readySince >= 60000) failures = 0;
    const delay = BACKOFF[Math.min(failures++, BACKOFF.length - 1)];
    log("disconnected", {reason, delay});
    const timeout = later(() => stop("drain_timeout", 1), 1500);
    disposed.then(() => {
      cancel(timeout);
      if (stopping) return;
      if (reason === "screen_saver") waitForWake(delay);
      else reconnect = later(safe(connect), delay);
    }, () => stop("drain_error", 1));
    cancel(tick);
    tick = later(safe(() => input()), 1000);
  }
  function waitForWake(delay) {
    // The normal reconnect can be up to a minute away. While the screen saver
    // is up, keep only a power listener. Active is a hint, never proof of a
    // foreground: reconnect all feeds and obtain a new snapshot before billing.
    const idle = session = {bus:makeBus(), ready:false}, since = clock().ms;
    const retry = safe(() => {
      if (session !== idle) return;
      session = null;
      cancel(reconnect);
      const timeout = later(() => stop("drain_timeout", 1), 1500);
      drain(idle).then(safe(() => {cancel(timeout); connect();}), () => stop("drain_error", 1));
    });
    reconnect = later(retry, delay);
    if (!idle.bus.observePower) return;
    // A rejected/closed subscription leaves the existing backoff in place.
    // Bound retries if the subscription and the getter disagree repeatedly.
    let waking = false;
    idle.bus.observePower(safe(row => {
      if (session !== idle || waking || row.active !== true) return;
      waking = true;
      cancel(reconnect);
      reconnect = later(retry, Math.max(0, 2000 - (clock().ms - since)));
      log("screen_wake");
    }), () => {}).catch(() => {});
  }
  function snapshotFailed(link, error, skip = false) {
    disconnect(link, error?.code === "SCREEN_SAVER" ? "screen_saver" : error?.code==="STANDBY" ? "standby" : "snapshot", skip);
  }
  function observePower(link) {
    // Optional, one attempt per connection. The three required event streams
    // and periodic Active check keep working on getter-only firmware.
    if (link.powerStarted || !link.bus.observePower) return;
    link.powerStarted = true;
    const fallback = safe(() => {
      if (session === link) log("power_snapshot_only");
    });
    link.bus.observePower(safe(row => {
      if (row.active === false) disconnect(link, row.screenSaver ? "screen_saver" : row.standby?"standby":"inactive", true);
    }), fallback).catch(fallback);
  }
  function scheduleRefresh(link) {
    const front = engine.foreground();
    const interval = !engine.state.enabled ? 300000 : !front || managed(engine.state, front) ? 15000 : 60000;
    if (link.interval === interval || link.refreshing) return;
    cancel(link.refresh);
    link.interval = interval;
    const refresh = safe(() => {
      if (link !== session || !link.ready) return;
      if (engine.status().flight || awaitingHome) { link.refresh = later(refresh, 6000); return; }
      // Keep billing on the live stream until a consistent snapshot is available.
      // A failed snapshot breaks the lease and stops the timer, even on silent sleep.
      const version = link.version;
      link.refreshing = true;
      link.bus.snapshot(!engine.trusted()).then(safe(row => {
        if (link !== session || !link.ready) return;
        link.refreshing = false; link.interval = null;
        if (link.version === version) { link.races = 0; input(row); }
        else if (++link.races >= 3) disconnect(link, "unstable_refresh", true);
        else scheduleRefresh(link);
      }),safe(error => snapshotFailed(link, error, true)));
    });
    link.refresh = later(refresh,interval);
  }
  function synchronize(link) {
    if (link.ready) {
      clearPrompt(); nav.reset();
      link.ready = false;
      const now = clock();
      engine.step(now, {source: "gap", skipInterval: gapSinceLast(now)});
    }
    cancel(link.deadline); cancel(link.refresh);
    link.interval = null; link.refreshing = false;
    const version = link.version;
    link.bus.snapshot(engine.state.anchor.boot !== last.boot).then(safe(snapshot => {
      if (session !== link) return;
      // The getters are not a transaction. Discard a torn snapshot, never replay
      // a launch received while unready. A new subscription may acknowledge only.
      if (version !== link.version) {
        if (++link.races >= 3) return disconnect(link, "unstable_snapshot");
        return synchronize(link);
      }
      link.races = 0;
      link.ready = true;
      if (link.readySince == null) link.readySince = clock().ms;
      input(snapshot);
    }), safe(error => snapshotFailed(link, error)));
  }
  function connect() {
    if (db.stopped() || !alive()) return stop("parent_stop");
    const link = session = {bus: makeBus(), acks: new Set(), version: 0, races: 0, ready: false};
    link.deadline = later(safe(() => disconnect(link, "ack_timeout")), 4000);
    const lost = safe(k => disconnect(link, k));
    const receive = safe(row => {
      if (link !== session) return;
      if (!link.acks.has(row.source)) {
        if (row.subscribed !== true || row.event) return lost("invalid_ack");
        link.acks.add(row.source);
        if (link.acks.size === feeds.length) synchronize(link);
      } else {
        link.version++;
        if (link.ready) input(row);
      }
    });
    for (const name of feeds) link.bus.subscribe(name, receive, lost).catch(() => lost(name));
  }
  safe(() => { input(); if (!stopping) connect(); })();
  function status() {
    const s = engine.state, h = engine.status();
    const values = s.recovery ? {enabled: true, locked: true, lock_reason: "recovery", version: 0,
      background: s.background, message: s.message, show_remaining: false} : publicState(s);
    const foreground = !stopping && h.ready ? engine.foreground() : null;
    return {...values, foreground, selectable:eligible(foreground), detected:[...detected].reverse(),
      ...(foreground && foregroundName?.id===foreground ? {foreground_name:foregroundName.name}:{}),
      last_app:s.locked?lastApp||null:null,notice:engine.notice(),
      session_rest:s.recovery?undefined:engine.restStatus(),
      ready: !stopping && h.ready, tracking: h.watching, calendar: !!engine.trusted(),
      degraded: h.degraded || !!s.recovery || !h.ready || stopping, recovered: !!recovered};
  }
  function command(c) {
    if (stopping || db.stopped() || engine.state.recovery) throw Error("recovery");
    if (c.version !== engine.state.applied) throw Error("conflict");
    if (!validCommand(c, engine.state) || (c.op==="parent_free" && !engine.trusted()) || (c.op === "confirm_date" &&
        (c.value !== day(clock().wall) || c.value < engine.state.last_reset_date))) throw Error("invalid");
    const mutation = {op: c.op, value: c.value, version: c.version};
    safe(input)({source: "tick", command: mutation});
    if (stopping) throw Error("unavailable");
    if (!mutation.accepted) throw Error("conflict");
    log("parent_applied", {op: mutation.op, version: engine.state.applied});
    return status();
  }
  async function checkApps(list) {
    if (!validApps(list)) throw Error("invalid");
    const link = session;
    const added = list.filter(a => a.track && !managed(engine.state,a.id) && a.id !== YT);
    if (!added.length) return;
    if (!link?.ready) throw Error("unavailable");
    try {
      // A bounded number of new identities per update keeps the Luna load bounded.
      for (let i=0;i<added.length;i+=6) {
        await Promise.all(added.slice(i,i+6).map(async a => {
          const info = await link.bus.info(a.id);
          if (info.id !== a.id) throw Error("mismatched metadata");
        }));
      }
    } catch { throw Error("invalid"); }
    if (link !== session || !link.ready) throw Error("unavailable");
  }
  async function resume(version, authorized) {
    const link = session;
    if (!link?.ready || engine.foreground() !== APP) return "unknown";
    return nav.resume(link.bus, engine.state, () => !stopping && alive() && !db.stopped() && session === link && link.ready &&
      engine.foreground() === APP && engine.state.applied === version && authorized());
  }
  async function discover(){
    const link=session;
    if(stopping || !link?.ready || engine.state.recovery || engine.status().flight || awaitingHome)throw Error("unavailable");
    const result=await catalog.read();
    if(stopping || session!==link || !link.ready)throw Error("unavailable");
    return result;
  }
  return {stop, status, command, checkApps, resume, discover, clearCatalog:catalog.clear, onLock:fn=>{revoke=fn;},
    wallpaper:()=>engine.state.wallpaper,
    verifier: () => engine.state.pin, children: () => session?.bus.children() || []};
}
module.exports = {watch, BACKOFF};
