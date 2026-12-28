"use strict";
const test = require("node:test"), fs = require("node:fs"), path = require("node:path");
const {fork} = require("node:child_process"), crypto = require("node:crypto");
const {at, base, shot, fg, rig, scratch, disk, placeholder, assert} = require("./helpers.cjs");
const {store, logger, LIMIT} = require("../src/storage.cjs");
const {day} = require("../src/quota.cjs"), {verifier} = require("../src/pin.cjs");
const enabled = {enabled: true};
function worker(dir, mode, duration = 0) {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(__dirname, "worker.cjs"), [dir, mode, String(duration)], {execArgv: [], silent: true});
    const timeout = setTimeout(() => { child.kill("SIGKILL"); reject(Error("worker timeout")); }, 6000);
    let message;
    child.on("error", reject);
    child.once("message", value => { message = value; if (mode !== "clean") child.kill("SIGKILL"); });
    child.once("exit", (code, signal) => {
      clearTimeout(timeout);
      if (!message || (mode === "clean" ? code !== 0 : signal !== "SIGKILL" && !code)) reject(Error("worker failure: " + mode));
      else resolve(message);
    });
  });
}
test("committed slices cover every scheduled tick, even with events just before renewal", () => {
  const a = rig({daily_quota_seconds: 31}); a.step(0, shot());
  for (let t = 1; t < 31000; t++) {
    a.step(t, fg()); const d = a.saved(), upper = d.used_ms + d.reserved_ms;
    assert(upper >= t + a.engine.delay()); assert(upper - t <= 5000); assert(d.used_ms <= t);
  }
  a.step(31000); assert(a.saved().locked); assert.equal(a.saved().reserved_ms, 0);
  assert(a.writes.length < 20);
});
test("crash after 6.2 seconds, repeated idle kills, another viewing interval, real PIN verifier survives", async () => {
  const pin = await verifier(String(crypto.randomInt(100000,1000000)));
  const {dir,db} = disk(enabled, pin);
  const first = await worker(dir, "view", 6200);
  assert.equal(first.used, 6.2); const pending = db.load().state;
  assert.equal(pending.used_ms, 4900); assert.equal(pending.reserved_ms, 5000);
  for (let i = 0; i < 3; i++) {
    const next = await worker(dir,"idle"); assert.equal(next.used, 9.9); assert.equal(next.session, 9.9);
    assert.equal(db.load().state.reserved_ms, 0); assert(db.load().state.pin.digest === pin.digest);
  }
  assert.equal((await worker(dir,"view", 300)).used, 10.2); assert.equal((await worker(dir,"idle")).used, 14.9);
});
test("last slice locks on recovery, stays locked on reboot and remains disabled after another crash", async () => {
  const {dir,db} = disk({enabled:true, daily_quota_seconds: 2});
  assert.equal((await worker(dir,"view", 1250)).used, 1.25);
  assert.equal(db.load().state.reserved_ms, 1000);
  const expired = {used:2, session:2, locked:true, enabled:true, closes:1};
  await worker(dir,"view", 100);
  assert.deepEqual(await worker(dir,"view"), expired); assert.deepEqual(await worker(dir,"reboot"), expired);
  assert.equal((await worker(dir,"disable")).enabled, false);
  assert.deepEqual(await worker(dir,"reboot-disabled"), {...expired, enabled:false, closes:0});
});
test("graceful exit clears unused reservation exactly, including sub-second view", async () => {
  const {dir,db} = disk(enabled); const clean = await worker(dir,"clean", 347);
  assert.equal(clean.used, .347); assert.equal(db.load().state.reserved_ms, 0);
  assert.equal((await worker(dir,"idle")).used, .347);
});
test("uninitialized vs provisioned; schema v2 checksum, damaged mirrors and failed re-init", () => {
  const db = store(scratch("fresh")); assert.throws(() => db.startup(), /not initialized/);
  const a = disk(enabled); const original = a.db.load().state;
  for (const name of ["state.json", "state.bak"]) {
    fs.writeFileSync(path.join(a.dir,name), "x".repeat(LIMIT + 1));
    assert(a.db.startup().recovered); assert.deepEqual(a.db.load(), {state:original, recovered:false});
  }
  for (const name of ["state.json", "state.bak"]) fs.writeFileSync(path.join(a.dir,name), JSON.stringify({...original, used_ms: 0}));
  assert(a.db.startup().state.recovery); assert.throws(() => a.db.init(at(0), day(base), placeholder));
});
test("loss between the two atomic renames and an incomplete .new file", () => {
  const {dir,db} = disk(enabled), before = db.load().state;
  const a = rig({},base,before); a.step(0,shot()); a.command(1000,"lock");
  const rename = fs.renameSync;
  try {
    fs.renameSync = (tmp,name) => {
      if (name === path.join(dir,"state.bak")) throw Error("simulated interruption");
      rename(tmp,name);
    };
    assert.throws(() => db.save(a.saved()), /simulated interruption/);
  } finally { fs.renameSync = rename; }
  fs.writeFileSync(path.join(dir,"state.bak.new"), "{");
  assert(db.startup().recovered); assert.deepEqual(db.load(), {state:a.saved(), recovered:false});
  assert.equal(db.load().state.manual_lock, true);
});
test("repeated interruptions during reservation recovery charge one slice, including a torn second copy", () => {
  const {dir,db} = disk(enabled), a = rig({},base,db.load().state);
  a.step(0,shot()); db.save(a.saved());
  for (let i = 0; i < 4; i++) {
    // Each new process dies before committing its recovery. No viewing snapshot.
    const b = rig({}, base, db.startup().state);
    assert.equal(b.status().used_seconds_today, 5); assert.equal(db.load().state.used_ms,0);
  }
  const b = rig({},base,db.startup().state); b.step(20);
  const oldMirror = fs.readFileSync(path.join(dir,"state.bak"));
  db.save(b.saved()); fs.writeFileSync(path.join(dir,"state.bak"),oldMirror);
  const c = rig({},base,db.startup().state); c.step(1000);
  assert.equal(c.status().used_seconds_today,5); assert.equal(db.load().state.reserved_ms,0);
  assert.equal(c.status().session_used_seconds,5);
});
test("divergent valid copies at equal revision require recovery; backup/restore checks STOP", () => {
  const a = disk(enabled), b = disk({enabled:false}), target = path.join(a.dir,"backup");
  assert.throws(() => a.db.backup(target)); a.db.stop(); a.db.backup(target); assert.throws(() => a.db.backup(target));
  fs.copyFileSync(path.join(b.dir,"state.bak"),path.join(a.dir,"state.bak"));
  assert.equal(a.db.startup().state.lock_reason, "recovery"); a.db.resume(); assert.throws(() => a.db.restore(target));
  a.db.stop(); a.db.restore(target); assert(a.db.stopped()); assert(a.db.load().state.enabled);
  assert.equal(a.db.load().state.revision, 2); assert(fs.readdirSync(a.dir).some(f => f.startsWith("before-restore-")));
});
test("diagnostics rotate within both file limits", () => {
  const dir = scratch("log"), log = logger(dir, 512);
  for(let i=0; i<60; i++) log("sample", {i});
  assert.equal(fs.readdirSync(dir).length, 2);
  for(const f of fs.readdirSync(dir)) assert(fs.statSync(path.join(dir,f)).size <= 512);
});
