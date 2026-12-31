"use strict";
const tv = document.querySelector("iframe"), panel = document.querySelector("tv-time-watch-panel");
const resize = () => { tv.style.transform = `scale(${tv.parentElement.clientWidth/tv.width})`; };
window.addEventListener("resize",resize);
async function fixture(op,body) {
  const r = await fetch("/test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,body})});
  if (!r.ok) throw Error("fixture " + op); return r.json();
}
const checks = [];
function check(label,ok) {
  if (!ok) throw Error(label);
  checks.push(label); document.querySelector("#details").textContent = checks.join("\n");
}
async function wait(label,fn) {
  const end = performance.now()+5000;
  while (!fn()) {
    if (performance.now()>end) throw Error(label);
    await new Promise(r=>setTimeout(r,20));
  }
  check(label,true);
}
async function run() {
  const pin = String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
  const next = String((Number(pin)+1)%1000000).padStart(6,"0");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hex = a => Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,"0")).join("");
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(pin),"PBKDF2",false,["deriveBits"]);
  const digest = await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},key,256);
  await fixture("setup",{salt:hex(salt),digest:hex(digest)});
  resize(); tv.src = "/index.html"; await new Promise(r=>{tv.onload=r;});
  const d = tv.contentDocument, $ = id=>d.getElementById(id);
  const press = keyCode => d.activeElement.dispatchEvent(new tv.contentWindow.KeyboardEvent("keydown",{keyCode,bubbles:true,cancelable:true}));
  const enter = text => { for (const n of text) press(48+Number(n)); press(13); };
  const action = name => [...$("actions").children].find(b=>b.textContent===name).click();
  const checkFocus = label => {
    const seen = new Set([d.activeElement]);
    for (const el of seen) for (const n of [37,38,39,40]) {el.focus();press(n);seen.add(d.activeElement);}
    const visible = [...d.querySelectorAll("button,input")].filter(e=>e.offsetWidth);
    check(label+" ("+seen.size+"/"+visible.length+")",visible.every(el=>seen.has(el)));
  };
  const fits = label => check(label,[...d.querySelectorAll("button,input,header,footer,main")].every(el=>{
    const r=el.getBoundingClientRect(); return r.left>=-1 && r.top>=-1 && r.bottom<=Number(tv.height)+1 && r.right<=Number(tv.width)+1;
  }));
  const locked = reason => $("title").hidden && $("badge").textContent==="Đang khóa" &&
    $("reason").textContent===reason && $("message").tagName==="H1" && !!$("message").textContent;
  await wait("Session lock",()=>locked("ĐÃ HẾT GIỜ CỦA PHIÊN NÀY"));
  check("TV branding",d.title==="TV Time Watch" && d.querySelector(".brand").textContent==="TV Time Watch");
  check("Two clocks",$("session").textContent==="00:00" && $("daily").textContent==="58:00");
  check("No Home shortcut, last app and HA status",!$("home") && $("context").textContent.includes("YouTube") && $("context").textContent.includes("Home Assistant"));
  fits("1920×1080 PIN"); checkFocus("D-pad gate"); $("keypad").firstChild.focus();
  press(39); press(13); check("Keypad OK",$("dots").querySelectorAll(".filled").length===1); press(8);
  enter(next); await wait("Incorrect PIN",()=>$("notice").textContent.includes("không đúng"));
  await fixture("tick"); enter(pin); await wait("Parent login",()=>!$("admin").hidden);
  fits("1920×1080 settings"); checkFocus("D-pad settings");
  $("pair").focus(); press(13);
  await wait("Pairing opens with Cancel selected",()=>!$("pairing").hidden && d.activeElement === $("cancelPair"));
  fits("1920×1080 pairing");
  await wait("All eight groups on TV",()=>$("pairCode").textContent.split(/\s+/).length === 8);
  checkFocus("D-pad pairing"); $("cancelPair").focus(); press(13);
  await wait("Cancel hides the code",()=>!$("admin").hidden && !$("pairCode").textContent);
  tv.width=1280;tv.height=720;resize();await new Promise(requestAnimationFrame);fits("1280×720 settings");
  $("pair").focus(); press(13);
  await wait("Compare before approval",()=>!$("approvePair").hidden && !$("pairing").hidden && $("pairCode").textContent);
  fits("1280×720 pairing"); press(39); press(13);
  await wait("TV asks for final HA confirmation",()=>$("pairTitle").textContent==="Xác nhận trên HA" && !$("pairCode").textContent);
  check("Pairing branding",$("pairHelp").textContent.includes("TV Time Watch"));
  await wait("Confirmation signs out",()=>!$("gate").hidden && $("notice").textContent.includes("Đã ghép"));
  enter(pin); await wait("Parent returns after pairing",()=>!$("admin").hidden);
  const rows = $("settings").children;
  for(const i of [0,1,2,3,4,5]) rows[i].lastChild.click();
  for(const i of [1,2]) {
    $("pages").children[i].focus();press(13);checkFocus("D-pad settings page "+i);fits("1280×720 page "+i);
    rows[0].lastChild.click(); rows[1].lastChild.click();
    if(i===1)rows[2].lastChild.click();
  }
  $("pages").firstChild.click();
  $("text").value="Nghỉ một lát nhé!"; $("save").click();
  await wait("Settings saved",()=>$("feedback").textContent.includes("Đã lưu"));
  const state = await fixture("GET");
  check("Schedule, bonus and session gap",state.session_limit_weekday_seconds===180 && state.daily_quota_weekday_seconds===3660 &&
    state.session_gap_minutes===6 && state.bonus_options[0]===6 && state.bonus_options[1]===11);
  check("TV policy, message, wallpaper and hidden time",state.message===$("text").value && state.background==="ocean" &&
    !state.show_remaining && state.reset_minute===15 && state.session_limit_seconds===180 && state.daily_quota_seconds===3660 && state.extra_step_seconds===660);
  action("Tạm tắt quản lý"); await wait("TV disable",()=>$("badge").textContent==="Đã tạm tắt");
  action("Bật quản lý"); await wait("TV enable",()=>$("badge").textContent==="Đang quản lý");
  action("Khóa ứng dụng"); await wait("TV manual lock revokes token",()=>$("admin").hidden && locked("KHÓA THỦ CÔNG"));
  enter(pin);await wait("Fresh PIN for locked TV",()=>!$("admin").hidden);
  $("changePin").click(); enter(next); enter(next); await wait("PIN changed",()=>$("notice").textContent.includes("Đã đổi"));
  await wait("Customized lock screen",()=>$("message").textContent===state.message && $("meters").hidden && $("landscape").style.backgroundImage.includes("ocean.svg"));
  enter(next); await wait("New PIN",()=>!$("admin").hidden); press(461); check("Back signs out",$("admin").hidden);
  await fixture("offline"); d.dispatchEvent(new Event("visibilitychange")); await wait("Offline screen",()=>$("badge").textContent==="Mất kết nối");
  await fixture("online"); d.dispatchEvent(new Event("visibilitychange")); await wait("Reconnect",()=>$("badge").textContent==="Đang khóa");
  panel.hass={user:{id:"local-test",is_admin:true},themes:{darkMode:true},callApi:async(op,name,body)=>({...await fixture(op,body),
    ha_monitor:{state:"connected",reason:"validated_response",checked_at:new Date().toISOString(),age_ms:0,valid_for_ms:20000},
    ha_tv:{power:"on",source:"binary_sensor.fixture_tv_power",updated_at:new Date().toISOString(),evidence:"configured_power_sensor",reason:null}}),
    fetchWithAuth:async(url,options={})=>{
      const augment=state=>({...state,
        ha_monitor:{state:"connected",reason:"validated_response",checked_at:new Date().toISOString(),age_ms:0,valid_for_ms:20000},
        ha_tv:{power:"on",source:"binary_sensor.fixture_tv_power",updated_at:new Date().toISOString(),evidence:"configured_power_sensor",reason:null}});
      if(!url.endsWith("/wallpaper"))return {ok:true,json:async()=>augment(await fixture("GET"))};
      const remove=!options.body?.size;
      try {
        const bytes=remove?[]:[...new Uint8Array(await options.body.arrayBuffer())];
        const state=augment(await fixture("wallpaper",{bytes,remove}));
        return {ok:true,json:async()=>state};
      } catch { return {ok:false,status:400,json:async()=>({error:"invalid"})}; }
    }};
  const field = id=>panel.shadowRoot.getElementById(id);
  await wait("HA status",()=>!panel.busy && field("status").textContent==="TV đang bật" && field("detail").textContent.includes("Quản lý đang khóa"));
  field("unlock").click(); await wait("HA unlock",()=>!panel.busy && field("status").textContent==="TV đang bật" && field("detail").textContent.includes("Quản lý đang bật"));
  field("grantM").value="5"; field("grant").click(); await wait("HA grant",()=>!panel.busy && panel.state.extra_seconds===300);
  field("message").value="Chờ bố mẹ"; field("message").dispatchEvent(new Event("input"));
  await fixture("POST",{op:"lock",protocol:3,instance:panel.state.instance,version:panel.state.version}); await panel.load();
  check("HA stale edit blocked",field("save").disabled && field("message").value==="Chờ bố mẹ");
  const ask=window.confirm;window.confirm=()=>true;field("reload").click();window.confirm=ask;await wait("HA refresh",()=>!panel.busy && !field("save").disabled);
  field("limit").value=field("weekLimit").value="30";field("quota").value=field("weekQuota").value="60";field("save").click();
  await wait("HA save",()=>!panel.busy && panel.state.session_limit_seconds===1800);
  field("new").value=field("repeat").value=pin; const version=panel.state.version; await field("pin").onclick();
  check("HA PIN reset",panel.state.version===version+1 && !field("new").value && !field("repeat").value);
  enter(pin); await wait("HA PIN accepted on TV",()=>!$("admin").hidden);
  d.dispatchEvent(new Event("webOSRelaunch"));check("Relaunch signs out",$("admin").hidden);
  await fixture("offline");await panel.load();check("HA offline controls",field("grant").disabled);
  await fixture("online");await panel.load();check("HA online controls",!field("grant").disabled);
  await fixture("player"); await panel.load();
  check("HA current player",field("foreground").textContent==="org.example.player" && !field("addCurrent").hidden);
  field("addCurrent").click(); await field("saveApps").onclick();
  check("HA app selection persisted through controller",(await fixture("GET")).apps[1].track && panel.state.locked);
  await fixture("screen"); enter(pin); await wait("TV admin for unlock",()=>!$("admin").hidden);
  action("Gỡ khóa thủ công"); await wait("Unlock returns to player",()=>$("admin").hidden && $("notice").textContent.includes("Đang quay lại"));
  check("Single launch",JSON.stringify(await fixture("launches"))==='["org.example.player"]');
  await fixture("player"); await fixture("tick"); await panel.load();
  check("HA shared metering",panel.state.tracking && panel.state.used_seconds_today===121 && field("tracking").textContent==="Đang tính giờ");
  await fixture("screen"); await fixture("failLaunch"); enter(pin); await wait("Admin for new session",()=>!$("admin").hidden);
  action("Bắt đầu phiên mới"); await wait("Unsuccessful launch gives Home guidance",()=>$("admin").hidden && $("notice").textContent.includes("Nhấn Home"));
  const after=await fixture("GET");
  check("No retry and no quota refund",(await fixture("launches")).length===2 && after.used_seconds_today===121 && !after.session_used_seconds);
  await panel.load();field("uploadBox").open=true;
  const png=async(width,height,color)=>{
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    const g=canvas.getContext("2d");g.fillStyle=color;g.fillRect(0,0,width,height);
    return new File([await new Promise(r=>canvas.toBlob(r,"image/png"))],"fixture.png",{type:"image/png"});
  };
  const choose=async file=>{
    const transfer=new DataTransfer();transfer.items.add(file);
    field("photo").files=transfer.files;
    field("photo").dispatchEvent(new Event("change",{bubbles:true}));
  };
  await choose(await png(24,12,"#c0392b"));
  check("HA wallpaper staged by file choice",field("background").value==="custom" && !field("upload").disabled);
  await field("save").onclick();
  await wait("HA wallpaper saved",()=>!panel.busy && panel.state.background==="custom");
  const firstPhoto=await fixture("GET");
  check("HA wallpaper reaches Monitor",firstPhoto.background==="custom");
  await wait("TV lock screen custom wallpaper",()=>$("landscape").style.backgroundImage.includes("/wallpaper?v="+firstPhoto.version));
  await choose(await png(12,24,"#2471a3"));
  await field("upload").onclick();
  await wait("HA wallpaper replaced",()=>!panel.busy && panel.state.version>firstPhoto.version);
  const secondPhoto=await fixture("GET");
  check("Replacement wallpaper reaches Monitor",secondPhoto.background==="custom" && secondPhoto.version>firstPhoto.version);
  await wait("TV lock screen replacement wallpaper",()=>$("landscape").style.backgroundImage.includes("/wallpaper?v="+secondPhoto.version));
  await panel.load(true);
  check("Custom wallpaper survives HA reload",panel.state.background==="custom");
  await choose(new File(["bad"],"broken.png",{type:"image/png"}));
  await field("upload").onclick();
  check("Invalid wallpaper preserves confirmed image",field("note").textContent.includes("không hợp lệ") &&
    (await fixture("GET")).version===secondPhoto.version && panel.state.background==="custom");
  await panel.load(true);
  window.confirm=()=>true;await field("removePhoto").onclick();window.confirm=ask;
  await wait("HA wallpaper removed",()=>!panel.busy && panel.state.background==="mountains");
  await wait("TV lock screen default wallpaper",()=>$("landscape").style.backgroundImage.includes("mountains.svg"));
  fits("1280×720 PIN");
  await panel.load();field("sleep").value="on";field("sleepStart").value="11:00";field("sleepEnd").value="18:00";field("save").click();
  await wait("Sleep lock and reopen time",()=>locked("GIỜ NGỦ ĐẾN 18:00"));
  enter(pin);await wait("PIN during sleep",()=>!$("admin").hidden);action("Xem 2 giờ");
  await wait("Free viewing on lock screen",()=>$("admin").hidden && $("alert").textContent.includes("2:00:00"));
  enter(pin);await wait("PIN while free",()=>!$("admin").hidden);action("Tắt xem 2 giờ");
  await wait("Stopping free viewing requires new PIN",()=>$("admin").hidden && locked("GIỜ NGỦ ĐẾN 18:00"));
  document.querySelector("#result").textContent=`PASS · ${checks.length} kiểm tra giao diện mô phỏng`;
}
run().catch(e=>{document.querySelector("#result").textContent="FAIL · "+e.message;});
