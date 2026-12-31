# TV Time Watch · Lịch sử phát hành

## [1.3.7](RELEASE-NOTES.md) · Media player và chọn ảnh nền

- Cho phép media_player làm nguồn TV đã xác minh, với app_id khớp Monitor mới xác nhận foreground.
- Thêm preview ảnh nền và cho chọn tệp để staging ngay cả khi panel đang chờ đồng bộ; gửi ảnh vẫn qua kiểm tra kết nối/ACK hiện có.

## [1.3.6](RELEASE-NOTES.md) · Tổng quan và ảnh nền

- Tách badge kết nối Monitor khỏi nguồn TV chưa cấu hình và rút gọn mô tả tổng quan.
- Cho phép chọn ảnh từ nút **Lưu cài đặt**; gửi tệp thật lên Monitor và giữ ảnh đã xác nhận khi ảnh lỗi. Chỉ HA thay đổi, giữ Monitor 1.3.5/App 1.3.0.

## [1.3.5](RELEASE-NOTES.md) · Monitor connectivity và durable session rest

- HA Overview tách connectivity có thời hạn bằng chứng khỏi power, health/readiness/tracking/degraded, management và cache/stale. Không suy ON/OFF hoặc current app từ kết nối/cache.
- Monitor 1.3.5 lưu deadline rest cho phiên hết quota, reevaluate sau reconnect/restart/readiness thay vì mất timer và chờ lại. Guard daily/manual/sleep/disabled/Parent Free/clock/enforcement trước refresh, giữ day usage/bonus/PIN/pairing; `0` vẫn tắt auto-refresh.
- Thêm regression red→green qua actual watcher/controller mất ACK, persistent restart và expiry/blockers. HA ZIP và Monitor tar/hook độc lập; App chính thức 1.3.0 không đổi. Không deploy production. [Chi tiết](REST-AND-CONNECTIVITY-1.3.5.md).

## [1.3.4](RELEASE-NOTES.md) · Correct TV power-state display

- Tách power/connectivity/management: Monitor không có power state; ON/OFF chỉ từ `binary_sensor` loại power được chọn rõ. Không có nguồn, unknown/unavailable hoặc restored thì chưa xác minh, không suy từ timeout/ping/media_player.
- App last-known không còn dưới nhãn đang chạy. OFF/offline làm entity foreground/tracking unavailable; giữ snapshot, quota, usage, cache và pending configuration.
- Sửa false-positive responsive 320px do `offsetHeight` của nội dung `<details>` đã đóng. Không đổi CSS hoặc ẩn control để né lỗi; thêm kiểm tra visibility, 13 độ rộng, 2 theme, 6 trạng thái và 4 tổ hợp disclosure. Panel PASS 872 kiểm tra.
- Regression trên HA Core 2026.10.4/2026.12.3; bổ sung test power-state vào CI. Chỉ ZIP HA, không đổi App/Monitor/hook 1.3.0 hoặc production. Xem [kết quả và giới hạn](TEST-REPORT.md).

## [1.3.3](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.3) · Offline snapshot và đồng bộ cấu hình an toàn

- Snapshot bền vững có timestamp/stale, tách biệt với cấu hình pending từng field; khởi động lại HA khi offline bằng hồ sơ ghép có sẵn.
- GET mới trước sync, conflict rõ ràng; chỉ clear tự động khi ACK hợp lệ. Lost ACK hoặc interrupted write giữ unknown qua restart, không replay mù; action/PIN/usage không queue.
- Giữ thay đổi lock-screen UX và test session lifecycle trong source candidate; cập nhật assertion UI theo heading mới. ZIP phát hành chỉ chứa HA, không phát hành hoặc triển khai TV App/Monitor.
- HA 1.3.3 giữ protocol 3, schema 2, cổng, định danh và dữ liệu TV. Nghiệm thu HAOS production, PIN thật và reboot thật không được thực hiện trong lượt phát hành này.

## [1.3.2](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.2) · Idle Policy Readiness Fix

- Policy hợp lệ không còn bị bỏ chỉ vì `foreground=null`, `ready=false` hoặc `degraded=true`. Trạng thái app tách khỏi Overview/entity.
- Screen Saver giữ số Monitor vừa xác nhận, chỉ nội suy khi giờ tin cậy và Monitor đang tính. Refresh/quét có readiness riêng; offline và dữ liệu quá hạn vẫn dừng hiển thị live, không tự gửi lại lệnh ghi.
- Chỉ cập nhật HA. Giữ App/Monitor 1.3.0, PIN, pairing, protocol 3 và schema 2. Chưa nghiệm thu mTLS HAOS production hoặc screen wake thật bằng bản sửa.

## [1.3.1](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.1) · Home Assistant

- Bảng và entity dùng chung lượt đọc TV mỗi 20 giây theo mặc định, tùy chỉnh 10–60 giây. Đọc lại trực tiếp khi phụ huynh yêu cầu.
- Dừng đồng hồ khi dữ liệu quá hạn, tự đọc lại sau mất kết nối, không tự gửi lại lệnh ghi. Cải thiện viền và bố cục trên điện thoại, máy tính.
- Giữ App và Monitor 1.3.0, cặp mTLS, giao thức 3 và schema 2. Không cần chuyển đổi dữ liệu.

## [1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0)

- Giữ domain, gói TV, hook, cổng, schema 2 và cặp mTLS. Nâng từ 1.2.0 tại chỗ; lệnh cần protocol 3. Bảng mới chỉ đọc khi monitor cũ.
- Quét theo yêu cầu, bộ nhớ đệm 60 giây, tìm kiếm, chọn nhiều, lưu nhanh có kiểm tra lại và bản nháp riêng.
- Hạn mức theo thứ, giá trị 0, giờ ngủ, nghỉ giữa phiên mặc định 5 phút, thưởng dùng chung, đặt lại ngày/thưởng, xem tự do có thời hạn và cảnh báo 10/2 phút.
- Khóa mới hủy phiên PIN. Màn hình TV hiển thị đích, lý do, giờ mở, ghép HA và đồng hồ; mở lại ứng dụng có điều kiện. Ảnh nền JPG/PNG/WebP qua mTLS.
- HA bổ sung 8 entity, 6 action, bản dịch Anh/Việt, biến thể icon tối và kiểm tra tài nguyên qua API Brands.

## Các bản trước

- [1.2.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.2.0): định danh mới cho HA và webOS, ghép mới, hạn mức chung nhiều ứng dụng, bảo vệ Home và phục hồi sau chế độ nghỉ.
- [1.1.2](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.1.2): mốc quay lui trước lần đổi định danh. Giữ nguyên gói, tag và hướng dẫn tại thời điểm công bố.
- [Các bản trước](https://github.com/quangtienhn/tv-time-watch/releases): lịch sử kho được giữ nguyên khi đổi tên.
