"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {rig,shot,fg,HOME,base}=require("./helpers.cjs");
const {APP}=require("../src/apps.cjs");
const {simulation}=require("./tv.cjs");
const settings={enabled:true,session_limit_seconds:1,daily_quota_seconds:3600,session_gap_minutes:2};
const exhausted=(patch={})=>{const a=rig({...settings,...patch});a.step(0,shot());a.step(1000);return a;};

test("rest regression: lost reader ACK cannot restart an exhausted-session cooldown",async()=>{
  const a=await simulation(settings);
  try {
    a.open();await a.advance(1000);a.finish();await a.advance(1000);a.front(APP);
    assert.equal(a.status().lock_reason,"session_limit");await a.advance(59000);
    a.tv.missing="running";a.readers.running.exit();await a.advance(65000);
    assert(!a.status().ready && a.status().locked,"expired timer alone cannot unlock without observations");
    a.tv.missing=null;await a.advance(65000);
    const s=await a.handle("ha","/status");
    assert(s.ready && !s.degraded);assert.equal(s.session_used_seconds,0,"reconnect must re-evaluate the elapsed cooldown, not restart it");
    assert.equal(s.used_seconds_today,1);assert.equal(s.lock_reason,null);
    assert.equal(a.logs.filter(e=>e.event==="session_gap").length,1);
    await a.advance(10000);assert.equal(a.logs.filter(e=>e.event==="session_gap").length,1);
  } finally {await a.stop();}
});
for(const minutes of [2,5])test(`rest ${minutes}m: expiry, day preservation and duplicate ticks`,()=>{
  const a=exhausted({session_gap_minutes:minutes});a.step(1000,fg(APP));
  a.step(1000+minutes*60000-1);assert.equal(a.status().lock_reason,"session_limit");
  a.step(1000+minutes*60000);assert.equal(a.status().session_used_seconds,0);
  assert.equal(a.status().used_seconds_today,1);assert.equal(a.status().lock_reason,null);
  assert.equal(a.status().session_remaining_seconds,1);const applied=a.status().version;
  a.step(1000+minutes*60000);a.step(2000+minutes*60000);
  assert.equal(a.status().version,applied);assert.equal(a.events.filter(e=>e.event==="session_gap").length,1);
});
test("rest 0 disables automatic session refresh",()=>{
  const a=exhausted({session_gap_minutes:0});a.step(1000,fg(APP));a.step(601000);
  assert.equal(a.status().session_used_seconds,1);assert.equal(a.status().lock_reason,"session_limit");
  assert(!a.events.some(e=>e.event==="session_gap"));
});
for(const blocker of ["daily_quota","manual","sleep"])test(`rest expiry does not refresh a session blocked by ${blocker}`,()=>{
  const a=exhausted(blocker==="daily_quota"?{daily_quota_seconds:1}:{});
  if(blocker==="manual")a.command(1000,"lock");
  if(blocker==="sleep")a.command(1000,"configure",{sleep_enabled:true,sleep_start:"11:00",sleep_end:"18:00"});
  a.step(1000,fg(APP));a.step(121000);
  assert.equal(a.engine.restStatus().state,"waiting");
  assert(a.engine.restStatus().blocked_by.includes(blocker));
  assert.equal(a.status().session_used_seconds,1,"blocked expiry must not silently reset session state");
  assert.equal(a.status().used_seconds_today,1);assert.equal(a.status().lock_reason,blocker);
  assert(!a.events.some(e=>e.event==="session_gap"));
});
test("rest survives Monitor restart without granting time before the durable deadline",()=>{
  const a=exhausted();a.step(1000,fg(APP));a.step(61000);
  const b=rig({},base,a.saved());b.step(61000,shot(APP,false));b.step(120999);
  assert.equal(b.status().lock_reason,"session_limit");b.step(121000);
  assert.equal(b.status().session_used_seconds,0);assert.equal(b.status().used_seconds_today,1);
});
test("elapsed rest waits for readiness, then retries at a valid snapshot",()=>{
  const a=exhausted();a.step(1000,fg(APP));a.step(61000,{source:"gap"});a.step(121000);
  assert.equal(a.status().lock_reason,"session_limit");a.step(130000,shot(APP,false));
  assert.equal(a.status().lock_reason,null);assert.equal(a.status().used_seconds_today,1);
  assert.equal(a.engine.restStatus().state,"idle");
});
test("watcher restart restores serialized deadline and does not replay a refresh",async()=>{
  const a=await simulation(settings);a.open();await a.advance(1000);a.finish();await a.advance(1000);a.front(APP);
  await a.advance(59000);const deadline=a.db.load().state.rest_until;
  assert.equal(deadline,base+121000);await a.stop();
  const b=await simulation(settings,{storage:{db:a.db,dir:a.dir},ms:64000,tv:{front:APP}});
  try {
    assert.equal(b.status().session_rest.until,deadline);await b.advance(56999);
    assert.equal(b.status().lock_reason,"session_limit");await b.advance(1);
    assert.equal(b.status().session_rest.state,"idle");assert.equal(b.status().session_used_seconds,0);
    assert.equal(b.status().used_seconds_today,1);await b.advance(5000);
    assert.equal(b.logs.filter(e=>e.event==="session_gap").length,1);
  } finally {await b.stop();}
});
test("degraded/unconfirmed close holds an elapsed timer until actual non-managed foreground is confirmed",async()=>{
  const a=await simulation(settings,{tv:{reject:true}});
  try {
    a.open();await a.advance(125000);const s=a.status();
    assert(s.degraded && s.locked);assert.equal(s.session_used_seconds,1);
    assert.equal(s.session_rest.state,"waiting");assert(s.session_rest.blocked_by.includes("observation"));
    assert(!a.logs.some(e=>e.event==="session_gap"));
    a.tv.reject=false;a.finish();await a.advance(1000);a.front(APP);await a.advance(1000);
    assert.equal(a.status().lock_reason,null);assert.equal(a.status().used_seconds_today,1);
  } finally {await a.stop();}
});
test("manual blocker is reevaluated after explicit removal, without refunding the day",()=>{
  const a=exhausted();a.step(1000,fg(APP));a.command(1000,"lock");a.step(121000);
  assert.equal(a.status().session_used_seconds,1);assert.equal(a.status().lock_reason,"manual");
  a.command(122000,"unlock");assert.equal(a.status().session_used_seconds,0);
  assert.equal(a.status().lock_reason,null);assert.equal(a.status().used_seconds_today,1);
});
test("Parent Free prevents a due refresh and is not extended or cleared by rest",()=>{
  const a=exhausted();a.step(1000,fg(APP));a.command(1000,"parent_free",30);const until=a.status().parent_free_until;
  a.step(121000);assert.equal(a.status().session_used_seconds,1);assert.equal(a.status().parent_free_until,until);
  assert(a.engine.restStatus().blocked_by.includes("parent_free"));
});
test("persisted rest metadata is bounded and legacy state has no fabricated historical deadline",()=>{
  const {validate}=require("../src/quota.cjs"),a=rig(settings),state=structuredClone(a.saved());
  assert.equal(state.rest_until,undefined);assert.throws(()=>validate({...state,rest_until:-1}));
  assert.throws(()=>validate({...state,rest_until:state.verified_utc+3600001}));
  assert.equal(a.engine.restStatus().state,"idle");
});
test("configuration edit restarts the full configured wait; 0 cancels it",()=>{
  const a=exhausted();a.step(1000,fg(APP));a.command(61000,"configure",{session_gap_minutes:5});
  a.step(360999);assert.equal(a.status().lock_reason,"session_limit");a.step(361000);
  assert.equal(a.status().session_used_seconds,0);
  const b=exhausted();b.step(1000,fg(HOME));b.command(61000,"configure",{session_gap_minutes:0});b.step(601000);
  assert.equal(b.status().session_used_seconds,1);
});
test("disabled management and unverified clock cannot refresh an expired session",()=>{
  for(const mode of ["disabled","clock"]){
    const a=exhausted();a.step(1000,fg(APP));
    if(mode==="disabled")a.command(61000,"configure",{enabled:false});
    a.step(121000,undefined,mode==="clock"?{wall:base-60000}:undefined);
    assert.equal(a.status().session_used_seconds,1);assert.equal(a.status().used_seconds_today,1);
  }
});
test("session refresh never refunds bonus, day usage or changes manual/PIN/apps",()=>{
  const a=rig(settings);a.command(0,"grant",60);a.step(0,shot());a.step(61000,fg(APP));
  const before=a.status(),pin=structuredClone(a.engine.state.pin);a.step(181000);
  assert.equal(a.status().session_used_seconds,0);assert.equal(a.status().used_seconds_today,61);
  assert.equal(a.status().extra_seconds,60);assert.deepEqual(a.status().apps,before.apps);
  assert.deepEqual(a.engine.state.pin,pin);assert.equal(a.status().manual_lock,false);
});
