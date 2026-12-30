# TV Time Watch 1.3.0 · Hướng dẫn cài mới thủ công

Hướng dẫn này dành cho [bộ cài đầy đủ 1.3.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.3.0). Sau khi cài, [nâng riêng tích hợp HA lên 1.3.4](UPDATE-INSTRUCTIONS.md). Nếu đã dùng bộ 1.3.0, chỉ cần làm theo hướng dẫn nâng tích hợp, không cài mới hoặc thay dữ liệu.

**Dành cho cài lần đầu hoặc thay bộ YGuard khác ID.** Nếu TV đã dùng `com.local.tvtimewatch` 1.2.0 chính thức, xem [nâng tại chỗ và thêm HA lần đầu](UPDATE-INSTRUCTIONS.md). Kiểm tra ID cũ ở bước 2. Không chạy hai monitor. Không nhập PIN, chứng chỉ, thời gian hay cấu hình từ bộ thử nghiệm khác định danh.

Đây là quy trình cho chủ thiết bị trong một đợt bảo trì riêng. Phần cài thật với ID mới chưa được xác minh. Chuẩn bị người lớn giám sát, remote, quyền khôi phục và khoảng thời gian có thể tạm ngừng quản lý. Nếu thiếu quyền, thiếu gói quay lui, không rõ phiên bản hoặc không thể xác minh bản sao, dừng trước khi thay đổi.

## 1. Chuẩn bị và kiểm tra tệp

1. Cần HA Core từ `2026.10.0`, tài khoản quản trị, HTTPS tin cậy và quyền quản lý tệp `/config`. TV cần webOS `10.3.2-33`, Homebrew với `init.d` hoạt động, shell quản trị hợp lệ có TTY, Node `/usr/bin/node` `v16.20.2`, `sh`, `tar`, `sha256sum`, `flock`, `setsid` và `luna-send`. Không dùng trên firmware khác. Xác nhận giờ, IPv4 riêng ổn định và dung lượng trống trên cả hai máy.
2. Lấy tất cả tệp của bộ 1.3.0 cùng commit vào một thư mục trống. Đối chiếu hash của `SHA256SUMS` với biên bản build hoặc trang phát hành khi có. Trên máy quản trị chạy `sha256sum -c SHA256SUMS` hoặc dùng PowerShell sau. Dừng nếu thiếu hoặc lệch bất kỳ tệp nào.

   ```powershell
   Get-Content .\SHA256SUMS | ForEach-Object {
     if ($_ -notmatch '^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$') { throw 'Invalid checksum line' }
     $expected, $file = $Matches[1], $Matches[2]
     if ((Get-FileHash -LiteralPath $file -Algorithm SHA256 -ErrorAction Stop).Hash -ne $expected) { throw $file }
   }
   ```

3. Đối chiếu `release-manifest.json`: version `1.3.0`, commit, domain, ID gói. `cleanInstallRequired:false` chỉ áp dụng cho `upgradeFrom:1.2.0` cùng ID. Giữ riêng bộ quay lui đúng bản đang chạy, chẳng hạn [v1.1.2](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.1.2) và checksum.

## 2. Gỡ bộ thử nghiệm nếu có

Các tên cũ dưới đây chỉ dùng khi tháo bộ YGuard. Xem đầy đủ [bảng đổi định danh](IDENTIFIERS.md). Nếu cài lần đầu, xác minh không có thành phần cũ rồi chuyển sang bước 3.

