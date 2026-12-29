# TV Time Watch 1.3.1 · Sửa HA mất policy khi TV idle

> Bản ghi lịch sử ở commit review `40f49db`, giữ nguyên số đo và tên gói 1.3.1 tại thời điểm thử. Bản phát hành tiếp theo dùng **1.3.2**; xem [ghi chú phát hành hiện tại](RELEASE-NOTES.md) và [checklist build HA-only](RELEASE-CHECKLIST.md). Gói review dưới đây không phải artifact phát hành 1.3.2.

**29/12/2026 · Bản sửa cục bộ để review, chưa phát hành hoặc triển khai.**
Nhánh `fix/idle-policy-readiness`, nền `adcc091fbe797c6ee36a8e7651eb453047714aea`.
Các đường dẫn và lệnh bên dưới tính từ gốc kho TV Time Watch này.

## Nguyên nhân và thay đổi

Đã xác nhận trong mã HA hai lỗi độc lập với kết nối mạng:

- `entity.py` dùng `ready/degraded` của webOS để loại bỏ cả snapshot chính sách đã đọc thành công.
- `panel.js` còn yêu cầu `foreground` tồn tại để hiển thị toàn bộ Overview/countdown và mở các nút điều khiển.

Vì vậy GET HTTP 200 vẫn có thể cho Overview dấu gạch và mọi entity unavailable khi Screen Saver làm webOS mất readiness. Đây không phải bằng chứng coordinator ngừng polling.

Chỉ hai tệp runtime HA thay đổi. Policy hợp lệ được giữ riêng khỏi nhận diện app; app chưa rõ không xóa hạn mức. Countdown chỉ nội suy khi giờ tin cậy và Monitor xác nhận `ready && tracking`; khi chưa ready chỉ hiển thị số vừa đọc, không tự trừ tiếp. Lỗi mạng, snapshot quá hạn, recovery hoặc đồng hồ chưa xác minh vẫn dừng hiển thị live tương ứng. Refresh vẫn GET thật. Quét cần readiness của discovery; thêm app hiện tại còn cần foreground. Không tự retry lệnh ghi.

Không sửa runtime Monitor, TV App, policy engine, schema, protocol, cổng, ID, PIN hoặc pairing; không thay border, layout hay attribution. Các sửa dưới `webos/test/` chỉ mở rộng fixture kiểm thử restart và request treo.

## Kiểm thử trước và sau sửa

So trực tiếp mã nền bằng `git show adcc091:...`, chạy cùng điều kiện mà không thay checkout:

| Trường hợp | Mã nền | Mã sửa |
|---|---|---|
| Panel: foreground null, calendar hợp lệ; 4 tổ hợp ready/degraded | 0/4 usable | 4/4 usable |
| Entity chính sách, cùng ma trận | 1/4 available | 4/4 available |
| Test mTLS Screen Saver mới trên mã nền ở phiên trước | FAIL: sensor `unavailable` thay vì số | PASS trên hai Core |

Các bài sau kiểm tra hành vi đã sửa, không chỉ tái hiện lỗi:

| Bộ thử | Kết quả | Phạm vi và giới hạn |
|---|---:|---|
| `node --test webos/test/*.test.cjs`, Node 24.21.0 | 146/146 | Monitor thật trong lab, Luna và thời gian mô phỏng; có 10 phút playback không remote, Screen Saver và phục hồi |
| `tests/flows.py`, Core 2026.10.4 / 2026.12.3 | 83/83 · 84/84 | Thêm ma trận readiness/degraded, clock trust, offline/recovery; giữ kiểm tra lifecycle và quyền |
| `webos/test/polling.py`, hai Core | 30/30 mỗi Core | HTTP HA và mTLS thật trên loopback, webOS mô phỏng |
| `webos/test/ha_runtime.py`, hai Core | 62/62 mỗi Core | Toàn bộ runtime HTTP/mTLS hiện có, entity, service và reconnect |
| `webos/test/ha_pairing.py`, hai Core | 24/24 mỗi Core | Pairing chỉ bằng dữ liệu lab; không dùng hoặc đổi cặp thật |
| `preview.html`, Chromium 158 | 113/113 | Countdown, refresh foreground unknown, quét độc lập, stale/offline, không retry write; gồm timeout UI 9 giây thật |
| `node webos/test/ui.cjs`, Chromium 158 | 66/66 | UI TV–HA mô phỏng, remote bằng fixture; không điều khiển TV thật |
| `tests/package.py --check`, hai Core | 10/10 mỗi Core | Dựng và cài cô lập, 22 tệp HA, translations, 8 PNG, hygiene, gói TV giữ nguyên |
| Kiểm tra tĩnh | PASS | Ruff không cache, cú pháp 42 JS/CJS và 4 shell script, `git diff --check` |

Không có test thất bại hoặc bị bỏ qua trong các lượt hoàn chỉnh nêu trên. HA ghi cảnh báo integration tùy chỉnh như bình thường. Fixture UI có lỗi HTTP chủ đích cho các ca offline/PIN và yêu cầu favicon không được phục vụ; không dùng chúng để kết luận lỗi production.

### Polling: điều gì thật, điều gì mô phỏng?

