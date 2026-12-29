"use strict";
const test = require("node:test"), fs = require("node:fs"), path = require("node:path");
const {simulation} = require("./tv.cjs");
const {assert, YT, HOME, disk, rig, at, placeholder, fg} = require("./helpers.cjs");
const {APP, validApps, isHome, eligible, managed} = require("../src/apps.cjs");
const defaults = [{id:YT, name:"YouTube", track:true}];
const {initial, validate, publicState} = require("../src/quota.cjs");
const player = "org.example.player", other = "other.package";
const movie = {id:player, name:"Phim", track:true};
const apps = [...defaults, movie, {id:other, name:"Tin tức", track:false}];
const settings = {enabled:true, apps};
const select = async (a, list, more = {}) => {
  const {instance, version} = await a.handle("ha","/status");
  return a.handle("ha","/command",{op:"configure", protocol:3,instance, version, value:{apps:list, ...more}});
};
const ids = a => a.actions.map(x => x.id);
const community = "com.mbs.communityhome", helper = "com.mbs.communityhomehelper";

test("TV Time Watch protects its own card and shares one quota between YouTube and Stremio", async () => {
  const a = await simulation({enabled:true});
  const stremio = "io.strem.tv";
  assert.equal(APP, "com.local.tvtimewatch");
  assert.equal(YT, "youtube.leanback.v4");
  assert(!eligible(APP) && !eligible(APP.toUpperCase()));
  await select(a, [...defaults, {id:stremio, name:"Stremio", track:true}]);
  a.residents([YT,stremio,community,helper,other,APP]);
  for (const [id, ms] of [[YT,20000],[stremio,20000],[community,15000],[helper,2000],[other,15000],[APP,1000],[YT,10000]]) {
    a.front(id); await a.advance(ms);
    assert.equal(a.status().tracking, [YT,stremio].includes(id));
  }
  a.front(community);
  const s = await a.handle("ha","/status");
  assert.deepEqual(s.apps.map(x=>x.id), [YT,stremio]);
  assert.deepEqual([s.used_seconds_today,s.session_used_seconds],[50,50]);
  assert.deepEqual(a.actions,[]);
  await a.stop();
});

test("fresh state, omitted app list and intentional empty selection are distinct", () => {
  const fresh = initial(at(0),placeholder);
  assert.deepEqual([fresh.enabled,fresh.session_limit_seconds,fresh.daily_quota_seconds,fresh.extra_step_seconds], [false,1800,4200,600]);
  assert.deepEqual(publicState(fresh).apps, defaults);
  assert.deepEqual(publicState(validate({...fresh, apps:[]})).apps, []);
  for (const patch of [{apps:null}, {apps:[{id:player}]}, {apps:[movie,movie]}, {pin:undefined}, {used_ms:undefined}])
    assert.throws(() => validate({...fresh, ...patch}), /invalid state/);
});

test("upgrade with non-default quotas, used time, PIN, grants and lock; no rewrite on read", async () => {
  const storage = disk({enabled:false, daily_quota_seconds:3600, session_limit_seconds:1250, extra_step_seconds:300});
  const before = {...storage.db.load().state, manual_lock:true, locked:true, lock_reason:"manual", used_ms:300015,
    session_ms:168000, extra_seconds:720, applied:9, revision:44};
  storage.db.save(before);
  const a = await simulation(null,{storage});
  assert.deepEqual(a.status().apps,defaults);
  assert.deepEqual(storage.db.load().state,before);
  const status = await select(a, apps);
  status.apps[1].track = false;
  assert.deepEqual(a.status().apps,apps);
  await a.stop();
  const b = await simulation(null,{storage});
  assert.deepEqual(storage.db.load().state,{...before, apps, applied:10, revision:45});
  assert.deepEqual(b.status().apps,apps);
  await select(b,[]); await b.stop();
  const c = await simulation(null,{storage});
  assert.deepEqual(c.status().apps,[]); assert(c.status().manual_lock && !c.status().enabled);
  await c.stop();
});

