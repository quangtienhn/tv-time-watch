# TV Time Watch 1.3.7 · HA-only

1.3.7 chỉ thay đổi ZIP HA; Monitor vẫn 1.3.5, App vẫn 1.3.0. Dùng bộ kiểm thử và builder bên dưới.

# TV Time Watch 1.3.6 · Candidate HA-only

1.3.6 chỉ thay đổi ZIP HA; Monitor vẫn 1.3.5, App vẫn 1.3.0. Chạy builder chính thức từ commit sạch theo mục Build bên dưới.

# TV Time Watch 1.3.5 · Tái tạo và xác minh hai component

Full regression chạy hai Core 2026.10.4/2026.12.3: flow, tv_state, ha_runtime, polling, offline, pairing, package --check, candidate inventory; Node gồm rest.test.cjs, panel/UI/lock layout, static và Gitleaks. Không live validation. Builder chỉ chạy clean commit; giữ artifact cũ. `python -B tools/release.py`, `--verify`, `tests/package.py --ha-only` kiểm tra gói HA và Monitor riêng, không deploy.

Output `dist/1.3.5/<commit>/`: HA ZIP đúng 23 runtime file, Monitor 1.3.5 tar, pinned hook, manifest và checksum (5 asset). Monitor inventory dùng **App chính thức 1.3.0**, không dùng local UI candidate. Tải artifact CI Linux so byte Windows, rồi public download verification sau publish. Không tự dùng các bước thiết bị trong tài liệu nâng cấp.

## Môi trường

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

## Build HA và Monitor từ commit sạch

```sh
git cat-file -e 'refs/tags/v1.3.0^{commit}'
python -B tools/release.py
python -B tools/release.py --verify
python -B tests/package.py --ha-only
python -B tests/monitor_artifact.py
(cd "dist/1.3.5/$(git rev-parse HEAD)" && sha256sum -c SHA256SUMS)
```

- Đối chiếu cả 5 tệp với artifact CI của cùng SHA. Kiểm tra `commit`, `tag`, `webOS.monitorVersion`, `monitorAsset`, `startupAsset`, `appRelease` và `assets`. Builder từ chối cây chưa commit hoặc output khác nội dung đã có. Giữ các artifact cũ.
- `--ha-only` kiểm tra cả hai thành phần phát hành và bỏ bước tạo IPK thử. ZIP chứa **23 file** dưới `custom_components/tv_time_watch/`; kiểm tra CRC, đường dẫn, import cô lập, version 1.3.5 và từng byte khi đóng gói. Manifest ghi cùng commit.
- Tar Monitor **26 file**: 21 file nguồn từ commit phát hành, `src/installed-ui.json` và `UI.SHA256SUMS` theo App chính thức 1.3.0, `VERSION`, `SHA256SUMS`, `70-tv-time-watch.example`. Không xuất IPK. `tests/monitor_artifact.py` dùng runtime giải từ tar và test gốc từ commit: rest 17, lifecycle 10, schedule 23, không skip. Lưu TAP dưới `.test-data/`.
- Soát toàn bộ staged diff và secret hygiene; live report có số liệu hộ gia đình giữ local, không stage. Chỉ stage source/test/docs/metadata đúng phạm vi. Không reset/clean, force push, rewrite lịch sử, xóa branch candidate hoặc di chuyển tag cũ.
- Chạy `check.yml` trên branch phát hành. Xác nhận CI và 5 tệp khớp Windows trước khi tạo tag tại cùng SHA. Workflow `release.yml` chỉ tạo **draft** khi dispatch trên tag mới đã duyệt. Kiểm tra lại SHA của tag và toàn bộ tệp draft trước khi công bố; tải lại và so từng byte sau công bố. Không có bước triển khai thiết bị.
