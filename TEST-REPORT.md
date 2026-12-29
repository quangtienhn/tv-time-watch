# TV Time Watch 1.3.0 · Báo cáo kiểm thử

**28/12/2026 · Phạm vi cục bộ.** Nền `6b922ca` (v1.2.0 chính thức). So `commit` trong `release-manifest.json` với [GitHub Actions](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml). Kết quả CI gắn với từng commit; không dùng kết quả từ nhánh khác để duyệt. [Cách chạy](RELEASE-CHECKLIST.md).

| Bộ thử | Kết quả | Phạm vi |
|---|---:|---|
| Node 24, `webos/test/*.test.cjs` | 145/145 | Quota, ngày UTC+7, giờ ngủ, nghỉ, cộng phút, reset, xem tự do, cảnh báo, gián đoạn, PIN, khám phá, xác nhận đóng/mở, standby, hook và phục hồi. Mô phỏng dịch vụ Luna và đồng hồ. |
| HA Core 2026.10.4 / 2026.12.3 | 77 và 78 | Config Flow, options, reload/unload, quyền, API Brands kiểm tra nội dung PNG qua HTTP. Core tháng 12 có thêm kiểm tra metadata Marketplace. |
| HA HTTP và mTLS → Node | 62/62 mỗi môi trường | Xác thực, 8 entity, ID thiết bị, service, lịch, quyền, danh mục, upload JPEG/PNG/WebP và đọc dữ liệu đã tách metadata, gỡ ảnh, xung đột, timeout và offline. Mô phỏng phản hồi không có protocol 3 để kiểm tra đường đọc cũ. |
| Ghép thử `webos/test/ha_pairing.py` | 24/24 mỗi môi trường | Hai chiều, từ chối, hết hạn, thay cặp, thử khôi phục và kiểm tra log đã lọc. |
| `tests/package.py --check` | 9/9 mỗi môi trường | ZIP HA 22 tệp (8 PNG), 10 tệp cài IPK, monitor 26 tệp, đối chiếu danh mục, hash và nội dung, thử nạp trong thư mục cô lập. |
| Chromium · `preview.html` | 88/88 | Bảng HA mô phỏng hai chủ đề, `scrollWidth == clientWidth` gồm 360/390/430 px, lỗi và phản hồi chậm, bản nháp, chọn nhiều, sai đích, xác nhận reset. |
| Chromium · `webos/test/ui.cjs` | 66/66 | Màn hình 1920×1080 và 1280×720, kiểm tra nút tới được bằng D-pad, lịch, ghép mô phỏng, PIN mới, lỗi mạng, khóa, về đúng ứng dụng, giờ ngủ và xem tự do. |

**Dữ liệu nâng cấp:** fixture tạo bằng `initial` và `ledger` từ v1.2.0 với PIN giả, 8 giây sử dụng, 300 giây thưởng và 5 giây dự phòng. Kiểm tra đọc không ghi đè, ngắt giữa hai lần đổi tên, chỉ tính dự phòng một lần, không tái tạo sổ khi hai bản hỏng. Các kiểm tra PIN, cặp và HTTPS chỉ dùng dữ liệu sinh tại lab và mạng loopback.

**Môi trường và giới hạn:** Windows, Python 3.14.8, Node 24.21.0 cho Core 2026.10.4, Node 16.20.2 cho cầu nối Core 2026.12.3; hai bộ Core dùng chung một số thư viện trên máy. Chromium 158. Không có bài thất bại hoặc bỏ qua trong các nhóm trên. Ruff, cú pháp Node/shell, phân tích YAML, đối chiếu 8 ảnh từ SVG và Gitleaks 8.30.1 trên nội dung nguồn đạt. Không có cấu hình typecheck riêng. Kết quả kiểm tra commit, gói đã ghi và CI xem trên PR. Không chạy lại các phép đo có dữ liệu gia đình. Đối chiếu v1.2.0 bên dưới chỉ có giá trị lịch sử.

**Đã sửa trong quá trình thử:** đăng ký Brands trước khi đóng băng router thử, không đọc thân yêu cầu rỗng khi gỡ ảnh, vô hiệu hóa đích mở lại cũ khi đổi hạn mức làm hết khóa, kết thúc phiên quản trị TV khi khóa lại. Cảnh báo dùng toast có giới hạn thời gian và trạng thái trong RAM; không khẳng định thẻ/toast đã xuất hiện trên thiết bị.

**Chờ nghiệm thu thật:** quyền `listApps` của tiến trình monitor, độ trễ và RAM, thanh bên/Brands trên HAOS, trình cài và ghép LAN, ảnh nền, remote, âm thanh và vị trí phát, khả năng đưa PIN lên trước từ Home, cold boot/standby, giữ cặp và dữ liệu sau nâng/hạ. Không kiểm tra HDMI: API quan sát hiện tại chỉ có foreground, running, sự kiện ứng dụng, nguồn điện và thời gian. Chưa có bằng chứng ánh xạ nguồn đầu vào chính xác.

---

## Lưu đối chiếu · Báo cáo cài mới 1.2.0 bên dưới chỉ áp dụng cho bản cũ

