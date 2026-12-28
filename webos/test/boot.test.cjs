"use strict";
const test = require("node:test"), fs = require("node:fs"), path = require("node:path");
const {bootKey} = require("../src/boot.cjs");
const {base, scratch, disk, assert} = require("../test/helpers.cjs");
const {simulation} = require("../test/tv.cjs");

test("kernel ID reuse after power cycle forces a new clock, watcher restart keeps it", () => {
  const dir = scratch("boot"), run = path.join(dir, "run");
  const first = bootKey(run, "reused");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(bootKey(run, "reused"), first);
  assert.notEqual(bootKey(run, "new"), first);
  fs.renameSync(run, path.join(dir, "previous"));
  assert.notEqual(bootKey(run, "reused"), first);
});
test("invalid existing marker is rejected and left untouched", () => {
  const dir = scratch("boot"), file = path.join(dir, "boot-marker");
  fs.writeFileSync(file, "truncated", {mode:0o600});
  assert.throws(() => bootKey(dir, "reused"), /marker/);
  assert.equal(fs.readFileSync(file, "utf8"), "truncated");
});
test("after power loss preserve usage and grants, require trusted time, reset only the day", async () => {
  const storage = disk({enabled:true, daily_quota_seconds:4200, session_limit_seconds:1800});
  const old = storage.db.load().state;
  const live = {...old, used_ms:240000, session_ms:120000, extra_seconds:120,
    anchor:{...old.anchor, up:979020, boot:"reused"}};
  storage.db.save(live);
  const key = bootKey(scratch("boot"), "reused");
  for (const [gap, valid, used, extra] of [[3600000,false,240,120], [3600000,true,240,120], [86400000,true,0,0]]) {
    const a = await simulation(null,{storage, clock:{boot:key, wall:base+gap}, tv:{time:{timeValid:valid}}});
    const s = a.status();
    assert.equal(s.calendar, valid); assert.equal(s.used_seconds_today, used);
    assert.equal(s.session_used_seconds,120); assert.equal(s.extra_seconds, extra);
    assert.equal(a.actions.length,0); assert.equal(a.db.load().recovered, false);
    await a.stop();
    if (valid) storage.db.save(live);
  }
});
