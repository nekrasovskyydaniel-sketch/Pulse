import type { FastifyInstance } from "fastify";
import { PERMISSIONS, updateRolePermissionsInputSchema, type Role as RoleDto } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { writeAuditLog } from "../audit/audit.js";

export default async function rolesRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);
  fastify.addHook("preHandler", fastify.requirePermission("roles:manage"));

  fastify.get("/api/permissions", async () => {
    return PERMISSIONS;
  });

  fastify.get("/api/roles", async (request) => {
    const { organizationId } = request.user;
    const roles = await prisma.role.findMany({
      where: { organizationId },
      include: { rolePermissions: { include: { permission: true } } },
      orderBy: { name: "asc" },
    });

    const dtos: RoleDto[] = roles.map((role) => ({
      id: role.id,
      organizationId: role.organizationId,
      name: role.name,
      isSystem: role.isSystem,
      permissions: role.rolePermissions.map((rp) => rp.permission.key),
    }));
    return dtos;
  });

  fastify.patch("/api/roles/:id/permissions", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const parsed = updateRolePermissionsInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const { permissionKey, enabled } = parsed.data;

    const role = await prisma.role.findFirst({ where: { id, organizationId } });
    if (!role) {
      return reply.code(404).send({ error: "NotFound" });
    }

    const permission = await prisma.permission.findUnique({ where: { key: permissionKey } });
    if (!permission) {
      return reply.code(404).send({ error: "PermissionNotFound" });
    }

    if (enabled) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: id, permissionId: permission.id } },
        update: {},
        create: { roleId: id, permissionId: permission.id },
      });
    } else {
      await prisma.rolePermission
        .delete({ where: { roleId_permissionId: { roleId: id, permissionId: permission.id } } })
        .catch(() => undefined);
    }

    await writeAuditLog({
      organizationId,
      userId,
      action: enabled ? "GRANT_PERMISSION" : "REVOKE_PERMISSION",
      entityType: "Role",
      entityId: id,
      metadata: { permissionKey },
    });

    const updatedRole = await prisma.role.findUniqueOrThrow({
      where: { id },
      include: { rolePermissions: { include: { permission: true } } },
    });

    const dto: RoleDto = {
      id: updatedRole.id,
      organizationId: updatedRole.organizationId,
      name: updatedRole.name,
      isSystem: updatedRole.isSystem,
      permissions: updatedRole.rolePermissions.map((rp) => rp.permission.key),
    };
    return dto;
  });
}
