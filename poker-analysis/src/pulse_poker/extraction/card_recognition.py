"""Kartenerkennung aus Screenshot-Crops.

WICHTIGE EINSCHRÄNKUNG: Im echten GGPoker-Desktop-Client werden Karten
als Grafiken dargestellt (Rang+Farbe als kleines Icon in der Kartenecke),
nicht als reiner Text. Tesseract-OCR erkennt daher im Produktivfall
Karten NICHT zuverlässig direkt aus dem Kartenbild.

Diese Datei bietet zwei Strategien:

1. `parse_card_text`: OCR-Text -> Card, für Fälle, in denen der Client
   (oder ein Replayer/HUD-Overlay) Karten tatsächlich als Text anzeigt,
   und für den synthetischen Test-Screenshot (siehe
   scripts/generate_sample_screenshot.py), der Kartenwerte bewusst als
   Text rendert, um die Extraktionspipeline end-to-end testbar zu machen.

2. `TemplateCardMatcher`: Platzhalter für Template-Matching gegen einen
   Referenz-Satz von 52 Karten-Icons (aus echten Screenshots ausgeschnitten).
   Muss mit echten Referenzbildern befüllt werden, sobald diese vorliegen —
   siehe README, Abschnitt "Kalibrierung/Kartenerkennung".
"""

from __future__ import annotations

import re
from pathlib import Path

import cv2
import numpy as np

from pulse_poker.model.domain import Card

_RANK_MAP = {
    "10": "T",
    "1": "T",  # häufige OCR-Verwechslung "T" <-> "1"
}
_SUIT_SYMBOLS = {
    "♠": "s", "♣": "c", "♦": "d", "♥": "h",
    "s": "s", "c": "c", "d": "d", "h": "h",
}

_CARD_RE = re.compile(r"([2-9TJQKA]|10)\s*([shdc♠♣♦♥])", re.IGNORECASE)


def parse_card_text(raw: str) -> Card | None:
    raw = raw.strip()
    match = _CARD_RE.search(raw)
    if not match:
        return None
    rank_raw, suit_raw = match.group(1).upper(), match.group(2).lower()
    rank = _RANK_MAP.get(rank_raw, rank_raw)
    suit = _SUIT_SYMBOLS.get(suit_raw)
    if suit is None:
        return None
    try:
        return Card(rank=rank, suit=suit)
    except ValueError:
        return None


def parse_card_group_text(raw: str) -> list[Card]:
    """Mehrere Karten aus einem gemeinsamen Textblock (z.B. Board: 'As Kd 2c')."""

    cards = []
    for token in raw.split():
        card = parse_card_text(token)
        if card:
            cards.append(card)
    return cards


class TemplateCardMatcher:
    """Erkennt Karten per Template-Matching gegen einen Referenz-Satz.

    Benötigt ein Verzeichnis mit 52 Bilddateien (z.B. 'As.png', 'Kd.png', ...),
    ausgeschnitten aus echten GGPoker-Screenshots. Ohne Referenzbilder nicht
    einsatzbereit — bewusst als klar erkennbarer Stub belassen, bis reale
    Screenshots zur Kalibrierung vorliegen.
    """

    def __init__(self, templates_dir: str | Path):
        self.templates_dir = Path(templates_dir)
        self._templates: dict[str, np.ndarray] = {}
        if self.templates_dir.exists():
            for file in self.templates_dir.glob("*.png"):
                img = cv2.imread(str(file), cv2.IMREAD_GRAYSCALE)
                if img is not None:
                    self._templates[file.stem] = img

    @property
    def is_ready(self) -> bool:
        return len(self._templates) > 0

    def match(self, card_crop_bgr: np.ndarray, threshold: float = 0.75) -> Card | None:
        if not self.is_ready:
            raise RuntimeError(
                "TemplateCardMatcher hat keine Referenzbilder geladen "
                f"(erwartet in {self.templates_dir}). Erst befüllen, sobald "
                "echte Screenshots zum Ausschneiden von Kartenbildern vorliegen."
            )
        gray = cv2.cvtColor(card_crop_bgr, cv2.COLOR_BGR2GRAY)
        best_label, best_score = None, -1.0
        for label, template in self._templates.items():
            resized = cv2.resize(gray, (template.shape[1], template.shape[0]))
            score = cv2.matchTemplate(resized, template, cv2.TM_CCOEFF_NORMED)[0][0]
            if score > best_score:
                best_label, best_score = label, score
        if best_label is None or best_score < threshold:
            return None
        try:
            return Card.parse(best_label)
        except ValueError:
            return None
