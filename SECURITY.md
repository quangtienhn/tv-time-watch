# YGuard cho Home Assistant 1.1.1 — báo cáo rà soát bảo mật

**Kết quả cục bộ:** đã kiểm tra luồng dữ liệu của tích hợp, phân quyền trong HA Core, xử lý lệnh lỗi, đóng gói và xác thực mTLS qua loopback. Xem [môi trường và kết quả](TEST-REPORT.md). Việc công bố và triển khai cần rà soát lại kho đích, quyền truy cập HA và cách sao lưu khóa tại nơi cài.

## Thành phần nhạy cảm và luồng dữ liệu

- HA đọc `ca.pem`, `ha.pem` và `ha.key` trong `youtube_guard/` cạnh `configuration.yaml`. Dữ liệu kết nối trong Config Entry gồm `host` và tùy chọn `show_in_sidebar`. Tích hợp không sao chép nội dung tệp vào cấu hình, gói cài, URL hoặc nhật ký. Device registry của YGuard chỉ lưu định danh ổn định của Config Entry cùng tên/model công khai; không lưu `host`, khóa, chứng chỉ hay PIN.
- HA kết nối trực tiếp đến IPv4 nội bộ của TV trên cổng `17822`, dùng TLS 1.2 trở lên, xác thực hai chiều, đối chiếu IP với chứng chỉ và chỉ tin CA đã ghép. Thời gian chờ thao tác mạng là 5 giây. Không theo chuyển hướng HTTP.
- Trình duyệt tải mô-đun JS tĩnh khi tích hợp đang hoạt động. Mô-đun không chứa trạng thái, khóa hoặc thông tin kết nối. API `/api/youtube_guard` yêu cầu xác thực HA và kiểm tra quyền quản trị cho cả đọc và ghi. Bảng chờ xác nhận quyền trước lần đọc đầu. Quyền này độc lập với trạng thái thanh bên.
- Dùng HTTPS tin cậy để mở HA. Ô PIN yêu cầu trình duyệt có ngữ cảnh an toàn và Web Crypto; trình duyệt cũng có thể cho phép loopback trong thử nghiệm. Mã mới cần nhập hai lần. Bảng xóa ô nhập khi gửi, ẩn trang hoặc rời bảng. Trình duyệt tạo salt ngẫu nhiên 16 byte và tính PBKDF2-SHA256 600.000 vòng theo giao thức TV. Khi đặt lại PIN, HA chuyển tiếp salt và kết quả dẫn xuất đến TV qua mTLS. PIN rõ không được gửi tới API HA. **Bảo vệ cả nội dung yêu cầu đặt lại PIN**: người có quyền xem công cụ phát triển hoặc nhật ký chi tiết của proxy có thể đọc dữ liệu kiểm PIN. Không bật ghi nội dung yêu cầu và không chia sẻ bản ghi mạng.
- HA giới hạn JSON lệnh ở 4.096 byte, phản hồi trạng thái TV ở 8.192 byte. Chỉ các trường công khai đúng kiểu được chuyển đến trình duyệt. TV kiểm tra `instance` và `version` để từ chối lệnh cũ. YGuard không tự gửi lại lệnh ghi.

## Bảo vệ tệp ghép cặp

Trên POSIX, không cho nhóm hoặc người dùng khác ghi vào thư mục ghép cặp hay ba tệp. `ha.key` chỉ cho phép chủ sở hữu truy cập. Mỗi tệp phải là tệp thường, có một liên kết và kích thước 1–32.768 byte. Tích hợp từ chối liên kết tượng trưng ở thư mục ghép cặp hoặc tệp và từ chối tệp có nhiều liên kết cứng. Khuyến nghị `0700` cho thư mục, `0600` cho các tệp, chủ sở hữu là tài khoản HA. Trên Windows, quản trị viên cần kiểm soát ACL riêng. Không cấp quyền ghi thư mục cha cho tài khoản không tin cậy.

Chuyển đúng bộ tệp đã cấp qua kênh mã hóa có xác thực. Tích hợp không lấy khóa từ TV, tự cấp cặp hoặc ghi đè tệp. IP phải thuộc RFC1918 và khớp SAN của chứng chỉ TV. Nếu thiếu tệp, khôi phục đúng bản sao riêng trước khi thử lại. Không đưa khóa TV, khóa CA hay bản sao cấu hình vào kho mã nguồn.

## Kết quả kiểm tra

- API trả 401 khi chưa đăng nhập và 403 cho người dùng thường. Danh sách bảng mặc định của người dùng thường loại YGuard. HA từ chối cho tài khoản thường mở hoặc gửi biểu mẫu tùy chọn.
- Dữ liệu lệnh không hợp lệ bị chặn trước khi gọi TV. Thử thiếu tệp, sai loại tệp, sai PEM, sai CA, thiếu hoặc sai chứng chỉ máy khách đều bị từ chối.
- Ba lệnh cấp phút cùng phiên bản chỉ có một lệnh thành công. Khi gỡ tích hợp, lệnh đang chờ bị loại. Hai tuyến HTTP đăng ký một lần, trả 404 cho yêu cầu quản trị và mô-đun khi đã gỡ, không giữ máy khách cũ.
- Phản hồi trạng thái không trả `pin`, `digest`, `salt`, `access` hoặc trường ngoài danh sách. Sau lỗi ghi, bảng chặn lệnh tiếp theo cho đến khi phụ huynh chọn đọc lại.
- Hai ZIP được dựng theo danh sách tệp cho phép. Kiểm tra đường dẫn, định dạng, chữ ký PEM và một số mẫu thông tin nhạy cảm. Cần đọc lại thay đổi trước khi công bố; phép lọc theo mẫu không phát hiện được mọi dạng bí mật.

## Giới hạn

- Đây là rà soát mã và kiểm thử chức năng tại máy phát triển. Chưa xác nhận ACL, sao lưu, proxy, trình duyệt, mạng LAN hoặc thiết bị thực của người dùng.
- Mọi quản trị viên HA đều có quyền điều khiển TV và đặt lại PIN. Bảo vệ tài khoản, phiên đăng nhập, máy quản trị, thư mục HA và bản sao lưu chứa khóa. Mã tùy chỉnh trong HA và quyền root trên TV thuộc phạm vi tin cậy.
- Hủy yêu cầu hoặc mất kết nối không đảm bảo TV chưa nhận lệnh. Đọc lại trạng thái trước khi cấp thêm. Nếu chưa chắc PIN đã đổi, tự xác nhận trên TV trong môi trường tin cậy.
- SHA-256 giúp đối chiếu tệp với nguồn tin cậy, không chứng minh danh tính nhà phát hành. Chỉ tải bản sửa từ repository/tag mà chủ dự án đã xác nhận và đối chiếu `SHA256SUMS` đi kèm.

## Báo cáo lỗ hổng

Đợi chủ dự án xác nhận GitHub repository và bật kênh báo cáo private trước khi nêu đường gửi security issue. Đừng đính kèm pair, PIN, log bí mật hay ảnh chứa thông tin HA công khai.
