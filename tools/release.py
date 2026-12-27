"""Build the manual install and standalone GitHub source ZIPs locally, without Git."""

import ast
import hashlib
import json
import re
import sys
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
COMPONENT = "custom_components/youtube_guard/"
RUNTIME = (
    "__init__.py", "client.py", "config_flow.py", "const.py", "manifest.json", "pairing.py", "panel.js",
    "translations/en.json", "translations/vi.json",
    "brand/icon.png", "brand/icon@2x.png", "brand/logo.png", "brand/logo@2x.png",
    "brand/dark_logo.png", "brand/dark_logo@2x.png",
)
SOURCE = (
    ".gitignore", "LICENSE", "hacs.json", "README.md", "MIGRATION.md", "CHANGELOG.md", "SECURITY.md",
    "TEST-REPORT.md", "YGUARD-CERTIFICATE-SETUP-REDESIGN-REPORT.md", "RELEASE-CHECKLIST.md",
    "artwork/icon.svg", "artwork/wordmark.svg",
    "preview.html", "tests/panel.js", "tests/core.py", "tests/flows.py", "tests/package.py",
    "tools/brand.py", "tools/release.py",
    ".github/workflows/check.yml", ".github/workflows/release.yml",
)


def require(condition, label):
    if not condition:
        raise ValueError(label)


def read_file(name):
    path = ROOT / name
    require(path.is_file() and path.resolve() == path and path.stat().st_nlink == 1, name)
    data = path.read_bytes()
    if name.endswith(".png"):
        require(data.startswith(b"\x89PNG\r\n\x1a\n"), name)
        return data
    data = data.replace(b"\r\n", b"\n")
    text = data.decode("utf-8")
    require("\0" not in text and not re.search(
        r"-----BEGIN [A-Z ]+-----|(?:gh[pousr]_|github_pat_)[a-z0-9_]{20,}|"
        r"\b(?:pin|digest|salt|password|token)[\"']?\s*[:=]\s*[\"'][a-z0-9_+/=-]{6,}[\"']|"
        r"[\"'][0-9]{6}[\"']|[a-z]:\\(?:users|workspace)\\", text, flags=re.IGNORECASE
    ), f"review sensitive content: {name}")
    if name.endswith(".py"):
        ast.parse(text, filename=name)
    if name.endswith(".json"):
        json.loads(text)
    return data


def archive(files):
    buf = BytesIO()
    with ZipFile(buf, "w", compression=ZIP_STORED) as z:
        for name, data in sorted(files.items()):
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, data)
    return buf.getvalue()


def build():
    runtime = {COMPONENT + name: read_file(COMPONENT + name) for name in RUNTIME}
    source = {**runtime, **{name: read_file(name) for name in SOURCE}}
    manifest = json.loads(runtime[COMPONENT + "manifest.json"])
    version = manifest["version"]
    require(re.fullmatch(r"\d+\.\d+\.\d+", version), "version")
    require(f'VERSION = "{version}"'.encode() in runtime[COMPONENT + "const.py"], "panel version")
    require(version.encode() in source["CHANGELOG.md"], "release notes")
    files = {
        f"yguard-{version}.zip": archive(runtime),
        f"yguard-{version}-repository.zip": archive(source),
    }
    files["SHA256SUMS"] = "".join(
        f"{hashlib.sha256(data).hexdigest()}  {name}\n" for name, data in sorted(files.items())
    ).encode("ascii")
    return version, files


def main():
    args = sys.argv[1:]
    require(args in ([], ["--verify"], ["--check"]), "usage: release.py [--check | --verify]")
    version, files = build()
    require((version, files) == build(), "reproducibility")
    out = ROOT / "dist" / version
    require(out.resolve() == out, "unexpected output directory")
    if args != ["--check"]:
        if not args:
            out.mkdir(parents=True, exist_ok=True)
        for name, data in files.items():
            path = out / name
            require(path.resolve() == path, name)
            if not args and not path.exists():
                with path.open("xb") as f:
                    f.write(data)
            require(path.read_bytes() == data, f"different existing artifact; preserve and version separately: {name}")
    for name, data in sorted(files.items()):
        print(name, len(data), "bytes")
    print(files["SHA256SUMS"].decode("ascii"), end="")


if __name__ == "__main__":
    main()
