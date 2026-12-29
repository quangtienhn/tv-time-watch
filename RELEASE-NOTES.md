# TV Time Watch 1.3.2

**Chỉ cập nhật tích hợp Home Assistant.** Nếu TV đã chạy App và Monitor 1.3.0, hãy giữ nguyên cả hai. Không cần ghép nối lại hay chuyển đổi dữ liệu. TV tiếp tục tự tính giờ và áp dụng hạn mức khi HA mất kết nối.

### Idle Policy Readiness Fix

- **Không mất policy khi app chưa rõ:** snapshot chính sách hợp lệ không còn bị loại chỉ vì `foreground=null`, `ready=false` hoặc `degraded=true`. Ứng dụng hiện tại có thể báo *Chưa xác định* mà Overview/entity vẫn giữ dữ liệu Monitor đã xác nhận.
- **Screen Saver và countdown:** giữ hạn mức vừa đọc, phân biệt Monitor còn phản hồi với webOS chưa sẵn sàng. Chỉ nội suy khi đồng hồ tin cậy và Monitor xác nhận đang tính giờ; không đếm mù, không giữ số cũ như live khi offline hoặc quá hạn.
- **Refresh và discovery:** đọc lại vẫn thực hiện GET thật; quét app cần readiness riêng, thêm app hiện tại cần foreground xác định. Không tăng tần suất polling, không tự gửi lại lệnh ghi.
- **Không thay đổi TV:** App/Monitor giữ nguyên **1.3.0**; giữ PIN, pairing, quota, usage, clock trust, protocol 3, state schema 2 và định danh. Không cần cài TV, ghép lại, clean install hoặc migrate dữ liệu. Border, layout và attribution giữ nguyên.

### Kiểm chứng và giới hạn

Fix gốc: `40f49db2f20926d8e7e7e28b2ce27ec55edee3a0`. Trước phát hành: Node 146/146, Panel Chromium 158 113/113, HA Core 2026.10.4 và 2026.12.3 có polling HTTP/mTLS loopback 30/30 mỗi bản, gồm timeout thực, reconnect, Monitor fixture restart, HA reload/restart và Screen Saver/wake mô phỏng. Xem kết quả CI trên commit/tag và [báo cáo review trước phát hành](IDLE-POLICY-READINESS-REPORT.md).

Quan sát TV thật trước phát hành: 31/31 HTTP 200 trong 601 giây Screen Saver, PID ổn định, policy rút gọn còn đọc được. Đây là API loopback rút gọn, **không phải nghiệm thu mTLS từ HAOS production**. **Chưa nghiệm thu screen wake thật bằng bản sửa.** Không khẳng định mọi nguyên nhân mất kết nối production đã được xác định.

### Người dùng tự cập nhật từ 1.3.0 hoặc 1.3.1

Nếu HACS đang quản lý tích hợp, chọn bản **1.3.2** khi có thông báo. Để cập nhật thủ công:

1. Tải [tv-time-watch-1.3.2.zip](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.2/tv-time-watch-1.3.2.zip) và đối chiếu [SHA256SUMS](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.2/SHA256SUMS).
2. Giải nén, thay thư mục `/config/custom_components/tv_time_watch/`. Giữ nguyên `/config/tv_time_watch/`, `.storage` và mục tích hợp hiện có.
3. Kiểm tra cấu hình, khởi động lại Home Assistant Core rồi tải lại trang `/tv-time-watch`.

[Hướng dẫn nâng và quay lui](https://github.com/quangtienhn/tv-time-watch/blob/v1.3.2/UPDATE-INSTRUCTIONS.md) · [Bộ App và Monitor v1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0) · [Các thay đổi từ v1.3.1](https://github.com/quangtienhn/tv-time-watch/compare/v1.3.1...v1.3.2)
