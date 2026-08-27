import type { FastifyInstance } from "fastify";
import { createAppointmentInputSchema, updateAppointmentInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { encryptNullable } from "../../lib/crypto.js";
import { toAppointmentDto } from "../../lib/serialize.js";
import { writeAuditLog } from "../audit/audit.js";

async function findConflicts(params: {
  organizationId: string;
  doctorId: string;
  startTime: Date;
  endTime: Date;
  excludeId?: string;
}) {
  const { organizationId, doctorId, startTime, endTime, excludeId } = params;
  return prisma.appointment.findMany({
    where: {
      organizationId,
      doctorId,
      status: { notIn: ["CANCELLED"] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
      // overlap: existing.startTime < newEnd AND existing.endTime > newStart
      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
  });
}

export default async function appointmentsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  // GET /api/appointments?from=ISO&to=ISO&doctorId=&patientId=
  fastify.get(
    "/api/appointments",
    { preHandler: fastify.requirePermission("appointments:read") },
    async (request, reply) => {
      const { organizationId } = request.user;
      const query = request.query as { from?: string; to?: string; doctorId?: string; patientId?: string };

      if (!query.from || !query.to) {
        return reply.code(400).send({ error: "ValidationError", details: "from and to query params are required" });
      }

      const appointments = await prisma.appointment.findMany({
        where: {
          organizationId,
          startTime: { lt: new Date(query.to) },
          endTime: { gt: new Date(query.from) },
          ...(query.doctorId ? { doctorId: query.doctorId } : {}),
          ...(query.patientId ? { patientId: query.patientId } : {}),
        },
        orderBy: { startTime: "asc" },
      });

      return appointments.map(toAppointmentDto);
    },
  );

  fastify.get(
    "/api/appointments/:id",
    { preHandler: fastify.requirePermission("appointments:read") },
    async (request, reply) => {
      const { organizationId } = request.user;
      const { id } = request.params as { id: string };

      const found = await prisma.appointment.findFirst({ where: { id, organizationId } });
      if (!found) {
        return reply.code(404).send({ error: "NotFound" });
      }
      return toAppointmentDto(found);
    },
  );

  fastify.post("/api/appointments", { preHandler: fastify.requirePermission("appointments:write") }, async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { force } = request.query as { force?: string };

    const parsed = createAppointmentInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const input = parsed.data;
    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);

    const patient = await prisma.patient.findFirst({
      where: { id: input.patientId, organizationId, deletedAt: null },
    });
    if (!patient) {
      return reply.code(404).send({ error: "PatientNotFound" });
    }

    const doctor = await prisma.user.findFirst({ where: { id: input.doctorId, organizationId } });
    if (!doctor) {
      return reply.code(404).send({ error: "DoctorNotFound" });
    }

    if (force !== "true") {
      const conflicts = await findConflicts({ organizationId, doctorId: input.doctorId, startTime, endTime });
      if (conflicts.length > 0) {
        return reply.code(409).send({ error: "SchedulingConflict", conflicts: conflicts.map(toAppointmentDto) });
      }
    }

    const created = await prisma.appointment.create({
      data: {
        organizationId,
        patientId: input.patientId,
        caseId: input.caseId ?? null,
        doctorId: input.doctorId,
        title: input.title,
        type: input.type,
        status: input.status,
        startTime,
        endTime,
        notesEnc: encryptNullable(input.notes),
      },
    });

    await writeAuditLog({
      organizationId,
      userId,
      action: "CREATE",
      entityType: "Appointment",
      entityId: created.id,
    });

    return reply.code(201).send(toAppointmentDto(created));
  });

  fastify.patch(
    "/api/appointments/:id",
    { preHandler: fastify.requirePermission("appointments:write") },
    async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };
    const { force } = request.query as { force?: string };

    const parsed = updateAppointmentInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const existing = await prisma.appointment.findFirst({ where: { id, organizationId } });
    if (!existing) {
      return reply.code(404).send({ error: "NotFound" });
    }

    const doctorId = input.doctorId ?? existing.doctorId;
    const startTime = input.startTime ? new Date(input.startTime) : existing.startTime;
    const endTime = input.endTime ? new Date(input.endTime) : existing.endTime;

    if (endTime <= startTime) {
      return reply.code(400).send({ error: "ValidationError", details: "endTime must be after startTime" });
    }

    if (force !== "true") {
      const conflicts = await findConflicts({ organizationId, doctorId, startTime, endTime, excludeId: id });
      if (conflicts.length > 0) {
        return reply.code(409).send({ error: "SchedulingConflict", conflicts: conflicts.map(toAppointmentDto) });
      }
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        ...(input.caseId !== undefined ? { caseId: input.caseId } : {}),
        ...(input.doctorId !== undefined ? { doctorId: input.doctorId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.startTime !== undefined ? { startTime } : {}),
        ...(input.endTime !== undefined ? { endTime } : {}),
        ...(input.notes !== undefined ? { notesEnc: encryptNullable(input.notes) } : {}),
      },
    });

    await writeAuditLog({
      organizationId,
      userId,
      action: "UPDATE",
      entityType: "Appointment",
      entityId: id,
    });

    return toAppointmentDto(updated);
  });

  fastify.delete(
    "/api/appointments/:id",
    { preHandler: fastify.requirePermission("appointments:write") },
    async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const existing = await prisma.appointment.findFirst({ where: { id, organizationId } });
    if (!existing) {
      return reply.code(404).send({ error: "NotFound" });
    }

    await prisma.appointment.update({ where: { id }, data: { status: "CANCELLED" } });

    await writeAuditLog({
      organizationId,
      userId,
      action: "CANCEL",
      entityType: "Appointment",
      entityId: id,
    });

    return reply.code(204).send();
  });
}
