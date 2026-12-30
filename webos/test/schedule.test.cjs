"use strict";
const test=require("node:test"), fs=require("node:fs"), crypto=require("node:crypto"), path=require("node:path");
const {at,base,placeholder,rig,shot,fg,HOME,YT,assert,disk}=require("./helpers.cjs");
const {simulation}=require("./tv.cjs"), {APP}=require("../src/apps.cjs");
const {initial,validate,validCommand}=require("../src/quota.cjs");
const sleep={sleep_enabled:true,sleep_start:"21:00",sleep_end:"07:00"};
// Produced by v1.2.0 (6b922ca) initial + 8 s ledger.advance + grant + commit.
// Synthetic verifier, application list and time. Independent of the new factory.
const oldState={schema:2,revision:2,applied:2,enabled:true,daily_quota_seconds:2700,session_limit_seconds:900,
  extra_step_seconds:600,reset_minute:360,show_remaining:true,message:"Rest",background:"ocean",
  apps:[{id:YT,name:"Videos",track:true},{id:"io.strem.tv",name:"Phim",track:false}],used_ms:8000,session_ms:8000,
  extra_seconds:300,reserved_ms:5000,manual_lock:false,pin:placeholder,last_reset_date:"2026-12-26",
  last_state_update:"2026-12-26T05:00:08.000Z",anchor:{boot:"first",up:10000,utc:1798261200000},
  verified_utc:1798261208000,lock_reason:null,locked:false};
