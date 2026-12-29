"use strict";
const test = require("node:test"), fs = require("node:fs"), path = require("node:path");
const {simulation} = require("./tv.cjs"), {APP} = require("../src/luna.cjs");
const {disk, YT, HOME, assert, base} = require("./helpers.cjs");
const settings = {enabled: true, session_limit_seconds: 3, daily_quota_seconds: 8};
const ids = a => a.actions.map(x => x.id);

test("idle: three subscriptions, minute reconciliation, no disk churn or HA dependency", async () => {
  const a = await simulation(settings); await a.advance(290000);
  assert.equal(a.calls.length, 6+4*3); assert.equal(a.db.load().state.revision, 1);
  assert.equal(a.monitor.children().length, 3); await a.stop();
});
test("HA status: silent playback, screen saver and automatic recovery with no remote input", async () => {
  const a = await simulation({enabled:true,session_limit_seconds:3600,daily_quota_seconds:7200});
  const read = () => a.handle("ha","/status");
  try {
    a.open();
    for (let seconds=20;seconds<=600;seconds+=20) {
      await a.advance(20000);
      const ledger=a.db.load().state, before=a.status();
      const s=await read();
      assert.deepEqual(await read(),s);
      assert.deepEqual(a.status(),before);
      assert.deepEqual(a.db.load().state,ledger);
      assert(s.ready && !s.degraded && s.tracking && s.foreground===YT);
      // A GET reports the latest monitor tick (at most one second old).
      assert(s.session_remaining_seconds>=3600-seconds && s.session_remaining_seconds<3601-seconds);
      assert.equal(s.session_remaining_seconds+s.session_used_seconds,3600);
    }
    a.tv.active=false; a.tv.inactiveState="Screen Saver";
    await a.advance(20000);
    const idle=await read(), saved=a.db.load().state;
    assert(!idle.ready && idle.degraded && !idle.tracking && idle.foreground===null);
    await a.advance(65000);
    assert.equal((await read()).used_seconds_today,idle.used_seconds_today);
    assert.deepEqual(a.db.load().state,saved);
    a.tv.active=true; await a.advance(65000);
    const live=await read();
    assert(live.ready && !live.degraded && live.tracking && live.foreground===YT);
    assert(live.used_seconds_today>idle.used_seconds_today && live.version===idle.version);
    assert.deepEqual(a.actions,[]);
  } finally {await a.stop();}
});
test("session expiry, locked relaunch after UI dismissal; prompt only after confirmed close and stable Home", async () => {
  const a = await simulation(settings); a.open(); await a.advance(1250); a.event("background"); a.front(HOME);
  await a.advance(8000); a.front("other.package"); await a.advance(1000); a.front();
  await a.advance(1749); assert.deepEqual(ids(a), []); await a.advance(1); assert.deepEqual(ids(a), [YT]);
  assert.equal(a.status().remaining_seconds, 5); a.finish(); await a.advance(349); assert.deepEqual(ids(a), [YT]);
  await a.advance(1); assert.deepEqual(ids(a), [YT, APP]);
  await a.advance(2100); a.open(); await a.advance(100); a.finish(); await a.advance(400);
  assert.deepEqual(ids(a), [YT, APP, YT, APP]); assert.equal(a.status().used_seconds_today, 3); await a.stop();
});
test("Home observed before a delayed successful reply is rechecked", async () => {
  const a = await simulation(settings, {tv:{delayReply: 300}}); a.open(); await a.advance(3000); a.finish();
  await a.advance(649); assert.deepEqual(ids(a), [YT]); await a.advance(1); assert.deepEqual(ids(a), [YT, APP]); await a.stop();
});
for (const reason of ["other", "silent", "disabled", "stop"]) test(`pending PIN screen cancelled: ${reason}`, async () => {
  const a = await simulation(settings); a.open(); await a.advance(3000); a.finish();
  if (reason === "other") { a.event("launch", "other.package"); a.front("other.package"); a.front(HOME); }
  if (reason === "silent") a.tv.front = "other.package";
  if (reason === "disabled") a.change("configure", {enabled:false});
  if (reason === "stop") a.db.stop();
  await a.advance(1500); assert.deepEqual(ids(a), [YT]); await a.stop();
});
test("missing UI keeps policy locked and disable still works", async () => {
  const a = await simulation(settings, {tv:{noApp:true}}); a.open(); await a.advance(3000); a.finish(); await a.advance(3000);
  assert(a.logs.some(r => r.event === "prompt_unavailable")); a.open(); await a.advance(10);
  assert.deepEqual(ids(a), [YT, APP, YT]); a.change("configure", {enabled:false}); a.finish();
  await a.advance(2000); a.open(); await a.advance(9000); assert.equal(a.status().used_seconds_today, 3);
  a.change("configure", {enabled:true}); assert.deepEqual(ids(a), [YT, APP, YT, YT]); await a.stop();
});
test("two missing state files after provisioning: locked recovery, no new quota, STOP remains usable", async () => {
  const storage = disk(settings);
  for (const file of ["state.json", "state.bak"]) fs.renameSync(path.join(storage.dir,file), path.join(storage.dir,file+".saved"));
  const a = await simulation(settings, {storage, recovery:true});
  a.open(); await a.advance(100); assert.deepEqual(ids(a), [YT]); assert.equal(a.status().lock_reason, "recovery");
  assert.throws(() => a.change("unlock"), /recovery/); assert.throws(() => a.db.load());
  a.db.stop(); await a.advance(1200); await a.stop();
});
test("I/O fault before lock: do not acknowledge or dispatch a non-durable close", async () => {
  const a = await simulation(settings); a.open(); await a.advance(1100);
  fs.mkdirSync(path.join(a.dir,"state.json.new"));
  assert.throws(() => a.change("lock"), /unavailable/); assert.deepEqual(ids(a), []); await a.stop(1);
});
test("busy unrelated application stream cannot launch a prompt or consume quota", async () => {
  const a = await simulation(settings); a.running(); a.change("lock");
  for (const id of [YT+".other",YT.toUpperCase(),"youtube",HOME,APP]) {a.event("launch",id);a.front(id);}
  await a.advance(2000); assert.equal(a.status().used_seconds_today,0); assert.deepEqual(ids(a),[]);
  a.event("relaunch"); await a.advance(10); assert.deepEqual(ids(a),[YT]); await a.stop();
});
test("reader failure, reconnect, suspend and supervisor loss do not bill blind intervals", async () => {
  const a = await simulation(settings); a.open(); await a.advance(1100); a.readers.running.exit();
  await a.advance(1999); assert(!a.status().ready); await a.advance(1); assert(a.status().tracking);
  a.tv.front = HOME; a.suspend(); await a.advance(3400); assert.equal(a.status().used_seconds_today, 1.1);
  a.loseParent(); await a.advance(1100); assert.deepEqual(ids(a), []); await a.stop();
});
test("lost subscription acknowledgement: bounded reconnect, snapshot after standby", async () => {
  const a = await simulation(settings, {tv:{missing:"running"}}); await a.advance(97000);
  assert.deepEqual(a.logs.filter(r=>r.event==="disconnected").map(r=>r.delay), [2000,5000,15000,60000]);
  a.tv.missing = null; a.tv.active = false; await a.advance(2000); assert(!a.status().ready);
  a.tv.active = true; await a.advance(61000); assert(a.status().ready); await a.stop();
});
test("screen saver: one power reader interrupts the 60 s retry, no blind charge or duplicate subscription", async () => {
  const a=await simulation(settings,{tv:{active:false,inactiveState:"Screen Saver",front:YT,resident:true}});
  await a.advance(26000);
  assert.equal(a.monitor.children().length,1);
  assert.equal(a.status().ready,false);
  assert.deepEqual(a.logs.filter(r=>r.event==="disconnected").map(r=>r.delay),[2000,5000,15000,60000]);
  a.tv.active=true;
  a.readers.getPowerState.send({state:"Active"});
  a.readers.getPowerState.send({state:"Active"});
  await a.advance(1000);
  assert(a.status().ready && a.status().tracking);
  a.front(HOME); // Settle the last 100 ms after the 900 ms reservation renewal.
  assert.equal(a.status().used_seconds_today,1);
  assert.equal(a.logs.filter(r=>r.event==="screen_wake").length,1);
  assert.equal(a.monitor.children().length,4);
  await a.stop();
});
test("screen saver: stale wake cannot close a locked app without an Active snapshot", async () => {
  const a=await simulation(settings,{tv:{active:false,inactiveState:"Screen Saver",front:YT,resident:true}});
  await a.advance(26000);
  a.change("lock"); a.readers.getPowerState.send({state:"Active"});
  await a.advance(400);
  assert(!a.status().ready && a.status().locked);
  assert.deepEqual(ids(a),[]);
  a.tv.active=true; a.tv.front=HOME;
  a.readers.getPowerState.send({state:"Active"}); await a.advance(2100);
  assert(a.status().ready && a.status().locked);
  assert.deepEqual(ids(a),[]);
  await a.stop();
});
test("screen saver: missing power feed falls back to timed reconnect; STOP drains the idle listener", async () => {
  for(const getterOnly of [false,true]) {
    const a=await simulation(settings,{tv:{active:false,inactiveState:"Screen Saver",getterOnly}});
    await a.advance(2300);
    assert.equal(a.monitor.children().length,getterOnly?0:1);
    if(getterOnly) {a.tv.active=true;await a.advance(5000);assert(a.status().ready);}
    await a.stop();
  }
});
test("simulated reboot accepts only validated service time or a parent-confirmed local date", async () => {
  for (const valid of [true, false]) {
    const a = await simulation(settings, {clock:{boot:"second",wall:base+86400000}, tv:{time:{timeValid:valid}}});
    assert.equal(a.status().calendar, valid);
    assert.equal(a.status().last_reset_date, valid ? "2026-12-27" : "2026-12-26");
    if (!valid) {
      assert.throws(() => a.change("confirm_date", "2026-12-20")); a.change("confirm_date", "2026-12-27");
      await a.advance(1000); assert(a.status().calendar); assert.equal(a.status().last_reset_date, "2026-12-27");
    }
    await a.stop();
  }
});
for (const fault of ["wrong", "reject", "timeout", "unconfirmed"]) test(`bounded close retries: ${fault}`, async () => {
  const a = await simulation(settings, {tv:{[fault]:true}}); a.open(); await a.advance(42000);
  assert.deepEqual(ids(a), [YT, YT, YT]); assert(a.status().degraded);
  for (let i = 0; i < 50; i++) { a.event("launch"); a.front(); }
  await a.advance(305000); assert.equal(a.actions.length, 3); await a.stop();
});
