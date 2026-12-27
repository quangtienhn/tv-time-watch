# Nâng cấp lên YGuard 1.1.2

**Nếu đang xem được trạng thái TV trên HA, giữ nguyên cặp hiện có.** Nâng cấp phần HA và khởi động lại sẽ đọc cấu hình cũ. Không cần ghép lại hoặc cập nhật TV cho kết nối đang hoạt động. Phần HA chỉ đọc trạng thái khi xác minh, không đổi hạn mức, PIN hay lịch sử.

## Trước khi bắt đầu

1. Sao lưu Home Assistant, gồm cấu hình YAML, `.storage`, mã cũ trong `custom_components/youtube_guard/` và thư mục ghép cặp `youtube_guard/`. Kiểm tra có thể khôi phục bản sao, giữ ở nơi hạn chế quyền đọc.
2. Xác nhận TV đang kết nối bằng cặp HA hiện tại trên RC2 hoặc monitor 1.0.1-rc.1. Không đưa dữ liệu thử vào HA gia đình hoặc đưa tệp riêng vào gói hay Git.
3. Giữ nguyên `/config/youtube_guard/`. HA tự đọc bộ `ca.pem`, `ha.pem`, `ha.key` cũ nếu chưa có cặp mới. Việc tải lại tích hợp không cấp chứng chỉ.
4. Cập nhật YGuard qua Marketplace/HACS hoặc cài gói 1.1.2 đã kiểm tra. Chỉ giữ một bản có domain `youtube_guard` dưới `custom_components/`. Chuyển bản sao ra ngoài đường quét trong bước bảo trì được phê duyệt.
5. Khởi động lại Home Assistant khi có thể chấp nhận gián đoạn. Chưa thêm `youtube_guard:` mới vào YAML.

## Trường hợp A — đang dùng YAML, chưa tạo Config Entry

Ví dụ cấu hình cũ:

```yaml
youtube_guard:
  host: 192.168.50.42
```

Ở lần setup, YGuard giữ YAML hiện tại và tạo một Config Entry từ địa chỉ đã khai báo. Entry tiếp tục dùng `youtube_guard/ca.pem`, `ha.pem`, `ha.key` hiện có. Nếu TV không online, entry giữ trạng thái retry; HA sẽ thử lại. Mã component ghi warning migration, không xóa YAML hoặc chứng chỉ.

1. Mở **Settings → Devices & services**.
2. Chờ integration entry **YGuard** được tạo và nạp; nếu TV vừa ngủ/chưa chạy, chờ kết nối hoặc dùng **Reload** sau khi TV sẵn sàng.
3. Đối chiếu địa chỉ TV trong **Reconfigure** rồi đóng mà không gửi. Mở bảng và đối chiếu hạn mức, thời gian và trạng thái khóa. Khi mở bảng, YGuard chỉ đọc trạng thái.
4. Kiểm tra admin vẫn mở được `/youtube-guard` khi bỏ shortcut khỏi sidebar.
5. Sao lưu xong mới xóa duy nhất block `youtube_guard:` cũ khỏi YAML. Không xóa những khóa khác. Kiểm tra cấu hình rồi restart/reload Core nếu HA yêu cầu.
6. Mở lại entry, kiểm tra bảng và cặp mTLS sau khi tải lại.

## Trường hợp B — đã có Config Entry từ lần cài trước

Entry đã có sẽ được ưu tiên nếu YAML cũ còn sót. HA không tạo entry thứ hai. Địa chỉ trong entry vẫn được giữ. So sánh địa chỉ với chứng chỉ rồi mới xóa YAML. Nếu muốn thay IP hoặc vừa thay đúng cặp tại cùng IP, dùng **Reconfigure**; flow kiểm tra kết nối trước khi đổi. Nếu xác thực lỗi, entry hiện hành vẫn được giữ.

## Cần ghép lại hoặc cài mới

Nếu IP đổi, chứng chỉ hết hạn hoặc đã mất cặp, cần Giờ xem 1.0.1 và monitor 1.0.1-rc.1 tương thích. Sau khi xác minh giờ hệ thống, nguồn điện và mạng, mở **Reconfigure → Ghép lại**. Làm theo [các bước đối chiếu](README.md#ghép-tv-lần-đầu). Phụ huynh chỉ nhập PIN trên TV. Khi hủy trước xác nhận, kết nối cũ vẫn hoạt động. Sau khi TV chấp nhận, cặp cũ không còn quyền điều khiển.

Nếu mất kết nối trong lúc xác nhận, nhập lại IP hoặc tải lại mục đã lưu trước khi ghép mới. YGuard kiểm tra cặp đang chờ bằng yêu cầu đọc có mTLS. Không sửa `active`, `pending` hoặc nội dung thư mục riêng. Dữ liệu ghép cặp được giữ khi gỡ mục tích hợp để có thể thêm lại trên cùng hệ thống HA.

## Hoàn tác

Nếu bản mới không khởi chạy:

1. Nếu chưa ghép mới, có thể khôi phục bản HA đã sao lưu và tiếp tục với TV hiện có.
2. Nếu đã đổi cặp, bản 1.1.1 chỉ đọc được ba tệp cũ. Khôi phục đồng bộ bản sao HA và bộ tin cậy TV cùng thời điểm qua người quản trị, giữ nguyên dữ liệu hạn mức hiện tại. Khi quay lại bản TV cũ phải khôi phục đồng bộ ứng dụng, monitor và mục khởi động khớp hash. Không dùng cặp đã bị thu hồi vì sự cố bảo mật.
3. RC1 chỉ hiểu YAML. Ưu tiên khôi phục đồng bộ mã, YAML và trạng thái cấu hình HA từ bản sao ngay trước nâng cấp. Tránh sửa tay `.storage` hoặc để mục 1.1.1 hoạt động với mã RC1. Kiểm tra cấu hình trước khi khởi động lại HA Core và đọc lại trạng thái. Nếu YAML vẫn còn, gỡ riêng Config Entry 1.1.x có thể dẫn tới nhập lại vào lần khởi động kế tiếp.
4. Đọc log HA đã che IP nếu cần chia sẻ; tuyệt đối không gửi khóa riêng, PIN, verifier, dữ liệu `.storage` hay bản backup.

## Phạm vi kiểm tra

Đã thử nhập YAML, dùng lại cặp cũ và ghép mới với HA Core cục bộ. Trên một TV thật, đã nâng cấp từ RC2, ghép với Core thử nghiệm rồi khôi phục cặp cũ khi vẫn chạy monitor mới. Chưa diễn tập hạ phiên bản IPK hay nâng cấp HAOS gia đình. [Kết quả](TEST-REPORT.md).
