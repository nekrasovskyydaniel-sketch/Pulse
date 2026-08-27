import type { FastifyInstance } from "fastify";
import { createCaseInputSchema, updateCaseInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { toCaseDto } from "../../lib/serialize.js";
import { writeAuditLog } from "../audit/audit.js";

export default async function casesRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  // GET /api/cases?patientId=...
  fastify.get("/api/cases", { preHandler: fastify.requirePermission("cases:read") }, async (request) => {
    const { organizationId } = request.user;
    const { patientId } = request.query as { patientId?: string };

    const cases = await prisma.case.findMany({
      where: { organizationId, ...(patientId ? { patientId } : {}) },
      orderBy: { openedAt: "desc" },
    });

    await writeAuditLog({ organizationId, userId: request.user.sub, action: "LIST", entityType: "Case" });

    return cases.map(toCaseDto);
  });

  fastify.get(
    "/api/cases/:id",
    { preHandler: fastify.requirePermission("cases:read") },
    async (request, reply) => {
      const { organizationId } = request.user;
      const { id } = request.params as { id: string };

      const found = await prisma.case.findFirst({ where: { id, organizationId } });
      if (!found) {
        return reply.code(404).send({ error: "NotFound" });
      }

      await writeAuditLog({
        organizationId,
        userId: request.user.sub,
        action: "READ",
        entityType: "Case",
        entityId: id,
      });

      return toCaseDto(found);
    },
  );

  fastify.post("/api/cases", { preHandler: fastify.requirePermission("cases:write") }, async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const parsed = createCaseInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const patient = await prisma.patient.findFirst({
      where: { id: input.patientId, organizationId, deletedAt: null },
    });
    if (!patient) {
      return reply.code(404).send({ error: "PatientNotFound" });
    }

    const created = await prisma.case.create({
      data: {
        organizationId,
        patientId: input.patientId,
        title: input.title,
        description: input.description ?? null,
      },
    });

    await writeAuditLog({ organizationId, userId, action: "CREATE", entityType: "Case", entityId: created.id });

    return reply.code(201).send(toCaseDto(created));
  });

  fastify.patch(
    "/api/cases/:id",
    { preHandler: fastify.requirePermission("cases:write") },
    async (request, reply) => {
      const { organizationId, sub: userId } = request.user;
      const { id } = request.params as { id: string };

      const parsed = updateCaseInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
      }
      const input = parsed.data;

      const existing = await prisma.case.findFirst({ where: { id, organizationId } });
      if (!existing) {
        return reply.code(404).send({ error: "NotFound" });
      }

      const isClosing = input.status === "CLOSED" && existing.status !== "CLOSED";
      const isReopening = input.status === "OPEN" && existing.status !== "OPEN";

      const updated = await prisma.case.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(isClosing ? { closedAt: new Date() } : {}),
          ...(isReopening ? { closedAt: null } : {}),
        },
      });

      await writeAuditLog({ organizationId, userId, action: "UPDATE", entityType: "Case", entityId: id });

      return toCaseDto(updated);
    },
  );
}
