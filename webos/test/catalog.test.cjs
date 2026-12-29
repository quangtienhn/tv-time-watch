"use strict";
const test = require("node:test");
const {catalog,project} = require("../src/catalog.cjs");
const {simulation} = require("./tv.cjs");
const {assert,HOME,YT} = require("./helpers.cjs");
const {APP} = require("../src/apps.cjs");
const card = {id:"io.strem.tv",title:"Stremio",type:"web",systemApp:false,visible:true,
  defaultWindowType:"card",lockable:true,icon:"assets/icon.png"};
const reply = (...apps) => ({returnValue:true,apps});

test("listApps: only known cards, no launcher or raw icon paths, missing metadata stays unselectable",()=>{
  const hidden=[HOME,APP,"com.mbs.communityhome","com.mbs.communityhomehelper","com.webos.app.home","org.launcher","com.lge.input"];
  const result=project(reply(card,...hidden.map(id=>({...card,id})),
    {...card,id:"app.hidden",visible:false},{...card,id:"app.internal",systemApp:true},
    {...card,id:"no.title",title:"\u202eunsafe",icon:"../file.png"},
    {...card,id:"no.icon",icon:"https://invalid.example/track.png"},
    {...card,id:YT},{...card,id:YT,systemApp:true}));
  assert.deepEqual(result.items,[{id:card.id,title:card.title,selectable:true,hasIcon:true},
    {id:"no.icon",title:card.title,selectable:true,hasIcon:false},
    {id:"no.title",title:null,selectable:false,hasIcon:false}]);
});
test("catalog: 512 source records, 128 rows and 32 KiB wire limits, no partial data on malformed replies",()=>{
  const rows=Array.from({length:512},(_,i)=>({...card,id:`movie.${i}`}));
  const normal=project(reply(...rows)); assert.equal(normal.items.length,128);assert(normal.truncated);
  const large=project(reply(...rows.map(row=>({...row,title:"水".repeat(80)}))));
  assert(large.truncated && large.items.length<128 && Buffer.byteLength(JSON.stringify(large))<32600);
  for(const bad of [null,{},reply(...rows,card),{...reply(card),errorCode:2},{...reply(card),returnValue:false}])
    assert.throws(()=>project(bad),/invalid_catalog/);
});
test("one scan for concurrent admins, 60s cache, 10s failure backoff, disconnect aborts late results",async()=>{
  let t=0,calls=0,fail=false;
  const c=catalog(async()=>{calls++;if(fail)throw Error("private output");return reply(card);},()=>t);
  await Promise.all(Array.from({length:5},()=>c.read()));assert.equal(calls,1);
  t=59999;assert.equal((await c.read()).ageMs,59999);assert.equal(calls,1);
  fail=true;t++;await assert.rejects(c.read(),/^Error: unavailable$/);await assert.rejects(c.read(),/cooldown/);
  assert.equal(calls,2);t+=10000;fail=false;assert(!(await c.read()).cached);assert.equal(calls,3);
  let done,signal;
  const delayed=catalog(s=>new Promise(resolve=>{done=resolve;signal=s;}));
  const pending=delayed.read();await Promise.resolve();delayed.clear();assert(signal.aborted);
  done(reply(card));await assert.rejects(pending,/unavailable/);
});
test("no background discovery; isolated from metering, TV loopback, protocol mismatch and storage",async()=>{
  let calls=0;
  const a=await simulation({enabled:true},{scan:async()=>{calls++;return reply(card);}});
  await a.advance(120000);assert.equal(calls,0);
  const state=await a.handle("ha","/status"), rev=a.db.load().state.revision;
  await assert.rejects(a.handle("tv","/apps"),/denied/);
  for(const protocol of [undefined,2,"3"])await assert.rejects(a.handle("ha","/command",{protocol,op:"lock",instance:state.instance,version:state.version}),/conflict/);
  assert.equal(calls,0);
  for(let i=0;i<20;i++)assert.equal((await a.handle("ha","/apps")).items[0].id,card.id);
  assert.equal(calls,1);assert.equal(a.db.load().state.revision,rev);assert.equal(a.actions.length,0);
  a.open();await a.advance(10000);await a.handle("ha","/apps");await a.advance(10000);
  a.front(HOME); // settle the final partial checkpoint, just as in the no-scan control
  assert.equal(a.status().session_used_seconds,20);assert.equal(a.status().used_seconds_today,20);
  a.readers.running.exit();await a.advance(200);await assert.rejects(a.handle("ha","/apps"),/unavailable/);
  await a.advance(3000);assert(!(await a.handle("ha","/apps")).cached);assert.equal(calls,2);await a.stop();
});
