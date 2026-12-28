"""Decode only on the HA executor; preserve the original compressed image."""

from io import BytesIO

from PIL import Image

MAX_BYTES = 8 * 1024 * 1024


def validate_image(raw):
    if not 0 < len(raw) <= MAX_BYTES:
        return False
    try:
        # Restrict plugins and dimensions before loading pixels. The monitor
        # checks container structure and strips metadata before persistence.
        for verify in (True, False):
            with Image.open(BytesIO(raw), formats=("JPEG", "PNG", "WEBP")) as image:
                if (image.width > 4096 or image.height > 4096 or image.width * image.height > 8847360
                        or getattr(image, "n_frames", 1) != 1):
                    return False
                if verify:
                    image.verify()
                else:
                    image.load()
    except (ValueError, OSError, SyntaxError, OverflowError, Image.DecompressionBombError):
        return False
    return True
