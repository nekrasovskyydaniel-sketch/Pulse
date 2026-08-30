"""SQLite-Zugriffsschicht für erkannte Hände.

Bewusst auf sqlite3 (Standardbibliothek) statt ORM gehalten, damit das
Modul ohne zusätzliche Abhängigkeiten läuft. DuckDB wäre als Alternative
für spätere analytische Abfragen über viele Turniere denkbar, ist aber für
den aktuellen Datenumfang (Screenshot-basiert, keine Millionen Hände) nicht
nötig.
"""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path

from pulse_poker.model.domain import Action, Card, Hand, PlayerSeat, Position, Street

SCHEMA_PATH = Path(__file__).parent / "schema.sql"

DEFAULT_DB_PATH = Path(__file__).resolve().parents[3] / "data" / "poker.db"


def get_connection(db_path: str | Path = DEFAULT_DB_PATH) -> sqlite3.Connection:
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_PATH.read_text())
    conn.commit()


@contextmanager
def session(db_path: str | Path = DEFAULT_DB_PATH):
    conn = get_connection(db_path)
    init_db(conn)
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _cards_to_str(cards: list[Card]) -> str | None:
    return " ".join(str(c) for c in cards) if cards else None


def upsert_player(conn: sqlite3.Connection, player_id: str, is_hero: bool = False) -> None:
    conn.execute(
        """
        INSERT INTO players (player_id, is_hero, first_seen_at, last_seen_at)
        VALUES (?, ?, datetime('now'), datetime('now'))
        ON CONFLICT(player_id) DO UPDATE SET
            last_seen_at = datetime('now'),
            is_hero = MAX(players.is_hero, excluded.is_hero)
        """,
        (player_id, int(is_hero)),
    )


def save_hand(conn: sqlite3.Connection, hand: Hand, extraction_status: str = "reviewed") -> None:
    """Persistiert eine vollständig zusammengeführte Hand (idempotent per hand_id)."""

    if hand.tournament_id:
        conn.execute(
            "INSERT OR IGNORE INTO tournaments (tournament_id) VALUES (?)",
            (hand.tournament_id,),
        )

    for seat in hand.seats:
        upsert_player(conn, seat.player_id, is_hero=seat.is_hero)

    conn.execute("DELETE FROM hands WHERE hand_id = ?", (hand.hand_id,))
    conn.execute(
        """
        INSERT INTO hands (
            hand_id, tournament_id, table_name, hand_timestamp,
            small_blind, big_blind, board_flop, board_turn, board_river,
            extraction_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            hand.hand_id,
            hand.tournament_id,
            hand.table_name,
            hand.timestamp.isoformat() if hand.timestamp else None,
            hand.small_blind,
            hand.big_blind,
            _cards_to_str(hand.board.get(Street.FLOP, [])),
            _cards_to_str(hand.board.get(Street.TURN, [])),
            _cards_to_str(hand.board.get(Street.RIVER, [])),
            extraction_status,
        ),
    )

    for seat in hand.seats:
        conn.execute(
            """
            INSERT INTO hand_seats (
                hand_id, player_id, seat_number, position, starting_stack,
                hole_cards, is_hero, result, went_to_showdown, won_at_showdown
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                hand.hand_id,
                seat.player_id,
                seat.seat_number,
                seat.position.value if seat.position else None,
                seat.starting_stack,
                _cards_to_str(seat.hole_cards),
                int(seat.is_hero),
                seat.result,
                int(seat.went_to_showdown),
                None if seat.won_at_showdown is None else int(seat.won_at_showdown),
            ),
        )

    for action in hand.actions:
        conn.execute(
            """
            INSERT INTO hand_actions (hand_id, player_id, street, action_type, amount, action_order)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                hand.hand_id,
                action.player_id,
                action.street.value,
                action.action_type.value,
                action.amount,
                action.order,
            ),
        )

    for street, pot in hand.pot_by_street.items():
        conn.execute(
            "INSERT INTO hand_pots (hand_id, street, pot_size) VALUES (?, ?, ?)",
            (hand.hand_id, street.value, pot),
        )

    for path in hand.source_screenshots:
        conn.execute(
            "INSERT INTO hand_source_screenshots (hand_id, file_path, screenshot_type) VALUES (?, ?, ?)",
            (hand.hand_id, path, "unknown"),
        )


def load_hands_df(conn: sqlite3.Connection):
    """Lädt alle Hände inkl. Sitz-/Aktionsdaten als pandas DataFrames für die Stat-Engine."""

    import pandas as pd

    hands = pd.read_sql_query("SELECT * FROM hands", conn)
    seats = pd.read_sql_query("SELECT * FROM hand_seats", conn)
    actions = pd.read_sql_query("SELECT * FROM hand_actions", conn)
    return hands, seats, actions
