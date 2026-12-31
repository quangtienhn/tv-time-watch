// The template and icons are constant. TV and user data are only assigned as text or values.
const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const minutes = (id, title, min=1, max=1440) => `<label>${title}<input id="${id}" type="number" inputmode="numeric"
  required min="${min}" max="${max}" step="1"></label>`;
const clock = (id, title) => `<div class="clock"><div>${title}</div><strong id="${id}">—</strong>
  <div class="track" aria-hidden="true"><div id="${id}Bar"></div></div><p id="${id}Used"></p></div>`;
const layout = `<style>
  :host {
    --ink:var(--primary-text-color,#192f37); --paper:var(--card-background-color,#fff);
    --accent:#076863; --on-accent:#fff; --warning:#964215;
    --sub:color-mix(in srgb,var(--ink) 76%,var(--paper));
    --line:color-mix(in srgb,var(--ink) 56%,var(--paper));
    --edge:color-mix(in srgb,var(--ink) 62%,var(--paper));
    --tint:color-mix(in srgb,var(--accent) 9%,var(--paper));
    display:block;height:100%;overflow:auto;container-type:inline-size;color-scheme:light;
    background:var(--primary-background-color,#f4f7f8);color:var(--ink);
    font:400 16px/1.45 var(--ha-font-family-body,system-ui,sans-serif);scroll-padding-block:88px;
  }
  :host([dark]) {--accent:#83e4d6;--on-accent:#063933;--warning:#ffbe86;color-scheme:dark;
    --line:color-mix(in srgb,var(--ink) 48%,var(--paper))}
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
  #reload[aria-busy=true] svg {animation:reading 1s linear infinite}
  @keyframes reading {to {transform:rotate(360deg)}}
  @media (prefers-reduced-motion:reduce) {#reload[aria-busy=true] svg {animation:none}}
  main,.card,.fields {display:grid;gap:18px}
  main {padding-block:24px 48px;grid-template-columns:minmax(0,1fr)}
  .card {background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px;align-content:start}
  .wide {grid-column:1/-1}
  footer {text-align:right;font-size:12px;color:var(--secondary-text-color,var(--sub));overflow-wrap:anywhere}
  footer a {display:inline-block;max-width:100%;color:inherit;text-underline-offset:2px}
  .summary {grid-template-columns:1fr 1fr 1fr;align-items:center;gap:0}
  .clock {padding-left:26px;margin-left:12px;border-left:1px solid var(--line);font-size:15px;font-weight:550}
  .clock strong {display:block;font:650 36px/1.3 system-ui,sans-serif;letter-spacing:-1px;font-variant-numeric:tabular-nums}
  .clock p {font-size:13px;font-weight:400;font-variant-numeric:tabular-nums}
  .track {border-radius:8px;height:6px;margin:8px 0;background:color-mix(in srgb,var(--ink) 13%,var(--paper));overflow:hidden}
  .track div {width:0;height:100%;background:var(--accent);border-radius:8px}
  #dailyBar {background:color-mix(in srgb,var(--accent) 48%,#5685ed)}
  #appEditor {display:grid;gap:16px}
  summary {color:var(--accent);cursor:pointer;font-weight:600;padding:10px 0}
  #results {max-height:300px;overflow:auto;overscroll-behavior:contain}
  #results label {display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding:8px 4px}
  #results input {width:22px;flex:none;margin:0;accent-color:var(--accent)}
  #results span {flex:1}
  #scanInfo,#scanError {margin-top:6px}
  #quick,.choices {display:flex;gap:8px;flex-wrap:wrap}
  #quick button {width:auto;flex:1;padding-inline:8px}
  #quick [aria-pressed=true] {background:var(--tint);color:var(--accent);border-color:currentColor}
  .choices {align-items:center}
  #freePill {display:inline-block;margin-top:8px;border-radius:20px;padding:6px 12px;color:var(--accent);background:var(--tint);font-weight:600}
  #catalog {display:grid;gap:8px;border:1px solid var(--line);border-radius:10px;padding:12px}
  #catalog button {justify-self:end}
  .clock strong {overflow-wrap:anywhere}
  #uploadBox,.parent {border-top:1px solid var(--line);padding-top:14px}
  #photo {margin-block:8px}
  #photoPreview {display:block;max-width:100%;max-height:160px;border-radius:10px;margin-block:8px}
  #notice,#scanError {color:var(--warning)}
  #pendingConfig>div {border-top:1px solid var(--line);padding-top:10px;margin-top:10px;display:grid;gap:8px}
  #pendingConfig button {font-size:13px;padding:7px}
  #detected {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #detected button {max-width:100%;font-size:14px;overflow-wrap:anywhere}
  .current,.appRow,.add,.appFooter {display:flex;align-items:center;gap:12px}
  .current {padding:12px 16px;border:1px solid var(--line);border-radius:10px;background:var(--tint)}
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
  .controlGrid {display:grid;grid-template-columns:1fr 1fr;gap:22px}
  .group {display:grid;gap:14px;align-content:start}
  .controlGrid>.group+.group {border-left:1px solid var(--line);padding-left:22px}
  .actions {gap:10px}
  .grant {grid-template-columns:1fr auto}
  .controlGrid .group p+.fields {border-top:1px solid var(--line);padding-top:14px}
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
    main {padding-block:16px 32px;gap:14px}
    .controlGrid {grid-template-columns:1fr;gap:14px}
    .controlGrid>.group+.group {border-left:0;padding-left:0;border-top:1px solid var(--line);padding-top:14px}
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
    <div><h2 id="overview">Tổng quan</h2><p id="connection" role="status">Chưa xác minh kết nối Monitor</p>
      <p id="connectionAge"></p><p id="monitorHealth"></p><div id="status" role="status">Đang kết nối…</div><p id="detail"></p>
      <p id="powerSource"></p><p id="sync" role="status"></p>
      <div id="pendingConfig" role="group" aria-label="Cấu hình chờ đồng bộ"></div>
      <p id="freePill" hidden></p><p id="notice"></p></div>
    ${clock("session", "Còn trong phiên")}${clock("daily", "Còn hôm nay")}
  </section>
  <section class="card wide" aria-labelledby="controls">
    <h2 id="controls">${icon("M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0")}Điều khiển</h2>
    <div class="controlGrid">
      <div class="group">
        <div id="quick" aria-label="Chọn số phút cấp thêm"></div>
        <div class="fields grant">${minutes("grantM", "Số phút cấp thêm")}
          <button id="grant" class="primary" aria-describedby="grantHint">${icon("M5 12h14M12 5v14")}Cấp thêm</button>
        </div>
        <p id="grantHint">Cấp thêm cho cả phiên và ngày. Giờ ngủ và khóa thủ công vẫn áp dụng.</p>
        <div class="fields grant"><label>Xem tự do<select id="duration"><option value="30">30 phút</option><option value="60">1 giờ</option>
          <option value="120" selected>2 giờ</option><option value="180">3 giờ</option></select></label>
          <button id="parent_free">Xem 2 giờ</button><button id="stop_parent_free" hidden>Tắt xem 2 giờ</button></div>
        <p>Không tính giờ và tạm bỏ qua giờ ngủ. Khóa thủ công vẫn có hiệu lực.</p>
      </div>
      <div class="group">
        <div class="fields actions">
          <button id="toggle">Tạm tắt</button><button id="lock">Khóa</button><button id="unlock" hidden>Mở khóa</button>
          <button id="new_session" class="wide" aria-describedby="sessionHint">${icon("M4 12a8 8 0 1 1 2 5M4 5v7h7M12 8v5l3 2")}Phiên mới</button>
        </div>
        <p id="sessionHint">Phiên mới bắt đầu lại từ 0 phút đã xem. Tổng thời gian đã dùng hôm nay vẫn được giữ.</p>
        <div class="fields"><button id="reset_bonus">Xóa phút thưởng</button><button id="reset_day">Đặt lại ngày</button></div>
      </div>
    </div>
  </section>
  <section class="card wide" aria-labelledby="appsTitle">
    <h2 id="appsTitle">${icon("M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z")}Ứng dụng tính giờ</h2>
    <p id="legacy" hidden>TV không trả về danh sách ứng dụng. Kiểm tra phiên bản ứng dụng và bộ theo dõi TV Time Watch trên TV.</p>
    <div id="appEditor" hidden>
      <div class="current">${icon("M3 4h18v13H3zM8 21h8M12 17v4")}<div><p id="foregroundLabel">Ứng dụng Monitor ghi nhận</p><strong id="foreground"></strong><code id="foregroundId"></code><p id="tracking"></p><p id="managed"></p><p id="lastForeground"></p></div>
        <div class="choices"><button id="detect">Phát hiện ngay</button><button id="addCurrent" hidden>Thêm vào bản nháp</button>
          <button id="addSave" class="primary" hidden>Thêm và lưu</button></div></div>
      <p>Các ứng dụng đang bật dùng chung thời gian mỗi phiên và mỗi ngày.</p>
      <div><button id="scan">${icon("M10 4a6 6 0 1 1 0 12a6 6 0 1 1 0-12M15 15l6 6")}Quét ứng dụng trên TV</button>
        <p id="scanInfo" role="status"></p><p id="scanError" role="alert"></p></div>
      <div id="catalog" hidden>
        <label>Tìm theo tên hoặc ID<input id="filter" type="search" autocomplete="off"></label>
        <div id="results"></div><div class="choices"><button id="closeScan">Hủy chọn</button><button id="applyScan">Thêm vào bản nháp</button></div>
      </div>
      <div id="detected" hidden></div>
      <template id="appRow"><div class="appRow">
        <label><span>Tên ứng dụng<code></code></span><input maxlength="32" placeholder="Dùng ID làm tên"></label>
        <button role="switch"></button><button>Bỏ</button>
      </div></template>
      <div id="appList"></div>
      <details id="manual"><summary>Thêm ứng dụng bằng ID thủ công</summary>
        <div class="add"><label>ID ứng dụng webOS<input id="appId" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Ví dụ: youtube.leanback.v4"></label>
          <button id="addApp" type="button">Thêm</button></div></details>
      <div class="appFooter"><p id="appCount" role="status"></p><button id="saveApps" class="primary">Lưu danh sách</button></div>
    </div>
  </section>
  <section class="card wide" aria-labelledby="settings">
    <h2 id="settings">${icon("M3 4h18v13H3zM8 21h8M12 17v4")}Cài đặt trên TV</h2>
    <div class="fields settings">
      <p class="wide">0 phút: không giới hạn. Giờ địa phương UTC+7.</p>
      ${minutes("limit", "Phiên · thứ Hai–Sáu",0)}${minutes("quota", "Ngày · thứ Hai–Sáu",0)}
      ${minutes("weekLimit", "Phiên · cuối tuần",0)}${minutes("weekQuota", "Ngày · cuối tuần",0)}
      ${minutes("gap", "Nghỉ trước phiên mới (0: tắt)",0,60)}
      <p id="restInfo" class="wide">0: tắt tự làm mới phiên. Nghỉ dương do Monitor thực thi, không phải timer của HA.</p>
      <label>Giờ ngủ<select id="sleep"><option value="off">Tắt</option><option value="on">Bật</option></select></label>
      <label>Bắt đầu ngủ<input id="sleepStart" type="time" required></label><label>Mở lại<input id="sleepEnd" type="time" required></label>
      <label class="wide">Mức cấp nhanh (tối đa 8, cách nhau bằng dấu phẩy)<input id="options" maxlength="48" required></label>
      ${minutes("step", "Mức cấp mặc định trên TV và HA (phút)")}<label>Giờ làm mới (UTC+7)<input id="reset" type="time" required></label>
      <label>Ảnh nền<select id="background"><option value="mountains">Hoàng hôn</option><option value="ocean">Biển</option>
        <option value="night">Đêm</option><option value="custom">Ảnh riêng</option></select></label>
      <label>Thời gian còn lại<select id="show"><option value="yes">Hiện</option><option value="no">Ẩn</option></select></label>
      <label class="wide">Lời nhắc trên màn hình khóa<input id="message" required maxlength="120"></label>
      <button id="save" class="primary wide">Lưu cài đặt</button>
    </div>
    <details id="uploadBox"><summary>Ảnh nền riêng</summary>
      <p>Chọn tệp rồi bấm Dùng ảnh này hoặc Lưu cài đặt. Cần kết nối Monitor. JPG, PNG hoặc WebP tĩnh, tối đa 8 MiB. Xoay ảnh trước khi tải vì EXIF sẽ bị xóa.</p>
      <label>Chọn ảnh<input id="photo" type="file" accept="image/jpeg,image/png,image/webp">
      <img id="photoPreview" alt="Xem trước ảnh nền đã chọn" hidden></label>
      <div class="fields"><button id="upload">Dùng ảnh này</button><button id="removePhoto">Xóa ảnh riêng</button></div></details>
    <div class="group parent" role="group" aria-labelledby="parent">
      <h2 id="parent">${icon("M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3")}Mã PIN phụ huynh</h2>
      <p id="pinHint">Dùng HTTPS để đặt lại mã gồm 6 chữ số. Mã mới sẽ thay thế mã hiện tại trên TV.</p>
      <div class="fields pin">
        <label>PIN mới<input id="new" type="password" inputmode="numeric" autocomplete="off" maxlength="6"></label>
        <label>Nhập lại PIN<input id="repeat" type="password" inputmode="numeric" autocomplete="off" maxlength="6"></label>
        <button id="pin" aria-describedby="pinHint">Đặt lại PIN</button>
      </div>
    </div>
  </section>
  <div id="note" role="status" aria-atomic="true"></div>
  <footer class="wide" lang="en">By Quang Tien - <a href="https://github.com/quangtienhn/tv-time-watch" target="_blank" rel="noopener noreferrer">https://github.com/quangtienhn/tv-time-watch</a></footer>
</main>`;