test("invalid selection and protected surfaces never change settings or contact an application", async () => {
  const a = await simulation(settings), before = a.db.load();
  for (const id of [null,0,"","none","other", "com..example", "a".repeat(65),"https://tv", "x y", "a\n", "a/b", APP, HOME,
    "com.webos.app.home","com.palm.service", "org.webos.test", "com.lge.service", "io.github.xrogers.lgtvassist",
    "com.lginputmapper.app", "org.example.screensaver", "custom.launcher"]) {
    await assert.rejects(select(a,[{...movie,id}],{enabled:false}),/invalid/);
  }
  for (const list of [null,{},[movie,movie], Array.from({length:13},(_,i)=>({...movie,id:"p"+i})),
    ...[{track:1},{name:" "},{name:"\u202etest"},{name:"🌱".repeat(17)},{url:"file"}].map(p=>[{...movie,...p}])])
    await assert.rejects(select(a,list),/invalid/);
  assert(!a.calls.includes("getAppInfo")); assert.deepEqual(a.db.load(),before);
  assert(!("apps" in await a.handle("tv","/status")) && !("foreground" in await a.handle("tv","/status")));
  await a.stop();
});

test("Community Home and Home Helper are never suggestions, managed cards or close targets", async () => {
  const a = await simulation(settings), before = a.db.load();
  assert(isHome(community) && !isHome(helper));
  a.residents([community, helper, player]);
  for (const id of [community, helper, community.toUpperCase(), helper.toUpperCase()]) {
    assert(!eligible(id));
    await assert.rejects(select(a,[{id,name:"Home",track:true}]),/invalid/);
    a.front(id); await a.advance(1000);
    const s = a.status();
    assert(!s.selectable && !s.tracking && !s.detected.includes(id));
  }
  assert.deepEqual(a.db.load(),before);
  a.change("lock");
  for (const id of [community, helper]) { a.event("launch",id); a.front(id); await a.advance(2000); }
  assert(!a.calls.includes("getAppInfo")); assert.deepEqual(a.actions,[]);
  await a.stop();
});

test("an earlier candidate's stored Home row cannot force recovery or change the remaining allowance", async () => {
  const saved = {...initial(at(0),placeholder,settings), used_ms:23000, session_ms:12000,
    apps:[...apps, {id:community,name:"Home",track:true}, {id:helper,name:"Helper",track:true}]};
  assert(!validApps(saved.apps));
  const status=publicState(validate(saved));
  assert.deepEqual(status.apps,apps);
  assert(!managed(saved,community) && !managed(saved,helper) && managed(saved,player));
  assert.equal(status.used_seconds_today,23); assert.equal(status.session_used_seconds,12);
  assert.equal(saved.apps.length,5);
  assert.throws(()=>validate({...saved,apps:[{id:community,name:"Home",track:1}]}),/invalid state/);
  assert.throws(()=>validate({...saved,apps:[{id:HOME,name:"Home",track:true}]}),/invalid state/);
  const storage=disk(settings);
  storage.db.save(saved);
  const a=await simulation(null,{storage,tv:{front:community,apps:[community,helper]}});
  await a.advance(15000);
  assert(a.status().ready && !a.status().recovered && !a.status().tracking);
  assert.deepEqual(a.db.load().state,saved);
  a.change("lock"); a.event("relaunch",community); a.front(community); await a.advance(1000);
  assert.deepEqual(a.actions,[]);
  assert.deepEqual((await select(a,apps)).apps,apps);
  assert.deepEqual(a.db.load().state.apps,apps);
  await a.stop();
});

test("all twelve IDs can be saved with fallback names, no truncated ID or private data in logs", async () => {
  const a = await simulation();
  const list = Array.from({length:12},(_,i)=>{const id="org."+String(i).padStart(60,"a");return {id,name:id,track:true};});
  assert(validApps(list)); assert.deepEqual((await select(a,list)).apps,list);
  assert.deepEqual(a.db.load().state.apps,list);
  assert.equal(a.calls.filter(m=>m==="getAppInfo").length,12);
  assert(!JSON.stringify(a.logs).includes(list[0].id)); await a.stop();
});

