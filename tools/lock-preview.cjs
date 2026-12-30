"use strict";
// Local-only visual fixture. No TV, HA credentials, filesystem state or commands.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const root=path.resolve(__dirname,".."), allowed=new Set(["index.html","screen.css","screen.js","mountains.svg","night.svg","ocean.svg"]);
let scenario="manual",message="Đã đến giờ nghỉ rồi con nhé! Hãy cùng cả nhà làm điều gì thật vui.",theme="mountains",degraded=false;
const server=http.createServer((req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(req.headers.host!=="127.0.0.1:17831"){res.writeHead(403);return res.end();}
  const url=new URL(req.url,"http://127.0.0.1:17831");
  if(url.pathname==="/fixture") {
    scenario=url.searchParams.get("reason")||"manual";message=url.searchParams.get("message")||message;
    theme=url.searchParams.get("theme")||"mountains";degraded=url.searchParams.get("degraded")==="1";
    res.setHeader("Content-Type","application/json");return res.end("{}");
  }
  if(url.pathname==="/status") {
    res.setHeader("Content-Type","application/json");return res.end(JSON.stringify({protocol:3,version:7,instance:"a".repeat(24),enabled:true,
      locked:true,lock_reason:scenario,degraded,ready:true,calendar:true,paired:true,last_app:"YouTube",message,background:theme,
      sleep_end:"07:00",show_remaining:true,session_remaining_seconds:120,remaining_seconds:2400}));
  }
  if(url.pathname==="/wallpaper") {res.setHeader("Content-Type","image/svg+xml");return res.end(fs.readFileSync(path.join(root,"webos/tv/ocean.svg")));}
  if(url.pathname==="/") {
    res.setHeader("Content-Type","text/html; charset=utf-8");
    return res.end('<!doctype html><meta charset="utf-8"><title>TV lock screen comparison</title><style>body{margin:0;background:#101729}iframe{border:0;display:block;width:1280px;height:720px}</style><iframe id="tv" src="/after/index.html"></iframe>');
  }
  const [,version,file]=url.pathname.split("/");
  if(!["before","after"].includes(version)||!allowed.has(file)){res.writeHead(404);return res.end();}
  const data=version==="before"?cp.execFileSync("git",["show","e81b3a3:webos/tv/"+file],{cwd:root}):fs.readFileSync(path.join(root,"webos/tv",file));
  res.setHeader("Content-Type",({html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css",svg:"image/svg+xml"})[file.split(".").pop()]);res.end(data);
});
server.listen(17831,"127.0.0.1",()=>console.log("http://127.0.0.1:17831/"));
setTimeout(()=>{server.close();server.closeAllConnections();},1200000).unref();
