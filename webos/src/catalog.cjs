"use strict";
const {execFile}=require("child_process");
const {eligible}=require("./apps.cjs");
const fields=["id","title","type","systemApp","visible","lockable","defaultWindowType","icon"];
const bad=/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u;
function project(reply) {
  if(reply?.returnValue!==true || reply.errorCode!=null || !Array.isArray(reply.apps) || reply.apps.length>512)
    throw Error("invalid_catalog");
  const ids=new Set(),duplicates=new Set(),items=[];
  for(const app of reply.apps){
    if(!eligible(app?.id))continue;
    if(ids.has(app.id))duplicates.add(app.id);
    ids.add(app.id);
    if(app.systemApp!==false || app.visible===false || app.lockable===false ||
      (app.defaultWindowType && app.defaultWindowType!=="card"))continue;
    const title=typeof app.title==="string" ? app.title.trim() : "";
    const name=title && title.length<=80 && !bad.test(title)?title:null;
    const selectable=!!name && app.defaultWindowType==="card" && app.visible===true && app.lockable===true &&
      ["web","native","qml"].includes(app.type);
    items.push({id:app.id,title:name,selectable,hasIcon:typeof app.icon==="string" &&
      /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.png$/i.test(app.icon)});
  }
  const rows=items.filter(a=>!duplicates.has(a.id)).sort((a,b)=>a.id.localeCompare(b.id));
  const selected=[];let bytes=192;
  for(const row of rows){
    bytes+=Buffer.byteLength(JSON.stringify(row))+1;
    if(selected.length>=128 || bytes>32768)break;
    selected.push(row);
  }
  return {items:selected,truncated:selected.length!==rows.length};
}
function query(signal) {
  return new Promise((resolve,reject)=>{
    execFile("luna-send",["-n","1","-w","1500","luna://com.webos.applicationManager/listApps",
      JSON.stringify({properties:fields})],{signal,timeout:2000,maxBuffer:262144},(error,out,err)=>{
      if(error || err)return reject(Error("unavailable"));
      try {resolve(JSON.parse(out));}catch{reject(Error("invalid_catalog"));}
    });
  });
}
function catalog(scan=query, clock=()=>Number(process.hrtime.bigint()/1000000n)) {
  let cached,at=0,pending,controller,retry=0;
  function clear(){controller?.abort();controller=pending=cached=null;retry=0;}
  async function read(){
    const ageMs=clock()-at;
    if(cached && ageMs>=0 && ageMs<60000)return {...cached,ageMs,cached:true};
    if(pending)return pending;
    if(clock()<retry)throw Error("cooldown");
    const owner=controller=new AbortController();
    pending=Promise.resolve().then(()=>scan(owner.signal)).then(reply=>{
      if(owner!==controller)throw Error("unavailable");
      cached=project(reply);at=clock();
      return {...cached,ageMs:0,cached:false};
    }).catch(e=>{
      if(owner===controller)retry=clock()+10000;
      throw Error(e.message==="invalid_catalog"?e.message:"unavailable");
    }).finally(()=>{if(controller===owner)pending=controller=null;});
    return pending;
  }
  return {read,clear};
}
module.exports={catalog,project};
