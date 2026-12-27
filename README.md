# YGuard for Home Assistant

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="custom_components/youtube_guard/brand/dark_logo.png">
  <img src="custom_components/youtube_guard/brand/logo.png" alt="YGuard" width="220">
</picture>

YGuard cho phép quản trị viên Home Assistant (HA) xem thời gian còn lại, đổi hạn mức và cấp thêm phút xem YouTube. TV LG lưu thời gian đã dùng và áp dụng giới hạn ngay cả khi mất kết nối HA.

**Bản sửa 1.1.1 đã kiểm tra cục bộ trên Home Assistant Core 2026.12.3; chưa phát hành trong lần đóng gói này.** Kho dự kiến là `https://github.com/quangtienhn/yguard`. Nếu đang dùng **Giờ xem** với YAML, đọc [hướng dẫn nâng cấp](MIGRATION.md) trước khi thay tệp. Có thể mở [bản mô phỏng](preview.html) trong bản mã nguồn đã giải nén để thử giao diện với dữ liệu giả.

## Tương thích

- Mức tối thiểu khai báo trong HACS: Home Assistant Core **2026.10.0**. Đã chạy kiểm thử bản sửa trên **2026.12.3**.
- Một TV đã chạy YGuard monitor `1.0.0-rc.2` với API mTLS, có thể truy cập từ HA qua mạng nội bộ.
- Ba tệp ghép cặp của HA đã cấp cho TV này. Gói HA chỉ cài thành phần quản trị trên HA.
- Một tài khoản quản trị HA, kết nối HTTPS và trình duyệt hiện đại. Bảng điều khiển dùng tiếng Việt; biểu mẫu cấu hình có tiếng Việt và tiếng Anh.

## Cài tệp tích hợp

Chọn **một** cách dưới đây. Cần cài tệp trước khi tìm **YGuard** trong **Add integration**. HACS và Marketplace yêu cầu kho GitHub công khai có `hacs.json` và `custom_components/youtube_guard/` ở thư mục gốc. Chỉ dùng URL sau khi chủ dự án xác nhận.

### HACS trên HA trước 2026.11

1. Mở HACS, chọn **⋮ → Custom repositories**.
2. Nhập URL GitHub repository đã phát hành, chọn loại **Integration**, rồi thêm và cài **YGuard**.
3. Khởi động lại Home Assistant khi HACS yêu cầu.
4. Vào **Settings → Devices & services → Add integration → YGuard**.

### Marketplace trên HA từ 2026.11

