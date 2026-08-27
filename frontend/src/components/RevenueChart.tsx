import { useState } from "react";
import type { RevenueByPeriodEntry } from "@pulse/shared";

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + " €";
}

function formatPeriodLabel(periodStart: string): string {
  const d = new Date(periodStart);
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
}

function niceMax(value: number): number {
  if (value <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

const GRID_STEPS = [0, 0.25, 0.5, 0.75, 1];

export function RevenueChart({ data }: { data: RevenueByPeriodEntry[] }) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return <div className="empty-state">Keine Umsätze im gewählten Zeitraum.</div>;
  }

  const maxValue = niceMax(Math.max(...data.map((d) => d.revenueCents)));
  const maxIndex = data.reduce((best, d, i) => (d.revenueCents > data[best].revenueCents ? i : best), 0);

  return (
    <div className="revenue-chart-wrap">
      <div className="revenue-chart-title">Umsatz nach Zeitraum</div>
      <div className="revenue-chart-plot">
        {GRID_STEPS.map((g) => (
          <div key={g} className="revenue-chart-gridline" style={{ bottom: `${g * 100}%` }}>
            <span className="revenue-chart-axis-label revenue-chart-y-label">{formatCents(Math.round(maxValue * g))}</span>
          </div>
        ))}
        {data.map((entry, i) => {
          const heightPct = maxValue > 0 && entry.revenueCents > 0 ? Math.max((entry.revenueCents / maxValue) * 100, 1.5) : 0;
          return (
            <div
              key={entry.periodStart}
              className="revenue-chart-bar-slot"
              style={{ left: `${(i / data.length) * 100}%`, width: `${100 / data.length}%` }}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered((h) => (h === i ? null : h))}
            >
              {i === maxIndex && entry.revenueCents > 0 && (
                <div className="revenue-chart-value-label" style={{ bottom: `calc(${heightPct}% + 6px)` }}>
                  {formatCents(entry.revenueCents)}
                </div>
              )}
              <div className={`revenue-chart-bar${hovered === i ? " hovered" : ""}`} style={{ height: `${heightPct}%` }} />
              <div className="revenue-chart-axis-label revenue-chart-x-label">{formatPeriodLabel(entry.periodStart)}</div>
              {hovered === i && (
                <div className="revenue-chart-tooltip">
                  <strong>{formatCents(entry.revenueCents)}</strong>
                  <span>{formatPeriodLabel(entry.periodStart)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
