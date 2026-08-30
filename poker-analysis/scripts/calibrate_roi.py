#!/usr/bin/env python3
"""Kalibrierungs-Hilfsmittel für echte Screenshots.

Legt ein Pixel-Raster (mit beschrifteten Linien alle `step` Pixel) über
einen Screenshot, damit man die x/y/w/h-Koordinaten für neue ROI-Einträge
in config/layout_desktop_v1.yaml optisch ablesen kann — ohne GUI/Maus,
nur durch Betrachten des annotierten Bildes.

Nutzung:
    python scripts/calibrate_roi.py pfad/zum/echten_screenshot.png
    -> erzeugt pfad/zum/echten_screenshot.grid.png

Danach: Bild öffnen, Koordinaten der gewünschten Felder ablesen, in
config/layout_desktop_v1.yaml eintragen (oder eine neue Layout-Datei für
eine andere Auflösung/Client-Version anlegen).
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def add_grid(image_path: Path, step: int = 50) -> Path:
    img = Image.open(image_path).convert("RGB")
    draw = ImageDraw.Draw(img)
    w, h = img.size
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 12)
    except OSError:
        font = ImageFont.load_default()

    for x in range(0, w, step):
        draw.line([(x, 0), (x, h)], fill=(255, 0, 0), width=1)
        draw.text((x + 2, 2), str(x), fill=(255, 255, 0), font=font)
    for y in range(0, h, step):
        draw.line([(0, y), (w, y)], fill=(255, 0, 0), width=1)
        draw.text((2, y + 2), str(y), fill=(255, 255, 0), font=font)

    out_path = image_path.with_suffix(".grid.png")
    img.save(out_path)
    return out_path


def main() -> None:
    if len(sys.argv) < 2:
        print("Nutzung: python scripts/calibrate_roi.py <screenshot.png> [step]")
        sys.exit(1)
    path = Path(sys.argv[1])
    step = int(sys.argv[2]) if len(sys.argv) > 2 else 50
    out_path = add_grid(path, step=step)
    print(f"Raster-Bild geschrieben: {out_path}")
    print("Koordinaten der Felder ablesen und in config/layout_desktop_v1.yaml eintragen.")


if __name__ == "__main__":
    main()
