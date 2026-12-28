# TV Time Watch 1.2.0 · Báo cáo kiểm thử bản cài mới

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
