"""Build an explicitly unreleased worktree candidate, without Git writes or deployment.

Published version numbers stay unchanged. Only this candidate's complete content
fingerprint identifies it; it must not be uploaded as an existing official release.
"""

import argparse
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import release
from archives import SRC, TV, archive, as_json, check, read, sha, sums

ROOT = Path(__file__).resolve().parents[1]


def zipped(files):
    data = BytesIO()
    with ZipFile(data, "w", compression=ZIP_STORED) as z:
        for name, raw in sorted(files.items()):
            check(not name.startswith("/") and ".." not in Path(name).parts and "\\" not in name, "archive path")
            info = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, raw)
    return data.getvalue()


def build():
    sources = {release.PREFIX+n:b for n,b in read(ROOT/release.PREFIX, release.RUNTIME).items()}
    sources.update({"webos/tv/"+n:b for n,b in read(ROOT/"webos/tv", TV).items()})
    sources.update({"webos/src/"+n:b for n,b in read(ROOT/"webos/src", SRC).items()})
    sources.update({"webos/70-tv-time-watch.sh": (ROOT/"webos/70-tv-time-watch.sh").read_bytes()})
    # Include review/rebuild inputs, never work directories or live evidence.
    extra = [ROOT/"preview.html", ROOT/".github/workflows/check.yml"]
    for folder in ("tools", "tests", "webos/test"):
        extra.extend(p for p in (ROOT/folder).iterdir() if p.is_file() and p.suffix in (".py", ".cjs", ".js"))
    for file in extra:
        sources[file.relative_to(ROOT).as_posix()] = file.read_bytes().replace(b"\r\n", b"\n")
    fingerprint = sha(sums(sources))
    package, monitor = release.webos_reference()
    assets = {
        "tv-time-watch-ha-candidate.zip": release.ha_zip(),
        "com.local.tvtimewatch_1.3.0-lock-ux-candidate_all.ipk": package,
        "tv-time-watch-monitor-candidate.tar.gz": archive(monitor),
        "tv-time-watch-candidate-source.zip": zipped(sources),
    }
    manifest = {
        "name":"TV Time Watch local candidate", "candidate":True, "published":False,
        "baseCommit":release.git("rev-parse", "HEAD"), "branch":release.git("branch", "--show-current"),
        "contentSha256":fingerprint, "versions":{"ha":release.VERSION, "webos":release.TV_VERSION, "monitor":release.MONITOR_VERSION},
        "policyCodeChanged":True, "stateSchema":2, "protocol":3,
        "haProductionDeployment":"not authorized; explicit confirmation required",
        "webOSUpdate":"UI plus matching integrity metadata/hook; no data reset, init or pairing",
        "startupSha256":sha(monitor["70-tv-time-watch.example"]),
        "inventorySha256":sha(monitor["SHA256SUMS"]),
        "uiInventorySha256":sha(monitor["UI.SHA256SUMS"]),
        "sourceFiles":{n:sha(b) for n,b in sorted(sources.items())},
        "assets":{n:{"bytes":len(b), "sha256":sha(b)} for n,b in assets.items()},
    }
    assets["candidate-manifest.json"] = as_json(manifest)
    assets["README.txt"] = (
        f"UNRELEASED LOCAL CANDIDATE - NOT AN OFFICIAL {release.VERSION} / {release.TV_VERSION} RELEASE\n".encode()
        +
        b"Runtime version numbers are unchanged; identify this build by contentSha256 in candidate-manifest.json.\n"
        b"HA: extract tv-time-watch-ha-candidate.zip under /config only after owner confirms deployment.\n"
        b"Do not init/reset usage, PIN or pairing. Actions are not queued offline.\n"
        b"Lost config write ACK stays unknown; read and explicitly resolve it in the admin panel.\n"
        b"TV: the IPK requires the matching installed-ui.json, UI.SHA256SUMS, SHA256SUMS and pinned startup hook.\n"
        b"Do not install the IPK alone: the old integrity inventory would reject it on the next boot.\n"
        b"Monitor rest lifecycle sources changed; this local candidate UI is NOT the published TV App. Keep data/ and paired HA profile.\n"
        b"The monitor tar is matching code/metadata, NOT household data and NOT an automatic installer.\n"
        b"Back up existing code/inventory/hook before a supervised update. Never restore an old ledger over live usage.\n"
        b"Source ZIP contains runtime/build/test inputs; private live evidence stays in the local repository.\n"
    )
    assets["SHA256SUMS"] = sums(assets)
    return fingerprint, assets, monitor


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    fingerprint, assets, _ = build()
    check((fingerprint, assets) == build()[:2], "non-reproducible candidate")
    folder = ROOT/"dist/candidates"/fingerprint[:16]
    outer = ROOT/"dist/candidates"/("tv-time-watch-candidate-"+fingerprint[:16]+".zip")
    expected = {**{folder/n:b for n,b in assets.items()}, outer:zipped(assets)}
    if not args.verify:
        folder.mkdir(parents=True, exist_ok=True)
    for file, raw in expected.items():
        if not args.verify and not file.exists():
            with file.open("xb") as output:
                output.write(raw)
        check(file.read_bytes() == raw, "candidate differs: "+file.name)
    print(json.dumps({"folder":str(folder), "zip":str(outer), "sha256":sha(expected[outer]),
                      "contentSha256":fingerprint, "assets":{n:sha(b) for n,b in assets.items()}}, indent=2))


if __name__ == "__main__":
    main()
