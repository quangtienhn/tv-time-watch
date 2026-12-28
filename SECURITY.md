# TV Time Watch 1.2.0 · Bảo mật

Chỉ sử dụng trên mạng riêng tin cậy. TV có quyền quản trị hệ thống, HA và các quản trị viên HA đều thuộc phạm vi tin cậy. Không chuyển tiếp cổng ra Internet. Dùng HTTPS cho giao diện quản trị. Người dùng thường không được phép đọc hoặc gửi lệnh trên bảng. Mọi quản trị viên HA có thể thay hạn mức và đặt lại PIN.

- Ứng dụng TV chỉ gọi API cục bộ `127.0.0.1:17831`. Phụ huynh nhập PIN qua TTY riêng khi tạo mới và trên TV khi quản trị. Không ghi PIN vào tham số lệnh. Phiên quản trị TV có thời hạn, bộ đếm sai PIN có thời gian chờ. Khi đặt lại PIN trên HA, trình duyệt tạo dữ liệu xác minh trước khi gửi. Bảo vệ cả dữ liệu dẫn xuất này.
- Khi phụ huynh mở **Ghép HA**, TV tạo khóa riêng và mở cửa sổ `17833` tối đa 90 giây. Bước đầu trao đổi thông tin công khai, chưa xác thực được đối tác. Cần so khớp cả tám nhóm trên hai màn hình tin cậy và xác nhận TV trước HA. Hủy nếu khác hoặc yêu cầu bất ngờ. Kết nối điều khiển bình thường dùng `17832`, TLS từ 1.2, chứng chỉ hai chiều và kiểm tra IP trong SAN. Thời hạn chứng chỉ 365 ngày.
- Bảo vệ `/config/tv_time_watch/` và thư mục `data/` trên TV, gồm cặp ghép hiện hành, tệp chờ, bản sao, bộ đếm và PIN đã dẫn xuất. Dùng thư mục riêng `0700` và tệp `0600` cho dữ liệu trên POSIX. Gỡ mục cấu hình không tự xóa những tệp này. Mã hóa và kiểm tra khả năng phục hồi của bản sao.
- Không bật ghi nội dung yêu cầu ở proxy. Không gửi khóa, chứng chỉ, mã ghép, dữ liệu PIN, nhật ký thô, ảnh màn hình riêng, địa chỉ mạng hoặc bản sao cấu hình lên GitHub. Khi cần báo cáo vấn đề nhạy cảm, liên hệ riêng người quản lý dự án. Chỉ dùng issue công khai cho thông tin đã loại dữ liệu riêng.

SHA-256 giúp kiểm tra tệp tải xuống. Bản phát hành không kèm chữ ký độc lập. Rà soát nguồn và quyền của từng thành phần trước khi dùng.
