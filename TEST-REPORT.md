# TV Time Watch 1.3.7 · Kiểm tra bản phát hành

Node **173/173**. HA Core 2026.10.4 / 2026.12.3: flow **83/84** (check Marketplace chỉ áp dụng ngoài 2026.10), tv_state **30/30**, ha_runtime **64/64**, polling **30/30**, offline **22/22**, pairing **24/24** kiểm tra có nhãn; package **12 unittest** và candidate PASS mỗi Core. Panel Chromium 158 **1.165 PASS**; UI tích hợp **77 PASS**; lock layout **30/30**; static **52 PASS**. Media player được kiểm tra ở on/idle/playing/paused/buffering/off/unavailable/unknown/restored và app_id khớp/không khớp; ảnh nền có preview, gửi từ cả hai nút, thay ảnh, giữ ảnh khi lỗi, đọc lại và xóa về mặc định. ZIP HA 296.338 byte, SHA-256 `5acb32fb46f9d63ea7774f9774f62c973686d4f362d053ea3c91d6a570643c0b`. Monitor đối chiếu SHA-256 `81153a6cc6e2f724e5169fc5ae9b395a451de176556ea809a012840b66ba1cf8`; App là 1.3.0. Gitleaks trên nội dung ZIP: 0 phát hiện. Không kết nối production.

# TV Time Watch 1.3.6 · Candidate HA-only

Node nguồn **173/173**. HA Core 2026.10.4 / 2026.12.3: flow **83/84**, tv_state **27/27**, ha_runtime **64/64**, polling **30/30**, offline **22/22**, pairing **24/24** kiểm tra có nhãn; package **12 unittest** và candidate inventory PASS trên mỗi Core. Panel Chromium 158 **1.158 PASS**; UI tích hợp **77 PASS**; lock layout **30/30**; static **52 PASS**. Ảnh được gửi qua cả **Lưu cài đặt** và **Dùng ảnh này**, thay thế, giữ nguyên khi ảnh lỗi, đọc lại và hiển thị trên màn khóa mô phỏng. ZIP candidate 292.100 byte tại `.test-data/ha-1.3.6/candidate/tv-time-watch-1.3.6.zip`, SHA-256 `948fd4bde62174db80dde56237c8ef84e37ed77302586a450443a9ea3487d2df`. Monitor tar dùng để đối chiếu có SHA-256 `81153a6cc6e2f724e5169fc5ae9b395a451de176556ea809a012840b66ba1cf8`; App là 1.3.0. Gitleaks trên nội dung ZIP: 0 phát hiện. Không kết nối production.

# TV Time Watch 1.3.5 · Kiểm tra bản phát hành

**Bằng chứng cho từng commit:** đối chiếu `release-manifest.json` với SHA của [CI Linux](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml). [Quy trình tái tạo](RELEASE-CHECKLIST.md) gồm build, so byte và chạy các test trực tiếp trên tar. Trong `tests/monitor_artifact.py`, chỉ mã thử được lấy từ Git; `src/` của thư mục cô lập lấy hoàn toàn từ tar. Các nhóm bắt buộc: 17 rest, 10 lifecycle và 23 schedule, tất cả phải đạt và không bỏ qua ca nào. TV và HAOS thật chưa được nghiệm thu.

Lượt chuẩn bị phát hành bổ sung 9 kiểm tra hiển thị nguồn khi Monitor mất kết nối hoặc mẫu hết hạn: **1.152 kiểm tra panel PASS** trên Chromium 158. UI tích hợp 66/66, bố cục màn khóa 30/30 ở 720p/1080p; Node nguồn 173/173. Mô phỏng UI áp dụng cho source trong kho. Khi đóng gói Monitor, danh mục tệp dùng App chính thức từ tag `v1.3.0`.

## Lịch sử kiểm thử ứng viên trước commit

