"""Visualisierungen für Session-/Gesamt-Reports.

Plotly für die interaktive HTML-Ausgabe, matplotlib für die statische
PDF-Ausgabe (siehe reporting/report.py) — beide operieren auf denselben
`PlayerStats`-Objekten aus stats/engine.py.
"""

from __future__ import annotations

import matplotlib.figure
import pandas as pd
import plotly.graph_objects as go

from pulse_poker.model.domain import Position
from pulse_poker.stats.engine import PlayerStats

POSITION_ORDER = [Position.UTG, Position.UTG1, Position.MP, Position.HJ, Position.CO, Position.BTN, Position.SB, Position.BB]


def _positional_matrix(stats: PlayerStats) -> pd.DataFrame:
    rows = []
    for position in POSITION_ORDER:
        pos_stats = stats.positional.get(position)
        if pos_stats is None:
            continue
        rows.append({"position": position.value, "VPIP": pos_stats.vpip.pct, "PFR": pos_stats.pfr.pct})
    return pd.DataFrame(rows).set_index("position") if rows else pd.DataFrame(columns=["VPIP", "PFR"])


def positional_heatmap_plotly(stats: PlayerStats) -> go.Figure:
    df = _positional_matrix(stats)
    fig = go.Figure(
        data=go.Heatmap(
            z=df.T.values,
            x=df.index.tolist(),
            y=df.columns.tolist(),
            colorscale="RdYlGn",
            zmin=0,
            zmax=60,
            text=df.T.values,
            texttemplate="%{text:.1f}%",
        )
    )
    fig.update_layout(title=f"VPIP/PFR nach Position — {stats.player_id}", height=300)
    return fig


def positional_heatmap_matplotlib(stats: PlayerStats) -> matplotlib.figure.Figure:
    import numpy as np

    df = _positional_matrix(stats)
    fig = matplotlib.figure.Figure(figsize=(8, 3))
    ax = fig.add_subplot(111)
    if df.empty:
        ax.text(0.5, 0.5, "Keine positionalen Daten vorhanden", ha="center", va="center")
        ax.axis("off")
        return fig
    data = df.T.values.astype(float)
    im = ax.imshow(data, cmap="RdYlGn", vmin=0, vmax=60, aspect="auto")
    ax.set_xticks(range(len(df.index)))
    ax.set_xticklabels(df.index.tolist())
    ax.set_yticks(range(len(df.columns)))
    ax.set_yticklabels(df.columns.tolist())
    for i in range(data.shape[0]):
        for j in range(data.shape[1]):
            if not np.isnan(data[i, j]):
                ax.text(j, i, f"{data[i, j]:.0f}%", ha="center", va="center")
    ax.set_title(f"VPIP/PFR nach Position — {stats.player_id}")
    fig.colorbar(im, ax=ax, fraction=0.03)
    return fig


def stat_history_chart_plotly(history: pd.DataFrame, stat_columns: list[str]) -> go.Figure:
    """`history` braucht eine 'label'-Spalte (z.B. Turnier-Datum/Name) + Stat-Spalten."""

    fig = go.Figure()
    for col in stat_columns:
        if col in history.columns:
            fig.add_trace(go.Scatter(x=history["label"], y=history[col], mode="lines+markers", name=col))
    fig.update_layout(title="Stat-Verlauf über Turniere", yaxis_title="%", height=350)
    return fig
