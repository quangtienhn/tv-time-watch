"""Verify the actual unreleased candidate archives without deployment or Git writes."""
import json
import sys
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"tools"))
import candidate
import release
from archives import APP, SRC, TV, sha, sums
from package import members, unpack


def main():
    fingerprint, assets, monitor = candidate.build()
    assert (fingerprint, assets, monitor) == candidate.build()
    manifest = json.loads(assets["candidate-manifest.json"])
    assert manifest["candidate"] and manifest["published"] is False and manifest["policyCodeChanged"] is True
    assert manifest["contentSha256"] == fingerprint
    for name, meta in manifest["assets"].items():
        assert meta == {"bytes":len(assets[name]), "sha256":sha(assets[name])}
    assert assets["SHA256SUMS"] == sums({n:b for n,b in assets.items() if n != "SHA256SUMS"})
    with ZipFile(BytesIO(candidate.zipped(assets))) as outer:
        assert outer.testzip() is None
        assert {n:outer.read(n) for n in outer.namelist()} == assets
    with ZipFile(BytesIO(assets["tv-time-watch-ha-candidate.zip"])) as ha:
        assert set(ha.namelist()) == {release.PREFIX+n for n in release.RUNTIME}
        assert release.PREFIX+"cache.py" in ha.namelist()
        for name in ha.namelist():
            assert ha.read(name) == (ROOT/name).read_bytes()
    _, ui = members(assets["com.local.tvtimewatch_1.3.0-lock-ux-candidate_all.ipk"])
    for name in TV:
        assert ui[f"usr/palm/applications/{APP}/{name}"] == (ROOT/"webos/tv"/name).read_bytes()
    assert unpack(assets["tv-time-watch-monitor-candidate.tar.gz"]) == monitor
    assert manifest["inventorySha256"] == sha(monitor["SHA256SUMS"])
    assert manifest["startupSha256"] == sha(monitor["70-tv-time-watch.example"])
    assert manifest["inventorySha256"].encode() in monitor["70-tv-time-watch.example"]
    assert json.loads(monitor["src/installed-ui.json"]) == release.installed_files(assets["com.local.tvtimewatch_1.3.0-lock-ux-candidate_all.ipk"])
    for name in SRC:
        assert monitor["src/"+name] == (ROOT/"webos/src"/name).read_bytes()
    assert all("/data/" not in name and not name.endswith((".key", ".pem", ".log", ".dpapi")) for name in manifest["sourceFiles"])
    print("PASS candidate: reproducible ZIP, all hashes, HA cache inclusion, IPK/UI/monitor/hook inventories and no household data")


if __name__ == "__main__":
    main()