**28/12/2026 · Windows, Python 3.14.8.** Phạm vi là phiên bản sử dụng domain `tv_time_watch` và ID `com.local.tvtimewatch`. Commit của từng bộ cài nằm trong [release-manifest.json](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/release-manifest.json). [CI theo commit](https://github.com/quangtienhn/tv-time-watch/actions/workflows/check.yml) · [Cách chạy](RELEASE-CHECKLIST.md).

| Phép thử | Kết quả | Phạm vi |
|---|---:|---|
| Node 24.21.0, `webos/test/*.test.cjs` | PASS 113/113 | API, CORS cho ID mới, PIN và đăng xuất, nguồn, Home/Helper, chọn app, đếm chung, khóa, cấp thêm, quay lại, thời điểm đổi ngày, dừng, supervisor, phục hồi, quyền UI và điều kiện cài sạch. Không bỏ qua bài nào. |
| Phát lại sự kiện cục bộ | PASS 4/4 | Hai mốc đếm và hai chuỗi xác nhận đóng ứng dụng với chính sách mới. Dữ liệu thu trước đây chỉ lưu trên máy thử. |
| HA Core 2026.10.4 / 2026.12.3, `tests/flows.py` | PASS 71/71 và 72/72 | Loader và metadata, Config Flow, bản dịch, phân quyền, một thiết bị và bảng, gỡ mục rồi mở Core mới, cấu hình lại, xử lý lỗi. |
| `webos/test/ha_runtime.py` | PASS 43/43 mỗi môi trường | HA HTTP, máy khách thật và máy chủ Node trên loopback, kiểm tra chứng chỉ, quyền truy cập, hạn mức, ứng dụng, PIN, mạng gián đoạn, lệnh xung đột, reload. |
| `webos/test/ha_pairing.py` | PASS 24/24 mỗi môi trường | Ghép từ cấu hình trống, từ chối, hết hạn, xác nhận hai phía, mTLS, nối lại và thay cặp thử. |
| Bảng HA, Chromium 158 | PASS 66/66 | `preview.html`, dữ liệu mô phỏng, bố cục sáng/tối, chọn ứng dụng, quản lý và xử lý lỗi. |
| UI TV + HA, Chromium 158 | PASS 54/54 | `webos/test/ui.cjs`, màn hình 1920×1080 và 1280×720, bàn phím mô phỏng, PIN, ghép thử, khóa, quay lại, HA và controller qua loopback. |

Hai môi trường HTTP/ghép là Core 2026.10.4 với Node 24.21.0 và Core 2026.12.3 với Node 16.20.2. Kiểm thử webOS thay Luna và đồng hồ bằng mô phỏng. Khi chuyển YouTube 20 giây → Stremio 20 giây → Home, Helper, ứng dụng đối chứng, thẻ PIN → YouTube 10 giây, cả phiên và ngày đều tăng đúng 50 giây theo đồng hồ giả. Không dùng con số này để suy ra sai số thiết bị thật.

## Kiểm tra đóng gói

`tests/package.py` gồm 9 nhóm: gzip ở ranh giới khối DEFLATE, tái tạo và checksum, metadata HA, bảng/ảnh/bản dịch, cấu trúc IPK, manifest và hook monitor, nội dung cài, cài sạch vào thư mục tạm và liên kết tài liệu. Bài cài sạch nạp module HA từ ZIP, dùng mã monitor đã giải nén để tạo dữ liệu mới, từ chối khởi tạo lại, thử dừng, lưu, chạy lại và cách ly thư mục đã dừng. Kiểm tra tĩnh đạt: cú pháp 38 tệp JavaScript trên Node 24, 18 tệp đích trên Node 16, 4 script shell, Ruff và 6 ảnh HA. CI chạy lại bộ kiểm tra trên các tệp tạo từ commit và đối chiếu `SHA256SUMS`.

`tests/package.py --check`: **PASS 9/9 trên từng môi trường**. Lần build đầu cho thấy Python trên Windows và Linux tạo luồng gzip khác nhau. Bản phát hành chuẩn hóa khối gzip cho hai gói TV. Kiểm tra bằng trình đọc tar độc lập xác nhận đúng cấu trúc. Nội dung IPK, monitor sau giải nén và toàn bộ ZIP HA giữ nguyên sau thay đổi này. Đối chiếu toàn bộ tệp theo cùng commit trước khi phát hành.

## BLOCKED · Những bước cần thiết bị hoặc thời gian thực

- **HAOS:** chưa cài, gỡ hoặc khởi động lại trên thiết bị thật; chưa kiểm tra cập nhật qua Marketplace/HACS, quyền tệp thực tế hoặc trình duyệt của gia đình.
- **LG webOS:** chưa cài IPK mới bằng trình cài webOS, xác nhận thẻ thật, hook thực, thiết bị sau standby/Wake-on-LAN, quản lý tiến trình và gỡ bộ cũ trên thiết bị. Chưa thử ghép LAN thật bằng cặp mới.
- **Điều khiển và độ ổn định:** chưa xác nhận remote vật lý, con trỏ, vị trí phát, âm thanh khi quay lại, sai số đo thực, tải dài hạn hoặc quay lui trực tiếp về v1.1.2. Đây là các bước nghiệm thu riêng do chủ thiết bị thực hiện.

Bộ thử trước khi đổi định danh có kết quả trên TV thật. Các kết quả đó không xác nhận hoạt động của những gói mới. Kiểm tra chuyển dữ liệu 1.1.2 không áp dụng cho thiết kế cài mới. Không đưa hồ sơ thiết bị hoặc ảnh gia đình vào bản phát hành.