test("foreground suggestions are bounded, admin-only and cleared on reconnect",async()=>{
  const a=await simulation();
  for (let i=0;i<9;i++) a.front(`org.movie${i}`);
  a.front("org.movie5"); a.front(HOME); a.front(APP);
  assert.deepEqual((await a.handle("ha","/status")).detected,[5,8,7,6,4,3].map(i=>`org.movie${i}`));
  assert(!("detected" in await a.handle("tv","/status")));
  assert(!JSON.stringify([a.db.load(), a.logs]).includes("org.movie"));
  a.readers.running.exit(); await a.advance(2100); assert.deepEqual(a.status().detected,[]); await a.stop();
});

test("metadata must match an ordinary card, disabling or removing never requires metadata", async () => {
  const a = await simulation();
  for (a.tv.metadata of [{id:other},{systemApp:true},{systemApp:undefined},{visible:false},{defaultWindowType:"overlay"},{lockable:false}]) {
    await assert.rejects(select(a, apps), /invalid/);
    assert.deepEqual(a.status().apps,defaults);
  }
  a.tv.metadata = {}; await select(a,apps); a.tv.noInfo = true;
  await select(a,[{...movie,track:false}]); await assert.rejects(select(a,apps),/invalid/);
  await select(a,[]); assert.deepEqual(a.status().apps,[]); await a.stop();
});

test("a write concurrent with metadata validation invalidates the entire stale command", async () => {
  const a = await simulation({enabled:true},{tv:{infoDelay:100}});
  const pending = assert.rejects(select(a,apps,{enabled:false}), /conflict/);
  await a.advance(5); a.change("grant",60); await a.advance(100); await pending;
  assert(a.status().enabled && a.status().extra_seconds===60); assert.deepEqual(a.status().apps,defaults); await a.stop();
});

test("one session and one day for 30 min YouTube + 40 min player, new sessions preserve the day", () => {
  const a = rig(settings); a.step(0,{source:"snapshot",appId:YT,ids:[YT,player]});
  a.step(1800000); assert.equal(a.status().lock_reason,"session_limit");
  a.step(1800000,fg(player)); a.command(1800000,"new_session");
  a.step(3600000); assert.equal(a.status().remaining_seconds,600); assert.equal(a.status().lock_reason,"session_limit");
  a.command(3600000,"new_session"); a.step(4200000);
  assert.deepEqual(a.calls.map(c=>c.id),[YT,player,player]);
  assert.equal(a.status().lock_reason,"daily_quota"); assert.equal(a.status().session_used_seconds,600);
  a.command(4200000,"grant",600); assert.equal(a.status().available_seconds,600);
  assert.equal(a.status().used_seconds_today,4200);
});

test("managed switches, disabled app, Home, unknown, background and duplicates account each interval once", async () => {
  const a = await simulation(settings); a.residents([YT,player]); a.front(YT); await a.advance(1250);
  a.front(player); a.front(player); await a.advance(333); a.event("background",player); await a.advance(800);
  for (const id of [other,HOME,"com.webos.app.launcher","", "??"]) {
    a.front(id); assert(!a.status().tracking); await a.advance(300);
  }
  assert.equal(a.status().foreground,null); a.front(player); await a.advance(417);
  assert.equal(a.status().foreground,player); assert(a.status().tracking);
  await select(a,defaults); await a.advance(1200);
  assert.deepEqual([a.status().session_used_seconds,a.status().used_seconds_today],[2,2]);
  assert.equal(a.db.load().state.reserved_ms,0); assert.deepEqual(ids(a),[]); await a.stop();
});

