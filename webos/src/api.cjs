"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), https = require("https");
const {authentication, verifier, random} = require("./pin.cjs");
const {network, tlsConfig} = require("./pairing.cjs");
const {APP} = require("./luna.cjs");

function controller(monitor, monotonic = () => Number(process.hrtime.bigint() / 1000000n), pairing) {
  const auth = authentication(monitor.verifier, monotonic), instance = random(12);
  const status = () => ({...monitor.status(), instance});
  function screen() {
    const s = status();
    const {enabled, locked, lock_reason, ready, degraded, show_remaining, background, message, version} = s;
    return {enabled, locked, lock_reason, ready, degraded, show_remaining, background, message, version, instance,
      ...(show_remaining ? {remaining_seconds: s.remaining_seconds, session_remaining_seconds: s.session_remaining_seconds} : {})};
  }
  let changing = false;
  return async function handle(peer, route, body, token) {
    const ha = peer === "ha";
    if (route === "/status") return ha || auth.authorized(token) ? status() : screen();
    if (!ha && route === "/login") {
      const access = await auth.login(body.pin);
      pairing?.cancel();
      return {access, state: status()};
    }
    if (!ha && !auth.authorized(token)) throw Error("denied");
    if (!ha && route === "/logout") { auth.revoke(); pairing?.cancel(); return screen(); }
    if (!ha && route === "/pairing" && pairing) return pairing.action(body, () => auth.authorized(token));
    if (route !== "/command") throw Error("invalid");
    if (body.instance !== instance) throw Error("conflict");
    const {op, version} = body;
    let {value} = body;
    if (op === "configure" && value && Object.hasOwn(value,"apps")) {
      if (!ha) throw Error("denied");
      if (version !== status().version) throw Error("conflict");
      await monitor.checkApps(value.apps);
    }
    if (!ha && op === "reset_pin") {
      if (changing) throw Error("cooldown");
      changing = true;
      try { value = await verifier(value); } finally { changing = false; }
      if (!auth.authorized(token)) throw Error("denied");
    }
    const applied = monitor.command({op, value, version});
    if (op === "reset_pin") { auth.reset(); pairing?.cancel(); }
    else if (ha && op === "lock") { auth.revoke(); pairing?.cancel(); }
    if (!ha && ["unlock", "new_session"].includes(op) && !applied.locked && monitor.resume) {
      const result = await monitor.resume(applied.version, () => auth.authorized(token));
      const response = auth.authorized(token) ? status() : screen();
      if (auth.authorized(token)) { auth.revoke(); pairing?.cancel(); }
      return {...response, return_result:result};
    }
    return status();
  };
}

function listener(handle, peer, data) {
  const local = peer === "tv";
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const json = (code, value) => { res.writeHead(code, {"Content-Type": "application/json"}); res.end(JSON.stringify(value)); };
    const origin = req.headers.origin;
    if (local) {
      if (req.headers.host !== `127.0.0.1:${req.socket.localPort}` ||
          (origin && !["null", "file://", `file://${APP}`, `app://${APP}`].includes(origin))) return json(403, {error:"denied"});
      if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    } else if (origin || !req.socket.authorized) return json(403, {error:"denied"});
    try {
      if (local && req.url === "/wallpaper" && req.method === "GET") {
        const file = path.join(data, "wallpaper.jpg"), stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.size > 2097152) throw Error("invalid");
        const bytes = fs.readFileSync(file);
        if (bytes[0] !== 255 || bytes[1] !== 216) throw Error("invalid");
        res.writeHead(200, {"Content-Type": "image/jpeg"}); return res.end(bytes);
      }
      let body = {};
      if (req.url === "/status") {
        if (req.method !== "GET") throw Error("invalid");
      } else {
        if (req.method !== "POST" || req.headers["content-type"]?.split(";")[0] !== "application/json") throw Error("invalid");
        const limit = local && req.url === "/pairing" ? 512 : 4096;
        let size = 0; const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > limit) throw Error("invalid");
          chunks.push(chunk);
        }
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!body || typeof body !== "object" || Array.isArray(body)) throw Error("invalid");
      }
      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1];
      json(200, await handle(peer, req.url, body, token));
    } catch (e) {
      const errors = {denied: 403, cooldown: 429, invalid: 400, conflict: 409, recovery: 503, unavailable: 503};
      const key = Object.prototype.hasOwnProperty.call(errors, e.message) ? e.message : "invalid";
      if (!res.destroyed) json(errors[key], {error: key});
    }
  };
}

function server(handle, data, tls) {
  const callback = listener(handle, tls ? "ha" : "tv", data);
  const s = tls ? https.createServer({...tls, requestCert: true, rejectUnauthorized: true,
    minVersion: "TLSv1.2", handshakeTimeout: 5000}, callback) : http.createServer(callback);
  s.maxConnections = 8; s.maxHeadersCount = 32;
  s.headersTimeout = 5000; s.requestTimeout = 8000; s.keepAliveTimeout = 2000; s.setTimeout(8000);
  return s;
}
function listen(monitor, data, log) {
  const pairing = network(data, log, server);
  const handle = controller(monitor, undefined, pairing);
  const tv = server(handle, data);
  tv.on("error", () => log("local_api_error"));
  tv.listen(17831, "127.0.0.1");
  void pairing.start(handle);
}
module.exports = {controller, server, tlsConfig, listen};
