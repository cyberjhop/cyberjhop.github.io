"""Regenerate the WebP grid thumbnails in projects/thumbs/ (mirrors the original folder layout).

Run from the repo root after adding or changing images:  python tools/make-thumbs.py
Needs Pillow with WebP support. The site falls back to the original image if a thumbnail is missing.
"""
import os
from PIL import Image

ROOTS = ["projects/graphic", "projects/landing-page", "projects/web_development_sessions"]
SKIP_SUFFIX = ("-preview.jpg",)  # already-small homepage previews

count = 0
for root in ROOTS:
    for dirpath, _, files in os.walk(root):
        for name in files:
            if not name.lower().endswith((".png", ".jpg", ".jpeg")) or name.endswith(SKIP_SUFFIX):
                continue
            src = os.path.join(dirpath, name).replace("\\", "/")
            out = "projects/thumbs/" + os.path.splitext(src[len("projects/"):])[0] + ".webp"
            os.makedirs(os.path.dirname(out), exist_ok=True)
            im = Image.open(src)
            has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
            im = im.convert("RGBA" if has_alpha else "RGB")
            im.thumbnail((800, 1000), Image.LANCZOS)
            im.save(out, "WEBP", quality=78, method=6)
            count += 1
print(f"wrote {count} thumbnails")
