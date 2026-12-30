"use strict";
// Only for the Python HA test. All sockets use loopback and an ephemeral port.
const {once} = require("node:events"), readline = require("node:readline"), net = require("node:net");
const {server,tlsConfig} = require("../src/api.cjs"), {simulation} = require("./tv.cjs");
async function main() {
  let a = await simulation(), current, port = 0;
  const sockets = new Set();
  async function close() {
    for (const s of sockets) s.destroy();
    if (current) await new Promise(resolve => current.close(resolve));
    current = null;
  }
  try {
    for await (const line of readline.createInterface({input:process.stdin})) {
      const {op, pin, value} = JSON.parse(line); let answer;
      if (op === "verify") {
        const result = await a.handle("tv","/login",{pin});
        await a.handle("tv","/logout",{},result.access); answer = !!result.access;
      } else if (op === "image") {
        const id=a.monitor.wallpaper();
        if (!id) answer=null;
        else {
          const [format]=await require("../src/wallpaper.cjs").read(a.dir,id);
          const raw=require("fs").readFileSync(require("path").join(a.dir,"wallpaper-"+id));
          answer={format,clean:!raw.includes("private-tag")};
        }
      } else if (op === "view") {
        a.open(); await a.advance(2500); a.front("other.package"); answer = a.status().used_seconds_today;
      } else if (op === "player") {
        a.residents(["org.example.player"]); a.front("org.example.player"); await a.advance(2000);
        answer = a.status().tracking;
      } else if (op === "configure") {
        a.change("configure",value);answer=a.status().version;
      } else if (op === "unknown") {
        a.front(""); await a.advance(1000); answer = a.status().ready;
      } else if (op === "screenSaver" || op === "wake") {
        // No remote or lifecycle event. Advance past the idle check or retry.
        a.tv.active = op === "wake";
        a.tv.inactiveState = "Screen Saver";
        await a.advance(a.tv.active ? 65000 : 300000);
        answer = a.status().ready;
      } else {
        await close();
        if (op === "restart") {
          const storage = {db:a.db, dir:a.dir}, ms = a.clock().ms + 3000;
          await a.stop(); a = await simulation(undefined, {storage, ms});
        }
        if (op !== "offline") {
          current = op === "timeout" ? net.createServer() : server(a.handle,a.dir,tlsConfig(process.argv[2]));
          if (op === "stall") {
            // Complete mTLS and accept /status, but never send HTTP headers.
            current.removeAllListeners("request"); current.on("request",()=>{});
          }
          current.on("connection", s => { sockets.add(s); s.on("close",()=>sockets.delete(s)); });
          current.listen(port,"127.0.0.1"); await once(current,"listening"); port = current.address().port;
        }
        answer = port;
      }
      console.log(JSON.stringify(answer));
    }
  } finally { await close(); await a.stop(); }
}
main().catch(() => { console.error("Test bridge failure"); process.exitCode=1; });
