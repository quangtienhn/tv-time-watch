# Nâng TV Time Watch và quay lui

## 1.3.7 — Chỉ nâng HA từ 1.3.6

Thay riêng thư mục `/config/custom_components/tv_time_watch/` bằng ZIP HA 1.3.7, giữ dữ liệu ghép và thay đổi đang chờ. Trong Configure có thể chọn media_player của đúng TV thay cho cảm biến nguồn; không cần nâng Monitor/App. Chọn tệp ảnh để xem preview, rồi gửi khi Monitor đang kết nối.

## 1.3.6 — Chỉ nâng HA từ 1.3.5

Thay riêng thư mục `/config/custom_components/tv_time_watch/` bằng ZIP HA 1.3.6, giữ `/config/tv_time_watch/`, `.storage`, hồ sơ ghép và thay đổi đang chờ. Không cập nhật Monitor/App, không reset hoặc ghép lại. Sau khi khởi động lại Core, kiểm tra badge kết nối và nguồn TV riêng. Để đổi ảnh nền, chọn tệp rồi bấm **Dùng ảnh này** hoặc **Lưu cài đặt** trong lúc Monitor đang kết nối và không có thay đổi đang chờ.

## 1.3.5 — HA và Monitor nâng riêng

Đọc [hướng dẫn 1.3.5](REST-AND-CONNECTIVITY-1.3.5.md). **HA ZIP không cập nhật Monitor; cần Monitor 1.3.5 và hook khớp inventory để sửa rest.** App chính thức 1.3.0 không đổi; không cài lại IPK hoặc reset/ghép lại. Chưa có live validation; chỉ người dùng tự bảo trì sau review. Các bước HA-only 1.3.4 bên dưới giữ để tham khảo lịch sử.

## Home Assistant 1.3.0 / 1.3.1 / 1.3.2 / 1.3.3 → 1.3.4

**Chỉ nâng tích hợp HA.** Giữ nguyên App, Monitor và hook 1.3.0 trên TV. Không cần ghép lại hay chuyển đổi dữ liệu.

1. Khi bản phát hành đã được công bố, nếu dùng HACS, chọn cập nhật lên 1.3.4. Nếu cài thủ công, tải `tv-time-watch-1.3.4.zip` và `SHA256SUMS` từ [v1.3.4](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.4), đối chiếu SHA-256 của ZIP rồi thay riêng thư mục `/config/custom_components/tv_time_watch/` bằng thư mục cùng tên đã giải nén.
2. Giữ nguyên `/config/tv_time_watch/`, `.storage` và mục tích hợp hiện tại. Kiểm tra cấu hình, khởi động lại Core rồi tải lại trang `/tv-time-watch`.
3. Xác nhận phiên bản tích hợp là 1.3.4. Mở **Configure** để xem chu kỳ đọc TV (mặc định 20 giây) và tùy chọn nguồn. Chỉ chọn `binary_sensor` loại power đã xác minh đúng TV (`on=bật`, `off=tắt`), không ping/kết nối/timeout hoặc media_player tự suy đoán. Không có nguồn hợp lệ thì **Chưa xác minh TV** là đúng, không phải lỗi ghép. Bật/tắt quản lý độc lập với nguồn. Có thể chọn **Ngừng dùng cảm biến nguồn đã chọn** để bỏ nguồn cũ.
4. Khi có conflict hoặc unknown outcome, đọc trạng thái mới và chọn rõ TV/HA/retry theo từng field. Không gửi lặp bonus/reset/unlock/new session/Parent Free/PIN để thử kết nối. Hãy xử lý pending trước khi dùng các action có tác động.
5. Chọn **Đọc lại từ TV**, kiểm tra timestamp và nhãn last-known. OFF/offline không được coi app cache là đang chạy; foreground/tracking entity có thể unavailable, nhưng app cuối vẫn trong API/cache để chẩn đoán. Quota/usage/cache không bị xóa. Snapshot offline không phải dữ liệu live; pending chỉ là intent chưa áp dụng. Không có nguồn power vẫn có thể quét khi Monitor sẵn sàng hoặc nhập ID thủ công.

Để quay lui, chọn bản 1.3.3 trong HACS hoặc dùng ZIP HA và checksum của [v1.3.3](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.3), thay đúng thư mục mã và tự khởi động lại Core. Không xóa `.storage`, hồ sơ ghép hoặc dữ liệu TV; giữ pending để đối chiếu. Bản 1.3.3 chưa tách nguồn/kết nối/quản lý như 1.3.4, không dùng badge của bản cũ làm bằng chứng power. Nếu hạ tiếp về 1.3.2, bản đó không đồng bộ intent offline: pending còn lưu không được tự coi là đã hủy/áp dụng khi nâng lại. Các bước nâng cấp TV bên dưới chỉ áp dụng cho bộ cũ, **không áp dụng khi cập nhật HA 1.3.4**.

