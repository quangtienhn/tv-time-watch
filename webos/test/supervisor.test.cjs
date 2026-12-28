"use strict";
const test = require("node:test"), path = require("node:path"), fs = require("node:fs");
const {execFileSync, spawnSync} = require("node:child_process");
const {assert, scratch} = require("./helpers.cjs");
const root = path.resolve(__dirname,".."), temp = scratch("supervisor");
const win = process.platform === "win32";
const sh = win ? path.resolve(execFileSync("git",["--exec-path"],{encoding:"utf8"}).trim(),"../../../usr/bin/dash.exe") : "/bin/sh";
const options = {cwd:root, encoding:"utf8", timeout:8000, env:{...process.env,HOME:temp,TMP:temp,TEMP:temp,TMPDIR:temp,XDG_CACHE_HOME:temp}};
test("POSIX syntax, LF and exclusive parent operations", () => {
  for(const file of ["parent.sh","supervise.sh","backoff.sh"]) {
    const src = path.join(root,"src",file); assert(!fs.readFileSync(src).includes(13));
    execFileSync(sh,["-n","src/"+file],options);
  }
  assert.match(fs.readFileSync(path.join(root,"src/parent.sh"),"utf8"),/init\|resume\|backup\|restore\)[\s\S]*flock -n 9/);
});
test("TV Time Watch boot hook requires matching monitor, app and provisioned data with no STOP", () => {
  const file = "70-tv-time-watch.sh", text = fs.readFileSync(path.join(root,file),"utf8");
  execFileSync(sh,["-n",file],options);
  assert(!text.includes("\r"));
  assert.match(text,/data\/provisioned[\s\S]+data\/STOP[\s\S]+@MANIFEST_SHA256@[\s\S]+sha256sum -c SHA256SUMS[\s\S]+UI.SHA256SUMS[\s\S]+data\/STOP[\s\S]+exec \/bin\/sh src\/supervise.sh/);
  assert.equal(text.match(/exec \/bin\/sh/g).length,1);
});
test("supervisor denies duplicate before starting worker, real file contention", () => {
  const src = fs.readFileSync(path.join(root,"src/supervise.sh"),"utf8");
  const gate = src.slice(src.indexOf("exec 9>>"),src.indexOf(". ./backoff.sh"));
  assert.match(gate,/flock -n 9 \|\| exit 75/);
  fs.mkdirSync(path.join(temp,"data")); fs.mkdirSync(path.join(temp,"src"));
  // Git for Windows ships MSYS Perl with flock but no flock executable. Use
  // the same non-blocking operation on the inherited descriptor for this gate.
  const bridge = win ? `flock() { /usr/bin/perl -e 'open(my $fh, ">&=9") or die; exit(flock($fh, 6) ? 0 : 1)'; }\n` : "";
  for (const busy of [false,true]) {
    const cmd = bridge + gate + "echo started";
    // Keep the first owner alive until the second shell has actually exited.
    const [exe,...args] = !busy ? [sh,"-c",cmd] : win ? [path.join(path.dirname(sh),"perl.exe"),"-e",
      'open(my $lock, ">>", "../data/monitor.lock") or die; flock($lock, 6) or die; system("/usr/bin/dash", "-c", $ARGV[0]); exit($? >> 8)',cmd]
      : ["flock","-n","../data/monitor.lock",sh,"-c",cmd];
    const r = spawnSync(exe,args,{...options,cwd:path.join(temp,"src")});
    assert.equal(r.status,busy?75:0,r.stderr); assert.equal(r.stdout.trim(),busy?"":"started");
  }
});
for(const [name,worker,sleep,result] of [
  ["failure cap","return 1","echo $1","2 5 15 60 code=70 runs=5"],
  ["preflight","return 78","echo $1","code=78 runs=1"],
  ["stop in backoff","return 1","stop=1","code=0 runs=1"],
  ["recovery after crash","if [ $n = 2 ]; then return 0; fi; return 1","echo $1","2 code=0 runs=2"],
  ["healthy window resets failures","if [ $n = 2 ]; then t=301; fi; if [ $n = 4 ]; then return 0; fi; return 1","echo $1","2 2 5 code=0 runs=4"]
]) test("real backoff script with simulated worker: "+name, () => {
  const out=execFileSync(sh,["-c",`. ./src/backoff.sh
    n=0; t=0; stop=0
    stopped() { [ "$stop" = 1 ]; }
    uptime_seconds() { echo "$t"; }
    pause() { ${sleep}; }
    run_worker() { n=$((n+1)); ${worker}; }
    watchdog
    echo code=$? runs=$n`],options);
  assert.equal(out.trim().replace(/\r?\n/g," "),result);
});