1. Vào **Settings → Marketplace → Add from link** và kết nối GitHub khi được yêu cầu. Từ 2026.11, [Marketplace thay thế HACS](https://www.hacs.xyz/docs/marketplace/).
2. Nhập repository GitHub công khai đã phát hành và chọn **Integration** nếu Marketplace yêu cầu.
3. Cài YGuard. Nếu yêu cầu thì khởi động lại Home Assistant.
4. Vào **Settings → Devices & services → Add integration → YGuard**.

### Cài thủ công

1. Kiểm tra SHA-256 của `yguard-1.1.1.zip` với `SHA256SUMS` từ nguồn tin cậy. ZIP cài đặt chỉ có `custom_components/youtube_guard/`. Gói `-repository.zip` dành cho người phát hành.
2. Giải nén thư mục đó vào thư mục cấu hình HA. Kết quả phải là `/config/custom_components/youtube_guard/manifest.json`, không lồng thêm một lớp `custom_components`.
3. Giữ các tệp ghép cặp riêng trong `/config/youtube_guard/`; ZIP không chứa chúng.
4. Kiểm tra cấu hình và khởi động lại HA Core khi có thể gián đoạn dịch vụ. Nếu đã có YAML, đợi nhập tự động. Cài mới thì làm theo phần Thiết lập.

## Cấp và cài cặp mTLS

Config Flow kiểm tra kết nối mTLS với ba tệp đã cấp sẵn tại `<HA-config>/youtube_guard/`:

```text
ca.pem    CA riêng của đúng cặp
ha.pem    chứng chỉ client dành cho HA
ha.key    khóa riêng của HA
```

Các tệp phải cùng một cặp do công cụ ghép cặp TV/HA của YGuard cấp. Dùng SCP/SSH đã xác thực, console thiết bị quản trị tin cậy hoặc kênh mã hóa tương đương; không gửi tệp qua chat, ticket, URL, dashboard web công khai, Git hay dịch vụ chia sẻ. Trên Linux HA, giới hạn thư mục `0700`, khóa `0600`; chỉ user chạy HA được đọc khóa. Client từ chối symlink, hard-link, thư mục ghi được bởi group/other và khóa có quyền quá rộng.

Không lấy `tv.key`, không chép CA private key, không tạo một phía độc lập, không ghi đè thư mục có sẵn. IP nhập trong Config Flow phải là IPv4 private RFC1918 và khớp IP trong SAN chứng chỉ máy chủ TV. Config Flow chỉ lưu địa chỉ và tùy chọn; khóa không đi vào Config Entry. [Báo cáo bảo mật](SECURITY.md) nêu rõ giới hạn này.

## Thiết lập

1. Mở **Settings → Devices & services → Add integration → YGuard**.
2. Nhập IPv4 nội bộ của TV. Trên TV phải sẵn sàng bộ theo dõi và chứng chỉ cùng cặp.
3. Chờ YGuard kiểm tra tệp, TLS/mTLS và trạng thái chỉ đọc. Flow báo lỗi cụ thể nếu thiếu cặp, không kết nối được, chứng chỉ sai hoặc dữ liệu không hợp lệ.
4. Mở **YGuard** trên thanh bên. Trong **Devices & services → YGuard → Configure**, bật hoặc tắt **Hiện YGuard trên thanh bên**. Mặc định bật. Khi ẩn, quản trị viên vẫn truy cập `/youtube-guard` và API vẫn hoạt động. Để hiện lại, bật tùy chọn trên cùng màn hình.
5. Nếu lệnh chưa được xác nhận, chọn **Đọc lại từ TV** để kiểm tra trước khi thao tác tiếp. Nút này thay bản đang sửa bằng dữ liệu TV. Khi bảng đang mở và hiển thị, YGuard đọc trạng thái mỗi 10 giây.

**Phiên mới** đặt lại thời gian đã dùng trong phiên và giữ tổng trong ngày. **Cấp thêm** tăng hạn mức hôm nay. Nếu cả hai đã hết, cấp phút trước rồi bắt đầu phiên mới. **Mở khóa** gỡ khóa thủ công; hạn mức vẫn áp dụng. **Tạm tắt** dừng quản lý trên TV.

Trong **Cài đặt trên TV**, có thể thay đổi hạn mức, giờ làm mới theo UTC+7, số phút mặc định mỗi lần cấp, ảnh nền, hiển thị thời gian và lời nhắc. Chọn **Lưu cài đặt** để áp dụng. Đặt lại PIN bằng hai ô nhập riêng qua HTTPS. Khi điều khiển từ nhiều thiết bị, TV dùng `instance` và `version` để từ chối lệnh cũ. Bảng không tự gửi lại lệnh ghi.

## Chuyển từ cấu hình YAML hiện tại

YGuard tự nhập địa chỉ từ mục `youtube_guard:` thành một Config Entry, giữ nguyên cặp chứng chỉ và `configuration.yaml`. Chỉ bỏ YAML sau khi HA đã nạp mục tích hợp và bảng hiển thị đúng. [Các bước nâng cấp và phục hồi](MIGRATION.md).

## Chạy kiểm tra ở repository phát hành

Với Python có Home Assistant Core 2026.12.3 và Node.js 24:

```sh
python -B tests/flows.py
python -B tests/package.py --check
node --check custom_components/youtube_guard/panel.js
node --check tests/panel.js
```

Xem [kết quả đã đo](TEST-REPORT.md). `preview.html` chạy fixture giả cục bộ, không có quyền truy cập TV, Home Assistant thật, mạng hoặc thông tin đăng nhập. Không dán PIN production vào bản xem thử.

## Phát hành

- Thay URL và owner trong `manifest.json`, `README.md`, tests và workflow chỉ sau khi xác nhận repository.
- Chạy `python -B tools/release.py` để tạo `dist/1.1.1/yguard-1.1.1.zip`, `yguard-1.1.1-repository.zip` và `SHA256SUMS`.
- Gói source ZIP giải nén thành cấu trúc standalone cho root GitHub/HACS: `hacs.json`, `custom_components/`, workflows và tài liệu.
- Khi đẩy thẻ đúng phiên bản, ví dụ `v1.1.1`, GitHub Actions chạy kiểm tra và tạo **bản nháp** kèm hai ZIP và `SHA256SUMS`. Người có thẩm quyền duyệt và công bố riêng.
- Làm theo [release checklist](RELEASE-CHECKLIST.md). Workflow và gói không cài lên TV, HA hay đăng repository từ máy local.

## Giới hạn đã biết

- Mỗi hệ thống HA hỗ trợ một TV và một cặp mTLS.
- Cấu hình cặp mTLS ban đầu là bước quản trị tệp có xác thực. Config Flow không tự truy cập khóa riêng trên TV và không tạo lại cặp.
- Kết nối TV đặt thời gian chờ 5 giây cho thao tác mạng. Khi HA khởi động trước TV, mục đã lưu sẽ chờ và thử lại. Nếu chưa thấy bảng, kiểm tra trạng thái tích hợp, IP, tệp ghép cặp, quyền đọc khóa và đồng hồ hai máy. Chọn **Reload** khi TV sẵn sàng.
- Sau nâng cấp, tải lại trang HA để dùng JavaScript mới. Nếu vị trí hoặc trạng thái hiển thị khác dự kiến, kiểm tra cả thiết lập thanh bên cá nhân và tùy chỉnh bảng của HA.
- Bản sửa 1.1.1 chưa có thử nghiệm cài mới qua Marketplace trên HAOS gia đình, HA production, TV hay HA frontend đầy đủ. Kiểm tra loader bằng thư mục cấu hình mới và Core 2026.12.3 cục bộ không thay thế nghiệm thu trên máy thật.

## Tham chiếu

- [Migration từ YAML](MIGRATION.md)
- [Báo cáo bảo mật](SECURITY.md)
- [Test report](TEST-REPORT.md)
- [Release checklist](RELEASE-CHECKLIST.md)
- [Thay đổi 1.1.0](CHANGELOG.md)
