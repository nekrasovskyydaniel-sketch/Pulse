"""Stat-Engine: aggregiert Standard-Poker-Statistiken pro Spieler aus einer
Liste von `Hand`-Objekten (unabhängig davon, ob diese aus Screenshot-OCR
oder einem echten Hand-History-Parser stammen).

WICHTIGE ANNAHME: Die Berechnung von 3-Bet/C-Bet/Fold-to-X setzt voraus,
dass `Action.order` die tatsächliche chronologische Handlungsreihenfolge
innerhalb einer Street widerspiegelt. Bei Screenshot-Extraktion aus EINEM
Bild pro Street (kein Bild pro Einzelaktion) ist das nur so gut wie die im
Screenshot sichtbare Reihenfolge/Aktions-Log — siehe hand_builder.py für
die aktuell verwendete Heuristik (Sitzreihenfolge) und README für die
Einschränkung. Mit einer echten Hand-History (oder Screenshots, die einen
Aktions-Log zeigen) ist die Reihenfolge exakt und die Werte entsprechend
präziser.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

from pulse_poker.model.domain import Action, ActionType, Hand, Position, Street

VOLUNTARY_PREFLOP = {ActionType.CALL, ActionType.BET, ActionType.RAISE, ActionType.ALL_IN}
AGGRESSIVE = {ActionType.BET, ActionType.RAISE, ActionType.ALL_IN}
PASSIVE = {ActionType.CALL, ActionType.CHECK}


@dataclass
class Counter:
    """opportunities = wie oft die Situation vorkam, hits = wie oft der Spieler die Aktion zeigte."""

    hits: int = 0
    opportunities: int = 0

    @property
    def pct(self) -> float | None:
        return round(100 * self.hits / self.opportunities, 1) if self.opportunities else None


@dataclass
class PlayerStats:
    player_id: str
    hands_played: int = 0
    vpip: Counter = field(default_factory=Counter)
    pfr: Counter = field(default_factory=Counter)
    ats: Counter = field(default_factory=Counter)  # Attempt to Steal (Open-Raise aus CO/BTN/SB, keiner drin)
    three_bet: Counter = field(default_factory=Counter)
    fold_to_three_bet: Counter = field(default_factory=Counter)
    cbet: dict[Street, Counter] = field(default_factory=lambda: defaultdict(Counter))
    fold_to_cbet: dict[Street, Counter] = field(default_factory=lambda: defaultdict(Counter))
    wtsd: Counter = field(default_factory=Counter)
    wsd: Counter = field(default_factory=Counter)
    aggressive_actions: int = 0
    passive_actions: int = 0
    postflop_bets_raises: int = 0
    postflop_calls: int = 0
    postflop_checks: int = 0
    positional: dict[Position, "PlayerStats"] = field(default_factory=dict)

    @property
    def af(self) -> float | None:
        """Aggression Factor postflop: (Bet+Raise) / Call."""
        return round(self.postflop_bets_raises / self.postflop_calls, 2) if self.postflop_calls else (
            float("inf") if self.postflop_bets_raises else None
        )

    @property
    def afq(self) -> float | None:
        """Aggression Frequency postflop: (Bet+Raise) / (Bet+Raise+Call+Check)."""
        total = self.postflop_bets_raises + self.postflop_calls + self.postflop_checks
        return round(100 * self.postflop_bets_raises / total, 1) if total else None


STEAL_POSITIONS = {Position.CO, Position.BTN, Position.SB}
STREETS_POSTFLOP = (Street.FLOP, Street.TURN, Street.RIVER)


def _preflop_actions_sorted(hand: Hand) -> list[Action]:
    return hand.actions_on_street(Street.PREFLOP)


def _is_open_raise(actions: list[Action], index: int) -> bool:
    """True, wenn die Aktion an `index` der erste Raise der Street ist (kein vorheriger Raise/Bet)."""

    return not any(a.action_type in AGGRESSIVE for a in actions[:index])


def _preflop_raise_count_before(actions: list[Action], index: int) -> int:
    return sum(1 for a in actions[:index] if a.action_type in AGGRESSIVE)


def compute_player_stats(hands: list[Hand]) -> dict[str, PlayerStats]:
    stats: dict[str, PlayerStats] = {}
    positional: dict[str, dict[Position, PlayerStats]] = defaultdict(dict)

    def get_stats(player_id: str) -> PlayerStats:
        if player_id not in stats:
            stats[player_id] = PlayerStats(player_id=player_id)
        return stats[player_id]

    def get_pos_stats(player_id: str, position: Position | None) -> PlayerStats | None:
        if position is None:
            return None
        by_pos = positional[player_id]
        if position not in by_pos:
            by_pos[position] = PlayerStats(player_id=f"{player_id}@{position.value}")
        return by_pos[position]

    for hand in hands:
        preflop_actions = _preflop_actions_sorted(hand)
        preflop_aggressor: str | None = None
        opener: str | None = None

        for seat in hand.seats:
            player_id = seat.player_id
            ps = get_stats(player_id)
            pps = get_pos_stats(player_id, seat.position)
            ps.hands_played += 1
            if pps:
                pps.hands_played += 1

        for i, action in enumerate(preflop_actions):
            seat = hand.seat_by_player(action.player_id)
            ps = get_stats(action.player_id)
            pps = get_pos_stats(action.player_id, seat.position if seat else None)

            if action.action_type in VOLUNTARY_PREFLOP:
                ps.vpip.hits += 1
                if pps:
                    pps.vpip.hits += 1
            if action.action_type in (ActionType.FOLD, ActionType.CALL, ActionType.BET, ActionType.RAISE, ActionType.ALL_IN):
                ps.vpip.opportunities += 1
                ps.pfr.opportunities += 1
                if pps:
                    pps.vpip.opportunities += 1
                    pps.pfr.opportunities += 1

            raises_before = _preflop_raise_count_before(preflop_actions, i)
            if action.action_type in AGGRESSIVE:
                ps.pfr.hits += 1
                if pps:
                    pps.pfr.hits += 1
                if raises_before == 0:
                    opener = action.player_id
                    preflop_aggressor = action.player_id
                    if seat and seat.position in STEAL_POSITIONS:
                        ps.ats.opportunities += 1
                        ps.ats.hits += 1
                        if pps:
                            pps.ats.opportunities += 1
                            pps.ats.hits += 1
                elif raises_before == 1:
                    # Diese Aktion ist ein 3-Bet
                    ps.three_bet.opportunities += 1
                    ps.three_bet.hits += 1
                    if pps:
                        pps.three_bet.opportunities += 1
                        pps.three_bet.hits += 1
                    preflop_aggressor = action.player_id
            else:
                if raises_before == 0 and action.action_type in (ActionType.FOLD, ActionType.CALL) and seat and seat.position in STEAL_POSITIONS:
                    ps.ats.opportunities += 1
                    if pps:
                        pps.ats.opportunities += 1
                if raises_before == 1:
                    # Spieler hatte Gelegenheit, gegen einen Open-Raise 3zubetten
                    ps.three_bet.opportunities += 1
                    if pps:
                        pps.three_bet.opportunities += 1
                if raises_before >= 2 and action.player_id == opener:
                    ps.fold_to_three_bet.opportunities += 1
                    if pps:
                        pps.fold_to_three_bet.opportunities += 1
                    if action.action_type == ActionType.FOLD:
                        ps.fold_to_three_bet.hits += 1
                        if pps:
                            pps.fold_to_three_bet.hits += 1

        # AF/AFq: jede postflop-Aktion zählt, unabhängig davon, ob ein
        # C-Bet-Aggressor bekannt ist.
        for street in STREETS_POSTFLOP:
            for action in hand.actions_on_street(street):
                ps = get_stats(action.player_id)
                if action.action_type in AGGRESSIVE:
                    ps.postflop_bets_raises += 1
                    ps.aggressive_actions += 1
                elif action.action_type == ActionType.CALL:
                    ps.postflop_calls += 1
                    ps.passive_actions += 1
                elif action.action_type == ActionType.CHECK:
                    ps.postflop_checks += 1
                    ps.passive_actions += 1

        # C-Bet / Fold-to-C-Bet pro postflop Street. "C-Bet" wird hier im
        # HUD-üblichen Sinn als Fortsetzungs-Kette verstanden: Flop-C-Bet =
        # preflop-Aggressor bettet Flop; Turn-C-Bet = wer Flop gebettet hat,
        # bettet auch Turn; usw. Checkt der bisherige Aggressor eine Street
        # durch, bricht die Kette ab (kein C-Bet-Tracking auf der nächsten
        # Street) — ein späterer "Probe-Bet"-Spieler wird nicht als
        # C-Bettor gezählt, das wäre eine eigene, hier nicht abgebildete Stat.
        street_aggressor = preflop_aggressor
        for street in STREETS_POSTFLOP:
            actions = hand.actions_on_street(street)
            if not actions or street_aggressor is None:
                continue
            aggressor_acted = False
            street_bettor: str | None = None
            for action in actions:
                seat = hand.seat_by_player(action.player_id)
                pps = get_pos_stats(action.player_id, seat.position if seat else None)

                if action.player_id == street_aggressor and not aggressor_acted:
                    aggressor_acted = True
                    ps = get_stats(action.player_id)
                    ps.cbet[street].opportunities += 1
                    if pps:
                        pps.cbet[street].opportunities += 1
                    if action.action_type in AGGRESSIVE:
                        ps.cbet[street].hits += 1
                        street_bettor = action.player_id
                        if pps:
                            pps.cbet[street].hits += 1

            if street_bettor:
                for action in actions:
                    if action.player_id == street_bettor:
                        continue
                    seat = hand.seat_by_player(action.player_id)
                    ps = get_stats(action.player_id)
                    pps = get_pos_stats(action.player_id, seat.position if seat else None)
                    if action.action_type in (ActionType.FOLD, ActionType.CALL, ActionType.RAISE, ActionType.ALL_IN):
                        ps.fold_to_cbet[street].opportunities += 1
                        if pps:
                            pps.fold_to_cbet[street].opportunities += 1
                        if action.action_type == ActionType.FOLD:
                            ps.fold_to_cbet[street].hits += 1
                            if pps:
                                pps.fold_to_cbet[street].hits += 1
                street_aggressor = street_bettor if street_bettor else None
            else:
                # niemand hat gebettet -> nächste Street hat keinen klaren Aggressor mehr
                street_aggressor = None

        # WTSD / W$SD
        reached_flop = Street.FLOP in hand.board
        went_to_showdown_players = [s for s in hand.seats if s.went_to_showdown]
        if reached_flop:
            for seat in hand.seats:
                if seat.player_id in (a.player_id for a in hand.actions_on_street(Street.FLOP)):
                    ps = get_stats(seat.player_id)
                    ps.wtsd.opportunities += 1
                    if seat.went_to_showdown:
                        ps.wtsd.hits += 1
        for seat in went_to_showdown_players:
            ps = get_stats(seat.player_id)
            ps.wsd.opportunities += 1
            if seat.won_at_showdown:
                ps.wsd.hits += 1

    for player_id, by_pos in positional.items():
        stats[player_id].positional = by_pos

    return stats
