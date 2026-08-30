"""Tesseract-OCR-Wrapper mit einfacher Vorverarbeitung.

Reine Hilfsfunktionen, unabhängig vom Screenshot-Layout. Die Vorverarbeitung
(Graustufen, Schwellwert, Hochskalieren) ist ein pragmatischer Standardansatz
für UI-Text auf dunklem Tischhintergrund; sobald echte GGPoker-Screenshots
vorliegen, sollte diese Funktion gegen ein paar reale Crops kalibriert werden
(Kontrast/Hintergrundfarbe können vom Skin/Theme abhängen).
"""

from __future__ import annotations

import re

import cv2
import numpy as np
import pytesseract
from PIL import Image


def crop(image: np.ndarray, box: tuple[int, int, int, int], inset: int = 2) -> np.ndarray:
    """Schneidet eine Region aus, mit kleinem Innenabstand.

    `inset` verhindert, dass ein direkt auf der ROI-Kante liegender UI-Rahmen
    (z.B. die Kartenumrandung) von Tesseract fälschlich als Zeichen (oft
    "[", "|" o.ä.) mitgelesen wird.
    """

    x0, y0, x1, y1 = box
    h, w = image.shape[:2]
    x0, x1 = max(0, x0 + inset), min(w, x1 - inset)
    y0, y1 = max(0, y0 + inset), min(h, y1 - inset)
    return image[y0:y1, x0:x1]


def preprocess_for_ocr(image_bgr: np.ndarray, upscale: float = 2.0) -> np.ndarray:
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    if upscale != 1.0:
        gray = cv2.resize(gray, None, fx=upscale, fy=upscale, interpolation=cv2.INTER_CUBIC)
    gray = cv2.bilateralFilter(gray, 5, 50, 50)
    _, thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return thresh


def read_text(image_bgr: np.ndarray, box: tuple[int, int, int, int], psm: int = 7, inset: int = 2) -> str:
    region = crop(image_bgr, box, inset=inset)
    processed = preprocess_for_ocr(region)
    config = f"--psm {psm}"
    text = pytesseract.image_to_string(Image.fromarray(processed), config=config)
    return text.strip()


_NUMBER_RE = re.compile(r"-?\d[\d.,]*")


def read_number(
    image_bgr: np.ndarray, box: tuple[int, int, int, int], psm: int = 7, inset: int = 2
) -> float | None:
    """Liest eine Zahl (Stack/Pot/Bet-Betrag), tolerant gegenüber Tausendertrennzeichen und Währungssymbolen."""

    raw = read_text(image_bgr, box, psm=psm, inset=inset)
    match = _NUMBER_RE.search(raw.replace(" ", ""))
    if not match:
        return None
    number_text = match.group(0)
    # Tausendertrennzeichen entfernen, Dezimalpunkt normalisieren
    if "," in number_text and "." in number_text:
        number_text = number_text.replace(",", "")
    elif "," in number_text:
        # Uneindeutig (Dezimalkomma vs. Tausendertrennzeichen) -> als Trennzeichen behandeln,
        # da GGPoker-Beträge i.d.R. ohne Nachkommastellen im Turnier (Chips) angezeigt werden.
        number_text = number_text.replace(",", "")
    try:
        return float(number_text)
    except ValueError:
        return None
