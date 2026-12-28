"use strict";
// Run by the owner in a separately approved live trial. Read-only getters;
// no startup, application control, ledger repair or secret output.
const fs = require("fs"), path = require("path"), http = require("http");
const {checkDevice, data, run} = require("./device.cjs");
const {luna, APP} = require("./luna.cjs");
const {store} = require("./storage.cjs");
const {YT,isHome} = require("./apps.cjs");
function api() {
  return new Promise((resolve,reject) => {
    const request = http.get({host:"127.0.0.1",port:17831,path:"/status",timeout:2000}, res => {
      let text = "";
      res.on("data", b => {text += b; if(text.length>8192) request.destroy(Error());});
      res.on("error",reject);
      res.on("end",()=>{try {if(res.statusCode!==200) throw Error(); resolve(JSON.parse(text));} catch {reject(Error());}});
    });
    request.on("timeout",()=>request.destroy(Error())); request.on("error",reject);
  });
}
async function main() {
  checkDevice();
  if (fs.realpathSync(data) !== "/var/lib/webosbrew/tv-time-watch/data") throw Error();
  const db = store(data), {state:s,recovered} = db.load();
  const app = JSON.parse(fs.readFileSync(`/media/developer/apps/usr/palm/applications/${APP}/appinfo.json`,"utf8"));
  if (app.id!==APP || app.version!=="1.3.0") throw Error();
  const bus = luna(); let snap;
  try {snap = await bus.snapshot(true);} finally {await bus.dispose();}
  const sample = {node:process.version, app:app.version, mirror:!recovered, stopped:db.stopped(), enabled:s.enabled,
    locked:s.locked, reason:s.lock_reason, revision:s.revision, version:s.applied, used_ms:s.used_ms,
    session_ms:s.session_ms, reserved_ms:s.reserved_ms, last_reset_date:s.last_reset_date,
    foreground:isHome(snap.appId)?"home":snap.appId===YT?"youtube":"other", resident:snap.resident,
    serviceTime: Math.abs(snap.serviceUtc-Date.now())<=3000};
  if (process.argv[2] === "running") {
    const screen = await api();
    const health = JSON.parse(fs.readFileSync(path.join(run,"health.json"),"utf8"));
    const age = Number(process.hrtime.bigint()/1000000n)-health.ms;
    sample.ready = screen.ready===true && !screen.degraded && health.ready && age>=0 && age<8000;
    sample.matches = screen.protocol===3 && screen.version===s.applied && screen.enabled===s.enabled && screen.locked===s.locked;
    sample.calendar = health.calendar;
    if (!sample.ready || !sample.matches || !sample.calendar || sample.stopped) process.exitCode = 2;
  }
  if (recovered) process.exitCode = 2;
  console.log(JSON.stringify(sample));
}
main().catch(()=>{console.error("Check failed: review device, app, paths, clock, ledger and monitor.");process.exitCode=1;});
