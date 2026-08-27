import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AuditLogEntry } from "@pulse/shared";
import * as auditLogApi from "../../api/auditLog.js";

export function AuditLogPanel() {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const currentCursor = cursors[cursors.length - 1];

  const { data } = useQuery({
    queryKey: ["audit-log", currentCursor],
    queryFn: () => auditLogApi.listAuditLog(currentCursor),
  });

  return (
    <div className="card" style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Zeitpunkt</th>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Benutzer</th>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Aktion</th>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Objekt</th>
          </tr>
        </thead>
        <tbody>
          {data?.entries.map((entry: AuditLogEntry) => (
            <tr key={entry.id} style={{ borderTop: "1px solid var(--color-separator)" }}>
              <td style={{ padding: "8px 12px" }}>{new Date(entry.createdAt).toLocaleString("de-DE")}</td>
              <td style={{ padding: "8px 12px" }}>{entry.userName ?? "—"}</td>
              <td style={{ padding: "8px 12px" }}>{entry.action}</td>
              <td style={{ padding: "8px 12px" }}>
                {entry.entityType}
                {entry.entityId ? ` · ${entry.entityId.slice(0, 8)}…` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data?.entries.length === 0 && <div className="empty-state">Keine Einträge.</div>}
      <div className="modal-actions" style={{ justifyContent: "flex-start", marginTop: 12 }}>
        {cursors.length > 1 && (
          <button className="btn btn-secondary" onClick={() => setCursors((c) => c.slice(0, -1))}>
            Zurück
          </button>
        )}
        {data?.nextCursor && (
          <button className="btn btn-secondary" onClick={() => setCursors((c) => [...c, data.nextCursor!])}>
            Weitere laden
          </button>
        )}
      </div>
    </div>
  );
}
