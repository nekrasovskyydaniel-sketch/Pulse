from enum import Enum


class ScreenshotType(str, Enum):
    """Die drei Screenshot-Kategorien, die laut Nutzer-Angabe vorkommen."""

    TABLE_SNAPSHOT = "table_snapshot"       # Tisch zu einem Zeitpunkt der Hand
    HAND_SUMMARY = "hand_summary"           # End-of-Hand-Summary/Showdown-Ergebnis
    TOURNAMENT_RESULT = "tournament_result"  # Turnier-Lobby/Platzierung/Preisgeld
