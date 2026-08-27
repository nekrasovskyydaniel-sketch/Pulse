import type { FastifyInstance } from "fastify";
import { createPatientInputSchema, updatePatientInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { encryptNullable } from "../../lib/crypto.js";
import { toPatientDto } from "../../lib/serialize.js";
import { writeAuditLog } from "../audit/audit.js";

export default async function patientsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  // GET /api/patients?search=&favoritesOnly=true
  fastify.get("/api/patients", { preHandler: fastify.requirePermission("patients:read") }, async (request) => {
    const { organizationId } = request.user;
    const query = request.query as { search?: string; favoritesOnly?: string };

    const patients = await prisma.patient.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(query.favoritesOnly === "true" ? { isFavorite: true } : {}),
        ...(query.search
          ? {
              OR: [
                { firstName: { contains: query.search, mode: "insensitive" } },
                { lastName: { contains: query.search, mode: "insensitive" } },
                { email: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });

    await writeAuditLog({ organizationId, userId: request.user.sub, action: "LIST", entityType: "Patient" });

    return patients.map(toPatientDto);
  });

  fastify.get("/api/patients/:id", { preHandler: fastify.requirePermission("patients:read") }, async (request, reply) => {
    const { organizationId } = request.user;
    const { id } = request.params as { id: string };

    const patient = await prisma.patient.findFirst({ where: { id, organizationId, deletedAt: null } });
    if (!patient) {
      return reply.code(404).send({ error: "NotFound" });
    }

    await writeAuditLog({
      organizationId,
      userId: request.user.sub,
      action: "READ",
      entityType: "Patient",
      entityId: id,
    });

    return toPatientDto(patient);
  });

  fastify.post("/api/patients", { preHandler: fastify.requirePermission("patients:write") }, async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const parsed = createPatientInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const patient = await prisma.patient.create({
      data: {
        organizationId,
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfBirth: new Date(input.dateOfBirth),
        sex: input.sex,
        phone: input.phone ?? null,
        email: input.email ?? null,
        addressLine: input.addressLine ?? null,
        insuranceNumberEnc: encryptNullable(input.insuranceNumber),
        allergiesEnc: encryptNullable(input.allergies),
        notesEnc: encryptNullable(input.notes),
        isFavorite: input.isFavorite,
      },
    });

    await writeAuditLog({
      organizationId,
      userId,
      action: "CREATE",
      entityType: "Patient",
      entityId: patient.id,
    });

    return reply.code(201).send(toPatientDto(patient));
  });

  fastify.patch(
    "/api/patients/:id",
    { preHandler: fastify.requirePermission("patients:write") },
    async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const parsed = updatePatientInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const existing = await prisma.patient.findFirst({ where: { id, organizationId, deletedAt: null } });
    if (!existing) {
      return reply.code(404).send({ error: "NotFound" });
    }

    const patient = await prisma.patient.update({
      where: { id },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.dateOfBirth !== undefined ? { dateOfBirth: new Date(input.dateOfBirth) } : {}),
        ...(input.sex !== undefined ? { sex: input.sex } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.addressLine !== undefined ? { addressLine: input.addressLine } : {}),
        ...(input.insuranceNumber !== undefined
          ? { insuranceNumberEnc: encryptNullable(input.insuranceNumber) }
          : {}),
        ...(input.allergies !== undefined ? { allergiesEnc: encryptNullable(input.allergies) } : {}),
        ...(input.notes !== undefined ? { notesEnc: encryptNullable(input.notes) } : {}),
        ...(input.isFavorite !== undefined ? { isFavorite: input.isFavorite } : {}),
      },
    });

    await writeAuditLog({
      organizationId,
      userId,
      action: "UPDATE",
      entityType: "Patient",
      entityId: patient.id,
    });

    return toPatientDto(patient);
  });

  // Soft delete — retains data under a deletion timestamp instead of a hard
  // delete, per the Löschkonzept anticipated for Phase 6.
  fastify.delete(
    "/api/patients/:id",
    { preHandler: fastify.requirePermission("patients:write") },
    async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const existing = await prisma.patient.findFirst({ where: { id, organizationId, deletedAt: null } });
    if (!existing) {
      return reply.code(404).send({ error: "NotFound" });
    }

    await prisma.patient.update({ where: { id }, data: { deletedAt: new Date() } });

    await writeAuditLog({
      organizationId,
      userId,
      action: "DELETE",
      entityType: "Patient",
      entityId: id,
    });

    return reply.code(204).send();
  });
}
