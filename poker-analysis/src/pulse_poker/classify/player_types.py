"""Grobe Spielertyp-Klassifikation (TAG/LAG/Loose-Passive/Nit/...) auf Basis
von VPIP, PFR und Aggression Factor.

Dies ist eine verbreitete Heuristik aus der Trainingsliteratur, kein
statistisch stichhaltiges Klassifikationsmodell. Insbesondere bei kleinen
Stichproben (wenige erfasste Hände pro Gegner, wie bei Screenshot-basierter
Erfassung zu erwarten) sind die Werte mit Vorsicht zu genießen — deshalb der
`min_hands`-Schwellwert unten.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from pulse_poker.stats.engine import PlayerStats


class PlayerType(str, Enum):
    NIT = "Nit"
    TIGHT_PASSIVE = "Tight-Passive (Rock)"
    TAG = "TAG (Tight-Aggressive)"
    LAG = "LAG (Loose-Aggressive)"
    LOOSE_PASSIVE = "Loose-Passive (Calling Station)"
    UNKNOWN = "Unbekannt (zu wenig Daten)"


@dataclass
class ClassificationResult:
    player_type: PlayerType
    reasoning: str
    hands_played: int


def classify_player(stats: PlayerStats, min_hands: int = 25) -> ClassificationResult:
    if stats.hands_played < min_hands:
        return ClassificationResult(
            player_type=PlayerType.UNKNOWN,
            reasoning=(
                f"Nur {stats.hands_played} erfasste Hände (< {min_hands}) – zu wenig für eine "
                "verlässliche Klassifikation. Mehr Screenshots dieses Spielers einlesen."
            ),
            hands_played=stats.hands_played,
        )

    vpip = stats.vpip.pct or 0.0
    af = stats.af
    af_value = af if (af is not None and af != float("inf")) else (99.0 if stats.postflop_bets_raises else 0.0)

    is_loose = vpip >= 28.0
    is_tight = vpip < 15.0
    is_aggressive = af_value >= 2.0

    if is_tight and not is_aggressive:
        player_type = PlayerType.NIT if vpip < 10.0 else PlayerType.TIGHT_PASSIVE
        reasoning = f"VPIP {vpip:.1f}% (eng), AF {af_value:.2f} (passiv) -> spielt wenige Hände und selten aggressiv."
    elif is_tight and is_aggressive:
        player_type = PlayerType.TAG
        reasoning = f"VPIP {vpip:.1f}% (eng), AF {af_value:.2f} (aggressiv) -> enge, aggressive Range."
    elif is_loose and is_aggressive:
        player_type = PlayerType.LAG
        reasoning = f"VPIP {vpip:.1f}% (weit), AF {af_value:.2f} (aggressiv) -> weite, aggressive Range."
    elif is_loose and not is_aggressive:
        player_type = PlayerType.LOOSE_PASSIVE
        reasoning = f"VPIP {vpip:.1f}% (weit), AF {af_value:.2f} (passiv) -> callt viel, initiiert selten selbst Aggression."
    else:
        # mittlerer VPIP-Bereich (15-28%): über PFR/VPIP-Verhältnis grob TAG/Passiv einordnen
        if is_aggressive:
            player_type = PlayerType.TAG
            reasoning = f"VPIP {vpip:.1f}% (mittel), AF {af_value:.2f} (aggressiv) -> tendenziell TAG."
        else:
            player_type = PlayerType.TIGHT_PASSIVE
            reasoning = f"VPIP {vpip:.1f}% (mittel), AF {af_value:.2f} (passiv) -> tendenziell passiv."

    return ClassificationResult(player_type=player_type, reasoning=reasoning, hands_played=stats.hands_played)
