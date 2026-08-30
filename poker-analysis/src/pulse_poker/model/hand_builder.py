"""Führt mehrere Screenshot-Extraktionen (Preflop/Flop/Turn/River derselben
Hand) zu einer zusammenhängenden `Hand` zusammen.

Funktioniert auf Basis von `ExtractionResult`-Objekten aus
extraction/extractor.py (idealerweise nach dem manuellen Review-Schritt).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime

from pulse_poker.extraction.extractor import ExtractionResult
from pulse_poker.model.domain import (
    Action,
    ActionType,
    Card,
    Hand,
    PlayerSeat,
    Position,
    Street,
)

MAX_SEATS = 6

# Wie viele der bis zu 5 Board-Karten auf welcher Street sichtbar sein sollten.
_BOARD_CARDS_BY_STREET = {
    Street.PREFLOP: 0,
    Street.FLOP: 3,
    Street.TURN: 4,
    Street.RIVER: 5,
}

_ACTION_PATTERNS: list[tuple[re.Pattern, ActionType]] = [
    (re.compile(r"^fold", re.IGNORECASE), ActionType.FOLD),
    (re.compile(r"^check", re.IGNORECASE), ActionType.CHECK),
    (re.compile(r"^call", re.IGNORECASE), ActionType.CALL),
    (re.compile(r"^bet", re.IGNORECASE), ActionType.BET),
    (re.compile(r"^raise", re.IGNORECASE), ActionType.RAISE),
    (re.compile(r"^all.?in", re.IGNORECASE), ActionType.ALL_IN),
    (re.compile(r"^post\s*sb", re.IGNORECASE), ActionType.POST_SB),
    (re.compile(r"^post\s*bb", re.IGNORECASE), ActionType.POST_BB),
]

_AMOUNT_RE = re.compile(r"(\d[\d.,]*)")


def parse_action_text(text: str | None) -> tuple[ActionType, float | None] | None:
    if not text:
        return None
    text = text.strip()
    for pattern, action_type in _ACTION_PATTERNS:
        if pattern.match(text):
            amount_match = _AMOUNT_RE.search(text)
            amount = float(amount_match.group(1).replace(",", "")) if amount_match else None
            return action_type, amount
    return None


def _parse_position(text: str | None) -> Position | None:
    if not text:
        return None
    normalized = text.strip().upper().replace(" ", "")
    try:
        return Position(normalized)
    except ValueError:
        return None


@dataclass
class StreetScreenshot:
    """Eine Extraktion + welche Street sie zeigt (vom Nutzer beim Import angegeben,
    da dies aus dem Screenshot allein oft nicht sicher ableitbar ist)."""

    result: ExtractionResult
    street: Street


def build_hand(
    hand_id: str,
    street_screenshots: list[StreetScreenshot],
    tournament_id: str | None = None,
    small_blind: float | None = None,
    big_blind: float | None = None,
    timestamp: datetime | None = None,
) -> Hand:
    """Führt die pro Street erkannten Felder zu einer Hand zusammen.

    Annahmen (dokumentiert, da nicht aus den Screenshots ableitbar):
    - Aktionsreihenfolge wird als Sitzreihenfolge (seat1..seat6) approximiert,
      NICHT die tatsächliche Poker-Handlungsreihenfolge. Für exakte Reihenfolge
      wäre eine Sequenz von Screenshots pro Einzelaktion nötig, die laut
      Aufgabenstellung nicht vorgesehen ist (ein Screenshot pro Street).
    - Stack-/Positionsdaten werden aus dem chronologisch letzten Screenshot
      übernommen, in dem der jeweilige Sitz vorkommt.
    """

    if not street_screenshots:
        raise ValueError("Mindestens ein Screenshot pro Hand erforderlich")

    street_screenshots = sorted(
        street_screenshots,
        key=lambda s: list(Street).index(s.street),
    )

    hand = Hand(
        hand_id=hand_id,
        tournament_id=tournament_id,
        table_name=None,
        timestamp=timestamp,
        small_blind=small_blind,
        big_blind=big_blind,
        source_screenshots=[s.result.source_path for s in street_screenshots],
    )

    seats_by_num: dict[int, PlayerSeat] = {}

    for street_shot in street_screenshots:
        result = street_shot.result
        street = street_shot.street

        if hand.table_name is None:
            hand.table_name = result.value("table_name")
        if hand.tournament_id is None:
            hand.tournament_id = result.value("tournament_id")

        pot = result.value("pot_size")
        if pot is not None:
            hand.pot_by_street[street] = pot

        n_board_cards = _BOARD_CARDS_BY_STREET.get(street, 0)
        if n_board_cards:
            cards = []
            for i in range(1, n_board_cards + 1):
                card = result.value(f"board_card_{i}")
                if isinstance(card, Card):
                    cards.append(card)
            if cards:
                hand.board[street] = cards

        for seat_num in range(1, MAX_SEATS + 1):
            name = result.value(f"seat{seat_num}_name")
            if not name:
                continue
            is_hero = seat_num == 1

            seat = seats_by_num.get(seat_num)
            if seat is None:
                seat = PlayerSeat(
                    player_id=str(name),
                    seat_number=seat_num,
                    position=None,
                    starting_stack=None,
                    is_hero=is_hero,
                )
                seats_by_num[seat_num] = seat

            seat.player_id = str(name)
            stack = result.value(f"seat{seat_num}_stack")
            if stack is not None:
                seat.starting_stack = stack
            position = _parse_position(result.value(f"seat{seat_num}_position"))
            if position is not None:
                seat.position = position

            if is_hero:
                c1, c2 = result.value("hero_card_1"), result.value("hero_card_2")
                cards = [c for c in (c1, c2) if isinstance(c, Card)]
                if cards:
                    seat.hole_cards = cards

            action_parsed = parse_action_text(result.value(f"seat{seat_num}_action"))
            if action_parsed is not None:
                action_type, amount = action_parsed
                hand.actions.append(
                    Action(
                        player_id=seat.player_id,
                        street=street,
                        action_type=action_type,
                        amount=amount,
                        order=seat_num,
                    )
                )

    hand.seats = list(seats_by_num.values())
    return hand
