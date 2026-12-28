# TV Time Watch 1.3.0

**Bản dành cho review.** Giữ kiến trúc 1.2.0: monitor tự đếm và thực thi trên LG khi HA mất kết nối. Có thể nâng tại chỗ từ bộ chính thức cùng định danh. Chưa nghiệm thu LG hoặc HAOS thật.

### Tải và cài đặt

1. Xác minh commit, `SHA256SUMS`, `release-manifest.json` và [định danh](IDENTIFIERS.md). Đọc [quy trình nâng và quay lui](UPDATE-INSTRUCTIONS.md) hoặc [cài mới](CLEAN-INSTALL.md).
2. TV dùng IPK, monitor và hook cùng bộ 1.3.0. Không chạy `init` khi nâng tại chỗ. Trên HAOS giải nén `tv-time-watch-1.3.0.zip` dưới `/config`, giữ thư mục ghép riêng, khởi động lại Core. Trước khi cả hai phía hỗ trợ protocol 3, lệnh ghi bị chặn.

### Thay đổi

- Thêm nhanh ứng dụng hiện tại hoặc quét chủ động, chọn nhiều và lưu một lần. Hỗ trợ nhập ID. Loại launcher, helper và ứng dụng hệ thống theo ID và metadata. Dùng biểu tượng cục bộ.
- Ngày thường/cuối tuần, giới hạn 0, giờ ngủ qua đêm, phiên mới sau khi nghỉ, thưởng chung cho cả hai hạn mức, đặt lại thưởng/ngày, xem tự do có giờ hết hạn và cảnh báo 10/2 phút. Xem [mặc định và cách dùng](README.md).
- Màn hình PIN có giờ mở lại, tên ứng dụng và trạng thái ghép. Thêm ảnh nền riêng, điều hướng remote, yêu cầu PIN sau khóa. HA có 5 sensor, 3 binary sensor, 6 action quản trị và icon đóng gói cho hai chủ đề.

**Giới hạn:** việc hiện toast, đưa thẻ PIN lên trước, tự khởi động, tải khi quét/đổi ảnh và khả năng quay lại ứng dụng cần kiểm tra vật lý. Chưa hỗ trợ ngoại lệ HDMI vì chưa có tín hiệu nguồn tin cậy. Không suy ra nguồn từ ID ứng dụng.

[Báo cáo kiểm thử](TEST-REPORT.md) · [Xử lý sự cố](TROUBLESHOOTING.md) · [Bảo mật](SECURITY.md) · [Bản trước v1.2.0](https://github.com/quangtienhn/tv-time-watch/releases/tag/v1.2.0)
