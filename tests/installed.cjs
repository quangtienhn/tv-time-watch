"use strict";
// Test the unpacked monitor only. No platform services, TV paths or real PINs.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const assert = require("node:assert/strict");
const lab = path.resolve(process.argv[2]);
assert.equal(path.dirname(lab),path.resolve(__dirname,"../.test-data"));
const root = path.join(lab,"monitor"), data = path.join(root,"data");
const load = name => require(path.join(root,"src",name+".cjs"));
async function check() {
  assert(!fs.existsSync(data));
  for (const name of ["api","watch","policy","pairing","navigation","installed-ui"]) load(name);
  assert.equal(load("apps").APP,"com.local.tvtimewatch");
  assert.equal(load("device").data, data);
  assert.equal(load("device").run, "/tmp/tv-time-watch");
  fs.mkdirSync(data,{mode:0o700});
  const db = load("storage").store(data), {day} = load("quota");
  const now = {boot:"unit-test", ms:0, up:0, wall:Date.now()};
  assert.throws(()=>db.startup(),/not initialized/);
  const verifier = await load("pin").verifier(String(crypto.randomInt(1000000)).padStart(6,"0"));
  assert.throws(()=>db.init(now,"not-a-date",verifier));
  const s = db.init(now,day(now.wall),verifier);
  assert.deepEqual([s.enabled,s.locked,s.session_limit_seconds,s.daily_quota_seconds,s.extra_step_seconds],
                   [false,false,1800,4200,600]);
  assert.deepEqual(s.apps,[{id:"youtube.leanback.v4",name:"YouTube",track:true}]);
  assert(!db.stopped() && !db.load().recovered && !fs.existsSync(path.join(data,"ha-active.json")));
  assert.throws(()=>db.init(now,day(now.wall),verifier));
  db.stop(); assert(db.stopped());
  db.backup(path.join(lab,"backup"));
  db.resume(); assert(!db.stopped());
  db.stop();
  const saved = path.join(lab,"stopped-installation");
  fs.renameSync(root,saved);
  assert(!fs.existsSync(root) && fs.existsSync(path.join(saved,"data","STOP")));
  assert(fs.readFileSync(path.join(saved,"data","state.json")).equals(fs.readFileSync(path.join(lab,"backup","state.json"))));
}
check().catch(()=>{console.error("Isolated installation check failed");process.exitCode=1;});
