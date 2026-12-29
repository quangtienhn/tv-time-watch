# TV Time Watch 1.3.1

**Chỉ cập nhật tích hợp Home Assistant.** Nếu TV đã chạy App và Monitor 1.3.0, hãy giữ nguyên cả hai. Không cần ghép nối lại hay chuyển đổi dữ liệu. TV tiếp tục tự tính giờ và áp dụng hạn mức khi HA mất kết nối.

### Thay đổi so với v1.3.0

- **Cập nhật trạng thái:** bảng điều khiển và các entity dùng chung một lịch đọc TV, kể cả khi đóng bảng. Mặc định 20 giây, có thể chọn 10–60 giây trong **Configure**.
- **Khi mất kết nối:** đồng hồ dừng hiển thị số cũ khi dữ liệu quá hạn hoặc TV chưa sẵn sàng. Khi kết nối phục hồi, bảng tiếp tục đếm từ dữ liệu mới của TV. Lệnh ghi chưa được xác nhận sẽ không tự gửi lại.
- **Đọc lại từ TV:** nút làm mới yêu cầu trạng thái trực tiếp từ TV, báo tiến trình và kết quả. Các yêu cầu đọc đồng thời dùng chung một lượt GET.
- **Giao diện:** tăng tương phản đường viền ở chế độ sáng và tối, đưa nhóm điều khiển lên gần đồng hồ, điều chỉnh bố cục trên điện thoại và làm rõ mức cấp phút mặc định.

### Nâng cấp từ 1.3.0

Nếu HACS đang quản lý tích hợp, chọn bản **1.3.1** khi có thông báo. Để cập nhật thủ công:

1. Tải [tv-time-watch-1.3.1.zip](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.1/tv-time-watch-1.3.1.zip) và đối chiếu [SHA256SUMS](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.1/SHA256SUMS).
2. Giải nén, thay thư mục `/config/custom_components/tv_time_watch/`. Giữ nguyên `/config/tv_time_watch/`, `.storage` và mục tích hợp hiện có.
3. Kiểm tra cấu hình, khởi động lại Home Assistant Core rồi tải lại trang `/tv-time-watch`.

[Hướng dẫn nâng và quay lui](https://github.com/quangtienhn/tv-time-watch/blob/v1.3.1/UPDATE-INSTRUCTIONS.md) · [Bộ App và Monitor v1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0) · [Các thay đổi từ v1.3.0](https://github.com/quangtienhn/tv-time-watch/compare/v1.3.0...v1.3.1)
