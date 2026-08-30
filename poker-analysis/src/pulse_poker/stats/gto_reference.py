"""Hinterlegte Referenzwerte + Leak-Erkennung für die Eigenanalyse.

WICHTIG: Dies sind grobe, in der Trainingsliteratur gängige Richtwerte für
6-Max-Turniere (Regular-Stack, ICM-neutral) — KEINE exakten Solver-Outputs.
Echte GTO-Ranges hängen von Stacktiefe, ICM-Druck, Antes, Spieltyp der
Gegner etc. ab. Diese Referenzwerte dienen als grobe Orientierung für
"deutliche Abweichung" (Leaks), nicht als exakte Zielwerte.
"""

from __future__ import annotations

from dataclasses import dataclass

from pulse_poker.model.domain import Position, Street
from pulse_poker.stats.engine import PlayerStats

Range = tuple[float, float]

OVERALL_REFERENCE: dict[str, Range] = {
    "vpip": (22.0, 26.0),
    "pfr": (18.0, 22.0),
    "three_bet": (7.0, 10.0),
    "fold_to_three_bet": (55.0, 65.0),
    "cbet_flop": (60.0, 75.0),
    "fold_to_cbet_flop": (40.0, 50.0),
    "wtsd": (24.0, 30.0),
    "wsd": (50.0, 55.0),
    "af": (2.0, 4.0),
}

# Positionale Richtwerte nur für VPIP/PFR hinterlegt (die mit am robustesten
# positionsabhängig sind); 3-Bet/C-Bet/etc. positional zu referenzieren
# würde ein deutlich granuliertere Solver-Datenbasis erfordern.
POSITIONAL_VPIP_PFR: dict[Position, dict[str, Range]] = {
    Position.UTG: {"vpip": (12.0, 16.0), "pfr": (10.0, 14.0)},
    Position.UTG1: {"vpip": (13.0, 17.0), "pfr": (11.0, 15.0)},
    Position.MP: {"vpip": (14.0, 19.0), "pfr": (12.0, 17.0)},
    Position.HJ: {"vpip": (16.0, 21.0), "pfr": (14.0, 19.0)},
    Position.CO: {"vpip": (20.0, 26.0), "pfr": (18.0, 24.0)},
    Position.BTN: {"vpip": (32.0, 42.0), "pfr": (28.0, 37.0)},
    Position.SB: {"vpip": (28.0, 38.0), "pfr": (20.0, 30.0)},
    Position.BB: {"vpip": (30.0, 45.0), "pfr": (8.0, 14.0)},
}


@dataclass
class Leak:
    stat_name: str
    player_value: float
    reference_range: Range
    direction: str  # "über" | "unter"
    explanation: str

    def __str__(self) -> str:
        lo, hi = self.reference_range
        return (
            f"{self.stat_name}: {self.player_value:.1f}% liegt {self.direction} dem "
            f"Referenzbereich ({lo:.0f}-{hi:.0f}%) – {self.explanation}"
        )


_EXPLANATIONS: dict[tuple[str, str], str] = {
    ("vpip", "über"): "du spielst insgesamt zu viele Hände (zu lose Starthand-Range).",
    ("vpip", "unter"): "du spielst zu wenige Hände (zu enge Starthand-Range, verschenkst Value in guten Spots).",
    ("pfr", "über"): "du raist preflop sehr oft – prüfe, ob das zu ungünstigen Ranges bei 3-Bets/Callern führt.",
    ("pfr", "unter"): "du limpst/callst preflop zu oft, statt zu raisen – das gibt Initiative auf.",
    ("three_bet", "über"): "du 3-bettest sehr oft – deine 3-Bet-Range könnte zu breit/ausnutzbar sein.",
    ("three_bet", "unter"): "du 3-bettest zu selten – du lässt dir Fold-Equity und Value gegen Open-Raises entgehen.",
    ("fold_to_three_bet", "über"): "du gibst zu leicht auf, wenn du 3-gebettet wirst – ausnutzbar für Gegner mit breiten 3-Bets.",
    ("fold_to_three_bet", "unter"): "du callst/4-bettest zu oft gegen 3-Bets, riskierst zu viele Chips mit schwacher Range.",
    ("cbet_flop", "über"): "du bettest als Preflop-Aggressor fast immer den Flop – leicht auszulesen/anzugreifen.",
    ("cbet_flop", "unter"): "du bettest als Preflop-Aggressor zu selten den Flop – du gibst Fold-Equity und Initiative auf.",
    ("fold_to_cbet_flop", "über"): "du foldest zu oft gegen Flop-C-Bets – ausnutzbar durch häufige C-Bets deiner Gegner.",
    ("fold_to_cbet_flop", "unter"): "du callst zu oft gegen Flop-C-Bets, ohne genug Showdown-Value zu erzielen.",
    ("wtsd", "über"): "du gehst sehr oft bis zum Showdown – möglicherweise zu callastig postflop.",
    ("wtsd", "unter"): "du gehst selten bis zum Showdown – prüfe, ob du zu oft foldest oder zu viel bluffst.",
    ("wsd", "über"): "überdurchschnittlich – kein klassischer Leak, ggf. Sample-Size beachten.",
    ("wsd", "unter"): "du gewinnst am Showdown unterdurchschnittlich oft – vermutlich zu viele schwache Hände bis zum Ende.",
    ("af", "über"): "sehr hohe postflop-Aggression – prüfe, ob das in manchen Spots zu aggressiv/ausnutzbar ist.",
    ("af", "unter"): "zu passiv postflop (viele Calls/Checks, wenige Bets/Raises) – klassisches Passivitäts-Leak.",
}


