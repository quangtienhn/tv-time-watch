"use strict";
// TV Time Watch 1.2.0. Read-only gate before a clean install, never run at boot.
// Previous identifiers are exclusion checks only. Do not read user data or pair files.
const fs = require("node:fs");
const root = "/var/lib/webosbrew", palm = "/media/developer/apps/usr/palm";
const paths = [
  ...["yt-screen-guard", "tv-time-watch"].flatMap(name => [
    `${root}/${name}`, `${root}/init.d/70-${name}`, `/media/developer/${name}`
  ]),
  ...["com.local.youtubeguard", "com.local.tvtimewatch"].flatMap(id => [
    `${palm}/applications/${id}`, `${palm}/packages/${id}`
  ])
];
const ports = new Set([17821,17822,17823,17831,17832,17833]);

function check(files, firmware) {
  if (firmware !== "10.3.2-33") throw Error("unsupported firmware");
  for (const p of [root, root+"/init.d"]) {
    if (!files.lstatSync(p).isDirectory() || files.realpathSync(p) !== p) throw Error("check Homebrew layout");
  }
  for (const p of paths) {
    try { files.lstatSync(p); }
    catch (e) { if (e.code === "ENOENT") continue; throw e; }
    throw Error("existing installation: " + p);
  }
  for (const table of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let rows;
    try { rows = files.readFileSync(table, "utf8").trim().split("\n"); }
    catch (e) { if (table.endsWith("6") && e.code === "ENOENT") continue; throw e; }
    if (!rows.shift().includes("local_address")) throw Error("unknown TCP table");
    for (const row of rows) {
      const [,local,,state] = row.trim().split(/\s+/);
      if (!local || !state) throw Error("incomplete TCP table");
      if (state === "0A" && ports.has(parseInt(local.split(":")[1],16))) throw Error("a required port is busy");
    }
  }
}

if (require.main === module) {
  try {
    if (process.platform !== "linux" || process.getuid() !== 0 || process.version !== "v16.20.2")
      throw Error("requires the supported webOS admin environment and Node 16.20.2");
    check(fs, JSON.parse(fs.readFileSync("/var/run/nyx/os_info.json","utf8")).core_os_release);
    console.log("TV Time Watch: clean installation paths and ports available");
  } catch (error) {
    console.error("TV Time Watch: STOP: " + (error.code || error.message));
    process.exitCode = 1;
  }
}
module.exports = {check,paths,ports};
