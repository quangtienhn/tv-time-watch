"use strict";
(() => {
  const $ = id => document.getElementById(id), base = "http://127.0.0.1:17831";
  let token, state, draft, age, digits = "", first = "", mode = "login", busy = false, generation = 0;
  let pairTimer, pairCode, returnTimer;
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
  function refreshGate(s) {
    state = s;
    const blocked = s.enabled && s.locked;
    $("badge").textContent = s.degraded ? "Cần kiểm tra" : !s.enabled ? "Đã tạm tắt" : blocked ? "Đang khóa" : "Được phép xem";
    $("reason").textContent = blocked ? "ĐẾN GIỜ NGHỈ" : "DÀNH CHO PHỤ HUYNH";
    $("title").textContent = blocked ? ({daily_quota:"Hết giờ xem hôm nay", session_limit:"Đã hết giờ của phiên này",
      manual:"Các ứng dụng đang tạm khóa", recovery:"Cần khôi phục dữ liệu"})[s.lock_reason] : "Giờ xem của gia đình";
    $("message").textContent = blocked ? s.message : "Nhập mã để quản lý thời gian xem chung trên TV.";
    $("meters").hidden = !s.show_remaining;
    if (s.show_remaining) { $("session").textContent = time(s.session_remaining_seconds); $("daily").textContent = time(s.remaining_seconds); }
    const src = s.background === "custom" ? base + "/wallpaper" : s.background + ".svg";
    $("landscape").style.backgroundImage = `url("${src}"),url("mountains.svg")`;
  }
  function gate(msg = "") {
    const previous = token;
    hidePair();
    generation++; token = null; state = draft = null; first = digits = ""; mode = "login"; busy = false;
    clearTimeout(age); clearTimeout(returnTimer); dots(); $("text").value = ""; $("prompt").textContent = "Mã PIN phụ huynh";
    $("meters").hidden = true;
    $("admin").hidden = true; $("gate").hidden = false; $("keypad").firstChild.focus(); hint(msg);
    if (previous) api("/logout", {}, previous).catch(() => {});
    if (!document.hidden) sync();
  }
  async function sync() {
    const gen = generation;
    if (document.hidden || mode !== "login" || busy) return;
    try {
      const s = await api("/status");
      if (gen === generation && mode === "login") {
        refreshGate(s);
      }
    } catch {
      if (gen !== generation || mode !== "login") return;
      state = null; $("badge").textContent = "Mất kết nối"; $("meters").hidden = true;
      $("title").textContent = "Chưa kết nối được";
      $("message").textContent = "Kiểm tra bộ quản lý trên TV. Ứng dụng sẽ tự kết nối lại.";
    }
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
    return api("/command", {op, value, version: state.version, instance: state.instance});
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
      if (result.return_result && result.locked) return gate("Quyền xem đã thay đổi. Hãy kiểm tra lại.");
      if (["unlock", "new_session"].includes(op) && !result.locked) {
        if (!result.return_result) return exit(); // older monitor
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
      admin(result); hint(result.lock_reason === "manual" ? "Đang khóa thủ công." : result.lock_reason === "daily_quota" ? "Hãy cấp thêm giờ để tiếp tục." :
        result.lock_reason === "session_limit" ? "Chọn Bắt đầu phiên mới để tiếp tục." : "Đã lưu trên TV.");
    });
  }
  function admin(s) {
    mode = "admin"; state = s; draft = {...s}; $("admin").hidden = false; $("gate").hidden = true;
    $("badge").textContent = s.degraded ? "Cần kiểm tra" : s.enabled ? "Đang quản lý" : "Đã tạm tắt";
    $("summary").textContent = `Phiên: ${time(s.session_used_seconds)} đã dùng · còn ${time(s.session_remaining_seconds)}\nHôm nay: ${time(s.used_seconds_today)} đã dùng · còn ${time(s.remaining_seconds)}\nĐược cấp thêm: ${time(s.extra_seconds)}` +
      (s.calendar ? "" : "\nChưa xác minh giờ TV. Đang giữ ngày cũ.");
    if (s.apps) {
      const names = s.apps.filter(a => a.track).map(a => a.name);
      $("summary").textContent += "\nDùng chung: " + (names.length ? names[0].slice(0,20) + (names.length > 1 ? ` +${names.length-1}` : "") : "Chưa chọn ứng dụng");
    }
    $("actions").replaceChildren(); $("settings").replaceChildren(); hint("");
    if (!s.manual_lock && s.remaining_seconds > 0) button("actions", "Bắt đầu phiên mới", () => action("new_session"));
    button("actions", `Thêm ${s.extra_step_seconds / 60} phút hôm nay`, () => action("grant", s.extra_step_seconds));
    button("actions", s.enabled ? "Tạm tắt quản lý" : "Bật quản lý", () => action("configure", {enabled: !s.enabled}));
    button("actions", s.manual_lock ? "Gỡ khóa thủ công" : "Khóa ứng dụng", () => action(s.manual_lock ? "unlock" : "lock"));
    if (!s.calendar) {
      const today = new Date(Date.now() + 25200000).toISOString().slice(0, 10);
      button("actions", "Xác nhận ngày " + today, () => action("confirm_date", today));
    }
    const minutes = (v,d) => Math.max(60, Math.min(86400, v + d * 60));
    const fmt = v => v % 60 ? time(v) : `${v / 60} phút`;
    setting("Mỗi phiên", "session_limit_seconds", minutes, fmt);
    setting("Mỗi ngày", "daily_quota_seconds", minutes, fmt);
    setting("Mỗi lần cấp thêm", "extra_step_seconds", minutes, fmt);
    setting("Làm mới ngày", "reset_minute", (v,d) => (1440 + v + d * 15) % 1440, v => pad(Math.floor(v/60)) + ":" + pad(v%60));
    setting("Ảnh nền", "background", (v,d) => themes[(themes.indexOf(v)+d+4)%4], v => names[themes.indexOf(v)]);
    setting("Thời gian còn lại", "show_remaining", v => !v, v => v ? "Hiện" : "Ẩn");
    $("text").value = s.message; $("actions").firstChild.focus();
  }
  $("save").onclick = () => {
    const fields = {message: $("text").value.trim()};
    for (const k of ["session_limit_seconds", "daily_quota_seconds", "extra_step_seconds", "reset_minute", "background", "show_remaining"]) fields[k] = draft[k];
    action("configure", fields);
  };
  $("changePin").onclick = changePin; $("leave").onclick = () => gate(); $("home").onclick = exit;
  for (let i=0; i<6; i++) $("dots").appendChild(document.createElement("i"));
  for (const k of ["1","2","3","4","5","6","7","8","9","Xóa","0","OK"]) button("keypad", k, () => pinKey(k), k.length > 1 ? "small" : "");
  document.addEventListener("keydown", e => {
    const n = e.keyCode, a = document.activeElement;
    if ([461,27].includes(n)) { e.preventDefault(); return mode === "login" ? exit() : gate(); }
    if (mode !== "admin" && (/^\d$/.test(e.key) || n >= 48 && n <= 57 || n === 8)) {
      e.preventDefault(); if (!e.repeat) pinKey(n === 8 ? "Xóa" : n >= 48 && n <= 57 ? String(n - 48) : e.key); return;
    }
    if (n === 13 && a.tagName === "BUTTON") { e.preventDefault(); if (!e.repeat) a.click(); return; }
    if (![37,38,39,40].includes(n) || (a === $("text") && [37,39].includes(n))) return;
    e.preventDefault();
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
  gate(); setInterval(sync, 5000);
})();
