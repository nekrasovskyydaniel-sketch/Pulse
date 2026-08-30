#!/usr/bin/env python3
"""Erzeugt synthetische GGPoker-artige Test-Screenshots (PIL) + Ground-Truth-JSON.

Ersetzt echte Screenshots, solange keine vorliegen, damit die komplette
Extraktions-Pipeline (ROI -> OCR -> Kartenerkennung -> Review -> DB) end-to-end
demonstriert und getestet werden kann. Die erzeugten Bilder sehen NICHT wie
der echte GGPoker-Client aus (kein Grafik-Layout, keine Kartensymbole als
Icons) — sie rendern die relevanten Werte bewusst als Klartext an exakt den
Koordinaten aus config/layout_desktop_v1.yaml, damit OCR sie zuverlässig
lesen kann.

Sobald echte Screenshots vorliegen, wird dieses Skript nicht mehr für den
produktiven Pfad gebraucht (nur noch für Regressionstests optional).
"""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

import _sample_layout_spec as spec

OUT_DIR = Path(__file__).resolve().parents[1] / "tests" / "sample_data"

BG_COLOR = (12, 60, 32)      # dunkles Pokertisch-Grün
TEXT_COLOR = (255, 255, 255)
CARD_BG = (245, 245, 245)
CARD_TEXT = (10, 10, 10)


def _font(size: int = 18) -> ImageFont.ImageFont:
    try:
        return ImageFont.truetype("DejaVuSans-Bold.ttf", size)
    except OSError:
        return ImageFont.load_default()


def _draw_text_roi(draw: ImageDraw.ImageDraw, roi: dict, text: str) -> None:
    draw.rectangle([roi["x"], roi["y"], roi["x"] + roi["w"], roi["y"] + roi["h"]], outline=(80, 80, 80))
    draw.text((roi["x"] + 4, roi["y"] + 4), text, fill=TEXT_COLOR, font=_font(16))


def _draw_card_roi(draw: ImageDraw.ImageDraw, roi: dict, card_text: str) -> None:
    box = [roi["x"], roi["y"], roi["x"] + roi["w"], roi["y"] + roi["h"]]
    draw.rectangle(box, fill=CARD_BG, outline=(0, 0, 0))
    draw.text((roi["x"] + 8, roi["y"] + 8), card_text, fill=CARD_TEXT, font=_font(20))


def _rois_by_name(rois: list[dict]) -> dict[str, dict]:
    return {r["name"]: r for r in rois}


def generate_table_snapshot(ground_truth: dict, out_path: Path) -> None:
    rois = _rois_by_name(spec.table_snapshot_rois())
    img = Image.new("RGB", spec.TABLE_SNAPSHOT_CANVAS, BG_COLOR)
    draw = ImageDraw.Draw(img)

    for name, value in ground_truth.items():
        roi = rois[name]
        if roi["kind"] == "card":
            _draw_card_roi(draw, roi, str(value))
        else:
            _draw_text_roi(draw, roi, str(value))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)


_BASE_HAND001 = {
    "table_name": "Bounty Hunters #4821",
    "tournament_id": "TID-2024-778215",
    "seat1_name": "Hero",
    "seat1_position": "BTN",
    "hero_card_1": "Ah",
    "hero_card_2": "Ks",
    "seat2_name": "villain_88",
    "seat2_position": "SB",
    "seat3_name": "GGWhale22",
    "seat3_position": "BB",
    "seat4_name": "NitMachine",
    "seat4_stack": "5500",
    "seat4_position": "UTG",
    "seat4_action": "fold",
    "seat5_name": "LAGmonster",
    "seat5_stack": "13500",
    "seat5_position": "MP",
    "seat5_action": "fold",
    "seat6_name": "coolerguy77",
    "seat6_stack": "8000",
    "seat6_position": "CO",
    "seat6_action": "fold",
}

# Eine durchgängige Beispielhand über 4 Streets, um den Mehrfach-Screenshot-
# Merge (siehe hand_builder.build_hand) end-to-end demonstrieren zu können.
# Narrativ: Hero (BTN, AhKs) raist preflop, SB und BB callen; Flop AsKd2c
# (Hero trifft Top-Zwei-Paar) -> Hero bettet, SB foldet, BB callt; Turn 7h,
# River 9s -> Hero bettet beide Male weiter, BB callt bis zum Showdown.
HAND001_STREETS = {
    "preflop": {
        **_BASE_HAND001,
        "pot_size": "1500",
        "seat1_stack": "19500",
        "seat1_action": "raise 500",
        "seat2_stack": "9500",
        "seat2_action": "call 500",
        "seat3_stack": "24800",
        "seat3_action": "call 500",
    },
    "flop": {
        **_BASE_HAND001,
        "pot_size": "4250",
        "board_card_1": "As",
        "board_card_2": "Kd",
        "board_card_3": "2c",
        "seat1_stack": "18500",
        "seat1_action": "bet 2200",
        "seat2_stack": "9600",
        "seat2_action": "fold",
        "seat3_stack": "24100",
        "seat3_action": "call 2200",
    },
    "turn": {
        **_BASE_HAND001,
        "pot_size": "10650",
        "board_card_1": "As",
        "board_card_2": "Kd",
        "board_card_3": "2c",
        "board_card_4": "7h",
        "seat1_stack": "14300",
        "seat1_action": "bet 4200",
        "seat2_stack": "9600",
        "seat2_action": "fold",
        "seat3_stack": "19900",
        "seat3_action": "call 4200",
    },
    "river": {
        **_BASE_HAND001,
        "pot_size": "19050",
        "board_card_1": "As",
        "board_card_2": "Kd",
        "board_card_3": "2c",
        "board_card_4": "7h",
        "board_card_5": "9s",
        "seat1_stack": "10100",
        "seat1_action": "bet 4200",
        "seat2_stack": "9600",
        "seat2_action": "fold",
        "seat3_stack": "15700",
        "seat3_action": "call 4200",
    },
}


def main() -> None:
    for street, ground_truth in HAND001_STREETS.items():
        out_image = OUT_DIR / f"sample_table_snapshot_hand001_{street}.png"
        generate_table_snapshot(ground_truth, out_image)
        ground_truth_path = out_image.with_suffix(".ground_truth.json")
        ground_truth_path.write_text(json.dumps(ground_truth, indent=2, ensure_ascii=False))
        print(f"Geschrieben: {out_image}")


if __name__ == "__main__":
    main()
