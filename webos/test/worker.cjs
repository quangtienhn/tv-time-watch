"use strict";
// Child used exclusively by recovery.test. It never starts a real Luna client.
const {simulation} = require("./tv.cjs"), {store} = require("../src/storage.cjs");
const {base, YT, HOME} = require("./helpers.cjs");
async function main() {
  const [, , dir, mode, elapsed] = process.argv;
  const db = store(dir), storage = {dir, db};
  const reboot = mode.startsWith("reboot"), front = mode === "idle" ? HOME : YT;
  const a = await simulation(null, {storage, clock: reboot ? {boot: "reboot", wall: base+120000} : {},
    tv: {front, resident: front === YT}});
  if (elapsed) { await a.advance(Number(elapsed)); a.front(front); }
  if (mode === "disable") a.change("configure", {enabled:false});
  if (mode === "clean") await a.stop();
  const s = a.status();
  process.on("message", () => {}); // parent terminates only its own worker
  process.send({used: s.used_seconds_today, session: s.session_used_seconds, locked: s.locked,
    enabled: s.enabled, closes: a.actions.length});
  if (mode === "clean") process.disconnect();
}
main().catch(() => process.exit(1));
