# TV Time Watch 1.3.3

**Chỉ cập nhật tích hợp Home Assistant.** Giữ nguyên App, Monitor và hook 1.3.0 trên TV; không ghép lại, reset hay chuyển dữ liệu. ZIP không chứa IPK/Monitor.

## Offline snapshot và cấu hình pending

- Giữ snapshot đã xác nhận khi TV offline hoặc HA khởi động lại offline, với timestamp và nhãn cached/stale. Dừng nội suy; không giả làm dữ liệu live.
- Cấu hình chờ theo từng field nằm riêng với snapshot. Reconnect đọc mới trước khi ghi; chỉ tự clear khi có ACK hợp lệ đúng instance/version/giá trị.
- Xung đột cùng field cần người quản trị chọn TV/HA. Field độc lập vẫn xử lý riêng. Lost ACK hoặc write bị gián đoạn giữ unknown qua GET/restart, không replay mù và không clear chỉ vì giá trị GET trùng.
- Chỉ queue field cấu hình được cho phép. Bonus, reset usage, unlock, new session, Parent Free, PIN và usage không được queue hoặc replay.
- Giữ bản sửa policy/readiness của 1.3.2. Protocol 3, schema 2, cổng, định danh, PIN và pairing không đổi.

## Session lifecycle và TV UI

Source giữ nguyên candidate lock-screen message 32–44 px, badge/reason/countdown/keypad/remote và test lifecycle. **Không đóng gói hay triển khai TV UI trong bản HA này**, không sửa enforcement/Monitor. Daily reset không được coi là tự bắt đầu phiên mới sau reboot; không tự reset session để che trạng thái khóa thủ công.

## Kiểm chứng và giới hạn

Xem [báo cáo kiểm thử hiện tại](TEST-REPORT.md) và CI của đúng source commit. Các suite dùng HA Core cô lập, HTTP/mTLS loopback, đồng hồ và webOS fixture; browser kiểm tra panel, layout và remote mô phỏng. Live TV evidence của candidate trước chỉ áp dụng cho các thao tác UI được ghi nhận khi đó.

**Không thực hiện nghiệm thu mới trên TV hoặc HAOS production:** offline/restart/reconnect trên HAOS, PIN vật lý, cold reboot/standby và daily reset qua nửa đêm còn cần một phiên được duyệt riêng. Không dùng kết quả mô phỏng để khẳng định hành vi reboot thật.

## Người dùng tự cập nhật

Sau khi bản phát hành được công bố, tải [tv-time-watch-1.3.3.zip](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.3/tv-time-watch-1.3.3.zip), đối chiếu [SHA256SUMS](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.3/SHA256SUMS), rồi thay riêng `/config/custom_components/tv_time_watch/`. Giữ `/config/tv_time_watch/`, `.storage` và mục tích hợp. Kiểm tra cấu hình và tự khởi động lại Core khi đã sẵn sàng; các bước đó không được thực hiện trong công việc release source này.

[Nâng cấp và quay lui](UPDATE-INSTRUCTIONS.md) · [Bộ TV v1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0) · [Thay đổi từ v1.3.2](https://github.com/quangtienhn/tv-time-watch/compare/v1.3.2...v1.3.3)
