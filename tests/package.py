"""Verify the GitHub repository, its manual HA ZIP, and their published file sets."""

import hashlib
import json
import re
import stat
import struct
import sys
from io import BytesIO
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import release


def contents(data):
    with ZipFile(BytesIO(data)) as z:
        assert z.testzip() is None
        names = z.namelist()
        assert len(names) == len({n.casefold() for n in names})
        for item in z.infolist():
            name = item.filename
            assert re.fullmatch(r"[a-zA-Z0-9_@./-]+", name) and not name.startswith("/")
            assert ".." not in name and stat.S_ISREG(item.external_attr >> 16)
            assert not {".local", ".test-data", ".git", ".storage", "dist", "__pycache__"}.intersection(PurePosixPath(name).parts)
            assert name in (".gitignore", "LICENSE") or name.endswith((".py", ".js", ".json", ".png", ".svg", ".md", ".html", ".yml")), name
        return {n:z.read(n) for n in names}


def keys(obj, prefix=""):
    if isinstance(obj, dict):
        return set().union(*(keys(v, prefix + "." + k) for k,v in obj.items()))
    assert isinstance(obj,str) and obj.strip()
    return {prefix}


def main():
    if not __debug__ or sys.argv[1:] not in ([], ["--check"]):
        raise SystemExit("usage: python -B tests/package.py [--check]")
    version, expected = release.build()
    assert (version,expected) == release.build()
    if sys.argv[1:]:
        actual = expected
    else:
        folder = ROOT/"dist"/version
        assert {p.name for p in folder.iterdir()} == set(expected)
        actual = {n:(folder/n).read_bytes() for n in expected}
        assert actual == expected
    checksums = {name:digest for digest,name in (line.split() for line in actual["SHA256SUMS"].decode().splitlines())}
    assert checksums == {n:hashlib.sha256(b).hexdigest() for n,b in actual.items() if n.endswith(".zip")}
    runtime = contents(actual[f"yguard-{version}.zip"])
    repo = contents(actual[f"yguard-{version}-repository.zip"])
    prefix = "custom_components/youtube_guard/"
    assert len(runtime)==15 and all(n.startswith(prefix) for n in runtime)
    assert {n:b for n,b in repo.items() if n.startswith("custom_components/")} == runtime
    assert {p.name for p in (ROOT/"custom_components").iterdir() if p.is_dir() and p.name != "__pycache__"} == {"youtube_guard"}
    tree = {p.relative_to(ROOT).as_posix() for p in (ROOT/prefix).rglob("*") if p.is_file() and "__pycache__" not in p.parts}
    assert tree == runtime.keys(), "unexpected file or missing runtime dependency"
    assert {"hacs.json", "README.md", "MIGRATION.md", "SECURITY.md", "TEST-REPORT.md", "RELEASE-CHECKLIST.md",
             "CHANGELOG.md", "YGUARD-CERTIFICATE-SETUP-REDESIGN-REPORT.md", "LICENSE",
             "artwork/icon.svg", "artwork/wordmark.svg", "tools/release.py",
            ".github/workflows/check.yml", ".github/workflows/release.yml"} <= repo.keys()
    for name, data in repo.items():
        if name.endswith(".md"):
            for target in re.findall(r"\]\(([^)]+)\)",data.decode()):
                assert target.startswith(("https://", "#")) or target.split("#")[0] in repo, target
    assert json.loads(repo["hacs.json"]) == {"name":"YGuard", "homeassistant":"2026.10.0"}
    manifest = json.loads(runtime[prefix+"manifest.json"])
    assert manifest["name"]=="YGuard" and manifest["domain"]=="youtube_guard"
    assert manifest["config_flow"] is True and manifest["single_config_entry"] is True
    assert manifest["iot_class"]=="local_polling" and manifest["requirements"]==[]
    assert manifest["categories"]==["media_entertainment.tv_streaming"]
    assert manifest["connectivity"]==["network"]
    assert manifest["dependencies"]==["frontend","http","panel_custom"]
    assert re.fullmatch(r"@[\w-]+",manifest["codeowners"][0])
    account = manifest["codeowners"][0][1:]
    url = f"https://github.com/{account}/yguard"
    assert manifest["documentation"] == url+"#readme" and manifest["issue_tracker"] == url+"/issues"
    assert url.encode() in repo["README.md"]
    workflow = repo[".github/workflows/release.yml"]
    assert b"--draft" in workflow and b"--verify-tag" in workflow
    assert all(path in workflow for path in (b"yguard-$VERSION.zip", b"yguard-$VERSION-repository.zip", b"SHA256SUMS"))
    assert keys(json.loads(runtime[prefix+"translations/en.json"])) == keys(json.loads(runtime[prefix+"translations/vi.json"]))
    for suffix, scale in (("",1),("@2x",2)):
        for name, width in (("icon",256),("logo",1028),("dark_logo",1028)):
            data = runtime[prefix+f"brand/{name}{suffix}.png"]
            assert struct.unpack(">II",data[16:24]) == (width*scale,256*scale)
            assert data[25]==6 and data[-8:-4]==b"IEND"
    js = runtime[prefix+"panel.js"]
    assert b'youtube-guard-panel' in js and b'"youtube_guard"' in js
    assert not any(p in js for p in (b"console.", b"localStorage", b"sessionStorage", b"fetch(", b"https://"))
    print(f"PASS: YGuard {version}, {len(runtime)} runtime files, {len(repo)} repository files, 2 checksums")


if __name__ == "__main__":
    main()
