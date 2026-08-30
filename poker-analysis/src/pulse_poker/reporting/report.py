"""Session-/Gesamt-Report als HTML (interaktiv, plotly) oder PDF (statisch,
matplotlib) — Export gemäß Aufgabenstellung.
"""

from __future__ import annotations

from pathlib import Path

from jinja2 import Template
from matplotlib.backends.backend_pdf import PdfPages

from pulse_poker.classify.player_types import ClassificationResult
from pulse_poker.reporting.charts import positional_heatmap_matplotlib, positional_heatmap_plotly
from pulse_poker.stats.engine import PlayerStats
from pulse_poker.stats.gto_reference import Leak

_HTML_TEMPLATE = Template(
    """
<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Report — {{ player_id }}</title>
<style>
  body { font-family: -apple-system, Arial, sans-serif; margin: 2rem; background: #0c1f14; color: #eee; }
  h1, h2 { color: #fff; }
  table { border-collapse: collapse; margin-bottom: 1.5rem; }
  td, th { border: 1px solid #444; padding: 4px 10px; text-align: left; }
  .leak { background: #3a2222; border-left: 4px solid #d9534f; padding: 8px 12px; margin: 6px 0; }
  .ok { color: #7ec97e; }
  .type-badge { display: inline-block; padding: 4px 10px; background: #234; border-radius: 4px; }
</style>
</head>
<body>
<h1>Report: {{ player_id }}</h1>
<p>Erfasste Hände: {{ stats.hands_played }} &nbsp; | &nbsp;
   Spielertyp: <span class="type-badge">{{ classification.player_type.value }}</span></p>
<p><em>{{ classification.reasoning }}</em></p>

<h2>Kennzahlen (gesamt)</h2>
<table>
<tr><th>Stat</th><th>Wert</th></tr>
<tr><td>VPIP</td><td>{{ stats.vpip.pct }}%</td></tr>
<tr><td>PFR</td><td>{{ stats.pfr.pct }}%</td></tr>
<tr><td>ATS</td><td>{{ stats.ats.pct }}%</td></tr>
<tr><td>3-Bet%</td><td>{{ stats.three_bet.pct }}%</td></tr>
<tr><td>Fold-to-3-Bet%</td><td>{{ stats.fold_to_three_bet.pct }}%</td></tr>
<tr><td>C-Bet Flop%</td><td>{{ stats.cbet[Street.FLOP].pct }}%</td></tr>
<tr><td>WTSD%</td><td>{{ stats.wtsd.pct }}%</td></tr>
<tr><td>W$SD%</td><td>{{ stats.wsd.pct }}%</td></tr>
<tr><td>Aggression Factor</td><td>{{ stats.af }}</td></tr>
<tr><td>Aggression Frequency</td><td>{{ stats.afq }}%</td></tr>
</table>

<h2>Leaks</h2>
{% if leaks %}
  {% for leak in leaks %}
  <div class="leak">{{ leak }}</div>
  {% endfor %}
{% else %}
  <p class="ok">Keine deutlichen Abweichungen von den Referenzwerten gefunden.</p>
{% endif %}

<h2>Positionale Aufschlüsselung (VPIP/PFR)</h2>
{{ heatmap_div | safe }}

</body>
</html>
"""
)


def generate_html_report(
    player_id: str,
    stats: PlayerStats,
    leaks: list[Leak],
    classification: ClassificationResult,
    out_path: str | Path,
) -> Path:
    from pulse_poker.model.domain import Street  # lokal, um Jinja-Kontext klein zu halten

    heatmap_fig = positional_heatmap_plotly(stats)
    heatmap_div = heatmap_fig.to_html(full_html=False, include_plotlyjs="cdn")

    html = _HTML_TEMPLATE.render(
        player_id=player_id,
        stats=stats,
        leaks=[str(leak) for leak in leaks],
        classification=classification,
        heatmap_div=heatmap_div,
        Street=Street,
    )
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")
    return out_path


def generate_pdf_report(
    player_id: str,
    stats: PlayerStats,
    leaks: list[Leak],
    classification: ClassificationResult,
    out_path: str | Path,
) -> Path:
    import matplotlib.figure

    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    with PdfPages(out_path) as pdf:
        fig = matplotlib.figure.Figure(figsize=(8.27, 11.69))  # A4
        ax = fig.add_subplot(111)
        ax.axis("off")
        lines = [
            f"Report: {player_id}",
            f"Erfasste Hände: {stats.hands_played}",
            f"Spielertyp: {classification.player_type.value}",
            f"  {classification.reasoning}",
            "",
            "Kennzahlen:",
            f"  VPIP: {stats.vpip.pct}%   PFR: {stats.pfr.pct}%   ATS: {stats.ats.pct}%",
            f"  3-Bet%: {stats.three_bet.pct}%   Fold-to-3-Bet%: {stats.fold_to_three_bet.pct}%",
            f"  WTSD%: {stats.wtsd.pct}%   W$SD%: {stats.wsd.pct}%",
            f"  Aggression Factor: {stats.af}   Aggression Frequency: {stats.afq}%",
            "",
            "Leaks:",
        ]
        if leaks:
            lines += [f"  - {leak}" for leak in leaks]
        else:
            lines.append("  Keine deutlichen Abweichungen von den Referenzwerten gefunden.")

        ax.text(0.02, 0.98, "\n".join(lines), va="top", ha="left", fontsize=10, wrap=True, transform=ax.transAxes)
        pdf.savefig(fig)

        pdf.savefig(positional_heatmap_matplotlib(stats))

    return out_path
