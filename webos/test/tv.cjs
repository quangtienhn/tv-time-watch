"use strict";
// Run the actual watcher, Luna protocol, controller and file store. Only time,
// supervisor liveness and the subprocesses behind luna-send are virtual.
const {EventEmitter} = require("node:events"), {PassThrough} = require("node:stream");
const {luna, APP} = require("../src/luna.cjs"), {watch} = require("../src/watch.cjs");
const {controller} = require("../src/api.cjs");
const {at, disk, HOME, YT, assert} = require("./helpers.cjs");

async function simulation(settings, options = {}) {
  const {db, dir} = options.storage || disk(settings, options.pin);
  const timers = new Set(), children = new Set(), readers = {}, logs = [], exits = [], calls = [], actions = [];
  let ms = options.ms || 0, pid = 0, suspended = 0, owner = true, peak = 0;
  const tv = {front: HOME, resident: false, apps:[], active: true, ...options.tv};
  const clock = () => ({...at(ms), up: at(ms).up + suspended, ...options.clock});
  function later(fn, wait) { const handle = {fn, at: ms + wait}; timers.add(handle); return handle; }
  const cancel = t => timers.delete(t);
  const list = () => ({running: [HOME, APP, "other.package", ...tv.apps, ...(tv.resident ? [YT] : [])].map(id => ({id}))});
  const flush = () => new Promise(resolve => setImmediate(resolve));
  function spawn(exe, args, opts) {
    assert.equal(exe, "luna-send"); assert(!opts.shell);
    const method = args[4].split("/").pop(), params = JSON.parse(args[5]), stream = !!params.subscribe;
    calls.push(method);
    const child = Object.assign(new EventEmitter(), {pid: ++pid, stdout: new PassThrough(), stderr: new PassThrough(), stream});
    child.power = method === "getPowerState";
    children.add(child); peak = Math.max(peak, [...children].filter(c => c.stream && !c.power).length);
    assert([...children].filter(c => c.stream && c.power).length <= 1);
    child.send = fields => {
      if (!children.has(child)) return;
      const json = JSON.stringify({returnValue: true, ...fields}, null, 2) + "\n";
      child.stdout.write(json.slice(0, 5)); child.stdout.write(json.slice(5));
    };
    child.exit = () => { if (children.delete(child)) { child.stdout.end(); child.emit("close", 0); } };
    child.kill = () => queueMicrotask(child.exit);
    const payload = {
      getAppLifeEvents: {}, getForegroundAppInfo: {appId: tv.front}, running: list(),
      getPowerState: {state: stream && tv.powerAckOnly ? undefined : tv.active ? "Active" : tv.inactiveState || "Standby", returnValue: !stream || !tv.getterOnly},
      getSystemTime: {systemTimeSource: "sdp", timeValid: true, utc: Math.floor(clock().wall/1000), ...tv.time},
      getAppInfo: {appInfo:{id:params.id,systemApp:!!tv.system,lockable:true,defaultWindowType:"card",title:tv.title,...tv.metadata},returnValue:!tv.noInfo},
      getAppLoadStatus: {exist:!tv.uninstalled},
      closeByAppId: {appId: tv.wrong ? HOME : params.id, returnValue: !tv.reject}, launch: {appId: params.id, returnValue: !tv.noApp}
    }[method];
    assert(payload, "unexpected Luna method");
    if (stream) {
      readers[method] = child; assert.deepEqual(params, {subscribe: true});
      if (method === tv.missing) return child;
    } else if (["closeByAppId", "launch"].includes(method)) {
      const id = params.id;
      assert.deepEqual(params, {id});
      assert.equal(args[4], "luna://com.webos.applicationManager/" + method);
      if (!options.recovery) {
        const {state, recovered} = db.load(); assert(!recovered && !state.reserved_ms);
          if (method === "launch" && id !== APP) assert(!state.enabled || !state.locked);
        else assert(state.locked && state.enabled);
        if (method === "closeByAppId") assert(require("../src/apps.cjs").managed(state,id));
      }
      actions.push({ms, id, method});
      if (method === "closeByAppId" && tv.timeout) return child;
    } else if (method === "getAppLoadStatus") assert.deepEqual(Object.keys(params),["appId"]);
    else if (method === "getAppInfo") assert.deepEqual(Object.keys(params),["id"]);
    else assert.deepEqual(params, {});
    const reply = () => { child.send({...payload, subscribed: stream || undefined}); if (!stream) child.exit(); };
    if (method === "closeByAppId" && tv.delayReply) later(reply, tv.delayReply);
    else if (method === "getAppInfo" && tv.infoDelay) later(reply,tv.infoDelay);
    else queueMicrotask(reply);
    return child;
  }
  async function advance(duration) {
    const end = ms + duration;
    for (;;) {
      await flush();
      const task = [...timers].sort((a,b) => a.at - b.at)[0];
      if (!task || task.at > end) break;
      timers.delete(task); ms = task.at; task.fn();
    }
    ms = end;
  }
  const monitor = watch({db, clock, alive: () => owner, notify:options.notify,
    scan:options.scan || (async()=>({returnValue:true,apps:[]})),log: (event, row) => logs.push({event, ...row}),
    exit: c => exits.push(c), later, cancel, makeBus: () => luna({spawn, later, cancel})});
  const handle = controller(monitor, () => ms, options.pairing);
  const event = (event, appId = YT) => readers.getAppLifeEvents.send({event, appId});
  const front = (id = YT) => { tv.front = id; readers.getForegroundAppInfo.send({appId: id}); };
  const running = (on = true) => { tv.resident = on; readers.running.send(list()); };
  const residents = ids => { tv.apps = ids.filter(id => id !== YT); running(ids.includes(YT)); };
  const open = () => { event("launch"); running(); front(); };
  const finish = () => { event("stop"); running(false); front(); front(""); front(HOME); };
  const change = (op, value) => monitor.command({op, value, version: monitor.status().version});
  async function stop(code = 0) {
    monitor.stop(); await advance(3000); assert.deepEqual(exits, [code]);
    assert.equal(children.size, 0); assert.equal(timers.size, 0); assert(peak <= 3);
    assert(!JSON.stringify(logs).includes("other.package"));
  }
  await flush();
  return {monitor, handle, tv, dir, db, logs, calls, actions, readers, clock, advance, event, front, running, residents, open, finish,
    change, stop, status: monitor.status, suspend: () => { suspended += 3600000; }, loseParent: () => { owner = false; }};
}
module.exports = {simulation};
