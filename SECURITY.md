# YGuard cho Home Assistant 1.1.2 — ghép nối và bảo mật

**Kết quả cục bộ:** đã kiểm tra luồng dữ liệu của tích hợp, phân quyền trong HA Core, xử lý lệnh lỗi, đóng gói và xác thực mTLS qua loopback. Xem [môi trường và kết quả](TEST-REPORT.md). Việc công bố và triển khai cần rà soát lại kho đích, quyền truy cập HA và cách sao lưu khóa tại nơi cài.

## Thành phần nhạy cảm và luồng dữ liệu

- HA đọc `ca.pem`, `ha.pem` và `ha.key` trong `youtube_guard/` cạnh `configuration.yaml` (bản cũ) hoặc trong thư mục riêng cho từng lần ghép. Config Entry gồm `host` và tùy chọn `show_in_sidebar`. Tích hợp không sao chép nội dung tệp vào cấu hình, gói cài, URL hoặc nhật ký. Device registry của YGuard chỉ lưu định danh ổn định của Config Entry cùng tên/model công khai; không lưu `host`, khóa, chứng chỉ hay PIN.
- HA kết nối trực tiếp đến IPv4 nội bộ của TV trên cổng `17822`, dùng TLS 1.2 trở lên, xác thực hai chiều, đối chiếu IP với chứng chỉ và chỉ tin CA đã ghép. Thời gian chờ thao tác mạng là 5 giây. Không theo chuyển hướng HTTP.
- Trình duyệt tải mô-đun JS tĩnh khi tích hợp đang hoạt động. Mô-đun không chứa trạng thái, khóa hoặc thông tin kết nối. API `/api/youtube_guard` yêu cầu xác thực HA và kiểm tra quyền quản trị cho cả đọc và ghi. Bảng chờ xác nhận quyền trước lần đọc đầu. Quyền này độc lập với trạng thái thanh bên.
- Dùng HTTPS tin cậy để mở HA. Ô PIN yêu cầu trình duyệt có ngữ cảnh an toàn và Web Crypto; trình duyệt cũng có thể cho phép loopback trong thử nghiệm. Mã mới cần nhập hai lần. Bảng xóa ô nhập khi gửi, ẩn trang hoặc rời bảng. Trình duyệt tạo salt ngẫu nhiên 16 byte và tính PBKDF2-SHA256 600.000 vòng theo giao thức TV. Khi đặt lại PIN, HA chuyển tiếp salt và kết quả dẫn xuất đến TV qua mTLS. PIN rõ không được gửi tới API HA. **Bảo vệ cả nội dung yêu cầu đặt lại PIN**: người có quyền xem công cụ phát triển hoặc nhật ký chi tiết của proxy có thể đọc dữ liệu kiểm PIN. Không bật ghi nội dung yêu cầu và không chia sẻ bản ghi mạng.
- HA giới hạn JSON lệnh ở 4.096 byte, phản hồi trạng thái TV ở 8.192 byte. Chỉ các trường công khai đúng kiểu được chuyển đến trình duyệt. TV kiểm tra `instance` và `version` để từ chối lệnh cũ. YGuard không tự gửi lại lệnh ghi.

## Bảo vệ tệp ghép cặp

Trên POSIX, không cho nhóm hoặc người dùng khác ghi vào thư mục ghép cặp hay ba tệp. `ha.key` chỉ cho phép chủ sở hữu truy cập. Mỗi tệp phải là tệp thường, có một liên kết và kích thước 1–32.768 byte. Tích hợp từ chối liên kết tượng trưng ở thư mục ghép cặp hoặc tệp và từ chối tệp có nhiều liên kết cứng. Khuyến nghị `0700` cho thư mục, `0600` cho các tệp, chủ sở hữu là tài khoản HA. Trên Windows, quản trị viên cần kiểm soát ACL riêng. Không cấp quyền ghi thư mục cha cho tài khoản không tin cậy.

YGuard tạo thư mục riêng `0700` và tệp `0600` ngay khi mở trên POSIX, kiểm tra loại tệp và quyền, ghi bền từng tệp rồi đổi tên con trỏ. Trong khi xác nhận, `pending` chỉ tới bộ mới. HA chỉ chuyển `pending` thành `active` sau khi kiểm tra được trạng thái bằng mTLS trên cổng thường. Khởi động lại sẽ thử đọc để xử lý trường hợp mất phản hồi. Các thế hệ cũ và vật liệu đang chờ khi có gián đoạn phải được bảo vệ như bộ đang hoạt động, kể cả trong bản sao lưu. Gỡ mục HA không xóa thư mục này.

## Xác nhận lần đầu

