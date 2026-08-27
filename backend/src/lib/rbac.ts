import type { Prisma } from "@prisma/client";
import { DEFAULT_ROLES, PERMISSIONS } from "@pulse/shared";
import { prisma } from "./prisma.js";

/**
 * Idempotently upserts the code-defined permission catalog (see
 * @pulse/shared PERMISSIONS). Safe to call on every server start; runs via
 * an onReady hook in app.ts before any request is served.
 */
export async function ensurePermissionsSeeded(): Promise<void> {
  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { description: permission.description },
      create: { key: permission.key, description: permission.description },
    });
  }
}

/**
 * Creates the three default roles (Admin/Arzt/Praxispersonal) for a newly
 * registered organization, with their default permission sets. Must run
 * after ensurePermissionsSeeded (guaranteed by the onReady hook ordering).
 * Returns a map of role name -> role id.
 */
export async function seedDefaultRolesForOrganization(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<Record<string, string>> {
  const allPermissions = await tx.permission.findMany();
  const permissionIdByKey = new Map(allPermissions.map((p) => [p.key, p.id]));

  const roleIdByName: Record<string, string> = {};

  for (const def of DEFAULT_ROLES) {
    const role = await tx.role.create({
      data: { organizationId, name: def.name, isSystem: true },
    });
    roleIdByName[def.name] = role.id;

    const permissionIds = def.permissions
      .map((key) => permissionIdByKey.get(key))
      .filter((id): id is string => Boolean(id));

    if (permissionIds.length > 0) {
      await tx.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
      });
    }
  }

  return roleIdByName;
}

/** Resolves the union of permission keys granted to a user via all of their assigned roles. */
export async function getUserPermissionKeys(userId: string): Promise<Set<string>> {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
  });

  const keys = new Set<string>();
  for (const userRole of userRoles) {
    for (const rolePermission of userRole.role.rolePermissions) {
      keys.add(rolePermission.permission.key);
    }
  }
  return keys;
}
