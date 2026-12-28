"use strict";
const path = require("path");
const {store} = require("./storage.cjs");
const {root, data, deviceClock} = require("./device.cjs");
const {verifier} = require("./pin.cjs");
const {publicState} = require("./quota.cjs");

function hidden(label) {
  const input = process.stdin;
  if (!input.isTTY) throw Error("tty");
  process.stdout.write(label);
  return new Promise((resolve, reject) => {
    let text = "";
    function finish(abort) {
      input.off("data", collect); input.setRawMode(false); input.pause(); process.stdout.write("\n");
      if (abort) reject(Error("cancelled")); else resolve(text);
    }
    function collect(chunk) {
      for (const c of chunk.toString()) {
        if (c === "\x03" || c === "\x04") return finish(true);
        if (c === "\r" || c === "\n") return finish(false);
        if (c === "\b" || c === "\x7f") text = text.slice(0,-1);
        else if (/\d/.test(c) && text.length < 7) text += c;
      }
    }
    input.setRawMode(true); input.on("data", collect); input.resume();
  });
}
async function main() {
  root();
  const db = store(data), [op, ...args] = process.argv.slice(2);
  if (op === "status" && !args.length) {
    const {state, recovered} = db.load();
    console.log(JSON.stringify({...publicState(state), stopped: db.stopped(), recovered, reserved_ms: state.reserved_ms}));
    return;
  }
  if (args.pop() !== "--confirm") throw Error("confirmation");
  if (op === "init" && args.length === 1) {
    const pin = await hidden("Parent PIN (6 digits): ");
    if (pin !== await hidden("Repeat PIN: ")) throw Error("mismatch");
    const value = await verifier(pin);
    db.init(deviceClock()(), args[0], value);
  } else if (["backup", "restore"].includes(op) && args.length === 1) {
    db[op](path.resolve(args[0]));
  } else if (["stop", "resume"].includes(op) && args.length === 0) db[op]();
  else throw Error("arguments");
  console.log("OK: " + op);
}
main().catch(() => { console.error("TV Time Watch: check arguments, lock, data, date and confirmation."); process.exitCode = 1; });
