# YGuard 1.1.2 — thiết kế lại ghép chứng chỉ

**Ngày 27/12/2026 · Chỉ kiểm thử cục bộ · Chưa phát hành, chưa cài trên HAOS hay TV gia đình.**

## Tóm tắt

YGuard trước đây yêu cầu phụ huynh tự đưa ba tệp `ca.pem`, `ha.pem`, `ha.key` vào thư mục cấu hình HA. Thao tác này xuất phát từ cách YGuard phân phối chứng chỉ. Monitor trên TV chỉ chấp nhận máy khách có chứng chỉ do CA đã ghép ký. Tự tạo ba tệp ở HA mà chưa thiết lập sự tin cậy phía TV sẽ không kết nối được.

1.1.2 giữ mTLS hai chiều và loại bỏ thao tác chép chứng chỉ khi cài mới: khóa thiết bị được tạo tại nơi sử dụng; hai bên đổi chứng chỉ công khai trong một cửa sổ ngắn do phụ huynh mở trên TV; phụ huynh so mã độc lập trên TV và HA; HA kiểm tra mTLS trước khi hoàn tất mục tích hợp. PIN phụ huynh chỉ nhập ở TV. Cấu hình và dữ liệu quota cũ không bị đổi khi cập nhật HA.

## Giao thức và vòng đời chứng chỉ

### Trước thay đổi

- Trên **máy quản trị**, `guard/tools/provision.py` tạo CA ECDSA P-256, khóa và chứng chỉ cho cả TV lẫn HA. Monitor nhận `ca.pem`, `tv.pem`, `tv.key` và địa chỉ `bind`; HA nhận `ca.pem`, `ha.pem`, `ha.key`. Công cụ không lưu khóa CA để cấp lại về sau.
- TV giữ khóa máy chủ và tin CA được cài trong vùng `data/ha/`. HA giữ khóa máy khách và cùng CA trong `/config/youtube_guard/`.
- Cổng `17822` yêu cầu TLS 1.2+, kiểm tra client certificate và CA; HA kiểm tra certificate TV và địa chỉ IP. Monitor không có đường xuất an toàn khóa TV/CA cho Config Flow.
- `config_flow.py` 1.1.1 gọi `client.connect()` để đọc `/status` trước khi tạo mục. `async_setup_entry` kiểm tra lại lúc nạp và thử lại khi TV chưa sẵn sàng. Không có bước cấp mới trong RC2. API này do YGuard cung cấp bằng Node trên TV; luồng ghép không gọi API cấp chứng chỉ của LG hoặc ghép remote webOS. Vì chính YGuard kiểm soát CA tin cậy nên HA có thể cấp cặp cho monitor tương thích. Khả năng vận hành trên firmware đích cần thử riêng.

### Sau thay đổi

| Vật liệu | Nơi tạo | Nơi lưu | Rời thiết bị tạo? |
|---|---|---|---|
| Khóa ECDSA P-256 của TV | TV, lúc phụ huynh mở ghép | TV, tệp riêng mới trong `data/ha-active.json` cùng chứng chỉ/CA | Không |
| Khóa ECDSA P-256 của HA | HA, trong `pairing.py` | HA, `pair-<random>/ha.key` | Không |
| Khóa CA tạm | HA, chỉ trong RAM khi cấp hai certificate | Không lưu | Không |
| Chứng chỉ client HA, chứng chỉ server TV, CA certificate công khai | HA; server cert chỉ chứa public key do TV gửi và IP SAN được kiểm tra | Cả hai phía theo nhu cầu TLS | Chỉ certificate công khai |
| PIN phụ huynh | Không dùng trong trao đổi ghép; PIN đăng nhập quản trị TV vẫn ở TV | Verifier PIN cũ vẫn do monitor quản lý | Không |

