# Thay đổi YGuard HA

## 1.1.1 — sửa hiển thị sau khi cài qua Marketplace

- Thêm `categories` và `connectivity` vào manifest để Home Assistant 2026.12 hiện YGuard khi duyệt theo danh mục/thể loại kết nối, không chỉ khi tìm kiếm hoặc xem tất cả.
- Đăng ký một thiết bị YGuard riêng trong thiết bị đã ghép nối, với định danh ổn định theo Config Entry. Thiết bị dịch vụ của Marketplace vẫn là thiết bị quản trị cập nhật của repository, tách biệt với YGuard.
- Kiểm tra Brands view phục vụ icon/logo tùy chỉnh và fallback `dark_icon@2x.png` sang `icon@2x.png`.
- Không đổi domain `youtube_guard`, giao thức mTLS, dữ liệu Config Entry, hạn mức, PIN hoặc chính sách trên TV.

### Giới hạn

Bản sửa được kiểm tra cục bộ trên Home Assistant Core 2026.12.3. Chưa cài hoặc phát hành lên HA gia đình trong lần sửa này.

## 1.1.0 — chuẩn bị phát hành

- Thêm Config Flow, Options Flow, nhập cấu hình YAML cũ và kiểm soát một entry.
- Xác minh IPv4 private, cặp mTLS, trạng thái TV và lỗi kết nối an toàn.
- Đăng ký/gỡ panel theo lifecycle HA; tùy chọn sidebar có lưu bền, chỉ admin.
- Cải thiện bố cục, theme sáng/tối, keyboard focus, mobile, hai hạn mức, thông báo stale/offline và thao tác PIN.
- Thêm icon/logo SVG/PNG, tests, migration/security docs và archive build deterministic.
- Không đổi protocol/quota hoặc payload của TV monitor RC2.

### Giới hạn

`1.1.0` đã kiểm thử cục bộ. Chưa xác minh kho GitHub công khai, cài qua HACS/Marketplace hay nghiệm thu trên HA gia đình.

## 1.0.0-rc.1 — archive lịch sử

Mã cũ dùng YAML. Xem [hướng dẫn nâng cấp](MIGRATION.md) để chuyển sang Config Entry mà vẫn sử dụng bộ ghép cặp trước đó.
