"use strict";
// Exercise the real TV network, approval and persistence paths, but route
// every listener to an ephemeral loopback port and use a simulated TV clock.
const {once} = require("node:events"), readline = require("node:readline"), crypto = require("node:crypto");
const {simulation} = require("./tv.cjs"), {assert} = require("./helpers.cjs");
const {controller, server} = require("../src/api.cjs"), {network} = require("../src/pairing.cjs");
const {verifier} = require("../src/pin.cjs");

async function main() {
  const pin = String(crypto.randomInt(1000000)).padStart(6, "0"), host = "192.168.50.42";
  const simulated = await simulation({enabled:true}, {pin:await verifier(pin)});
  const ports = {}, events = [], localPorts = {};
  let handle, pairing, access;
  const options = {
    addresses: () => [host],
    remoteAddress: () => host,
    async listen(socket, port, address) {
      assert.equal(address, host);
      // Reuse the same ephemeral port when switching from discovery to TLS.
      socket.listen(localPorts[port] || 0, "127.0.0.1"); await once(socket,"listening");
      localPorts[port] = socket.address().port;
      ports[port] = socket;
      socket.once("close", () => { if (ports[port] === socket) delete ports[port]; });
    }
  };
  async function restart() {
    pairing?.stop();
    pairing = network(simulated.dir, name => events.push(name), server, options);
    handle = controller(simulated.monitor, undefined, pairing);
    await pairing.start(handle);
    access = (await handle("tv", "/login", {pin})).access;
  }
  try {
    await restart();
    for await (const line of readline.createInterface({input:process.stdin})) {
      const {op, code} = JSON.parse(line);
      if (op === "restart") await restart();
      const body = op === "approve" ? {op, code} : {op:op === "restart" ? "state" : op};
      const state = await handle("tv", "/pairing", body, access);
      assert(events.every(name => ["ha_paired", "ha_available"].includes(name)));
      assert.equal(simulated.status().extra_seconds, 0);
      assert.equal(simulated.status().enabled, true);
      const bound = Object.fromEntries(Object.keys(ports).filter(port => ports[port].listening).map(port => [port, localPorts[port]]));
      console.log(JSON.stringify({ports:bound, state}));
    }
  } finally { pairing?.stop(); await simulated.stop(); }
}
main().catch(() => { console.error("TV pairing fixture failed"); process.exitCode=1; });
