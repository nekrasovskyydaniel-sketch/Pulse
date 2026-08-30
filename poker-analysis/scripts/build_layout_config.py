#!/usr/bin/env python3
"""Erzeugt config/layout_desktop_v1.yaml aus der Test-Layout-Spezifikation.

Nur für den Prototyp-/Test-Stand gedacht (siehe _sample_layout_spec.py).
Sobald echte GGPoker-Screenshots vorliegen, wird diese YAML-Datei durch
real kalibrierte Koordinaten ersetzt (nicht mehr aus diesem Skript generiert).
"""

from pathlib import Path

import yaml

import _sample_layout_spec as spec

CONFIG_PATH = Path(__file__).resolve().parents[1] / "config" / "layout_desktop_v1.yaml"


def main() -> None:
    config = {
        "client": spec.CLIENT_NAME,
        "resolution": list(spec.TABLE_SNAPSHOT_CANVAS),
        "_hinweis": (
            "PLATZHALTER-KONFIGURATION. Kalibriert auf synthetische Test-Screenshots "
            "(scripts/generate_sample_screenshot.py), NICHT auf den echten GGPoker "
            "Desktop-Client. Vor Produktivnutzung mit echten Screenshots neu kalibrieren "
            "(siehe scripts/calibrate_roi.py und README-Abschnitt 'Kalibrierung')."
        ),
        "screenshot_types": {
            "table_snapshot": spec.table_snapshot_rois(),
            "hand_summary": spec.hand_summary_rois(),
            "tournament_result": spec.tournament_result_rois(),
        },
    }
    CONFIG_PATH.write_text(yaml.dump(config, sort_keys=False, allow_unicode=True))
    print(f"Geschrieben: {CONFIG_PATH}")


if __name__ == "__main__":
    main()
