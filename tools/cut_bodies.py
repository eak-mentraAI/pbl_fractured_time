#!/usr/bin/env python3
"""Cut the 9 single-figure body pictures out of their flat cream background.

How it works, for each art/characters/<id>_body.png:
  1. Guess the background colour from the median of the picture's border pixels.
  2. Mark every pixel close to that colour (within --tolerance, RGB distance).
  3. Keep only the marked pixels that touch the picture's edge (edge flood-fill),
     so cream-coloured parts *inside* the figure are not removed.
     Exception: enclosed gaps that are almost exactly the background colour
     (--hole-tolerance) are removed too if they are large (between legs) or
     sit close to the outline (pockets between curls of hair).
  4. Soften the outline with a 2 px feather.

Writes art/cutouts/<same name>.png (RGBA) and a review sheet
docs/generated/cutouts_contact_sheet.png showing each cut-out on a dark and a
light background.

The source pictures are only read, never changed. A person must look at every
cut-out and approve it before it is committed (TECH_SPEC section 12).

Usage:  python3 tools/cut_bodies.py [--tolerance 30] [--hole-tolerance 12] [--feather 2]
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art" / "characters"
OUT = ROOT / "art" / "cutouts"
SHEET = ROOT / "docs" / "generated" / "cutouts_contact_sheet.png"

HOLE_MIN_AREA = 1500  # pixels: an enclosed gap this big is removed anywhere
POCKET_MIN_AREA = 40  # pixels: smaller gaps are removed only near the outline
POCKET_REACH = 40  # pixels: how close to the outline "near" means

BODIES = [
    "r02_rowan_body",
    "m02_morgan_body",
    "e02_ellis_body",
    "c01_jonah_body",
    "c03_josefa_body",
    "c05_tomas_body",
    "c07_will_body",
    "c09_reed_body",
    "c11_ortiz_body",
]


def cut(path: Path, tolerance: float, hole_tolerance: float, feather: int) -> Image.Image:
    img = Image.open(path).convert("RGB")
    rgb = np.asarray(img).astype(np.int16)

    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(border, axis=0)

    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    near_bg = dist <= tolerance

    # Edge flood-fill: keep only background-coloured regions touching the edge.
    labels, _ = ndimage.label(near_bg)
    edge_labels = np.unique(
        np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    )
    edge_labels = edge_labels[edge_labels != 0]
    background = np.isin(labels, edge_labels)

    # Gaps the edge fill cannot reach: remove them only if they are almost
    # exactly the background colour AND either large (between legs, under an
    # arm) or small pockets close to the outline (between curls of hair).
    # Cream-coloured clothing deep inside the figure is left alone.
    enclosed = (dist <= hole_tolerance) & ~background
    near_outline = ndimage.binary_dilation(background, iterations=POCKET_REACH)
    lab, n = ndimage.label(enclosed)
    if n:
        idx = np.arange(1, n + 1)
        sizes = ndimage.sum(enclosed, lab, index=idx)
        touches = ndimage.maximum(near_outline, lab, index=idx).astype(bool)
        holes = np.zeros(n + 1, dtype=bool)
        holes[1:] = (sizes >= HOLE_MIN_AREA) | ((sizes >= POCKET_MIN_AREA) & touches)
        background |= holes[lab]

    figure = ~background
    # Drop tiny specks of "figure" floating in the background (noise).
    lab, n = ndimage.label(figure)
    if n > 1:
        sizes = ndimage.sum(figure, lab, index=np.arange(1, n + 1))
        keep = np.zeros(n + 1, dtype=bool)
        keep[1:] = sizes >= 200
        figure = keep[lab]

    alpha = Image.fromarray((figure * 255).astype(np.uint8), "L")
    if feather > 0:
        # Pull the edge in by 1 px (drops the cream fringe), then blur so the
        # outline fades over about `feather` pixels.
        alpha = alpha.filter(ImageFilter.MinFilter(3))
        alpha = alpha.filter(ImageFilter.GaussianBlur(feather / 2))

    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def contact_sheet(cutouts: list[tuple[str, Image.Image]]) -> Image.Image:
    thumb_h = 480
    pad = 16
    label_h = 28
    cells = []
    for name, im in cutouts:
        w = round(im.width * thumb_h / im.height)
        cells.append((name, im.resize((w, thumb_h), Image.LANCZOS)))
    cell_w = max(c[1].width for c in cells) * 2 + pad * 3
    cell_h = thumb_h + label_h + pad * 2
    cols = 3
    rows = (len(cells) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (128, 128, 128))
    draw = ImageDraw.Draw(sheet)
    for i, (name, im) in enumerate(cells):
        x0 = (i % cols) * cell_w
        y0 = (i // cols) * cell_h
        half = (cell_w - pad) // 2
        draw.rectangle([x0, y0, x0 + half, y0 + cell_h], fill=(24, 26, 32))
        draw.rectangle([x0 + half, y0, x0 + cell_w, y0 + cell_h], fill=(236, 240, 244))
        sheet.paste(im, (x0 + pad, y0 + pad), im)
        sheet.paste(im, (x0 + half + pad, y0 + pad), im)
        draw.text((x0 + pad, y0 + pad + thumb_h + 6), name, fill=(255, 255, 0))
    return sheet


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--tolerance", type=float, default=30.0,
                    help="RGB distance from the background colour still counted as background")
    ap.add_argument("--hole-tolerance", type=float, default=12.0,
                    help="stricter distance for removing enclosed background gaps")
    ap.add_argument("--feather", type=int, default=2, help="soft edge width in pixels")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    SHEET.parent.mkdir(parents=True, exist_ok=True)

    done = []
    for name in BODIES:
        src = SRC / f"{name}.png"
        if not src.exists():
            print(f"missing: {src.relative_to(ROOT)} (skipped)")
            continue
        im = cut(src, args.tolerance, args.hole_tolerance, args.feather)
        dst = OUT / f"{name}.png"
        im.save(dst, optimize=True)
        a = np.asarray(im.getchannel("A"))
        print(f"{dst.relative_to(ROOT)}  figure covers {(a > 127).mean():.0%} of the picture")
        done.append((name, im))

    if done:
        contact_sheet(done).save(SHEET)
        print(f"review sheet: {SHEET.relative_to(ROOT)}")
    print("Look at every cut-out before committing art/cutouts/.")


if __name__ == "__main__":
    main()
