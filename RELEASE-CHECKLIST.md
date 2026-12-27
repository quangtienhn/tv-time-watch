# Checklist GitHub/HACS/Marketplace YGuard 1.1.2

## Trước khi phát hành

- [ ] Chủ sở hữu xác nhận phiên bản và kho đích `quangtienhn/yguard`.
- [ ] Xác nhận quyền công khai mã, tài liệu, thương hiệu và giấy phép. `LICENSE` giữ thông báo MIT của dự án gốc; xác nhận cách ghi tác giả cho bản tách trước khi phát hành.
- [ ] Chọn source branch/tag; không cherry-pick/merge thay đổi chưa duyệt trong project cha.
- [ ] Bảo toàn gói RC2 và dữ liệu thật. Kiểm tra ứng dụng TV 1.0.1, monitor 1.0.1-rc.1 và mục khởi động cùng bản. Kiểm thử đồng bộ trên TV trước khi giới thiệu ghép mới.
- [ ] Kiểm tra `yguard-1.1.2-repository.zip` có root `custom_components/youtube_guard`, `hacs.json`, README, tests và workflows.
- [ ] Xác thực `manifest.json`: domain, version, code owner, docs/issue URL đều trỏ repository đã tạo.
- [ ] Kiểm tra GitHub topic phù hợp (`home-assistant`, `hacs`, `custom-component`), mô tả rõ ràng; bật issues và private security advisories/disclosure process nếu hỗ trợ.

## CI và gói

- [ ] CI xanh với Home Assistant Core 2026.12.3, Python 3.14, test flow, package, syntax JS và lint. Đối chiếu 2026.10.4 và kiểm thử mTLS liên thông trong dự án Guard.
- [ ] Xem full diff và test output; không để GitHub Action đính kèm secret/log/PII.
- [ ] `python -B tools/release.py --check` đạt; `python -B tests/package.py --check` đạt.
- [ ] Local `python -B tools/release.py` tạo đúng file `dist/1.1.2/yguard-1.1.2.zip`, `yguard-1.1.2-repository.zip`, `SHA256SUMS`.
- [ ] So hash với `SHA256SUMS`; giải nén thử cả ZIP và xem từng đường dẫn.
- [ ] Xác nhận ZIP có đúng 15 tệp chạy, gồm `pairing.py`, không có dữ liệu ghép cặp.
- [ ] Không tạo tag/release cho tới khi owner chấp thuận.

## Tạo Release bằng người có thẩm quyền

- [ ] Merge source reviewed vào default branch của repository standalone.
- [ ] Tạo annotated tag `v1.1.2` trên commit đã test. Workflow chạy kiểm tra, so thẻ với manifest và chỉ tạo bản nháp (`--draft`).
- [ ] Review GitHub Actions run và release notes trước khi công bố.
- [ ] Đối chiếu hai ZIP do CI tạo với bản đã thử. Đính kèm riêng IPK, monitor, báo cáo thiết kế và báo cáo nghiệm thu đã loại bỏ dữ liệu riêng. Mở rộng `SHA256SUMS` để bao phủ cả sáu tệp trước khi công bố.
- [ ] Kiểm tra đường tải, SHA-256 và `hacs.json`. HACS đọc cây nguồn của thẻ/nhánh, không dùng chế độ `zip_release`. Xem [quy định cấu trúc](https://www.hacs.xyz/docs/publish/integration/) và [yêu cầu chung](https://www.hacs.xyz/docs/publish/start/).
- [ ] Trên HA lab sạch, add repo trong Marketplace (2026.11+) hoặc HACS (trước 2026.11), cài integration rồi xác nhận **Add Integration → YGuard**.

## Nghiệm thu cài đặt sau phát hành

- [ ] Chỉ dùng pair staging mới/có phép; không dùng production pair cho lab.
- [ ] Cài sạch từ IP, hủy khi mã khác, chấp nhận khi trùng đủ, thử mất kết nối giữa lúc ghép, tải lại và khởi động lại. Xác minh quyền lưu khóa HAOS và TV, cổng 17823 đóng sau ghép/hủy/hết hạn.
- [ ] Test Add Integration với chứng chỉ đúng, sai CA, offline, timeout và member account.
- [ ] Test sidebar ẩn/hiện qua reload Core; member không thấy panel; admin vẫn mở direct path.
- [ ] So sánh UI sáng/tối ở desktop và mobile, đọc kiểm tra keyboard/focus.
- [ ] Xác minh extension update giữ nguyên pair, YAML migration không tạo entry trùng và không ghi đè file.
- [ ] Xem log HA, backup, uninstall behavior trước khi đề xuất production deployment.

## Phạm vi gói

- Giữ IPK và monitor ở phần tệp đính kèm riêng. HACS, Marketplace và ZIP tích hợp chỉ cài phần HA.
- Không đưa hồ sơ thử, cấu hình thật, dữ liệu ghép nối, bản sao lưu, nhật ký vận hành hay công cụ quản trị riêng vào Git hoặc tệp phát hành.
- Chỉ công bố sau khi kiểm tra tag, CI, kết quả TV, ghi chú phát hành và từng tệp tải xuống.
