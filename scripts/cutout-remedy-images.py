#!/usr/bin/env python3
"""Step-3 transparent finish for remedy images.

Cuts out each raw model frame with rembg (u2net segmentation — genuine
alpha, never faked), trims to the subject bbox with padding, resizes to
<=800px on the long edge, and saves public/assets/remedies/<id>.png.

Usage:
  scripts/rembg-venv/bin/python scripts/cutout-remedy-images.py [--only <id>[,<id>...]] [--model <name>]

--model selects the rembg model (default u2net); per-id overrides for
risk cases (clear quartz, pale herbs) can be re-cut with u2net_human_seg
no — instead use isnet-general-use via --model isnet-general-use.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "scripts" / "remedy-raw"
FINISHED = ROOT / "public" / "assets" / "remedies"
LONG_EDGE = 800
PAD_FRAC = 0.04

IDS = [
    "amethyst", "rose-quartz", "clear-quartz", "black-tourmaline",
    "citrine", "tigers-eye", "lapis-lazuli", "moonstone",
    "selenite", "hematite", "carnelian", "green-aventurine",
    "sage", "lavender", "chamomile", "rosemary",
    "mint", "mugwort", "lemon-balm", "rose",
]


def raw_for(id: str) -> Path:
    for ext in ("png", "jpg", "jpeg"):
        p = RAW / f"{id}.{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"no raw frame for {id} in {RAW}")


def cutout(src: Path, model_name: str):
    from PIL import Image
    from rembg import new_session, remove

    session = new_session(model_name)
    im = Image.open(src).convert("RGB")
    cut = remove(im, session=session)
    if cut.mode != "RGBA":
        cut = cut.convert("RGBA")
    # Trim to subject bbox + padding so the specimen fills the frame.
    alpha = cut.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        w, h = cut.size
        pad = int(max(w, h) * PAD_FRAC)
        l = max(0, bbox[0] - pad)
        u = max(0, bbox[1] - pad)
        r = min(w, bbox[2] + pad)
        b = min(h, bbox[3] + pad)
        cut = cut.crop((l, u, r, b))
    # Resize to web-sane size.
    w, h = cut.size
    long_edge = max(w, h)
    if long_edge > LONG_EDGE:
        scale = LONG_EDGE / long_edge
        cut = cut.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    return cut


def main(argv: list[str]) -> int:
    only = None
    model_name = "u2net"
    i = 1
    while i < len(argv):
        if argv[i] == "--only" and i + 1 < len(argv):
            i += 1
            only = argv[i].split(",")
        elif argv[i] == "--model" and i + 1 < len(argv):
            i += 1
            model_name = argv[i]
        else:
            print(__doc__)
            return 2
        i += 1
    ids = [x for x in IDS if only is None or x in only]
    if only:
        unknown = [x for x in only if x not in IDS]
        if unknown:
            print(f"unknown id(s): {', '.join(unknown)}")
            return 2
    FINISHED.mkdir(parents=True, exist_ok=True)
    from rembg import new_session  # noqa: F401  (fail fast on import)

    ok, failed = [], []
    for id in ids:
        try:
            cut = cutout(raw_for(id), model_name)
            out = FINISHED / f"{id}.png"
            cut.save(out, optimize=True)
            print(f"{id}: {cut.size[0]}x{cut.size[1]} {out.stat().st_size} bytes [{model_name}]")
            ok.append(id)
        except Exception as e:  # noqa: BLE001
            print(f"{id}: FAILED ({e})")
            failed.append(id)
    print(f"done. cut={len(ok)} failed={len(failed)}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