const encoded=s=>JSON.stringify({...s,sha256:crypto.createHash("sha256").update(JSON.stringify(s)).digest("hex")})+"\n";
test("1.2.0 reservation and interrupted mirror migration charge once, preserve credentials and selected apps",()=>{
  const {db,dir}=disk(), main=path.join(dir,"state.json"), backup=path.join(dir,"state.bak");
  for (const p of [main,backup])fs.writeFileSync(p,encoded(oldState));
  const state=db.startup().state;
  for (const [k,v] of Object.entries(oldState))assert.deepEqual(state[k],v);
  assert.equal(fs.readFileSync(main,"utf8"),encoded(oldState));
  const a=rig({},base,state);a.step(9000,shot(HOME,false));db.save(a.saved());
  // Power loss after the first rename leaves the old second copy intact.
  fs.writeFileSync(backup,encoded(oldState));const fixed=db.startup();assert(fixed.recovered);
  assert.deepEqual(fs.readFileSync(main),fs.readFileSync(backup));
  assert.equal(fixed.state.used_ms,13000);assert.equal(fixed.state.session_ms,13000);assert.equal(fixed.state.reserved_ms,0);
  assert.equal(fixed.state.extra_seconds,300);assert.deepEqual(fixed.state.pin,placeholder);assert.equal(fixed.state.applied,2);
  assert.deepEqual(fixed.state.apps,oldState.apps);assert.equal(fixed.state.session_limit_weekend_seconds,900);
  assert.equal(db.startup().state.used_ms,13000);
});
test("invalid legacy migration stays read-only in recovery even with a correct checksum",()=>{
  const {db,dir}=disk(), bytes=encoded({...oldState,session_gap_minutes:5});
  const files=["state.json","state.bak"].map(n=>path.join(dir,n));
  for (const p of files)fs.writeFileSync(p,bytes);
  assert(db.startup().state.recovery);
  for (const p of files)assert.equal(fs.readFileSync(p,"utf8"),bytes);
});
test("sleep alerts are issued once each and lock at the boundary",()=>{
  const a=rig(sleep,Date.parse("2026-12-26T20:49:59+07:00"));a.step(0,shot(HOME,false));
  a.step(1000);assert.match(a.engine.notice(),/10 phút/);assert.equal(a.saved().warnings,1);
  a.step(481000);assert.match(a.engine.notice(),/2 phút/);assert.equal(a.saved().warnings,3);
  a.step(601000);assert.equal(a.status().lock_reason,"sleep");
  a.command(601000,"reset_day");assert.equal(a.status().lock_reason,"sleep");
  a.command(601000,"parent_free",30);a.step(2401000);assert.equal(a.status().lock_reason,"sleep");
});
test("unknown foreground at the gap boundary never grants a new session after scheduler loss",()=>{
  const a=rig({session_gap_minutes:1});a.step(0,shot());a.step(1000,fg(HOME));
  a.step(62000,{source:"gap",skipInterval:true});a.step(65000,shot());assert.equal(a.status().session_used_seconds,1);
  a.step(66000,{source:"gap",standby:true});a.step(119000,shot());a.step(128000);
  assert.equal(a.status().session_used_seconds,11);
});
test("manual lock overrides free viewing and a backward date confirmation cannot extend it",()=>{
  const a=rig();a.step(0,shot());a.command(0,"parent_free",180);a.command(0,"lock");assert.equal(a.status().lock_reason,"manual");
  a.command(0,"reset_bonus");assert.equal(a.status().lock_reason,"manual");
  a.command(0,"unlock");assert(a.status().parent_free);
  a.step(1000,{source:"tick"},{wall:base-50000});a.command(1000,"confirm_date","2026-12-26",{wall:base-50000});
  assert.equal(a.status().parent_free_until,0);
});
for(const [date,weekend] of [["2026-12-25",true],["2026-12-27",false]])test(`midnight ${date} selects new limits without moving reset`,()=>{
  const a=rig({daily_quota_weekday_seconds:30,daily_quota_weekend_seconds:20,session_limit_weekday_seconds:10,
    session_limit_weekend_seconds:5,reset_minute:360},Date.parse(date+"T23:59:59+07:00"));
  a.step(0,shot());a.step(2000);const s=a.status();
  assert.equal(s.weekend,weekend);assert.equal(s.session_limit_seconds,weekend?5:10);
  assert.equal(s.daily_quota_seconds,weekend?20:30);assert.equal(s.used_seconds_today,2);assert.equal(s.last_reset_date,date);
});
test("both limits can be unlimited, then a lower cap takes effect immediately",()=>{
  const a=rig({session_limit_seconds:0,daily_quota_seconds:0});a.step(0,shot());a.step(7200000);
  assert(!a.status().locked);assert.equal(a.status().used_seconds_today,7200);
  a.command(7200000,"configure",{session_limit_weekend_seconds:60});assert.equal(a.calls.length,1);
  a.command(7200000,"unlock");assert.equal(a.status().session_used_seconds,0);assert.equal(a.status().used_seconds_today,7200);
});
test("sleep across midnight, priority and end with exhausted quota",()=>{
  const a=rig({...sleep,daily_quota_seconds:1},Date.parse("2026-12-26T20:59:59+07:00"));
  a.step(0,shot());a.step(1000);assert.equal(a.status().lock_reason,"sleep");
  a.command(1000,"grant",60);a.command(1000,"new_session");assert.equal(a.status().lock_reason,"sleep");
  a.command(1000,"lock");a.command(1000,"reset_day");assert.equal(a.status().lock_reason,"manual");
  a.command(1000,"unlock");assert.equal(a.status().lock_reason,"sleep");
  a.step(36001000);assert(!a.status().locked);
  const b=rig({...sleep,session_limit_seconds:1},Date.parse("2026-12-26T20:59:59+07:00"));
  b.step(0,shot());b.step(1000);b.step(36001000);assert.equal(b.status().lock_reason,"session_limit");
});
test("identical sleep boundaries are disabled and invalid input never mutates",()=>{
  const a=rig({...sleep,sleep_start:"07:00"});a.step(0,shot());assert(!a.status().locked);
  for(const value of [{sleep_end:"7:00"},{sleep_start:"24:00"},{sleep_start:"12:60"},{session_gap_minutes:61},
    {bonus_options:[]},{bonus_options:[5,5]},{bonus_options:[0]},{bonus_options:[1,2,3,4,5,6,7,8,9]}])
    assert(!validCommand({version:1,op:"configure",value},a.engine.state));
});
test("shared bonus can unlock both caps, reset re-locks; reset day preserves a manual lock",()=>{
  const a=rig({daily_quota_seconds:1,session_limit_seconds:1});a.step(0,shot());a.step(1000);
  a.command(1000,"unlock");assert.equal(a.status().lock_reason,"daily_quota");
  a.command(1000,"grant",30);assert.equal(a.status().session_remaining_seconds,30);assert.equal(a.status().remaining_seconds,30);
  a.command(1000,"reset_bonus");assert(a.status().locked);a.command(1000,"lock");a.command(1000,"reset_day");
  assert.equal(a.status().lock_reason,"manual");assert.equal(a.status().used_seconds_today,0);
  assert.equal(a.status().session_used_seconds,0);assert.equal(a.status().extra_seconds,0);
});
for(const [name,row,reset] of [["Home",fg(HOME),true],["PIN",fg(APP),true],["standby",{source:"gap",standby:true},false],
  ["unknown",{source:"gap"},false],["missing foreground",fg("none"),false],["counted",fg(YT),false]])test(`gap boundary: ${name}`,()=>{
  const a=rig({session_limit_seconds:1,session_gap_minutes:1});a.step(0,shot());a.step(1000,row);
  a.step(60999);assert.equal(a.status().session_used_seconds,1);a.step(61000);
  assert.equal(a.status().session_used_seconds,reset?0:1);assert.equal(a.status().used_seconds_today,1);
  if(name==="standby") {a.step(62000,shot(HOME,false));assert.equal(a.status().session_used_seconds,0);}
});
test("gap is continuous; disabling gap prevents automatic resets",()=>{
  const a=rig();a.step(0,shot());a.step(1000,fg(HOME));a.step(290000,fg(YT));a.step(295000,fg(HOME));a.step(300001);
  assert.equal(a.status().session_used_seconds,6);a.command(300001,"configure",{session_gap_minutes:0});a.step(700000);
  assert.equal(a.status().session_used_seconds,6);
});
test("absolute free window survives restart and re-enforces at the exact expiry",()=>{
  const a=rig({session_limit_seconds:1});a.step(0,shot());a.step(1000);a.command(1000,"parent_free",30);
  assert(!a.status().locked && !a.engine.watching());const b=rig({},base,a.saved());b.step(2000,shot());
  b.step(1800999);assert(b.status().parent_free);b.step(1801000);
  assert.equal(b.status().lock_reason,"session_limit");assert.equal(b.calls.length,1);assert.equal(b.status().session_used_seconds,1);
});
test("free window bypasses sleep only with trusted time, manual always wins",()=>{
  const a=rig({...sleep,sleep_start:"11:00",sleep_end:"18:00"});a.step(0,shot());a.command(0,"parent_free");
  assert.equal(a.status().free_remaining_seconds,7200);a.step(50,{source:"tick"},{wall:base-50000});
  assert(!a.status().parent_free && a.status().locked);a.step(100);a.command(100,"lock");assert.equal(a.status().lock_reason,"manual");
  a.command(100,"unlock");a.command(100,"stop_parent_free");assert.equal(a.status().lock_reason,"sleep");
});
test("one alert per threshold across foreground changes and rearm after grant",()=>{
  const a=rig({session_limit_seconds:601});a.step(0,shot());a.step(1000);assert.equal(a.saved().warnings,1);
  a.step(1000,fg(HOME));a.step(1000,fg(YT));a.step(481000);assert.equal(a.saved().warnings,3);
  a.command(481000,"grant",60);assert.equal(a.status().warnings,0);
});
test("sleep prompts native UI over Home or unmetered card without closing either",async()=>{
  for(const front of [HOME,"other.package"]){
    const a=await simulation({enabled:true,...sleep,sleep_start:"11:00",sleep_end:"18:00"},{tv:{front}});
    await a.advance(1000);assert.deepEqual(a.actions.map(x=>x.id),[APP]);a.front(APP);await a.advance(5000);
    assert.equal(a.actions.length,1);await a.stop();
  }
});
test("migration of schema 2 is lazy, validates both copies and keeps identity and audit counters",()=>{
  const storage=disk();const legacy=initial(at(0),placeholder,{daily_quota_seconds:2700,session_limit_seconds:900});
  for(const key of Object.keys(legacy))if(/weekday|weekend|^sleep_|^policy_|^session_gap|^parent_free|^clock_held|^warnings|bonus_options/.test(key))delete legacy[key];
  Object.assign(legacy,{used_ms:7040,session_ms:3000,extra_seconds:300,applied:53,revision:80});
  const bytes=JSON.stringify({...legacy,sha256:crypto.createHash("sha256").update(JSON.stringify(legacy)).digest("hex")})+"\n";
  for(const n of ["state.json","state.bak"])fs.writeFileSync(path.join(storage.dir,n),bytes);
  const s=storage.db.startup().state;
  assert.equal(s.policy_version,3);assert.equal(s.daily_quota_weekend_seconds,2700);assert.equal(s.session_limit_weekday_seconds,900);
  for(const k of Object.keys(legacy))assert.deepEqual(s[k],legacy[k]);
  assert.equal(fs.readFileSync(path.join(storage.dir,"state.json"),"utf8"),bytes);
  assert.throws(()=>validate({...legacy,sleep_enabled:true}));assert.throws(()=>validate({...legacy,locked:true}));
  assert(!validCommand({op:"reset_day",version:0},{recovery:true,applied:0}));
});
