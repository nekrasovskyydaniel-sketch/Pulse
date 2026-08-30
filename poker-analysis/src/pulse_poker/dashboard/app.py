"""Streamlit-Dashboard: Session-/Gesamt-Report über alle in der DB
gespeicherten Hände.

Start:
    streamlit run src/pulse_poker/dashboard/app.py -- --db data/poker.db

(Der Teil nach `--` wird an das Skript durchgereicht.)
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # src/ auf den Pfad, falls nicht installiert

from pulse_poker.classify.bet_sizing import analyze_bet_sizing
from pulse_poker.classify.player_types import classify_player
from pulse_poker.model import db as db_module
from pulse_poker.model.domain import Action, ActionType, Card, Hand, PlayerSeat, Position, Street
from pulse_poker.reporting.charts import positional_heatmap_plotly
from pulse_poker.reporting.report import generate_html_report, generate_pdf_report
from pulse_poker.stats.engine import compute_player_stats
from pulse_poker.stats.gto_reference import detect_leaks, detect_positional_leaks


def _load_hands_from_db(db_path: str) -> list[Hand]:
    """Baut wieder Hand-Domänenobjekte aus der DB, für die Stat-Engine."""

    with db_module.session(db_path) as conn:
        hands_df, seats_df, actions_df = db_module.load_hands_df(conn)

    hands: list[Hand] = []
    for _, row in hands_df.iterrows():
        hand = Hand(
            hand_id=row["hand_id"],
            tournament_id=row["tournament_id"],
            table_name=row["table_name"],
            timestamp=None,
            small_blind=row["small_blind"],
            big_blind=row["big_blind"],
        )
        for street, col in ((Street.FLOP, "board_flop"), (Street.TURN, "board_turn"), (Street.RIVER, "board_river")):
            if pd.notna(row[col]):
                hand.board[street] = [Card.parse(t) for t in row[col].split()]

        for _, seat_row in seats_df[seats_df["hand_id"] == row["hand_id"]].iterrows():
            hand.seats.append(
                PlayerSeat(
                    player_id=seat_row["player_id"],
                    seat_number=seat_row["seat_number"],
                    position=Position(seat_row["position"]) if pd.notna(seat_row["position"]) else None,
                    starting_stack=seat_row["starting_stack"],
                    hole_cards=(
                        [Card.parse(t) for t in seat_row["hole_cards"].split()]
                        if pd.notna(seat_row["hole_cards"])
                        else []
                    ),
                    is_hero=bool(seat_row["is_hero"]),
                    went_to_showdown=bool(seat_row["went_to_showdown"]),
                    won_at_showdown=None if pd.isna(seat_row["won_at_showdown"]) else bool(seat_row["won_at_showdown"]),
                )
            )

        for _, action_row in actions_df[actions_df["hand_id"] == row["hand_id"]].iterrows():
            hand.actions.append(
                Action(
                    player_id=action_row["player_id"],
                    street=Street(action_row["street"]),
                    action_type=ActionType(action_row["action_type"]),
                    amount=action_row["amount"],
                    order=action_row["action_order"],
                )
            )
        hands.append(hand)
    return hands


def main() -> None:
    st.set_page_config(page_title="GGPoker Screenshot-Analyse", layout="wide")
    st.title("GGPoker Turnier-Analyse (aus Screenshots)")
    st.caption(
        "Reine Post-Session-Analyse abgeschlossener Turniere — keine Live-Kopplung. "
        "Datenqualität hängt von der OCR-Erkennung/Review der importierten Screenshots ab."
    )

    db_path = st.sidebar.text_input("Datenbank-Pfad", value=str(db_module.DEFAULT_DB_PATH))
    if not Path(db_path).exists():
        st.warning(
            f"Keine Datenbank unter {db_path} gefunden. Erst Screenshots importieren "
            "(siehe scripts/import_batch.py)."
        )
        return

    hands = _load_hands_from_db(db_path)
    if not hands:
        st.info("Keine Hände in der Datenbank. Erst Screenshots importieren.")
        return

    all_stats = compute_player_stats(hands)
    player_ids = sorted(all_stats.keys())

    st.sidebar.metric("Erfasste Hände", len(hands))
    st.sidebar.metric("Erfasste Spieler", len(player_ids))

    selected_player = st.sidebar.selectbox("Spieler", player_ids)
    stats = all_stats[selected_player]

    col1, col2, col3, col4 = st.columns(4)
    col1.metric("VPIP", f"{stats.vpip.pct}%" if stats.vpip.pct is not None else "–")
    col2.metric("PFR", f"{stats.pfr.pct}%" if stats.pfr.pct is not None else "–")
    col3.metric("3-Bet%", f"{stats.three_bet.pct}%" if stats.three_bet.pct is not None else "–")
    col4.metric("AF", f"{stats.af}" if stats.af is not None else "–")

    classification = classify_player(stats)
    st.subheader(f"Spielertyp: {classification.player_type.value}")
    st.write(classification.reasoning)

    st.subheader("Leaks")
    leaks = detect_leaks(stats)
    if leaks:
        for leak in leaks:
            st.error(str(leak))
    else:
        st.success("Keine deutlichen Abweichungen von den Referenzwerten gefunden.")

    positional_leaks = detect_positional_leaks(stats)
    for position, messages in positional_leaks.items():
        for message in messages:
            st.warning(message)

    st.subheader("Positionale Aufschlüsselung")
    st.plotly_chart(positional_heatmap_plotly(stats), use_container_width=True)

    st.subheader("Bet-Sizing-Muster")
    bet_profile = analyze_bet_sizing(hands, selected_player)
    if bet_profile.total_bets:
        st.write(pd.DataFrame(bet_profile.counts_by_street).fillna(0).astype(int))
        for note in bet_profile.notes():
            st.info(note)
    else:
        st.write("Keine Bet/Raise-Aktionen mit bekanntem Pot-Bezug erfasst.")

    st.subheader("Export")
    export_dir = Path("data/reports")
    export_dir.mkdir(parents=True, exist_ok=True)
    if st.button("HTML-Report erzeugen"):
        path = generate_html_report(selected_player, stats, leaks, classification, export_dir / f"{selected_player}.html")
        st.success(f"Geschrieben: {path}")
    if st.button("PDF-Report erzeugen"):
        path = generate_pdf_report(selected_player, stats, leaks, classification, export_dir / f"{selected_player}.pdf")
        st.success(f"Geschrieben: {path}")


if __name__ == "__main__":
    main()
