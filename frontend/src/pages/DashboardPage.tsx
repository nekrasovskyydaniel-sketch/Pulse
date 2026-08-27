import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as statsApi from "../api/stats.js";
import { RevenueChart } from "../components/RevenueChart.js";

type PresetId = "7d" | "30d" | "90d" | "month";

const PRESETS: { id: PresetId; label: string }[] = [
  { id: "7d", label: "Letzte 7 Tage" },
  { id: "30d", label: "Letzte 30 Tage" },
  { id: "90d", label: "Letzte 90 Tage" },
  { id: "month", label: "Dieser Monat" },
];

function rangeForPreset(preset: PresetId): { from: string; to: string; granularity: "day" | "week" | "month" } {
  const now = new Date();
  const to = new Date(now.getTime() + 24 * 60 * 60 * 1000); // include today fully
  if (preset === "month") {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: from.toISOString(), to: to.toISOString(), granularity: "day" };
  }
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString(), granularity: days > 60 ? "week" : "day" };
}

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}

function formatHours(minutes: number): string {
  return (minutes / 60).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Std.";
}

export function DashboardPage() {
  const [preset, setPreset] = useState<PresetId>("30d");
  const range = useMemo(() => rangeForPreset(preset), [preset]);

  const { data: overview } = useQuery({
    queryKey: ["stats-overview", range.from, range.to],
    queryFn: () => statsApi.getOverview(range),
  });

  const { data: revenueByPeriod } = useQuery({
    queryKey: ["stats-revenue", range.from, range.to, range.granularity],
    queryFn: () => statsApi.getRevenueByPeriod(range, range.granularity),
  });

  const { data: topCodes } = useQuery({
    queryKey: ["stats-top-codes", range.from, range.to],
    queryFn: () => statsApi.getTopGoaeCodes(range),
  });

  const { data: utilization } = useQuery({
    queryKey: ["stats-utilization", range.from, range.to],
    queryFn: () => statsApi.getUtilizationByDoctor(range),
  });

  const maxBookedMinutes = Math.max(1, ...(utilization ?? []).map((u) => u.bookedMinutes));

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
      </div>

      <div className="date-range-filter">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={`toggle-chip${preset === p.id ? " active" : ""}`}
            onClick={() => setPreset(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="stat-tile-grid">
        <div className="stat-tile">
          <div className="stat-tile-label">Umsatz (bezahlt)</div>
          <div className="stat-tile-value">{overview ? formatCents(overview.revenueCents) : "…"}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile-label">Außenstände</div>
          <div className="stat-tile-value">{overview ? formatCents(overview.outstandingCents) : "…"}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile-label">Termine</div>
          <div className="stat-tile-value">{overview?.appointmentCount ?? "…"}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile-label">Neue Patienten</div>
          <div className="stat-tile-value">{overview?.newPatientCount ?? "…"}</div>
        </div>
      </div>

      <RevenueChart data={revenueByPeriod ?? []} />

      <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr", alignItems: "start" }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Häufigste GOÄ-Ziffern</h3>
          {topCodes?.length === 0 && <div className="empty-state">Keine Daten im Zeitraum.</div>}
          {topCodes && topCodes.length > 0 && (
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Ziffer</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Beschreibung</th>
                  <th style={{ textAlign: "right", padding: "6px 8px" }}>Anzahl</th>
                  <th style={{ textAlign: "right", padding: "6px 8px" }}>Umsatz</th>
                </tr>
              </thead>
              <tbody>
                {topCodes.map((c) => (
                  <tr key={c.code} style={{ borderTop: "1px solid var(--color-separator)" }}>
                    <td style={{ padding: "6px 8px" }}>{c.code}</td>
                    <td style={{ padding: "6px 8px" }}>{c.description}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right" }}>{c.count}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right" }}>{formatCents(c.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Auslastung je Behandler</h3>
          {utilization?.length === 0 && <div className="empty-state">Keine Termine im Zeitraum.</div>}
          {utilization && utilization.length > 0 && (
            <div className="ranked-bar-list">
              {utilization.map((u) => (
                <div key={u.doctorId} className="ranked-bar-row">
                  <span>{u.doctorName}</span>
                  <div className="ranked-bar-track">
                    <div className="ranked-bar-fill" style={{ width: `${(u.bookedMinutes / maxBookedMinutes) * 100}%` }} />
                  </div>
                  <span className="patient-meta">{formatHours(u.bookedMinutes)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
