"""Grobe Bet-Sizing-Musteranalyse pro Spieler.

Ordnet jede Bet/Raise-Aktion einer Größenkategorie relativ zum zu diesem
Zeitpunkt bekannten Pot zu. HINWEIS: Der in einem Tisch-Screenshot sichtbare
`pot_size`-Wert zeigt den Pot-Stand des Screenshots (i.d.R. NACH der
gezeigten Aktion, je nach Zeitpunkt der Aufnahme) — die Zuordnung
Bet-Betrag/Pot-zum-Zeitpunkt-der-Bet ist daher eine Näherung, keine exakte
Pot-Odds-Berechnung. Für exaktes Sizing wäre eine Pot-Historie vor/nach
jeder Einzelaktion nötig, die aus einem einzelnen Screenshot pro Street
nicht ableitbar ist.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

from pulse_poker.model.domain import Action, ActionType, Hand, Street

SIZE_BUCKETS = ("klein (<40% Pot)", "mittel (40-70% Pot)", "groß (70-100% Pot)", "Overbet (>100% Pot)")


def _bucket(ratio: float) -> str:
    if ratio < 0.4:
        return SIZE_BUCKETS[0]
    if ratio < 0.7:
        return SIZE_BUCKETS[1]
    if ratio <= 1.0:
        return SIZE_BUCKETS[2]
    return SIZE_BUCKETS[3]


@dataclass
class BetSizingProfile:
    player_id: str
    counts_by_street: dict[Street, dict[str, int]] = field(default_factory=lambda: defaultdict(lambda: defaultdict(int)))
    total_bets: int = 0

    def dominant_bucket(self, street: Street) -> str | None:
        counts = self.counts_by_street.get(street)
        if not counts:
            return None
        return max(counts.items(), key=lambda kv: kv[1])[0]

    def notes(self) -> list[str]:
        notes = []
        for street in (Street.FLOP, Street.TURN, Street.RIVER):
            dominant = self.dominant_bucket(street)
            if dominant is None:
                continue
            if dominant == SIZE_BUCKETS[3]:
                notes.append(
                    f"{self.player_id} bettet auf dem {street.value} überwiegend Overbets – "
                    "oft polarisierte Range (sehr starke Hände oder Bluffs)."
                )
            elif dominant == SIZE_BUCKETS[0]:
                notes.append(
                    f"{self.player_id} bettet auf dem {street.value} überwiegend klein – "
                    "kann auf Blockbets/schwächere Value-Range oder Info-Bets hindeuten."
                )
        return notes


def analyze_bet_sizing(hands: list[Hand], player_id: str) -> BetSizingProfile:
    profile = BetSizingProfile(player_id=player_id)
    for hand in hands:
        for street in (Street.FLOP, Street.TURN, Street.RIVER):
            pot = hand.pot_by_street.get(street)
            if not pot:
                continue
            for action in hand.actions_on_street(street):
                if action.player_id != player_id or action.action_type not in (ActionType.BET, ActionType.RAISE):
                    continue
                if action.amount is None:
                    continue
                ratio = action.amount / pot if pot else 0.0
                bucket = _bucket(ratio)
                profile.counts_by_street[street][bucket] += 1
                profile.total_bets += 1
    return profile