**30/12/2026 · Chạy mới khi tiếp tục công việc.** Baseline `61dd9daa3b884695d17b2495b373b947229246cb` (v1.3.4), branch `fix/connectivity-rest-1.3.5`. Các thay đổi 1.3.5 vẫn **chưa commit/chưa phát hành**; đây là bằng chứng của working tree, không phải CI hoặc acceptance của một release. Log mới ở `.test-data/ha-1.3.5/resume-20261230/`, không dùng PASS 1.3.4 bên dưới thay cho lượt này.

| Nhóm | Kết quả chạy mới | Phạm vi |
|---|---|---|
| Toàn bộ `webos/test/*.test.cjs` | **173 PASS**, 0 fail/skip/todo | Bao gồm 17 ca rest mới: mất reader/ACK, deadline 2/5 phút, restart, readiness/enforcement, blocker, bảo toàn dữ liệu |
| `tests/flows.py`, Core 2026.10.4 / 2026.12.3 | **83 / 84 PASS** kiểm tra có nhãn | Flow/client/options/quyền và metadata 1.3.5 |
| `tests/tv_state.py`, mỗi Core | **27 PASS** kiểm tra có nhãn | Power độc lập connectivity, timestamp mạng, expiry, timeout/TLS/invalid response, durable-cache restart |
| `webos/test/ha_runtime.py`, mỗi Core | **62 PASS** kiểm tra có nhãn | HTTP/mTLS thật trên loopback, quyền, timeout thật 5 giây, ảnh, reconnect/restart và bảo toàn dữ liệu |
| `webos/test/polling.py`, mỗi Core | **30 PASS** kiểm tra có nhãn | Coordinator/shared samples, freshness và foreground/readiness |
| `webos/test/offline.py`, mỗi Core | **22 PASS** kiểm tra có nhãn | Snapshot/pending/conflict/ACK/lost ACK/restart và không replay action |
| `webos/test/ha_pairing.py`, mỗi Core | **24 PASS** kiểm tra có nhãn | Ghép lab, xác thực, từ chối và bảo toàn hồ sơ |
| `tests/package.py --check`, mỗi Core | **12 PASS** unittest | Gói HA 23 runtime file; Monitor riêng, inventory App chính thức 1.3.0; tái tạo trong RAM và cài cô lập |
| `tests/candidate.py`, mỗi Core | **PASS** suite tổng hợp | Hash/source/runtime/UI/Monitor/hook; chỉ kiểm tra trong RAM, không xuất IPK/candidate mới |
| Panel, Chromium 158 | **1.143 PASS** kiểm tra | 13 độ rộng 320–1440px, light/dark, disclosure, power/connectivity/health/management và evidence expired |
| UI tích hợp, Chromium 158 | **66 PASS** kiểm tra | TV+HA fixture, 720p/1080p, D-pad, PIN ngẫu nhiên, settings/pairing/actions/reconnect |
| Lock layout / remote | **30 PASS** tình huống | 2 độ phân giải × 5 reason × 3 độ dài 28/81/120; theme/degraded luân phiên, không phải tích Descartes đầy đủ; font 32/40/44px, không clip/overlap, focus `1 → 2 → 5 → 4 → 1` |
| Static | **PASS** toàn bộ runner | Ruff không cache, compile Python không bytecode, cú pháp JS/CJS/shell và parse workflow YAML; số lệnh trong `static-summary.json` |

**Điểm dở đã xác minh:** log `regression-1` trước đó dừng ở `ha_runtime` trên cả hai Core vì helper đòi `connected` cho mọi HTTP 200, kể cả snapshot offline sau timeout. Source khi tiếp tục đã tách `ha_monitor` khỏi payload Monitor, đối chiếu observation với Runtime và kiểm tra `ha_cache.online` đúng semantics. Lượt chạy mới vượt qua timeout, reconnect, unload và HA-first restart, giữ đủ 62 kiểm tra; không sửa production logic hoặc bỏ assertion để tạo PASS trong lượt tiếp tục này.

