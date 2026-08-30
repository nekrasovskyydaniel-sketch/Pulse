from pulse_poker.classify.bet_sizing import analyze_bet_sizing
from pulse_poker.classify.player_types import PlayerType, classify_player
from pulse_poker.model.domain import Action, ActionType, Hand, PlayerSeat, Position, Street
from pulse_poker.stats.engine import Counter, PlayerStats


def test_unknown_when_too_few_hands():
    stats = PlayerStats(player_id="X", hands_played=5)
    result = classify_player(stats, min_hands=25)
    assert result.player_type == PlayerType.UNKNOWN


def test_lag_classification():
    stats = PlayerStats(player_id="LAGguy", hands_played=100)
    stats.vpip = Counter(hits=38, opportunities=100)
    stats.postflop_bets_raises = 30
    stats.postflop_calls = 5
    result = classify_player(stats, min_hands=25)
    assert result.player_type == PlayerType.LAG


def test_loose_passive_classification():
    stats = PlayerStats(player_id="Calling Station", hands_played=100)
    stats.vpip = Counter(hits=40, opportunities=100)
    stats.postflop_bets_raises = 3
    stats.postflop_calls = 30
    result = classify_player(stats, min_hands=25)
    assert result.player_type == PlayerType.LOOSE_PASSIVE


def test_bet_sizing_overbet_detected():
    hand = Hand(
        hand_id="h1",
        tournament_id=None,
        table_name=None,
        timestamp=None,
        small_blind=50,
        big_blind=100,
        seats=[PlayerSeat("A", 1, Position.BTN, 10000)],
    )
    hand.pot_by_street[Street.RIVER] = 1000
    hand.actions = [Action("A", Street.RIVER, ActionType.BET, 1500, order=1)]

    profile = analyze_bet_sizing([hand], "A")
    assert profile.total_bets == 1
    assert "Overbet" in profile.dominant_bucket(Street.RIVER)
    assert any("Overbet" in note or "polarisiert" in note for note in profile.notes())
