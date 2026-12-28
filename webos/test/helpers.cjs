"use strict";
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const {policy, YT, HOME} = require("../src/policy.cjs");
const {initial, day, publicState} = require("../src/quota.cjs");
const {store} = require("../src/storage.cjs");
const base = Date.parse("2026-12-26T12:00:00+07:00");
const at = (ms, origin = base) => ({ms, wall: origin + ms, up: ms + 10000, boot: "first"});
const shot = (appId = YT, resident = true) => ({source: "snapshot", appId, resident});
const fg = (appId = YT) => ({source: "foreground", appId});
const life = (event, appId = YT) => ({source: "events", event, appId});
const running = resident => ({source: "running", resident});
const placeholder = {salt: "0".repeat(32), digest: "0".repeat(64)}; // Never used to log in.
function scratch(name) {
  const dir = path.resolve(__dirname, "../.local");
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  return fs.mkdtempSync(path.join(dir, name + "-"));
}
function disk(settings, pin = placeholder) {
  const dir = scratch("state"), db = store(dir);
  db.init(at(0), day(base), pin, settings);
  return {dir, db};
}
function rig(settings = {}, origin = base, state) {
  const calls = [], events = [], writes = [];
  let saved = state || initial(at(0, origin), placeholder, {enabled: true, ...settings});
  const engine = policy({state: saved, log: (event, data) => events.push({event, ...data}),
    save(s) { saved = s; writes.push(s); }, close(d) {
      assert(require("../src/apps.cjs").managed(saved,d.id)); assert.equal(d.serial, saved.applied); assert(saved.enabled && saved.locked);
      calls.push(d);
    }});
  const step = (ms, row, changes) => engine.step({...at(ms, origin), ...changes}, row);
  function command(ms, op, value, changes) {
    const c = {op, value, version: engine.state.applied};
    step(ms, {source: "tick", command: c}, changes); assert(c.accepted);
  }
  return {engine, step, command, calls, events, writes, saved: () => saved, status: () => publicState(engine.state)};
}
module.exports = {at, base, shot, fg, life, running, placeholder, scratch, disk, rig, YT, HOME, assert};
