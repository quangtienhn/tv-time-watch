// The template and icons are constant. TV and user data are only assigned as text or values.
const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const minutes = (id, title) => `<label>${title}<input id="${id}" type="number" inputmode="numeric"
  required min="1" max="1440" step="1"></label>`;
const clock = (id, title) => `<div class="clock"><div>${title}</div><strong id="${id}">—</strong>
  <div class="track" aria-hidden="true"><div id="${id}Bar"></div></div><p id="${id}Used"></p></div>`;
const layout = `<style>
  :host {
    --ink:var(--primary-text-color,#192f37); --paper:var(--card-background-color,#fff);
    --accent:#076863; --on-accent:#fff; --warning:#964215;
    --sub:color-mix(in srgb,var(--ink) 76%,var(--paper));
    --line:color-mix(in srgb,var(--ink) 52%,var(--paper));
    --edge:color-mix(in srgb,var(--ink) 56%,var(--paper));
    --tint:color-mix(in srgb,var(--accent) 9%,var(--paper));
    display:block;height:100%;overflow:auto;container-type:inline-size;color-scheme:light;
    background:var(--primary-background-color,#f4f7f8);color:var(--ink);
    font:400 16px/1.45 var(--ha-font-family-body,system-ui,sans-serif);scroll-padding-block:88px;
  }
  :host([dark]) {--accent:#83e4d6;--on-accent:#063933;--warning:#ffbe86;color-scheme:dark;
    --line:color-mix(in srgb,var(--ink) 40%,var(--paper))}
  * {box-sizing:border-box;min-width:0}
  [hidden],:host([denied]) {display:none!important}
  svg {width:21px;height:21px;flex:none}
  h1,h2,p {margin:0}
  h1 {font-size:24px;letter-spacing:-.6px}
  h2 {display:flex;align-items:center;gap:10px;font-size:18px;line-height:1.4}
  h2 svg {color:var(--accent)}
  p {font-size:14px;color:var(--sub);overflow-wrap:anywhere}
  header {position:sticky;top:0;z-index:1;background:var(--paper);border-bottom:1px solid var(--line)}
  .toolbar,main {max-width:1056px;margin:auto;padding-inline:24px}
  .toolbar {display:flex;align-items:center;gap:10px;min-height:72px;padding-block:8px}
  .toolbar p {padding-left:12px;border-left:1px solid var(--line);margin-left:4px}
  #brand {width:32px;height:32px}
  #menu {border:0;padding:0;width:44px;margin-left:-10px;margin-right:4px}
  #reload {margin-left:auto}
  main,.card,.fields {display:grid;gap:18px}
  main {padding-block:24px 48px;grid-template-columns:2fr 3fr}
  .card {background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px;align-content:start}
  .wide {grid-column:1/-1}
  .summary {grid-template-columns:1fr 1fr 1fr;align-items:center;gap:0}
  .clock {padding-left:26px;margin-left:12px;border-left:1px solid var(--line);font-size:15px;font-weight:550}
  .clock strong {display:block;font:650 36px/1.3 system-ui,sans-serif;letter-spacing:-1px;font-variant-numeric:tabular-nums}
  .clock p {font-size:13px;font-weight:400;font-variant-numeric:tabular-nums}
  .track {border-radius:8px;height:6px;margin:8px 0;background:color-mix(in srgb,var(--ink) 13%,var(--paper));overflow:hidden}
  .track div {width:0;height:100%;background:var(--accent);border-radius:8px}
  #dailyBar {background:color-mix(in srgb,var(--accent) 48%,#5685ed)}
  #appEditor {display:grid;gap:16px}
  #detected {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #detected button {max-width:100%;font-size:14px;overflow-wrap:anywhere}
  .current,.appRow,.add,.appFooter {display:flex;align-items:center;gap:12px}
  .current {padding:12px 16px;border-radius:10px;background:var(--tint)}
  .current div,.appFooter p,.add label,.appRow label,.appRow label span {flex:1}
  .current strong,code {display:block;overflow-wrap:anywhere}
  code {font:13px/1.5 ui-monospace,monospace;color:var(--sub)}
  #appEditor button {width:auto}
  .appRow {padding:14px 0;border-bottom:1px solid var(--line)}
  .appRow:first-child {padding-top:0}
  .appRow label {display:flex;align-items:center;gap:12px}
  .appRow input {width:46%}
  .appRow [role=switch] {min-width:100px}
  [role=switch]::before {content:"";width:32px;height:18px;border-radius:12px;
    background:radial-gradient(circle at 9px 50%,var(--paper) 6px,transparent 7px) var(--sub)}
  [role=switch][aria-checked=true] {color:var(--accent);background:var(--tint);border-color:currentColor}
  [role=switch][aria-checked=true]::before {background:radial-gradient(circle at 23px 50%,var(--on-accent) 6px,transparent 7px) var(--accent)}
  .add {align-items:end}
  #appCount[data-empty] {color:var(--warning)}
  #status {display:inline-flex;align-items:center;gap:8px;padding:5px 12px;margin:8px 0;border-radius:20px;
    font-size:15px;font-weight:650;background:color-mix(in srgb,currentColor 10%,var(--paper));color:var(--sub)}
  #status::before {content:"";background:currentColor;border-radius:50%;width:8px;height:8px}
  #status[data-mode=ok] {color:var(--accent)}
  #status[data-mode=warn] {color:var(--warning)}
  .fields {grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:end}
  .actions {gap:10px}
  .grant {border-top:1px solid var(--line);padding-top:18px;grid-template-columns:1fr auto}
  .pin {grid-template-columns:1fr 1fr auto}
  label {display:grid;gap:6px;font-weight:550;font-size:14px;overflow-wrap:anywhere}
  button,input,select {font-family:inherit;font-size:16px;color:inherit;
    border:1px solid var(--edge);border-radius:9px;padding:9px 12px;background:var(--paper);min-height:44px;width:100%}
  input,select {font-weight:400;line-height:1.35}
  button {display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;
    font-size:15px;line-height:1.4;font-weight:600;overflow-wrap:anywhere}
  button:enabled:hover {border-color:var(--accent);background:var(--tint)}
  button.primary {color:var(--on-accent);background:var(--accent);border-color:var(--accent)}
  button.primary:enabled:hover {background:color-mix(in srgb,var(--accent) 90%,var(--ink))}
  :disabled {cursor:not-allowed;opacity:.6}
  :focus-visible {outline:3px solid var(--accent);outline-offset:3px}
  #reload,#save {width:auto;justify-self:end}
  #new_session {color:var(--accent);border-color:var(--accent)}
  #note {position:sticky;bottom:12px;grid-column:1/-1;justify-self:center;border:1px solid var(--accent);
    background:var(--tint);color:var(--ink);padding:12px 16px;font-size:15px;border-radius:10px;overflow-wrap:anywhere}
  #note:empty {display:none}
  #note[data-error] {border-color:var(--warning);background:color-mix(in srgb,var(--warning) 9%,var(--paper))}
  @container (max-width:850px) {
    main {grid-template-columns:1fr;padding-block:16px 32px;gap:14px}
    main,.toolbar {padding-inline:16px}
    .card {padding:18px;gap:16px}
    .summary {grid-template-columns:1fr 1fr;align-items:start}
    .summary>div:first-child {grid-column:1/-1;border-bottom:1px solid var(--line);padding-bottom:12px}
    .summary h2 {display:inline-block;margin-right:12px}
    .clock {padding:0;margin:0;border:0}
    .toolbar {min-height:60px}
    .toolbar p {display:none}
    .appRow label {display:grid;gap:6px}
    .appRow input {width:100%}
  }
  @container (max-width:560px) {
    .toolbar,main {padding-inline:12px}
    .card {padding:16px}
    .toolbar {gap:8px}
    #reload {width:44px;padding:0}
    #reload span {display:none}
    #save {width:100%}
    .fields {gap:12px}
    .pin,.settings {grid-template-columns:1fr}
    h1 {font-size:20px}
    .current,.appFooter {align-items:stretch;flex-direction:column}
    .appRow {display:grid;grid-template-columns:1fr auto;gap:8px}
    .appRow label {grid-column:1/-1}
    .clock strong {font-size:clamp(23px,7.6cqi,32px)}
    .clock {font-size:14px}
    button {padding-inline:8px}
  }
  @container (max-width:360px) {
    #brand {display:none}
    .card {padding:12px;gap:12px}
    .grant {grid-template-columns:1fr}
    .clock {font-size:13px}
  }
</style>
<header lang="vi"><div class="toolbar">
  <button id="menu" aria-label="Thanh bên">${icon("M3 6h18M3 12h18M3 18h18")}</button>
  <svg id="brand" aria-hidden="true" viewBox="0 0 44 44" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round">
    <rect x="2" y="5" width="40" height="30" rx="6"/><path d="M22 12v9l7 4M14 40h16"/>
  </svg>
  <h1>TV Time Watch</h1><p>Giờ xem của gia đình</p>
  <button id="reload" aria-label="Đọc lại từ TV" title="Đọc lại từ TV">${icon("M20 11a8 8 0 1 0-2 6M20 4v7h-7")}<span>Đọc lại từ TV</span></button>
</div></header>
<main lang="vi">
  <section class="card summary wide" aria-labelledby="overview">
    <div><h2 id="overview">Quản lý giờ xem</h2><div id="status" role="status">Đang kết nối…</div><p id="detail"></p></div>
    ${clock("session", "Còn trong phiên")}${clock("daily", "Còn hôm nay")}
  </section>
  <section class="card wide" aria-labelledby="appsTitle">
    <h2 id="appsTitle">${icon("M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z")}Ứng dụng tính giờ</h2>
    <p id="legacy" hidden>TV không trả về danh sách ứng dụng. Kiểm tra phiên bản ứng dụng và bộ theo dõi TV Time Watch trên TV.</p>
    <div id="appEditor" hidden>
      <div class="current"><div><p>Đang hiển thị trên TV</p><strong id="foreground"></strong><code id="foregroundId"></code><p id="tracking"></p></div>
        <button id="addCurrent" hidden>Thêm ứng dụng này</button></div>
      <p>Các ứng dụng đang bật dùng chung thời gian mỗi phiên và mỗi ngày. Mở ứng dụng trên TV để lấy ID hoặc nhập ID bên dưới.</p>
      <div id="detected" hidden></div>
      <template id="appRow"><div class="appRow">
        <label><span>Tên ứng dụng<code></code></span><input maxlength="32" placeholder="Dùng ID làm tên"></label>
        <button role="switch"></button><button>Bỏ</button>
      </div></template>
      <div id="appList"></div>
      <div class="add"><label>ID ứng dụng webOS<input id="appId" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Ví dụ: youtube.leanback.v4"></label>
        <button id="addApp" type="button">Thêm</button></div>
      <div class="appFooter"><p id="appCount" role="status"></p><button id="saveApps" class="primary">Lưu danh sách</button></div>
    </div>
  </section>
  <section class="card" aria-labelledby="controls">
    <h2 id="controls">${icon("M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0")}Điều khiển</h2>
    <div class="fields actions">
      <button id="toggle">Tạm tắt</button><button id="lock">Khóa</button><button id="unlock" hidden>Mở khóa</button>
      <button id="new_session" class="wide" aria-describedby="sessionHint">${icon("M4 12a8 8 0 1 1 2 5M4 5v7h7M12 8v5l3 2")}Phiên mới</button>
    </div>
    <p id="sessionHint">Phiên mới bắt đầu lại từ 0 phút đã xem. Tổng thời gian đã dùng hôm nay vẫn được giữ.</p>
    <div class="fields grant">${minutes("grantM", "Số phút cấp thêm")}
      <button id="grant" class="primary" aria-describedby="grantHint">${icon("M5 12h14M12 5v14")}Cấp thêm</button>
    </div>
    <p id="grantHint">Phút cấp thêm chỉ tăng hạn mức hôm nay. Nếu đã hết phiên, hãy chọn Phiên mới.</p>
  </section>
  <section class="card" aria-labelledby="settings">
    <h2 id="settings">${icon("M3 4h18v13H3zM8 21h8M12 17v4")}Cài đặt trên TV</h2>
    <div class="fields settings">
      ${minutes("limit", "Phút mỗi phiên")}${minutes("quota", "Phút mỗi ngày")}
      ${minutes("step", "Phút mỗi lần cấp")}<label>Giờ làm mới (UTC+7)<input id="reset" type="time" required></label>
      <label>Ảnh nền<select id="background"><option value="mountains">Hoàng hôn</option><option value="ocean">Biển</option>
        <option value="night">Đêm</option><option value="custom">Ảnh riêng trên TV</option></select></label>
      <label>Thời gian còn lại<select id="show"><option value="yes">Hiện</option><option value="no">Ẩn</option></select></label>
      <label class="wide">Lời nhắc trên màn hình khóa<input id="message" required maxlength="120"></label>
      <button id="save" class="primary wide">Lưu cài đặt</button>
    </div>
  </section>
  <section class="card wide" aria-labelledby="parent">
    <h2 id="parent">${icon("M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3")}Mã PIN phụ huynh</h2>
    <p id="pinHint">Dùng HTTPS để đặt lại mã gồm 6 chữ số. Mã mới sẽ thay thế mã hiện tại trên TV.</p>
    <div class="fields pin">
      <label>PIN mới<input id="new" type="password" inputmode="numeric" autocomplete="off" maxlength="6"></label>
      <label>Nhập lại PIN<input id="repeat" type="password" inputmode="numeric" autocomplete="off" maxlength="6"></label>
      <button id="pin" aria-describedby="pinHint">Đặt lại PIN</button>
    </div>
  </section>
  <div id="note" role="status" aria-atomic="true"></div>
</main>`;

