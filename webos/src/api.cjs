"use strict";
const http = require("http"), https = require("https");
const wallpaper = require("./wallpaper.cjs");
const {authentication, verifier, random} = require("./pin.cjs");
const {network, tlsConfig} = require("./pairing.cjs");
const {APP} = require("./luna.cjs");

function controller(monitor, monotonic = () => Number(process.hrtime.bigint() / 1000000n), pairing) {
  const auth = authentication(monitor.verifier, monotonic), instance = random(12);
  const status = () => ({...monitor.status(), instance,protocol:3,capabilities:{appCatalog:1},paired:!!pairing?.paired?.()});
  monitor.onLock?.(()=>{auth.revoke();pairing?.cancel();});
  function screen() {
    const s = status();
    const {enabled, locked, lock_reason, ready, degraded, show_remaining, background, message, version} = s;
    return {enabled, locked, lock_reason, ready, degraded, show_remaining, background, message, version, instance, protocol:3,
      sleep_end:s.sleep_end,last_app:s.last_app,notice:s.notice,paired:s.paired,tracking:s.tracking,calendar:s.calendar,
      free_remaining_seconds:s.free_remaining_seconds,parent_free:s.parent_free,
      daily_unlimited:s.daily_quota_seconds===0,session_unlimited:s.session_limit_seconds===0,
      ...(show_remaining ? {remaining_seconds: s.remaining_seconds, session_remaining_seconds: s.session_remaining_seconds} : {})};
  }
  let changing = false, uploading = false;
  return async function handle(peer, route, body, token, dir, connected) {
    const ha = peer === "ha";
    if (route === "/wallpaper") {
      if (!ha) return wallpaper.read(dir,monitor.wallpaper());
      if (uploading) throw Error("cooldown");
      if (body.instance!==instance || body.version!==status().version || !body.version) throw Error("conflict");
      uploading=true;
      const old=monitor.wallpaper();
      try {
        const id=await wallpaper.store(dir,body.bytes);
        try {
          if (!connected()) throw Error("unavailable");
          // The version check runs again in the same synchronous commit as
          // the pointer switch. An interrupted upload cannot replace the image.
          monitor.command({op:"wallpaper",value:id,version:body.version});
        } catch (err) {
          if (err.message==="conflict" || !connected()) await wallpaper.retire(dir,id);
          throw err;
        }
        await wallpaper.retire(dir,old);
        return status();
      } finally { uploading=false; }
    }
    if(route==="/apps") {
      if(!ha)throw Error("denied");
      return {schema:1,instance,...await monitor.discover()};
    }
    if (route === "/status") return ha || auth.authorized(token) ? status() : screen();
    if (!ha && route === "/login") {
      const access = await auth.login(body.pin);
      pairing?.cancel();
      return {access, state: status()};
    }
    if (!ha && !auth.authorized(token)) throw Error("denied");
    if (!ha && route === "/logout") { auth.revoke(); pairing?.cancel(); return screen(); }
    if (!ha && route === "/pairing" && pairing) {
      if(body.op==="start")monitor.clearCatalog?.();
      return pairing.action(body, () => auth.authorized(token));
    }
    if (route !== "/command" || body.op === "wallpaper") throw Error("invalid");
    if (body.protocol!==3 || body.instance !== instance) throw Error("conflict");
    if(Object.keys(body).some(k=>!["op","instance","protocol","version","value"].includes(k)))throw Error("invalid");
    const before=status();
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
    const released=before.enabled && before.locked && (!applied.locked || !applied.enabled);
    const manualReturn=!ha && ["unlock","new_session"].includes(op) && !applied.locked;
    const returnRequested=["unlock","new_session","reset_day","parent_free","grant"].includes(op) ||
      (op==="configure" && (value.enabled===false || (before.lock_reason==="sleep" && value.sleep_enabled===false)));
    if ((manualReturn || (released && returnRequested)) && monitor.resume) {
      const result = await monitor.resume(applied.version, () => ha || auth.authorized(token));
      const response = ha || auth.authorized(token) ? status() : screen();
      if (!ha && auth.authorized(token)) { auth.revoke(); pairing?.cancel(); }
      return {...response, return_result:result};
    }
    if(!ha && !auth.authorized(token))return screen();
    return status();
  };
}

function listener(handle, peer, data) {
  const local = peer === "tv";
  let receiving=false;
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
      if (req.url === "/wallpaper" || (local && /^\/wallpaper\?v=\d{1,16}$/.test(req.url))) {
        if (local) {
          if (req.method!=="GET") throw Error("denied");
          const [type,bytes]=await handle(peer,"/wallpaper",null,null,data);
          res.writeHead(200,{"Content-Type":type}); return res.end(bytes);
        }
        const headers=req.headers, length=Number(headers["content-length"]), action=headers["x-tv-action"];
        if (req.method!=="POST" || headers["content-type"]!=="application/octet-stream" || headers["content-encoding"] ||
            headers["transfer-encoding"] || headers["x-tv-protocol"]!=="3" || !Number.isSafeInteger(length) || length<0 ||
            length>wallpaper.MAX || action!==(length?"upload":"remove") || !/^[1-9]\d{0,15}$/.test(headers["x-tv-version"]))
          throw Error("invalid");
        if (receiving) throw Error("cooldown");
        receiving=true;
        try {
          const bytes=Buffer.alloc(length); let used=0;
          for await (const chunk of req) { if ((used+=chunk.length)>length) throw Error("invalid"); chunk.copy(bytes,used-chunk.length); }
          if (used!==length) throw Error("invalid");
          return json(200,await handle(peer,req.url,{instance:headers["x-tv-instance"],version:Number(headers["x-tv-version"]),bytes},
            null,data,()=>!res.destroyed && !req.socket.destroyed));
        } finally {receiving=false;}
      }
      let body = {};
      if (req.url === "/status" || req.url==="/apps") {
        if(req.url==="/apps" && (local || req.headers["transfer-encoding"] || Number(req.headers["content-length"]||0)))return json(403,{error:"denied"});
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
      const errors = {denied: 403, cooldown: 429, invalid: 400, invalid_catalog:502, conflict: 409, recovery: 503, unavailable: 503};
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