1. Phụ huynh đăng nhập trực tiếp trên TV và chọn **Ghép HA**. TV tạo khóa EC P-256 và mở cổng 17823 chỉ trên các IPv4 nội bộ đang dùng, tối đa 90 giây trong phiên quản trị. HA chọn một IP qua biểu mẫu. HTTP ban đầu chỉ chuyển khóa công khai TV và hai chứng chỉ công khai. Chưa tin cậy danh tính bên kia ở bước này. Bên khác trên LAN có thể gây gián đoạn; chỉ ghép trên mạng tin cậy.
2. HA tạo khóa máy khách và CA riêng cho lần ghép, ký chứng chỉ máy khách và chứng chỉ máy chủ có IP TV trong SAN. Khóa CA chỉ dùng trong bộ nhớ; mỗi khóa thiết bị ở lại nơi tạo. Hai bên tính 128 bit đầu của SHA-256 trên DER của CA và chứng chỉ TV nối theo thứ tự đó. **Phải kiểm tra cả tám nhóm trên hai màn hình tin cậy**; hủy nếu khác. Không nhập PIN quản trị TV vào HA để ghép.
3. Khi duyệt trên TV, cổng này chuyển sang mTLS giới hạn cho xác minh và chốt ghép. Sau khi duyệt trên HA, HA xác thực TV và TV xác thực HA trước khi nhận yêu cầu chốt. Kết nối mới có hiệu lực 365 ngày. Thay IP hoặc hết hạn cần ghép lại có phụ huynh. Chưa có gia hạn nền.
4. Không chuyển tiếp cổng ra Internet. Dùng HTTPS đáng tin cậy cho trình duyệt HA. Quyền quản trị HA và màn hình xác nhận trên TV đều thuộc phạm vi tin cậy. Không đưa khóa riêng hoặc bản sao cấu hình vào kho mã nguồn.

## Kết quả kiểm tra

- API trả 401 khi chưa đăng nhập và 403 cho người dùng thường. Danh sách bảng mặc định của người dùng thường loại YGuard. HA từ chối cho tài khoản thường mở hoặc gửi biểu mẫu tùy chọn.
- Dữ liệu lệnh không hợp lệ bị chặn trước khi gọi TV. Thử thiếu tệp, sai loại tệp, sai PEM, sai CA, thiếu hoặc sai chứng chỉ máy khách đều bị từ chối.
- Ba lệnh cấp phút cùng phiên bản chỉ có một lệnh thành công. Khi gỡ tích hợp, lệnh đang chờ bị loại. Hai tuyến HTTP đăng ký một lần, trả 404 cho yêu cầu quản trị và mô-đun khi đã gỡ, không giữ máy khách cũ.
- Phản hồi trạng thái không trả `pin`, `digest`, `salt`, `access` hoặc trường ngoài danh sách. Sau lỗi ghi, bảng chặn lệnh tiếp theo cho đến khi phụ huynh chọn đọc lại.
- ZIP được dựng theo danh sách tệp cho phép. Kiểm tra đường dẫn, định dạng và mẫu thông tin nhạy cảm; phép lọc không phát hiện mọi dạng bí mật.

## Giới hạn

- Đã kiểm tra thêm quyền tệp và kết nối LAN với một TV thật và HA Core thử nghiệm. Chỉ dùng ứng dụng cục bộ đáng tin cậy trên TV. Kiểm tra quyền tệp sau khi khởi động lại và bảo vệ dữ liệu ngoài thư mục ứng dụng do webOS quản lý. Chưa xác nhận proxy, trình duyệt hay lưu trữ trên HAOS của người dùng.
- Mọi quản trị viên HA đều có quyền điều khiển TV và đặt lại PIN. Bảo vệ tài khoản, phiên đăng nhập, máy quản trị, thư mục HA và bản sao lưu chứa khóa. Mã tùy chỉnh trong HA và quyền root trên TV thuộc phạm vi tin cậy.
- Hủy yêu cầu hoặc mất kết nối không đảm bảo TV chưa nhận lệnh. Đọc lại trạng thái trước khi cấp thêm. Nếu chưa chắc PIN đã đổi, tự xác nhận trên TV trong môi trường tin cậy.
- SHA-256 giúp đối chiếu tệp với nguồn tin cậy, không chứng minh danh tính nhà phát hành. Chỉ tải bản sửa từ repository/tag mà chủ dự án đã xác nhận và đối chiếu `SHA256SUMS` đi kèm.

## Báo cáo lỗ hổng

Đợi chủ dự án xác nhận GitHub repository và bật kênh báo cáo private trước khi nêu đường gửi security issue. Đừng đính kèm pair, PIN, log bí mật hay ảnh chứa thông tin HA công khai.