1. **HA trước:** tạo và kiểm tra bản sao lưu đầy đủ HAOS. Ghi riêng tình trạng quản lý. Tạm dừng tự động hóa đang gọi bảng/API cũ. Nếu có `youtube_guard:` trong YAML, sao lưu rồi bỏ đúng mục đó để tránh HA tự nhập lại. Gỡ đúng mục `youtube_guard` ở **Settings → Devices & services**. Nếu cài qua HACS/Marketplace, gỡ bản cài hoặc ngừng quản lý cập nhật cũ bằng chính công cụ đó. Kiểm tra cả ID và thư mục vì GitHub chuyển hướng tên kho cũ.
2. Lưu riêng `/config/custom_components/youtube_guard/` và `/config/youtube_guard/` ngoài các đường dẫn HA quét. Gỡ mục cấu hình không tự xóa khóa. Không chỉnh tay `.storage`. Kiểm tra cấu hình, khởi động lại **HA Core** và xác nhận bảng cũ không còn.
3. **Monitor cũ:** đóng ứng dụng xem, về Home. Từ thư mục monitor cũ đã xác minh, thường là `/var/lib/webosbrew/yt-screen-guard`, chạy `sh src/parent.sh stop --confirm`. Đợi supervisor và watcher kết thúc. Kiểm tra `sh src/parent.sh status`: `stopped=true`, `reserved_ms=0`, không có phục hồi lỗi. Kiểm tra không còn tiến trình của đúng thư mục này, hai bản trạng thái khớp và ba cổng cũ đã đóng. Nếu không dừng được, giữ `STOP` và xem [xử lý sự cố](TROUBLESHOOTING.md).
4. Sao lưu **trọn bộ** mã monitor, `data/`, cặp ghép, quyền, IPK và hook cũ khi không còn tiến trình ghi. Bảo vệ bằng mã hóa và kiểm tra đọc lại. Lệnh `backup` của monitor chỉ lưu trạng thái, chưa đủ để khôi phục cặp. Chuyển đúng `/var/lib/webosbrew/init.d/70-yt-screen-guard` khỏi `init.d/` vào kho riêng, sau đó lưu thư mục monitor cũ ở nơi không tự chạy. Không chỉ đổi đuôi trong `init.d/`. Nếu có bản thử ở `/media/developer/yt-screen-guard`, kiểm tra và xử lý tương tự. Không thay hook ứng dụng khác.
5. **Ứng dụng cũ cuối cùng:** gỡ đúng `com.local.youtubeguard` bằng trình quản lý gói webOS/Homebrew đang dùng. Không xóa thủ công thư mục đăng ký ứng dụng. Kiểm tra không còn thẻ cũ và dịch vụ cũ không trở lại. Nếu không chắc hook đã ngừng, khởi động lại TV có giám sát và kiểm tra trước khi cài tiếp.

## 3. Kiểm tra xung đột và cài TV

Chuyển `check-clean-tv.cjs`, IPK và tar vào thư mục dàn dựng riêng, quyền `0700`, ngoài `init.d/` và ngoài thư mục đích. So lại SHA-256 với tệp đã kiểm tra. Chạy `/usr/bin/node check-clean-tv.cjs` **trước khi cài IPK**. Công cụ chỉ đọc phiên bản firmware, kiểm tra đường dẫn và các cổng của hai bộ cài. Chỉ tiếp tục khi kết thúc với mã 0. Kiểm tra thêm danh sách ứng dụng, các hook tùy chỉnh và tiến trình bằng công cụ quản trị TV. Không có kết quả nào ở bước này tự gỡ phần mềm.

1. Trong trình cài IPK được chủ TV cấp quyền, cài `com.local.tvtimewatch_1.3.0_all.ipk`. Đợi `installed`. Đối chiếu ID `com.local.tvtimewatch`, tên TV Time Watch, phiên bản `1.3.0` và đường dẫn `/media/developer/apps/usr/palm/applications/com.local.tvtimewatch/`. Nếu trình cài đổi nội dung, quyền hoặc vị trí ngoài bố cục hỗ trợ, dừng. Chưa mở ứng dụng.
2. Kiểm tra danh sách `tar -tzf tv-time-watch-monitor-1.3.0.tar.gz`. Gói có `src/`, `VERSION`, `SHA256SUMS`, `UI.SHA256SUMS`, `70-tv-time-watch.example`; không có `data/`. Từ thư mục dàn dựng, trong shell quản trị TV, thực hiện từng lệnh sau. Thoát nếu đích đã tồn tại hoặc bất kỳ lệnh nào lỗi. `mkdir` cố ý không dùng `-p`.

   ```sh
   set -e
   umask 077
   base=/var/lib/webosbrew/tv-time-watch
   bundle="$PWD/tv-time-watch-monitor-1.3.0.tar.gz"
   mkdir -m 700 "$base"
   cd "$base"
   tar -xzf "$bundle"
   sha256sum -c SHA256SUMS
   sha256sum SHA256SUMS UI.SHA256SUMS 70-tv-time-watch.example
   ```

   So ba hash vừa in với `webOS.inventorySha256`, `uiInventorySha256`, `startupSha256` trong `release-manifest.json`. Xác nhận `VERSION` bằng `1.3.0`. Chạy `/usr/bin/node src/installed-ui.cjs` để kiểm tra 10 tệp IPK. Trên firmware đích, lệnh có thể thu hẹp quyền `0777` do webOS đặt lại thành `0644` cho tệp tĩnh và `0755` cho hai thư mục app đã xác minh. Không sửa quyền toàn cây.

