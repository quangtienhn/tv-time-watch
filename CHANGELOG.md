# Thay đổi YGuard HA

## 1.1.2 — ghép nối tại TV · 27/12/2026

- Cài mới chỉ cần IP TV và xác nhận mã trùng khớp trên hai màn hình. PIN phụ huynh vẫn nhập tại TV. HA tự cấp chứng chỉ, bảo vệ khóa và kiểm tra mTLS trước khi hoàn tất.
- Dùng lại kết nối 1.1.1 và YAML cũ. Chọn **Ghép lại** để thay kết nối khi đổi IP hoặc hết hạn. Giữ nguyên tệp cũ; nếu gián đoạn, YGuard kiểm tra lại bằng yêu cầu đọc.
- Ghép mới cần **Giờ xem 1.0.1** và monitor **1.0.1-rc.1** tương thích. HA không tự nâng cấp TV. Không đổi hạn mức, PIN hoặc giao diện bảng điều khiển HA.
- Đã thử với LG 65QNED80SRA và HA Core 2026.12.3 riêng. Ghép thành công khi thử lại, giữ kết nối qua khởi động lại và xác nhận lệnh khóa, mở khóa, tạm tắt. Xem [kết quả và giới hạn](TEST-REPORT.md).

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
