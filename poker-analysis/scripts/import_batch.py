#!/usr/bin/env python3
"""Batch-Import: mehrere Screenshots (mehrerer Hände) in einem Rutsch verarbeiten.

Eine Manifest-JSON-Datei beschreibt, welche Screenshots zu welcher Hand
gehören und welche Street sie zeigen (siehe config/sample_manifest.json).
Die Street muss aktuell manuell angegeben werden, da sie aus einem
Tisch-Screenshot allein nicht immer eindeutig ableitbar ist (Anzahl
sichtbarer Board-Karten wäre ein Heuristik-Kandidat für eine spätere
Automatisierung).

Nutzung:
    python scripts/import_batch.py config/sample_manifest.json [--review] [--db data/poker.db]
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from pulse_poker.extraction.extractor import extract_screenshot
from pulse_poker.extraction.review import review_extraction
from pulse_poker.extraction.roi import load_layout_config
from pulse_poker.extraction.screenshot_types import ScreenshotType
from pulse_poker.model import db as db_module
from pulse_poker.model.domain import Street
from pulse_poker.model.hand_builder import StreetScreenshot, build_hand

CONFIG_PATH = Path(__file__).resolve().parents[1] / "config" / "layout_desktop_v1.yaml"


def process_manifest(manifest_path: str, layout_config_path: str, interactive_review: bool, db_path: str) -> None:
    manifest = json.loads(Path(manifest_path).read_text())

    with db_module.session(db_path) as conn:
        for hand_entry in manifest["hands"]:
            print(f"\n--- Hand {hand_entry['hand_id']} ---")
            street_screenshots = []
            for shot in hand_entry["screenshots"]:
                screenshot_type = ScreenshotType(shot["type"])
                layout = load_layout_config(layout_config_path, screenshot_type)
                result = extract_screenshot(shot["path"], layout)
                result = review_extraction(result, interactive=interactive_review)
                street_screenshots.append(
                    StreetScreenshot(result=result, street=Street(shot["street"]))
                )

            hand = build_hand(
                hand_id=hand_entry["hand_id"],
                street_screenshots=street_screenshots,
                tournament_id=hand_entry.get("tournament_id"),
                small_blind=hand_entry.get("small_blind"),
                big_blind=hand_entry.get("big_blind"),
            )
            db_module.save_hand(conn, hand)
            print(
                f"  Gespeichert: {len(hand.seats)} Sitze, {len(hand.actions)} Aktionen, "
                f"Board: {' '.join(str(c) for c in hand.final_board())}"
            )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", help="Pfad zur Manifest-JSON-Datei")
    parser.add_argument("--config", default=str(CONFIG_PATH))
    parser.add_argument("--review", action="store_true", help="Interaktive Korrektur pro Feld/Screenshot")
    parser.add_argument("--db", default=str(db_module.DEFAULT_DB_PATH))
    args = parser.parse_args()

    process_manifest(args.manifest, args.config, args.review, args.db)


if __name__ == "__main__":
    main()