TV tạo khóa tại chỗ. Qua HTTP, HA đọc khóa công khai của TV rồi gửi đúng hai chứng chỉ công khai: CA và máy chủ TV. TV kiểm tra chữ ký, thời hạn, vai trò CA, IP trong SAN, mục đích máy chủ và khóa riêng tương ứng. Chứng chỉ máy khách HA được trình khi bắt tay mTLS. Thiết kế này giữ khóa TV trên TV và tránh dùng PIN quản trị làm bí mật chung trên mạng. Chỉ biết IP không đủ để xác nhận danh tính TV khi chưa có cặp tin cậy.

Hai màn hình tính `SHA-256(DER(CA) || DER(chứng chỉ TV))`, lấy 128 bit đầu và hiển thị cùng một mã gồm tám nhóm bốn ký tự hex viết hoa. Phụ huynh so **đủ tám nhóm**. TV chỉ cho tiếp tục sau thao tác `Mã trùng · Cho phép`; HA còn cần thao tác xác nhận riêng. Mã là dấu so sánh công khai, không thay cho bước phê duyệt.

## Luồng cài đặt

1. Cài integration HA, bật TV và nhập một IPv4 LAN.
2. Nếu cặp cũ kết nối được, dùng tiếp và hoàn tất bằng một GET trạng thái mTLS. Không tạo lại hoặc ghi đè credential cũ.
3. Nếu chưa có cặp, Config Flow hướng dẫn phụ huynh mở **Giờ xem → PIN phụ huynh → Ghép HA** trên TV. TV mở tối đa 90 giây trên những IPv4 RFC1918 đang dùng. HA gửi yêu cầu đến đúng IP được chọn trên hai màn hình.
4. HA cấp chứng chỉ trong RAM. Sau khi phụ huynh so mã và duyệt trên TV, cổng `17823` chuyển sang mTLS, chỉ cho đọc trạng thái và xác nhận ghép. Khi phụ huynh xác nhận trên HA, HA ghi bộ mới vào thư mục riêng `pair-<random>`, xác minh trạng thái qua mTLS tạm, ghi con trỏ `pending` rồi yêu cầu TV chốt. HA xác minh lại trạng thái qua cổng thường `17822`.
5. Chỉ sau xác minh, HA đổi `pending` thành `active` và tạo Config Entry. Entry chỉ lưu IP; vật liệu TLS không nằm trong `.storage` của Config Entry. Trên TV, cổng tạm 17823 đóng sau ghép, hủy hoặc timeout. Listener mTLS thường còn lại.
6. Khi đổi IP, hết hạn (365 ngày) hoặc muốn thay cặp, phụ huynh chọn **Reconfigure / Ghép lại** và lặp lại phép so mã. Không có gia hạn nền tự động.

Nếu lỗi trước khi yêu cầu chốt, HA thu hồi thư mục mới tạo và giữ nguyên bộ cũ. Nếu TV có thể đã nhận yêu cầu nhưng HA chưa xác minh được kết quả, HA giữ `pending`. Lần kiểm tra tiếp theo thử đọc qua mTLS với bộ đó, rồi thử cặp đang dùng nếu cần. Chỉ đổi con trỏ khi đọc thành công, không phát lại lệnh ghi. Cặp chưa xác minh có thể tồn tại trên đĩa. Với lần cài đầu chưa có Config Entry, nhập lại IP trong Add Integration. Nếu vừa đổi IP, dùng Reconfigure với IP mới. Xem [hướng dẫn nâng cấp và hoàn tác](MIGRATION.md).

## Lưu trữ và giới hạn bảo mật

