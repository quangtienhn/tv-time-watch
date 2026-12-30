"use strict";
(() => {
  const $ = id => document.getElementById(id), base = "http://127.0.0.1:17831";
  let token, state, draft, age, digits = "", first = "", mode = "login", busy = false, generation = 0;
  let pairTimer, pairCode, returnTimer, page=0, duration=120, refreshing=false, confirmation;
  const pad = n => String(n).padStart(2, "0");
  const time = value => {
    const t = Math.ceil(value);
    return (t >= 3600 ? Math.floor(t / 3600) + ":" : "") + pad(Math.floor(t / 60) % 60) + ":" + pad(t % 60);
  };
  const hint = msg => { $(mode === "admin" ? "feedback" : "notice").textContent = msg; };
  const errors = {denied:"Mã PIN không đúng.", cooldown:"Vui lòng chờ rồi thử lại.", invalid:"Kiểm tra lại thông tin.",
    conflict:"Cài đặt đã thay đổi. Hãy tải lại.", recovery:"Cần khôi phục dữ liệu trên TV."};
  async function api(path, body, key = token) {
    const headers = {};
    if (key) headers.Authorization = "Bearer " + key;
    if (body) headers["Content-Type"] = "application/json";
    const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 8000);
    try {
      const response = await fetch(base + path, {method: body ? "POST" : "GET", headers,
        body: body && JSON.stringify(body), signal: abort.signal, cache: "no-store"});
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      return result;
    } finally { clearTimeout(timer); }
  }
  function button(id, label, fn, css) {
    const b = document.createElement("button"); b.textContent = label; b.onclick = fn;
    if (css) b.className = css;
    $(id).appendChild(b); return b;
  }
  function dots() {
    Array.from($("dots").children).forEach((dot, i) => dot.classList.toggle("filled", i < digits.length));
  }
  function message(text) {
    $("message").textContent = text;
    $("message").dataset.size = text.length > 100 ? "long" : text.length > 65 ? "medium" : "short";
  }
  function refreshGate(s) {
    state = s;
    const blocked = s.enabled && s.locked;
    $("badge").textContent = blocked ? "Đang khóa" : s.degraded ? "Cần kiểm tra" : !s.enabled ? "Đã tạm tắt" : "Được phép xem";
    $("reason").textContent = blocked ? ({daily_quota:"HẾT GIỜ XEM HÔM NAY", session_limit:"ĐÃ HẾT GIỜ CỦA PHIÊN NÀY",
      sleep:`GIỜ NGỦ ĐẾN ${s.sleep_end}`,manual:"KHÓA THỦ CÔNG", recovery:"CẦN KHÔI PHỤC DỮ LIỆU"})[s.lock_reason] || "ĐẾN GIỜ NGHỈ" : "DÀNH CHO PHỤ HUYNH";
    $("title").hidden = blocked;
    $("title").textContent = "Giờ xem của gia đình";
    message(blocked ? s.message : "Nhập mã để quản lý thời gian xem chung trên TV.");
    $("meters").hidden = !s.show_remaining;
    if (s.show_remaining) { $("session").textContent = s.session_unlimited?"Không giới hạn":time(s.session_remaining_seconds); $("daily").textContent = s.daily_unlimited?"Không giới hạn":time(s.remaining_seconds); }
    $("context").textContent=[blocked && s.last_app ? `Trước khi khóa: ${s.last_app}` : "",
      s.paired ? "Đã ghép Home Assistant" : "Chưa kết nối Home Assistant",s.calendar?"":"Chưa xác minh giờ TV",
      s.degraded ? "Monitor cần kiểm tra quan sát/thực thi" : ""].filter(Boolean).join("\n");
    $("alert").textContent=s.protocol!==3 ? "Kiểm tra bộ theo dõi TV Time Watch 1.3.0." :
      s.parent_free ? "Xem tự do còn "+time(s.free_remaining_seconds) : s.notice || "";
    const src = s.background === "custom" ? base + "/wallpaper?v="+s.version : s.background + ".svg";
    $("landscape").style.backgroundImage = `url("${src}"),url("mountains.svg")`;
  }
  function gate(msg = "") {
    const previous = token;
    hidePair();
    generation++; token = null; state = draft = null; first = digits = ""; mode = "login"; busy = false;
    confirmation=null; page=0; duration=120;
    for(const id of ["settings","summary","actions","bonus","context","alert","feedback"])$(id).replaceChildren();
    clearTimeout(age); clearTimeout(returnTimer); dots(); $("text").value = ""; $("prompt").textContent = "Mã PIN phụ huynh";
    $("meters").hidden = true;
    $("admin").hidden = true; $("gate").hidden = false; $("keypad").firstChild.focus(); hint(msg);
    if (previous) api("/logout", {}, previous).catch(() => {});
    if (!document.hidden) sync();
  }
  async function sync() {
    const gen = generation;
    if (document.hidden || mode === "pairing" || busy || refreshing) return;
    refreshing=true;
    const previous=state;
    try {
      const s = await api("/status");
      if (busy || previous!==state || gen!==generation) return;
      if (token) {
        if (!s.apps || s.instance!==state.instance || s.version!==state.version) return gate("Trạng thái đã thay đổi. Nhập lại PIN.");
        if (mode==="admin") summary(s);
        return;
      }
      if (gen === generation && mode === "login") {
        refreshGate(s);
      }
    } catch {
      if (gen !== generation || busy || previous!==state) return;
      if (token) return gate("Mất kết nối. Đăng nhập lại.");
      $("context").textContent=$("alert").textContent="";
      state = null; $("badge").textContent = "Mất kết nối"; $("meters").hidden = true;
      $("title").hidden = false;
      $("title").textContent = "Chưa kết nối được";
      message("Kiểm tra bộ quản lý trên TV. Ứng dụng sẽ tự kết nối lại.");
    } finally {refreshing=false;}
  }
  function exit() {
    gate();
    if (window.PalmSystem && PalmSystem.platformBack) PalmSystem.platformBack(); else window.close();
  }
  async function request(fn) {
    if (busy) return;
    busy = true; const gen = generation; hint("Đang xử lý…");
    try { await fn(() => gen === generation); }
    catch (e) {
      if (gen !== generation) return;
      if (e.message === "denied" && token) return gate("Vui lòng đăng nhập lại.");
      if (e.message === "conflict") return gate("Cài đặt đã thay đổi. Hãy đăng nhập lại.");
      hint(errors[e.message] || "Không thể kết nối. Hãy thử lại.");
    } finally { if (gen === generation) busy = false; }
  }
  function write(op, value) {
    if(state.protocol!==3)throw Error("conflict");
    return api("/command", {op, value, protocol:3, version: state.version, instance: state.instance});
  }
  function pinKey(key) {
    if (busy || mode === "admin" || mode === "pairing") return;
    if (key === "Xóa") digits = digits.slice(0, -1);
    else if (key === "OK") {
      if (digits.length !== 6) return hint("Nhập đủ 6 chữ số.");
      const value = digits; digits = ""; dots();
      if (mode === "new") { first = value; mode = "repeat"; $("prompt").textContent = "Nhập lại PIN mới"; return hint(""); }
      if (mode === "repeat") {
        if (value !== first) { changePin(); return hint("Mã không khớp. Nhập lại."); }
        first = "";
        return request(async current => { await write("reset_pin", value); if (current()) gate("Đã đổi PIN. Hãy đăng nhập lại."); });
      }
      return request(async current => {
        const answer = await api("/login", {pin: value});
        if (!current() || document.hidden) return;
        token = answer.access; age = setTimeout(() => gate("Đã hết thời gian quản trị."), 115000);
        if(answer.state.protocol!==3)return gate("Cần bộ theo dõi TV Time Watch 1.3.0.");
        admin(answer.state);
      });
    } else if (digits.length < 6) digits += key;
    if (digits.length === 6) $("keypad").lastChild.focus();
    dots(); hint(digits.length === 6 ? "Nhấn OK để xác nhận" : "");
  }
  function changePin() {
    mode = "new"; digits = first = ""; dots(); $("prompt").textContent = "Đặt PIN mới";
    $("admin").hidden = true; $("gate").hidden = false; $("keypad").firstChild.focus(); hint("Nhập 6 chữ số mới.");
  }
  function hidePair() {
    clearTimeout(pairTimer); pairCode = null;
    $("pairIp").textContent = $("pairCode").textContent = "";
    $("pairing").hidden = true;
  }
  async function pairAction(op) {
    if (busy || !token) return;
    const gen = generation;
    busy = true; clearTimeout(pairTimer);
    try {
      const s = await api("/pairing", {op, code:op === "approve" ? pairCode : undefined});
      if (gen !== generation || document.hidden) return;
      if (s.phase === "closed" || s.phase === "done") {
        if (s.phase === "done") return gate("Đã ghép Home Assistant.");
        hidePair(); mode = "admin"; $("admin").hidden = false; $("pair").focus();
        hint(op === "cancel" ? "Đã hủy ghép nối." : "Đã hết thời gian ghép nối.");
        return;
      }
      const compare = s.phase === "compare", waiting = s.phase === "waiting";
      mode = "pairing"; $("admin").hidden = true; $("pairing").hidden = false;
      $("pairTitle").textContent = waiting ? "Chờ Home Assistant" : compare ? "Đối chiếu mã" : "Xác nhận trên HA";
      $("pairHelp").textContent = waiting ? "Trong TV Time Watch trên Home Assistant, chọn một địa chỉ đang hiển thị rồi tiếp tục ghép nối." :
        compare ? "So cả 8 nhóm với mã trên Home Assistant. Chỉ cho phép khi tất cả đều trùng. Ghép thành công sẽ thay kết nối HA cũ." :
        "Đánh dấu đã đối chiếu mã và xác nhận trong TV Time Watch trên Home Assistant. Giữ màn hình này mở.";
      $("pairIp").textContent = s.ip;
      pairCode = s.code;
      $("pairCode").textContent = compare ? pairCode.slice(0,19) + "\n" + pairCode.slice(20) : "";
      $("pairTime").textContent = `Còn ${s.seconds} giây`;
      $("approvePair").hidden = !compare;
      if (op !== "state" || !$("pairing").contains(document.activeElement)) $("cancelPair").focus();
      pairTimer = setTimeout(() => pairAction("state"), 1000);
    } catch {
      if (gen === generation) gate("Không thể ghép HA. Kiểm tra mạng và đăng nhập lại.");
    } finally { if (gen === generation) busy = false; }
  }
  $("pair").onclick = () => pairAction("start");
  $("approvePair").onclick = () => pairAction("approve");
  $("cancelPair").onclick = () => pairAction("cancel");
  const themes = ["mountains", "ocean", "night", "custom"], names = ["Hoàng hôn", "Biển", "Đêm", "Ảnh riêng"];
  function setting(label, key, step, format) {
    const row = document.createElement("div"); row.className = "setting";
    const name = document.createElement("span"), output = document.createElement("output");
    name.textContent = label; row.appendChild(name);
    for (const dir of [-1, 1]) {
      const b = document.createElement("button"); b.textContent = dir < 0 ? "−" : "+";
      b.setAttribute("aria-label", label + (dir < 0 ? " giảm" : " tăng"));
      b.onclick = () => { draft[key] = step(draft[key], dir); output.textContent = format(draft[key]); };
      row.appendChild(b); if (dir < 0) row.appendChild(output);
    }
    output.textContent = format(draft[key]); $("settings").appendChild(row);
  }
  function action(op, value) {
    request(async current => {
      const result = await write(op, value);
      if (!current()) return;
      if (result.return_result) token = null; // monitor already ended this session
      if (result.return_result && result.enabled && result.locked) return gate("Quyền xem đã thay đổi. Hãy kiểm tra lại.");
      if (result.return_result) {
        if (["reactivated","reopened"].includes(result.return_result)) {
          gate("Đã xác nhận. Đang quay lại ứng dụng…");
          returnTimer = setTimeout(() => {
            if (!document.hidden && mode === "login" && !digits && !busy && $("notice").textContent.includes("Đang quay lại"))
              hint("Nếu ứng dụng chưa mở, nhấn Home để chọn lại.");
          }, 5000);
          return;
        }
        return gate("Đã lưu. Không thể quay lại tự động. Nhấn Home để chọn ứng dụng.");
      }
      if (!result.apps) return gate("Đã khóa. Hãy nhập lại PIN để quản lý.");
      admin(result); hint(result.lock_reason === "manual" ? "Đang khóa thủ công." : result.lock_reason === "daily_quota" ? "Hãy cấp thêm giờ để tiếp tục." :
        result.lock_reason === "sleep" ? `Giờ ngủ đến ${result.sleep_end}.` : result.lock_reason === "session_limit" ? "Chọn Bắt đầu phiên mới để tiếp tục." : "Đã lưu trên TV.");
    });
  }
  function summary(s) {
    $("badge").textContent = s.degraded ? "Cần kiểm tra" : s.enabled ? "Đang quản lý" : "Đã tạm tắt";
    $("summary").textContent = `Phiên: ${time(s.session_used_seconds)} đã dùng · ${s.session_limit_seconds?"còn "+time(s.session_remaining_seconds):"không giới hạn"}\nHôm nay: ${time(s.used_seconds_today)} đã dùng · ${s.daily_quota_seconds?"còn "+time(s.remaining_seconds):"không giới hạn"}\nĐược cấp thêm: ${time(s.extra_seconds)}` +
      (s.parent_free?`\nXem tự do còn ${time(s.free_remaining_seconds)}`:s.sleep_active?`\nGiờ ngủ đến ${s.sleep_end}`:"")+
      (s.calendar ? "" : "\nChưa xác minh giờ TV. Đang giữ ngày cũ.");
    if (s.apps) {
      const names = s.apps.filter(a => a.track).map(a => a.name);
      $("summary").textContent += "\nDùng chung: " + (names.length ? names[0].slice(0,20) + (names.length > 1 ? ` +${names.length-1}` : "") : "Chưa chọn ứng dụng");
    }
  }
  function confirmReset(op) {
    if (confirmation?.op===op && performance.now()<confirmation.until) {confirmation=null;return action(op);}
    confirmation={op,until:performance.now()+5000};
    hint(op==="reset_day"?"Nhấn OK lần nữa để xóa giờ xem, phiên và phút thưởng.":"Nhấn OK lần nữa để xóa phút thưởng.");
  }
  function admin(s) {
    mode = "admin"; state = s; draft = {...s,bonus_options:[...s.bonus_options]}; confirmation=null;
    $("admin").hidden = false; $("gate").hidden = true;
    summary(s);
    $("actions").replaceChildren(); $("bonus").replaceChildren(); hint("");
    if (!s.manual_lock && (!s.daily_quota_seconds || s.remaining_seconds > 0)) button("actions", "Bắt đầu phiên mới", () => action("new_session"));
    let grant=s.extra_step_seconds;
    const give=button("actions", `Cấp thêm ${grant/60} phút`, () => action("grant", grant));
    for(const option of s.bonus_options)button("bonus",`+${option}`,()=>{
      grant=option*60;give.textContent=`Cấp thêm ${option} phút`;give.focus();hint("Nhấn OK để cấp cho cả ngày và phiên.");
    });
    button("actions", s.enabled ? "Tạm tắt quản lý" : "Bật quản lý", () => action("configure", {enabled: !s.enabled}));
    button("actions", s.manual_lock ? "Gỡ khóa thủ công" : "Khóa ứng dụng", () => action(s.manual_lock ? "unlock" : "lock"));
    if (s.lock_reason==="session_limit") button("actions","Mở khóa",()=>action("unlock"));
    if (s.parent_free_until) button("actions","Tắt xem 2 giờ",()=>action("stop_parent_free"));
    else if (!s.manual_lock && s.calendar) {
      const label=()=>duration===30?"Xem 30 phút":`Xem ${duration/60} giờ`;
      const start=button("actions",label(),()=>action("parent_free",duration));
      button("actions","Đổi thời lượng",()=>{duration=({30:60,60:120,120:180,180:30})[duration];start.textContent=label();});
    }
    button("actions","Xóa phút thưởng",()=>confirmReset("reset_bonus"));
    button("actions","Đặt lại ngày",()=>confirmReset("reset_day"));
    if (!s.calendar) {
      const today = new Date(Date.now() + 25200000).toISOString().slice(0, 10);
      button("actions", "Xác nhận ngày " + today, () => action("confirm_date", today));
    }
    drawSettings(); $("text").value = s.message; $("actions").firstChild.focus();
  }
  const periods=["session_limit_weekday_seconds","daily_quota_weekday_seconds","session_limit_weekend_seconds","daily_quota_weekend_seconds"];
  function drawSettings() {
    $("settings").replaceChildren();$("lockText").hidden=page!==0;
    Array.from($("pages").children).forEach((b,i)=>b.setAttribute("aria-pressed",String(page===i)));
    const minutes = (v,d) => Math.max(0, Math.min(86400, v + d * 60));
    const fmt = v => !v?"Không giới hạn":v % 60 ? time(v) : `${v / 60} phút`;
    const hhmm=v=>pad(Math.floor(v/60))+":"+pad(v%60);
    if (page===1) {
      setting("Phiên cuối tuần",periods[2],minutes,fmt);setting("Ngày cuối tuần",periods[3],minutes,fmt);
      setting("Nghỉ giữa phiên","session_gap_minutes",(v,d)=>Math.max(0,Math.min(60,v+d)),v=>v?`${v} phút`:"Tắt");
      setting("Giờ ngủ","sleep_enabled",v=>!v,v=>v?"Bật":"Tắt");
      const adjust=(v,d)=>hhmm((1440+Number(v.slice(0,2))*60+Number(v.slice(3))+d*5)%1440);
      setting("Bắt đầu ngủ","sleep_start",adjust,v=>v);setting("Mở lại","sleep_end",adjust,v=>v);
      return;
    }
    if (page===2) {
      for(let i=0;i<8;i++) {
        const key="amount"+i;
        draft[key]??=draft.bonus_options[i]||0;
        setting(`Mức ${i+1}`,key,(v,d)=>Math.max(0,Math.min(1440,v+d)),v=>v?`${v} phút`:"Tắt");
      }
      return;
    }
    setting("Phiên thứ Hai–Sáu",periods[0], minutes, fmt);
    setting("Ngày thứ Hai–Sáu",periods[1], minutes, fmt);
    setting("Mỗi lần cấp thêm", "extra_step_seconds", (v,d)=>Math.max(60,minutes(v,d)), fmt);
    setting("Làm mới ngày", "reset_minute", (v,d) => (1440 + v + d * 15) % 1440, v => pad(Math.floor(v/60)) + ":" + pad(v%60));
    setting("Ảnh nền", "background", (v,d) => themes[(themes.indexOf(v)+d+4)%4], v => names[themes.indexOf(v)]);
    setting("Thời gian còn lại", "show_remaining", v => !v, v => v ? "Hiện" : "Ẩn");
  }
  Array.from($("pages").children).forEach((b,i)=>{b.onclick=()=>{page=i;drawSettings();};});
  $("save").onclick = () => {
    const fields = {message: $("text").value.trim()};
    for (const k of [...periods,"session_gap_minutes","sleep_enabled","sleep_start","sleep_end","extra_step_seconds", "reset_minute", "background", "show_remaining"]) fields[k] = draft[k];
    const options=draft.amount0===undefined ? draft.bonus_options : Array.from({length:8},(_,i)=>draft["amount"+i]).filter(Boolean);
    if(!options.length || new Set(options).size!==options.length)return hint("Chọn ít nhất một mức, không trùng số phút.");
    fields.bonus_options=options;
    action("configure", fields);
  };
  $("changePin").onclick = changePin; $("leave").onclick = () => gate();
  for (let i=0; i<6; i++) $("dots").appendChild(document.createElement("i"));
  for (const k of ["1","2","3","4","5","6","7","8","9","Xóa","0","OK"]) button("keypad", k, () => pinKey(k), k.length > 1 ? "small" : "");
  document.addEventListener("keydown", e => {
    const n = e.keyCode, a = document.activeElement;
    if ([461,27].includes(n)) { e.preventDefault(); return mode === "login" && state && (!state.enabled || !state.locked) ? exit() : gate(); }
    if (mode !== "admin" && (/^\d$/.test(e.key) || n >= 48 && n <= 57 || n === 8)) {
      e.preventDefault(); if (!e.repeat) pinKey(n === 8 ? "Xóa" : n >= 48 && n <= 57 ? String(n - 48) : e.key); return;
    }
    if (n === 13 && a.tagName === "BUTTON") { e.preventDefault(); if (!e.repeat) a.click(); return; }
    if (![37,38,39,40].includes(n) || (a === $("text") && [37,39].includes(n))) return;
    e.preventDefault();
    if(mode==="admin") {
      const section=a.closest("section"), rows=[];
      for(const item of section.querySelectorAll("button,input")) {
        if (!item.offsetWidth)continue;
        const top=item.getBoundingClientRect().top;
        if(!rows.length || Math.abs(rows[rows.length-1].top-top)>4)rows.push({top,items:[]});
        rows[rows.length-1].items.push(item);
      }
      const r=rows.findIndex(row=>row.items.includes(a)); if(r<0)return;
      const i=rows[r].items.indexOf(a);
      if(n===38 || n===40) {
        const next=rows[r+(n===38?-1:1)]?.items;
        if(next)next[Math.min(i,next.length-1)].focus();
      } else {
        const next=rows[r].items[i+(n===37?-1:1)];
        if(next)next.focus();
        else if(n===39 && !section.classList.contains("form"))$("pages").children[page].focus();
        else if(n===37 && section.classList.contains("form"))$("actions").firstChild.focus();
      }
      return;
    }
    const center = b => { const r = b.getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; };
    const origin = center(a), axis = n === 37 || n === 39 ? 0 : 1, dir = n <= 38 ? -1 : 1;
    let best, min = Infinity;
    for (const b of document.querySelectorAll("button,input")) {
      if (!b.offsetWidth || b === a) continue;
      const c = center(b), along = (c[axis] - origin[axis]) * dir, side = Math.abs(c[1-axis] - origin[1-axis]);
      const score = along + side * 2.5;
      if (along > 2 && score < min) { best = b; min = score; }
    }
    if (best) best.focus();
  });
  document.addEventListener("visibilitychange", () => gate());
  document.addEventListener("webOSRelaunch", () => gate());
  window.addEventListener("pagehide", () => gate());
  gate(); setInterval(sync, 1000);
})();
