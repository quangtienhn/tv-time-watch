"""Read-only LG idle evidence via an existing SSH identity. Never contacts HAOS.

No file is written on the TV; no remote key, launch, PIN login or policy command
is sent. The unauthenticated loopback /status is a reduced screen snapshot, NOT
the full HA mTLS policy response. Missing fields must not be interpreted as null.
stdout contains only public fields, not credentials or the ledger. Use --host
<TV-IP> --samples 31 --interval 20 for ten minutes of passive observation.
"""

import argparse
import os
import subprocess
from ipaddress import IPv4Address
from pathlib import Path

PROGRAM = r'''
"use strict";
const fs=require("fs"),http=require("http");
const sampleCount=__SAMPLES__,interval=__INTERVAL__;
const path="/tmp/tv-time-watch/";
const keys=["protocol","version","instance","ready","calendar","degraded","enabled","locked",
  "tracking","paired","foreground","lock_reason","daily_quota_seconds","session_limit_seconds",
  "used_seconds_today","session_used_seconds","session_remaining_seconds","remaining_seconds"];
function health(){
  try {const x=JSON.parse(fs.readFileSync(path+"health.json","utf8"));
    return {...x,ageMs:Number(process.hrtime.bigint()/1000000n)-x.ms,
      alive:fs.existsSync("/proc/"+x.pid),parentAlive:fs.existsSync("/proc/"+x.supervisor)};
  }catch(e){return {error:e.code||"invalid"};}
}
function events(){
  try {return fs.readFileSync(path+"monitor.jsonl","utf8").trim().split("\n").flatMap(s=>{
    try {const x=JSON.parse(s);return ["disconnected","screen_wake","start","stopping"].includes(x.event)?
      [Object.fromEntries(["utc","event","reason","delay"].filter(k=>k in x).map(k=>[k,x[k]]))]:[];
    }catch{return [];}}).slice(-3);
  }catch{return [];}
}
function status(){return new Promise(resolve=>{
  const start=Date.now();
  const req=http.get({host:"127.0.0.1",port:17831,path:"/status",timeout:3000},res=>{
    let raw="";res.on("data",b=>{raw+=b;if(raw.length>8192)res.destroy();});
    res.on("error",()=>resolve({error:"response"}));
    res.on("end",()=>{try {const x=JSON.parse(raw);resolve({http:res.statusCode,latencyMs:Date.now()-start,
      state:Object.fromEntries(keys.filter(k=>k in x).map(k=>[k,x[k]]))});}catch{resolve({error:"invalid"});}});
  });
  const timer=setTimeout(()=>req.destroy(Error("deadline")),4500);
  req.on("close",()=>clearTimeout(timer));
  req.on("error",e=>resolve({error:e.code||e.message}));
});}
(async()=>{for(let i=0;i<sampleCount;i++){
  console.log(JSON.stringify({sample:i,utc:new Date().toISOString(),api:await status(),health:health(),events:events()}));
  if(i+1<sampleCount)await new Promise(resolve=>setTimeout(resolve,interval*1000));
}})().catch(()=>{console.error("Read-only observation failed");process.exitCode=1;});
'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True, help="Existing authorized TV IPv4 address")
    parser.add_argument("--samples", type=int, default=1)
    parser.add_argument("--interval", type=int, default=20)
    args = parser.parse_args()
    if not 1 <= args.samples <= 31 or not 10 <= args.interval <= 60:
        parser.error("samples 1-31, interval 10-60 seconds")
    try:
        host = str(IPv4Address(args.host))
    except ValueError:
        parser.error("host must be an IPv4 address")
    identity = os.environ.get("GUARD_TV_IDENTITY") or str(Path.home() / ".ssh/webos_root_ed25519")
    if not Path(identity).is_file():
        raise SystemExit("Existing TV SSH identity is missing; no credentials generated")
    program = PROGRAM.replace("__SAMPLES__", str(args.samples)).replace("__INTERVAL__", str(args.interval))
    command = ["ssh.exe", "-T", "-F", "none", "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
               "-o", "StrictHostKeyChecking=yes", "-o", "UpdateHostKeys=no", "-o", "ConnectTimeout=6",
               "-o", "ConnectionAttempts=1", "-o", "ServerAliveInterval=4", "-o", "ServerAliveCountMax=2",
               "-i", identity, "root@" + host, "exec /usr/bin/node -"]
    result = subprocess.run(command, check=False, input=program.encode(), capture_output=True,
                            timeout=(args.samples - 1) * args.interval + args.samples * 5 + 20)
    print(result.stdout.decode("utf8"), end="")
    if result.returncode:
        raise SystemExit("Read-only SSH observation failed; nothing replayed")


if __name__ == "__main__":
    main()
