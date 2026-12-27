# YGuard for Home Assistant

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="custom_components/youtube_guard/brand/dark_logo.png">
  <img src="custom_components/youtube_guard/brand/logo.png" alt="YGuard" width="220">
</picture>

YGuard cho phép quản trị viên Home Assistant (HA) xem thời gian còn lại, đổi hạn mức và cấp thêm phút xem YouTube. TV LG lưu thời gian đã dùng và áp dụng giới hạn ngay cả khi mất kết nối HA.

**[Tải YGuard 1.1.2](https://github.com/quangtienhn/yguard/releases/tag/v1.1.2)** · [ZIP cài thủ công trên HA](https://github.com/quangtienhn/yguard/releases/download/v1.1.2/yguard-1.1.2.zip) · [Hướng dẫn nâng cấp](MIGRATION.md)

Lần đầu ghép nối, bạn nhập IP và xác nhận mã trên hai màn hình. YGuard tự tạo, lưu và kiểm tra chứng chỉ. **Nếu HA đang kết nối được, giữ nguyên thư mục ghép cặp và chỉ nâng cấp phần HA.**

## Tương thích

- Mức tối thiểu khai báo trong HACS: Home Assistant Core **2026.10.0**. Đã chạy kiểm thử bản sửa trên **2026.12.3**.
- Ghép mới: TV đã có **Giờ xem 1.0.1**, bộ theo dõi **1.0.1-rc.1** và PIN phụ huynh. HA và TV cần liên lạc được qua mạng nội bộ. Gói Marketplace chỉ cài phần HA.
- Gói TV dành cho quản trị viên đã có môi trường webOS tương thích và phương án hoàn tác. Đã thử trên LG 65QNED80SRA, webOS `10.3.2-33`, Node `16.20.2`. Cần đồng bộ ứng dụng, monitor và mục tự chạy kiểm tra đúng phiên bản. Cài riêng IPK có thể khiến monitor cũ không khởi động. Xem [phạm vi nghiệm thu](https://github.com/quangtienhn/yguard/releases/download/v1.1.2/YGUARD-1.1.2-REAL-TV-ACCEPTANCE.md).
- Kết nối đã ghép với monitor `1.0.0-rc.2` tiếp tục dùng được. Bản TV này chưa có nút **Ghép HA**. Nếu thiếu nút, cần người quản trị TV cập nhật ứng dụng và bộ theo dõi cùng nhau trước khi ghép mới.
- Một tài khoản quản trị HA, kết nối HTTPS và trình duyệt hiện đại. Bảng điều khiển dùng tiếng Việt; biểu mẫu cấu hình có tiếng Việt và tiếng Anh.

## Cài tệp tích hợp

Chọn **một** cách dưới đây. Cần cài tệp trước khi tìm **YGuard** trong **Add integration**. Địa chỉ kho cho HACS và Marketplace: `https://github.com/quangtienhn/yguard`.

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

1. Kiểm tra SHA-256 của `yguard-1.1.2.zip` với `SHA256SUMS` từ nguồn tin cậy. ZIP cài đặt chỉ có `custom_components/youtube_guard/`. Gói `-repository.zip` dành cho người phát hành.
2. Giải nén thư mục đó vào thư mục cấu hình HA. Kết quả phải là `/config/custom_components/youtube_guard/manifest.json`, không lồng thêm một lớp `custom_components`.
3. Giữ nguyên dữ liệu đang có. Đặt bản sao tích hợp bên ngoài `custom_components/` để HA không nạp hai bản cùng domain.
4. Kiểm tra cấu hình và khởi động lại HA Core khi có thể gián đoạn dịch vụ. Nếu đã có YAML, đợi nhập tự động. Cài mới thì làm theo phần Ghép TV lần đầu.

## Ghép TV lần đầu

1. Mở **Settings → Devices & services → Add integration → YGuard**. Bật TV, nhập IPv4 nội bộ của TV. Nếu đã ghép, HA tự kiểm tra kết nối.
2. Khi HA yêu cầu, mở **Giờ xem** trên TV, nhập PIN phụ huynh **trên TV** rồi chọn **Ghép HA**. Kiểm tra IP đã nhập có trong danh sách hiển thị trên TV và tiếp tục ở HA. Cửa sổ ghép mở tối đa 90 giây. Nếu sai IP, hủy và nhập lại.
3. So cả tám nhóm ký tự. Nếu khác nhau hoặc có yêu cầu lạ, **hủy trên cả hai máy**. Nếu trùng, chọn **Mã trùng · Cho phép** trên TV. Đợi TV hiện **Xác nhận trên HA**. Giữ màn hình này mở, đánh dấu đã đối chiếu và xác nhận ngay trên HA. Kết nối mới sẽ thay kết nối HA cũ của TV.
4. Chờ YGuard kiểm tra kết nối hai chiều rồi mở bảng. Nếu bị ngắt, nhập lại IP để kiểm tra trước khi ghép lại. Với mục đã lưu, dùng **Reconfigure**. Khi đổi IP hoặc chứng chỉ hết hạn, chọn **Ghép lại** và xác nhận như trên.

Không cần SSH, tải khóa lên hay chép tệp. YGuard không hỏi PIN phụ huynh trong biểu mẫu HA. Bảo vệ tài khoản quản trị và bản sao lưu HA. [Chi tiết bảo mật](SECURITY.md).

## Sử dụng bảng YGuard

Trong **Devices & services → YGuard → Configure**, bật hoặc tắt **Hiện YGuard trên thanh bên**. Mặc định bật. Khi ẩn, quản trị viên vẫn truy cập `/youtube-guard` và API vẫn hoạt động.

Nếu lệnh chưa được xác nhận, chọn **Đọc lại từ TV** để kiểm tra trước khi thao tác tiếp. Nút này thay bản đang sửa bằng dữ liệu TV. Khi bảng đang mở và hiển thị, YGuard đọc trạng thái mỗi 10 giây.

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
- Chạy `python -B tools/release.py` để tạo `dist/1.1.2/yguard-1.1.2.zip`, `yguard-1.1.2-repository.zip` và `SHA256SUMS`.
- Gói source ZIP giải nén thành cấu trúc standalone cho root GitHub/HACS: `hacs.json`, `custom_components/`, workflows và tài liệu.
- Khi đẩy thẻ đúng phiên bản, GitHub Actions chạy kiểm tra và tạo **bản nháp** kèm hai ZIP và `SHA256SUMS`. Người có thẩm quyền duyệt và công bố riêng.
- Làm theo [release checklist](RELEASE-CHECKLIST.md). Workflow và gói không cài lên TV, HA hay đăng repository từ máy local.

## Giới hạn đã biết

- Mỗi hệ thống HA hỗ trợ một TV và một cặp mTLS. YGuard đăng ký một thiết bị và hiển thị trạng thái trong bảng quản trị. Phiên bản này không tạo entity cảm biến hay công tắc riêng.
- Mỗi lần cấp có hiệu lực 365 ngày. Cần phụ huynh phê duyệt khi ghép lại; HA không tự thay cặp khi lỗi kết nối.
- Kết nối TV đặt thời gian chờ 5 giây cho thao tác mạng. Khi HA khởi động trước TV, mục đã lưu sẽ chờ và thử lại. Nếu chưa thấy bảng, kiểm tra trạng thái tích hợp, IP, tệp ghép cặp, quyền đọc khóa và đồng hồ hai máy. Chọn **Reload** khi TV sẵn sàng.
- Sau nâng cấp, tải lại trang HA để dùng JavaScript mới. Nếu vị trí hoặc trạng thái hiển thị khác dự kiến, kiểm tra cả thiết lập thanh bên cá nhân và tùy chỉnh bảng của HA.
- Đã ghép TV thật với HA Core thử nghiệm, kiểm tra tải lại, tắt/bật TV và điều khiển qua mTLS. Lần ghép đầu chưa hoàn tất, lần thử lại thành công. Khi TV nghỉ, trạng thái có thể tạm báo chưa sẵn sàng trong lúc monitor nối lại. Chưa kiểm tra bản này trên HAOS gia đình.

## Tham chiếu

- [Migration từ YAML](MIGRATION.md)
- [Thiết kế ghép chứng chỉ](YGUARD-CERTIFICATE-SETUP-REDESIGN-REPORT.md)
- [Báo cáo bảo mật](SECURITY.md)
- [Test report](TEST-REPORT.md)
- [Release checklist](RELEASE-CHECKLIST.md)
- [Lịch sử thay đổi](CHANGELOG.md)
