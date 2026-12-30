# TV Time Watch 1.3.4 · Tái tạo và xác minh gói Home Assistant

Chạy từ đúng Git root, Python 3.14, HA Core `2026.12.3`, `idna==3.20`, Ruff `0.17.8`, Node 24 và `sh` (Git for Windows có `dash`). Kiểm tra tương thích thêm trên Core `2026.10.4` bằng môi trường riêng có sẵn. Không cài đè môi trường production. Mọi dữ liệu thử, temp/cache và log phải nằm trong checkout; dùng `-B` và `PYTHONDONTWRITEBYTECODE=1`.

## Regression trước commit

```sh
git rev-parse --show-toplevel HEAD
git status --short
python -B -m ruff check --no-cache custom_components tests tools webos/test
node --test webos/test/*.test.cjs
python -B tests/flows.py
python -B tests/tv_state.py
python -B webos/test/ha_runtime.py
python -B webos/test/polling.py
python -B webos/test/offline.py
python -B webos/test/ha_pairing.py
python -B tests/package.py --check
python -B tests/candidate.py
```

`tests/package.py --check` chạy đủ các nhóm package/cài sạch với dữ liệu giả, chỉ tạo các gói webOS tham chiếu trong RAM. Không dùng builder candidate để xuất lại TV artifact. Kiểm tra browser: `preview.html` cho panel; `node webos/test/ui.cjs` cho flow tích hợp tại `127.0.0.1:17831`; `node tools/lock-preview.cjs` cho message ngắn/dài/120 ký tự, mọi reason/degraded/recovery, 720p/1080p và D-pad. Chỉ chạy một fixture dùng cổng đó mỗi lần. Không nhập PIN thật.

## Build HA-only sau commit/merge sạch

```sh
python -B tools/release.py
python -B tools/release.py --verify
python -B tests/package.py --ha-only
(cd "dist/1.3.4/$(git rev-parse HEAD)" && sha256sum -c SHA256SUMS)
```

- Ba file cuối trong `dist/1.3.4/<commit>/`: `tv-time-watch-1.3.4.zip`, `release-manifest.json`, `SHA256SUMS`. Builder từ chối working tree chưa commit hoặc output khác nội dung đã có. Giữ các artifact cũ; không ghi đè hay dùng lại version phát hành.
- ZIP có đúng **23 file** dưới `custom_components/tv_time_watch/`, gồm `cache.py`; không test/log/cert/key/ledger/evidence riêng. Kiểm tra CRC, đường dẫn, import trong thư mục cô lập, version 1.3.4 và từng byte so với source commit sau chuẩn hóa LF của builder. Manifest ghi cùng commit.
- Build phát hành **chỉ HA**, dùng hash tương thích webOS 1.3.0 đã công bố; không xuất IPK/Monitor, không thay TV runtime, PIN, pairing hay dữ liệu. Source lock UX được giữ để review nhưng không được coi là bộ TV phát hành mới.
- Soát toàn bộ staged diff và secret hygiene; live report có số liệu hộ gia đình giữ local, không stage. Chỉ stage source/test/docs/metadata đúng phạm vi. Không reset/clean, force push, rewrite lịch sử, xóa branch candidate hoặc di chuyển tag cũ.
- Đích hiện hành là `main` của `quangtienhn/tv-time-watch`; xác minh lại remote/main trước merge/push. Xem CI trên cùng commit. Workflow release chỉ tạo **draft** khi dispatch trên tag mới đã được duyệt; chuẩn bị ZIP không đồng nghĩa tự tạo tag hoặc công bố release. Không có bước triển khai thiết bị.