3. **Khởi tạo một lần trên thư mục mới**. Tại `$base` tạo `mkdir -m 700 data`. Trong TTY riêng, thay `YYYY-MM-DD` bằng ngày hiện tại ở Việt Nam (UTC+7) rồi chạy:

   ```sh
   sh src/parent.sh init YYYY-MM-DD --confirm
   sh src/parent.sh status
   ```

   Nhập PIN mới gồm 6 chữ số hai lần ở lời nhắc ẩn. Không đưa PIN vào dòng lệnh, log, ảnh hoặc HA. Kiểm tra dữ liệu khởi đầu: quản lý tắt, không khóa, YouTube được chọn, 30/70/10 phút, chưa dùng giờ. Nếu đã có `data/`, `provisioned` hoặc `STOP`, dừng để xác định bản cài; không chạy lại `init` hoặc tự tạo tệp trạng thái.

4. Cài **một** hook. Xác nhận không có hook cũ hoặc bản sao. Từ `$base` trong shell có `set -e`:

   ```sh
   entry=/var/lib/webosbrew/init.d/70-tv-time-watch
   test ! -e "$entry" && test ! -L "$entry" || exit 1
   sh -n 70-tv-time-watch.example
   cp 70-tv-time-watch.example "$entry"
   chmod 755 "$entry"
   sha256sum "$entry"
   ```

   So lại `startupSha256`, rồi chạy `sh "$entry"` đúng một lần. Hook khởi động nền và có thể chờ tối đa khoảng hai phút. Giữ màn hình Active ở Home, chạy `/usr/bin/node src/check.cjs running` từ `$base`. Cần `app=1.3.0`, `ready`, `calendar`, `matches`, `mirror` đều `true`, `stopped=false`. Xác nhận đúng một supervisor và watcher, cổng nội bộ `127.0.0.1:17831`. Trước lần ghép đầu chưa cần có cổng `17832`. Chưa phải khởi động lại TV nếu hook được chạy thủ công; vẫn cần kiểm tra tự chạy sau một lần bật lại có giám sát.

## 4. Cài tích hợp HAOS và ghép mới

1. Giải nén `tv-time-watch-1.3.0.zip` vào thư mục cấu hình HA. Tệp đích là `/config/custom_components/tv_time_watch/manifest.json` với domain `tv_time_watch`. Không dùng ZIP mã nguồn GitHub. Tránh lồng hai lần `custom_components`. Nếu đã có `/config/tv_time_watch/` hoặc mục cấu hình mới, dừng để kiểm tra thay vì trộn dữ liệu.
2. Kiểm tra cấu hình rồi **khởi động lại HA Core**. Không cần khởi động lại máy chủ HAOS. Mở **Settings → Devices & services → Add integration → TV Time Watch**. Nhập IPv4 nội bộ của TV, không kèm giao thức hoặc cổng. Không thêm YAML.
3. Trên TV mở **TV Time Watch**, nhập PIN mới, chọn **Ghép HA**, đối chiếu IP và tiếp tục trên HA trong 90 giây. So đủ 8 nhóm ký tự trên hai màn hình. Khác nhau hoặc có yêu cầu lạ: hủy cả hai bên. Nếu trùng, chọn **Mã trùng · Cho phép** trên TV trước, giữ màn hình mở rồi xác nhận trên HA. Không sao chép chứng chỉ thủ công.
4. Xác nhận đúng một mục cấu hình `tv_time_watch` đã nạp, một thiết bị, bảng `/tv-time-watch` đọc được giá trị mới. Cổng tạm `17833` phải đóng khi hoàn tất; mTLS dùng `17832`. Tùy chọn thanh bên có thể ẩn. Không mở cổng ra Internet.
5. Chọn ứng dụng, **Lưu danh sách**, đặt hạn mức và giờ làm mới rồi **Lưu cài đặt**. Kiểm tra lại trước khi **Bật quản lý**. Thử có giám sát: chuyển YouTube → Stremio → Home; tổng tăng chung trong hai ứng dụng và dừng ở Home. Xác nhận Home, Back, PIN, mở khóa và thao tác khi hết phiên. Sau một chu kỳ standby/bật lại, kiểm tra `running`, thời gian, số tiến trình và kết nối HA. Gặp sai lệch, dừng theo [hướng dẫn xử lý](TROUBLESHOOTING.md).
