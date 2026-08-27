import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";

interface AuditEntry {
  organizationId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Writes an audit log entry. Fire-and-forget by design at this stage
 * (Phase 1): callers should not let a logging failure block the request.
 * Phase 2 wires this into a request-scoped middleware that runs on every
 * patient-data access, per the DSGVO nachweisbarkeit requirement.
 */
export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: entry.organizationId,
        userId: entry.userId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ? (entry.metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Failed to write audit log", err);
  }
}
