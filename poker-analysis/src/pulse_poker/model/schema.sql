-- Schema für erkannte GGPoker-Turnierhände (aus Screenshot-OCR).
-- Struktur entspricht dem, was ein regulärer Hand-History-Parser liefern
-- würde, damit Stat-Engine/Reporting unabhängig von der Quelle sind.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tournaments (
    tournament_id   TEXT PRIMARY KEY,
    name            TEXT,
    buy_in          REAL,
    started_at      TEXT,
    finished_at     TEXT,
    finish_place    INTEGER,
    field_size      INTEGER,
    prize           REAL,
    notes           TEXT
);

CREATE TABLE IF NOT EXISTS players (
    player_id       TEXT PRIMARY KEY,   -- erkannter GGPoker-Anzeigename
    is_hero         INTEGER NOT NULL DEFAULT 0,
    first_seen_at   TEXT,
    last_seen_at    TEXT
);

CREATE TABLE IF NOT EXISTS hands (
    hand_id         TEXT PRIMARY KEY,
    tournament_id   TEXT REFERENCES tournaments(tournament_id),
    table_name      TEXT,
    hand_timestamp  TEXT,
    small_blind     REAL,
    big_blind       REAL,
    board_flop      TEXT,   -- "As Kd 2c"
    board_turn      TEXT,
    board_river     TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    extraction_status TEXT NOT NULL DEFAULT 'reviewed'  -- 'draft' | 'reviewed'
);

CREATE TABLE IF NOT EXISTS hand_seats (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    hand_id         TEXT NOT NULL REFERENCES hands(hand_id) ON DELETE CASCADE,
    player_id       TEXT NOT NULL REFERENCES players(player_id),
    seat_number     INTEGER NOT NULL,
    position        TEXT,               -- UTG/MP/CO/BTN/SB/BB/...
    starting_stack  REAL,
    hole_cards      TEXT,               -- "As Kd", nur wenn erkennbar (i.d.R. nur Hero)
    is_hero         INTEGER NOT NULL DEFAULT 0,
    result          REAL,
    went_to_showdown INTEGER NOT NULL DEFAULT 0,
    won_at_showdown  INTEGER,
    UNIQUE (hand_id, player_id)
);

CREATE TABLE IF NOT EXISTS hand_actions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    hand_id         TEXT NOT NULL REFERENCES hands(hand_id) ON DELETE CASCADE,
    player_id       TEXT NOT NULL REFERENCES players(player_id),
    street          TEXT NOT NULL,      -- preflop/flop/turn/river/showdown
    action_type     TEXT NOT NULL,      -- fold/check/call/bet/raise/all_in/post_sb/post_bb
    amount          REAL,
    action_order    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS hand_pots (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    hand_id         TEXT NOT NULL REFERENCES hands(hand_id) ON DELETE CASCADE,
    street          TEXT NOT NULL,
    pot_size        REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS hand_source_screenshots (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    hand_id         TEXT NOT NULL REFERENCES hands(hand_id) ON DELETE CASCADE,
    file_path       TEXT NOT NULL,
    screenshot_type TEXT NOT NULL,      -- table_snapshot / hand_summary / tournament_result
    street_hint     TEXT
);

CREATE INDEX IF NOT EXISTS idx_hand_actions_hand ON hand_actions(hand_id);
CREATE INDEX IF NOT EXISTS idx_hand_seats_player ON hand_seats(player_id);
CREATE INDEX IF NOT EXISTS idx_hands_tournament ON hands(tournament_id);