**Connectivity và rest là hai component:** ZIP HA chỉ sửa hiển thị/provenance kết nối; timer nghỉ bền nằm trong Monitor 1.3.5. `0` tắt tự refresh, không phải nghỉ 0 phút. Hết deadline không tự cấp quyền nếu clock/readiness/quan sát/ACK hoặc daily/manual/sleep/disabled/Parent Free còn chặn. UI candidate được thử regression cục bộ; inventory của gói Monitor chính thức vẫn nhắm **App đã công bố 1.3.0**, không dùng UI candidate thay thế. Xem [hướng dẫn hai component](REST-AND-CONNECTIVITY-1.3.5.md).

**Evidence và giới hạn:** browser summary ở `browser-evidence.json`; kết quả secret hygiene/fingerprint được ghi riêng trong `verification-summary.json` cùng thư mục log. Console panel không có error; UI tích hợp có HTTP 403/503 của negative tests và favicon chưa được fixture phục vụ, không dùng các phản hồi dự kiến đó làm lỗi production. Python chỉ mở socket loopback; Node dùng Luna/clock/storage giả. Temp/cache/log ở checkout, `-B`, không cài dependency. Không cộng các kiểm tra có nhãn thành tổng unittest giả.

**Chưa thực hiện:** commit/merge/push/tag, build asset phát hành ra đĩa, CI Linux/đối chiếu byte Windows–Linux, public download/hash verification và nghiệm thu TV/HAOS. Không kết nối production, deploy/reload/restart, unlock/relock hoặc đổi PIN/pairing/quota/usage/session/policy trên thiết bị. Kết quả mô phỏng không chứng minh cold boot/standby/wake hoặc daily reset thật. Chỉ kết luận **local regression PASS; release/production còn chờ**, không tuyên bố 1.3.5 đã công bố.

---

## Lịch sử · TV Time Watch 1.3.4

**30/12/2026 · Baseline `6825983bfa1dd4603eb02174f43928b14f187552` (v1.3.3), branch `fix/ha-tv-power-state-1.3.4`.** Full regression trước nâng version và lượt chạy lại trên metadata **HA 1.3.4 đều PASS**, gồm cả hai Core; log cuối giữ riêng trong `.test-data/ha-1.3.4/final/`. Không dùng kết quả lịch sử 1.3.3 bên dưới thay cho lượt chạy mới. Không triển khai production.

| Nhóm | Kết quả chạy mới | Phạm vi |
|---|---|---|
| Node 24.21.0, toàn bộ `webos/test/*.test.cjs` | PASS 156; 0 fail/skip/todo | Policy/API/PIN/navigation/catalog/pairing/boot/recovery/supervisor/session lifecycle mô phỏng |
| Flow/client/options/quyền, HA Core 2026.10.4 / 2026.12.3 | PASS 83 / 84 kiểm tra có nhãn | Config entry, metadata, options, reload/persistence, Brands |
| `tests/tv_state.py`, mỗi Core | PASS 18 kiểm tra có nhãn | Nguồn chọn rõ, ON/OFF/unknown/unavailable/restored, options/subscription, no I/O, cache/quota, restart |
| `ha_runtime.py`, mỗi Core | PASS 62 kiểm tra có nhãn | HTTP/mTLS thật trên loopback, quyền, service/entity/API, ảnh, reconnect/restart |
| `polling.py`, mỗi Core | PASS 30 kiểm tra có nhãn | Coordinator, shared polling, expiry/timeout, foreground/readiness độc lập |
| `offline.py`, mỗi Core | PASS 22 kiểm tra có nhãn | Durable cache, pending từng field, conflict, ACK/lost ACK/unknown outcome, restart/reconnect/no action replay |
| `ha_pairing.py`, mỗi Core | PASS 24 kiểm tra có nhãn | Ghép lab, từ chối/hết hạn/mTLS, bảo toàn hồ sơ |
| `tests/package.py --check`, mỗi Core | PASS 12 unittest | ZIP đúng 23 runtime file, import/cài sạch, metadata/hygiene, chỉ compatibility TV trong RAM |
| `tests/candidate.py`, mỗi Core | PASS 1 suite tổng hợp | Reproducibility, hash/source/runtime/IPK/Monitor/hook inventory trong RAM, không xuất TV artifact |
| Panel Chromium 158 | PASS 872 kiểm tra | Hai theme, 13 độ rộng, 6 trạng thái, 4 tổ hợp disclosure; đầy đủ suite chức năng, polling/offline/unknown/accessibility/contrast |
| UI tích hợp Chromium 158 | PASS 66 kiểm tra | Fixture TV+HA 720p/1080p, D-pad, PIN sinh ngẫu nhiên, settings/pairing/reconnect/control |
| Lock layout/remote Chromium 158 | PASS 30 tình huống | 2 độ phân giải × 5 reason × 3 message length (28/81/120); 3 nền/degraded, font 32/40/44px, không clip/overlap; focus 1→2→5→4→1 |
| Static | PASS 51 lệnh | Ruff 0.17.8, syntax 25 Python/44 JS-CJS/4 shell, parse 2 workflow YAML |
| Secret hygiene | PASS, 0 finding | Gitleaks 8.30.1 trên snapshot source công khai; không quét private live report hoặc dữ liệu gia đình |

