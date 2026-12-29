"use strict";
const test = require("node:test");
const {at, base, shot, fg, life, running, placeholder, rig, YT, HOME, assert} = require("./helpers.cjs");
const {day, initial, validCommand, validate} = require("../src/quota.cjs");

test("first start is disabled; schema v2 and settings validation", () => {
  const s = initial(at(0), placeholder);
  assert.equal(s.schema, 2); assert.equal(s.enabled, false); assert.equal(s.session_limit_seconds, 1800);
  assert.equal(s.daily_quota_seconds, 4200); assert.equal(s.reset_minute, 0);
  for (const value of [{}, {enabled: 1}, {daily_quota_seconds: -1}, {session_limit_seconds: 86401},
    {message: "\n"}, {reset_minute: 1440}, {extra_step_seconds: .5}, {background: "http://example.org"}, {pin: 1}])
    assert(!validCommand({version: 1, op: "configure", value}, s));
  for (const bad of [{schema: 1}, {used_ms: -1}, {session_ms: 1.1}, {locked: true}, {pin: null}, {reserved_ms: 1}])
    assert.throws(() => validate({...s, ...bad}));
  const a = rig({}, base, s); a.step(0, shot()); a.step(4000000);
  assert.equal(a.status().used_seconds_today, 0); assert.equal(a.calls.length, 0);
});

test("two 30 minute sessions share 60 minutes; strictly independent locks and grants", () => {
  const a = rig({daily_quota_seconds:3600}); a.step(0, shot());
  for (let i = 1; i <= 1800; i++) a.step(i * 1000);
  assert.equal(a.calls.length, 1); assert.equal(a.status().lock_reason, "session_limit");
  assert.equal(a.status().remaining_seconds, 1800);
  a.command(1801000, "lock"); a.command(1801000, "unlock");
  assert.equal(a.status().lock_reason, "session_limit");
  a.command(1802000, "new_session"); assert.equal(a.status().used_seconds_today, 1800);
  a.step(3602000); assert.equal(a.status().lock_reason, "daily_quota");
  a.command(3602000, "unlock"); assert.equal(a.status().available_seconds, 0);
  a.command(3602000, "grant", 600); assert.equal(a.status().lock_reason, null);
  assert.equal(a.status().session_remaining_seconds,600);
  a.command(3602000, "new_session"); assert.equal(a.status().available_seconds, 600);
  a.step(4202000); assert.equal(a.status().lock_reason, "daily_quota");
  assert.equal(a.status().used_seconds_today, 4200);
});

test("manual lock persists through a session request, grants, disabled mode and a new day", () => {
  const a = rig(); a.step(0, shot()); a.command(1500, "lock"); a.command(1600, "grant", 300);
  assert(!validCommand({op:"new_session",version:a.status().version},a.engine.state)); assert(a.status().manual_lock);
  a.command(1800, "configure", {enabled: false}); a.step(86400000, fg());
  assert.equal(a.status().used_seconds_today, 1.5); assert.equal(a.calls.length, 1);
  a.command(86400001, "configure", {enabled: true}); assert.equal(a.status().extra_seconds, 0);
  assert.equal(a.status().lock_reason, "manual"); a.command(86400002, "unlock"); assert(!a.status().locked);
});

test("background, unrelated app, gaps and disabled intervals cost nothing", () => {
  const a = rig(); a.step(0, shot(HOME)); a.step(1000, fg()); a.step(2500, life("background"));
  a.step(4000, fg(HOME)); a.step(7000, fg("other")); a.step(10000, fg());
  a.step(10250, life("foreground", "other")); a.step(13000, fg()); a.step(13500, {source: "gap"});
  a.step(19000, fg()); a.step(20000, shot()); a.command(21000, "configure", {enabled: false});
  a.command(60000, "configure", {enabled: true}); a.step(61000, fg(HOME));
  assert.equal(a.status().used_seconds_today, 4.25); assert.equal(a.status().session_used_seconds, 4.25);
  assert.equal(a.saved().reserved_ms, 0); assert.equal(a.calls.length, 0);
});

