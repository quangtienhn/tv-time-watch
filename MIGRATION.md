# Chuyển YGuard RC1 từ YAML sang Config Flow 1.1.1

Mục tiêu là giữ nguyên hạn mức, PIN, khóa, lịch sử và cặp chứng chỉ trên TV. Tích hợp HA chỉ đổi cách lưu địa chỉ TV và điều khiển giao diện. Không có thao tác nào trong hướng dẫn này cần cài lại, reboot, reset hoặc gửi lệnh tới TV ngoài phép đọc trạng thái để bắt cặp.

## Trước khi bắt đầu

1. Sao lưu Home Assistant, gồm cấu hình YAML, `.storage`, mã cũ trong `custom_components/youtube_guard/` và thư mục ghép cặp `youtube_guard/`. Kiểm tra có thể khôi phục bản sao, giữ ở nơi hạn chế quyền đọc.
2. Xác nhận TV vẫn chạy monitor RC2 với cặp HA hiện tại. Không copy `guard/.local/` của máy phát triển; không lấy file production vào gói hay Git.
3. Không xóa, tạo mới hoặc ghi đè `/config/youtube_guard/`. Kiểm tra riêng `ca.pem`, `ha.pem`, `ha.key` và quyền sở hữu. Nếu thiếu hoặc sai cặp, dừng và phục hồi đúng bộ cũ qua kênh quản trị riêng.
4. Cài file component 1.1.1 vào `/config/custom_components/youtube_guard/`. Không chép một thư mục integration thứ hai dưới tên khác.
5. Khởi động lại Home Assistant khi có thể chấp nhận gián đoạn. Chưa thêm `youtube_guard:` mới vào YAML.

## Trường hợp A — đang dùng YAML, chưa tạo Config Entry

Ví dụ cấu hình cũ:

```yaml
youtube_guard:
  host: 192.168.50.42
```

Ở lần setup, YGuard giữ YAML hiện tại và tạo một Config Entry từ địa chỉ đã khai báo. Entry tiếp tục dùng `youtube_guard/ca.pem`, `ha.pem`, `ha.key` hiện có. Nếu TV không online, entry giữ trạng thái retry; HA sẽ thử lại. Mã component ghi warning migration, không xóa YAML hoặc chứng chỉ.

1. Mở **Settings → Devices & services**.
2. Chờ integration entry **YGuard** được tạo và nạp; nếu TV vừa ngủ/chưa chạy, chờ kết nối hoặc dùng **Reload** sau khi TV sẵn sàng.
3. Đối chiếu địa chỉ TV trong **Reconfigure** rồi đóng mà không gửi. Mở bảng và đối chiếu hạn mức, thời gian và trạng thái khóa. Khi mở bảng, YGuard chỉ đọc trạng thái.
4. Kiểm tra admin vẫn mở được `/youtube-guard` khi bỏ shortcut khỏi sidebar.
5. Sao lưu xong mới xóa duy nhất block `youtube_guard:` cũ khỏi YAML. Không xóa những khóa khác. Kiểm tra cấu hình rồi restart/reload Core nếu HA yêu cầu.
6. Mở lại entry, kiểm tra bảng và cặp mTLS sau khi tải lại.

## Trường hợp B — đã có Config Entry từ lần cài trước

Entry đã có sẽ được ưu tiên nếu YAML cũ còn sót. HA không tạo entry thứ hai. Địa chỉ trong entry vẫn được giữ. So sánh địa chỉ với chứng chỉ rồi mới xóa YAML. Nếu muốn thay IP hoặc vừa thay đúng cặp tại cùng IP, dùng **Reconfigure**; flow kiểm tra kết nối trước khi đổi. Nếu xác thực lỗi, entry hiện hành vẫn được giữ.

## Hoàn tác

Nếu bản mới không khởi chạy:

1. Không đổi gì trên TV. Không thay pair trong `/config/youtube_guard/`.
2. Giữ lại snapshot/backup để so sánh; chỉ đặt lại phiên bản component HA trước đó mà bạn đã xác định và sao lưu.
3. RC1 chỉ hiểu YAML. Ưu tiên khôi phục đồng bộ mã, YAML và trạng thái cấu hình HA từ bản sao ngay trước nâng cấp. Tránh sửa tay `.storage` hoặc để mục 1.1.1 hoạt động với mã RC1. Kiểm tra cấu hình trước khi khởi động lại HA Core và đọc lại trạng thái. Nếu YAML vẫn còn, gỡ riêng Config Entry 1.1.x có thể dẫn tới nhập lại vào lần khởi động kế tiếp.
4. Đọc log HA đã che IP nếu cần chia sẻ; tuyệt đối không gửi khóa riêng, PIN, verifier, dữ liệu `.storage` hay bản backup.

## Phạm vi kiểm tra

Flow nhập YAML và giữ cấu hình cũ được thử trong HA Core cục bộ, với Home Assistant auth, entry manager và mTLS/TV giả lập. Bản sửa 1.1.1 đã chạy lại trên HA Core 2026.12.3 với loader từ thư mục cấu hình mới. Chưa thực hiện migration trên HA gia đình. Tích hợp không được cài hoặc restart trên hệ thống production trong công việc này.