## Nâng bộ 1.2.0 → 1.3.0 và quay lui

**Chỉ thực hiện khi đã duyệt thử có giám sát.** Không tự cài, bật TV, ghép hoặc cấu hình mạng. Kiểm thử thiết bị còn chờ. Dùng [kiểm tra gói và điều kiện máy](CLEAN-INSTALL.md#1-chuẩn-bị-và-kiểm-tra-tệp) trước khi thay đổi. Giữ đủ [bộ gốc v1.2.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.2.0) và kiểm tra SHA-256. Nếu nâng TV, phải thay đồng bộ IPK, monitor và hook.

## Chọn đúng trường hợp

| Hiện trạng | Thao tác |
|---|---|
| TV chính thức `com.local.tvtimewatch`, monitor `tv-time-watch`, HA `tv_time_watch` 1.2.0 | Nâng tại chỗ cả hai phía. Giữ mục cấu hình và cặp xác thực. |
| TV chính thức 1.2.0, HA chưa từng dùng `tv_time_watch` | Giữ dữ liệu TV. Nâng bộ TV theo mục dưới. Cài thẳng ZIP 1.3.0 trên HA, không cần ZIP 1.2.0. Chỉ ghép lần đầu khi chưa có cặp phù hợp. |
| `youtube_guard`, `com.local.youtubeguard` hoặc `yt-screen-guard` | Theo [cài mới](CLEAN-INSTALL.md) cho phía khác định danh. Kiểm tra từng bên, tránh gỡ nhầm bộ chính thức. |
| Thiếu thông tin, `recovery`, sai hash, firmware khác `10.3.2-33` | Dừng, giữ dữ liệu, xác định bộ đã cài trước khi thao tác. |

## Home Assistant OS

1. Sao lưu HAOS, thử đọc bản sao. Dùng tài khoản quản trị, Core ≥2026.10.0. Đối chiếu `SHA256SUMS` của đúng commit. Có thể cài ZIP trước: monitor 1.2.0 chỉ đọc ở HA mới. Tạm dừng các lệnh và tự động hóa trong thời gian lệch phiên bản.
2. Giải nén `tv-time-watch-1.3.0.zip` vào thư mục riêng. Thay trọn thư mục mã `/config/custom_components/tv_time_watch/` bằng thư mục cùng tên trong ZIP. Đảm bảo không lồng hai cấp. **Giữ nguyên `/config/tv_time_watch/`, `.storage` và mục tích hợp hiện hữu.** Không sao chép dữ liệu riêng sang GitHub.
3. Kiểm tra cấu hình, khởi động lại **HA Core**, tải lại trình duyệt. Nếu có mục cấu hình, kiểm tra trạng thái sau khi bộ TV sẵn sàng. Nếu chưa có, dùng **Settings → Devices & services → Add integration → TV Time Watch** sau khi TV đã nâng cấp; [cách so mã ghép](CLEAN-INSTALL.md#4-cài-tích-hợp-haos-và-ghép-mới). Không chọn thay cặp chỉ vì đang nâng cấp.
4. Kiểm tra biểu tượng: `manifest.json` phải có `domain: tv_time_watch`, `version: 1.3.0`, phụ thuộc `brands`. Kiểm tra 8 tệp trong `brand/` (icon/logo, sáng/tối, thường/@2x). Xem thẻ tích hợp và hộp thêm tích hợp ở hai chủ đề. Kiểm tra yêu cầu **đã xác thực** `/api/brands/integration/tv_time_watch/icon.png` trả PNG, không dùng URL có token để báo lỗi. Biểu tượng TV ở thanh bên dùng `mdi:television`, độc lập với Brands. Nếu vẫn thiếu icon, kiểm tra bản Core/frontend, đường dẫn, quyền đọc và bộ nhớ đệm trước khi thay mã.

## Nâng bộ TV cùng định danh

1. Ghi nhận ứng dụng, tổng, phiên, thưởng, khóa, quyền và IP hiện tại. Về Home, đóng ứng dụng xem, tại `/var/lib/webosbrew/tv-time-watch` chạy `sh src/parent.sh stop --confirm`. Chờ cả watcher và supervisor dừng, kiểm tra `sh src/parent.sh status`, `stopped=true`, `reserved_ms=0`, trạng thái hai bản khớp. Giữ người lớn giám sát vì lúc này hạn mức tạm ngừng.
2. Xác minh bản sao bảo mật của mã, IPK, `data/` đầy đủ (cả cặp, ảnh, PIN đã dẫn xuất, bản chính và dự phòng) và hook, giữ quyền sở hữu. Công cụ `backup` chỉ lưu sổ. Cất hook hiện hữu ngoài `init.d` trong thời gian thay thế. Không chạy `check-clean-tv.cjs` hoặc `init` trên bộ cần nâng.
3. Dàn dựng tar trong thư mục trống quyền 0700, không trộn tệp cũ. Kiểm tra `VERSION`, `sha256sum -c SHA256SUMS`, hash manifest, UI và hook như [bước cài TV](CLEAN-INSTALL.md#3-kiểm-tra-xung-đột-và-cài-tv). Dùng trình cài được chủ máy cho phép cập nhật `com.local.tvtimewatch_1.3.0_all.ipk`. Nếu không hỗ trợ cập nhật, dừng. Chỉ thay mã monitor, các manifest và tệp `VERSION`, giữ nguyên `data/` và `STOP`. Kiểm tra lại hash và `/usr/bin/node src/installed-ui.cjs` ở thư mục đích.
4. Đặt đúng một bản `70-tv-time-watch.example` mới thành `/var/lib/webosbrew/init.d/70-tv-time-watch` quyền 0755, đối chiếu hash `startupSha256`. Đọc `sh src/parent.sh status` trong thư mục monitor để kiểm tra số liệu trước nâng. Khi khớp, dùng `sh src/parent.sh resume --confirm`, rồi chạy hook một lần. Khi ở Home, kiểm tra `node src/check.cjs running`, `ready`, `calendar`, `matches`, `mirror` đều đúng và `stopped=false`. Xác nhận chỉ một supervisor và một watcher.
5. Đối chiếu PIN, cặp mTLS, danh sách, giờ, phiên, khóa và trạng thái sau standby/bật lại có giám sát. Thử đủ [các ca còn chờ](TEST-REPORT.md). Khi có sai lệch, dừng trước khi cho trẻ sử dụng.

## Dữ liệu và giao thức

- Sổ vẫn schema 2. Monitor kiểm tra checksum và quy tắc khóa cũ trước khi thêm `policy_version:3` trong RAM. Lần ghi bình thường tiếp theo ghi từng bản qua tệp tạm, đồng bộ và đổi tên nguyên tử. Nếu bị gián đoạn, dùng bản hợp lệ có revision cao nhất, sửa bản còn lại. Hai bản cùng revision khác nhau hoặc không còn bản hợp lệ dẫn đến `recovery`. Không khởi tạo lại. Khoản dự phòng sau sự cố chỉ tính một lần.
- Giữ ứng dụng, PIN, thời gian, thưởng, khóa thủ công, ảnh, lời nhắc, reset, mốc giờ và số lệnh. Hai nhóm hạn mức khởi tạo bằng mức cũ. Thưởng cũ giờ được áp dụng cả vào phiên nên lý do khóa phiên có thể thay đổi. Mặc định giờ ngủ và xem tự do tắt, nghỉ 5 phút, cảnh báo 10/2 phút, mức cấp 5/10/15/20/30/45 phút. `instance` là định danh tiến trình mới mỗi lần chạy, `version` lấy từ số lệnh bền vững. HA Config Entry v1 và hồ sơ ghép nằm riêng.
- `GET /status` ≤8 KiB. 1.3.0 từ chối ghi nếu thiếu `protocol:3`, sai `instance` hoặc `version`. Panel cũ không hiển thị đầy đủ các trạng thái mới; nâng đồng bộ trước khi điều khiển. Cấu hình hai trường hạn mức cũ qua protocol mới đặt cả hai nhóm cùng giá trị. Không trộn tên cũ và mới cho cùng hạn mức. Mỗi lần lưu gửi một lệnh ≤4 KiB. Có xung đột hoặc mất phản hồi, đọc lại và đối chiếu trước khi thử lại.

## Quay lui về 1.2.0

- Nếu mới thay HA và TV còn ở 1.2.0, đặt lại thư mục mã HA 1.2.0, giữ cặp và mục cấu hình, kiểm tra cấu hình và khởi động lại Core. Nếu vừa cài HA lần đầu, tạm vô hiệu hóa mục tích hợp khi cần.
- Nếu đã nâng TV, dừng có kiểm soát và bảo toàn dữ liệu mới nhất. Khi chưa ghi sổ mới và đã đối chiếu nguyên vẹn sổ cũ, có thể khôi phục cùng bộ IPK, monitor và hook 1.2.0, kiểm tra hash rồi mới cho chạy. Sau khi đã ghi định dạng mở rộng, **không chạy monitor cũ trên sổ mới**. 1.2.0 thiếu ngữ nghĩa thưởng phiên, giờ ngủ và hạn mức 0. Chỉ phục hồi bộ trước nâng nếu chứng minh không mất thời gian đã dùng, quyền, khóa hoặc cặp mới; nếu không, giữ dừng để đối soát có giám sát. Không có bộ chuyển ngược tự động. Không phục hồi cặp đã thu hồi hoặc ghi đè sổ để hoàn lại giờ.
- Dừng nếu webOS từ chối hạ IPK hoặc không xác minh được bộ dữ liệu. Sau khi khôi phục, kiểm tra đúng một bộ chạy, phiên bản, PIN, quản lý, hạn mức và mTLS trước khi kết thúc bảo trì.