for (const event of ["suspended","suspend","close","stop","crash"]) test(`${event} stops a selected player immediately`,async () => {
  const a = await simulation(settings); a.residents([player]); a.front(player); await a.advance(750);
  a.event(event,player);
  if (["stop","crash"].includes(event)) a.front(player); // stale card still in running list
  await a.advance(700); assert(!a.status().tracking); assert.equal(a.status().used_seconds_today,.75);
  a.event("launch",player); a.front(player); await a.advance(250); a.residents([]);
  assert(!a.status().tracking); assert.equal(a.status().used_seconds_today,1); await a.stop();
});

test("common expiration closes each selected app, leaves other cards alone, and only prompts after confirmation", async () => {
  const a = await simulation({...settings,daily_quota_seconds:2});
  a.residents([YT,player]); a.front(YT); await a.advance(1250); a.front(player); await a.advance(750);
  assert.equal(a.db.load().state.lock_reason,"daily_quota"); assert.deepEqual(ids(a),[player]);
  a.event("stop",player); a.residents([YT]); a.front(HOME); await a.advance(350);
  assert.deepEqual(ids(a),[player,APP]); a.front(other); await a.advance(2200);
  a.front(YT); await a.advance(200); assert.deepEqual(ids(a),[player,APP,YT]);
  assert.equal(a.status().used_seconds_today,2); await a.stop();
});

test("a delayed close cannot follow an app switch, an unselection or a management change",async()=>{
  for (const action of [a=>a.front(other),a=>a.change("configure",{apps:[]}),a=>a.change("configure",{enabled:false})]) {
    const a = await simulation(settings,{tv:{infoDelay:100}}); a.change("lock"); a.residents([player]); a.front(player);
    await a.advance(20); action(a); await a.advance(200); assert.deepEqual(ids(a),[]); await a.stop();
  }
});

test("periodic snapshot recovers silent foreground changes; no counting during unknown or reconnect",async()=>{
  const a = await simulation(settings); a.residents([player]); a.tv.front=player; await a.advance(60000);
  assert(a.status().tracking); a.tv.front=HOME; await a.advance(15000); assert(!a.status().tracking);
  a.front(""); await a.advance(16000); assert(!a.status().ready); assert.equal(a.status().used_seconds_today,15);
  a.tv.front=player; await a.advance(2000); assert(a.status().tracking);
  a.readers.running.exit(); await a.advance(3000); assert.equal(a.status().used_seconds_today,16);
  await a.stop();
});

test("standby event stops the clock; only a fresh Active snapshot resumes it",async()=>{
  const a=await simulation(settings,{tv:{powerAckOnly:true}}); a.residents([player]); a.front(player); await a.advance(2000);
  assert(a.status().tracking && a.monitor.children().length === 4);
  a.tv.active=false; a.readers.getPowerState.send({state:"Standby"}); await a.advance(6000);
  assert(!a.status().ready); assert.equal(a.status().used_seconds_today,2);
  a.tv.active=true; await a.advance(2000); assert.equal(a.status().used_seconds_today,3);
  assert(a.status().tracking); await a.stop();
});

test("getter-only power fallback detects silent standby without repeated stream requests",async()=>{
  const a=await simulation(settings,{tv:{getterOnly:true}}); a.open(); await a.advance(1000);
  assert(a.status().tracking); assert.equal(a.monitor.children().length,3);
  a.tv.active=false; await a.advance(34000); assert(!a.status().ready);
  assert(a.status().used_seconds_today<=15); assert.equal(a.logs.filter(r=>r.event==="power_snapshot_only").length,1);
  await a.stop();
});

test("corrupt or incomplete ledger never resets grants, PIN or usage to new defaults", async () => {
  const storage = disk(settings);
  for (const file of ["state.json","state.bak"]) fs.writeFileSync(path.join(storage.dir,file),'{"schema":2}');
  const a = await simulation(null,{storage,recovery:true}); assert.equal(a.status().lock_reason,"recovery");
  assert.throws(()=>a.change("configure",{apps}),/recovery/);
  assert.equal(fs.readFileSync(path.join(storage.dir,"state.json"),"utf8"),'{"schema":2}'); await a.stop();
});
