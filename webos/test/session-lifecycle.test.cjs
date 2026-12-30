"use strict";
const test=require("node:test");
const {rig,shot,fg,HOME,YT,base,assert}=require("./helpers.cjs");
const {ledger,publicState}=require("../src/quota.cjs");
const settings={session_limit_seconds:60,daily_quota_seconds:600,session_gap_minutes:5};
function exhausted(extra={}) {
  const a=rig({...settings,...extra});a.step(0,shot());a.step(60000);
  assert.equal(a.status().lock_reason,"session_limit");
  return a;
}
test("reproduce next-day startup: daily reset is not a new session after an unobserved power outage",()=>{
  const a=exhausted();const state={...a.saved(),reserved_ms:0};
  let saved;
  const b=ledger(state,s=>{saved=s;},()=>{});
  const wall=base+86400000;
  b.advance({ms:0,up:10000,wall,boot:"second",serviceUtc:wall},false);b.commit({wall,ms:0});
  assert(saved);const s=publicState(b.state);
  assert.equal(s.used_seconds_today,0);assert.equal(s.extra_seconds,0);
  assert.equal(s.session_used_seconds,60);assert.equal(s.lock_reason,"session_limit");
  assert.deepEqual(s.apps,a.status().apps);
});
for(const [name,row,resets] of [["standby",{source:"gap",standby:true},false],["Home",fg(HOME),true],
  ["Screen Saver/unknown",{source:"gap"},false],["scheduler gap",{source:"gap",skipInterval:true},false],
  ["managed app",fg(YT),false]])test(`session gap: ${name}`,()=>{
  const a=exhausted();a.step(60000,row);a.step(359999);
  assert.equal(a.status().session_used_seconds,60);a.step(360000);
  assert.equal(a.status().session_used_seconds,resets?0:60);
  assert.equal(a.status().used_seconds_today,60);
  if(name==="standby") {a.step(361000,shot(HOME,false));assert.equal(a.status().session_used_seconds,0);}
});
test("short standby, Monitor restart, HA restart and app switching cannot invent a break",()=>{
  const a=exhausted();a.step(60000,{source:"gap",standby:true});a.step(100000,shot());
  assert.equal(a.status().session_used_seconds,60);
  const b=rig({},base,a.saved());b.step(120000,shot());
  assert.equal(b.status().lock_reason,"session_limit");
  b.step(121000,fg("other.package"));b.step(122000,fg(YT));
  assert.equal(b.status().session_used_seconds,60);
});
test("a verified rest never bypasses daily, manual or sleep locks",()=>{
  for(const [extra,reason] of [[{daily_quota_seconds:60},"daily_quota"],
    [{sleep_enabled:true,sleep_start:"11:00",sleep_end:"18:00"},"sleep"]]) {
    const a=rig({...settings,...extra});a.step(0,shot());a.step(60000,fg(HOME));a.step(360000);
    assert.equal(a.status().lock_reason,reason);
  }
  const a=exhausted();a.command(60000,"lock");a.step(60000,fg(HOME));a.step(360000);
  assert.equal(a.status().lock_reason,"manual");assert.equal(a.status().used_seconds_today,60);
});
test("no verified time after a new boot cannot reset either budget, PIN or free-window expiry",()=>{
  const a=exhausted();const prior={...a.saved(),reserved_ms:0};
  const b=ledger(prior,()=>{},()=>{});b.advance({ms:0,up:10,wall:base+86400000,boot:"new"},false);
  assert(!b.trusted());assert.equal(b.state.session_ms,prior.session_ms);assert.equal(b.state.used_ms,prior.used_ms);
  assert.deepEqual(b.state.pin,prior.pin);
});
test("reset_minute boundary resets day and bonus only, manual action new_session keeps the day",()=>{
  const origin=Date.parse("2026-12-26T05:59:00+07:00"),a=rig({...settings,reset_minute:360},origin);
  a.step(0,shot());a.step(30000,fg(HOME));a.command(30000,"grant",120);a.step(60000);
  assert.equal(a.status().used_seconds_today,0);assert.equal(a.status().extra_seconds,0);
  assert.equal(a.status().session_used_seconds,30);a.command(61000,"new_session");
  assert.equal(a.status().session_used_seconds,0);assert.equal(a.status().used_seconds_today,0);
});
