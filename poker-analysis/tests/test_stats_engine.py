"""Unit-Tests der Stat-Engine mit synthetischen Handdaten (kein OCR nötig,
da noch keine echten Screenshots vorliegen)."""

from pulse_poker.model.domain import (
    Action,
    ActionType,
    Hand,
    PlayerSeat,
    Position,
    Street,
)
from pulse_poker.stats.engine import compute_player_stats


def _seat(player_id, seat_number, position, **kwargs) -> PlayerSeat:
    return PlayerSeat(
        player_id=player_id,
        seat_number=seat_number,
        position=position,
        starting_stack=10000,
        **kwargs,
    )


def make_hand_open_raise_and_cbet_chain() -> Hand:
    """A (UTG) raist, B (BTN) callt, C (BB) foldet.
    Flop: A bettet (Cbet-Hit), B callt (kein Fold-to-Cbet).
    Turn: A checkt durch (Cbet-Opportunity, kein Hit) -> Kette bricht ab.
    River: kein Cbet-Tracking mehr (Kette abgebrochen), aber AF/AFq zählt weiter.
    """

    hand = Hand(
        hand_id="h1",
        tournament_id="t1",
        table_name="Table 1",
        timestamp=None,
        small_blind=50,
        big_blind=100,
        seats=[
            _seat("A", 1, Position.UTG),
            _seat("B", 2, Position.BTN),
            _seat("C", 3, Position.BB),
        ],
        board={
            Street.FLOP: [],
            Street.TURN: [],
            Street.RIVER: [],
        },
    )
    hand.actions = [
        Action("A", Street.PREFLOP, ActionType.RAISE, 300, order=1),
        Action("B", Street.PREFLOP, ActionType.CALL, 300, order=2),
        Action("C", Street.PREFLOP, ActionType.FOLD, None, order=3),
        Action("A", Street.FLOP, ActionType.BET, 500, order=1),
        Action("B", Street.FLOP, ActionType.CALL, 500, order=2),
        Action("A", Street.TURN, ActionType.CHECK, None, order=1),
        Action("B", Street.TURN, ActionType.BET, 800, order=2),
        Action("A", Street.RIVER, ActionType.FOLD, None, order=1),
    ]
    return hand


def make_hand_three_bet() -> Hand:
    """A (UTG) raist, B (BTN) 3-bettet, A foldet (Fold-to-3Bet-Hit)."""

    hand = Hand(
        hand_id="h2",
        tournament_id="t1",
        table_name="Table 1",
        timestamp=None,
        small_blind=50,
        big_blind=100,
        seats=[_seat("A", 1, Position.UTG), _seat("B", 2, Position.BTN)],
        board={},
    )
    hand.actions = [
        Action("A", Street.PREFLOP, ActionType.RAISE, 300, order=1),
        Action("B", Street.PREFLOP, ActionType.RAISE, 900, order=2),
        Action("A", Street.PREFLOP, ActionType.FOLD, None, order=3),
    ]
    return hand


def make_hand_showdown() -> Hand:
    """A und B gehen bis zum Showdown, A gewinnt."""

    hand = Hand(
        hand_id="h3",
        tournament_id="t1",
        table_name="Table 1",
        timestamp=None,
        small_blind=50,
        big_blind=100,
        seats=[
            _seat("A", 1, Position.CO, went_to_showdown=True, won_at_showdown=True),
            _seat("B", 2, Position.BB, went_to_showdown=True, won_at_showdown=False),
        ],
        board={Street.FLOP: [], Street.TURN: [], Street.RIVER: []},
    )
    hand.actions = [
        Action("A", Street.PREFLOP, ActionType.RAISE, 300, order=1),
        Action("B", Street.PREFLOP, ActionType.CALL, 300, order=2),
        Action("A", Street.FLOP, ActionType.CHECK, None, order=1),
        Action("B", Street.FLOP, ActionType.CHECK, None, order=2),
    ]
    return hand


def test_vpip_and_pfr():
    stats = compute_player_stats([make_hand_open_raise_and_cbet_chain()])
    assert stats["A"].vpip.pct == 100.0
    assert stats["A"].pfr.pct == 100.0
    assert stats["B"].vpip.pct == 100.0
    assert stats["B"].pfr.pct == 0.0  # nur Call, kein Raise
    assert stats["C"].vpip.pct == 0.0  # Fold zählt als Opportunity, kein Hit
    assert stats["C"].pfr.pct == 0.0


def test_ats_not_triggered_for_utg_open():
    # A eröffnet aus UTG (keine Steal-Position) -> kein ATS
    stats = compute_player_stats([make_hand_open_raise_and_cbet_chain()])
    assert stats["A"].ats.opportunities == 0


def test_three_bet_and_fold_to_three_bet():
    stats = compute_player_stats([make_hand_three_bet()])
    assert stats["B"].three_bet.hits == 1
    assert stats["B"].three_bet.pct == 100.0
    assert stats["A"].fold_to_three_bet.opportunities == 1
    assert stats["A"].fold_to_three_bet.hits == 1
    assert stats["A"].fold_to_three_bet.pct == 100.0


def test_cbet_chain_flop_hit_turn_opportunity_no_hit():
    stats = compute_player_stats([make_hand_open_raise_and_cbet_chain()])
    a = stats["A"]
    assert a.cbet[Street.FLOP].opportunities == 1
    assert a.cbet[Street.FLOP].hits == 1
    assert a.cbet[Street.FLOP].pct == 100.0
    assert a.cbet[Street.TURN].opportunities == 1
    assert a.cbet[Street.TURN].hits == 0
    # River: Kette abgebrochen (A hat Turn gecheckt), daher keine Opportunity mehr
    assert a.cbet[Street.RIVER].opportunities == 0


def test_fold_to_cbet():
    stats = compute_player_stats([make_hand_open_raise_and_cbet_chain()])
    b = stats["B"]
    assert b.fold_to_cbet[Street.FLOP].opportunities == 1
    assert b.fold_to_cbet[Street.FLOP].hits == 0  # B hat gecallt, nicht gefoldet


def test_aggression_factor_counts_all_postflop_actions():
    stats = compute_player_stats([make_hand_open_raise_and_cbet_chain()])
    a = stats["A"]
    # A: flop bet (1 aggressiv), turn check (1 passiv), river fold (zählt nicht als call/check/bet)
    assert a.postflop_bets_raises == 1
    assert a.postflop_checks == 1
    assert a.postflop_calls == 0
    b = stats["B"]
    # B: flop call (1 passiv), turn bet (1 aggressiv)
    assert b.postflop_bets_raises == 1
    assert b.postflop_calls == 1
    assert b.af == 1.0


def test_wtsd_and_wsd():
    stats = compute_player_stats([make_hand_showdown()])
    assert stats["A"].wtsd.pct == 100.0
    assert stats["A"].wsd.pct == 100.0
    assert stats["B"].wsd.pct == 0.0


def test_positional_breakdown_separate_from_overall():
    hand1 = make_hand_open_raise_and_cbet_chain()
    stats = compute_player_stats([hand1])
    assert Position.UTG in stats["A"].positional
    assert stats["A"].positional[Position.UTG].vpip.pct == 100.0
