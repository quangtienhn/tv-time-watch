"use strict";
const {YT, APP, idOK, eligible, labelOK} = require("./apps.cjs");
const tv = "com.webos.applicationManager/";
const methods = Object.freeze({events: "com.webos.service.applicationmanager/getAppLifeEvents",
  foreground: tv + "getForegroundAppInfo", running: tv + "running",
  power: "com.webos.service.tvpower/power/getPowerState", time: "com.palm.systemservice/time/getSystemTime",
  close: tv + "closeByAppId", prompt: tv + "launch", launch: tv + "launch",
  info: tv + "getAppInfo", installed: tv + "getAppLoadStatus"});
const feeds = ["events", "foreground", "running"];
const projectId = id => idOK(id) ? id : "none";

// Minimal projection from phase1g/watch.cjs. Do not propagate Luna payloads or stderr.
function project(k, m) {
  if (!m || m.returnValue !== true || m.errorCode != null || m.subscribed === false) throw Error("rejected");
  const row = {source: k, subscribed: m.subscribed, returnValue: true};
  if (k === "running") {
    if (!Array.isArray(m.running) || !m.running.every(x => x && typeof (x.id || x.appId) === "string"))
      throw Error("invalid running");
    row.ids = [...new Set(m.running.map(x => x.id || x.appId).filter(idOK))];
    row.resident = row.ids.includes(YT);
  } else if (k === "info") {
    const a = m.appInfo;
    if (!a || !eligible(a.id) || a.systemApp !== false || a.lockable === false || a.visible === false ||
        (a.defaultWindowType && a.defaultWindowType !== "card")) throw Error("unsupported app");
    row.id = a.id;
    row.name = labelOK(a.title) ? a.title : null;
  } else if (k === "installed") {
    row.installed = m.exist === true;
  } else if (k === "power") {
    // A subscription acknowledgement may precede its first state event.
    if (typeof m.state === "string") {
      row.active = m.state === "Active";
      if (m.state === "Screen Saver") row.screenSaver = true;
      if (m.state === "Standby") row.standby = true;
    }
    else if (!m.subscribed) throw Error("missing power state");
  }
  else if (k === "time") {
    if (m.timeValid === true && m.systemTimeSource === "sdp" && Number.isSafeInteger(m.utc))
      row.serviceUtc = m.utc * 1000;
  } else {
    if (m.appId != null && typeof m.appId !== "string") throw Error("invalid app");
    row.appId = projectId(m.appId);
    if (k === "foreground" && eligible(row.appId) && labelOK(m.title)) row.title=m.title;
    if (k === "events" && typeof m.event === "string") row.event = m.event.slice(0, 32);
  }
  return row;
}

// One generation owns every reader and one-shot command it starts. A reconnect
// must drain them all before creating the next generation.
function luna({spawn = require("child_process").spawn, later = setTimeout, cancel = clearTimeout} = {}) {
  const children = new Set();
  let ended = false;
  function start(k, receive, lost, target) {
    const stream = !!receive;
    const directed = ["close", "launch", "installed", "info"].includes(k);
    if (ended || (directed && !eligible(target)) || !(stream ? feeds.includes(k) || k === "power" : directed || ["power", "foreground", "running", "time", "prompt"].includes(k)))
      return Promise.reject(Error("invalid call"));
    const timeout = stream ? 21600000 : 2000;
    const payload = k === "installed" ? {appId: target} : directed ? {id:target} : k === "prompt" ? {id: APP} : stream ? {subscribe: true} : {};
    const child = spawn("luna-send", ["-n", stream ? "1000000" : "1", "-w", String(timeout),
      "luna://" + methods[k], JSON.stringify(payload)], {stdio: ["ignore", "pipe", "pipe"]});
    let finish;
    const closed = new Promise(resolve => { finish = resolve; });
    const record = {child, closed, stream};
    children.add(record);
    return new Promise((resolve, reject) => {
      let failed = false, count = 0, part = "", result, partialTimer, killTimer;
      function terminate() {
        if (killTimer || !children.has(record)) return;
        child.kill("SIGTERM");
        killTimer = later(() => { if (children.has(record)) child.kill("SIGKILL"); }, 500);
      }
      record.terminate = terminate;
      function fail() {
        if (failed) return;
        failed = true;
        terminate();
        if (!ended && stream) lost(k);
      }
      const timer = later(fail, timeout + 200);
      child.on("error", fail);
      child.stderr.on("data", fail);
      child.stdout.on("error", fail);
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", chunk => {
        if (failed || ended) return;
        // All three readers use newline terminated JSON; allow pretty-printed objects.
        part += chunk;
        if (part.length > 262144) return fail();
        let pos = 0;
        while (!failed && !ended && (pos = part.indexOf("\n", pos)) !== -1) {
          const line = part.slice(0, ++pos).trim();
          if (!line) { part = part.slice(pos); pos = 0; continue; }
          if (!line.endsWith("}")) continue;
          let m;
          try { m = JSON.parse(line); } catch { continue; }
          part = part.slice(pos); pos = 0;
          try { result = project(k, m); } catch { return fail(); }
          count++;
          // Some firmware only supports the one-shot power getter. Do not
          // hold an unacknowledged reader or rely on it for synchronization.
          if (stream && k === "power" && count === 1 && result.subscribed !== true) return fail();
          if (stream) receive(result);
          else if (count > 1) return fail();
        }
        if (!part.trim()) { cancel(partialTimer); partialTimer = null; }
        else if (!partialTimer) partialTimer = later(fail, 2200);
      });
      child.once("close", code => {
        children.delete(record);
        for (const t of [timer, partialTimer, killTimer]) cancel(t);
        finish();
        if (stream) { fail(); return resolve(); }
        if (failed || ended || code !== 0 || count !== 1 || part.trim()) reject(Error("Luna command failed"));
        else resolve(result);
      });
    });
  }
  return {
    subscribe: (k, receive, lost) => start(k, receive, lost),
    observePower: (receive, lost) => start("power", receive, lost),
    snapshot: async checkTime => {
      const [p, f, r, t] = await Promise.all([start("power"), start("foreground"), start("running"),
        checkTime ? start("time").catch(() => null) : null]);
      if (p.screenSaver) throw Object.assign(Error("screen saver"), {code:"SCREEN_SAVER"});
      if (p.standby) throw Object.assign(Error("standby"), {code:"STANDBY"});
      if (!p.active || f.appId === "none" || (eligible(f.appId) && !r.ids.includes(f.appId))) throw Error("unknown snapshot");
      return {source: "snapshot", appId: f.appId, ...(f.title ? {title:f.title} : {}), ids:r.ids, resident: r.resident, serviceUtc: t?.serviceUtc};
    },
    info: async id => {
      const row = await start("info", null, null, id);
      if (row.id !== id) throw Error("wrong app");
      return row;
    },
    installed: async id => (await start("installed", null, null, id)).installed,
    launch: id => start("launch", null, null, id),
    close: id => start("close", null, null, id),
    prompt: () => start("prompt"),
    dispose() {
      ended = true;
      const owned = [...children];
      for (const r of owned) r.terminate();
      return Promise.all(owned.map(r => r.closed));
    },
    children: () => [...children].map(r => ({pid: r.child.pid, stream: r.stream}))
  };
}
module.exports = {luna, feeds, APP};
