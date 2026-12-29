"""Rasterize the original vector symbol and wordmark. No system fonts or network."""

import sys
from io import BytesIO
from pathlib import Path

import resvg_py
from PIL import Image

root = Path(__file__).resolve().parents[1]
art = root / "artwork"
out = root / "custom_components/tv_time_watch/brand"
icon = (art / "icon.svg").read_text(encoding="utf-8")
wordmark = (art / "wordmark.svg").read_text(encoding="utf-8")
logo = wordmark.replace('<g id="symbol"/>', icon.split(">", 1)[1].split("</svg>")[0])
sources = {"icon": icon, "dark_icon": icon.replace("#076863", "#087973"),
           "logo": logo, "dark_logo": logo.replace("#18363D", "#E2F6F5")}
out.mkdir(exist_ok=True)
for name, source in sources.items():
    for suffix, zoom in [("", 2), ("@2x", 4)]:
        raw = resvg_py.svg_to_bytes(svg_string=source, zoom=zoom, skip_system_fonts=True)
        pic = Image.open(BytesIO(raw)).convert("RGBA")
        data = BytesIO()
        pic.save(data, format="PNG", optimize=True)
        file = out / f"{name}{suffix}.png"
        if "--verify" in sys.argv:
            assert data.getvalue() == file.read_bytes(), file.name
        else:
            file.write_bytes(data.getvalue())
        print(file.name, pic.size, len(data.getvalue()))
