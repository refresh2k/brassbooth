#!/usr/bin/env python3
"""Step-3 verification for finished remedy PNGs.

Usage:
  python3 scripts/verify-remedy-images.py --check <id>   # exit 0 iff finished PNG passes
  python3 scripts/verify-remedy-images.py --all          # check all 20, print table

A finished PNG passes when it exists at public/assets/remedies/<id>.png,
is <=800px on the long edge, and carries a genuine alpha channel with
both translucent background pixels and opaque subject pixels.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FINISHED = ROOT / "public" / "assets" / "remedies"

IDS = [
    "amethyst", "rose-quartz", "clear-quartz", "black-tourmaline",
    "citrine", "tigers-eye", "lapis-lazuli", "moonstone",
    "selenite", "hematite", "carnelian", "green-aventurine",
    "sage", "lavender", "chamomile", "rosemary",
    "mint", "mugwort", "lemon-balm", "rose",
]


def check(id: str):
    from PIL import Image

    p = FINISHED / f"{id}.png"
    if not p.exists():
        return False, "missing"
    try:
        im = Image.open(p)
    except Exception as e:  # noqa: BLE001
        return False, f"unreadable: {e}"
    if max(im.size) > 800:
        return False, f"too big: {im.size}"
    if im.mode not in ("RGBA", "LA"):
        return False, f"no alpha (mode {im.mode})"
    alpha = im.convert("RGBA").getchannel("A")
    hist = alpha.histogram()
    clear = sum(hist[:8])      # fully/near-transparent px
    solid = sum(hist[248:])    # fully/near-opaque px
    total = im.size[0] * im.size[1]
    if clear < total * 0.01:
        return False, "no transparent background pixels"
    if solid < total * 0.01:
        return False, "no opaque subject pixels"
    return True, f"{im.size[0]}x{im.size[1]} bg={clear/total:.0%} solid={solid/total:.0%}"


def main(argv: list[str]) -> int:
    if len(argv) == 3 and argv[1] == "--check":
        ok, detail = check(argv[2])
        print(f"{argv[2]}: {'PASS' if ok else 'FAIL'} ({detail})")
        return 0 if ok else 1
    if len(argv) == 2 and argv[1] == "--all":
        bad = 0
        for id in IDS:
            ok, detail = check(id)
            if not ok:
                bad += 1
            print(f"{id}: {'PASS' if ok else 'FAIL'} ({detail})")
        return 0 if bad == 0 else 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