const fmt = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");

// Immediate feedback only. The monitor also checks installed app metadata.
function selectable(id) {
  return typeof id === "string" && id.length <= 64 && /^[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/.test(id) &&
    !/^com\.mbs\.communityhome(?:helper)?$/i.test(id) &&
    !/^(?:none|other|system|home|launcher|screensaver|com\.local\.tvtimewatch|io\.github\.xrogers\.lgtvassist|com\.lginputmapper\.app)$/i.test(id) &&
    !/^(?:com\.(?:webos|palm|lge|lg|webosbrew|homebrew)|(?:org\.)?webos)(?:\.|$)|(?:^|[.\-_])(?:screensaver|screen-saver|launcher|openlauncher)(?:[.\-_]|$)/i.test(id);
}

async function verifier(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2", salt, iterations:600000, hash:"SHA-256"}, key, 256);
  return {salt:hex(salt), digest:hex(bits)};
}

class TVTimeWatchPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"}).innerHTML = layout;
    const $ = this.$ = id => this.shadowRoot.getElementById(id);
    this.generation = 0;
    this.visibility = () => {
      if (document.hidden) this.clearPin();
      else this.load();
    };
    $("menu").onclick = () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", {bubbles:true, composed:true}));
    $("reload").onclick = () => this.load(true);
    $("addApp").onclick = () => this.addApp($("appId").value.trim());
    $("appId").onkeydown = e => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("addApp").click(); }
    };
    $("addCurrent").onclick = () => this.addApp(this.state.foreground);
    $("saveApps").onclick = () => {
      if ($("appId").value.trim()) {
        $("appId").focus();
        return this.note("Chọn Thêm hoặc xóa ID chưa thêm trước khi lưu.", true);
      }
      const apps = this.draftApps.map(({id,name,track}) => ({id, name:name.trim() || id, track}));
      const invalid = apps.findIndex(a => /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(a.name));
      if (invalid >= 0) {
        $("appList").querySelectorAll("input")[invalid].focus();
        return this.note("Tên ứng dụng chứa ký tự không hợp lệ.", true);
      }
      return this.send("configure", {apps});
    };
    for (const id of ["lock", "unlock", "new_session"]) $(id).onclick = () => this.send(id);
    $("toggle").onclick = () => this.send("configure", {enabled:!this.state.enabled});
    $("grant").onclick = () => {
      const amount = $("grantM").valueAsNumber * 60;
      if (!$("grantM").checkValidity() || amount + this.state.extra_seconds > 86400) {
        $("grantM").focus();
        return this.note("Nhập số phút nguyên từ 1 đến 1440. Tổng cấp thêm mỗi ngày tối đa 1440 phút.", true);
      }
      return this.send("grant", amount);
    };
    this.shadowRoot.querySelector(".settings").addEventListener("input", () => { this.editing = true; }, true);
    $("save").onclick = () => {
      const invalid = ["limit", "quota", "step", "reset", "message"].map($).find(el => !el.checkValidity() || !el.value.trim());
      if (invalid) {
        invalid.focus();
        return this.note("Kiểm tra số phút nguyên (1–1440), giờ làm mới và lời nhắc.", true);
      }
      const [h, m] = $("reset").value.split(":").map(Number);
      return this.send("configure", {daily_quota_seconds:+$("quota").value * 60, session_limit_seconds:+$("limit").value * 60,
        extra_step_seconds:+$("step").value * 60, reset_minute:h * 60 + m, message:$("message").value.trim(),
        background:$("background").value, show_remaining:$("show").value === "yes"});
    };
    $("pin").onclick = () => {
      const pin = $("new").value, match = pin === $("repeat").value;
      this.clearPin();
      if (!match || !/^\d{6}$/.test(pin)) {
        $("new").focus();
        return this.note("Nhập hai mã giống nhau gồm 6 chữ số.", true);
      }
      return this.send("reset_pin", () => verifier(pin));
    };
    this.controls();
  }

  set hass(value) {
    const adminId = value?.user?.is_admin === true ? value.user.id : null;
    if (this.ha && this.adminId !== adminId) this.stop();
    this.adminId = adminId;
    this.ha = value;
    this.toggleAttribute("denied", !adminId);
    this.toggleAttribute("dark", value?.themes?.darkMode ?? matchMedia("(prefers-color-scheme: dark)").matches);
    if (this.isConnected) this.start();
  }
  connectedCallback() { this.start(); }
  disconnectedCallback() { this.stop(); }
  start() {
    if (!this.adminId || this.interval) return;
    document.addEventListener("visibilitychange", this.visibility);
    this.interval = setInterval(() => this.load(), 10000);
    this.load();
  }
  stop() {
    clearInterval(this.interval);
    this.interval = null;
    document.removeEventListener("visibilitychange", this.visibility);
    this.generation++;
    this.busy = this.writing = this.editing = this.stale = this.offline = false;
    this.clearState();
    this.note("");
  }
  clearPin() { this.$("new").value = this.$("repeat").value = ""; }
  clearState() {
    this.state = null;
    this.editing = this.editingApps = this.stale = false;
    this.draftApps = [];
    this.$("appList").replaceChildren();
    this.$("detected").replaceChildren();
    this.suggestions = null;
    this.$("appEditor").hidden = this.$("legacy").hidden = true;
    for (const id of ["foreground", "foregroundId", "tracking", "appCount"]) this.$(id).textContent = "";
    for (const el of this.shadowRoot.querySelectorAll("input,select")) el.value = "";
    this.status("Đang kết nối…", "", "");
    this.meter("session"); this.meter("daily");
    this.controls();
  }
  note(text, error = false) {
    const el = this.$("note");
    el.toggleAttribute("data-error", error);
    el.textContent = text;
  }
  controls() {
    const s = this.state;
    const blocked = !s?.version || this.stale || this.offline || this.writing;
    for (const el of this.shadowRoot.querySelectorAll("main button,main input,main select")) el.disabled = !!blocked;
    this.$("reload").disabled = !!this.writing;
    if (!blocked) {
      const full = this.draftApps.length >= 12;
      for (const id of ["addApp", "addCurrent"]) this.$(id).disabled = full || !s.apps;
      for (const b of this.$("detected").children) if (b.tagName === "BUTTON") b.disabled = full || !s.apps;
      this.$("saveApps").disabled = !this.editingApps || !s.apps;
      this.$("new_session").disabled = s.manual_lock || !s.remaining_seconds;
      this.$("grant").disabled = s.extra_seconds >= 86400;
      if (!window.isSecureContext || !crypto.subtle) {
        for (const id of ["new", "repeat", "pin"]) this.$(id).disabled = true;
      }
    }
  }
  addApp(id) {
    const $ = this.$;
    if (!id || !selectable(id) || this.draftApps.length >= 12) {
      $("appId").focus();
      return this.note("Dùng ID ứng dụng thường, tối đa 64 ký tự, gồm chữ, số, dấu chấm, gạch nối hoặc gạch dưới.", true);
    }
    const index = this.draftApps.findIndex(a => a.id === id);
    if (index >= 0) {
      $("appList").querySelectorAll("input")[index].focus();
      return this.note("ID này đã có trong danh sách.", true);
    }
    if ($("appId").value.trim() === id) $("appId").value = "";
    this.draftApps.push({id, name:"", track:true});
    this.editingApps = true;
    this.drawApps();
    $("appList").lastChild.querySelector("input").focus();
    this.note("Có thể đặt tên cho ứng dụng. Chọn Lưu danh sách để áp dụng.");
  }
  drawApps() {
    const $ = this.$;
    $("appList").replaceChildren();
    for (const app of this.draftApps) {
      const row = $("appRow").content.firstElementChild.cloneNode(true);
      const name = row.querySelector("input"), [toggle, remove] = row.querySelectorAll("button");
      row.querySelector("code").textContent = app.id;
      name.value = app.name === app.id ? "" : app.name;
      name.oninput = () => { app.name = name.value; this.editingApps = true; this.appStatus(); };
      toggle.setAttribute("aria-label", `Tính giờ ${app.id}`);
      const sync = () => {
        toggle.setAttribute("aria-checked", String(app.track));
        toggle.textContent = app.track ? "Bật" : "Tắt";
      };
      sync();
      toggle.onclick = () => { app.track = !app.track; this.editingApps = true; sync(); this.appStatus(); };
      remove.setAttribute("aria-label", `Bỏ ${app.id} khỏi danh sách`);
      remove.onclick = () => {
        this.draftApps = this.draftApps.filter(a => a !== app);
        this.editingApps = true;
        this.drawApps();
        $("appId").focus();
      };
      $("appList").append(row);
    }
    this.appStatus();
  }
  appStatus() {
    const $ = this.$, s = this.state, id = s.foreground;
    const current = s.apps.find(a => a.id === id);
    $("foreground").textContent = current?.name || id || "Chưa xác định";
    $("foregroundId").textContent = current && current.name !== id ? id : "";
    $("tracking").textContent = !s.ready ? "Đang đồng bộ" : s.tracking ? "Đang tính giờ" :
      !s.enabled ? "Đã tạm tắt quản lý" : !current?.track ? "Không tính giờ" : s.locked ? "Đã khóa" : "Đang chờ xác nhận";
    $("addCurrent").hidden = !s.ready || !s.selectable || !selectable(id) || this.draftApps.some(a => a.id === id);
    const options = (s.detected || []).filter(item => selectable(item) && item !== id && !this.draftApps.some(a => a.id === item));
    if (this.suggestions !== options.join(",")) {
      this.suggestions = options.join(",");
      $("detected").hidden = !options.length;
      $("detected").replaceChildren("Đã phát hiện:");
      for (const item of options) {
        const button = document.createElement("button");
        button.textContent = `+ ${item}`;
        button.onclick = () => this.addApp(item);
        $("detected").append(button);
      }
    }
    const count = this.draftApps.filter(a => a.track).length;
    $("appCount").toggleAttribute("data-empty", !count);
    $("appCount").textContent = (count ? `${count} đang bật` : "Không ứng dụng nào sẽ bị giới hạn") +
      ` · ${this.draftApps.length}/12 ứng dụng` + (this.editingApps ? " · Chưa lưu" : "");
    this.controls();
  }
  status(label, detail, mode) {
    const el = this.$("status");
    if (el.textContent !== label) el.textContent = label;
    el.dataset.mode = mode;
    this.$("detail").textContent = detail;
  }
  meter(id, left, used, limit, extra = 0) {
    const $ = this.$;
    $(id).textContent = limit ? fmt(left) : "—";
    $(id + "Bar").style.width = limit ? `${Math.min(100, left / (limit + extra) * 100)}%` : "0";
    $(id + "Used").textContent = limit ? `Đã dùng ${fmt(used)} / ${fmt(limit)}` + (extra ? ` + ${fmt(extra)}` : "") : "";
  }
  render(s, refresh = false, ownWrite = false) {
    const $ = this.$, old = this.state;
    const changed = old && (old.version !== s.version || old.instance !== s.instance);
    if (refresh) this.stale = this.editing = this.editingApps = false;
    if (changed && (this.editing || this.editingApps) && !ownWrite) this.stale = true;
    if (changed || refresh) this.clearPin();
    this.offline = false;
    if (!s.version) {
      this.clearState();
      this.status("Cần kiểm tra", "Cần khôi phục dữ liệu trên TV.", "warn");
      return;
    }
    this.state = s;
    $("legacy").hidden = !!s.apps;
    $("appEditor").hidden = !s.apps;
    if (refresh) $("appId").value = "";
    if (!s.apps) {
      this.draftApps = [];
      $("appList").replaceChildren();
    } else if (!this.editingApps && (refresh || !old?.apps || changed)) {
      this.draftApps = s.apps.map(a => ({...a}));
      this.drawApps();
    } else this.appStatus();
    const reason = {session_limit:"Đã hết giờ của phiên", daily_quota:"Đã hết giờ hôm nay", manual:"Đang khóa thủ công"}[s.lock_reason];
    const detail = !s.enabled ? "Tạm ngừng tính giờ" : reason || (s.tracking ? "Đang tính giờ xem" : "Chưa tính giờ xem");
    this.status(s.degraded ? "Cần kiểm tra" : !s.enabled ? "Đã tắt" : s.locked ? "Đã khóa" : "Đang bật",
      `${detail} · phút:giây` + (s.calendar ? "" : " · Giờ TV chưa xác minh"),
      s.degraded || (s.enabled && s.locked) ? "warn" : s.enabled ? "ok" : "");
    this.meter("session", s.session_remaining_seconds, s.session_used_seconds, s.session_limit_seconds);
    this.meter("daily", s.remaining_seconds, s.used_seconds_today, s.daily_quota_seconds, s.extra_seconds);
    $("toggle").textContent = s.enabled ? "Tạm tắt" : "Bật quản lý";
    $("lock").hidden = s.manual_lock;
    $("unlock").hidden = !s.manual_lock;
    $("sessionHint").textContent = s.manual_lock ? "Mở khóa chỉ gỡ khóa thủ công. Hạn mức phiên và ngày vẫn áp dụng." :
      "Phiên mới bắt đầu lại từ 0 phút đã xem. Tổng thời gian đã dùng hôm nay vẫn được giữ.";
    if (!this.editing && (refresh || !old || changed)) {
      $("limit").value = s.session_limit_seconds / 60;
      $("quota").value = s.daily_quota_seconds / 60;
      $("step").value = s.extra_step_seconds / 60;
      $("reset").value = [Math.floor(s.reset_minute / 60), s.reset_minute % 60].map(n => String(n).padStart(2,"0")).join(":");
      $("message").value = s.message;
      $("background").value = s.background;
      $("show").value = s.show_remaining ? "yes" : "no";
    }
    if (refresh || old?.extra_step_seconds !== s.extra_step_seconds) $("grantM").value = s.extra_step_seconds / 60;
    if (this.stale) this.note("Dữ liệu đã thay đổi hoặc lệnh chưa được xác nhận. Chọn Đọc lại từ TV để bỏ bản sửa và kiểm tra.", true);
  }

  async load(refresh = false) {
    if (this.busy || document.hidden || !this.interval) return;
    const generation = this.generation;
    this.busy = true;
    if (refresh) {
      this.clearPin();
      this.writing = true;
      this.controls();
    }
    try {
      const s = await this.ha.callApi("GET", "tv_time_watch");
      if (generation !== this.generation) return;
      if (refresh || this.offline || !this.stale) this.note("");
      this.render(s, refresh);
    } catch (err) {
      if (generation !== this.generation) return;
      this.offline = true;
      this.clearPin();
      if ([401, 403, 404].includes(err?.status_code)) this.clearState();
      this.status("Mất kết nối", "Dữ liệu có thể đã cũ.", "warn");
      this.note("Kiểm tra TV và quyền quản trị. TV Time Watch sẽ tự đọc lại.", true);
    } finally {
      if (generation === this.generation) { this.busy = this.writing = false; this.controls(); }
    }
  }

  async send(op, value) {
    if (!this.interval || this.busy || !this.state || this.stale || this.offline || document.hidden) return this.note("Đang cập nhật. Vui lòng thử lại.", true);
    const {version, instance} = this.state, generation = this.generation;
    const focus = this.shadowRoot.activeElement;
    this.busy = this.writing = true;
    this.controls();
    try {
      if (op === "reset_pin") value = await value();
      if (generation !== this.generation || document.hidden) return;
      const s = await this.ha.callApi("POST", "tv_time_watch", {op, value, version, instance});
      if (generation !== this.generation) return;
      if (op === "configure" && value.apps) this.editingApps = false;
      else if (op === "configure" && !Object.hasOwn(value, "enabled")) this.editing = false;
      this.render(s, false, true);
      this.note(op === "grant" ? `Đã cấp thêm ${value / 60} phút hôm nay.` : "TV đã xác nhận thay đổi.");
    } catch (err) {
      if (generation !== this.generation) return;
      this.clearPin();
      if (op === "configure" && value.apps && err?.status_code === 400)
        return this.note("TV chưa chấp nhận danh sách. Kiểm tra ID và thử tắt ứng dụng chưa cài hoặc không được hỗ trợ.", true);
      this.stale = true;
      this.note("Chưa xác nhận thay đổi. Chọn Đọc lại từ TV trước khi thao tác tiếp.", true);
    } finally {
      if (generation === this.generation) {
        this.busy = this.writing = false;
        this.controls();
        if (focus && !this.shadowRoot.activeElement) {
          const next = focus.hidden ? this.$(op === "lock" ? "unlock" : "lock") : focus;
          (next.disabled ? this.$("reload") : next).focus({preventScroll:true});
        }
      }
    }
  }
}
if (!customElements.get("tv-time-watch-panel")) customElements.define("tv-time-watch-panel", TVTimeWatchPanel);
