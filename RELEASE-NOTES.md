# TV Time Watch 1.2.0

**Yêu cầu cài mới trên cả TV và Home Assistant.** Không nâng tại chỗ từ bản thử nghiệm, kể cả bản trùng số 1.2.0. Hãy sao lưu, gỡ bộ cũ, kiểm tra xung đột rồi cài IPK, monitor và tích hợp mới. Phải khởi tạo PIN và ghép mới. Hạn mức, ứng dụng, thời gian đã dùng, trạng thái khóa và chứng chỉ cũ không được nhập tự động.

### Tải và cài đặt

1. Đọc [hướng dẫn cài mới](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/CLEAN-INSTALL.md) và [bảng định danh](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/IDENTIFIERS.md). Kiểm tra [SHA256SUMS](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/SHA256SUMS) và [manifest](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/release-manifest.json).
2. Trên LG webOS `10.3.2-33` với Homebrew và Node `16.20.2`: chạy [kiểm tra trước cài](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/check-clean-tv.cjs), cài [IPK](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/com.local.tvtimewatch_1.2.0_all.ipk) và [monitor](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/tv-time-watch-monitor-1.2.0.tar.gz) theo hướng dẫn.
3. Trên HA: giải nén [ZIP tích hợp](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/tv-time-watch-1.2.0.zip) vào `/config`, kiểm tra đúng `custom_components/tv_time_watch/manifest.json`, khởi động lại Core rồi thêm **TV Time Watch**. Ghép bằng mã so sánh trên hai màn hình.

### Thay đổi

- Chọn tối đa 12 ứng dụng, dùng chung thời gian cho mỗi phiên và mỗi ngày. Mặc định tắt quản lý, chọn sẵn YouTube, 30 phút/phiên, 70 phút/ngày, cấp thêm 10 phút.
- Loại Community Home, Home Helper và màn hình PIN khỏi danh sách quản lý. Sau PIN, TV thử quay về đúng ứng dụng khi còn quyền xem.
- Xác minh bộ cài khi khởi động và đồng bộ lại trạng thái nguồn, ứng dụng và thời gian khi thức dậy. Bảng quản trị `/tv-time-watch` dùng biểu tượng TV và kết nối mTLS cục bộ.

**Giới hạn:** bộ đổi định danh đã qua kiểm thử cục bộ và mô phỏng. Chưa xác minh việc cài trên HAOS, LG thật, remote vật lý, Wake-on-LAN, vị trí phát hoặc độ ổn định dài hạn. Chuẩn bị đường quay lui trước khi cài.

[Báo cáo kiểm thử](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/TEST-REPORT.md) · [Gỡ, xử lý sự cố và quay lui](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/TROUBLESHOOTING.md) · [Baseline v1.1.2](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.1.2)
