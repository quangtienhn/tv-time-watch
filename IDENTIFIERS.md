# TV Time Watch · Định danh HA 1.3.4 và webOS 1.3.0

**Nếu đang dùng v1.2.0 chính thức, giữ tất cả giá trị bên phải**, chỉ thay phiên bản phần mềm. [Hướng dẫn nâng](UPDATE-INSTRUCTIONS.md). Bảng và phần bắt đầu lại bên dưới chỉ áp dụng khi chuyển từ YGuard.

Các giá trị ở cột **Gỡ hoặc lưu riêng** chỉ để nhận diện bộ thử nghiệm YGuard, kể cả bộ 1.2.0 đã hiển thị tên mới. Không sao chép chúng sang bản cài mới. Kho GitHub được đổi tên tại chỗ; lịch sử và các tag `v1.1.x` được giữ.

| Thành phần | Gỡ hoặc lưu riêng | Giá trị hiện tại | Tác động |
|---|---|---|---|
| Tích hợp HA | `youtube_guard` | `tv_time_watch` | Thay domain, thư mục trong `custom_components`, unique ID, tên luồng cấu hình và định danh thiết bị. Tạo một Config Entry mới, kiểm tra lại tự động hóa và tùy chọn thanh bên. |
| Cấu hình và cặp HA | `/config/youtube_guard/`, `youtube_guard:` | `/config/tv_time_watch/` | Ghép bằng UI, không nhập lại YAML, khóa, con trỏ `active` hay `pending` cũ. |
| Bảng quản trị | `/youtube-guard`, `youtube-guard-panel` | `/tv-time-watch`, `tv-time-watch-panel` | Cập nhật dấu trang. Tên TV Time Watch, biểu tượng `mdi:television`. |
| HTTP trong HA | `/api/youtube_guard`, `/youtube_guard_static/panel.js` | `/api/tv_time_watch`, `/tv_time_watch_static/panel.js?v=1.3.4` | `/apps`, `/wallpaper` và `/config` (intent HA-only) dưới API quản trị. |
| Ứng dụng LG | `com.local.youtubeguard` | `com.local.tvtimewatch` | ID ứng dụng và gói, nguồn CORS, thẻ được bảo vệ, đích mở màn hình PIN, thư mục ứng dụng và đối chiếu IPK cùng đổi. Phải gỡ thẻ cũ. |
| Monitor | `/var/lib/webosbrew/yt-screen-guard` hoặc bản thử tại `/media/developer/yt-screen-guard` | `/var/lib/webosbrew/tv-time-watch` | `data/` nằm trong thư mục mới. Tạo PIN, cặp và chính sách mới. Không chép sổ thời gian, `STOP`, khóa tiến trình hoặc bản sao trạng thái sang. |
| Mục khởi động | `70-yt-screen-guard` | `70-tv-time-watch` | Chỉ một mục trong `/var/lib/webosbrew/init.d/`. Kiểm tra manifest, chủ sở hữu, hash và quyền của app mới trước khi khởi động. |
| Tệp tạm | `/tmp/yt-screen-guard` | `/tmp/tv-time-watch` | Ghi riêng `boot-marker`, health và nhật ký. Không mang mốc thời gian qua lần cài mới. |
| TCP | `17821`, `17822`, `17823` | `17831`, `17832`, `17833` | Lần lượt là giao diện chỉ trên loopback TV, API mTLS và cửa sổ ghép tạm. Tách cổng ngăn máy khách cũ kết nối nhầm. Không chạy hai monitor cùng lúc. |

**Ứng dụng:** YouTube dùng `youtube.leanback.v4`, Stremio dùng `io.strem.tv` trong các bài thử. `com.mbs.communityhome` và `com.mbs.communityhomehelper` đều bị loại khỏi quản lý; chỉ ID đầu là Home ổn định. Schema 2 được mở rộng bằng `policy_version:3` và giao thức ghi kiểm tra `protocol:3`.

**Bắt đầu lại:** PIN, chứng chỉ và cặp tin cậy, mục và thiết bị HA, lựa chọn ứng dụng, hạn mức, giờ làm mới, bật/tắt, khóa, số phút đã dùng và đã cấp, ảnh nền và lời nhắc. Không có thao tác tự xóa dữ liệu cũ. Chỉ chủ thiết bị quyết định lưu riêng hoặc gỡ khi thực hiện [cài mới](CLEAN-INSTALL.md).
