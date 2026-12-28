"use strict";
// The deployment check is also run by the pinned monitor boot hook. No changes
// to app content, other packages or the parent webOS developer directories.
// The old backup can reflect different permissions from a fresh webOS install.
// The pinned, unpacked IPK is authoritative for these ten static files only.
function installedUI(pkg, palm, fs, hash, backup, allowBootMode = false) {
  const app = "com.local.tvtimewatch";
  const names = ["appinfo.json", "icon.png", "largeIcon.png", "index.html", "mountains.svg",
    "night.svg", "ocean.svg", "screen.css", "screen.js"].map(n => `applications/${app}/${n}`);
  names.push(`packages/${app}/packageinfo.json`);
  if (Object.keys(pkg.ui).length !== names.length || Object.keys(pkg.uiMeta).length !== names.length)
    throw Error("TV Time Watch: unexpected IPK manifest size");
  const files = new Set();
  for (const name of names) {
    const file = `${palm}/${name}`, meta = pkg.uiMeta[name], digest = pkg.ui[name];
    const check = (ok, field) => {
      if (!ok) throw Error(`TV Time Watch: UI ${field}: ${name}`);
    };
    check(meta && meta.uid === 0 && meta.gid === 0 && meta.mode === 0o644 &&
      Number.isSafeInteger(meta.size) && meta.size > 0 && /^[a-f0-9]{64}$/.test(digest), "archive metadata");
    if (backup) {
      const old = backup[file];
      check(old && old.sha256 === digest && old.uid === meta.uid && old.gid === meta.gid &&
        old.size === meta.size && [0o777, meta.mode].includes(old.mode), "backup");
    }
    const st = fs.lstatSync(file);
    check(st.isFile() && st.nlink === 1 && fs.realpathSync(file) === file, "regular file");
    check(st.uid === meta.uid && st.gid === meta.gid, "owner");
    check((st.mode & 0o7777) === meta.mode || (allowBootMode && (st.mode & 0o7777) === 0o777), "mode");
    check(st.size === meta.size, "size");
    check(hash(file) === digest, "digest");
    files.add(file);
  }
  return files;
}

// On this firmware a reboot changes the modes in /media/developer to 0777.
// Validate the entire inventory first. Only narrow permissions on the same
// verified inodes, then rerun the strict installation check before startup.
function secureBootUI(pkg, palm, fs, digest) {
  const dirs = ["applications", "packages"].map(d => `${palm}/${d}/com.local.tvtimewatch`);
  const pathHash = p => digest(fs.readFileSync(p));
  const files = installedUI(pkg, palm, fs, pathHash, null, true);
  function verifyDir(p, boot) {
    const st = fs.lstatSync(p), mode = st.mode & 0o7777;
    const expected = [...files].filter(f => f.startsWith(p + "/")).map(f => f.slice(p.length + 1));
    const actual = fs.readdirSync(p);
    if (!st.isDirectory() || fs.realpathSync(p) !== p || st.uid !== 0 || st.gid !== 0 ||
        (mode !== 0o755 && !(boot && mode === 0o777)) || actual.length !== expected.length ||
        actual.some(name => !expected.includes(name))) throw Error("TV Time Watch: unexpected UI directory");
  }
  for (const p of dirs) verifyDir(p, true);
  let changed = 0;
  for (const p of [...dirs, ...files]) {
    const directory = dirs.includes(p), mode = directory ? 0o755 : 0o644;
    const {O_RDONLY, O_NOFOLLOW, O_NONBLOCK, O_DIRECTORY} = fs.constants;
    const fd = fs.openSync(p, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | (directory ? O_DIRECTORY : 0));
    try {
      const st = fs.fstatSync(fd), link = fs.lstatSync(p);
      if (st.dev !== link.dev || st.ino !== link.ino || st.uid !== 0 || st.gid !== 0 || fs.realpathSync(p) !== p ||
          (directory ? !st.isDirectory() : !st.isFile() || st.nlink !== 1 || st.size !== pkg.uiMeta[p.slice(palm.length + 1)].size ||
            digest(fs.readFileSync(fd)) !== pkg.ui[p.slice(palm.length + 1)])) throw Error("TV Time Watch: UI changed during boot");
      if ((st.mode & 0o7777) === 0o777) {
        fs.fchmodSync(fd, mode);
        changed++;
      } else if ((st.mode & 0o7777) !== mode) throw Error("TV Time Watch: unexpected boot permissions");
    } finally { fs.closeSync(fd); }
  }
  for (const p of dirs) verifyDir(p, false);
  installedUI(pkg, palm, fs, pathHash);
  return changed;
}
module.exports = {installedUI, secureBootUI};

if (require.main === module && require("path").basename(__filename) === "installed-ui.cjs") {
  const fs = require("fs"), crypto = require("crypto");
  if (process.platform !== "linux" || process.getuid() !== 0 ||
      fs.realpathSync(__dirname) !== "/var/lib/webosbrew/tv-time-watch/src" ||
      JSON.parse(fs.readFileSync("/var/run/nyx/os_info.json", "utf8")).core_os_release !== "10.3.2-33") process.exit(78);
  const pkg = JSON.parse(fs.readFileSync(__dirname + "/installed-ui.json", "utf8"));
  secureBootUI(pkg, "/media/developer/apps/usr/palm", fs, b => crypto.createHash("sha256").update(b).digest("hex"));
}
