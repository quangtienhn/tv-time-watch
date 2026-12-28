"use strict";
const test = require("node:test"), crypto = require("node:crypto");
const {simulation} = require("./tv.cjs");
const {assert, HOME, YT} = require("./helpers.cjs");
const {APP} = require("../src/apps.cjs");
const {verifier} = require("../src/pin.cjs");
const player = "org.example.player", other = "other.package";
const pin = String(crypto.randomInt(1000000)).padStart(6,"0"), hash = verifier(pin);
const settings = {enabled:true, apps:[{id:YT,name:"YouTube",track:true},{id:player,name:"Phim",track:true}]};
const open = async (extra={}) => simulation({...settings,...extra},{pin:await hash});
const login = a => a.handle("tv","/login",{pin});
const action = (a, {state:{version, instance},access}, op, value) => a.handle("tv","/command",{op,version,instance,value,protocol:3},access);
const launches = a => a.actions.filter(r=>r.method==="launch" && r.id!==APP).map(r=>r.id);
for(const [op,value] of [["grant",60],["parent_free",30],["reset_day"],["configure",{enabled:false}],["unlock"]]) {
  test(`${op}: return once from quota PIN screen; HA never changes an unrelated foreground`,async()=>{
    const a=await open({session_limit_seconds:1});a.open();await a.advance(1000);a.finish();await a.advance(400);a.front(APP);
    const state=await a.handle("ha","/status");
    const result=await a.handle("ha","/command",{protocol:3,version:state.version,instance:state.instance,op,value});
    assert.equal(result.return_result,"reopened");assert.deepEqual(launches(a),[YT]);await a.stop();
    const b=await open({session_limit_seconds:1});b.open();await b.advance(1000);b.finish();await b.advance(400);b.front(other);
    const current=await b.handle("ha","/status");
    await b.handle("ha","/command",{protocol:3,version:current.version,instance:current.instance,op,value});
    assert.deepEqual(launches(b),[]);await b.stop();
  });
}
function show(a, id) {
  a.residents([id]); a.front(id); a.event("background",id);
  a.front(""); a.front(HOME); a.event("launch",APP); a.front(APP); a.front(APP);
}

for (const id of [YT, player, other]) test(`PIN unlock reactivates ${id} at most once, including unmanaged apps`,async()=>{
  const a = await open(); show(a,id); a.change("lock");
  const parent = await login(a);
  const result = await action(a,parent,"unlock");
  assert(!result.locked && result.return_result==="reactivated"); assert.deepEqual(launches(a),[id]);
  await assert.rejects(action(a,parent,"unlock"), /denied/);
  assert.equal(await a.monitor.resume(result.version,()=>true),"unknown");
  assert.deepEqual(launches(a),[id]); await a.stop();
});

for (const id of [YT,player]) test(`confirmed quota close, PIN prompt and new session reopen only ${id}`,async()=>{
  const a=await open({session_limit_seconds:1}); a.residents([id]); a.front(id); await a.advance(1000);
  a.event("stop",id); a.residents([]); a.front(HOME); await a.advance(350);
  assert.deepEqual(a.actions.map(r=>r.id),[id,APP]); a.front(APP);
  const result=await action(a,await login(a),"new_session");
  assert.equal(result.return_result,"reopened"); assert.equal(result.session_used_seconds,0);
  assert.equal(result.used_seconds_today,1); assert.deepEqual(launches(a),[id]);
  a.event("launch",id); a.residents([id]); a.front(id); await a.advance(500);
  assert(a.status().tracking); assert.deepEqual(launches(a),[id]); await a.stop();
});

for (const [reason,change,expected] of [
  ["quit",a=>a.event("stop",player),"unknown"],
  ["no longer resident",a=>{a.tv.apps=[];},"closed"],
  ["uninstalled",a=>{a.tv.uninstalled=true;},"missing"],
  ["metadata unavailable",a=>{a.tv.noInfo=true;},"failed"],
  ["system surface",a=>{a.tv.system=true;},"failed"],
  ["foreground changed silently",a=>{a.tv.front=other;},"cancelled"],
  ["launch rejected",a=>{a.tv.noApp=true;},"failed"],
  ["expired visit",a=>a.advance(120001),"cancelled"],
  ["suspended PIN screen",a=>a.event("suspended",APP),"unknown"]
]) test(`safe return fallback: ${reason}`,async()=>{
  const a=await open(); show(a,player); await change(a);
  const result=await action(a,await login(a),"new_session");
  assert.equal(result.return_result,expected); assert.equal(result.session_used_seconds,0);
  assert.deepEqual(launches(a),reason==="launch rejected"?[player]:[]);
  assert.equal(await a.monitor.resume(result.version,()=>true),"unknown"); await a.stop();
});

