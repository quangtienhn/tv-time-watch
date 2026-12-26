"use strict";
// Offline preview. No access to HA, paired devices, browser storage or network.
(() => {
  const panel = document.querySelector("youtube-guard-panel");
  const root = panel.shadowRoot, field = id => root.getElementById(id);
  const result = document.querySelector("#result"), report = document.querySelector("#report");
  const initial = {
    instance:"a".repeat(24), version:1, enabled:true, ready:true, calendar:true, tracking:false,
    manual_lock:false, locked:false, lock_reason:null, degraded:false,
    session_limit_seconds:1800, daily_quota_seconds:3600, extra_step_seconds:600,
    used_seconds_today:1095, session_used_seconds:495, reset_minute:0, extra_seconds:0,
    message:"Đã đến giờ nghỉ. Hãy nhờ bố mẹ nhập mã để tiếp tục.", background:"mountains", show_remaining:true
  };
  let s = {...initial}, reads = 0, writes = 0, failure = 0, late, checks = 0;
  const demo = {
    user: {id:"preview", is_admin:true}, themes:{darkMode:false},
    async callApi(method, name, command) {
      if (name !== "youtube_guard") throw Error("Unexpected API");
      if (method === "GET") reads++;
      if (method === "POST") writes++;
      if (failure) throw Object.assign(new Error(), {status_code:failure});
      if (late) return late.promise;
      if (method === "POST") {
        if (command.version !== s.version || command.instance !== s.instance) throw Error("Stale write");
        switch (command.op) {
          case "unlock": case "lock": s.locked = s.manual_lock = command.op === "lock"; break;
          case "new_session": s.session_used_seconds = 0; break;
          case "grant": s.extra_seconds += command.value; break;
          case "configure": Object.assign(s, command.value); break;
          case "reset_pin": break; // Never retain even a derived value in the fixture.
          default: throw Error("Unexpected command");
        }
        s.version++;
      }
      return {...s, session_remaining_seconds:Math.max(0,s.session_limit_seconds - s.session_used_seconds),
        remaining_seconds:Math.max(0,s.daily_quota_seconds + s.extra_seconds - s.used_seconds_today)};
    }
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
    for (const width of [320,360,390,560,600,768,850,851,1024,1440]) {
      panel.style.width = width + "px";
      const visible = [...root.querySelectorAll("button,input,select,section,strong,h2,label")].filter(el => el.offsetHeight);
      const boxes = [...root.querySelectorAll("button,input,select")].filter(el => el.offsetHeight).map(bounds);
      const inside = visible.every(el => bounds(el).left >= bounds(panel).left-1 && bounds(el).right <= bounds(panel).right+1 &&
        (el.tagName === "INPUT" || el.scrollWidth <= el.clientWidth + 1));
      const separate = boxes.every((a,i) => a.height>=43.9 && boxes.slice(i+1).every(b =>
        a.bottom<=b.top+1 || a.top>=b.bottom-1 || a.right<=b.left+1 || a.left>=b.right-1));
      const columns = Math.abs(bounds(field("settings")).top - bounds(field("controls")).top) < 1 ? 2 : 1;
      check(inside && separate && panel.scrollWidth<=panel.clientWidth+1 && columns === (width>850 ? 2 : 1),
        `${mode}: ${width}px, ${columns} cột, không tràn/chồng, điều khiển ≥44px`);
    }
  }
  function edit(id, value) {
    field(id).value = value;
    field(id).dispatchEvent(new Event("input", {bubbles:true}));
  }
  async function test() {
    panel.style.height = "2400px";
    panel.hass = {callApi:demo.callApi};
    check(!panel.interval && !panel.state && !reads && !panel.offsetHeight, "Chờ xác nhận quyền quản trị trước khi đọc");
    theme(false);
    await Promise.resolve();
    check(reads === 1 && !writes && field("session").textContent === "21:45" && field("daily").textContent === "41:45", "Hai đồng hồ và lần đọc đầu");
    layoutChecks(false); layoutChecks(true);
    panel.style.width = "";
    panel.style.height = "";
    check([...root.querySelectorAll("input,select")].every(el => el.labels.length && el.labels[0].textContent.trim()) &&
      [...root.querySelectorAll("button")].every(el => el.getAttribute("aria-label") || el.textContent.trim()), "Nhãn cho ô nhập và nút");
    let toggled = false;
    panel.addEventListener("hass-toggle-menu", e => { toggled = e.composed && e.bubbles; }, {once:true});
    field("menu").click();
    check(toggled && reads===1 && !writes, "Đổi chủ đề và mở thanh bên không tạo thêm yêu cầu");
    for (const dark of [true,false]) {
      theme(dark);
      for (const suffix of ["", "@2x"]) {
        for (const name of ["icon", dark ? "dark_logo" : "logo"]) {
          const img = new Image();
          img.src = `custom_components/youtube_guard/brand/${name}${suffix}.png`;
          await img.decode();
          const scale = suffix ? 2 : 1;
          check(img.naturalHeight === 256*scale && img.naturalWidth === (name==="icon" ? 256 : 1028)*scale, `PNG ${name}${suffix}`);
        }
      }
    }
    await field("toggle").onclick();
    check(!s.enabled && field("status").textContent === "Đã tắt", "Tạm tắt");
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
    await field("reload").onclick();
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
    const saved = {...s}; s.version=0; await panel.load();
    check(field("grant").disabled && field("daily").textContent==="—" && !field("message").value, "Phục hồi không để lại thông tin cũ");
    s = saved; await panel.load();
    panel.hass = {...demo, user:{id:"member", is_admin:false}};
    check(!panel.interval && !panel.state && !field("message").value && !panel.offsetHeight, "Ngừng đọc và dọn bảng khi đổi sang tài khoản thường");
    panel.hass = demo; await Promise.resolve();
    late = Promise.withResolvers();
    const pending = panel.load();
    panel.remove();
    late.resolve(saved); late = null;
    await pending;
    check(!panel.interval && !panel.state && !field("message").value, "Bỏ qua phản hồi đến sau khi rời bảng");
    s = {...initial}; document.querySelector("#view").append(panel); await Promise.resolve();
    check(!panel.busy && !field("grant").disabled, "Gắn lại bảng đọc trạng thái mới");
    panel.scrollTop = 0;
    document.querySelector("#view").scrollTop = 0;
    result.textContent = `PASS · ${checks} kiểm tra`;
    document.querySelector("#theme").onclick = () => theme(!demo.themes.darkMode);
  }
  test().catch(e => { result.textContent = "FAIL · " + e.message; });
})();