**Responsive 320px — test bug, không phải CSS bug:** `<details>` đóng vẫn có descendant `offsetHeight=44` nhưng `checkVisibility=false` và `::details-content` là `content-visibility:hidden`. Bài cũ tính các control không paint, báo `appId/addApp` chồng `saveApps`, `upload/removePhoto` chồng PIN. Sửa filter bằng visibility thật, giữ assertion hình học/overflow/≥44px và bổ sung kiểm tra control phải hiện khi mở. Không đổi CSS, không ẩn control hoặc giảm font. Đã đo **320/360/375/390/414/430/560/600/768/850/851/1024/1440px**, light/dark; ON/OFF/unknown/disconnected/OFF+disconnected/management disabled; manual/upload đóng/mở độc lập. Contrast light 3.51/4.15/6.39/6.63, dark 4.26/6.06/8.36/8.55, đạt ngưỡng 3:1 và 4.5:1.

**Hai test bug khác trong lượt full regression đầu:** helper ảnh upload chưa tách `ha_tv` khi so với Monitor snapshot; giờ assert metadata bằng runtime rồi giữ so sánh toàn bộ ảnh/state. Test offline kỳ vọng `extra_state_attributes` trên entity unavailable, trong khi HA Core chỉ xuất extra attributes khi available; giờ yêu cầu foreground/tracking unavailable và đối chiếu app cuối đồng thời ở HTTP/cache/snapshot. Không bỏ assertion bảo toàn dữ liệu, không sửa logic power để tạo PASS. Lượt lock-layout thăm dò từng dùng sai chuỗi kỳ vọng cho daily_quota/recovery; sửa expectation khớp đúng source đã có rồi chạy lại đủ 30 tình huống.

**Bảo toàn và môi trường:** 31 file TV runtime/UI/hook khớp từng byte với v1.3.3. Chỉ HA power metadata/UI/options và test/docs/release metadata; Monitor API/TV App/runtime/policy/enforcement không thay đổi. Python 3.14.8, hai Core trong môi trường riêng có sẵn, không cài dependency mới. Python network harness chặn endpoint ngoài loopback; Node fixture chỉ mô phỏng. Temp/cache/log/secret-scan export ở checkout, không ghi bytecode. Số kiểm tra có nhãn không được cộng thành số unittest giả.

**Giới hạn chưa chạy, không đánh dấu PASS:** nghiệm thu TV/HAOS production, nguồn power sensor thật, PIN vật lý, cold reboot/standby/wake, daily reset qua nửa đêm, thử cập nhật/rollback trên thiết bị. Không kết nối TV/HAOS, deploy/reload/restart production, unlock/relock hoặc đổi PIN/pairing/quota/usage/session. User tự cập nhật sau release. Git merge/tag/ZIP/hash/download verification được xác minh riêng khi phát hành; không dùng bảng regression để khẳng định đã publish.

---

