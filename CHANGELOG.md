# Thay đổi YGuard HA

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
