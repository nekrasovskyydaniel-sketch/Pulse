"""Manueller Korrektur-Schritt: OCR-Ergebnisse werden vor dem Speichern
in der Datenbank angezeigt und können interaktiv korrigiert werden.

Bewusst simpel (Terminal-Prompt) gehalten für den Prototyp-Stand; ein
Streamlit-basierter Review-Screen (Bild + editierbare Felder nebeneinander)
ist eine naheliegende spätere Ausbaustufe im Dashboard-Modul.
"""

from __future__ import annotations

from pulse_poker.extraction.card_recognition import parse_card_group_text, parse_card_text
from pulse_poker.extraction.extractor import ExtractionResult


def _prompt_correction(field_name: str, kind: str, current_value: object) -> object:
    prompt = f"  {field_name} [{kind}] = {current_value!r}  -- Enter zum Übernehmen, sonst Korrektur eingeben: "
    user_input = input(prompt).strip()
    if user_input == "":
        return current_value
    if kind == "number":
        try:
            return float(user_input.replace(",", ""))
        except ValueError:
            print(f"    Konnte {user_input!r} nicht als Zahl parsen, behalte alten Wert.")
            return current_value
    if kind == "card":
        card = parse_card_text(user_input)
        if card is None:
            print(f"    Konnte {user_input!r} nicht als Karte parsen (Format z.B. 'As'), behalte alten Wert.")
            return current_value
        return card
    if kind == "card_group":
        return parse_card_group_text(user_input)
    return user_input


def review_extraction(result: ExtractionResult, interactive: bool = True) -> ExtractionResult:
    """Zeigt alle erkannten Felder an; im interaktiven Modus kann jedes Feld korrigiert werden."""

    print(f"\n=== Review: {result.source_path} ({result.screenshot_type.value}) ===")
    for name, extracted_field in result.fields.items():
        if interactive:
            corrected = _prompt_correction(name, extracted_field.kind, extracted_field.raw_value)
            extracted_field.raw_value = corrected
        else:
            print(f"  {name} [{extracted_field.kind}] = {extracted_field.raw_value!r}")
    return result
