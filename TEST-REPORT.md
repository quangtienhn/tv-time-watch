# YGuard 1.1.0 — kết quả kiểm tra cục bộ

**26–27/12/2026 · Windows, Python 3.14.8, Node 24.21.0 và Chromium 158.** Các phép thử dùng cấu hình HA tách biệt, TV mô phỏng và mạng loopback. Không cài hay gửi lệnh tới TV và Home Assistant gia đình.

## Kết quả

| Nhóm | Kết quả | Phạm vi |
|---|---:|---|
| Home Assistant Core 2026.10.4 | **46/46** | Danh sách tích hợp và biểu mẫu chỉ hỏi IP; bản dịch EN/VI; quyền quản trị; giới hạn địa chỉ và dữ liệu; lỗi tệp ghép cặp, TLS và mất mạng; nhập YAML; ưu tiên cấu hình đã có; lưu tùy chọn qua lần khởi động Core mới. Gỡ và nạp lại không nhân đôi bảng, đường dẫn hoặc trình lắng nghe. Gỡ khi có lệnh cấp phút đang chờ: lệnh trả 404 và không đến TV. |
| HA Core và mTLS | **33/33** | Xác thực, HTTP, cấu hình mới không YAML, mTLS thật qua loopback tới bộ điều khiển Node. Từ chối thiếu/sai chứng chỉ và CA. Đọc, lưu, khóa/mở khóa, phiên mới, cấp phút, đặt lại PIN và xác minh trên TV giả. Kiểm tra thời gian chờ 5 giây, khởi động theo cả hai thứ tự, mất mạng và kết nối lại. Ba lệnh cấp đồng thời: 200/409/409, áp dụng đúng một lần. |
| Chromium 158, bảng YGuard | **50/50** | Sáng và tối, màu CSS thực tế, 10 độ rộng 320/360/390/560/600/768/850/851/1024/1440 px, điều khiển cao ít nhất 44 px, nhãn, PNG, thao tác quản trị, dữ liệu cũ, mất mạng, chờ quyền quản trị, đổi tài khoản và bỏ phản hồi tới trễ. |
| Chromium 158, giao diện TV/HA | **33/33** | Mô phỏng webOS 1920×1080 và 1280×720: phím hướng, PIN, cài đặt, mở lại, trạng thái lỗi, đặt lại PIN từ bảng và đăng nhập bằng mã mới trên TV giả. |
| Kiểm thử hồi quy Guard | **54/54** | Chính sách, phục hồi, theo dõi, API/PIN, tiến trình giám sát. Không bỏ qua bài nào. |
| Kiểm tra tĩnh | **Đạt** | Ruff 0.17.8 cho phần HA; cú pháp 26 tệp JS/CJS, 14 Python của dự án Guard. Đọc hai workflow bằng PyYAML và kiểm tra cú pháp sáu đoạn lệnh bằng `bash -n`. |
| Thương hiệu | **6/6 PNG** | Tạo lại từ SVG khớp từng byte. Kiểm tra kích thước, kênh trong suốt và giải mã trong Chromium. |
| Gói HA | **14 tệp cài, 34 tệp nguồn** | Kiểm tra danh sách đường dẫn, CRC, quyền tệp, cấu trúc HACS một tích hợp, manifest, phiên bản, bản dịch, tài nguyên, tài liệu, bộ lọc dữ liệu riêng và hai SHA-256. Dựng hai lần cho kết quả trùng nhau. |
| Bảo toàn TV | **23/23 tệp** | `src/` và `tv/` khớp bằng chứng SHA-256 RC1. Dựng lại trong bộ nhớ và đối chiếu gói RC2: `4a12540cafbce48255b3c2e377cfa14e1ccad74805a6bdfe33f6b022a44a8a04`. |

Các nhóm có phạm vi giao nhau. `tests/flows.py` dùng trình nạp, bộ quản lý cấu hình, lưu trữ, xác thực, HTTP và đăng ký bảng của HA; giả lập phản hồi TV cho các tình huống cấu hình. `ha_runtime.py` trong dự án Guard dùng chứng chỉ thử sinh riêng và kết nối HTTPS thực. Cả hai khởi tạo các thành phần Core cần thiết trong tiến trình thử. Giao diện trình duyệt thay `hass.callApi` bằng cầu nối thử.

### Số đo UI

- Sáng: viền thẻ **3,15:1**, viền ô **3,51:1**, chú thích **6,39:1**, chữ nút chính **6,63:1**.
- Tối: **3,42:1**, **5,24:1**, **8,36:1**, **8,55:1** tương ứng. Ngưỡng thử: 3:1 cho hai loại viền và 4,5:1 cho chữ.
- Một cột tới **850 px**, hai cột từ **851 px**. Không ghi nhận tràn ngang hoặc điều khiển chồng nhau ở 20 tổ hợp độ rộng và màu nền trong phép đo.
- Đã dùng Tab và Enter trên trình duyệt để khóa, mở khóa, chuyển tới Phiên mới, cấp phút và Cài đặt. Kiểm tra `:focus-visible` và vị trí con trỏ sau khi nút đổi trạng thái. Chưa kiểm định đầy đủ khả năng tiếp cận.

