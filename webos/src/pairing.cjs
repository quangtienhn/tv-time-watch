"use strict";
// The TV owns its key. The only unauthenticated exchange is public material
// for comparison on the two screens, during a parent-initiated window.
const crypto = require("crypto"), fs = require("fs"), http = require("http");
const net = require("net"), os = require("os"), path = require("path");
const {privateDir} = require("./storage.cjs");
const {random} = require("./pin.cjs");
const ACTIVE = "ha-active.json", WINDOW = 90000;
const privateIP = ip => net.isIPv4(ip) && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const addresses = () => Object.values(os.networkInterfaces()).flat().filter(i => !i.internal).map(i => i.address);
const clock = () => Number(process.hrtime.bigint() / 1000000n);

function privateFile(dir, name) {
  privateDir(dir);
  const file = path.join(dir, name), st = fs.lstatSync(file);
  if (!st.isFile() || st.nlink !== 1 || !st.size || st.size > 32768 || (process.platform === "linux" &&
      (st.uid !== process.getuid() || (st.mode & 0o077)))) throw Error("permissions");
  return fs.readFileSync(file);
}
function tlsConfig(dir) {
  return {ca: privateFile(dir,"ca.pem"), cert: privateFile(dir,"tv.pem"), key: privateFile(dir,"tv.key")};
}
function load(data) {
  try {
    const {bind, ca, cert, key} = JSON.parse(privateFile(data, ACTIVE));
    if (![ca, cert, key].every(v => typeof v === "string" && v.length)) throw Error("invalid");
    return {bind, tls: {ca, cert, key}};
  } catch (e) { if (e.code !== "ENOENT") throw e; }
  const dir = path.join(data, "ha");
  if (!fs.existsSync(path.join(dir, "bind"))) return null;
  return {bind: privateFile(dir, "bind").toString().trim(), tls: tlsConfig(dir)};
}
function persist(data, {bind, tls}, log) {
  privateDir(data);
  const dest = path.join(data, ACTIVE), tmp = dest + "." + random(12);
  const fd = fs.openSync(tmp, "wx", 0o600);
  try {
    try { fs.writeFileSync(fd, JSON.stringify({bind, ...tls})); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    fs.renameSync(tmp, dest);
  } catch (e) { fs.unlinkSync(tmp); throw e; }
  // Once renamed, runtime must agree with the visible file even if the
  // filesystem cannot guarantee durability across a power loss.
  if (process.platform !== "win32") {
    try {
      const parent = fs.openSync(data, "r");
      try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }
    } catch { log("ha_sync_failed"); }
  }
}

function certificate(encoded) {
  if (typeof encoded !== "string" || encoded.length > 2048) throw Error("invalid");
  const cert = new crypto.X509Certificate(Buffer.from(encoded, "base64"));
  if (cert.raw.toString("base64") !== encoded || !(Date.parse(cert.validFrom) <= Date.now() &&
      Date.now() < Date.parse(cert.validTo))) throw Error("invalid");
  return cert;
}
function acceptOffer(session, body) {
  if (Object.keys(body).sort().join() !== "ca,tv") throw Error("invalid");
  const ca = certificate(body.ca), tv = certificate(body.tv);
  if (!ca.ca || !ca.verify(ca.publicKey) || tv.ca || !tv.checkIssued(ca) || !tv.verify(ca.publicKey) ||
      tv.checkIP(session.bind) !== session.bind || !tv.checkPrivateKey(session.privateKey) ||
      tv.keyUsage?.join() !== "1.3.6.1.5.5.7.3.1") throw Error("invalid");
  const digest = crypto.createHash("sha256").update(ca.raw).update(tv.raw).digest("hex").slice(0, 32);
  session.tls = {ca: ca.toString(), cert: tv.toString(), key: session.privateKey.export({type:"pkcs8",format:"pem"})};
  session.code = digest.toUpperCase().match(/.{4}/g).join(" ");
  session.phase = "compare";
}

