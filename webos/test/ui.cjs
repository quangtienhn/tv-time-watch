"use strict";
// Single-use local browser fixture; no real TV, HA instance or credentials.
const {server} = require("../src/api.cjs"), {simulation} = require("./tv.cjs");
const fs = require("node:fs"), path = require("node:path");
const host = "127.0.0.1:17831", origin = "http://" + host;
const assets = new Map([...["screen.css","screen.js","index.html","mountains.svg","night.svg","ocean.svg"]
  .map(name => ["/"+name,"../tv/"+name]), ["/","ui.html"], ["/ui.js","ui.js"],
  ["/panel.js","../../custom_components/tv_time_watch/panel.js"]]);
const mime = {html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml"};
async function main() {
  // No LAN listener in the UI fixture. The actual wire exchange is exercised
  // separately in ha_pairing.py with temporary loopback sockets.
  let phase = "closed";
  const comparison = "ABCD EF01 2345 6789 ABCD EF01 2345 6789";
  const pairing = {
    cancel() { phase = "closed"; },
    action({op, code}) {
      if (op === "start") phase = "waiting";
      if (op === "cancel") phase = "closed";
      if (op === "state" && phase === "waiting") phase = "compare";
      if (op === "approve" && code === comparison && phase === "compare") phase = "approved";
      if (op === "state" && phase === "approved") phase = "done";
      return {phase, seconds:75, ip:"192.168.50.42", code:phase === "compare" ? comparison : undefined};
    }
  };
  const a = await simulation({enabled:true,session_limit_seconds:120,daily_quota_seconds:3600}, {pairing});
  const {APP} = require("../src/apps.cjs"), player = "org.example.player";
  a.open(); await a.advance(120000); a.finish(); await a.advance(1000); a.front(APP);
  let offline = false;
  const srv = server(a.handle,a.dir), tv = srv.listeners("request")[0];
  srv.off("request",tv);
  const stop = async () => { srv.close(); srv.closeAllConnections(); await a.stop(); };
  const timer = setTimeout(stop,600000); timer.unref();
  srv.on("request",async (req,res) => {
    const reply = (code, obj) => { res.writeHead(code,{"Content-Type":"application/json"}); res.end(JSON.stringify(obj)); };
    res.setHeader("Cache-Control","no-store");
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin) ||
        (req.method === "POST" && req.headers.origin !== origin)) return reply(403,{});
    try {
      if (assets.has(req.url)) {
        const file = assets.get(req.url);
        res.setHeader("Content-Type",mime[file.split(".").pop()]+"; charset=utf-8");
        return res.end(fs.readFileSync(path.join(__dirname,file)));
      }
      if (req.url === "/test" && req.method === "POST") {
        let text = ""; for await(const chunk of req) { text += chunk; if(text.length>4096) throw Error(); }
        const {op,body} = JSON.parse(text);
        if (op === "end") { res.once("finish",stop); return reply(200,{}); }
        if (op === "offline" || op === "online") offline = op === "offline";
        else if (op === "tick") await a.advance(1000);
        else if (op === "player") { a.residents([player]); a.front(player); }
        else if (op === "screen") a.front(APP);
        else if (op === "failLaunch") a.tv.noApp = true;
        else if (op === "launches") return reply(200,a.actions.filter(r=>r.method==="launch" && r.id!==APP).map(r=>r.id));
        else if (op === "setup") a.change("reset_pin",body);
        else if (op === "wallpaper") {
          const st = await a.handle("ha", "/status");
          return reply(200, await a.handle("ha", "/wallpaper",
            {instance: st.instance, version: st.version,
             bytes: body.remove ? Buffer.alloc(0) : Buffer.from(body.bytes)}, null, a.dir, () => true));
        } else if (op === "GET" || op === "POST") {
          if (offline) return reply(503,{});
          return reply(200,await a.handle("ha",op === "GET" ? "/status" : "/command",body));
        } else throw Error();
        return reply(200,{});
      }
      if (offline) return reply(503,{error:"unavailable"});
      // Stand in for the packaged app's origin only inside this local test.
      if (req.headers.origin === origin) req.headers.origin = "null";
      return tv(req,res);
    } catch { reply(400,{error:"fixture"}); }
  });
  srv.listen(17831,"127.0.0.1",()=>console.log(origin));
}
main().catch(()=>{ console.error("Local UI fixture failed"); process.exitCode=1; });