## Lệnh chạy lại

Trong thư mục gốc của mã nguồn đã giải nén, dùng Python 3.14 với HA Core 2026.10.4, `idna` 3.20 và Node 24:

```sh
python -B tests/flows.py
python -B tests/package.py --check
python -B tools/release.py
python -B tools/release.py --verify
python -B tests/package.py
node --check custom_components/youtube_guard/panel.js
node --check tests/panel.js
```

Mở `preview.html` bằng trình duyệt trong môi trường cục bộ tin cậy. Đọc kết quả và mở phần chi tiết để xem từng phép đo. Dữ liệu thử HA do `tests/flows.py` tạo nằm riêng trong `.test-data/`, không đưa vào Git hay gói phát hành. Kiểm tra ảnh bằng `python -B tools/brand.py --verify` với Pillow 12.3.0 và resvg-py 0.5.0.

Các bài bổ sung sau cần dự án Guard gốc, chạy từ thư mục chứa `guard/`:

```sh
python -B guard/tools/verify.py
python -B guard/standby/build.py --verify
node guard/test/ui.cjs
```

Lệnh đầu gồm `guard/test/ha_runtime.py`. Với lệnh cuối, mở `http://127.0.0.1:17821/` và xem kết quả rồi dừng máy chủ thử. Không nhập PIN thật. Không chuyển các thư mục thử hoặc chứng chỉ thử sang HA.

## Phụ lục bản sửa 1.1.1 — kiểm tra ngày 27/12/2026

| Hạng mục | Trước sửa | Sau sửa |
|---|---|---|
| Loader từ thư mục cấu hình mới trên HA Core 2026.12.3 |Tìm thấy `youtube_guard`, nhưng `categories=[]`, `connectivity=[]` |Tìm thấy domain với `config_flow=true`, `single_config_entry=true`, category `media_entertainment.tv_streaming`, connectivity `network`, `has_branding=true` |
| `tests/flows.py` trên HA Core 2026.12.3 | 46/46 ở lần chạy trước trên 2026.12.3 | **48/48 PASS**, gồm metadata Add Integration có category/connectivity, Brands view cho fallback `dark_icon@2x.png` và dark logo, và một thiết bị YGuard riêng trong device registry |
| Thiết bị sau Config Flow | Chưa có device registry riêng; chỉ có thiết bị dịch vụ của Marketplace khi repository được cài | Một device `YGuard` gắn với Config Entry, định danh ổn định, không nhân đôi khi reload/reconfigure trong luồng kiểm tra |
| Icon | Đã có thư mục `brand/` nhưng chưa kiểm tra qua Brands view trên 2026.12.3 | Brands view trả đúng byte `icon@2x.png` khi xin `dark_icon@2x.png` nhờ fallback và đúng `dark_logo.png` |

Các kiểm tra còn lại trong báo cáo này thuộc bản 1.1.0 và không được thay đổi chỉ vì bản sửa tập trung vào metadata/discovery. Gói 1.1.1 được dựng lại bằng `tools/release.py`; hash cuối cùng nằm trong `SHA256SUMS` đi kèm gói và báo cáo bàn giao bên ngoài cây nguồn phát hành.

## Chưa kiểm thử

- Chưa chạy GitHub Actions cho bản sửa 1.1.1, chưa tải qua HACS/Marketplace trên HAOS và chưa nghiệm thu cài mới trên HA gia đình.
- Home Assistant frontend đầy đủ trên HA gia đình, kiểm tra thị giác trực tiếp ở các browser/OS khác và xác nhận màu do theme custom override.
- Migration/restart/unload trên HA production.
- LAN, cert lifetime thực, filesystem/ACL và TLS client trên HA appliance cụ thể.
- Cài/gỡ, cập nhật, reboot, quota, lock, PIN hoặc bất kỳ thao tác nào trên TV thật.
- Chưa chạy hassfest và trình xác thực chính thức của HACS. Các kiểm tra 1.1.0 đã chạy trên HA Core 2026.10.4; phụ lục 1.1.1 đối chiếu loader/flows với [quy định HACS](https://www.hacs.xyz/docs/publish/integration/) trên HA Core 2026.12.3.

HA Core ghi cảnh báo tiêu chuẩn rằng Home Assistant chưa kiểm thử tích hợp cộng đồng này. Hãy kiểm tra trên hệ thống thử trước khi dùng với HA gia đình.