## Lịch sử · TV Time Watch 1.3.3

**30/12/2026 · Chạy lại trên candidate được phục hồi tại baseline `e81b3a35a06f3938787e033bcc3ed4379765c387`, rồi chạy full regression sau nâng HA lên 1.3.3.** Không dùng kết quả lịch sử bên dưới thay cho lượt chạy này. Source commit và artifact sau merge được ghi trong release manifest; không triển khai production.

| Nhóm | PASS | FAIL | SKIP | Phạm vi |
|---|---:|---:|---:|---|
| Tất cả `webos/test/*.test.cjs`, Node 24.21.0 | 156 | 0 | 0 | Toàn bộ suite cũ và mới: policy/API/navigation/watch/PIN/pairing/catalog/boot/recovery/supervisor/session lifecycle; dịch vụ và clock mô phỏng |
| `tests/flows.py`, Core 2026.10.4 / 2026.12.3 | 83 / 84 | 0 | 0 | Unit/client validation, metadata, Config Flow, quyền, options, reload và persistence |
| `webos/test/ha_runtime.py`, mỗi Core | 62 | 0 | 0 | HTTP/mTLS thật trên loopback, service/entity/API/client, timeout, reconnect, restart |
| `webos/test/polling.py`, mỗi Core | 30 | 0 | 0 | Coordinator, polling chung, expiry, unknown foreground, Screen Saver/restart mô phỏng |
| `webos/test/offline.py`, mỗi Core | 22 | 0 | 0 | Snapshot bền, offline restart, pending từng field, conflict, ACK/lost ACK/unknown, no action replay |
| `webos/test/ha_pairing.py`, mỗi Core | 24 | 0 | 0 | Ghép lab, từ chối/hết hạn, mTLS, reconnect và bảo toàn hồ sơ |
| `tests/package.py --check`, mỗi Core | 12 | 0 | 0 | Đủ package suites, cài sạch cô lập, runtime hygiene và compatibility reference webOS trong RAM |
| `tests/candidate.py`, mỗi Core | 1 suite | 0 | 0 | Hash, source/runtime, HA cache inclusion, IPK/UI/Monitor/hook inventory trong RAM; không xuất TV artifact |
| Panel Chromium 158 | 119 | 0 | 0 | Chủ đề, 320–1440 px, quyền, polling, offline/pending/unknown controls |
| UI tích hợp Chromium 158 | 66 | 0 | 0 | TV+HA fixture, 720p/1080p, D-pad, PIN giả, settings, pairing, reconnect và action |
| Layout/remote lock-screen Chromium 158 | 30 tình huống | 0 | 0 | 2 độ phân giải × 5 reason × 3 độ dài 28/81/120; ba nền, degraded/recovery, font 32/40/44 px, không tràn; focus `1 → 2 → 5 → 4 → 1` |
| Static | 50 lệnh | 0 | 0 | Ruff 0.17.8, 44 JS/CJS syntax, 4 shell syntax, parse 2 workflow YAML |

Các số Python là số kiểm tra có nhãn của harness, package là unittest và candidate là suite tổng hợp; không cộng chúng thành một con số unit test giả. Python 3.14.8, idna 3.20; hai môi trường Core dùng các thư viện nền có sẵn trên máy. Không cài đè dependency. Temp/cache/log trong checkout, không ghi bytecode. Python network tests có guard từ chối endpoint ngoài loopback; bridge/fixture Node chỉ dùng dữ liệu thử.

**Lỗi phát hiện và sửa:** UI tích hợp ban đầu FAIL `Session lock` vì bốn assertion còn đọc headline cũ trong `#title`. Candidate đã chủ ý ẩn title và chuyển reason sang `#reason`. Sửa test để yêu cầu đồng thời title ẩn, message là H1, exact reason và badge “Đang khóa”; giữ đủ 66 kiểm tra, không bỏ/nới assertion và không sửa TV runtime. Sau đó suite UI và full regression đều PASS. Không phát hiện lỗi HA runtime cần sửa thêm ngoài candidate đã xác minh.

