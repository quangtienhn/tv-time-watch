# TV Time Watch 1.3.7

**1.3.7 chỉ cập nhật Home Assistant.** Giữ Monitor 1.3.5 và TV App 1.3.0. Có thể chọn media_player làm nguồn TV đã xác minh; app đang chạy chỉ được xác nhận khi app_id của media player khớp Monitor. File picker ảnh nền luôn chọn được để xem trước và gửi khi Monitor kết nối.

# TV Time Watch 1.3.6

**1.3.6 chỉ cập nhật Home Assistant.** Giữ Monitor 1.3.5 và TV App 1.3.0. Tổng quan tách badge kết nối Monitor khỏi nguồn TV đã cấu hình. Chọn tệp ảnh rồi bấm **Dùng ảnh này** hoặc **Lưu cài đặt** để gửi ảnh thật lên Monitor.

**Để nhận cả hai bản sửa, nâng tích hợp HA và Monitor trên TV.** Giữ App chính thức 1.3.0. Gói HA không cài Monitor hoặc thay đổi dữ liệu TV.

[Bản phát hành 1.3.5](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.5) · [Manifest](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.5/release-manifest.json) · [SHA256SUMS](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.5/SHA256SUMS) · [Nâng cấp và quay lui](REST-AND-CONNECTIVITY-1.3.5.md)

Khi hết phiên, Monitor lưu mốc nghỉ để kiểm tra lại sau khi kết nối phục hồi. Nghỉ `0` tắt tự làm mới phiên. Bảng HA hiển thị riêng tình trạng kết nối Monitor, nguồn TV và trạng thái quản lý.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="custom_components/tv_time_watch/brand/dark_logo.png">
  <img src="custom_components/tv_time_watch/brand/logo.png" alt="TV Time Watch" width="260">
</picture>

Phụ huynh chọn ứng dụng trên TV LG, đặt thời gian cho mỗi phiên và cho cả ngày. TV tự đếm và áp dụng giới hạn khi Home Assistant (HA) mất kết nối. Bảng quản trị HA hiển thị dữ liệu Monitor ghi nhận, cho phép khóa, mở khóa và cấp thêm phút.

Chỉ xác nhận bật/tắt từ cảm biến nguồn đã chọn trong Configure. Khi mất kết nối, HA giữ cấu hình và lần ghi nhận gần nhất. Xem [hướng dẫn nâng tại chỗ](UPDATE-INSTRUCTIONS.md). Cài lần đầu hoặc chuyển từ `youtube_guard`? Đọc [quy trình cài bộ gốc](CLEAN-INSTALL.md), kiểm tra [định danh](IDENTIFIERS.md) và xem hướng dẫn nâng 1.3.5 ở trên.

[Xử lý sự cố](TROUBLESHOOTING.md) · [Kiểm thử CI](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml). Đối chiếu `SHA256SUMS` của từng phiên bản trước khi cài.

| Thành phần | Tệp tải | Vai trò |
|---|---|---|
| Home Assistant | [tv-time-watch-1.3.5.zip](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.5/tv-time-watch-1.3.5.zip) | Thay riêng `/config/custom_components/tv_time_watch/` |
| LG webOS | [App 1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0) | Giữ nguyên IPK chính thức đã cài |
| Monitor | [tv-time-watch-monitor-1.3.5.tar.gz](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.5/tv-time-watch-monitor-1.3.5.tar.gz) | Theo dõi ứng dụng, lưu hạn mức và mốc nghỉ |
| Khởi động Monitor | [70-tv-time-watch.example](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.3.5/70-tv-time-watch.example) | Thay cùng Monitor 1.3.5 để khớp checksum |

## Trước khi cài

- Cần quyền quản trị HA và quyền quản trị hợp lệ trên TV có Homebrew. Bản này kiểm tra đúng webOS `10.3.2-33`, Node `16.20.2` và bố cục thư mục trong hướng dẫn. Mức tối thiểu khai báo cho HA Core là `2026.10.0`. Hỗ trợ một TV cho mỗi hệ thống HA.
- Mỗi IPK đi cùng monitor và hook khởi động có hash tương ứng. Cài IPK không cài monitor. Phải có người lớn giám sát trong thời gian nâng cấp.
- **Chưa nghiệm thu production.** [Kiểm thử](TEST-REPORT.md) dùng HA Core 2026.10.4/2026.12.3 cô lập, TLS loopback và mô phỏng webOS. Người dùng tự triển khai và kiểm tra trên thiết bị.

## Sử dụng

