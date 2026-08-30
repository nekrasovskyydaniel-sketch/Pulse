"""Region-of-Interest-Konfiguration für die Screenshot-Extraktion.

WICHTIG: Es liegen aktuell keine echten GGPoker-Screenshots vor. Die
Koordinaten in config/layout_desktop_v1.yaml sind Platzhalter, kalibriert
auf die vom Sample-Generator erzeugten Test-Bilder (siehe
scripts/generate_sample_screenshot.py), NICHT auf den echten GGPoker
Desktop-Client. Sobald echte Screenshots verfügbar sind, muss diese Datei
neu kalibriert werden — siehe scripts/calibrate_roi.py für ein Hilfsmittel
(legt ein Pixel-Raster über einen Screenshot, um ROI-Koordinaten optisch
abzulesen) und den Abschnitt "Kalibrierung" im README.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import yaml

from pulse_poker.extraction.screenshot_types import ScreenshotType

FieldKind = str  # "text" | "number" | "card" | "card_group"


@dataclass(frozen=True)
class Roi:
    name: str
    kind: FieldKind
    x: int
    y: int
    w: int
    h: int

    def box(self) -> tuple[int, int, int, int]:
        return (self.x, self.y, self.x + self.w, self.y + self.h)


@dataclass
class LayoutConfig:
    """ROI-Set für eine bestimmte Client-Version + Auflösung + Screenshot-Typ."""

    client: str
    resolution: tuple[int, int]
    screenshot_type: ScreenshotType
    rois: list[Roi]

    def roi(self, name: str) -> Roi | None:
        return next((r for r in self.rois if r.name == name), None)


def load_layout_config(path: str | Path, screenshot_type: ScreenshotType) -> LayoutConfig:
    """Lädt die ROIs für einen bestimmten Screenshot-Typ aus einer YAML-Datei.

    Erwartetes Format, siehe config/layout_desktop_v1.yaml:

        client: ggpoker_desktop
        resolution: [1920, 1080]
        screenshot_types:
          table_snapshot:
            - {name: pot_size, kind: number, x: .., y: .., w: .., h: ..}
            ...
    """

    data = yaml.safe_load(Path(path).read_text())
    type_key = screenshot_type.value
    if type_key not in data.get("screenshot_types", {}):
        raise KeyError(
            f"Kein ROI-Set für Screenshot-Typ {type_key!r} in {path}. "
            f"Verfügbar: {list(data.get('screenshot_types', {}).keys())}"
        )
    rois = [Roi(**entry) for entry in data["screenshot_types"][type_key]]
    resolution = tuple(data.get("resolution", (0, 0)))
    return LayoutConfig(
        client=data.get("client", "unknown"),
        resolution=resolution,  # type: ignore[arg-type]
        screenshot_type=screenshot_type,
        rois=rois,
    )