**Bảo toàn:** 31 file TV runtime/UI/hook trong manifest candidate giữ nguyên hash. ZIP HA chỉ có 23 file component; official builder không dựng lại hoặc xuất App/Monitor. Private live report và `.test-data` giữ local, không stage. Log baseline/final và runner nằm trong `.test-data/ha-1.3.3/`; không đưa dữ liệu test hay gia đình vào release.

**Evidence TV lịch sử được đọc lại, không chạy live mới:** bản ghi remote ngày 30/12 xác nhận message 44 px, không clip, title ẩn, badge/reason/countdown/keypad còn đủ và native focus `1 → 2 → 5 → 4 → 1`; bản ghi enforcement sau patch xác nhận không đổi policy/usage trong phép thử khi đó. Chúng không xác nhận reboot thật hoặc phiên production hiện tại.

**Chưa thực hiện (không đánh dấu PASS):** nghiệm thu offline/restart/reconnect/pending trên HAOS production; nhập PIN vật lý mới; cold reboot; standby/wake sau release; daily reset qua nửa đêm trên TV. Không kết nối HAOS/TV, không deploy/restart/reload production, không unlock/relock hoặc đổi PIN/pairing/quota/usage/session. Session lifecycle trong suite mới là mô phỏng: daily reset không tự chứng minh một phiên mới sau mất nguồn; Monitor restart không tự reset usage.

---

## Lịch sử · TV Time Watch 1.3.0

**28/12/2026 · Phạm vi cục bộ.** Nền `6b922ca` (v1.2.0 chính thức). So `commit` trong `release-manifest.json` với [GitHub Actions](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml). Kết quả CI gắn với từng commit; không dùng kết quả từ nhánh khác để duyệt. [Cách chạy](RELEASE-CHECKLIST.md).

| Bộ thử | Kết quả | Phạm vi |
|---|---:|---|
| Node 24, `webos/test/*.test.cjs` | 145/145 | Quota, ngày UTC+7, giờ ngủ, nghỉ, cộng phút, reset, xem tự do, cảnh báo, gián đoạn, PIN, khám phá, xác nhận đóng/mở, standby, hook và phục hồi. Mô phỏng dịch vụ Luna và đồng hồ. |
| HA Core 2026.10.4 / 2026.12.3 | 77 và 78 | Config Flow, options, reload/unload, quyền, API Brands kiểm tra nội dung PNG qua HTTP. Core tháng 12 có thêm kiểm tra metadata Marketplace. |
| HA HTTP và mTLS → Node | 62/62 mỗi môi trường | Xác thực, 8 entity, ID thiết bị, service, lịch, quyền, danh mục, upload JPEG/PNG/WebP và đọc dữ liệu đã tách metadata, gỡ ảnh, xung đột, timeout và offline. Mô phỏng phản hồi không có protocol 3 để kiểm tra đường đọc cũ. |
| Ghép thử `webos/test/ha_pairing.py` | 24/24 mỗi môi trường | Hai chiều, từ chối, hết hạn, thay cặp, thử khôi phục và kiểm tra log đã lọc. |
| `tests/package.py --check` | 9/9 mỗi môi trường | ZIP HA 22 tệp (8 PNG), 10 tệp cài IPK, monitor 26 tệp, đối chiếu danh mục, hash và nội dung, thử nạp trong thư mục cô lập. |
| Chromium · `preview.html` | 88/88 | Bảng HA mô phỏng hai chủ đề, `scrollWidth == clientWidth` gồm 360/390/430 px, lỗi và phản hồi chậm, bản nháp, chọn nhiều, sai đích, xác nhận reset. |
| Chromium · `webos/test/ui.cjs` | 66/66 | Màn hình 1920×1080 và 1280×720, kiểm tra nút tới được bằng D-pad, lịch, ghép mô phỏng, PIN mới, lỗi mạng, khóa, về đúng ứng dụng, giờ ngủ và xem tự do. |

