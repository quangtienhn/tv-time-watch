"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const {check, paths, ports} = require("../../tools/check-clean-tv.cjs");
const firmware = "10.3.2-33";
function fixture({present, port, state="0A", table="/proc/net/tcp", reason="ENOENT"} = {}) {
  return {
    lstatSync(path) {
      if (!paths.includes(path)) return {isDirectory:()=>true};
      if (path === present) return {isDirectory:()=>false};
      throw Object.assign(Error(reason),{code:reason});
    },
    realpathSync:path=>path,
    readFileSync:p=>"sl local_address rem_address st\n" + (p === table && port ?
      ` 0: 0100007F:${port.toString(16)} 00000000:0000 ${state}\n` : "")
  };
}
test("clean install gate refuses unsupported firmware and unreadable paths",()=>{
  assert.throws(()=>check(fixture(),"other"),/firmware/);
  assert.throws(()=>check(fixture({reason:"EACCES"}),firmware),/EACCES/);
});
test("clean install gate requires removal of each old or duplicate app, service and hook",()=>{
  assert.equal(paths.length,10);
  for (const present of paths) assert.throws(()=>check(fixture({present}),firmware),/existing installation/);
  check(fixture(),firmware);
});
test("clean install gate blocks both port sets, ignores unrelated listeners and closed sessions",()=>{
  assert.equal(ports.size,6);
  for (const table of ["/proc/net/tcp", "/proc/net/tcp6"]) for (const port of ports) {
    assert.throws(()=>check(fixture({table,port}),firmware),/busy/);
    check(fixture({table,port,state:"06"}),firmware);
  }
  check(fixture({port:8080}),firmware);
});
