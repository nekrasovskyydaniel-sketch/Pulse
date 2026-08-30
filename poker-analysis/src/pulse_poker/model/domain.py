"""Kern-Datenmodell für eine einzelne erkannte Pokerhand.

Dieses Modell ist bewusst identisch zu dem aufgebaut, was ein klassischer
Hand-History-Parser (z.B. für exportierte Textdateien) liefern würde, damit
Stat-Engine, Klassifikator und Reporting unabhängig davon funktionieren, ob
die Daten aus Screenshots (OCR) oder aus einer echten Hand-History stammen.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum


class Position(str, Enum):
    UTG = "UTG"
    UTG1 = "UTG+1"
    MP = "MP"
    HJ = "HJ"
    CO = "CO"
    BTN = "BTN"
    SB = "SB"
    BB = "BB"


class Street(str, Enum):
    PREFLOP = "preflop"
    FLOP = "flop"
    TURN = "turn"
    RIVER = "river"
    SHOWDOWN = "showdown"


class ActionType(str, Enum):
    FOLD = "fold"
    CHECK = "check"
    CALL = "call"
    BET = "bet"
    RAISE = "raise"
    ALL_IN = "all_in"
    POST_SB = "post_sb"
    POST_BB = "post_bb"


@dataclass
class Card:
    """Eine Karte, z.B. Card(rank='A', suit='s') für Pik-Ass."""

    rank: str  # 2-9, T, J, Q, K, A
    suit: str  # s, h, d, c

    def __str__(self) -> str:
        return f"{self.rank}{self.suit}"

    @classmethod
    def parse(cls, text: str) -> "Card":
        text = text.strip()
        if len(text) != 2:
            raise ValueError(f"Ungültiges Kartenformat: {text!r}")
        rank, suit = text[0].upper(), text[1].lower()
        if rank not in "23456789TJQKA":
            raise ValueError(f"Ungültiger Rang: {rank!r}")
        if suit not in "shdc":
            raise ValueError(f"Ungültige Farbe: {suit!r}")
        return cls(rank=rank, suit=suit)


@dataclass
class Action:
    player_id: str
    street: Street
    action_type: ActionType
    amount: float | None = None  # None bei fold/check
    order: int = 0  # Reihenfolge innerhalb der Street


@dataclass
class PlayerSeat:
    player_id: str  # Name/ID wie im Screenshot erkannt
    seat_number: int
    position: Position | None
    starting_stack: float | None
    hole_cards: list[Card] = field(default_factory=list)  # nur für uns selbst i.d.R. bekannt
    is_hero: bool = False
    result: float | None = None  # Gewinn/Verlust dieser Hand, falls ermittelbar
    went_to_showdown: bool = False
    won_at_showdown: bool | None = None


@dataclass
class Hand:
    """Eine vollständig zusammengeführte Hand (über alle Streets hinweg)."""

    hand_id: str
    tournament_id: str | None
    table_name: str | None
    timestamp: datetime | None
    small_blind: float | None
    big_blind: float | None
    seats: list[PlayerSeat] = field(default_factory=list)
    board: dict[Street, list[Card]] = field(default_factory=dict)
    actions: list[Action] = field(default_factory=list)
    pot_by_street: dict[Street, float] = field(default_factory=dict)
    source_screenshots: list[str] = field(default_factory=list)  # Dateipfade zur Nachvollziehbarkeit

    def seat_by_player(self, player_id: str) -> PlayerSeat | None:
        return next((s for s in self.seats if s.player_id == player_id), None)

    def actions_on_street(self, street: Street) -> list[Action]:
        return sorted(
            (a for a in self.actions if a.street == street), key=lambda a: a.order
        )

    def final_board(self) -> list[Card]:
        for street in (Street.RIVER, Street.TURN, Street.FLOP):
            if street in self.board:
                return self.board[street]
        return []