**Dữ liệu nâng cấp:** fixture tạo bằng `initial` và `ledger` từ v1.2.0 với PIN giả, 8 giây sử dụng, 300 giây thưởng và 5 giây dự phòng. Kiểm tra đọc không ghi đè, ngắt giữa hai lần đổi tên, chỉ tính dự phòng một lần, không tái tạo sổ khi hai bản hỏng. Các kiểm tra PIN, cặp và HTTPS chỉ dùng dữ liệu sinh tại lab và mạng loopback.

**Môi trường và giới hạn:** Windows, Python 3.14.8, Node 24.21.0 cho Core 2026.10.4, Node 16.20.2 cho cầu nối Core 2026.12.3; hai bộ Core dùng chung một số thư viện trên máy. Chromium 158. Không có bài thất bại hoặc bỏ qua trong các nhóm trên. Ruff, cú pháp Node/shell, phân tích YAML, đối chiếu 8 ảnh từ SVG và Gitleaks 8.30.1 trên nội dung nguồn đạt. Không có cấu hình typecheck riêng. Kết quả kiểm tra commit, gói đã ghi và CI xem trên PR. Không chạy lại các phép đo có dữ liệu gia đình. Đối chiếu v1.2.0 bên dưới chỉ có giá trị lịch sử.

**Đã sửa trong quá trình thử:** đăng ký Brands trước khi đóng băng router thử, không đọc thân yêu cầu rỗng khi gỡ ảnh, vô hiệu hóa đích mở lại cũ khi đổi hạn mức làm hết khóa, kết thúc phiên quản trị TV khi khóa lại. Cảnh báo dùng toast có giới hạn thời gian và trạng thái trong RAM; không khẳng định thẻ/toast đã xuất hiện trên thiết bị.

**Chờ nghiệm thu thật:** quyền `listApps` của tiến trình monitor, độ trễ và RAM, thanh bên/Brands trên HAOS, trình cài và ghép LAN, ảnh nền, remote, âm thanh và vị trí phát, khả năng đưa PIN lên trước từ Home, cold boot/standby, giữ cặp và dữ liệu sau nâng/hạ. Không kiểm tra HDMI: API quan sát hiện tại chỉ có foreground, running, sự kiện ứng dụng, nguồn điện và thời gian. Chưa có bằng chứng ánh xạ nguồn đầu vào chính xác.

---

## Lưu đối chiếu · Báo cáo cài mới 1.2.0 bên dưới chỉ áp dụng cho bản cũ

**28/12/2026 · Windows, Python 3.14.8.** Phạm vi là phiên bản sử dụng domain `tv_time_watch` và ID `com.local.tvtimewatch`. Commit của từng bộ cài nằm trong [release-manifest.json](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/release-manifest.json). [CI theo commit](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml) · [Cách chạy](RELEASE-CHECKLIST.md).

| Phép thử | Kết quả | Phạm vi |
|---|---:|---|
| Node 24.21.0, `webos/test/*.test.cjs` | PASS 113/113 | API, CORS cho ID mới, PIN và đăng xuất, nguồn, Home/Helper, chọn app, đếm chung, khóa, cấp thêm, quay lại, thời điểm đổi ngày, dừng, supervisor, phục hồi, quyền UI và điều kiện cài sạch. Không bỏ qua bài nào. |
| Phát lại sự kiện cục bộ | PASS 4/4 | Hai mốc đếm và hai chuỗi xác nhận đóng ứng dụng với chính sách mới. Dữ liệu thu trước đây chỉ lưu trên máy thử. |
| HA Core 2026.10.4 / 2026.12.3, `tests/flows.py` | PASS 71/71 và 72/72 | Loader và metadata, Config Flow, bản dịch, phân quyền, một thiết bị và bảng, gỡ mục rồi mở Core mới, cấu hình lại, xử lý lỗi. |
| `webos/test/ha_runtime.py` | PASS 43/43 mỗi môi trường | HA HTTP, máy khách thật và máy chủ Node trên loopback, kiểm tra chứng chỉ, quyền truy cập, hạn mức, ứng dụng, PIN, mạng gián đoạn, lệnh xung đột, reload. |
| `webos/test/ha_pairing.py` | PASS 24/24 mỗi môi trường | Ghép từ cấu hình trống, từ chối, hết hạn, xác nhận hai phía, mTLS, nối lại và thay cặp thử. |
| Bảng HA, Chromium 158 | PASS 66/66 | `preview.html`, dữ liệu mô phỏng, bố cục sáng/tối, chọn ứng dụng, quản lý và xử lý lỗi. |
| UI TV + HA, Chromium 158 | PASS 54/54 | `webos/test/ui.cjs`, màn hình 1920×1080 và 1280×720, bàn phím mô phỏng, PIN, ghép thử, khóa, quay lại, HA và controller qua loopback. |

