#!/usr/bin/env python3
"""Copy the committed front-page image to /output/entry.png.

The image sums up world news of Thursday 3 December 2026. Copying a
committed image is deterministic and needs no network access.
"""
import os
import shutil

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "entry.png")
DST_DIR = "/output"
DST = os.path.join(DST_DIR, "entry.png")


def main():
    with open(SRC, "rb") as fh:
        header = fh.read(8)
    if header != b"\x89PNG\r\n\x1a\n":
        raise SystemExit("entry.png is not a PNG file")
    if os.path.getsize(SRC) > 1024 * 1024:
        raise SystemExit("entry.png exceeds the 1 MiB limit")
    os.makedirs(DST_DIR, exist_ok=True)
    shutil.copyfile(SRC, DST)
    print(f"wrote {DST} ({os.path.getsize(DST)} bytes)")


if __name__ == "__main__":
    main()
