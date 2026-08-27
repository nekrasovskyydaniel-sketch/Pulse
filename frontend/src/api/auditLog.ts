import type { AuditLogEntry } from "@pulse/shared";
import { apiFetch } from "./client.js";

export interface AuditLogPage {
  entries: AuditLogEntry[];
  nextCursor: string | null;
}

export function listAuditLog(cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return apiFetch<AuditLogPage>(`/audit-logs${qs}`);
}
