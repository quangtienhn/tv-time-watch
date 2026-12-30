# TV Time Watch HA 1.3.5 / Monitor 1.3.5

Tải từ [v1.3.5](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.5). Đối chiếu `commit` trong manifest với tag và [CI](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml). [Kết quả và giới hạn](TEST-REPORT.md). Chủ thiết bị tự triển khai và nghiệm thu; chưa kiểm thử trên TV hoặc HAOS production.

## Hai bản sửa, hai component

**HA ZIP sửa Issue A, Monitor tar sửa Issue B. Chỉ cập nhật HA không sửa được timer trên TV.** TV App vẫn là bản chính thức 1.3.0, không phát hành IPK mới. Không tự deploy hoặc chạy action trên thiết bị trong quá trình build/release.

### Issue A — connectivity độc lập

Overview có dòng **Đã kết nối Monitor / Monitor mất kết nối / Monitor API không khả dụng / Chưa xác minh kết nối Monitor** riêng, kèm thời điểm giao dịch mạng đã xác thực và khoảng hiệu lực của mẫu. Power vẫn có badge riêng; chỉ binary_sensor loại power được chọn rõ và không restored/unknown/unavailable mới xác nhận ON/OFF.

Readiness/tracking/degraded, management và snapshot cached/stale được trình bày riêng. Mẫu chia sẻ của coordinator không tạo timestamp kiểm tra mạng mới. Evidence thành công hết hạn trở về unverified; cache bền hoặc HTTP 200 của HA không tự chứng minh Monitor đang kết nối. Timeout/TLS/invalid response có reason đã lọc, không log exception/secret. App last-known không trở thành foreground hiện tại chỉ vì power ON.

### Issue B — durable cooldown và refresh có guard

Lỗi trước sửa: timer nghỉ `restStart` chỉ ở RAM, bị xóa khi mất feed/ACK/scheduler gap hoặc restart. Khi kết nối lại sau hạn nghỉ, timer bắt đầu lại thay vì đánh giá lần hết hạn đang chờ. Nhánh happy-path của test cũ không đi qua đường này. Ngoài ra nhánh expiry cũ reset session counter trước khi xét daily/manual/sleep, dù lock chính vẫn còn.

Monitor lưu optional `rest_until` trong ledger schema 2 hiện có khi quota phiên hết với cấu hình nghỉ >0 và clock đáng tin cậy. Deadline không phải quyền mở khóa: sau hạn vẫn giữ khóa và usage cho tới khi có quan sát nghỉ, clock, readiness và xác nhận enforcement đủ tin cậy; không có close đang chờ/failed/degraded. Tick/snapshot/reconnect đánh giá lại deadline đã hết, không khởi động lại timer. Ghi reset session một lần trước khi cho phép xem; duplicate tick không cấp phiên trùng.

- `0` **tắt auto-refresh**, không phải nghỉ 0 phút.
- `2`, `5` hoặc 1–60 phút: không refresh sớm. Đủ hạn và đủ guard mới reset **session usage/warnings**; giữ day usage, bonus, PIN, app list và các policy khác.
- Daily quota hết (day lock), manual lock, sleep schedule, management disabled, Parent Free, clock không tin cậy hoặc thiếu quan sát/ACK: không tự refresh/unlock. Không có cờ `day_lock` riêng trong protocol; `daily_quota` là khóa ngày.
- Rest hết nhưng guard chưa đạt: trạng thái `waiting`, giữ deadline; reevaluate khi guard hợp lệ. Không dùng API reachable hoặc power ON của HA làm bằng chứng rest/enforcement.
- Standby/không ready: không refresh ngay; chờ snapshot wake hợp lệ. Unknown idle chưa có exhaustion cooldown vẫn không được tính là khoảng nghỉ đã xác nhận.
- Restart cùng boot giữ deadline bền; boot mới vẫn phải qua xác minh clock của Monitor. Không lấy thời gian outage làm usage hoặc tự reset một ledger cũ không có deadline. Sau verified snapshot, deadline bền đã hết được reevaluate.
- Đổi gap khi đang nghỉ hủy mốc cũ, bắt đầu lại đầy đủ thời gian mới theo cấu hình hiện tại; đổi về 0 hủy auto-refresh. Disabled hủy cooldown, không xóa usage; re-enable không mặc nhiên cấp giờ.
- Thẻ PIN quản trị có thể vẫn mở sau khi policy cho phép xem. Không tự đăng nhập PIN hoặc relaunch app khi timer hết.

Public `/status` bổ sung optional `session_rest` (`state`, `remaining_seconds`, `until`, `blocked_by`). Client cũ bỏ qua extra field. Không đổi protocol 3, schema 2, cổng, domain/ID, PIN hoặc pairing. Deadline optional được validate, không lưu health/ACK hay quyền unlock từ boot cũ. Không có HA-side timer/action/policy mới.

