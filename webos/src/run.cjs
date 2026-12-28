"use strict";
const fs = require("fs"), path = require("path");
const {checkDevice, data, run, deviceClock} = require("./device.cjs");
const {listen} = require("./api.cjs");
const {store, logger, privateDir} = require("./storage.cjs");
const {watch} = require("./watch.cjs");

function main() {
  checkDevice();
  if (data !== "/var/lib/webosbrew/tv-time-watch/data" || fs.realpathSync(data) !== data) throw Error("wrong location");
  const supervisor = Number(process.argv[2]);
  const alive = () => supervisor > 1 && process.ppid === supervisor;
  const stat = fs.readFileSync("/proc/self/stat", "utf8");
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  const lock = fs.statSync(path.join(data, "monitor.lock")), fd = fs.fstatSync(9);
  if (!alive() || Number(fields[2]) !== process.pid || Number(fields[3]) !== process.pid ||
      fd.ino !== lock.ino || fd.dev !== lock.dev) throw Error("supervisor required");
  const db = store(data);
  if (db.stopped()) return;
  fs.mkdirSync(run, {recursive: true, mode: 0o700});
  privateDir(run);
  const log = logger(run), file = path.join(run, "health.json");
  let previous, last = -Infinity;
  function health(status) {
    const ms = Number(process.hrtime.bigint() / 1000000n), current = JSON.stringify(status);
    if (current === previous && ms - last < 5000) return;
    previous = current; last = ms;
    fs.writeFileSync(file + ".new", JSON.stringify({pid: process.pid, supervisor, ms, ...status}), {mode: 0o600});
    fs.renameSync(file + ".new", file);
  }
  log("start", {pid: process.pid, supervisor});
  let monitor;
  function notify(message) {
    require("child_process").execFile("luna-send",["-n","1","-w","1500","luna://com.webos.notification/createToast",
      JSON.stringify({message})],{timeout:2000,maxBuffer:4096},(error,text)=>{
        try {if(!error && JSON.parse(text).returnValue===true)return;}catch{}
        log("warning_unavailable");
      });
  }
  try { monitor = watch({db, log, health, alive, notify, clock: deviceClock(), exit: code => process.exit(code)}); }
  catch { log("startup_failed", {code: 78}); process.exit(78); }
  listen(monitor, data, log);
  for (const sig of ["SIGHUP", "SIGINT", "SIGTERM"]) process.once(sig, () => monitor.stop(sig));
  for (const kind of ["uncaughtException", "unhandledRejection"])
    process.once(kind, () => monitor.stop("unhandled", 1));
}
try { main(); } catch { console.error("Monitor preflight or state failed"); process.exit(78); }
