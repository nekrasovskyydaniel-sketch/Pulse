from pulse_poker.stats.engine import Counter, PlayerStats
from pulse_poker.stats.gto_reference import detect_leaks


def test_high_vpip_detected_as_leak():
    stats = PlayerStats(player_id="LooseGuy")
    stats.vpip = Counter(hits=45, opportunities=100)  # 45%, weit über 22-26%
    stats.pfr = Counter(hits=20, opportunities=100)  # 20%, im Rahmen

    leaks = detect_leaks(stats)
    leak_names = [leak.stat_name for leak in leaks]
    assert "VPIP" in leak_names
    assert "PFR" not in leak_names
    vpip_leak = next(leak for leak in leaks if leak.stat_name == "VPIP")
    assert vpip_leak.direction == "über"
    assert "zu viele Hände" in vpip_leak.explanation


def test_stats_within_range_produce_no_leak():
    stats = PlayerStats(player_id="SolidReg")
    stats.vpip = Counter(hits=24, opportunities=100)
    stats.pfr = Counter(hits=20, opportunities=100)

    leaks = detect_leaks(stats)
    assert leaks == []
