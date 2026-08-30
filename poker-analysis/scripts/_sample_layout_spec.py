"""Gemeinsame Layout-Spezifikation für Testzwecke.

Diese Koordinaten sind KEINE echten GGPoker-Layout-Daten, sondern die
Grundlage sowohl für den synthetischen Screenshot-Generator
(generate_sample_screenshot.py) als auch für die daraus abgeleitete
config/layout_desktop_v1.yaml. Beide bleiben dadurch garantiert konsistent.

Sobald echte Screenshots vorliegen, wird config/layout_desktop_v1.yaml
direkt (per Kalibrierungs-Tool, siehe calibrate_roi.py) durch reale
Koordinaten ersetzt — dieses Spec-Modul wird dann nur noch für
Tests/Demozwecke gebraucht.
"""

from __future__ import annotations

CLIENT_NAME = "ggpoker_desktop_SYNTHETIC_PLACEHOLDER"

TABLE_SNAPSHOT_CANVAS = (1280, 800)
HAND_SUMMARY_CANVAS = (1280, 720)
TOURNAMENT_RESULT_CANVAS = (1000, 700)

# (x, y) linke obere Ecke jedes Sitzblocks, Sitz 1 = Hero
SEAT_ANCHORS = {
    1: (530, 620),
    2: (900, 520),
    3: (980, 280),
    4: (530, 40),
    5: (90, 280),
    6: (180, 520),
}
SEAT_BLOCK_W, SEAT_BLOCK_H = 220, 130


def _seat_rois(seat_num: int, x: int, y: int) -> list[dict]:
    rois = [
        {"name": f"seat{seat_num}_name", "kind": "text", "x": x, "y": y, "w": 220, "h": 24},
        {"name": f"seat{seat_num}_stack", "kind": "number", "x": x, "y": y + 26, "w": 100, "h": 24},
        {"name": f"seat{seat_num}_position", "kind": "text", "x": x + 110, "y": y + 26, "w": 100, "h": 24},
        {"name": f"seat{seat_num}_action", "kind": "text", "x": x, "y": y + 52, "w": 220, "h": 24},
    ]
    if seat_num == 1:
        rois += [
            {"name": "hero_card_1", "kind": "card", "x": x, "y": y + 80, "w": 55, "h": 80},
            {"name": "hero_card_2", "kind": "card", "x": x + 60, "y": y + 80, "w": 55, "h": 80},
        ]
    return rois


def table_snapshot_rois() -> list[dict]:
    rois: list[dict] = [
        {"name": "table_name", "kind": "text", "x": 20, "y": 20, "w": 300, "h": 30},
        {"name": "tournament_id", "kind": "text", "x": 20, "y": 55, "w": 300, "h": 30},
        {"name": "pot_size", "kind": "number", "x": 560, "y": 270, "w": 160, "h": 30},
    ]
    board_x0, board_y = 477, 340
    for i in range(5):
        rois.append(
            {
                "name": f"board_card_{i + 1}",
                "kind": "card",
                "x": board_x0 + i * 65,
                "y": board_y,
                "w": 55,
                "h": 80,
            }
        )
    for seat_num, (x, y) in SEAT_ANCHORS.items():
        rois += _seat_rois(seat_num, x, y)
    return rois


def hand_summary_rois() -> list[dict]:
    rois: list[dict] = [
        {"name": "table_name", "kind": "text", "x": 20, "y": 20, "w": 300, "h": 30},
        {"name": "pot_size", "kind": "number", "x": 500, "y": 60, "w": 160, "h": 30},
    ]
    board_x0, board_y = 460, 110
    for i in range(5):
        rois.append(
            {
                "name": f"board_card_{i + 1}",
                "kind": "card",
                "x": board_x0 + i * 65,
                "y": board_y,
                "w": 55,
                "h": 80,
            }
        )
    for i in range(6):
        y = 230 + i * 70
        rois += [
            {"name": f"seat{i + 1}_name", "kind": "text", "x": 40, "y": y, "w": 250, "h": 24},
            {"name": f"seat{i + 1}_cards", "kind": "card_group", "x": 300, "y": y, "w": 160, "h": 24},
            {"name": f"seat{i + 1}_result", "kind": "text", "x": 470, "y": y, "w": 150, "h": 24},
        ]
    return rois


def tournament_result_rois() -> list[dict]:
    fields = ["tournament_name", "buy_in", "field_size", "finish_place", "prize", "finished_at"]
    rois = []
    for i, name in enumerate(fields):
        kind = "number" if name in {"buy_in", "field_size", "finish_place", "prize"} else "text"
        rois.append({"name": name, "kind": kind, "x": 40, "y": 40 + i * 60, "w": 500, "h": 36})
    return rois
