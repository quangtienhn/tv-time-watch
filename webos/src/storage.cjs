"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const {initial, validate, day, publicState} = require("./quota.cjs");
const digest = obj => crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
const LIMIT = 8192;

function privateDir(dir) {
  const st = fs.lstatSync(dir);
  if (!st.isDirectory() || (process.platform === "linux" && (st.uid !== process.getuid() || (st.mode & 0o077))))
    throw Error("private root directory required");
}

function read(file, check) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.size > LIMIT) throw Error("invalid file");
  const {sha256, ...obj} = JSON.parse(fs.readFileSync(file, "utf8"));
  if (digest(obj) !== sha256) throw Error("checksum mismatch");
  return check(obj);
}

function atomic(file, obj) {
  const bytes = JSON.stringify({...obj, sha256: digest(obj)}) + "\n";
  if (Buffer.byteLength(bytes) > LIMIT) throw Error("state too large");
  const tmp = file + ".new";
  const fd = fs.openSync(tmp, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC |
    (fs.constants.O_NOFOLLOW || 0), 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  if (process.platform !== "win32") {
    const parent = fs.openSync(path.dirname(file), "r");
    try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }
  }
}

function store(dir) {
  privateDir(dir);
  const files = ["state.json", "state.bak"].map(p => path.join(dir, p));
  const stop = path.join(dir, "STOP"), marker = path.join(dir, "provisioned");
  function save(state) {
    validate(state);
    for (const file of files) atomic(file, state);
  }
  function load(repair = false) {
    const copies = files.map(file => {
      try { return read(file, validate); } catch { return null; }
    });
    const best = copies.filter(Boolean).sort((a, b) => b.revision - a.revision)[0];
    if (!best) throw Error("no valid state; parent recovery required");
    const recovered = copies.some(s => s?.revision !== best.revision);
    if (!recovered && digest(copies[0]) !== digest(copies[1])) throw Error("ambiguous state");
    if (recovered && repair) save(best);
    return {state: best, recovered};
  }
  function init(now, date, pin, settings) {
    if (date !== day(now.wall) || [...files, marker, stop].some(p => fs.existsSync(p) || fs.existsSync(p + ".new")))
      throw Error("check date and existing data");
    const s = initial(now, pin, settings);
    atomic(marker, {schema: 2});
    save(s);
    return publicState(s);
  }
  function startup() {
    // An unpacked but never provisioned monitor has no authority to close apps.
    // Missing state on an already provisioned TV is a different case.
    if (![marker, ...files].some(f => fs.existsSync(f))) throw Error("not initialized");
    try { return load(true); }
    catch {
      // Never replace unreadable data with a fresh allowance. Recovery is
      // read-only until the owner stops the monitor and restores a backup.
      return {state: {recovery: true, enabled: true, locked: true, lock_reason: "recovery", applied: 0,
        anchor: {}, message: "Cần khôi phục dữ liệu quản lý.", background: "night", show_remaining: false}};
    }
  }
  function stopped() {
    try { fs.lstatSync(stop); return true; } catch (e) { return e.code !== "ENOENT"; }
  }
  // parent.sh takes both locks before these operations. Preserve even corrupt
  // evidence; a restore is only complete once the two copies agree on disk.
  function backup(target) {
    if (!stopped()) throw Error("STOP required");
    const {state} = load();
    fs.mkdirSync(target, {mode: 0o700});
    const out = store(target);
    out.save(state);
    if (out.load().recovered) throw Error("incomplete backup");
  }
  function restore(source) {
    if (!stopped()) throw Error("STOP required");
    const {state} = store(source).load();
    const before = fs.mkdtempSync(path.join(dir, "before-restore-"));
    let revision = state.revision;
    for (const f of files) {
      if (!fs.existsSync(f)) continue;
      if (!fs.lstatSync(f).isFile()) throw Error("invalid file");
      fs.copyFileSync(f, path.join(before, path.basename(f)), fs.constants.COPYFILE_EXCL);
      try { revision = Math.max(revision, read(f, validate).revision); } catch { /* preserved above */ }
    }
    save({...state, revision: revision + 1});
    if (load().recovered) throw Error("incomplete restore");
  }
  return {save, load, init, startup, stopped, backup, restore,
    stop: () => atomic(stop, {stopped: true}),
    resume: () => fs.renameSync(stop, path.join(dir, "STOP.ack"))};
}

function logger(dir, limit = 128 * 1024) {
  privateDir(dir);
  const file = path.join(dir, "monitor.jsonl");
  let previous, since;
  return (event, fields = {}) => {
    const ms = Math.floor(process.uptime() * 1000);
    if (event === previous && event === "disconnected" && ms - since < 60000) return;
    previous = event; since = ms;
    const line = JSON.stringify({utc: new Date().toISOString(), ms, event, ...fields}) + "\n";
    if (Buffer.byteLength(line) > Math.min(limit, 1024)) return;
    try {
      if (fs.existsSync(file) && fs.statSync(file).size + Buffer.byteLength(line) > limit)
        fs.renameSync(file, file + ".1");
      fs.appendFileSync(file, line, {mode: 0o600});
    } catch { /* Losing diagnostics must not undo a quota lock. */ }
  };
}
module.exports = {store, logger, privateDir, LIMIT};
