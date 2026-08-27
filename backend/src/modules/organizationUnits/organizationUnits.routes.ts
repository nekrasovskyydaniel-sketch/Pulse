import type { FastifyInstance } from "fastify";
import { createOrganizationUnitInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { toOrganizationUnitDto } from "../../lib/serialize.js";
import { writeAuditLog } from "../audit/audit.js";

export default async function organizationUnitsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);
  fastify.addHook("preHandler", fastify.requirePermission("org_units:manage"));

  fastify.get("/api/organization-units", async (request) => {
    const { organizationId } = request.user;
    const units = await prisma.organizationUnit.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
    });
    return units.map(toOrganizationUnitDto);
  });

  fastify.post("/api/organization-units", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const parsed = createOrganizationUnitInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }

    const existing = await prisma.organizationUnit.findFirst({
      where: { organizationId, name: parsed.data.name },
    });
    if (existing) {
      return reply.code(409).send({ error: "OrganizationUnitAlreadyExists" });
    }

    const created = await prisma.organizationUnit.create({
      data: { organizationId, name: parsed.data.name },
    });

    await writeAuditLog({
      organizationId,
      userId,
      action: "CREATE",
      entityType: "OrganizationUnit",
      entityId: created.id,
    });

    return reply.code(201).send(toOrganizationUnitDto(created));
  });

  fastify.delete("/api/organization-units/:id", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const existing = await prisma.organizationUnit.findFirst({ where: { id, organizationId } });
    if (!existing) {
      return reply.code(404).send({ error: "NotFound" });
    }

    await prisma.organizationUnit.delete({ where: { id } });

    await writeAuditLog({
      organizationId,
      userId,
      action: "DELETE",
      entityType: "OrganizationUnit",
      entityId: id,
    });

    return reply.code(204).send();
  });
}
