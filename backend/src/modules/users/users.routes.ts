import type { FastifyInstance } from "fastify";
import { createUserInputSchema, setUserRolesInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { hashPassword } from "../../lib/auth.js";
import { toAdminUserDto, toUserDto } from "../../lib/serialize.js";
import { writeAuditLog } from "../audit/audit.js";

async function loadRoleIds(userId: string): Promise<string[]> {
  const userRoles = await prisma.userRole.findMany({ where: { userId }, select: { roleId: true } });
  return userRoles.map((ur) => ur.roleId);
}

export default async function usersRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  // GET /api/users — used by the frontend to populate doctor pickers.
  // Intentionally available to any authenticated user in the organization.
  fastify.get("/api/users", async (request) => {
    const { organizationId } = request.user;
    const users = await prisma.user.findMany({
      where: { organizationId },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
    return users.map(toUserDto);
  });

  // --- Admin: user + role management (requires users:manage) ---------------

  fastify.get(
    "/api/admin/users",
    { preHandler: fastify.requirePermission("users:manage") },
    async (request) => {
      const { organizationId } = request.user;
      const users = await prisma.user.findMany({
        where: { organizationId },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      });
      return Promise.all(users.map(async (user) => toAdminUserDto(user, await loadRoleIds(user.id))));
    },
  );

  fastify.post(
    "/api/admin/users",
    { preHandler: fastify.requirePermission("users:manage") },
    async (request, reply) => {
      const { organizationId, sub: actingUserId } = request.user;
      const parsed = createUserInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
      }
      const input = parsed.data;

      const existing = await prisma.user.findUnique({ where: { email: input.email } });
      if (existing) {
        return reply.code(409).send({ error: "EmailAlreadyRegistered" });
      }

      const roles =
        input.roleIds.length > 0
          ? await prisma.role.findMany({ where: { id: { in: input.roleIds }, organizationId } })
          : [];
      if (roles.length !== input.roleIds.length) {
        return reply.code(400).send({ error: "InvalidRoleIds" });
      }

      const passwordHash = await hashPassword(input.password);

      const user = await prisma.user.create({
        data: {
          organizationId,
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          role: "STAFF",
          userRoles: { create: input.roleIds.map((roleId) => ({ roleId })) },
        },
      });

      await writeAuditLog({
        organizationId,
        userId: actingUserId,
        action: "CREATE",
        entityType: "User",
        entityId: user.id,
      });

      return reply.code(201).send(toAdminUserDto(user, input.roleIds));
    },
  );

  fastify.patch(
    "/api/admin/users/:id/roles",
    { preHandler: fastify.requirePermission("users:manage") },
    async (request, reply) => {
      const { organizationId, sub: actingUserId } = request.user;
      const { id } = request.params as { id: string };

      const parsed = setUserRolesInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
      }
      const { roleIds } = parsed.data;

      const user = await prisma.user.findFirst({ where: { id, organizationId } });
      if (!user) {
        return reply.code(404).send({ error: "NotFound" });
      }

      const roles =
        roleIds.length > 0 ? await prisma.role.findMany({ where: { id: { in: roleIds }, organizationId } }) : [];
      if (roles.length !== roleIds.length) {
        return reply.code(400).send({ error: "InvalidRoleIds" });
      }

      await prisma.$transaction([
        prisma.userRole.deleteMany({ where: { userId: id } }),
        prisma.userRole.createMany({ data: roleIds.map((roleId) => ({ userId: id, roleId })) }),
      ]);

      await writeAuditLog({
        organizationId,
        userId: actingUserId,
        action: "SET_ROLES",
        entityType: "User",
        entityId: id,
        metadata: { roleIds },
      });

      return toAdminUserDto(user, roleIds);
    },
  );
}