function discovery(session, valid, local, remoteAddress) {
  const s = http.createServer(async (req, res) => {
    const reply = (status, obj) => {
      res.writeHead(status, {"Cache-Control":"no-store", "Content-Type":"application/json", Connection:"close"});
      res.end(JSON.stringify(obj));
    };
    try {
      const remote = remoteAddress ? remoteAddress(req) : req.socket.remoteAddress;
      if (!valid(session) || session.phase !== "waiting" || req.headers.origin || !privateIP(local) ||
          !privateIP(remote) || !session.ips.includes(local) || req.headers.host !== `${local}:17833` ||
          (session.bind && session.bind !== local)) return reply(403, {});
      if (req.method === "GET" && req.url === "/pairing/key") {
        session.bind = local;
        for (const other of session.sockets) if (other !== s) close(other);
        session.sockets = [s];
        return reply(200, {key: session.publicKey, bind: local});
      }
      if (req.method !== "POST" || req.url !== "/pairing/offer" || req.headers["content-type"] !== "application/json")
        return reply(400, {});
      const chunks = []; let size = 0;
      for await (const chunk of req) {
        if ((size += chunk.length) > 4096) throw Error("invalid");
        chunks.push(chunk);
      }
      if (!valid(session) || session.phase !== "waiting" || session.bind !== local) return reply(403, {});
      acceptOffer(session, JSON.parse(Buffer.concat(chunks).toString()));
      reply(200, {ok:true});
    } catch { if (!res.destroyed) reply(400, {}); }
  });
  s.maxConnections = 4; s.maxHeadersCount = 16; s.headersTimeout = 5000; s.requestTimeout = 8000; s.setTimeout(8000);
  return s;
}

