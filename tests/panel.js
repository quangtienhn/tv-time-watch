"use strict";
// Offline preview. No access to HA, paired devices, browser storage or network.
(() => {
  const panel = document.querySelector("tv-time-watch-panel");
  const root = panel.shadowRoot, field = id => root.getElementById(id);
  const result = document.querySelector("#result"), report = document.querySelector("#report");
  const initial = {
    ha_monitor:{state:"connected",reason:"validated_response",checked_at:"2026-12-30T08:00:00+00:00",age_ms:0,valid_for_ms:20000},
    ha_tv:{power:"on",source:"binary_sensor.fixture_tv_power",updated_at:"2026-12-30T08:00:00+00:00",evidence:"configured_power_sensor",reason:null},
    protocol:3,capabilities:{appCatalog:1},session_limit_weekday_seconds:1800,session_limit_weekend_seconds:2400,
    daily_quota_weekday_seconds:3600,daily_quota_weekend_seconds:4200,session_gap_minutes:5,
    sleep_enabled:false,sleep_start:"21:00",sleep_end:"07:00",bonus_options:[5,10,15,20,30,45],parent_free:false,
    instance:"a".repeat(24), version:1, enabled:true, ready:true, calendar:true, tracking:false,
    manual_lock:false, locked:false, lock_reason:null, degraded:false,
    apps:[{id:"youtube.leanback.v4",name:"YouTube",track:true}],
    foreground:"org.example.player", selectable:true, detected:["org.example.player","org.example.movies"],
    session_limit_seconds:1800, daily_quota_seconds:3600, extra_step_seconds:600,
    used_seconds_today:1095, session_used_seconds:495, reset_minute:0, extra_seconds:0,
    message:"Đã đến giờ nghỉ. Hãy nhờ bố mẹ nhập mã để tiếp tục.", background:"mountains", show_remaining:true
  };
  let s = {...initial}, reads = 0, writes = 0, failure = 0, late, checks = 0;
  let scans=0, sharedReads=0,configs=0,lastConfig,photoRequests=[],photoFailure=0;
  const demo = {
    user: {id:"preview", is_admin:true}, themes:{darkMode:false},
    async callApi(method, name, command) {
      if(name==="tv_time_watch/config" && method==="POST") {
        if(command.revision!==s.ha_cache.revision || !command.changes)throw {status_code:409};
        configs++;lastConfig=command;
        const meta=structuredClone(s.ha_cache);
        for(const [key,value] of Object.entries(command.changes)) {
          const base=meta.pending[key]?.base ?? s[key];
          if(value===base)delete meta.pending[key];else meta.pending[key]={base,value,phase:"queued"};
        }
        meta.revision++;meta.sync=Object.keys(meta.pending).length?"pending":"synced";
        s={...s,ha_cache:meta};
        return {...s,ha_monitor:s.ha_cache?.online===false ? {...s.ha_monitor,state:"disconnected"} : s.ha_monitor};
      }
      if(name==="tv_time_watch/apps" && method==="GET") {
        scans++;
        if(failure)throw {status_code:failure};
        if(late)return late.promise;
        return {instance:s.instance,schema:1,cached:true,ageMs:500,items:[
          ...["youtube.leanback.v4","org.example.player","org.test.music","com.mbs.communityhome"].map((id,i)=>({id,title:["YouTube","Phim","Nhạc","Home"][i],selectable:true})),
          {id:"org.example.unknown",title:null,selectable:false}]};
      }
      if (method==="GET" && name==="tv_time_watch?poll=1") sharedReads++;
      else if (name !== "tv_time_watch") throw Error("Unexpected API");
      if (method === "GET") reads++;
      if (method === "POST") writes++;
      if (failure) throw Object.assign(new Error(), {status_code:failure});
      if (late) return late.promise;
      if (method === "POST") {
        if (command.protocol!==3 || command.version !== s.version || command.instance !== s.instance) throw Error("Stale write");
        switch (command.op) {
          case "unlock": case "lock": s.locked = s.manual_lock = command.op === "lock"; break;
          case "new_session": s.session_used_seconds = 0; break;
          case "grant": s.extra_seconds += command.value; break;
          case "configure": Object.assign(s, command.value); s.daily_quota_seconds=s.daily_quota_weekday_seconds;
            s.session_limit_seconds=s.session_limit_weekday_seconds; break;
          case "reset_bonus": s.extra_seconds=0; break;
          case "reset_day": s.extra_seconds=s.session_used_seconds=s.used_seconds_today=0; break;
          case "parent_free": s.parent_free=true; s.free_remaining_seconds=command.value*60; s.parent_free_until=Date.now()+s.free_remaining_seconds*1000; break;
          case "stop_parent_free": s.parent_free=false; s.free_remaining_seconds=s.parent_free_until=0; break;
          case "reset_pin": break; // Never retain even a derived value in the fixture.
          default: throw Error("Unexpected command");
        }
        s.version++;
      }
      return {...s,ha_monitor:s.ha_cache?.online===false ? {...s.ha_monitor,state:"disconnected"} : s.ha_monitor,
        session_remaining_seconds:Math.max(0,s.session_limit_seconds + s.extra_seconds - s.session_used_seconds),
        remaining_seconds:Math.max(0,s.daily_quota_seconds + s.extra_seconds - s.used_seconds_today)};
    }
  };
  demo.fetchWithAuth=async(url,options={})=>{
    if(!url.endsWith("/wallpaper"))return {ok:true,json:async()=>demo.callApi(options.method||"GET",url.replace(/^\/api\//,""))};
    const bytes=options.body?.size||0;
    photoRequests.push({bytes,action:bytes?"upload":"remove",headers:options.headers});
    if(photoFailure)return {ok:false,status:photoFailure,json:async()=>({error:"invalid"})};
    if(options.headers?.["X-TV-Version"]!==String(s.version)||
       options.headers?.["X-TV-Instance"]!==s.instance||options.headers?.["X-TV-Protocol"]!=="3")
      return {ok:false,status:409,json:async()=>({error:"conflict"})};
    s={...s,background:bytes?"custom":"mountains"};s.version++;
    return {ok:true,json:async()=>({...s,ha_monitor:s.ha_monitor})};
  };
  function theme(dark) {
    document.body.classList.toggle("dark", dark);
    document.querySelector("#theme").textContent = dark ? "Giao diện sáng" : "Giao diện tối";
    demo.themes.darkMode = dark;
    panel.hass = demo;
  }
  function check(pass, label) {
    if (!pass) throw Error(label);
    report.textContent += `✓ ${label}\n`;
    checks++;
  }
  const ctx = document.createElement("canvas").getContext("2d", {willReadFrequently:true});
  function luminance(color) {
    ctx.fillStyle = color;
    ctx.fillRect(0,0,1,1);
    const [r,g,b] = Array.from(ctx.getImageData(0,0,1,1).data).map(n => n / 255)
      .map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
    return .2126*r + .7152*g + .0722*b;
  }
  function contrast(fg, bg) {
    const a = luminance(fg), b = luminance(bg);
    return (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
  }
  // Closed <details> descendants can retain nonzero layout boxes. They are not
  // painted or interactive; offsetHeight alone reports false overlap failures.
  const visible = el => el.checkVisibility({checkVisibilityCSS:true});
  function layoutChecks(dark) {
    const mode = dark ? "Tối" : "Sáng";
    theme(dark);
    const card = getComputedStyle(root.querySelector("section")), paper = card.backgroundColor;
    const primary = getComputedStyle(field("save"));
    const ratios = [contrast(card.borderTopColor, paper), contrast(getComputedStyle(field("limit")).borderTopColor, paper),
      contrast(getComputedStyle(field("detail")).color, paper), contrast(primary.color, primary.backgroundColor)];
    check(ratios.every((v,i) => v >= [3,3,4.5,4.5][i]),
      `${mode}: tương phản viền thẻ, viền ô, chú thích, nút ${ratios.map(x=>x.toFixed(2)).join(" / ")}`);
    const bounds = el => el.getBoundingClientRect();
    for (const width of [320,360,375,390,414,430,560,600,768,850,851,1024,1440]) {
      panel.style.width = width + "px";
      // Earlier focus interactions may scroll a control under the sticky
      // toolbar. Measure document layout from the top, not that overlay state.
      panel.scrollTop=0;document.querySelector("#view").scrollTop=0;
      const elements = [...root.querySelectorAll("button,input,select,section,strong,h1,h2,label,p,code,summary")].filter(visible);
      const boxes = [...root.querySelectorAll("button,input,select")].filter(visible).map(bounds);
      const inside = elements.every(el => bounds(el).left >= bounds(panel).left-1 && bounds(el).right <= bounds(panel).right+1 &&
        (el.tagName === "INPUT" || el.scrollWidth <= el.clientWidth + 1));
      const separate = boxes.every((a,i) => a.height>=43.9 && boxes.slice(i+1).every(b =>
        a.bottom<=b.top+1 || a.top>=b.bottom-1 || a.right<=b.left+1 || a.left>=b.right-1));
      const groups = root.querySelectorAll(".controlGrid>.group");
      const columns = Math.abs(bounds(groups[0]).top - bounds(groups[1]).top) < 1 ? 2 : 1;
      const cards = [...root.querySelectorAll("main>section,main>footer")];
      const order=cards.map(c=>c.getAttribute("aria-labelledby") || c.tagName).join() === "overview,controls,appsTitle,settings,FOOTER" &&
        cards.every((c,i)=>!i || bounds(c).top>=bounds(cards[i-1]).bottom);
      check(inside && separate && order && panel.scrollWidth===panel.clientWidth && columns === (width>850 ? 2 : 1),
        `${mode}: ${width}px, ${columns} cột, không tràn/chồng, điều khiển ≥44px`);
    }
  }
  function edit(id, value) {
    field(id).value = value;
    field(id).dispatchEvent(new Event("input", {bubbles:true}));
  }
  async function test() {
    const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
    panel.style.setProperty("--divider-color","rgba(120,120,120,.07)");
    panel.style.height = "2400px";
    panel.hass = {callApi:demo.callApi};
    check(!panel.interval && !panel.state && !reads && !panel.offsetHeight, "Chờ xác nhận quyền quản trị trước khi đọc");
    theme(false);
    await settle();
    check(reads === 1 && !writes && field("session").textContent === "21:45" && field("daily").textContent === "41:45", "Hai đồng hồ và lần đọc đầu");
    check(root.querySelector("h1").textContent === "TV Time Watch", "Tên ứng dụng");
    check(sharedReads===1 && panel.pollMs===20000 && root.querySelector("footer").textContent===
      "By Quang Tien - https://github.com/quangtienhn/tv-time-watch", "Lịch đọc chung 20 giây và ghi công");
    check(field("foreground").textContent === s.foreground && field("tracking").textContent === "Không tính giờ" &&
      field("appList").children.length === 1 && !field("addCurrent").hidden, "Ứng dụng trên TV và danh sách đã lưu");
    const rows = field("appList").children;
    const add = id => { edit("appId",id); field("addApp").click(); };
    for (const id of ["org..invalid","abc/def", "com.palm.app.home", "com.local.tvtimewatch", "youtube.leanback.v4", "a".repeat(65)]) add(id);
    check(rows.length===1 && !writes, "Loại ID sai, hệ thống, trùng hoặc quá dài");
    for (const id of ["com.mbs.communityhome", "COM.MBS.COMMUNITYHOMEHELPER"]) add(id);
    panel.render({...panel.state,foreground:"com.mbs.communityhome",selectable:true,detected:["com.mbs.communityhomehelper"]});
    check(rows.length===1 && !writes && field("addCurrent").hidden && field("detected").hidden,
      "Bảo vệ Community Home và Home Helper khi nhập ID, chọn app hiện tại hoặc gợi ý");
    panel.render({...panel.state,foreground:s.foreground,selectable:s.selectable,detected:s.detected});
    edit("appId",""); field("addCurrent").click();
    const name = rows[1].querySelector("input");
    name.value="Phim gia đình"; name.dispatchEvent(new Event("input"));
    await panel.load();
    check(rows.length===2 && name===rows[1].querySelector("input") && name.value==="Phim gia đình" && !writes,
      "Thêm từ TV, đọc định kỳ giữ tên và bản sửa");
    field("detected").querySelector("button").click();
    check(rows[2].querySelector("code").textContent==="org.example.movies" && field("detected").hidden, "Chọn gợi ý đã phát hiện");
    rows[2].querySelector("[role=switch]").click();
    const long = "org."+"a".repeat(60); add(long);
    check(rows.length===4 && rows[3].querySelector("code").textContent===long && !field("saveApps").disabled, "Thêm thủ công ID 64 ký tự");
    field("manual").open=field("uploadBox").open=true;
    layoutChecks(false); layoutChecks(true);
    field("manual").open=field("uploadBox").open=false;
    panel.style.width = "";
    panel.style.height = "";
    check([...root.querySelectorAll("input,select")].every(el => el.labels.length && el.labels[0].textContent.trim()) &&
      [...root.querySelectorAll("button")].every(el => el.getAttribute("aria-label") || el.textContent.trim()), "Nhãn cho ô nhập và nút");
    let toggled = false;
    panel.addEventListener("hass-toggle-menu", e => { toggled = e.composed && e.bubbles; }, {once:true});
    field("menu").click();
    check(toggled && reads===2 && !writes, "Đổi chủ đề và mở thanh bên không tạo thêm yêu cầu");
    for (const dark of [true,false]) {
      theme(dark);
      for (const suffix of ["", "@2x"]) {
        for (const name of [dark ? "dark_icon" : "icon", dark ? "dark_logo" : "logo"]) {
          const img = new Image();
          img.src = `custom_components/tv_time_watch/brand/${name}${suffix}.png`;
          await img.decode();
          const scale = suffix ? 2 : 1;
          check(img.naturalHeight === 256*scale && img.naturalWidth === (name.endsWith("icon") ? 256 : 1028)*scale, `PNG ${name}${suffix}`);
        }
      }
    }
    edit("limit","27"); await field("saveApps").onclick();
    check(s.apps[1].name==="Phim gia đình" && !s.apps[2].track && s.apps[3].name===long &&
      s.session_limit_seconds===1800 && field("limit").value==="27" && writes===1, "Lưu danh sách độc lập, giữ bản sửa hạn mức");
    s.tracking=true; await panel.load();
    check(field("foreground").textContent===s.apps[1].name && field("foregroundId").textContent===s.foreground &&
      field("tracking").textContent==="Đang tính giờ", "Tên, ID và trạng thái đang tính giờ");
    rows[3].lastElementChild.click(); await field("save").onclick();
    check(rows.length===3 && s.apps.length===4 && s.session_limit_seconds===1620, "Cài đặt thường không ghi đè danh sách đang sửa");
    s.version++; await panel.load();
    check(field("saveApps").disabled && rows.length===3, "Chặn ghi đè danh sách trên TV khi có xung đột");
    await panel.load(true); check(rows.length===4 && field("saveApps").disabled, "Đọc lại danh sách sau xung đột");
    while (rows.length) rows[0].lastElementChild.click();
    check(field("appCount").hasAttribute("data-empty"), "Cảnh báo nếu không còn ứng dụng được quản lý");
    for (let i=0; i<12; i++) add("org.movie"+i);
    check(rows.length===12 && field("addApp").disabled && field("addCurrent").disabled, "Giới hạn 12 ứng dụng");
    failure=400; await field("saveApps").onclick(); failure=0;
    check(!field("saveApps").disabled && !panel.stale && rows.length===12 && s.apps.length===4, "TV từ chối ID, vẫn sửa được danh sách");
    await panel.load(true); s={...initial}; delete s.apps; delete s.protocol; await panel.load(true);
    check(!field("legacy").hidden && field("appEditor").hidden && field("save").disabled && field("notice").textContent.includes("1.3.0"), "Bộ theo dõi cũ chỉ đọc và báo cần nâng cấp");
    s={...initial}; await panel.load(true);
    await field("toggle").onclick();
    check(!s.enabled && field("status").textContent === "TV đang bật" && field("detail").textContent.includes("Quản lý đã tạm tắt"), "Tạm tắt quản lý không giả làm TV OFF");
    await field("toggle").onclick();
    await field("lock").onclick();
    check(s.enabled && s.locked && field("lock").hidden && field("new_session").disabled, "Bật và khóa thủ công");
    await field("unlock").onclick();
    await field("new_session").onclick();
    check(!s.locked && !s.session_used_seconds && s.used_seconds_today===initial.used_seconds_today, "Mở khóa, phiên mới giữ tổng ngày");
    edit("grantM", "0.5"); await field("grant").onclick();
    check(!s.extra_seconds, "Chặn số phút lẻ");
    edit("grantM", "12"); edit("message", "Nghỉ nhé!");
    await field("grant").onclick();
    check(s.extra_seconds===720 && field("message").value==="Nghỉ nhé!" && s.message===initial.message, "Cấp thêm không ghi đè bản sửa");
    edit("quota", "75"); edit("limit", "25"); edit("reset", "05:30"); edit("step", "8"); edit("background", "night"); edit("show", "no");
    await field("save").onclick();
    check(s.daily_quota_seconds===4500 && s.session_limit_seconds===1500 && s.reset_minute===330 && s.extra_step_seconds===480 &&
      field("grantM").value==="8" && s.background==="night" && !s.show_remaining && s.message==="Nghỉ nhé!", "Lưu tất cả cài đặt và cập nhật mức cấp");
    edit("limit", "26"); s.version++; await panel.load();
    check(field("save").disabled && field("limit").value==="26", "Chặn lưu khi bản đang sửa đã cũ");
    const ask=window.confirm; window.confirm=()=>false;
    await field("reload").onclick(); check(field("limit").value==="26","Không bỏ nháp khi hủy");
    window.confirm=()=>true; await field("reload").onclick(); window.confirm=ask;
    check(!field("save").disabled && field("limit").value==="25", "Đọc lại dữ liệu đã xác nhận");
    const before = writes;
    field("new").value = "x"; await field("pin").onclick();
    check(!field("new").value && !field("repeat").value && writes===before, "Mã không hợp lệ bị xóa, không gửi");
    failure=409; await field("grant").onclick(); failure=0; await panel.load();
    check(field("grant").disabled && writes===before+1, "Xung đột giữ chặn lệnh cho đến khi đọc lại");
    await panel.load(true);
    failure=503; await panel.load();
    check(field("toggle").disabled && field("pin").disabled, "Mất kết nối khóa thao tác");
    failure=0; await panel.load();
    check(!field("toggle").disabled && writes===before+1, "Kết nối lại không gửi lại lệnh");
    const n=writes;
    check(scans===0,"Không quét nền");
    await panel.scan();
    const boxes=field("results").querySelectorAll("input");
    check(scans===1 && boxes.length===4 && boxes[0].checked && boxes[0].disabled && boxes[3].disabled,"Lọc Home, giữ app cũ, khóa metadata thiếu");
    boxes[1].click();edit("filter","nhạc");boxes[2].click();
    check(boxes[1].parentElement.hidden && !boxes[2].parentElement.hidden && boxes[1].checked,"Lọc không mất lựa chọn");
    for(const w of [360,390,430]){panel.style.width=w+"px";check(panel.scrollWidth===panel.clientWidth,"Danh mục vừa màn hình "+w);}
    panel.style.width="";field("applyScan").click();
    failure=503;await panel.scan();failure=0;
    check(rows.length===3 && writes===n && !panel.offline && !!field("scanError").textContent,"Lỗi quét giữ hai dòng mới trong bản nháp");
    await field("saveApps").onclick();check(s.apps.length===3 && s.apps[1].name==="Phim" && writes===n+1,"Lưu nhiều lựa chọn một lần");
    s.foreground="org.video";await panel.load();s.foreground="org.other";await panel.quickSave();
    check(writes===n+1,"Đổi đích giữa hai lần đọc chặn ghi nhanh");
    await panel.quickSave(); check(writes===n+2 && s.apps.at(-1).id==="org.other","Thêm và lưu đúng đích");
    field("quick").firstChild.click();check(writes===n+2 && field("grantM").value==="5","Chọn mức chưa cấp ngay");
    edit("sleep","on");edit("weekQuota","0");edit("gap","0");edit("options","5,5");await field("save").onclick();
    check(writes===n+2,"Không lưu mức thưởng trùng");
    edit("options","5,15");await field("save").onclick();
    check(s.sleep_enabled && !s.daily_quota_weekend_seconds && s.session_gap_minutes===0 && field("quick").children.length===2,"Lịch, mức cấp và không giới hạn");
    await field("parent_free").onclick();check(field("freePill").textContent.includes("120:00"),"Xem tự do theo thời gian TV");
    failure=503;await panel.load();failure=0;check(field("freePill").hidden,"Ẩn thời gian khi mất kết nối");await panel.load();await field("stop_parent_free").onclick();
    window.confirm=()=>false;await field("reset_day").onclick();check(s.extra_seconds===720,"Hủy đặt lại ngày");
    window.confirm=()=>true;await field("reset_bonus").onclick();check(!s.extra_seconds && s.used_seconds_today>0,"Chỉ xóa thưởng");
    await field("reset_day").onclick();window.confirm=ask;check(!s.used_seconds_today,"Xác nhận đặt lại ngày");
    const saved = {...s}; s.version=0; await panel.load();
    check(field("grant").disabled && field("daily").textContent==="—" && !field("message").value, "Phục hồi không để lại thông tin cũ");
    s = saved; await panel.load();
    late=Promise.withResolvers();const scanning=panel.scan();panel.hass = {...demo, user:{id:"member", is_admin:false}};
    late.resolve({schema:1,instance:s.instance,items:[{id:"app",title:"Private",selectable:true}]});late=null;await scanning;
    check(!field("results").textContent,"Phản hồi quét muộn không lộ sang tài khoản khác");
    check(!panel.interval && !panel.state && !field("message").value && !panel.offsetHeight && !rows.length &&
      !field("foreground").textContent && !field("detected").textContent, "Ngừng đọc và dọn bảng khi đổi sang tài khoản thường");
    panel.hass = demo; await settle();
    late = Promise.withResolvers();
    const pending = panel.load();
    panel.remove();
    late.resolve(saved); late = null;
    await pending;
    check(!panel.interval && !panel.state && !field("message").value, "Bỏ qua phản hồi đến sau khi rời bảng");
    s = {...initial}; document.querySelector("#view").append(panel); await settle();
    check(!panel.busy && !field("grant").disabled, "Gắn lại bảng đọc trạng thái mới");
    const writesBefore=writes, interval=panel.interval;
    s={...initial,foreground:"youtube.leanback.v4",tracking:true,extra_step_seconds:480,bonus_options:[5,15]};
    await panel.load(true);
    check(field("grantM").value==="8" && field("quick").children.length===2,"Mặc định 8 phút độc lập với các nút 5 và 15 phút");
    const sample=panel.state;
    panel.tick(panel.sampleAt+3500);
    check(field("session").textContent==="21:42" && field("daily").textContent==="41:42" &&
      sample.session_remaining_seconds===1305 && sample.used_seconds_today===1095,"Hai đồng hồ nội suy mà không sửa dữ liệu TV");
    const count=reads;
    s={...s,session_used_seconds:515,used_seconds_today:1115,poll_interval:30,sample_age_ms:3000};
    await panel.tick(panel.nextRead+1);
    check(reads===count+1 && panel.pollMs===30000 && field("session").textContent==="21:22" && interval===panel.interval,
      "Đọc khi đến hạn, tính tuổi mẫu và đổi chu kỳ mà không thêm bộ hẹn giờ");
    delete s.sample_age_ms;
    s.ready=false;s.degraded=true;s.foreground=null;s.selectable=false;s.tracking=false;
    await panel.tick(panel.nextRead+1);
    panel.tick(panel.sampleAt+3000);
    check(field("status").textContent==="TV đang bật" && !field("managed").textContent && field("session").textContent==="21:25" &&
      field("foreground").textContent==="Chưa xác định" && !field("grant").disabled && field("scan").disabled && !field("detect").disabled,
      "WebOS chưa sẵn sàng: giữ mẫu chính sách, không đếm mù và chỉ khóa chức năng khám phá");
    s.ready=true;s.degraded=false;await panel.load();
    check(!field("managed").textContent && field("session").textContent==="21:25" && !field("scan").disabled && !field("grant").disabled,
      "Ứng dụng chưa xác định không làm mất hạn mức hay vô hiệu hóa quét");
    const unknownScans=scans;await panel.scan();
    check(scans===unknownScans+1 && !field("catalog").hidden && field("session").textContent==="21:25" &&
      field("addCurrent").hidden,"Quét danh mục độc lập với ứng dụng hiện tại chưa xác định");
    panel.clearCatalog();
    s.tracking=true; s.degraded=true; await panel.load(); panel.tick(panel.sampleAt+3000);
    check(field("session").textContent==="21:22" && field("daily").textContent==="41:22" &&
      field("foreground").textContent==="Chưa xác định", "Chỉ nội suy khi chính Monitor xác nhận đang tính giờ");
    const unknownReads=reads;await field("reload").onclick();
    check(reads===unknownReads+1 && field("session").textContent==="21:25" && !field("reload").disabled &&
      field("sync").textContent.includes("Đã đọc"),"Đọc lại từ TV cập nhật chính sách dù chưa biết ứng dụng");
    s.ready=false;await panel.load();panel.tick(panel.sampleAt+3000);
    check(field("session").textContent==="21:25" && field("daily").textContent==="41:25",
      "Không nội suy khi webOS chưa sẵn sàng dù mẫu còn cờ tracking");
    s.ready=true;s.calendar=false;await panel.load();
    check(field("session").textContent==="—" && field("daily").textContent==="—" && field("grant").disabled,
      "Đồng hồ không tin cậy vẫn dừng cả hai countdown");
    s.calendar=true;
    s.foreground="youtube.leanback.v4";s.selectable=true;s.tracking=true;s.instance="c".repeat(24);
    s.degraded=false;
    await panel.tick(panel.nextRead+1);
    check(field("foreground").textContent==="YouTube" && field("session").textContent==="21:25" && !field("grant").disabled,
      "Tự khôi phục sau khi monitor khởi động lại");
    s.tracking=false;s.locked=true;s.lock_reason="manual";await panel.load();panel.tick(panel.sampleAt+8000);
    check(field("session").textContent==="21:25" && field("detail").textContent.includes("khóa thủ công"),"Không đếm thêm khi khóa");
    s.locked=false;s.lock_reason=null;s.parent_free=true;s.free_remaining_seconds=30;await panel.load();panel.tick(panel.sampleAt+5000);
    check(field("session").textContent==="21:25" && field("freePill").textContent.includes("0:25"),"Xem tự do chỉ đếm thời gian còn lại của chế độ");
    s.parent_free=false;s.tracking=true;s.session_used_seconds=1799;await panel.load();panel.tick(panel.sampleAt+4000);
    check(field("session").textContent==="0:00" && field("daily").textContent==="41:24" && !panel.state.locked,"Dừng ở hạn mức đầu tiên, không tự áp dụng khóa");
    failure=503;await panel.tick(panel.nextRead+1);failure=0;
    check(panel.offline && field("tracking").textContent!=="Đang tính giờ" && field("daily").textContent==="—" && field("grant").disabled,
      "Lỗi kết nối không giữ số cũ như dữ liệu đang chạy");
    s.session_used_seconds=520;await panel.tick(panel.nextRead+1);
    check(!panel.offline && field("session").textContent==="21:20", "Tự đọc lại khi có kết nối");
    const pendingRead=Promise.withResolvers(),requests=[];
    panel.hass={...demo,fetchWithAuth:(url,options)=>{requests.push([url,options]);return pendingRead.promise;}};
    const reread=field("reload").onclick();
    await panel.tick(panel.nextRead+1);
    check(field("reload").disabled && field("sync").textContent.includes("Đang đọc") && requests.length===1 &&
      requests[0][0]==="/api/tv_time_watch" && requests[0][1].cache==="no-store", "Đọc lại dùng một GET trực tiếp và báo đang đọc");
    pendingRead.resolve({ok:true,json:()=>({...panel.state,session_remaining_seconds:900})});await reread;
    check(field("session").textContent==="15:00" && !field("reload").disabled && field("sync").textContent.includes("Đã đọc"),"Nút đọc lại cập nhật số liệu và báo kết quả");
    late=Promise.withResolvers();panel.hass=demo;
    const timeoutStarted=performance.now(),slow=panel.tick(panel.nextRead+1);
    await slow;
    check(performance.now()-timeoutStarted>=8900 && performance.now()-timeoutStarted<15000 &&
      !panel.busy && panel.offline && field("session").textContent==="—", "Hạn đọc 9 giây thật giải phóng lượt chờ");
    const deferred=late;late=null;await panel.tick(panel.nextRead+1);deferred.resolve(sample);await settle();
    check(writes===writesBefore && !panel.offline && panel.interval===interval && field("session").textContent==="21:20", "Bỏ phản hồi muộn, không lặp lệnh hay lịch đọc");
    s.sample_age_ms=panel.pollMs;
    await panel.tick(panel.nextRead+1);
    panel.tick(panel.nextRead-1000);
    check(panel.offline && panel.sampleAt===null && field("session").textContent==="—" && field("daily").textContent==="—" &&
      field("grant").disabled,"Mẫu quá hạn dừng cả hai đồng hồ và khóa thao tác");
    s.sample_age_ms=0; s.session_used_seconds=540;
    await panel.tick(panel.nextRead+1);panel.tick(panel.sampleAt+3000);
    check(!panel.offline && field("session").textContent==="20:57" && !field("grant").disabled,"Kết nối lại đếm từ mẫu mới của TV");
    failure=503;await field("grant").onclick();failure=0;
    check(panel.stale && panel.offline && writes===writesBefore+1 && field("session").textContent==="—","Dừng đồng hồ khi chưa xác nhận được lệnh");
    await panel.tick(panel.nextRead+1);await panel.tick(panel.nextRead+1);
    check(!panel.offline && field("grant").disabled && writes===writesBefore+1 && !s.extra_seconds,
      "Kết nối lại chỉ đọc, không gửi lại lệnh cấp thêm và vẫn yêu cầu xác minh");
    s={...initial,tracking:true,ha_cache:{online:false,stale:true,source:"cache",updated_at:"2026-12-30T06:00:00+00:00",revision:0,sync:"idle",pending:{}}};
    await panel.load(true);
    const frozen=field("session").textContent,offlineWrites=writes;
    panel.tick(panel.sampleAt+4000);
    check(panel.offline && field("status").textContent==="Mất kết nối" && field("sync").textContent.includes("Cập nhật lần cuối") &&
      field("session").textContent===frozen && !field("save").disabled && !field("quota").disabled && field("grant").disabled && field("pin").disabled,
      "Snapshot offline có thời điểm, không nội suy; vẫn sửa cấu hình nhưng khóa action/PIN");
    edit("message","Lời nhắc lưu offline");await field("save").onclick();
    check(configs===1 && Object.keys(lastConfig.changes).join()==="message" && s.message===initial.message &&
      s.ha_cache.pending.message.value==="Lời nhắc lưu offline" && field("message").value==="Lời nhắc lưu offline" && writes===offlineWrites,
      "Lưu offline chỉ field đã sửa, giữ snapshot TV riêng và không gửi action");
    await field("toggle").onclick();await field("toggle").onclick();
    check(!s.ha_cache.pending.enabled && s.enabled===true && field("toggle").textContent==="Tạm tắt",
      "Bật/tắt cấu hình offline có thể hoàn tác pending mà không đổi snapshot");
    s={...s,ha_cache:{...s.ha_cache,revision:s.ha_cache.revision+1,pending:{...s.ha_cache.pending,
      message:{...s.ha_cache.pending.message,phase:"uncertain"}}}};await panel.load();
    const beforeConfig=configs;await panel.load();
    check(field("message").disabled && !field("quota").disabled && !field("save").disabled && configs===beforeConfig &&
      field("pendingConfig").textContent.includes("không tự gửi lại") && field("pendingConfig").textContent.includes(initial.message) &&
      [...field("pendingConfig").querySelectorAll("button")].every(b=>b.disabled),
      "Unknown outcome chỉ khóa field liên quan, hiện TV/HA và không tự clear/replay hay cho resolve khi offline");
    edit("quota","80");await field("save").onclick();
    check(Object.keys(lastConfig.changes).join()==="daily_quota_weekday_seconds" && s.ha_cache.pending.message.phase==="uncertain" && writes===offlineWrites,
      "Field độc lập vẫn lưu được khi field khác mất ACK");
    panel.hass={...demo,user:{id:"member",is_admin:false}};
    check(!field("pendingConfig").textContent && !panel.state,"Đổi tài khoản xóa cả pending config khỏi DOM");
    panel.hass=demo;
    s={...initial};await panel.load(true);
    check(field("status").textContent==="TV đang bật" && field("foregroundLabel").textContent==="Đang hiển thị trên TV" &&
      field("foreground").textContent===s.foreground && !field("addCurrent").hidden,
      "Nguồn power ON được chọn và foreground Monitor hợp lệ xác nhận app hiện tại");
    s={...initial,foreground:"com.mbs.communityhome",selectable:false,tracking:true,degraded:true,
      ha_tv:{...initial.ha_tv,power:"off"}};
    await panel.load(true);
    const offSnapshot=structuredClone(panel.state),offClock=field("session").textContent;
    panel.tick(panel.sampleAt+4000);
    check(field("status").textContent==="TV đã tắt" && field("status").dataset.mode!=="warn" &&
      field("foreground").textContent==="TV đang tắt — không có ứng dụng đang chạy" && !field("foregroundId").textContent &&
      field("lastForeground").textContent.includes("com.mbs.communityhome") && field("lastForeground").textContent.includes("Lần cuối"),
      "OFF có app cũ: badge trung tính, app chỉ là chẩn đoán last-known, không hiển thị active");
    check(field("addCurrent").hidden && field("addSave").hidden && field("detect").hidden && field("scan").disabled &&
      field("detected").hidden && !field("managed").textContent,
      "OFF không còn nút hay gợi ý khiến app cũ trông như đang chạy");
    check(field("session").textContent===offClock && JSON.stringify(panel.state)===JSON.stringify(offSnapshot) &&
      field("dailyUsed").textContent.includes("18:15"),
      "OFF đóng băng nội suy hiển thị, không xóa hay sửa quota/usage/cache");
    layoutChecks(false);layoutChecks(true);panel.style.width="";
    s={...s,foreground:null,tracking:false};await panel.load(true);
    check(field("status").textContent==="TV đã tắt" && field("foreground").textContent.includes("TV đang tắt") &&
      !field("lastForeground").textContent,"OFF không có app cũ vẫn hiển thị bình thường");
    const cached={online:false,stale:true,source:"cache",updated_at:"2026-12-30T08:00:00+00:00",revision:0,sync:"idle",pending:{}};
    s={...initial,ha_cache:cached,ha_tv:{power:"unknown",source:null,updated_at:null,evidence:"unverified",reason:"not_configured"}};
    await panel.load(true);
    check(field("status").textContent==="Mất kết nối" && field("foregroundLabel").textContent.includes("lần cuối") &&
      field("tracking").textContent.includes("Không phải trạng thái trực tiếp") && field("addCurrent").hidden &&
      panel.state.foreground===initial.foreground,"Disconnected giữ app last-known nhưng không giả lập OFF hoặc app active");
    s={...s,ha_tv:{...initial.ha_tv,power:"off"}};await panel.load();
    check(field("status").textContent==="TV đã tắt" && field("status").dataset.mode!=="warn" &&
      field("detail").textContent.includes("Monitor mất kết nối") && !field("save").disabled,
      "OFF xác nhận độc lập với Monitor offline; cấu hình pending vẫn sửa được");
    s={...initial};delete s.ha_tv;await panel.load(true);
    check(field("status").textContent==="Đã kết nối Monitor" && field("connection").hidden &&
      field("connection").dataset.state==="connected" && field("powerSource").textContent==="Nguồn TV: Chưa chọn cảm biến" &&
      field("detail").textContent.includes("Quản lý đang bật") &&
      field("foregroundLabel").textContent.includes("lần cuối") && field("tracking").textContent.includes("Không khẳng định") &&
      field("addCurrent").hidden,"Monitor đã xác minh nhưng thiếu nguồn: badge kết nối riêng, không khẳng định TV ON/OFF");
    s={...s,enabled:false,ready:false,degraded:true,foreground:null,selectable:false,tracking:false};await panel.load();
    check(field("status").textContent==="Đã kết nối Monitor" && field("status").dataset.mode==="warn" &&
      field("detail").textContent.includes("Quản lý đã tạm tắt") &&
      field("foreground").textContent==="Chưa xác định","Disabled/degraded/no foreground vẫn kết nối nhưng không phải OFF");
    s={...initial,ha_tv:{...initial.ha_tv,power:"off",evidence:"unverified",reason:"restored"}};await panel.load(true);
    check(field("status").textContent==="Đã kết nối Monitor" && field("powerSource").textContent.includes("Chưa rõ") && field("addCurrent").hidden,
      "OFF được restore không được coi là nguồn live, nhưng Monitor đã xác minh vẫn hiện riêng");
    s={...initial,ha_tv:{...initial.ha_tv,power:"off"}};await panel.load(true);
    s={...initial,foreground:"org.example.new_player",selectable:true};await panel.load();
    check(field("status").textContent==="TV đang bật" && field("foreground").textContent==="org.example.new_player" &&
      field("foregroundLabel").textContent==="Đang hiển thị trên TV" && !field("addCurrent").hidden && !field("lastForeground").textContent,
      "OFF → ON cùng version vẫn bỏ badge OFF và lấy app mới do Monitor xác nhận");
    const mediaState=(state,app_id=null)=>({...initial,ha_tv:{power:state==="off"?"off":["unavailable","unknown"].includes(state)?"unknown":"on",
      source:"media_player.lg_webos_tv_65qned80sra_playing",updated_at:initial.ha_tv.updated_at,
      evidence:["unavailable","unknown"].includes(state)?"unverified":"configured_media_player",
      reason:["unavailable","unknown"].includes(state)?"unavailable":null,media_state:state,app_id,app_name:null}});
    if(true){
      s=mediaState("playing",initial.foreground);await panel.load(true);
      check(field("status").textContent==="TV đang bật" && field("powerSource").textContent.includes("playing") &&
        field("foregroundLabel").textContent==="Đang hiển thị trên TV" && !field("addCurrent").hidden,
        "media_player playing với app_id khớp Monitor xác minh đúng ứng dụng đang chạy");
      s=mediaState("playing");await panel.load(true);
      check(field("status").textContent==="TV đang bật" && field("foregroundLabel").textContent.includes("lần cuối") &&
        field("tracking").textContent.includes("Chưa xác minh ứng dụng từ media player") && field("addCurrent").hidden,
        "media_player playing không có app_id không suy diễn foreground từ trạng thái on");
      s=mediaState("paused",initial.foreground);await panel.load(true);
      check(field("foregroundLabel").textContent==="Đang hiển thị trên TV" && !field("addCurrent").hidden,
        "media_player paused với app_id khớp vẫn xác minh ứng dụng đang mở");
      s=mediaState("idle");await panel.load(true);
      check(field("status").textContent==="TV đang bật" && field("addCurrent").hidden,
        "media_player idle chứng minh nguồn đang bật nhưng không chứng minh ứng dụng");
      s=mediaState("on",initial.foreground);await panel.load(true);
      check(field("foregroundLabel").textContent==="Đang hiển thị trên TV",
        "media_player on với app_id khớp Monitor xác minh ứng dụng");
      s=mediaState("off");await panel.load(true);
      check(field("status").textContent==="TV đã tắt" && field("foreground").textContent.includes("TV đang tắt"),
        "media_player off là nguồn tắt đã xác minh");
      s=mediaState("unavailable");await panel.load(true);
      check(field("status").textContent==="Đã kết nối Monitor" && field("powerSource").textContent.includes("Chưa rõ") &&
        field("addCurrent").hidden,"media_player unavailable giữ nguồn chưa rõ dù Monitor đã kết nối");
    }
    s={...initial,ha_cache:cached,ha_tv:{...initial.ha_tv,power:"off"}};await panel.load(true);
    panel.disconnected("fixture HA timeout");
    check(field("status").textContent==="Mất kết nối" && panel.state.ha_tv.power==="unknown" && field("addCurrent").hidden,
      "Mất kết nối tới HA làm mất bằng chứng power cũ, không giữ OFF giả vô thời hạn");
    s={...initial,ha_cache:cached,ha_tv:{...initial.ha_tv,power:"unknown",evidence:"unverified",reason:"restored"}};
    panel.remove();document.querySelector("#view").append(panel);await settle();await panel.load(true);
    check(field("status").textContent==="Mất kết nối" && field("foregroundLabel").textContent.includes("lần cuối") &&
      !field("managed").textContent && field("addCurrent").hidden,"Panel restart không biến cache hoặc power restore thành app đang chạy");
    for (const [name, state, badge, current] of [
      ["ON", {...initial}, "TV đang bật", true],
      ["OFF", {...initial,ha_tv:{...initial.ha_tv,power:"off"}}, "TV đã tắt", false],
      ["Unknown", {...initial,ha_tv:{power:"unknown",source:null,updated_at:null,evidence:"unverified"}}, "Đã kết nối Monitor", false],
      ["Disconnected", {...initial,ha_cache:cached}, "Mất kết nối", false],
      ["OFF + disconnected", {...initial,ha_cache:cached,ha_tv:{...initial.ha_tv,power:"off"}}, "TV đã tắt", false],
      ["Management disabled", {...initial,enabled:false}, "TV đang bật", true],
    ]) {
      s=state;await panel.load(true);
      const snapshot=JSON.stringify(panel.state);
      check(field("status").textContent===badge && visible(field("addCurrent"))===current &&
        field("foregroundLabel").textContent===(current ? "Đang hiển thị trên TV" : "Ứng dụng lần cuối ghi nhận") &&
        field("detail").textContent.includes(state.enabled ? "Quản lý đang bật" : "Quản lý đã tạm tắt"),
        `${name}: power, kết nối, quản lý và app vẫn độc lập trong ma trận responsive`);
      for (const [manual, upload] of [[false,false],[true,false],[false,true],[true,true]]) {
        field("manual").open=manual;field("uploadBox").open=upload;
        check(["appId","addApp"].every(id=>visible(field(id))===manual) &&
          ["photo","upload","removePhoto"].every(id=>visible(field(id))===upload) &&
          ["saveApps","new","repeat","pin","save","grant","toggle"].every(id=>visible(field(id))),
          `${name}: disclosure manual=${manual}, upload=${upload}; chỉ nội dung đóng bị loại khỏi hình học`);
        layoutChecks(false);layoutChecks(true);
      }
      check(JSON.stringify(panel.state)===snapshot,`${name}: responsive và đổi theme không sửa snapshot/quota/usage`);
    }
    field("manual").open=field("uploadBox").open=false;
    panel.style.width="";theme(false);
    for(const [name,power,extra,connection] of [
      ["ON","on",{},"connected"],["OFF","off",{},"connected"],["no power",null,{},"connected"],
      ["degraded","on",{degraded:true},"connected"],["not-ready","on",{ready:false},"connected"],
      ["disconnected","on",{ha_cache:cached},"disconnected"],
      ["stale","on",{ha_monitor:{...initial.ha_monitor,age_ms:20000}},"unknown"],
      ["unverified","on",{ha_monitor:undefined},"unknown"],
      ["invalid API","off",{ha_monitor:{...initial.ha_monitor,state:"unavailable"}},"unavailable"],
    ]) {
      s={...initial,ha_tv:power?{...initial.ha_tv,power}:undefined,...extra};await panel.load(true);
      check(field("connection").dataset.state===connection &&
        field("status").textContent===(power==="off"?"TV đã tắt":panel.offline?"Mất kết nối":power?"TV đang bật":"Đã kết nối Monitor"),
        `${name}: badge connectivity độc lập với power, health và snapshot`);
      check((field("addCurrent").hidden || (power==="on" && connection==="connected")) &&
        (connection!=="unknown" || field("connectionAge").textContent.includes("Không dùng") || field("connectionAge").textContent.includes("Chưa có")),
        `${name}: last-known app/cache không xác nhận current foreground hoặc kết nối`);
      check((!power || field("powerSource").textContent.startsWith(power==="on"?"Nguồn TV: Bật":"Nguồn TV: Tắt")) &&
        (connection==="connected" || !field("detail").textContent.includes("Monitor đang kết nối")),
        `${name}: trạng thái nguồn đã xác nhận vẫn đọc được độc lập khi Monitor mất kết nối hoặc mẫu hết hạn`);
      layoutChecks(false);layoutChecks(true);
    }
    s={...initial};await panel.load(true);
    const png=async(width,height,color)=>{
      const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
      const g=canvas.getContext("2d");g.fillStyle=color;g.fillRect(0,0,width,height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      return new File([blob],"fixture.png",{type:"image/png"});
    };
    const choose=async file=>{
      const transfer=new DataTransfer();transfer.items.add(file);
      field("photo").files=transfer.files;
      field("photo").dispatchEvent(new Event("change",{bubbles:true}));
    };
    photoRequests=[];field("uploadBox").open=true;
    await choose(await png(24,12,"#c0392b"));
    check(field("background").value==="custom" && !field("upload").disabled && !field("photo").disabled &&
      !field("photoPreview").hidden && field("photoPreview").src.startsWith("blob:") &&
      field("note").textContent.includes("chưa gửi"),"Chọn tệp ảnh hiện preview, đánh dấu chờ gửi và chọn nền riêng");
    await field("save").onclick();
    check(photoRequests.length===1 && photoRequests[0].action==="upload" && photoRequests[0].bytes>0 &&
      photoRequests[0].headers["X-TV-Action"]==="upload" && s.background==="custom" &&
      panel.state.background==="custom" && !field("photo").files.length,
      "Lưu cài đặt với tệp đã chọn gửi ảnh thật lên Monitor trước cấu hình còn lại");
    await choose(await png(12,24,"#2471a3"));
    await field("upload").onclick();
    check(photoRequests.length===2 && photoRequests[1].action==="upload" && s.background==="custom" &&
      panel.state.background==="custom","Dùng ảnh này thay ảnh riêng bằng tệp mới");
    photoFailure=400;
    await choose(await png(8,8,"#000000"));
    await field("upload").onclick();
    check(field("note").textContent.includes("không hợp lệ") && s.background==="custom" &&
      panel.state.background==="custom","Ảnh bị Monitor từ chối giữ nguyên ảnh riêng đã xác nhận");
    photoFailure=0;await panel.load(true);
    check(panel.state.background==="custom" && !field("photo").files.length && field("photoPreview").hidden,
      "Ảnh riêng đã xác nhận vẫn còn sau khi đọc lại từ TV và preview tạm bị xóa");
    window.confirm=()=>true;await field("removePhoto").onclick();window.confirm=ask;
    check(photoRequests.at(-1).action==="remove" && s.background==="mountains" && panel.state.background==="mountains",
      "Xóa ảnh riêng trở về nền Hoàng hôn đã xác nhận");
    const checked=s.ha_monitor.checked_at,snapshot=JSON.stringify(panel.state);
    panel.tick(panel.monitorReceivedAt+20001);
    check(field("connection").dataset.state==="unknown" && panel.state.ha_monitor.checked_at===checked &&
      field("addCurrent").hidden && JSON.stringify(panel.state)===snapshot,
      "Hết hạn evidence Monitor không tự gia hạn bằng cache hay đổi snapshot/quota/power");
    panel.style.width="";theme(false);
    s={...initial};await panel.load(true);
    panel.scrollTop = 0;
    document.querySelector("#view").scrollTop = 0;
    result.textContent = `PASS · ${checks} kiểm tra`;
    document.querySelector("#theme").onclick = () => theme(!demo.themes.darkMode);
  }
  test().catch(e => { result.textContent = "FAIL · " + e.message; });
})();