Hai môi trường HTTP/ghép là Core 2026.10.4 với Node 24.21.0 và Core 2026.12.3 với Node 16.20.2. Kiểm thử webOS thay Luna và đồng hồ bằng mô phỏng. Khi chuyển YouTube 20 giây → Stremio 20 giây → Home, Helper, ứng dụng đối chứng, thẻ PIN → YouTube 10 giây, cả phiên và ngày đều tăng đúng 50 giây theo đồng hồ giả. Không dùng con số này để suy ra sai số thiết bị thật.

## Kiểm tra đóng gói

`tests/package.py` gồm 9 nhóm: gzip ở ranh giới khối DEFLATE, tái tạo và checksum, metadata HA, bảng/ảnh/bản dịch, cấu trúc IPK, manifest và hook monitor, nội dung cài, cài sạch vào thư mục tạm và liên kết tài liệu. Bài cài sạch nạp module HA từ ZIP, dùng mã monitor đã giải nén để tạo dữ liệu mới, từ chối khởi tạo lại, thử dừng, lưu, chạy lại và cách ly thư mục đã dừng. Kiểm tra tĩnh đạt: cú pháp 38 tệp JavaScript trên Node 24, 18 tệp đích trên Node 16, 4 script shell, Ruff và 6 ảnh HA. CI chạy lại bộ kiểm tra trên các tệp tạo từ commit và đối chiếu `SHA256SUMS`.

`tests/package.py --check`: **PASS 9/9 trên từng môi trường**. Lần build đầu cho thấy Python trên Windows và Linux tạo luồng gzip khác nhau. Bản phát hành chuẩn hóa khối gzip cho hai gói TV. Kiểm tra bằng trình đọc tar độc lập xác nhận đúng cấu trúc. Nội dung IPK, monitor sau giải nén và toàn bộ ZIP HA giữ nguyên sau thay đổi này. Đối chiếu toàn bộ tệp theo cùng commit trước khi phát hành.

## BLOCKED · Những bước cần thiết bị hoặc thời gian thực

- **HAOS:** chưa cài, gỡ hoặc khởi động lại trên thiết bị thật; chưa kiểm tra cập nhật qua Marketplace/HACS, quyền tệp thực tế hoặc trình duyệt của gia đình.
- **LG webOS:** chưa cài IPK mới bằng trình cài webOS, xác nhận thẻ thật, hook thực, thiết bị sau standby/Wake-on-LAN, quản lý tiến trình và gỡ bộ cũ trên thiết bị. Chưa thử ghép LAN thật bằng cặp mới.
- **Điều khiển và độ ổn định:** chưa xác nhận remote vật lý, con trỏ, vị trí phát, âm thanh khi quay lại, sai số đo thực, tải dài hạn hoặc quay lui trực tiếp về v1.1.2. Đây là các bước nghiệm thu riêng do chủ thiết bị thực hiện.

Bộ thử trước khi đổi định danh có kết quả trên TV thật. Các kết quả đó không xác nhận hoạt động của những gói mới. Kiểm tra chuyển dữ liệu 1.1.2 không áp dụng cho thiết kế cài mới. Không đưa hồ sơ thiết bị hoặc ảnh gia đình vào bản phát hành.
