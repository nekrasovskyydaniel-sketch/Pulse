"""Extractor: wendet ein LayoutConfig (ROIs) auf einen Screenshot an und
liefert die rohen erkannten Werte pro Feld zurück (noch nicht in das
Hand-Domänenmodell übersetzt — das übernimmt hand_builder.py NACH dem
manuellen Review-Schritt).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

from pulse_poker.extraction.card_recognition import parse_card_group_text, parse_card_text
from pulse_poker.extraction.ocr import read_number, read_text
from pulse_poker.extraction.roi import LayoutConfig, Roi
from pulse_poker.extraction.screenshot_types import ScreenshotType


@dataclass
class ExtractedField:
    name: str
    kind: str
    raw_value: object
    roi: Roi


@dataclass
class ExtractionResult:
    source_path: str
    screenshot_type: ScreenshotType
    fields: dict[str, ExtractedField] = field(default_factory=dict)

    def value(self, name: str, default=None):
        f = self.fields.get(name)
        return f.raw_value if f else default

    def as_dict(self) -> dict:
        return {name: f.raw_value for name, f in self.fields.items()}


def _extract_field(image: np.ndarray, roi: Roi) -> object:
    box = roi.box()
    if roi.kind == "text":
        return read_text(image, box, psm=7)
    if roi.kind == "number":
        return read_number(image, box, psm=7)
    if roi.kind == "card":
        # Größerer Inset: Karten-Crops haben einen Rahmen direkt an der ROI-Kante
        # (siehe scripts/generate_sample_screenshot.py), der sonst von Tesseract
        # fälschlich als Zeichen mitgelesen wird.
        return parse_card_text(read_text(image, box, psm=7, inset=6))
    if roi.kind == "card_group":
        return parse_card_group_text(read_text(image, box, psm=7))
    raise ValueError(f"Unbekannte ROI-Art: {roi.kind!r}")


def extract_screenshot(image_path: str | Path, layout: LayoutConfig) -> ExtractionResult:
    image_path = Path(image_path)
    image = cv2.imread(str(image_path))
    if image is None:
        raise FileNotFoundError(f"Konnte Bild nicht laden: {image_path}")

    h, w = image.shape[:2]
    if layout.resolution != (0, 0) and (w, h) != tuple(layout.resolution):
        print(
            f"[WARNUNG] Screenshot-Auflösung {w}x{h} weicht von der Layout-Konfiguration "
            f"{layout.resolution[0]}x{layout.resolution[1]} ab — ROI-Koordinaten passen "
            "vermutlich nicht. Layout neu kalibrieren oder Bild skalieren."
        )

    result = ExtractionResult(source_path=str(image_path), screenshot_type=layout.screenshot_type)
    for roi in layout.rois:
        value = _extract_field(image, roi)
        result.fields[roi.name] = ExtractedField(name=roi.name, kind=roi.kind, raw_value=value, roi=roi)
    return result