## Gói tải và compatibility

Bộ phát hành 1.3.5 gồm 5 tệp: `tv-time-watch-1.3.5.zip` (23 tệp của HA), `tv-time-watch-monitor-1.3.5.tar.gz` (26 tệp), `70-tv-time-watch.example`, `release-manifest.json`, `SHA256SUMS`. Đối chiếu bốn tệp đầu với `SHA256SUMS`. Trong manifest, `webOS.monitorAsset` và `webOS.startupAsset` trỏ tới các mục `assets` của bản 1.3.5; `webOS.release` và `appRelease` chỉ tới App 1.3.0.

Monitor tar chứa code và inventory/hook mới, **không chứa data/**, secrets, cert/key/PIN hoặc ledger. Inventory TV UI lấy từ **App 1.3.0 đã công bố**, không từ candidate lock-screen UI cục bộ. Không tạo hoặc cài IPK mới. `monitorVersion=1.3.5` độc lập với `webOS.version=1.3.0` (App). Những máy có UI candidate/chỉnh riêng phải dừng nếu inventory không khớp, không sửa hash để bỏ kiểm tra.

## Chủ thiết bị tự triển khai sau review

Không có deployment tự động. Người lớn phải review kết quả test/giới hạn, backup code/inventory/hook và dữ liệu theo hướng dẫn hiện có, kiểm tra bản sao, xác minh đúng App/firmware/Node/profile trước khi bảo trì. Không khởi tạo/reset/ghép lại chỉ để cập nhật.

1. HA: thay riêng `/config/custom_components/tv_time_watch/`; giữ `/config/tv_time_watch/`, `.storage`, hồ sơ ghép và thay đổi đang chờ. Kiểm tra cấu hình rồi khởi động lại Core khi sẵn sàng. Tạm dừng các thao tác điều khiển trong lúc nâng TV.
2. Monitor: trên webOS `10.3.2-33`, Node `16.20.2`, về Home và dừng có kiểm soát theo [quy trình bảo trì](UPDATE-INSTRUCTIONS.md#nâng-bộ-tv-cùng-định-danh). **Bỏ qua bước thay IPK của quy trình cũ.** Giữ `data/` và `STOP`, trạng thái ghép, hạn mức, thời gian đã dùng và khóa. Không chạy init/reset. Giải nén tar vào thư mục trống, kiểm tra `VERSION` là `1.3.5`, `sha256sum -c SHA256SUMS` bên trong và đối chiếu `UI.SHA256SUMS` với App đã cài. Sai danh mục tệp thì dừng.
3. Tại `/var/lib/webosbrew/tv-time-watch` chỉ thay `src/`, `VERSION`, `UI.SHA256SUMS` và `SHA256SUMS`. Kiểm tra lại checksum và `node src/installed-ui.cjs`. Thay đúng một hook `/var/lib/webosbrew/init.d/70-tv-time-watch` bằng bản `.example` mới với quyền `0755`; đối chiếu `startupSha256`. Hook cũ không tương thích. So sánh dữ liệu và trạng thái với bản sao trước khi cho Monitor chạy lại theo quy trình bảo trì.
4. Khi Monitor sẵn sàng, nghiệm thu có giám sát: nguồn và kết nối độc lập, hết phiên → khóa → nghỉ 2/5 phút → làm mới khi đủ điều kiện. Xác nhận khóa ngày/thủ công/giờ ngủ còn hiệu lực, khởi động lại không mở sớm và tổng ngày được bảo toàn. Nếu có sai lệch, giữ thiết bị dưới sự giám sát của người lớn và đối chiếu trước khi sử dụng.

Quay lui: giữ bản code/inventory/hook cũ đồng bộ, không khôi phục ledger cũ để hoàn lại usage. Deadline là optional field schema 2; Monitor cũ không thực thi durable cooldown mới. Chỉ quay lui có kiểm soát, bảo toàn dữ liệu mới nhất và không coi việc khởi động lại là một lần nghỉ đã xác nhận. HA có thể quay về 1.3.4 nhưng connectivity UI cũ sẽ còn lỗi trình bày.

## Evidence

Trước sửa: 12 ca mô phỏng, **6 FAIL**, gồm mất ACK rồi kết nối lại, khởi động lại, kiểm tra lại readiness và ba điều kiện chặn. `tests/monitor_artifact.py` chạy lại 17 ca rest cùng 33 ca lifecycle và lịch trên mã đọc từ chính tar phát hành. [Quy trình tái tạo](RELEASE-CHECKLIST.md).

**Production TV/HAOS không được kết nối, deploy, restart/reload, unlock/relock hoặc sửa dữ liệu/secrets trong task này.**
