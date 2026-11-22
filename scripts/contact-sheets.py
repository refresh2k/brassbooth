#!/usr/bin/env python3
"""Build contact sheets: each finished PNG composited over BOTH a dark
and a light background, plus the raw frame thumbnail for comparison.

Output: scripts/contact-dark.png, scripts/contact-light.png
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "scripts" / "remedy-raw"
FINISHED = ROOT / "public" / "assets" / "remedies"

CRYSTALS = [
    "amethyst", "rose-quartz", "clear-quartz", "black-tourmaline",
    "citrine", "tigers-eye", "lapis-lazuli", "moonstone",
    "selenite", "hematite", "carnelian", "green-aventurine",
]
HERBS = [
    "sage", "lavender", "chamomile", "rosemary",
    "mint", "mugwort", "lemon-balm", "rose",
]

CELL = 300
COLS = 4


def raw_for(id: str) -> Path:
    for ext in ("png", "jpg", "jpeg"):
        p = RAW / f"{id}.{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(id)


def sheet(ids, bg, label_bg, out_path):
    rows = (len(ids) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * CELL, rows * CELL), bg)
    d = ImageDraw.Draw(sheet)
    for i, id in enumerate(ids):
        im = Image.open(FINISHED / f"{id}.png").convert("RGBA")
        im.thumbnail((CELL - 40, CELL - 60), Image.LANCZOS)
        x = (i % COLS) * CELL + (CELL - im.size[0]) // 2
        y = (i // COLS) * CELL + 30
        sheet.paste(im, (x, y), im)
        d.text(((i % COLS) * CELL + 8, (i // COLS) * CELL + 8), id, fill=label_bg)
    sheet.save(out_path)
    print(f"{out_path.name}: {sheet.size}")


def raw_sheet(ids, out_path):
    rows = (len(ids) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * CELL, rows * CELL), (240, 240, 240))
    d = ImageDraw.Draw(sheet)
    for i, id in enumerate(ids):
        im = Image.open(raw_for(id)).convert("RGB")
        im.thumbnail((CELL - 40, CELL - 60), Image.LANCZOS)
        x = (i % COLS) * CELL + (CELL - im.size[0]) // 2
        y = (i // COLS) * CELL + 30
        sheet.paste(im, (x, y))
        d.text(((i % COLS) * CELL + 8, (i // COLS) * CELL + 8), id, fill=(0, 0, 0))
    sheet.save(out_path)
    print(f"{out_path.name}: {sheet.size}")


sheet(CRYSTALS, (24, 18, 32), (255, 255, 255), ROOT / "scripts" / "contact-crystals-dark.png")
sheet(CRYSTALS, (242, 235, 222), (0, 0, 0), ROOT / "scripts" / "contact-crystals-light.png")
sheet(HERBS, (24, 18, 32), (255, 255, 255), ROOT / "scripts" / "contact-herbs-dark.png")
sheet(HERBS, (242, 235, 222), (0, 0, 0), ROOT / "scripts" / "contact-herbs-light.png")
raw_sheet(CRYSTALS + HERBS, ROOT / "scripts" / "contact-raw.png")