1. Sau khi ghép, vào **TV Time Watch** trên thanh bên hoặc `/tv-time-watch`. **Configure** cho phép ẩn lối tắt và chọn cảm biến nguồn đã xác minh của đúng TV: `binary_sensor` với `device_class: power`, `on=bật`, `off=tắt`. Không dùng ping/kết nối, timeout hay suy đoán từ `media_player`. Không có nguồn, nguồn unknown/unavailable hoặc restored thì báo chưa xác minh. Có thể chọn **Ngừng dùng cảm biến nguồn đã chọn**. Chỉ quản trị viên dùng được bảng và API.
2. Khi nguồn xác nhận ON và Monitor xác nhận app: **Phát hiện ngay → Thêm và lưu**. Panel kiểm tra lại đích trước khi ghi; nếu đang sửa hoặc bị khóa, dùng **Thêm vào bản nháp**. Chưa có nguồn power thì dùng **Quét ứng dụng trên TV** khi Monitor sẵn sàng, hoặc nhập ID ở mục thu gọn; không coi app last-known là đang chạy. Quét cho phép tìm/chọn nhiều rồi **Thêm vào bản nháp → Lưu danh sách**. Được đặt tên, tắt và bỏ từng dòng, tối đa 12 kể cả dòng tắt. Danh sách rỗng ngừng tính giờ ứng dụng; giờ ngủ vẫn có hiệu lực.
3. Kiểm tra **30 phút/phiên, 70 phút/ngày, bước cấp 10 phút**, điều chỉnh và **Lưu cài đặt**. Mặc định chỉ chọn YouTube, quản lý tắt. Chọn **Bật quản lý** khi đã sẵn sàng. Hãy đối chiếu trạng thái sau mỗi thay đổi.
4. Chỉ ứng dụng đang ở trước và được chọn mới tính giờ. Tạm dừng video trong ứng dụng vẫn tính giờ. Đổi ứng dụng không làm mới phiên. Chọn **Đọc lại từ TV** để lấy trạng thái ngay. Ngày mặc định đổi lúc 00:00 UTC+7.
5. Đặt hạn mức riêng thứ Hai–Sáu và thứ Bảy–Chủ nhật. Giá trị 0 tắt giới hạn tương ứng. Thứ thay đổi lúc nửa đêm; tổng ngày chỉ làm mới vào giờ đã chọn. Nghỉ liên tục đủ 5 phút mặc định sẽ bắt đầu phiên mới nếu trạng thái TV đáng tin cậy. Đặt khoảng nghỉ 0 để tắt, hoặc 1–60 phút.
6. **Cấp thêm** tăng cả hai hạn mức đến lần làm mới ngày. Mức nhanh chỉ chọn số phút; bấm cấp để xác nhận. **Phiên mới** giữ tổng ngày. Khi hết phiên và còn giờ hôm nay, **Mở khóa** bắt đầu phiên mới. Hết ngày cần cấp thêm hoặc **Đặt lại ngày**. Lệnh này xóa tổng, phiên và thưởng. **Xóa phút thưởng** có thể khóa ngay.
7. **Giờ ngủ** mặc định tắt, có thể qua đêm; giờ đầu bằng giờ cuối sẽ không khóa. Khi bật quản lý, TV yêu cầu mã cả ở Home và ứng dụng ngoài danh sách. **Xem tự do** 30/60/120/180 phút tạm dừng tính và bỏ qua giờ ngủ, phiên và ngày. Khóa thủ công và phục hồi vẫn ưu tiên. Khi kết nối mất, đọc lại trước khi gửi lệnh tiếp.
8. **Ảnh nền riêng** nhận JPG, PNG và WebP tĩnh ≤8 MiB, mỗi cạnh ≤4096 và ≤8.847.360 điểm ảnh. Xoay ảnh trước khi tải vì EXIF bị loại. **Xóa ảnh riêng** trở về Hoàng hôn. Chỉ thao tác với ảnh tin cậy.

## Home Assistant

Năm sensor: thời gian còn lại trong phiên và ngày, đã dùng hôm nay (giây), ID ứng dụng Monitor ghi nhận và lý do khóa. Hạn mức vô hạn trả `unknown` cho thời gian còn lại. Ba binary sensor: khóa, xem tự do, đang tính giờ. Khi Monitor offline hoặc nguồn đã chọn xác nhận OFF, entity app/đang tính giờ là **unavailable**; API/cache vẫn giữ app cuối để chẩn đoán, không xóa quota/usage. Snapshot chính sách hợp lệ giữ **last-known**, timestamp/stale, không đếm tiếp như live. Không có snapshot hợp lệ thì dữ liệu unavailable. Bảng và entity dùng chung lịch đọc mỗi 20 giây, kể cả khi đóng bảng; Configure chọn 10–60 giây. ID app có thể được HA ghi lịch sử, xem [quyền riêng tư](SECURITY.md).

Ứng dụng hiện tại chưa xác định không làm mất snapshot chính sách hợp lệ. Khi Screen Saver làm webOS chưa sẵn sàng, bảng giữ số vừa đọc và không tự trừ thời gian; chỉ nội suy khi Monitor xác nhận đang tính giờ và đồng hồ tin cậy. Dữ liệu mất kết nối hoặc quá hạn không được hiển thị như live. Xem [giới hạn xác minh](RELEASE-NOTES.md).

Có thể sửa các field cấu hình được cho phép khi offline. Chúng nằm riêng ở **pending**, không phải trạng thái TV đã áp dụng. Khi kết nối lại, HA đọc mới rồi đồng bộ từng field; xung đột cần chọn rõ TV/HA. Mất ACK giữ **unknown**, không tự replay hoặc tự clear chỉ vì GET trùng giá trị. Bonus, reset, unlock, phiên mới, xem tự do, PIN và usage không được xếp hàng.

Trong **Developer Tools → Actions**, dùng tài khoản quản trị và chọn `tv_time_watch.lock`, `unlock`, `new_session`, `reset_day`, `grant` (bắt buộc `minutes`: số nguyên 1–1440) hoặc `parent_free` (`minutes`: 30, 60, 120 mặc định, 180). Tất cả cùng tiền tố `tv_time_watch.`. Lệnh thiếu ngữ cảnh người quản trị, kể cả tự động hóa ẩn danh, sẽ bị từ chối. Không tự gửi lại lệnh chưa xác nhận.

## Mã nguồn

[Kho chính thức](https://github.com/quangtienhn/tv-time-watch) · [Ghi chú phát hành](RELEASE-NOTES.md) · [Bảo mật](SECURITY.md) · [Quy trình build](RELEASE-CHECKLIST.md). Tệp **Source code** tự động của GitHub dành cho nhà phát triển. Người cài HA chọn đúng ZIP ở bảng trên.