const fmt = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const READ_TIMEOUT = 9000;
// A successful policy read and webOS discovery have different lifecycles.
const usable = s => !!(s?.version && s.lock_reason!=="recovery" && s.calendar);
const appKnown = s => !!(s?.ready && s.foreground);
// HA-only, explicitly configured evidence. Monitor readiness is NOT TV power.
const tvPower = s => ["configured_power_sensor","configured_media_player"].includes(s?.ha_tv?.evidence) &&
  /^(?:binary_sensor|media_player)\.[a-z0-9_]+$/.test(s.ha_tv.source || "") &&
  Number.isFinite(Date.parse(s.ha_tv.updated_at)) && ["on","off"].includes(s.ha_tv.power) ? s.ha_tv.power : "unknown";
// A media_player proves power, not the foreground app. Its app_id must match Monitor.
const mediaAppVerified = s => s?.ha_tv?.evidence==="configured_media_player" && tvPower(s)==="on" &&
  !!s.foreground && !!s.ha_tv.app_id && s.ha_tv.app_id===s.foreground;
const currentAppVerified = s => tvPower(s)==="on" && appKnown(s) &&
  (s.ha_tv?.evidence!=="configured_media_player" || mediaAppVerified(s));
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
    this.pollMs = 20000;
    this.visibility = () => {
      if (document.hidden) {
        this.clearPin();
        this.cancelRead();
      } else if (!this.writing) this.load(false, true);
    };
    $("menu").onclick = () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", {bubbles:true, composed:true}));
    $("reload").onclick = () => {
      if (!(this.editing || this.editingApps || $("appId").value || this.selection?.size) || confirm("Bỏ bản nháp và đọc lại từ TV?")) return this.load(true);
    };
    $("detect").onclick = () => this.load();
    $("addSave").onclick = () => this.quickSave();
    $("scan").onclick = () => this.scan();
    $("filter").oninput = () => this.filterApps();
    $("closeScan").onclick = () => {this.clearCatalog(); $("scan").focus();};
    $("applyScan").onclick = () => {
      const rows=this.catalog.items.filter(a=>this.selection.has(a.id) && !this.draftApps.some(b=>b.id===a.id));
      if (!rows.length || rows.length+this.draftApps.length>12) return this.note("Chọn thêm tối đa 12 ứng dụng tính cả các dòng đã tắt.",true);
      this.draftApps.push(...rows.map(a=>this.newApp(a.id)));
      this.editingApps=true; this.clearCatalog(); this.drawApps(); $("saveApps").focus();
      this.note("Đã thêm vào bản nháp. Chọn Lưu danh sách để áp dụng.");
    };
    for (const id of ["reset_bonus","reset_day"]) $(id).onclick=()=>{
      if (confirm(id==="reset_day"?"Xóa thời gian đã xem, phiên và phút thưởng hôm nay?":"Xóa toàn bộ phút thưởng? TV có thể khóa lại ngay.")) return this.send(id);
    };
    $("duration").onchange=()=>{$("parent_free").textContent="Xem "+$("duration").selectedOptions[0].textContent;};
    $("parent_free").onclick=()=>this.send("parent_free",Number($("duration").value));
    $("stop_parent_free").onclick=()=>this.send("stop_parent_free");
    const backgroundChanged=()=>{
      if ($("background").value==="custom") $("uploadBox").open=true;
      else this.clearPhoto();
    };
    $("background").oninput=backgroundChanged;
    $("background").onchange=backgroundChanged;
    $("photo").onchange=()=>{
      const file=$("photo").files[0];
      if (file) {
        $("background").value="custom";
        this.editing=true;
        this.revokePhotoPreview();
        if (file.type.startsWith("image/")) {
          this.photoPreviewUrl=URL.createObjectURL(file);
          const preview=$("photoPreview");
          preview.src=this.photoPreviewUrl;
          preview.hidden=false;
        }
        this.controls();
        this.note("Ảnh chưa gửi. Bấm Dùng ảnh này hoặc Lưu cài đặt.");
      } else {
        this.revokePhotoPreview();
        if ($("background").value==="custom" && this.state?.background!=="custom") {
          $("background").value="mountains";
          this.controls();
        }
      }
    };
    $("upload").onclick=async()=>{
      const file=$("photo").files[0];
      if(!file?.size || file.size>8388608 || !["image/jpeg","image/png","image/webp"].includes(file.type))
        return this.note("Chọn ảnh JPG, PNG hoặc WebP tối đa 8 MiB.",true);
      if($("upload").disabled)
        return this.note("Chưa gửi ảnh. Kiểm tra kết nối và các thay đổi đang chờ.",true);
      if(!await this.send("wallpaper",file))return false;
      this.editing=Object.keys(this.pendingChanges(this.settingsValues())).length>0;
      this.controls();
      this.note(this.editing?"Đã cập nhật ảnh. Còn cài đặt chưa lưu.":"Đã cập nhật ảnh nền trên TV.");
      return true;
    };
    $("removePhoto").onclick=()=>{if(confirm("Xóa ảnh riêng và dùng nền Hoàng hôn?"))return this.send("wallpaper",null);};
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
    $("toggle").onclick = () => this.send("configure", {enabled:!(this.state.ha_cache?.pending.enabled?.value ?? this.state.enabled)});
    $("grant").onclick = () => {
      const amount = $("grantM").valueAsNumber * 60;
      if (!$("grantM").checkValidity() || amount + this.state.extra_seconds > 86400) {
        $("grantM").focus();
        return this.note("Nhập số phút nguyên từ 1 đến 1440. Tổng cấp thêm mỗi ngày tối đa 1440 phút.", true);
      }
      return this.send("grant", amount);
    };
    this.shadowRoot.querySelector(".settings").addEventListener("input", () => { this.editing = true; this.controls(); }, true);
    $("save").onclick = async () => {
      const invalid = ["limit", "quota", "weekLimit", "weekQuota", "step", "gap", "sleepStart", "sleepEnd", "reset", "message"].map($).find(el => !el.checkValidity() || !el.value.trim());
      if (invalid) {
        invalid.focus();
        return this.note("Kiểm tra số phút, giờ ngủ, giờ làm mới và lời nhắc.", true);
      }
      const parts=$("options").value.split(",").map(v=>v.trim()), options=parts.map(Number);
      if (parts.length>8 || parts.some(v=>!/^\d+$/.test(v) || +v<1 || +v>1440) || new Set(options).size!==parts.length)
        return this.note("Nhập 1–8 mức khác nhau, mỗi mức 1–1440 phút.",true);
      const values=this.settingsValues();
      values.bonus_options=options;
      if ($("photo").files.length) {
        if (!await $("upload").onclick() || !this.editing) return;
        delete values.background; // The upload already selected it atomically.
      } else if (values.background==="custom" && this.state.background!=="custom") {
        $("uploadBox").open=true; $("photo").focus();
        return this.note("Chọn tệp ảnh để gửi lên TV.",true);
      }
      return this.send("configure", values);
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
    this.nextRead = 0;
    // One display tick. Only contact HA when its shared snapshot is due.
    this.interval = setInterval(() => this.tick(), 1000);
    this.load(false, true);
  }
  stop() {
    clearInterval(this.interval);
    this.interval = null;
    document.removeEventListener("visibilitychange", this.visibility);
    this.generation++;
    this.cancelRead();
    this.busy = this.writing = this.editing = this.stale = this.offline = false;
    this.clearState();
    this.note("");
  }
  clearPin() { this.$("new").value = this.$("repeat").value = ""; }
  revokePhotoPreview() {
    if (this.photoPreviewUrl) URL.revokeObjectURL(this.photoPreviewUrl);
    this.photoPreviewUrl=null;
    const preview=this.$("photoPreview");
    if (preview) { preview.removeAttribute("src"); preview.hidden=true; }
  }
  clearPhoto() { this.$("photo").value=""; this.revokePhotoPreview(); }
  clearState() {
    this.clearCatalog();
    this.state = null;
    this.sampleAt = null;
    this.editing = this.editingApps = this.stale = false;
    this.draftApps = [];
    this.$("appList").replaceChildren();
    this.$("detected").replaceChildren();
    this.suggestions = null;
    this.$("appEditor").hidden = this.$("legacy").hidden = true;
    for (const id of ["foreground", "foregroundId", "foregroundLabel", "lastForeground", "powerSource", "connection", "connectionAge", "monitorHealth", "restInfo", "tracking", "appCount", "managed", "notice", "freePill", "quick", "sync", "pendingConfig"]) this.$(id).textContent = "";
    this.$("connection").dataset.state="unknown";
    this.$("connection").hidden=false;
    this.$("freePill").hidden=true;
    for (const el of this.shadowRoot.querySelectorAll("input,select")) el.value = "";
    this.revokePhotoPreview();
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
    const blocked = !usable(s) || s.protocol!==3 || this.stale || this.offline || this.writing || this.refreshing;
    for (const el of this.shadowRoot.querySelectorAll("main button,main input,main select")) el.disabled = !!blocked;
    // Staging a file is harmless while offline/stale; sending still requires a live, writable state.
    this.$("photo").disabled = !!(this.writing || this.refreshing);
    this.$("reload").disabled = !!(this.writing || this.refreshing);
    this.$("reload").setAttribute("aria-busy",String(!!this.refreshing));
    if (!blocked) {
      const full = this.draftApps.length >= 12;
      this.$("scan").disabled=this.scanning || !s.ready || tvPower(s)==="off" || s.capabilities?.appCatalog!==1;
      this.$("addSave").disabled=full || this.editing || this.editingApps || s.locked || !currentAppVerified(s) || !!this.selection?.size;
      this.$("parent_free").disabled=!s.calendar || s.manual_lock;
      this.$("duration").disabled=!!s.parent_free;
      this.$("upload").disabled=!this.$("photo").files.length || !this.ha?.fetchWithAuth;
      this.$("removePhoto").disabled=this.editing || !this.ha?.fetchWithAuth;
      for (const box of this.$("results").querySelectorAll("input")) {
        const present=this.draftApps.some(app=>app.id===box.value);
        box.checked=present || this.selection.has(box.value);
        box.disabled=present || !!box.dataset.blocked;
      }
      this.$("applyScan").disabled=!this.selection?.size;
      this.$("addApp").disabled = full || !s.apps;
      this.$("addCurrent").disabled = full || !s.apps || !currentAppVerified(s);
      for (const b of this.$("detected").children) if (b.tagName === "BUTTON") b.disabled = full || !s.apps;
      this.$("saveApps").disabled = !this.editingApps || !s.apps || !s.ready;
      this.$("new_session").disabled = s.manual_lock || (s.daily_quota_seconds!==0 && !s.remaining_seconds);
      this.$("grant").disabled = s.extra_seconds >= 86400;
      if (!window.isSecureContext || !crypto.subtle) {
        for (const id of ["new", "repeat", "pin"]) this.$(id).disabled = true;
      }
    }
    if (s?.ha_cache && s.version && s.protocol===3 && s.lock_reason!=="recovery" && !this.writing && !this.refreshing) {
      const unresolved=key=>["uncertain","sending"].includes(s.ha_cache.pending[key]?.phase);
      const fields={limit:"session_limit_weekday_seconds",weekLimit:"session_limit_weekend_seconds",
        quota:"daily_quota_weekday_seconds",weekQuota:"daily_quota_weekend_seconds",gap:"session_gap_minutes",
        sleep:"sleep_enabled",sleepStart:"sleep_start",sleepEnd:"sleep_end",options:"bonus_options",step:"extra_step_seconds",
        reset:"reset_minute",background:"background",message:"message",show:"show_remaining",toggle:"enabled"};
      for(const [id,key] of Object.entries(fields))this.$(id).disabled=unresolved(key) || this.stale;
      for(const el of this.shadowRoot.querySelectorAll("#appList input,#appList button"))el.disabled=unresolved("apps") || this.stale;
      this.$("save").disabled=this.stale;
      this.$("appId").disabled=unresolved("apps") || this.stale;
      this.$("saveApps").disabled=unresolved("apps") || this.stale || !this.editingApps;
      this.$("addApp").disabled=unresolved("apps") || this.stale || this.draftApps.length>=12;
      if(this.offline || Object.keys(s.ha_cache.pending).length) {
        for(const id of ["lock","unlock","new_session","grant","reset_bonus","reset_day","parent_free","stop_parent_free","pin","upload","removePhoto","scan","addCurrent","addSave"])this.$(id).disabled=true;
      }
      for(const b of this.$("pendingConfig").querySelectorAll("button"))b.disabled=this.offline;
    }
    this.$("detect").hidden=tvPower(s)==="off";
    this.$("detect").textContent=currentAppVerified(s) ? "Phát hiện ngay" : "Đọc lại Monitor";
  }
  newApp(id) {
    const title=this.catalog?.items.find(a=>a.id===id)?.title || (this.state.foreground===id && this.state.foreground_name);
    return {id,name:title && title.length<=32 ? title : id,track:true};
  }
  async quickSave() {
    const s=this.state, id=s.foreground, gen=this.generation;
    if (this.busy || this.$("addSave").disabled || this.$("addSave").hidden || this.$("appId").value.trim())
      return this.note("Hoàn tất bản nháp trước khi thêm nhanh.",true);
    await this.load();
    if (gen!==this.generation || this.offline || this.stale || !usable(this.state)) return;
    const fresh=this.state;
    if (this.$("addSave").disabled || this.$("addSave").hidden || !fresh?.ready || fresh.instance!==s.instance ||
        fresh.version!==s.version || fresh.foreground!==id || !fresh.selectable || !selectable(id) || this.$("appId").value.trim())
      return this.note("Trạng thái TV đã đổi. Kiểm tra ứng dụng rồi chọn lại.",true);
    return this.send("configure",{apps:[...fresh.apps,this.newApp(id)]});
  }
  clearCatalog() {
    this.scanTicket=null; this.scanning=false; this.catalog=null; this.selection=new Set();
    this.$("results").replaceChildren(); this.$("catalog").hidden=true; this.$("filter").value="";
    this.$("scanInfo").textContent=this.$("scanError").textContent="";
  }
  scanAge() {
    if (!this.catalog) return;
    const seconds=Math.floor((performance.now()-this.scannedAt+this.catalog.ageMs)/1000);
    this.$("scanInfo").textContent=`${this.catalog.items.length} ứng dụng · ${seconds} giây trước` +
      (this.catalog.cached ? " · Từ bộ nhớ đệm" : "") + (this.catalog.truncated ? " · Danh sách rút gọn" : "") +
      (seconds>=60 ? " · Có thể đã cũ, hãy quét lại." : "");
  }
  filterApps() {
    const q=this.$("filter").value.trim().toLocaleLowerCase("vi");
    for (const row of this.$("results").children) row.hidden=!row.textContent.toLocaleLowerCase("vi").includes(q);
  }
  async scan() {
    if (this.$("scan").disabled) return;
    this.clearCatalog();
    const $=this.$, ticket=this.scanTicket={};
    this.scanning=true; this.controls(); $("scanInfo").textContent="Đang quét ứng dụng…";
    try {
      const result=await this.ha.callApi("GET","tv_time_watch/apps");
      if (ticket!==this.scanTicket) return;
      if (this.offline || !this.state?.ready || tvPower(this.state)==="off" || result.instance!==this.state.instance || result.schema!==1) throw Error();
      this.catalog={...result,items:result.items.filter(a=>selectable(a.id))}; this.scannedAt=performance.now();
      this.scanAge();
      if (!this.catalog.items.length) return $("scanError").textContent="Không tìm thấy ứng dụng phù hợp.";
      for (const a of this.catalog.items) {
        const label=document.createElement("label"), box=document.createElement("input"), name=document.createElement("span"), code=document.createElement("code");
        box.type="checkbox"; box.value=a.id;
        if (!a.selectable || !a.title) box.dataset.blocked="true";
        name.textContent=(a.title || "Chưa rõ tên")+(a.id===this.state.foreground ?
          currentAppVerified(this.state) ? " · Đang hiển thị" : " · Monitor ghi nhận" : "")+(box.dataset.blocked?" · Chưa xác minh":"");
        code.textContent=a.id; name.append(code);
        const symbol=document.createElement("b");symbol.setAttribute("aria-hidden","true");symbol.textContent=Array.from(a.title||"?")[0].toUpperCase();
        label.append(box,symbol,name); $("results").append(label);
        box.onchange=()=>{if(box.checked)this.selection.add(a.id);else this.selection.delete(a.id);this.controls();};
      }
      $("catalog").hidden=false; this.appStatus();
    } catch (error) {
      if (ticket!==this.scanTicket) return;
      if ([401,403].includes(error?.status_code)) {this.clearState();return;}
      $("scanInfo").textContent="";
      $("scanError").textContent="Chưa quét được. Hãy mở ứng dụng trên TV hoặc nhập ID thủ công.";
    } finally {if(ticket===this.scanTicket){this.scanning=false;this.controls();}}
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
    this.draftApps.push(this.newApp(id));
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
    const title=current?.name || s.foreground_name || this.catalog?.items.find(a=>a.id===id)?.title;
    const power=tvPower(s), recorded=usable(s) && !!id;
    const active=recorded && !this.offline && this.connectivity()==="connected" && currentAppVerified(s);
    $("foregroundLabel").textContent=active ? "Đang hiển thị trên TV" : recorded ? "Ứng dụng lần cuối ghi nhận" : "Ứng dụng Monitor ghi nhận";
    $("foreground").textContent=power==="off" ? "TV đang tắt — không có ứng dụng đang chạy" : recorded ? title || id : "Chưa xác định";
    $("foregroundId").textContent=power!=="off" && recorded && title && title!==id ? id : "";
    $("lastForeground").textContent=power==="off" && recorded ? `Lần cuối Monitor ghi nhận: ${title || id}. Không phải ứng dụng đang chạy.` : "";
    $("managed").textContent = !active ? "" : current ? (current.track?"Đang được quản lý":"Đã thêm · Đang tắt") :
      s.selectable && selectable(id) ? "Chưa quản lý" : "Không thể chọn màn hình này";
    $("tracking").textContent = power==="off" ? "Không coi app cũ là đang active; quota/usage của Monitor được giữ nguyên." :
      this.offline ? "Lần cuối ghi nhận · Không phải trạng thái trực tiếp" : power==="unknown" ? "Chưa xác minh nguồn TV · Không khẳng định ứng dụng đang chạy" : !active ? (s.ha_tv?.evidence==="configured_media_player" ? "TV đang bật · Chưa xác minh ứng dụng từ media player" : "Chờ Monitor xác nhận ứng dụng") : s.tracking ? "Đang tính giờ" :
      !s.enabled ? "Đã tạm tắt quản lý" : !current?.track ? "Không tính giờ" : s.locked ? "Đã khóa" : "Đang chờ xác nhận";
    $("addCurrent").hidden = !active || !s.selectable || !selectable(id) || this.draftApps.some(a => a.id === id);
    $("addSave").hidden=$("addCurrent").hidden || this.editingApps || this.editing || s.locked;
    const options = (active ? s.detected || [] : []).filter(item => selectable(item) && item !== id && !this.draftApps.some(a => a.id === item));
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
  connectivity(now=performance.now()) {
    const m=this.state?.ha_monitor;
    if(!m || !["connected","disconnected","unavailable","unknown"].includes(m.state))return "unknown";
    if(m.state!=="connected")return m.state;
    return Number.isFinite(Date.parse(m.checked_at)) && Number.isFinite(m.age_ms) && m.age_ms>=0 &&
      m.valid_for_ms>=10000 && m.valid_for_ms<=60000 &&
      m.age_ms+Math.max(0,now-(this.monitorReceivedAt??now))<m.valid_for_ms ? "connected" : "unknown";
  }
  overview(now=performance.now()) {
    const s=this.state;if(!s)return;
    const connection=this.connectivity(now),m=s.ha_monitor,live=connection==="connected" && !this.offline;
    this.$("connection").textContent={connected:"Đã kết nối Monitor",disconnected:"Monitor mất kết nối",
      unavailable:"Monitor API không khả dụng",unknown:"Chưa xác minh kết nối Monitor"}[connection];
    this.$("connection").dataset.state=connection;
    const checked=Date.parse(m?.checked_at);
    this.$("connectionAge").textContent=Number.isFinite(checked) ? `Kiểm tra: ${new Date(checked).toLocaleString("vi-VN")}`+
      (connection==="unknown" ? " · Chưa có kết quả mới" : "") : "Chưa có lần kiểm tra";
    this.$("monitorHealth").textContent=(live?"":"Lần cuối: ")+
      [s.ready?"Sẵn sàng":"Chưa sẵn sàng",s.degraded?"Suy giảm":"",s.tracking?"Đang tính giờ":"Không tính giờ"].filter(Boolean).join(" · ");
    const rest=s.session_rest,blockers={calendar:"giờ chưa xác minh",management_disabled:"quản lý tắt",manual:"khóa thủ công",
      daily_quota:"hết quota ngày",sleep:"giờ ngủ",parent_free:"xem tự do",observation:"chưa đủ quan sát/ACK"};
    this.$("restInfo").textContent=!s.session_gap_minutes ? "0: tắt tự làm mới phiên, không phải nghỉ 0 phút rồi mở khóa." :
      rest ? (live?"Monitor: ":"Monitor lần cuối: ")+(rest.state==="resting"?`đang nghỉ, mẫu còn ${fmt(rest.remaining_seconds)}.`:
        rest.state==="waiting"?"nghỉ đã hết, đang chờ đủ điều kiện.":"chưa có khoảng nghỉ đang chờ.")+
        (rest.blocked_by.length?" Chặn bởi: "+rest.blocked_by.map(k=>blockers[k]).join(", ")+".":"") :
        "Monitor cũ chưa có chẩn đoán rest. Cần cập nhật riêng Monitor để nhận bản sửa lifecycle; ZIP HA không tự sửa TV.";
    const power=tvPower(s),source=s.ha_tv?.source;
    const mediaState=s.ha_tv?.evidence==="configured_media_player" && s.ha_tv.media_state ? ` · ${s.ha_tv.media_state}` : "";
    this.$("powerSource").textContent=power!=="unknown" ? `Nguồn TV: ${power==="on"?"Bật":"Tắt"}${mediaState} · ${source} · ${new Date(s.ha_tv.updated_at).toLocaleString("vi-VN")}` :
      source ? `Nguồn TV: Chưa rõ · ${source}` : "Nguồn TV: Chưa chọn cảm biến";
    const policy=!s.enabled ? "Quản lý đã tạm tắt" : s.locked ? "Quản lý đang khóa" : "Quản lý đang bật";
    const reason={sleep:`Giờ ngủ đến ${s.sleep_end}`,session_limit:"Đã hết giờ của phiên",daily_quota:"Hết giờ hôm nay",manual:"Đang khóa thủ công"}[s.lock_reason];
    const detail=[policy,reason].filter(Boolean).join(" · ");
    const monitorBadge=power==="unknown" && live && usable(s);
    this.$("connection").hidden=monitorBadge || (power==="off" && usable(s) && !live);
    if(power==="off" && usable(s)) {
      this.status("TV đã tắt",`${detail}${live?"":" · "+this.$("connection").textContent}`,"");
    } else if(this.offline) {
      this.status("Mất kết nối",`${detail} · Dữ liệu lần cuối`,"warn");
    } else if(!usable(s)) {
      this.status("Cần kiểm tra",!s.calendar ? "Giờ TV chưa được xác minh. Không nội suy thời gian." : "Cần khôi phục dữ liệu trên TV.","warn");
    } else {
      this.status(power==="on" ? "TV đang bật" : monitorBadge ? "Đã kết nối Monitor" : "Chưa xác minh TV",detail,
        s.degraded || !s.ready || s.locked ? "warn" : power==="on" || monitorBadge ? "ok" : "");
    }
  }
  meter(id, left, used, limit, extra = 0) {
    const $ = this.$;
    $(id).textContent = limit ? fmt(Math.ceil(left)) : limit===0 ? "∞" : "—";
    $(id + "Bar").style.width = limit ? `${Math.min(100, left / (limit + extra) * 100)}%` : "0";
    $(id + "Used").textContent = limit ? `Đã dùng ${fmt(used)} / ${fmt(limit)}` + (extra ? ` + ${fmt(extra)}` : "") :
      limit===0 ? `Không giới hạn · Đã dùng ${fmt(used)}` : "";
  }
  pauseDisplay() {
    this.sampleAt = null;
    this.meter("session"); this.meter("daily");
    this.$("freePill").hidden=true;
  }
  displayTime(now) {
    const s=this.state;
    if (this.sampleAt == null || (this.offline && !s?.ha_cache) || !usable(s)) return;
    // Interpolate one confirmed sample for display only. Never change s, infer
    // an unlock/reset, or count past the first finite limit or free period.
    const elapsed=this.offline || tvPower(s)==="off" ? 0 : Math.max(0, Math.min(now-this.sampleAt,this.pollMs)/1000);
    const delta=s.ready && s.tracking && s.enabled && !s.locked && !s.parent_free ? Math.min(elapsed,
      s.session_limit_seconds ? s.session_remaining_seconds : Infinity,
      s.daily_quota_seconds ? s.remaining_seconds : Infinity) : 0;
    this.meter("session",s.session_remaining_seconds-delta,s.session_used_seconds,s.session_limit_seconds,s.extra_seconds);
    this.meter("daily",s.remaining_seconds-delta,s.used_seconds_today,s.daily_quota_seconds,s.extra_seconds);
    this.$("freePill").hidden=!s.parent_free;
    if (s.parent_free) this.$("freePill").textContent=`Xem tự do còn ${fmt(Math.ceil(Math.max(0,s.free_remaining_seconds-elapsed)))}`;
  }
  tick(now=performance.now()) {
    if (!this.interval || document.hidden) return;
    if(this.state?.ha_monitor) {
      if(this.state.ha_monitor.state==="connected" && this.connectivity(now)!=="connected" && !this.offline) {
        this.offline=true;this.clearCatalog();if(this.state.apps)this.appStatus();this.controls();
      }
      this.overview(now);
    }
    if (this.sampleAt != null && now-this.sampleAt > this.pollMs+READ_TIMEOUT) {
      this.disconnected("Dữ liệu đã quá hạn. Đang chờ TV phản hồi.");
    }
    if (this.state?.tracking || this.state?.parent_free) this.displayTime(now);
    if (!this.busy && now>=this.nextRead) return this.load(false,true);
  }
  render(s, refresh = false, ownWrite = false) {
    const $ = this.$, old = this.state;
    const now=performance.now();
    this.monitorReceivedAt=now;
    if (Number.isInteger(s.poll_interval) && s.poll_interval>=10 && s.poll_interval<=60) this.pollMs=s.poll_interval*1000;
    const age=s.sample_age_ms ?? 0;
    if (!Number.isFinite(age) || age<0 || age>=this.pollMs) throw Error("expired");
    this.nextRead=now+this.pollMs-age;
    const changed = old && (old.version !== s.version || old.instance !== s.instance);
    if (refresh) this.stale = this.editing = this.editingApps = false;
    if (changed && (this.editing || this.editingApps) && !ownWrite) this.stale = true;
    if (changed || refresh) this.clearPin();
    this.offline = s.ha_cache?.online===false || (s.ha_monitor && s.ha_monitor.state!=="connected");
    if (!s.version) {
      this.clearState();
      this.status("Cần kiểm tra", "Cần khôi phục dữ liệu trên TV.", "warn");
      return;
    }
    this.state = s;
    if(s.ha_monitor && this.connectivity()!=="connected")this.offline=true;
    if (refresh || old?.instance!==s.instance || !usable(s) || !s.ready || !s.apps || this.offline || tvPower(s)==="off") this.clearCatalog();
    this.scanAge();
    $("legacy").hidden = !!s.apps;
    $("appEditor").hidden = !s.apps;
    if (refresh) {$("appId").value = ""; this.clearPhoto();}
    if (!s.apps) {
      this.draftApps = [];
      $("appList").replaceChildren();
    } else if (!this.editingApps && (refresh || !old?.apps || changed || old?.ha_cache?.revision!==s.ha_cache?.revision)) {
      this.draftApps = (s.ha_cache?.pending.apps?.value || s.apps).map(a => ({...a}));
      this.drawApps();
    } else this.appStatus();
    if (!usable(s)) {
      this.pauseDisplay();
      const detail=!s.calendar ? "Giờ TV chưa được xác minh. Không nội suy thời gian." : "Cần khôi phục dữ liệu trên TV.";
      this.status("Cần kiểm tra",detail,"warn");
    } else {
      this.sampleAt=now-age;
      this.displayTime(now);
    }
    $("notice").textContent=s.protocol!==3 ? "Chỉ đọc. Cần nâng bộ TV Time Watch trên TV lên 1.3.0." : s.notice || "";
    $("parent_free").hidden=!!s.parent_free_until; $("stop_parent_free").hidden=!s.parent_free_until;
    if (!$("duration").value) $("duration").value="120";
    $("duration").onchange();
    if (!old || JSON.stringify(s.bonus_options)!==JSON.stringify(old.bonus_options)) {
      $("quick").replaceChildren();
      for (const amount of s.bonus_options || []) {
        const b=document.createElement("button"); b.textContent=`+${amount}`;
        b.setAttribute("aria-label",`Chọn ${amount} phút`);
        b.onclick=()=>{$("grantM").value=amount; $("grantM").focus();}; $("quick").append(b);
      }
    }
    $("toggle").textContent = (s.ha_cache?.pending.enabled?.value ?? s.enabled) ? "Tạm tắt" : "Bật quản lý";
    $("lock").hidden = s.manual_lock;
    $("unlock").hidden = !s.manual_lock && s.lock_reason!=="session_limit";
    $("sessionHint").textContent = s.manual_lock ? "Mở khóa chỉ gỡ khóa thủ công. Hạn mức phiên và ngày vẫn áp dụng." :
      "Phiên mới bắt đầu lại từ 0 phút đã xem. Tổng thời gian đã dùng hôm nay vẫn được giữ.";
    if (!this.editing && (refresh || !old || changed || old?.ha_cache?.revision!==s.ha_cache?.revision)) {
      const confirmed=s;
      s={...s,...Object.fromEntries(Object.entries(s.ha_cache?.pending || {}).map(([k,p])=>[k,p.value]))};
      $("limit").value = (s.session_limit_weekday_seconds??s.session_limit_seconds)/60;
      $("quota").value = (s.daily_quota_weekday_seconds??s.daily_quota_seconds)/60;
      $("weekLimit").value=(s.session_limit_weekend_seconds??s.session_limit_seconds)/60;
      $("weekQuota").value=(s.daily_quota_weekend_seconds??s.daily_quota_seconds)/60;
      $("gap").value=s.session_gap_minutes??"";
      $("sleep").value=s.sleep_enabled?"on":"off";
      $("sleepStart").value=s.sleep_start||""; $("sleepEnd").value=s.sleep_end||"";
      $("options").value=(s.bonus_options||[]).join(", ");
      $("step").value = s.extra_step_seconds / 60;
      $("reset").value = [Math.floor(s.reset_minute / 60), s.reset_minute % 60].map(n => String(n).padStart(2,"0")).join(":");
      $("message").value = s.message;
      $("background").value = s.background;
      $("show").value = s.show_remaining ? "yes" : "no";
      s=confirmed;
    }
    if (refresh || old?.extra_step_seconds !== s.extra_step_seconds) $("grantM").value = s.extra_step_seconds / 60;
    if (this.stale) this.note("Dữ liệu đã thay đổi hoặc lệnh chưa được xác nhận. Chọn Đọc lại từ TV để bỏ bản sửa và kiểm tra.", true);
    this.syncStatus();
  }

  syncStatus() {
    this.overview();
    const s=this.state, meta=s?.ha_cache;
    if(!meta)return;
    const pending=Object.entries(meta.pending), failed=pending.some(([,p])=>p.phase!=="queued");
    const stamp=meta.updated_at ? new Date(meta.updated_at).toLocaleString("vi-VN") : "chưa có";
    const sync=failed?"Cần kiểm tra đồng bộ":pending.length?"Chờ đồng bộ":meta.sync==="synced"?"Đã đồng bộ":"";
    const sameTime=Math.floor(Date.parse(meta.updated_at)/1000)===Math.floor(Date.parse(s.ha_monitor?.checked_at)/1000);
    this.$("sync").textContent=[sync,this.offline || !sameTime ? `Cập nhật lần cuối ${stamp}` : ""].filter(Boolean).join(" · ");
    const box=this.$("pendingConfig");box.replaceChildren();
    for(const [key,p] of pending) {
      const row=document.createElement("div"), label=document.createElement("p");
      label.textContent=`${key}: ${p.phase==="queued"?"chờ áp dụng":p.phase==="conflict"?"TV và HA cùng thay đổi":p.phase==="uncertain"||p.phase==="sending"?"chưa rõ TV đã nhận — không tự gửi lại":"TV chưa chấp nhận"}`;
      row.append(label);
      const values=document.createElement("p"), format=v=>Array.isArray(v)?JSON.stringify(v):String(v);
      values.textContent=`TV (lần đọc gần nhất): ${format(s[key])} · HA muốn: ${format(p.value)}`;
      row.append(values);
      for(const [choice,text] of [["tv","Giữ TV / Bỏ thay đổi HA"],["ha","Xác nhận dùng HA"],["retry","Thử lại sau khi đọc TV"]]) {
        const b=document.createElement("button");b.textContent=text;b.disabled=this.offline;
        b.onclick=()=>this.configRequest({field:key,choice});row.append(b);
      }
      box.append(row);
    }
  }

  async configRequest(body, apps=false) {
    if(!this.state?.ha_cache || this.busy || this.stale || document.hidden)return;
    const gen=this.generation;this.busy=this.writing=true;this.controls();
    try {
      const s=await this.ha.callApi("POST","tv_time_watch/config",{...body,revision:this.state.ha_cache.revision});
      if(gen!==this.generation)return;
      if(apps)this.editingApps=false;
      else if(body.changes && !Object.hasOwn(body.changes,"enabled"))this.editing=false;
      this.render(s,false,true);
      this.note(Object.keys(s.ha_cache.pending).length?"Đã lưu tại HA. Còn thay đổi chưa xác nhận trên TV.":
        body.choice ? "Đã xử lý thay đổi chờ theo lựa chọn của bạn." : "TV đã ACK cấu hình.");
    } catch {
      if(gen===this.generation)this.note("Chưa lưu hoặc có xung đột. Đọc lại để kiểm tra; không tự gửi lại.",true);
    } finally {if(gen===this.generation){this.busy=this.writing=false;this.syncStatus();this.controls();}}
  }

  cancelRead() {
    if (!this.read) return;
    this.read.abort();
    this.read=null;
    this.refreshing=this.busy=false;
    this.$("sync").textContent="";
    this.controls();
  }
  disconnected(message) {
    this.offline=true;
    if(this.state)this.state={...this.state,ha_tv:{...this.state.ha_tv,power:"unknown",evidence:"unverified",reason:"ha_unreachable"},
      ha_monitor:{...this.state.ha_monitor,state:"unknown",reason:"ha_unreachable"}};
    if(this.state?.ha_cache) {
      this.state={...this.state,ha_cache:{...this.state.ha_cache,online:false}};
      this.clearCatalog();this.clearPin();this.displayTime(performance.now());
      if(this.state.apps)this.appStatus();
      this.syncStatus();this.controls();return;
    }
    this.clearCatalog(); this.clearPin(); this.pauseDisplay();
    if (this.state?.apps) this.appStatus();
    this.$("notice").textContent="";
    this.$("sync").textContent="";
    this.status("Mất kết nối",message,"warn");
    if(this.state)this.overview();
    this.controls();
  }
  async load(refresh = false, automatic = false) {
    if (document.hidden || !this.interval || this.writing || this.refreshing) return;
    if (this.busy) {
      if (!refresh) return;
      this.cancelRead();
    }
    const generation = this.generation;
    const read = this.read = new AbortController();
    const timeout = setTimeout(()=>read.abort(),READ_TIMEOUT);
    this.busy = true;
    if (refresh) {
      this.clearPin();
      this.refreshing = true;
      this.$("sync").textContent="Đang đọc từ TV…";
      this.controls();
    }
    try {
      const path=automatic ? "tv_time_watch?poll=1" : "tv_time_watch";
      const request = this.ha.fetchWithAuth ? this.ha.fetchWithAuth("/api/"+path,{signal:read.signal,cache:"no-store"})
        .then(res=>{if (!res.ok) throw {status_code:res.status};return res.json();}) : this.ha.callApi("GET",path);
      const s = await Promise.race([request,new Promise((_,reject)=>read.signal.addEventListener("abort",()=>reject(Error("timeout")),{once:true}))]);
      if (this.read!==read || generation!==this.generation) return;
      if (refresh || this.offline || !this.stale) this.note("");
      this.render(s,refresh);
      this.$("sync").textContent=refresh ? (usable(s) ? "Đã đọc lại từ TV." : "Đã nhận phản hồi. Trạng thái chưa sẵn sàng.") : "";
      this.syncStatus();
    } catch (err) {
      if (this.read!==read || generation!==this.generation) return;
      if ([401, 403, 404].includes(err?.status_code)) this.clearState();
      this.nextRead=performance.now()+this.pollMs;
      this.disconnected("Không đọc được trạng thái TV. Sẽ tự thử lại.");
      this.note("Kiểm tra TV và quyền quản trị. TV Time Watch sẽ tự đọc lại.", true);
    } finally {
      clearTimeout(timeout);
      if (this.read===read) { this.read=null; this.busy=this.refreshing=false; this.controls(); }
    }
  }

  settingsValues() {
    const $=this.$, [h,m]=$("reset").value.split(":").map(Number);
    return {daily_quota_weekday_seconds:+$("quota").value * 60,
      session_limit_weekday_seconds:+$("limit").value * 60,
      daily_quota_weekend_seconds:+$("weekQuota").value*60,
      session_limit_weekend_seconds:+$("weekLimit").value*60,
      session_gap_minutes:+$("gap").value, sleep_enabled:$("sleep").value==="on",
      sleep_start:$("sleepStart").value, sleep_end:$("sleepEnd").value,
      bonus_options:$("options").value.split(",").map(v=>+v.trim()),
      extra_step_seconds:+$("step").value * 60, reset_minute:h * 60 + m,
      message:$("message").value.trim(), background:$("background").value,
      show_remaining:$("show").value === "yes"};
  }

  pendingChanges(value) {
    const desired={...this.state,...Object.fromEntries(Object.entries(this.state.ha_cache?.pending||{}).map(([k,p])=>[k,p.value]))};
    return Object.fromEntries(Object.entries(value).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(desired[k])));
  }

  async send(op, value) {
    if(op==="configure" && this.state?.ha_cache) {
      const changes=this.pendingChanges(value);
      if(!Object.keys(changes).length)return this.note("Không có thay đổi cấu hình.");
      return this.configRequest({changes},!!value.apps);
    }
    if (!this.interval || this.busy || !usable(this.state) || this.state.protocol!==3 || this.stale || this.offline || document.hidden) return this.note("Đang cập nhật. Vui lòng thử lại.", true);
    const {version, instance} = this.state, generation = this.generation;
    const focus = this.shadowRoot.activeElement;
    this.busy = this.writing = true;
    this.controls();
    try {
      if (op === "reset_pin") value = await value();
      if (generation !== this.generation || document.hidden) return;
      let s;
      if (op==="wallpaper") {
        const response=await this.ha.fetchWithAuth("/api/tv_time_watch/wallpaper",{method:"POST",body:value || new Blob(),
          headers:{"Content-Type":"application/octet-stream","X-TV-Protocol":"3","X-TV-Instance":instance,
            "X-TV-Version":String(version),"X-TV-Action":value?"upload":"remove"}});
        if(!response.ok) throw {status_code:response.status};
        s=await response.json();
      } else s = await this.ha.callApi("POST", "tv_time_watch", {op, value, version, instance,protocol:3});
      if (generation !== this.generation) return;
      if (s.protocol!==3 || s.instance!==instance || !(s.version>version)) throw Error("conflict");
      if (op==="wallpaper") {
        if(s.background!==(value?"custom":"mountains"))throw Error("wallpaper unconfirmed");
        this.clearPhoto();
      }
      if (op === "configure" && value.apps) this.editingApps = false;
      else if (op === "configure" && !Object.hasOwn(value, "enabled")) this.editing = false;
      this.render(s, false, true);
      this.note(op === "grant" ? `Đã cấp thêm ${value / 60} phút hôm nay.` : "TV đã xác nhận thay đổi.");
      return true;
    } catch (err) {
      if (generation !== this.generation) return;
      this.clearPin();
      if ([401,403].includes(err?.status_code)) {this.clearState();return;}
      if (op==="wallpaper" && [400,413].includes(err?.status_code)) return this.note("Ảnh không hợp lệ hoặc quá lớn. Nền cũ được giữ nguyên.",true);
      if (op === "configure" && value.apps && err?.status_code === 400)
        return this.note("TV chưa chấp nhận danh sách. Kiểm tra ID và thử tắt ứng dụng chưa cài hoặc không được hỗ trợ.", true);
      this.stale = true;
      if (!err?.status_code || err.status_code>=500) this.disconnected("Chưa nhận được xác nhận từ TV.");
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
