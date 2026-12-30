# TV Time Watch 1.3.4 · Correct TV power-state display

**Chỉ cập nhật tích hợp Home Assistant.** Giữ nguyên App, Monitor và hook 1.3.0 trên TV; không ghép lại, reset hay chuyển dữ liệu. ZIP không chứa IPK/Monitor.

## Power, connectivity và management độc lập

- Không dùng `enabled` của quản lý để khẳng định TV bật/tắt. Connectivity của Monitor độc lập với nguồn và trạng thái quản lý.
- Monitor API không cung cấp power state. Mặc định **Chưa xác minh TV**; tùy chọn Configure chọn `binary_sensor` loại power đã xác minh đúng TV (`on=bật`, `off=tắt`). Không dùng ping/kết nối, timeout hay tự suy từ media_player. Nguồn unknown/unavailable/restored không chứng minh ON/OFF.
- **Last-known app no longer shown as currently running:** app chỉ được coi là hiện tại khi nguồn đã chọn xác nhận ON và Monitor đang xác nhận foreground. OFF/offline không hiển thị app cache như đang chạy; entity foreground/tracking unavailable. Snapshot, quota, usage, cache và pending giữ nguyên, không reset khi TV OFF.
- Giữ snapshot offline có timestamp/stale, pending từng field, conflict và ACK/lost ACK/unknown outcome của 1.3.3, cùng bản sửa Screen Saver 1.3.2. Action/PIN/usage không queue/replay. Protocol 3, schema 2, cổng, định danh và pairing không đổi.

## Responsive panel tại 320px

Blocker là test tính các control bên trong `<details>` đã đóng vì chúng còn `offsetHeight`, dù trình duyệt không paint hoặc cho thao tác. Sửa phép đo bằng `checkVisibility`, không bỏ assertion overlap/overflow và không che control hay đổi CSS. Kiểm tra cả disclosure mở/đóng, 6 trạng thái power/connectivity/management, light/dark và 13 độ rộng **320/360/375/390/414/430/560/600/768/850/851/1024/1440px**. Panel PASS **872 kiểm tra**, giữ control ≥44px và contrast hiện có.

## Kiểm chứng và giới hạn

Regression trên **HA Core 2026.10.4 và 2026.12.3**: flow/client/quyền/options 83/84 kiểm tra, power-state 18 mỗi Core, runtime mTLS 62, polling 30, offline/pending/conflict/ACK/restart 22, pairing 24, package 12 và candidate inventory suite. Node **156/156**, panel **872**, UI tích hợp **66**, lock layout **30 tình huống**; Ruff, syntax Python/JS/shell, workflow YAML và secret hygiene. Xem [báo cáo kiểm thử](TEST-REPORT.md) và CI của đúng commit; không cộng số kiểm tra có nhãn thành unit-test count giả.

Source TV UI/Monitor/hook giữ nguyên từng byte so với v1.3.3; lock UI/remote chỉ thử trong fixture loopback ở 720p/1080p. ZIP HA đúng 23 file component, không chứa test artifacts, private keys/certs hay dữ liệu hộ gia đình. Không đóng gói IPK/Monitor.

**Không thực hiện nghiệm thu mới trên TV hoặc HAOS production:** offline/restart/reconnect trên HAOS, PIN vật lý, cold reboot/standby và daily reset qua nửa đêm còn cần một phiên được duyệt riêng. Không dùng kết quả mô phỏng để khẳng định hành vi reboot thật.

## Người dùng tự cập nhật

Sau khi bản phát hành được công bố, tải [tv-time-watch-1.3.4.zip](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.4/tv-time-watch-1.3.4.zip), đối chiếu [SHA256SUMS](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.4/SHA256SUMS), rồi thay riêng `/config/custom_components/tv_time_watch/`. Giữ `/config/tv_time_watch/`, `.storage` và mục tích hợp. Kiểm tra cấu hình và tự khởi động lại Core khi đã sẵn sàng; các bước đó không được thực hiện trong công việc release source này.

[Nâng cấp và quay lui](UPDATE-INSTRUCTIONS.md) · [Bộ TV v1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0) · [Thay đổi từ v1.3.3](https://github.com/quangtienhn/tv-time-watch/compare/v1.3.3...v1.3.4)
