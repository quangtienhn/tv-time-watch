# TV Time Watch 1.3.0 · Xử lý sự cố, gỡ cài đặt và quay lui

**Quay lại bản 1.2.0 cùng định danh:** xem [điều kiện quay lui](UPDATE-INSTRUCTIONS.md#quay-lui-về-120) trước khi thao tác. Không gỡ mục HA hoặc chạy `init` khi chỉ cần hạ phiên bản.

**Ngừng thử và giữ người lớn kiểm soát TV** khi không rõ tiến trình nào đang quản lý, bị đóng nhầm ứng dụng, sai hash, dữ liệu hỏng, ghép sai hoặc thấy vòng lặp khởi động. Lúc monitor ngừng, hạn mức không được thực thi. Không thử sửa bằng cách xóa trạng thái, đặt lại giờ, bỏ xác minh TLS hay ghép lại liên tục.

## Khoanh vùng lỗi

| Hiện tượng | Kiểm tra và xử lý |
|---|---|
| Kiểm tra trước cài báo `STOP` | Kiểm tra [định danh](IDENTIFIERS.md), việc gỡ hook và IPK. Nếu đã có bộ mới, đây không còn là cài sạch. Không chạy lại `init`. Không dừng tiến trình không rõ nguồn gốc. |
| Home Assistant không tìm thấy tích hợp | Kiểm tra `/config/custom_components/tv_time_watch/manifest.json`, phiên bản HA, quyền đọc, tên thư mục và một bản duy nhất. Kiểm tra cấu hình, khởi động lại Core và tải lại trang. Tìm **TV Time Watch** trong Add integration. |
| Không có thanh bên | Dùng tài khoản quản trị. Thử `/tv-time-watch`, kiểm tra Configure và các mục ẩn trong hồ sơ người dùng. Nếu tích hợp chưa nạp, bật TV, chờ monitor sẵn sàng rồi chọn Reload. |
| TV báo mất kết nối | Xác nhận IPK `com.local.tvtimewatch`, `VERSION`, hook và hash từ cùng release. Từ `/var/lib/webosbrew/tv-time-watch`, dùng `sh src/parent.sh status`, kiểm tra `data/STOP` và `node src/check.cjs running` khi TV ở Home và màn hình đang bật. API tại `127.0.0.1:17831` chỉ dành cho TV. |
| Không tự chạy sau khi bật nguồn | Xác minh Homebrew thực sự chạy `init.d`, đúng một tệp `70-tv-time-watch` quyền `0755`, `data/provisioned`, không có `STOP`, IPK vẫn còn và firmware đúng. Đợi ứng dụng được gắn và giờ hệ thống hợp lệ. Hook có thể thoát khi webOS đổi quyền hoặc tệp sai hash. Không dùng `chmod -R` hoặc bỏ qua kiểm tra. |
| Không ghép được | Đảm bảo hai thiết bị có giờ đúng, dùng địa chỉ IPv4 nội bộ đang hiện trên TV, mạng cho phép kết nối nội bộ và cửa sổ `Ghép HA` còn mở. Ghép dùng `17833` trong tối đa 90 giây; sau xác nhận, HA dùng mTLS `17832`. Không mở port ra Internet. Nếu gián đoạn sau khi đã chấp thuận, nhập lại IP hoặc Reload trước để HA xác minh cặp đang chờ. |
| Lỗi TLS hoặc đổi IP | Kiểm tra ngày, IP trên chứng chỉ và quyền đọc của tài khoản HA. Không dùng lại khóa của lần thử cũ. Khi đổi IP hoặc chứng chỉ hết hạn, chọn **Reconfigure → Ghép lại** và xác minh hai màn hình. Khi TV chấp nhận cặp mới, cặp trước có thể mất hiệu lực. |
| Không tính giờ hoặc từ chối app | Kiểm tra quản lý đang bật, ID chính xác và bật theo dõi ở dòng tương ứng. Chọn **Lưu danh sách** rồi **Đọc lại từ TV**. Chỉ ứng dụng thường có metadata phù hợp mới được chọn. Launcher, màn hình PIN và ứng dụng hệ thống được bảo vệ. Khi mất sự kiện, monitor chờ xác nhận foreground và nguồn. |
| Không mở lại sau PIN | Kiểm tra giờ ngủ, khóa thủ công và cả hai hạn mức. TV chỉ thử một lần khi còn đúng thẻ PIN và đích hợp lệ. Lệnh HA gỡ khóa có thể trở về ứng dụng khi đang ở màn khóa. |
| Không quét được | Kiểm tra monitor 1.3.0, TV đang hoạt động và quyền quản trị. Lỗi quét có thời gian chờ 10 giây; kết quả có thể lưu trong RAM 60 giây. Dùng ứng dụng hiện tại hoặc nhập ID. |
| Chỉ đọc hoặc thiếu icon | Xem phiên bản panel, monitor, gói HA và [checklist Brands](UPDATE-INSTRUCTIONS.md#home-assistant-os). |
| Lệnh quá hạn hoặc xung đột | **Đọc lại từ TV** trước khi gửi lệnh tiếp. Bản sửa đang chờ sẽ bị bỏ. Không cấp phút hai lần. Nếu báo `recovery`, dừng và giữ nguyên cả hai bản dữ liệu để kiểm tra. |

## Dừng và gỡ bộ 1.3.0

1. Sao lưu riêng HAOS và bản cài TV. Gỡ mục `tv_time_watch` trong **Devices & services**, chuyển bản tích hợp và thư mục ghép khỏi đường dẫn đang hoạt động. Nếu đã tự khai báo YAML, bỏ đúng khóa tương ứng để tránh nhập lại. Kiểm tra cấu hình và khởi động lại Core. Gỡ entry không tự hủy cặp lưu trên TV.
2. Về Home. Trong thư mục monitor chạy `sh src/parent.sh stop --confirm`. Đợi tiến trình dừng thật. Xác nhận `sh src/parent.sh status` báo `stopped=true`, `reserved_ms=0`, hai bản trạng thái khớp và không còn listener hay watcher của bản này. Giữ nguyên `STOP` khi cất bản sao. Nếu chỉ tạm dừng và cần chạy lại **cùng bộ**, sau khi xác minh mọi tệp, chạy `sh src/parent.sh resume --confirm`, sau đó `sh /var/lib/webosbrew/init.d/70-tv-time-watch` một lần và kiểm tra `node src/check.cjs running`.
3. Khi đã dừng, sao lưu toàn bộ thư mục, quyền và hook. Cất hook ngoài `init.d/` trước khi chuyển thư mục monitor sang kho riêng. Gỡ IPK theo ID bằng trình quản lý gói. Không tác động hook và ứng dụng khác. Kiểm tra các tiến trình, đường dẫn, thẻ và cổng sau khi bật lại TV. Không chia sẻ bản sao chứa khóa.

## Chỉ khi thay YGuard: quay về baseline v1.1.2

- [Bộ cài và checksum gốc](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.1.2). Baseline gồm tích hợp HA `1.1.2`, IPK `1.0.1`, monitor `1.0.1-rc.1` và **hook trong chính tar đó**. Các tệp có tên cũ theo lịch sử. Đối chiếu `SHA256SUMS` của release cũ. Kiểm tra firmware và các phụ thuộc phiên bản cũ, gồm YouTube 0.5.3 và OpenLauncher 2.0.0 trên thiết bị thử ban đầu.
- Dừng và gỡ bộ mới theo thứ tự trên. Khôi phục IPK, monitor, dữ liệu và hook đúng bản cũ từ một bộ sao lưu nhất quán. Đối chiếu hash, owner, quyền và trạng thái `STOP` trước khi khởi động theo hướng dẫn bản cũ. Chỉ phục hồi cặp còn hợp lệ và chưa bị thu hồi. Không nhập sổ hoặc cặp của 1.2.0 vào 1.1.2. Không hoàn lại thời gian bằng cách chép đè một bản trạng thái cũ.
- Khôi phục HA theo cùng mốc với bộ TV trước khi ghép, gồm đúng thư mục tích hợp và cặp tin cậy. Kiểm tra những thay đổi HA khác có thể bị ảnh hưởng bởi phục hồi toàn bộ bản sao. Nếu thiếu cặp, dùng quy trình ghép riêng của phiên bản đó. Khởi động lại Core, đối chiếu trạng thái, kiểm tra YouTube và việc tự chạy sau khởi động. Bản 1.1.2 chỉ quản lý YouTube.
- Nếu chưa từng có bản cài v1.1.2, đây là cài riêng bản cũ, không thể khôi phục dữ liệu chưa sao lưu. Nếu bộ cũ không đáp ứng điều kiện hoặc cài IPK thất bại, giữ monitor dừng, không trộn hai bộ. Chưa thử quay lui vật lý từ bản đổi định danh.
