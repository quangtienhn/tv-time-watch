"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const {installedUI, secureBootUI} = require("../src/installed-ui.cjs");

function fixture() {
  const palm = "/media/developer/apps/usr/palm", app = "com.local.tvtimewatch";
  const files = "appinfo.json icon.png largeIcon.png index.html mountains.svg night.svg ocean.svg screen.css screen.js"
    .split(" ").map(n => `applications/${app}/${n}`);
  files.push(`packages/${app}/packageinfo.json`);
  const pkg = {ui: {}, uiMeta: {}}, backup = {}, stats = {}, hash = "b".repeat(64);
  for (const name of files) {
    const file = palm + "/" + name, meta = {mode: 0o644, uid: 0, gid: 0, size: 342};
    pkg.ui[name] = hash;
    pkg.uiMeta[name] = meta;
    backup[file] = {...meta, mode: 0o777, sha256: hash};
    stats[file] = {...meta, mode: 0o100644, nlink: 1, isFile: () => true};
  }
  const fs = {lstatSync: p => stats[p], realpathSync: p => p};
  const verify = (digest = () => hash) => installedUI(pkg, palm, fs, digest, backup);
  const first = palm + "/" + files[0];
  return {pkg, fs, verify, st:stats[first], old:backup[first], first, files, palm, stats, hash};
}

function afterWake() {
  const f = fixture(), {fs, palm, stats, pkg} = f;
  let next = 10;
  for (const st of Object.values(stats)) Object.assign(st, {mode:0o100777, dev:1, ino:++next});
  for (const dir of ["applications", "packages"]) {
    stats[`${palm}/${dir}/com.local.tvtimewatch`] = {mode:0o40777, uid:0, gid:0, dev:1, ino:++next, isDirectory:()=>true};
  }
  const opened = new Map(), changes = [];
  Object.assign(fs, {
    constants:{O_RDONLY:0,O_NOFOLLOW:1,O_NONBLOCK:2,O_DIRECTORY:4},
    readdirSync:p=>Object.keys(stats).filter(n=>n.startsWith(p+"/")).map(n=>n.slice(p.length+1)),
    readFileSync:p=>stats[opened.get(p) || p].bytes ?? f.hash,
    openSync(p, flags) {assert.equal(flags,stats[p].isDirectory ? 7 : 3);opened.set(++next,p);return next;},
    fstatSync:fd=>stats[opened.get(fd)], closeSync:fd=>opened.delete(fd),
    fchmodSync(fd, mode) {const p=opened.get(fd);changes.push(p);stats[p].mode=mode;}
  });
  return {...f, opened, changes, run:()=>secureBootUI(pkg, palm, fs, b=>b)};
}

test("boot: restore only the two app directories and ten static files after webOS resets their modes", () => {
  const f = afterWake();
  assert.equal(f.run(),12);
  assert.equal(f.changes.length,12);
  assert.equal(f.opened.size,0);
  assert.equal(f.verify().size,10);
  assert.equal(f.run(),0);
  assert.equal(f.changes.length,12);
});
test("boot: a foreign file, modified content, unexpected mode, or hard link stops before any permission change", () => {
  for (const change of [{bytes:"wrong"},{mode:0o666},{nlink:2},{gid:1}]) {
    const f=afterWake();
    Object.assign(f.st,change);
    assert.throws(f.run,/TV Time Watch: UI/);
    assert.equal(f.changes.length,0);
  }
  const f=afterWake();
  f.stats[f.first+".extra"]={};
  assert.throws(f.run,/unexpected UI directory/);
  assert.equal(f.changes.length,0);
});
test("boot: refuse changed inode, close descriptor, never follow replacement path", () => {
  const f=afterWake(), stat=f.fs.fstatSync;
  f.fs.fstatSync=fd=>({...stat(fd),ino:0});
  assert.throws(f.run,/changed during boot/);
  assert.equal(f.opened.size,0);
  assert.equal(f.changes.length,0);
});

test("reinstall: use packaged 0644 for exactly ten static files, retain backup metadata", () => {
  const {verify, old, first} = fixture();
  const files = verify();
  assert.equal(files.size, 10);
  assert.ok(files.has(first));
  assert.equal(old.mode, 0o777);
  old.mode = 0o644;
  assert.deepEqual(verify(), files);
});
test("reject changed installed permissions, ownership, links, size, type and content", () => {
  for (const change of [{mode:0o777}, {mode:0o666}, {mode:0o4644}, {mode:0o600}, {uid:1}, {gid:1},
    {nlink:2}, {size:343}, {isFile:() => false}]) {
    const {verify, st} = fixture();
    Object.assign(st, change);
    assert.throws(() => verify(), /TV Time Watch: UI/);
  }
  const {verify, fs} = fixture();
  assert.throws(() => verify(() => "a".repeat(64)), /digest/);
  fs.realpathSync = p => p + ".redirected";
  assert.throws(() => verify(), /regular file/);
});
test("no mode exception outside the inventory or for a mismatched backup or IPK", () => {
  const {pkg, files, verify, old} = fixture();
  old.mode = 0o666;
  assert.throws(() => verify(), /backup/);
  old.mode = 0o777;
  old.size++;
  assert.throws(() => verify(), /backup/);
  old.size--;
  pkg.uiMeta[files[0]].mode = 0o777;
  assert.throws(() => verify(), /archive metadata/);
  pkg.uiMeta[files[0]].mode = 0o644;
  pkg.ui["../data/state.json"] = pkg.ui[files[0]];
  assert.throws(() => verify(), /manifest size/);
  delete pkg.ui[files[0]];
  assert.throws(() => verify(), /archive metadata/);
});