- HA tạo thư mục cha/credential `0700`, tệp và pointer `0600` trên POSIX; dùng `O_EXCL`, `O_NOFOLLOW` khi có, fsync tệp, fsync thư mục và đổi tên nguyên tử. Không ghi private CA key.
- TV ghi `ha-active.json` qua tệp riêng `0600`, `fsync` và đổi tên nguyên tử. Khi chưa có tệp này, monitor mới dùng `data/ha/` cũ. Tệp mới bao gồm khóa máy chủ, cần bảo vệ như khóa riêng. Bộ cũ được giữ lại, chỉ phục hồi bản sao còn đáng tin cậy.
- Cửa sổ chỉ mở sau đăng nhập PIN TV trên máy TV; tối đa 90 giây, một offer, giới hạn kết nối/kích thước/timeout. Kiểm tra IP local và remote thuộc RFC1918, Host header trùng IP nhận request. Chứng chỉ hết hạn, sai SAN, CA, EKU hay public key đều bị từ chối. Không hạ kiểm tra certificate hoặc tắt TLS.
- LAN trong thời gian ghép thuộc phạm vi tin cậy. Thiết bị LAN có thể gây gián đoạn cửa sổ; nếu hai mã khác nhau, phải hủy ở hai nơi. Không chuyển tiếp 17823 ra Internet. Nên dùng HTTPS tin cậy cho HA và bảo vệ login, thư mục, backup, proxy và tài khoản admin.
- Khóa CA tạm còn trong RAM cho tới khi hàm cấp kết thúc; runtime Python/OpenSSL có thể giữ bản sao bộ nhớ. Không có khả năng xóa tuyệt đối bộ nhớ của interpreter. HAOS/root và mã quản trị tùy chỉnh vẫn thuộc trusted computing base.
- Các thế hệ credential HA cũ được giữ trong thư mục riêng để hỗ trợ phục hồi; cần bảo vệ backup và quyền đọc. Thiết kế chưa tự dọn nhiều thế hệ, chưa kiểm thử ACL Windows, quota flash hay fsync HAOS thật.

## Tương thích và di trú

- Cài/nâng cấp phần HA không tự ghép, không thay quota, PIN TV, state, YAML, certificate hiện có hoặc hành vi watcher. Test xác minh byte của bộ legacy không đổi sau setup, YAML import, reload và kết nối.
- Một Config Entry/YAML đang hoạt động với bộ ba file cũ vẫn chạy cùng API `17822`. Gỡ integration HA giữ dữ liệu ghép để có thể thêm lại trên cùng cấu hình HA.
- Ghép mới cần IPK **1.0.1** và monitor **1.0.1-rc.1** tương thích. Bản TV/monitor RC2 hiện tại không có nút/protocol ghép mới; không thể đạt trải nghiệm cài mới chỉ bằng cập nhật HA. Gói TV ứng viên chỉ được dựng và kiểm thử, chưa cài hoặc phát hành.
- Đã đối chiếu các gói RC1 và RC2 với SHA-256 trước thay đổi. TV kiểm tra tệp giao diện khi khởi động, nên cần cập nhật IPK, monitor và mục khởi động khớp nhau. Khi chỉ cập nhật HA và chưa ghép lại, có thể dùng lại phiên bản HA cũ với cặp gốc. Nếu đã thay cặp, cần khôi phục đồng bộ dữ liệu ghép ở cả hai phía từ bản sao cùng thời điểm. Giữ nguyên dữ liệu hạn mức hiện tại. Chưa diễn tập hoàn tác trên thiết bị.

## Thay đổi mã

- HA: `pairing.py` cấp/kiểm certificate, lưu generation riêng, khôi phục pending; `client.py` tạo client TLS trên `17823` cho bước ghép và dùng lại cổng `17822` cho status; `config_flow.py` có bước hướng dẫn, so mã và xác nhận riêng; dịch EN/VI và tài liệu cập nhật.
- TV: `src/pairing.cjs` mở listener ngắn hạn, sinh private key phía TV, xác minh offer, cung cấp listener mTLS tạm, chốt cặp và ghi file nguyên tử. `src/api.cjs` nối với phiên quản trị đang có. Giao diện TV có bước **Ghép HA**, hiển thị danh sách IPv4 và fingerprint, xác nhận bằng remote.
- `guard/standby/build.py --pairing --check` tạo ứng viên độc lập trong bộ nhớ, dựa trên RC1/RC2 đã pin; không ghi đè gói hiện hành. `guard/tools/verify.py` đưa kiểm thử ghép nối vào tập kiểm chính.
- `guard/ha/tools/release.py --check` kiểm ZIP 1.1.2 mà không ghi gói. Không tạo tag, release hoặc upload.