test("charging precedes policy changes and quota reduction closes exactly once", () => {
  const a = rig(); a.step(0, shot()); a.command(6100, "configure", {daily_quota_seconds: 5});
  assert.equal(a.calls.length, 1); assert.equal(a.status().used_seconds_today, 6.1);
  a.command(8000, "configure", {daily_quota_seconds: 10, message: "Nghỉ thôi!", background: "night"});
  assert.equal(a.status().available_seconds, 3.9); a.step(11900); assert.equal(a.calls.length, 2);
  assert.equal(a.saved().message, "Nghỉ thôi!"); assert.equal(a.saved().background, "night");
});

for (const minute of [0, 390]) test(`UTC+7 reset at minute ${minute} splits active time once; session continues`, () => {
  const origin = Date.parse("2026-12-26T23:59:58+07:00") + 60000 * minute;
  const a = rig({reset_minute: minute}, origin); a.step(0, shot()); a.command(1200, "grant", 900);
  a.step(2500); a.step(3000);
  assert.equal(a.status().used_seconds_today, 1); assert.equal(a.status().session_used_seconds, 3);
  assert.equal(a.status().last_reset_date, "2026-12-27"); assert.equal(a.status().extra_seconds, 0);
  assert.equal(a.events.filter(e => e.event === "daily_reset").length, 1);
});

test("reset change cannot grant another allowance or clear an expired session", () => {
  const a = rig({session_limit_seconds: 2}); a.step(0, shot()); a.step(2000);
  a.command(2001, "configure", {reset_minute: 721}); a.step(61000);
  assert.equal(a.status().used_seconds_today, 2); a.step(86461000);
  assert.equal(a.status().used_seconds_today, 0); assert.equal(a.status().lock_reason, "session_limit");
});

test("enable on a new day never dispatches yesterday's daily lock", () => {
  const a = rig({daily_quota_seconds: 1}); a.step(0, shot()); a.step(1000);
  a.command(1500, "configure", {enabled: false}); a.step(86400000);
  a.command(86400001, "configure", {enabled: true}); assert(!a.status().locked); assert.equal(a.calls.length, 1);
});

test("wall clock jumps, untrusted event time, device TZ change and watchdog reboot", () => {
  const a = rig({daily_quota_seconds: 2}); a.step(0, shot()); a.step(2000, fg(HOME));
  for (const delta of [86400000, -86400000]) {
    a.step(2200, {source: "tick", utc: "2050-01-01"}, {wall: base + delta});
    assert(!a.engine.trusted()); assert(a.status().locked);
  }
  const tz = process.env.TZ;
  try { process.env.TZ = "America/New_York"; assert.equal(day(Date.parse("2026-12-26T17:00:00Z")), "2026-12-27"); }
  finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  const b = rig({}, base, a.saved()), reboot = {boot: "second", wall: base + 86400000};
  b.step(0, shot(HOME), reboot); assert(b.status().locked); assert(!b.engine.trusted());
  b.step(1, shot(HOME), {...reboot, serviceUtc: reboot.wall}); assert(!b.status().locked);
  assert.equal(b.status().session_used_seconds, 2); assert.equal(b.status().remaining_seconds, 2);
});

test("duplicate events, cold relaunch and late foreground do not double charge or double close", () => {
  const a = rig({session_limit_seconds: 1}); a.step(0, shot());
  for (let i = 0; i < 2000; i++) { a.step(i, fg()); a.step(i, life("launch")); a.step(i, running(true)); }
  a.step(2000, {source:"reply", appId:YT, seq:1, returnValue:true}); a.step(2001, life("stop"));
  a.step(2002, running(false)); a.step(2150, fg()); a.step(4000, running(true));
  assert.equal(a.calls.length, 1); assert.equal(a.status().used_seconds_today, 1);
  a.step(4200, fg(HOME)); a.step(4250, running(false)); a.step(4300, life("launch")); a.step(4400, running(true));
  assert.equal(a.calls.length, 1); a.step(4500, fg()); assert.equal(a.calls[1].path, "cold");
});
