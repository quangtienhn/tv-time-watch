# TV Time Watch 1.3.1 · Tái tạo và xác minh gói Home Assistant

Chạy từ thư mục gốc **bản clone Git sạch**, Python 3.14, HA Core `2026.12.3`, `idna==3.20`, Ruff `0.17.8`, Node 24, `sh` và `flock` (hoặc Git for Windows). Xem phiên bản trong [.github/workflows/check.yml](.github/workflows/check.yml). Mọi bài kiểm tra thiết bị bên dưới dùng dữ liệu giả và thư mục riêng.

```sh
git rev-parse HEAD
git status --short
python -B -m ruff check --no-cache custom_components tests tools webos/test
node --test webos/test/*.test.cjs
python -B tests/flows.py
python -B webos/test/ha_runtime.py
python -B webos/test/polling.py
python -B webos/test/ha_pairing.py
python -B tools/release.py
python -B tools/release.py --verify
python -B tests/package.py
(cd "dist/1.3.1/$(git rev-parse HEAD)" && sha256sum -c SHA256SUMS)
```

- `--check` trên `tools/release.py` và `tests/package.py` chỉ kiểm tra trong bộ nhớ hoặc thư mục thử. Kiểm tra lại ba tệp cuối trong `dist/1.3.1/<commit>/`: `tv-time-watch-1.3.1.zip`, `release-manifest.json`, `SHA256SUMS`. Công cụ dừng khi có thay đổi chưa commit, đường dẫn bất thường hoặc có tệp xuất khác nội dung.
- ZIP HA chỉ chứa `custom_components/tv_time_watch/`. Đối chiếu 22 tệp với commit đã chọn. Bài thử dựng lại IPK và monitor trong bộ nhớ và đối chiếu SHA-256 với hai tệp đã công bố ở v1.3.0. Không đính kèm gói TV vào bản cập nhật HA.
- Kiểm tra `preview.html` và `node webos/test/ui.cjs` với trình duyệt trên máy thử. Bộ thứ hai chỉ nghe trên `127.0.0.1:17831`, tự dừng sau 10 phút. Không dùng PIN thật.
- Soát diff, quét bí mật cả Git và tệp đã giải nén, kiểm tra liên kết, giữ `v1.1.2`. Kiểm tra kết quả CI trước khi đưa commit đã duyệt lên `main`. Chỉ tạo tag khi chưa có tag/release trùng tên. Không di chuyển tag đã công bố.
- Giữ nguyên v1.2.0 và v1.3.0. Trên tag đã kiểm tra, workflow [tạo bản nháp](.github/workflows/release.yml) có thể chạy thủ công. Đối chiếu cả ba tệp với CI trên cùng commit `main`, xác minh tag và ghi chú trước khi công bố. Sau công bố tải lại từng URL và so checksum. Không có bước triển khai thiết bị.