// Track raw sockets as well as authenticated connections on webOS Node 16.
function track(s) {
  const sockets = new Set();
  s.on("connection", socket => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  s.disconnect = () => { for (const socket of sockets) socket.destroy(); };
  return s;
}
function close(s) {
  if (!s) return;
  s.close(); s.disconnect();
}
function listen(s, port, ip) {
  return new Promise((resolve, reject) => {
    s.once("error", reject);
    s.listen(port, ip, () => { s.off("error", reject); resolve(); });
  });
}

function network(data, log, server, options = {}) {
  const bind = options.listen || listen, now = options.clock || clock;
  let current, handle, session, retry, stopped = false;
  const valid = p => p === session && now() < p.until && p.authorized();
  function cancel() {
    if (!session) return;
    clearTimeout(session.timer);
    close(session.socket);
    for (const socket of session.sockets) close(socket);
    session.privateKey = session.tls = session.code = session.publicKey = null;
    session = null;
  }
  function reconnect() {
    if (stopped || current || retry) return;
    retry = setTimeout(() => { retry = null; void start(handle); }, 60000);
    retry.unref();
  }
  async function open(record) {
    if (!privateIP(record.bind)) throw Error("invalid");
    const s = track(server((...args) => {
      if (current !== s) throw Error("unavailable");
      return handle(...args);
    }, data, record.tls));
    s.ip = record.bind;
    await bind(s, 17832, s.ip);
    s.on("error", () => {
      if (current !== s) return;
      current = null; close(s); log("ha_unavailable"); reconnect();
    });
    return s;
  }
  async function start(controller) {
    handle = controller;
    try {
      const saved = load(data);
      if (!saved) return;
      const s = await open(saved);
      if (stopped || current) return close(s);
      current = s; log("ha_available");
    } catch { log("ha_unavailable"); reconnect(); }
  }
  async function commit(p) {
    // Never retire the previous endpoint until the new mTLS client has
    // authenticated and the requested address can actually be served.
    const previous = current;
    const next = previous?.ip === p.bind ? previous : await open(p);
    try {
      if (!valid(p) || current !== previous) throw Error("denied");
      persist(data, p, log);
      if (next === previous) {
        next.disconnect();
        next.setSecureContext({...p.tls, minVersion:"TLSv1.2"});
        next.setTicketKeys(crypto.randomBytes(48));
      } else {
        current = next; close(previous);
      }
      clearTimeout(retry); retry = null;
      log("ha_paired");
    } catch (e) {
      if (next !== previous) close(next);
      throw e;
    }
  }
  async function candidate(p, route) {
    if (!valid(p) || p.phase !== "approved") throw Error("denied");
    if (route === "/status") return handle("ha", "/status");
    if (route !== "/pairing/confirm") throw Error("denied");
    p.phase = "committing";
    try { await commit(p); }
    catch { if (session === p) cancel(); throw Error("unavailable"); }
    p.phase = "done"; p.socket.close(); // allow the mTLS acknowledgement to drain
    p.privateKey = p.tls = p.code = null;
    return handle("ha", "/status");
  }
  async function temporary(p, socket) {
    p.socket = track(socket);
    try {
      await bind(socket, 17833, p.bind);
      socket.on("error", () => { if (session === p) cancel(); });
      if (!valid(p)) throw Error("denied");
    } catch {
      if (session === p) cancel(); else close(socket);
      throw Error("unavailable");
    }
  }
  async function openDiscovery(p) {
    const results = await Promise.all(p.ips.map(async ip => {
      const socket = track(discovery(p, valid, ip, options.remoteAddress));
      p.sockets.push(socket);
      try {
        await bind(socket, 17833, ip);
        socket.on("error", () => { if (session === p) cancel(); });
        if (!valid(p) || (p.bind && p.bind !== ip)) { close(socket); return null; }
        return {ip, socket};
      } catch {
        close(socket);
        return null;
      }
    }));
    p.sockets = results.filter(Boolean).map(result => result.socket);
    p.ips = results.filter(Boolean).map(result => result.ip);
    if (!p.sockets.length || !valid(p)) {
      if (session === p) cancel();
      throw Error("unavailable");
    }
  }
  async function action(body, authorized) {
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        !["start", "state", "cancel", "approve"].includes(body.op) ||
        (body.op === "approve"
          ? Object.keys(body).sort().join() !== "code,op" ||
            !/^[A-F0-9]{4}(?: [A-F0-9]{4}){7}$/.test(body.code || "")
          : Object.keys(body).join() !== "op")) throw Error("invalid");
    const {op, code} = body;
    if (session && !valid(session)) cancel();
    if (op === "cancel") cancel();
    else if (op === "start") {
      if (!authorized()) throw Error("denied");
      if (session) throw Error("conflict");
      const ips = [...new Set((options.addresses || addresses)().filter(privateIP))];
      if (!ips.length || stopped) throw Error("unavailable");
      const keys = crypto.generateKeyPairSync("ec", {namedCurve:"prime256v1"});
      const p = session = {phase:"waiting", authorized, until: now() + WINDOW,
        bind:null, ips, sockets:[], privateKey: keys.privateKey,
        publicKey: keys.publicKey.export({format:"der", type:"spki"}).toString("base64")};
      p.timer = setTimeout(cancel, WINDOW); p.timer.unref();
      await openDiscovery(p);
    } else if (op === "approve") {
      const p = session;
      if (!p || !valid(p) || p.phase !== "compare" || p.code !== code) throw Error("invalid");
      p.phase = "opening";
      for (const socket of p.sockets) close(socket);
      p.sockets = [];
      await temporary(p, server((peer, route) => candidate(p, route), data, p.tls));
      p.phase = "approved";
    }
    if (!session) return {phase:"closed"};
    const {phase, bind, ips, until} = session;
    return {phase, ip:bind || ips.join(" · "), seconds: Math.ceil((until - now()) / 1000),
      code: phase === "compare" ? session.code : undefined};
  }
  return {start, action, cancel, paired:()=>!!current, stop() { stopped = true; cancel(); clearTimeout(retry); close(current); }};
}
module.exports = {network, tlsConfig};
