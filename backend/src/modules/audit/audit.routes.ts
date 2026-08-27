import type { FastifyInstance } from "fastify";
import type { AuditLogEntry } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";

const PAGE_SIZE = 50;

export default async function auditLogRoutes(fastify: FastifyInstance) {
  fastify.get(
    "/api/audit-logs",
    { preHandler: [fastify.authenticate, fastify.requirePermission("audit:read")] },
    async (request) => {
      const { organizationId } = request.user;
      const { cursor } = request.query as { cursor?: string };

      const entries = await prisma.auditLog.findMany({
        where: { organizationId },
        include: { user: true },
        orderBy: { createdAt: "desc" },
        take: PAGE_SIZE,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });

      const dtos: AuditLogEntry[] = entries.map((entry) => ({
        id: entry.id,
        organizationId: entry.organizationId,
        userId: entry.userId,
        userName: entry.user ? `${entry.user.firstName} ${entry.user.lastName}` : null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        createdAt: entry.createdAt.toISOString(),
      }));

      const nextCursor = entries.length === PAGE_SIZE ? entries[entries.length - 1].id : null;

      return { entries: dtos, nextCursor };
    },
  );
}