test("Home, unknown, expired Home transition and reconnect do not infer a destination",async()=>{
  const a=await open(); a.front(APP); let session=await login(a);
  assert.equal((await action(a,session,"new_session")).return_result,"unknown");
  a.residents([player]); a.front(player); a.front(HOME); await a.advance(12001); a.front(APP);
  session=await login(a); assert.equal((await action(a,session,"new_session")).return_result,"unknown");
  show(a,player); a.readers.running.exit(); await a.advance(2000);
  assert.equal((await action(a,await login(a),"new_session")).return_result,"unknown");
  assert.deepEqual(launches(a),[]); await a.stop();
});

test("Community Home can receive the PIN prompt and cannot become the return destination",async()=>{
  const home="com.mbs.communityhome", a=await open({session_limit_seconds:1});
  a.residents([home]); a.front(home); a.front(APP);
  assert.equal((await action(a,await login(a),"new_session")).return_result,"unknown");
  a.residents([player,home]); a.front(player); await a.advance(1000);
  a.event("stop",player); a.residents([home]); a.front(home); await a.advance(350);
  assert.deepEqual(a.actions.map(r=>r.id),[player,APP]); a.front(APP);
  const result=await action(a,await login(a),"new_session");
  assert.equal(result.return_result,"reopened"); assert.deepEqual(launches(a),[player]);
  await a.stop();
});

test("a brief visit to Community Home keeps only the actual player as a warm return target",async()=>{
  const home="com.mbs.communityhome", a=await open();
  a.residents([player,home]); a.front(player); a.event("background",player);
  a.event("launch",home); a.front(home); await a.advance(500); a.front(APP);
  const result=await action(a,await login(a),"new_session");
  assert.equal(result.return_result,"reactivated"); assert.deepEqual(launches(a),[player]);
  await a.stop();
});

test("incorrect PIN and failed commands cannot launch; HA unlock returns only from the locked PIN card",async()=>{
  const a=await open(); show(a,player); a.change("lock");
  const wrong=String((Number(pin)+1)%1000000).padStart(6,"0");
  await assert.rejects(a.handle("tv","/login",{pin:wrong}),/denied/); await a.advance(1000);
  const parent=await login(a);
  await assert.rejects(action(a,parent,"new_session"),/invalid/);
  await assert.rejects(action(a,parent,"configure",{apps:[]}),/denied/);
  await a.handle("ha","/command",{op:"unlock",protocol:3,instance:parent.state.instance,version:parent.state.version});
  await assert.rejects(action(a,parent,"unlock"),/conflict/);
  assert.deepEqual(launches(a),[player]); await a.stop();
});

test("manual unlock while daily quota is exhausted does not return",async()=>{
  const a=await open({daily_quota_seconds:1}); a.open(); await a.advance(1000); a.finish(); await a.advance(500);
  a.front(APP); a.change("lock"); const result=await action(a,await login(a),"unlock");
  assert.equal(result.lock_reason,"daily_quota"); assert(!result.return_result); assert.deepEqual(launches(a),[]); await a.stop();
});

for (const reason of ["lock","logout","closed","switch"]) test(`return cancelled during asynchronous checks: ${reason}`,async()=>{
  const a=await open(); show(a,player); a.tv.infoDelay=250;
  const parent=await login(a), pending=action(a,parent,"new_session"); await a.advance(50);
  if (reason==="lock") a.change("lock");
  if (reason==="logout") await a.handle("tv","/logout",{},parent.access);
  if (reason==="closed") a.event("stop",player);
  if (reason==="switch") a.front(other);
  await a.advance(300); assert.equal((await pending).return_result,"cancelled");
  assert.deepEqual(launches(a),[]); await a.stop();
});
