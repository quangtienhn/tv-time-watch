# TV Time Watch 1.2.0

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="custom_components/tv_time_watch/brand/dark_logo.png">
  <img src="custom_components/tv_time_watch/brand/logo.png" alt="TV Time Watch" width="260">
</picture>

Phụ huynh chọn ứng dụng trên TV LG, đặt thời gian cho mỗi phiên và cho cả ngày. TV tự đếm và áp dụng giới hạn khi Home Assistant (HA) mất kết nối. Bảng quản trị HA hiển thị ứng dụng đang mở, cho phép khóa, mở khóa và cấp thêm phút.

**Bản 1.2.0 yêu cầu cài mới cả hệ thống.** Nếu TV đã hiển thị tên TV Time Watch từ một lần thử trước, hãy kiểm tra ID gói. Cùng tên và số phiên bản vẫn có thể là hai bộ cài khác nhau. ZIP HA riêng lẻ không điều khiển được monitor thử nghiệm cũ. Dự trù thời gian bảo trì có người lớn giám sát: trong lúc đổi bộ cài, giới hạn có thể tạm ngừng.

**[Tải bản phát hành](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.2.0)** · [Cài mới](CLEAN-INSTALL.md) · [Định danh thay đổi](IDENTIFIERS.md) · [Xử lý sự cố và quay lui](TROUBLESHOOTING.md) · [Kết quả kiểm thử](TEST-REPORT.md)

| Thành phần | Tệp tải | Vai trò |
|---|---|---|
| Home Assistant | [tv-time-watch-1.2.0.zip](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/tv-time-watch-1.2.0.zip) | Giải nén dưới `/config`, tạo `custom_components/tv_time_watch/` |
| LG webOS | [com.local.tvtimewatch_1.2.0_all.ipk](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/com.local.tvtimewatch_1.2.0_all.ipk) | Màn hình PIN và quản trị tại TV |
| Monitor | [tv-time-watch-monitor-1.2.0.tar.gz](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/tv-time-watch-monitor-1.2.0.tar.gz) | Theo dõi ứng dụng, lưu hạn mức, giao tiếp mTLS và mẫu khởi động |

## Trước khi cài

- Cần quyền quản trị HA và quyền quản trị hợp lệ trên TV có Homebrew. Bản này kiểm tra đúng webOS `10.3.2-33`, Node `16.20.2` và bố cục thư mục trong hướng dẫn. Mức tối thiểu khai báo cho HA Core là `2026.10.0`. Hỗ trợ một TV cho mỗi hệ thống HA.
- Đọc [hướng dẫn cài mới](CLEAN-INSTALL.md) trước khi gỡ bất kỳ thành phần nào. Tải đủ tệp và [kiểm tra SHA-256](https://github.com/quangtienhn/tv-time-watch/releases/download/v1.2.0/SHA256SUMS). Cài IPK không cài monitor. Không có trình tự động gỡ, cài, ghép hay chuyển dữ liệu cũ.
- **Chưa xác minh trên TV thật và HAOS với các định danh mới.** Đã kiểm tra trên HA Core cô lập, TLS qua loopback, hệ thống tệp thử và mô phỏng webOS. Bắt đầu trên thiết bị thử có đường phục hồi.

## Sử dụng

1. Sau khi ghép, vào **TV Time Watch** trên thanh bên hoặc `/tv-time-watch`. Tùy chọn **Configure** cho phép ẩn lối tắt. Chỉ quản trị viên dùng được bảng và API.
2. Mở ứng dụng trên TV. Chọn **Thêm ứng dụng này**, chọn gợi ý hoặc nhập ID webOS chính xác. Có thể đặt tên và bật/tắt từng dòng. Chọn **Lưu danh sách**. Tối đa 12 ứng dụng; danh sách rỗng sẽ không giới hạn ứng dụng nào.
3. Kiểm tra **30 phút/phiên, 70 phút/ngày, bước cấp 10 phút**, điều chỉnh và **Lưu cài đặt**. Mặc định chỉ chọn YouTube, quản lý tắt. Chọn **Bật quản lý** khi đã sẵn sàng. Hãy đối chiếu trạng thái sau mỗi thay đổi.
4. Chỉ ứng dụng đang ở trước và được chọn mới tính giờ. Tạm dừng video trong ứng dụng vẫn tính giờ. Đổi ứng dụng không làm mới phiên. Bảng đọc lại mỗi 10 giây khi hiển thị. Ngày mặc định đổi lúc 00:00 UTC+7.
5. **Phiên mới** giữ tổng ngày. **Cấp thêm** chỉ tăng số phút hôm nay. **Mở khóa** chỉ gỡ khóa thủ công. Nếu hết cả phiên và ngày, cấp phút rồi bắt đầu phiên mới. Khi mở khóa hoặc bắt đầu phiên từ TV, ứng dụng có thể được mở lại; vị trí phát phụ thuộc từng ứng dụng.

## Mã nguồn

[Kho chính thức](https://github.com/quangtienhn/tv-time-watch) · [Ghi chú phát hành](RELEASE-NOTES.md) · [Bảo mật](SECURITY.md) · [Quy trình build](RELEASE-CHECKLIST.md). Tệp **Source code** tự động của GitHub dành cho nhà phát triển. Người cài HA chọn đúng ZIP ở bảng trên.
