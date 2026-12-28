"use strict";
const fs = require("fs"), path = require("path");
const data = path.resolve(__dirname, "../data");
const run = "/tmp/tv-time-watch";
function root() {
  if (process.platform !== "linux" || process.getuid() !== 0) throw Error("TV root required");
  process.umask(0o077);
}
function checkDevice() {
  root();
  const json = name => JSON.parse(fs.readFileSync(name, "utf8"));
  if (json("/var/run/nyx/os_info.json").core_os_release !== "10.3.2-33") throw Error("revalidate firmware");
}
function deviceClock() {
  const kernelId = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
  const boot = require("./boot.cjs").bootKey(run, kernelId);
  return () => {
    const ms = Number(process.hrtime.bigint() / 1000000n);
    const up = Math.round(Number(fs.readFileSync("/proc/uptime", "utf8").split(" ")[0]) * 1000);
    const wall = Date.now();
    return {boot, up, ms, wall};
  };
}
module.exports = {root, checkDevice, data, run, deviceClock};
