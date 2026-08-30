#!/usr/bin/env python3
"""PROTOTYP-Einstiegspunkt (siehe Aufgabenstellung):

Liest EINEN Screenshot ein, extrahiert Karten/Positionen/Aktionen/Beträge
über die konfigurierten ROIs + Tesseract-OCR, und gibt die erkannten Werte
zur Kontrolle auf der Konsole aus — bevor die volle Pipeline (Mehrfach-
Screenshot-Zusammenführung, Datenbank, Stat-Engine, Reporting) zum Einsatz
kommt.

Nutzung:
    python scripts/prototype_extract.py tests/sample_data/sample_table_snapshot_hand001_flop.png \
        --type table_snapshot [--review]

Ohne --review werden nur die Rohwerte ausgegeben (nicht gespeichert).
Mit --review kann jedes Feld interaktiv korrigiert werden (Terminal-Prompt).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from pulse_poker.extraction.extractor import extract_screenshot
from pulse_poker.extraction.review import review_extraction
from pulse_poker.extraction.roi import load_layout_config
from pulse_poker.extraction.screenshot_types import ScreenshotType
from pulse_poker.model.domain import Card

CONFIG_PATH = Path(__file__).resolve().parents[1] / "config" / "layout_desktop_v1.yaml"


def _json_ready(value):
    if isinstance(value, Card):
        return str(value)
    if isinstance(value, list):
        return [_json_ready(v) for v in value]
    return value


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("screenshot", help="Pfad zum Screenshot")
    parser.add_argument(
        "--type",
        dest="screenshot_type",
        choices=[t.value for t in ScreenshotType],
        default=ScreenshotType.TABLE_SNAPSHOT.value,
    )
    parser.add_argument("--config", default=str(CONFIG_PATH), help="Pfad zur Layout-YAML")
    parser.add_argument("--review", action="store_true", help="Interaktive Korrektur pro Feld")
    args = parser.parse_args()

    screenshot_type = ScreenshotType(args.screenshot_type)
    layout = load_layout_config(args.config, screenshot_type)

    print(f"Layout-Client: {layout.client} (erwartete Auflösung: {layout.resolution})")
    if "SYNTHETIC" in layout.client.upper():
        print(
            "[HINWEIS] Diese Layout-Konfiguration ist auf synthetische Test-Screenshots "
            "kalibriert, NICHT auf echte GGPoker-Screenshots. Sobald echte Screenshots "
            "vorliegen, bitte config/layout_desktop_v1.yaml neu kalibrieren "
            "(scripts/calibrate_roi.py)."
        )

    result = extract_screenshot(args.screenshot, layout)

    if args.review:
        result = review_extraction(result, interactive=True)
    else:
        review_extraction(result, interactive=False)

    output = {name: _json_ready(value) for name, value in result.as_dict().items()}
    print("\n=== Erkannte Werte (JSON) ===")
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