- Đã chờ một chu kỳ **20 giây thời gian thực**, không mở panel: chỉ một task và một GET. Các ca tiếp theo đưa riêng deadline của entry đến hạn, vẫn chạy callback/timer thật của Core; không phải soak test HA 10 phút thời gian thực.
- Timeout socket 5 giây được thử cả khi TLS handshake không hoàn tất và khi **mTLS đã hoàn tất nhưng máy chủ không trả HTTP**. Sau timeout: bỏ data live, nhả lock, giữ một deadline, GET kế tiếp thành công. Không đổi interval hay thêm polling task.
- Screen Saver → wake, foreground null, refresh và scan, thay instance khi Monitor fixture restart, HA reload và Core instance mới đều tự đọc lại chính sách. Firmware/Luna và restart Monitor trong các ca này là mô phỏng, không phải thiết bị thật.
- Các request của bài polling chỉ là GET `/status` và `/apps`. Bài panel còn kiểm tra POST thất bại không bị gửi lại sau reconnect.

## Quan sát TV thật: hơn 10 phút, chỉ đọc

Đã chạy 31 mẫu qua SSH hiện hữu, cách nhau khoảng 20 giây, từ **05:38:02.996Z đến 05:48:04.058Z ngày 29/12/2026**, tổng **601,062 giây**. Không gửi phím remote, launch, PIN login, lệnh policy, restart hoặc ghi tệp lên TV.

- 31/31 HTTP 200; độ trễ API nội bộ 6–35 ms. PID watcher và supervisor sống, không đổi; một instance duy nhất.
- Tất cả mẫu có `ready=false`, `degraded=true`, `calendar=true`, `tracking=false`; management bật, không khóa. Số giây phiên/ngày còn lại và revision không đổi trong đoạn Screen Saver.
- Log Monitor ghi `disconnected` / `screen_saver` với retry 60.000 ms. Không có `screen_wake` mới trong khoảng này. Không ép wake để lấy kết quả.

**Giới hạn quan trọng:** đường đọc này là `/status` loopback 17831 không đăng nhập, chỉ trả **snapshot rút gọn cho màn hình**, KHÔNG phải toàn bộ policy của HA qua mTLS 17832. Nó không trả foreground hoặc usage chi tiết; `health.front=false` chỉ xác nhận không có foreground đáng tin. Không suy diễn trường vắng thành JSON null. `foreground=null` trong phản hồi đầy đủ được xác minh bằng mã Monitor và bài mTLS lab, chưa trực tiếp thu từ mTLS của TV thật ở lượt này.

Như vậy đã xác nhận Screen Saver thật đi cùng API còn sống và trạng thái chính sách rút gọn còn đọc được. **Chưa khẳng định đây là nguyên nhân duy nhất của lỗi HAOS production:** chưa đo request/polling từ HAOS, mTLS LAN lúc lỗi, hoặc phục hồi sau wake thật bằng bản sửa. Evidence chỉ lưu cục bộ dưới `.test-data/idle-tv-readiness-20261229.jsonl`, không đóng gói hoặc đưa dữ liệu gia đình vào Git.

Đọc thụ động lại, chỉ khi có quyền và điều kiện phù hợp:

```powershell
py -B tools/observe_idle.py --host <TV-IP> --samples 31 --interval 20
```

## Bộ cài bàn giao

Dùng trình dựng hiện có sau khi commit, rồi `--verify` và `tests/package.py` theo [checklist](RELEASE-CHECKLIST.md). Đầu ra ở `dist/1.3.1/<commit-chứa-bản-sửa>/`:

- `tv-time-watch-1.3.1.zip`: **255325 byte**, 22/22 tệp runtime HA.
- SHA-256: `c9c2156f567c814a4e517f59667d2ef92073eb1a2e56533eb8ac16c873bf9182`.
- Đi kèm `release-manifest.json` và `SHA256SUMS`. Package test kiểm tra tập tệp chính xác, metadata, panel, EN/VI, branding; không chứa tests, log, state, PIN hoặc chứng chỉ/private key.
- TV App/Monitor vẫn 1.3.0; hash gói tái tạo trong bộ thử trùng bản 1.3.0 đã công bố. Không cần cập nhật TV cho bản sửa HA này.

**Không nhầm với release v1.3.1 đã công bố.** ZIP sửa chỉ ở đường dẫn commit cục bộ; cùng tên/version nhưng hash khác. URL v1.3.1 trong manifest của trình dựng hiện tại vẫn trỏ release lịch sử, không phải bản sửa. Chưa có CI artifact của commit sửa để so sánh vì không push. Build hai lần phải trùng byte; CI của nền không chứng nhận commit này.

Giữ version 1.3.1 trong phát triển. Nếu được duyệt phát hành, đề xuất **1.3.2**, cập nhật metadata và chạy lại pipeline theo quy trình trước khi tạo tag. Không tự phát hành hoặc ghi đè v1.3.1.

## Nghiệm thu còn lại trước production

1. Sau khi chủ thiết bị duyệt riêng, dùng bản version rõ ràng trên HAOS. Để TV idle/Screen Saver ≥10 phút, đo GET mTLS thực và quan sát Overview/entity mà không ghi policy.
2. Chủ thiết bị wake bằng remote khi thuận tiện; xác minh app tự phục hồi, deadline không nhân đôi, số liệu khớp Monitor. Chưa thực hiện wake thật trong lượt này.
3. Kiểm tra tải lại HA/panel và cache module với bản mới. Không cần thử khóa/hết quota để nghiệm thu lỗi hiển thị này.

Không truy cập HAOS production, không cài/reload/restart HA, không deploy App/Monitor hoặc đổi dữ liệu TV, không backup lại, merge, push, tag hoặc release. Commit và bộ dựng trong nhánh chỉ để bàn giao review.
