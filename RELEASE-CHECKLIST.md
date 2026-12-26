# Checklist GitHub/HACS/Marketplace YGuard 1.1.0

## Trước khi tạo repository

- [ ] Chủ sở hữu xác nhận tên kho dự kiến `quangtienhn/yguard` (GitHub trả 404 khi đọc công khai; có thể là kho riêng).
- [ ] Xác nhận quyền công khai mã, tài liệu, thương hiệu và giấy phép. `LICENSE` giữ thông báo MIT của dự án gốc; xác nhận cách ghi tác giả cho bản tách trước khi phát hành.
- [ ] Chọn source branch/tag; không cherry-pick/merge thay đổi chưa duyệt trong project cha.
- [ ] Giữ nguyên `guard/src`, gói RC2, TV state, pair certs/keys, HA production config/backup, local runtime, `.storage`, secrets.
- [ ] Dùng `yguard-1.1.0-repository.zip` làm cây repo standalone. Kiểm tra sau giải nén có root `custom_components/youtube_guard`, `hacs.json`, README, tests và workflows.
- [ ] Xác thực `manifest.json`: domain, version, code owner, docs/issue URL đều trỏ repository đã tạo.
- [ ] Kiểm tra GitHub topic phù hợp (`home-assistant`, `hacs`, `custom-component`), mô tả rõ ràng; bật issues và private security advisories/disclosure process nếu hỗ trợ.

## CI và gói

- [ ] CI xanh với Home Assistant Core 2026.10.4, Python 3.14, test flow, package, syntax JS và lint.
- [ ] Xem full diff và test output; không để GitHub Action đính kèm secret/log/PII.
- [ ] `python -B tools/release.py --check` đạt; `python -B tests/package.py --check` đạt.
- [ ] Local `python -B tools/release.py` tạo đúng file `dist/1.1.0/yguard-1.1.0.zip`, `yguard-1.1.0-repository.zip`, `SHA256SUMS`.
- [ ] So hash với `SHA256SUMS`; giải nén thử cả ZIP và xem từng đường dẫn.
- [ ] Xác nhận manual ZIP có đúng 14 runtime files và không có file pair.
- [ ] Không tạo tag/release cho tới khi owner chấp thuận.

## Tạo Release bằng người có thẩm quyền

- [ ] Merge source reviewed vào default branch của repository standalone.
- [ ] Tạo annotated tag `v1.1.0` trên commit đã test. Workflow chạy kiểm tra, so thẻ với manifest và chỉ tạo bản nháp (`--draft`).
- [ ] Review GitHub Actions run và release notes trước khi công bố.
- [ ] Publish assets `yguard-1.1.0.zip`, `yguard-1.1.0-repository.zip`, `SHA256SUMS`.
- [ ] Kiểm tra đường tải, SHA-256 và `hacs.json`. HACS đọc cây nguồn của thẻ/nhánh, không dùng chế độ `zip_release`. Xem [quy định cấu trúc](https://www.hacs.xyz/docs/publish/integration/) và [yêu cầu chung](https://www.hacs.xyz/docs/publish/start/).
- [ ] Trên HA lab sạch, add repo trong Marketplace (2026.11+) hoặc HACS (trước 2026.11), cài integration rồi xác nhận **Add Integration → YGuard**.

## Nghiệm thu cài đặt sau phát hành

- [ ] Chỉ dùng pair staging mới/có phép; không dùng production pair cho lab.
- [ ] Test Add Integration với chứng chỉ đúng, sai CA, offline, timeout và member account.
- [ ] Test sidebar ẩn/hiện qua reload Core; member không thấy panel; admin vẫn mở direct path.
- [ ] So sánh UI sáng/tối ở desktop và mobile, đọc kiểm tra keyboard/focus.
- [ ] Xác minh extension update giữ nguyên pair, YAML migration không tạo entry trùng và không ghi đè file.
- [ ] Xem log HA, backup, uninstall behavior trước khi đề xuất production deployment.

## Điều không nằm trong release này

- Không gửi IPK, monitor archive, boot hook hay lệnh provisioning TV.
- Không đẩy Git, tạo repo, tag, GitHub Release, Marketplace listing hoặc HACS publish tự động từ phiên làm việc này.
- Không dùng tên repo giả như đã publish. Cập nhật trạng thái README sau khi owner đã xác nhận.
