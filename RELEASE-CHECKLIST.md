# TV Time Watch 1.2.0 · Tái tạo và xác minh gói

Chạy từ thư mục gốc **bản clone Git sạch**, Python 3.14, HA Core `2026.12.3`, `idna==3.20`, Ruff `0.17.8`, Node 24, `sh` và `flock` (hoặc Git for Windows). Xem phiên bản trong [.github/workflows/check.yml](.github/workflows/check.yml). Mọi bài kiểm tra thiết bị bên dưới dùng dữ liệu giả và thư mục riêng.

```sh
git rev-parse HEAD
git status --short
python -B -m ruff check --no-cache custom_components tests tools webos/test
node --test webos/test/*.test.cjs
python -B tests/flows.py
python -B webos/test/ha_runtime.py
python -B webos/test/ha_pairing.py
python -B tools/release.py
python -B tools/release.py --verify
python -B tests/package.py
(cd "dist/1.2.0/$(git rev-parse HEAD)" && sha256sum -c SHA256SUMS)
```

- `--check` trên `tools/release.py` và `tests/package.py` chỉ kiểm tra trong bộ nhớ hoặc thư mục thử. Không dùng nó thay cho kiểm tra tệp cuối. Gói xuất vào `dist/1.2.0/<commit>/`. Công cụ dừng khi có thay đổi chưa commit, đường dẫn bất thường hoặc có tệp xuất khác nội dung. Gzip dùng khối DEFLATE không nén để giữ nguyên từng byte qua các bản zlib. Đối chiếu đủ 12 SHA-256 với kết quả CI trên cùng commit.
- ZIP HA chỉ chứa `custom_components/tv_time_watch/`. IPK và tar dùng danh sách tệp riêng; `installed-ui.json` lấy từ IPK thực, hook ghim SHA-256 manifest của monitor. Không đóng gói dữ liệu, thư mục kiểm thử, thiết lập Git hoặc bản cài trước.
- Kiểm tra `preview.html` và `node webos/test/ui.cjs` với trình duyệt trên máy thử. Bộ thứ hai chỉ nghe trên `127.0.0.1:17831`, tự dừng sau 10 phút. Không dùng PIN thật.
- Soát diff, quét bí mật cả Git và tệp đã giải nén, kiểm tra liên kết, giữ `v1.1.2`. Kiểm tra kết quả CI trước khi đưa commit đã duyệt lên `main`. Chỉ tạo tag khi chưa có tag/release trùng tên. Không di chuyển tag đã công bố.
- Trên tag đã kiểm tra, workflow [tạo bản nháp](.github/workflows/release.yml) có thể chạy thủ công. Nếu đã tạo nháp bằng GitHub CLI thì không chạy lại. So sánh digest của 12 tệp, xác minh commit và nội dung ghi chú trước khi công bố. Sau công bố tải lại từng URL và so checksum. Không có bước triển khai thiết bị.