def _check_range(stat_key: str, label: str, value: float | None) -> Leak | None:
    if value is None:
        return None
    lo, hi = OVERALL_REFERENCE[stat_key]
    if lo <= value <= hi:
        return None
    direction = "über" if value > hi else "unter"
    explanation = _EXPLANATIONS.get((stat_key, direction), "Abweichung vom Referenzbereich.")
    return Leak(stat_name=label, player_value=value, reference_range=(lo, hi), direction=direction, explanation=explanation)


def detect_leaks(stats: PlayerStats) -> list[Leak]:
    """Vergleicht die Gesamt-Stats eines Spielers gegen die Referenzwerte
    und gibt eine Liste von Klartext-Leaks zurück (leer, wenn alles im Rahmen ist).
    """

    leaks: list[Leak] = []
    leaks.append(_check_range("vpip", "VPIP", stats.vpip.pct))
    leaks.append(_check_range("pfr", "PFR", stats.pfr.pct))
    leaks.append(_check_range("three_bet", "3-Bet%", stats.three_bet.pct))
    leaks.append(_check_range("fold_to_three_bet", "Fold-to-3-Bet%", stats.fold_to_three_bet.pct))
    leaks.append(_check_range("cbet_flop", "C-Bet Flop%", stats.cbet[Street.FLOP].pct))
    leaks.append(_check_range("fold_to_cbet_flop", "Fold-to-C-Bet Flop%", stats.fold_to_cbet[Street.FLOP].pct))
    leaks.append(_check_range("wtsd", "WTSD%", stats.wtsd.pct))
    leaks.append(_check_range("wsd", "W$SD%", stats.wsd.pct))
    af = stats.af
    if af is not None and af != float("inf"):
        leaks.append(_check_range("af", "Aggression Factor", af))
    return [leak for leak in leaks if leak is not None]


def detect_positional_leaks(stats: PlayerStats) -> dict[Position, list[str]]:
    """VPIP/PFR-Abweichungen je Position (die robusteste positionale Referenz)."""

    result: dict[Position, list[str]] = {}
    for position, pos_stats in stats.positional.items():
        ref = POSITIONAL_VPIP_PFR.get(position)
        if not ref:
            continue
        messages = []
        for stat_key, label, counter in (
            ("vpip", "VPIP", pos_stats.vpip),
            ("pfr", "PFR", pos_stats.pfr),
        ):
            if counter.pct is None:
                continue
            lo, hi = ref[stat_key]
            if counter.pct > hi:
                messages.append(
                    f"{label} aus {position.value} ({counter.pct:.1f}%) liegt über dem Richtwert "
                    f"({lo:.0f}-{hi:.0f}%) – zu lose Range aus dieser Position."
                )
            elif counter.pct < lo:
                messages.append(
                    f"{label} aus {position.value} ({counter.pct:.1f}%) liegt unter dem Richtwert "
                    f"({lo:.0f}-{hi:.0f}%) – zu enge Range aus dieser Position."
                )
        if messages:
            result[position] = messages
    return result
