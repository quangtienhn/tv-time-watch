"use strict";
const test = require("node:test"), crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const {controller, server} = require("../src/api.cjs"), {verifier, authentication} = require("../src/pin.cjs");
const {network} = require("../src/pairing.cjs");
const {simulation} = require("./tv.cjs"), {assert} = require("./helpers.cjs");
const code = () => String(crypto.randomInt(0,1000000)).padStart(6, "0");
const different = pin => (pin[0] === "0" ? "1" : "0") + pin.slice(1);
const command = ({instance, version}, op, value) => ({op, value, instance, version,protocol:3});
test("PIN: invalid format, same wrong input, retry cooldown, single verification, logout and expiry", async () => {
  const pin = code(), hash = await verifier(pin); let ms = 0;
  const auth = authentication(() => hash, () => ms);
  await assert.rejects(auth.login("a"), /invalid/);
  for (let i = 0; i < 5; i++) {
    await assert.rejects(auth.login(different(pin)), /denied/);
    await assert.rejects(auth.login(pin), /cooldown/); ms += 800;
  }
  await assert.rejects(auth.login(pin), /cooldown/); ms += 60000;
  const attempt = auth.login(pin); await assert.rejects(auth.login(pin), /cooldown/);
  const key = await attempt; assert(auth.authorized(key)); ms += 120000; assert(!auth.authorized(key));
  const pending = auth.login(pin); auth.revoke(); await assert.rejects(pending, /denied/);
  const other = await auth.login(pin); auth.revoke(); assert(!auth.authorized(other));
});
test("HTTP loopback: redaction, CORS, session lock requires authentication, new session keeps usage", async t => {
  const pin = code(); const a = await simulation({enabled:true, session_limit_seconds:2, show_remaining:false}, {pin:await verifier(pin)});
  const local = server(a.handle,a.dir); await new Promise(resolve=>local.listen(0,"127.0.0.1",resolve));
  t.after(async () => {local.closeAllConnections(); await new Promise(r=>local.close(r)); await a.stop();});
  const request = async (route, body, key, origin="null", status=200) => {
    const headers = {Origin:origin, "Content-Type":"application/json"};
    if (key) headers.Authorization = "Bearer " + key;
    const reply = await fetch(`http://127.0.0.1:${local.address().port}/${route}`, {method:body ? "POST":"GET",headers,body:body && JSON.stringify(body)});
    assert.equal(reply.status,status); assert.equal(reply.headers.get("cache-control"),"no-store");
    if (status === 200) assert.equal(reply.headers.get("access-control-allow-origin"),origin);
    const data = await reply.json(); assert(!/"(?:pin|salt|digest)":/.test(JSON.stringify(data)));
    assert(!JSON.stringify(data).includes(JSON.stringify(pin))); return data;
  };
  a.open(); await a.advance(2000); a.finish();
  const s = await request("status"); assert(s.locked && !("remaining_seconds" in s) && !("daily_quota_seconds" in s));
  await request("status",null,null,"https://unrelated.invalid",403);
  await request("status",null,null,"app://com.local.tvtimewatch");
  await request("status",null,null,"file://com.local.tvtimewatch");
  await request("status",null,null,"app://com.local.unrelated",403);
  await request("command",command(s,"new_session"),null,"null",403);
  await request("login",{pin:different(pin)},null,"null",403); assert(a.status().locked); await a.advance(1000);
  const {access,state} = await request("login",{pin}); assert(state.locked); assert.equal(state.remaining_seconds,4198);
  const next = await request("command",command(state,"new_session"),access);
  assert(!next.locked); assert.equal(next.used_seconds_today,2); assert.equal(next.session_used_seconds,0);
  await request("command",command(state,"new_session"),access,"null",403);
  const second = await request("login",{pin});
  await request("command",command(state,"new_session"),second.access,"null",409);
  await request("command",command(next,"grant",-1),second.access,"null",400);
  await request("logout",{},second.access); await request("command",command(next,"grant",30),second.access,"null",403);
  for(const file of ["state.json","state.bak"]) assert(!fs.readFileSync(path.join(a.dir,file),"utf8").includes(JSON.stringify(pin)));
  assert(!JSON.stringify(a.logs).includes(pin));
});
test("PIN change and HA reset invalidate TV authorization, preserve manual and daily locks", async () => {
  const pin = code(), next = different(pin), a = await simulation({enabled:true,daily_quota_seconds:1},{pin:await verifier(pin)});
  a.open(); await a.advance(1000); a.finish(); a.change("lock");
  const login = pin => a.handle("tv","/login",{pin});
  const first = await login(pin);
  const changed = await a.handle("tv","/command",command(first.state,"reset_pin",next),first.access);
  assert.equal(changed.lock_reason,"manual"); assert.equal(changed.remaining_seconds,0);
  await assert.rejects(a.handle("tv","/command",command(changed,"unlock"),first.access),/denied/);
  await assert.rejects(login(pin),/denied/); await a.advance(1000); const second = await login(next);
  const reset = await a.handle("ha","/command",command(second.state,"reset_pin",await verifier(pin)));
  assert.equal(reset.used_seconds_today,1); assert(reset.manual_lock);
  await assert.rejects(a.handle("tv","/command",command(reset,"unlock"),second.access),/denied/);
  const admin = await login(pin); const unlocked = await a.handle("tv","/command",command(reset,"unlock"),admin.access);
  assert.equal(unlocked.lock_reason,"daily_quota"); await a.stop();
});
test("simultaneous writes and stale instance fail without duplicate grant", async () => {
  const a = await simulation(); const s = await a.handle("ha","/status");
  const submit = () => a.handle("ha","/command",command(s,"grant",600));
  const results = await Promise.allSettled([submit(),submit(),submit()]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1); assert.equal(a.status().extra_seconds,600);
  const latest = await a.handle("ha","/status"); await a.stop();
  const b = await simulation(null,{storage:a}); await assert.rejects(b.handle("ha","/command",command(latest,"lock")),/conflict/);
  assert.equal(b.status().extra_seconds,600); assert(!b.status().enabled); await b.stop();
});
test("pairing is local-admin only, private IP only and expires without changing quota", async t => {
  const pin = code(), a = await simulation({enabled:true}, {pin:await verifier(pin)});
  let ms = 0;
  const ips = ["127.0.0.1", "0.0.0.0", "::1"];
  const listeners = new Set();
  const pairing = network(a.dir, () => {}, server, {clock:()=>ms, addresses:()=>ips,
    remoteAddress:()=>"192.168.50.20",
    listen: async (s, port, ip) => {
      assert.equal(port, 17833); assert(ips.includes(ip));
      listeners.add(s); await new Promise(resolve=>s.listen(0, "127.0.0.1", resolve));
    }});
  const handle = controller(a.monitor, ()=>ms, pairing);
  await pairing.start(handle);
  t.after(async () => { pairing.stop(); await a.stop(); });
  assert.equal(listeners.size, 0);
  await assert.rejects(handle("tv", "/pairing", {op:"start"}), /denied/);
  await assert.rejects(handle("ha", "/pairing", {op:"start"}), /invalid/);
  const {access, state} = await handle("tv", "/login", {pin});
  const pair = op => handle("tv", "/pairing", {op}, access);
  await assert.rejects(pair("start"), /unavailable/);
  ips.push("192.168.50.42", "192.168.50.43");
  assert.equal((await pair("start")).phase, "waiting");
  assert.equal(listeners.size, 2); assert([...listeners].every(listener=>listener.listening));
  await handle("ha", "/status");
  assert([...listeners].every(listener=>listener.listening), "an existing HA status read does not cancel pairing");
  await assert.rejects(pair("approve"), /invalid/);
  ms += 90000;
  assert.equal((await pair("state")).phase, "closed");
  assert([...listeners].every(listener=>!listener.listening));
  await pair("start"); await pair("cancel"); assert([...listeners].every(listener=>!listener.listening));
  await pair("start"); await handle("ha", "/command", command(state, "lock"));
  assert([...listeners].every(listener=>!listener.listening)); await assert.rejects(pair("state"), /denied/);
  assert(!fs.existsSync(path.join(a.dir, "ha-active.json")));
  assert.equal(a.status().remaining_seconds, state.remaining_seconds);
});
test("TV login in flight at the time of an HA lock cannot reopen the admin panel", async () => {
  const pin = code(), a = await simulation({enabled:true},{pin:await verifier(pin)});
  const s = await a.handle("ha","/status"); const login = a.handle("tv","/login",{pin});
  await a.handle("ha","/command",command(s,"lock")); await assert.rejects(login,/denied/);
  const locked = await a.handle("ha","/status");
  await assert.rejects(a.handle("ha","/command",command(locked,"new_session")),/invalid/);
  assert(a.status().manual_lock); await a.stop();
});