## Kiểm tra đã chạy

Đã chạy HA Core thật (không mock Config Flow manager) và TLS thực trong loopback. Xem [`TEST-REPORT.md`](TEST-REPORT.md). Kết quả 27/12:

- Core 2026.10.4: **59/59** Config Flow/lifecycle; Core 2026.12.3: **60/60**.
- Luồng ghép HA ↔ Node: **24/24** trên Core 2026.12.3 với Node 16.20.2 và **24/24** trên Core 2026.10.4 với Node 24.21.0. Bản Node 16 Windows được kiểm tra SHA-256 theo danh sách của nodejs.org và chỉ dùng cho thử nghiệm cục bộ.
- Hồi quy Guard: **58/58**; Chromium 158: **43/43** giao diện TV/HA, **50/50** bảng HA; kiểm tra HA/mTLS với cặp cũ: **35/35**. Ruff cho phần HA và bài thử liên thông, kiểm tra cú pháp và cấu trúc ZIP đều đạt.
- Đã thử cài sạch qua HTTP có đăng nhập, địa chỉ sai, lỗi cấp, TV chưa sẵn sàng, hủy, chứng chỉ hết hạn, yêu cầu trùng, xác nhận thiếu bước TV, đổi cặp cùng IP, gián đoạn trước khi HA đổi con trỏ, nạp lại, khởi tạo lại Core và lớp mạng TV. Không thấy khóa/chứng chỉ trong các phản hồi biểu mẫu và nhật ký được kiểm tra. Trên Windows, kiểm tra cờ mở tệp và mode yêu cầu; nhánh đo quyền POSIX cần chạy trên Linux.

### Chạy lại trong dự án Guard

Từ thư mục gốc dự án, dùng Python 3.14 có HA Core tương ứng và Node trong PATH. `GUARD_NODE` có thể trỏ đến bản Node riêng cho hai bài thử liên thông. Các bài Node `--test` dùng Node 24.

```sh
python -B guard/ha/tests/flows.py
python -B guard/test/ha_pairing.py
python -B guard/test/ha_runtime.py
python -B guard/tools/verify.py
python -B guard/ha/tests/package.py --check
python -B guard/standby/build.py --pairing --check
```

ZIP nguồn HA chỉ chứa phần HA. Hai bài thử `guard/test/` và mã TV nằm trong dự án Guard. Kết quả dựng hai gói TV cục bộ:

| Gói | SHA-256 |
|---|---|
| `guard-monitor-1.0.1-rc.1.tar.gz` | `f8e67b3709baaaf5985e5d535398649c4220cf318c6590d025e59a7e1e8f5d81` |
| `com.local.youtubeguard_1.0.1_all.ipk` | `e1074b6fa7f05435cdf57885ff07ad3f73d7ab7d899a1a1d37ee8ec58bae5a2c` |

## Phần còn chưa chứng minh

**Chưa GO triển khai.** Toàn bộ listener dùng loopback/ephemeral port; Node 16 chạy Windows với OpenSSL của binary Node, không chạy trên webOS `10.3.2-33`. Chưa đo/cài IPK 1.0.1 hoặc monitor RC1 trên TV lab; chưa xác nhận `os.networkInterfaces()` và bind nhiều địa chỉ, inbound `17823`, permission/owner/fsync trên flash, restart giữa ghi, standby, firmware, trình duyệt HAOS đầy đủ, TLS trên OpenSSL webOS, tương tác remote/IME ngoài Chromium mô phỏng, hoặc HA LAN.

Trước khi phát hành cần: review độc lập code bảo mật; test Linux Node 16 đúng build webOS; kiểm thử nhiều NIC và cổng được firewall; lab pairing/cancel/lost-power/reload; xác minh owner/mode và transaction trên HAOS/TV; diễn tập rollback; cập nhật package/checksum/CI. Chỉ người có thẩm quyền mới phát hành; không deploy production nếu chưa có duyệt riêng.
