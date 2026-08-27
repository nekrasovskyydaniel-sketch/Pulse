import type { PermissionKey, Role } from "@pulse/shared";
import { apiFetch } from "./client.js";

export interface PermissionCatalogEntry {
  key: PermissionKey;
  description: string;
}

export function listPermissions() {
  return apiFetch<PermissionCatalogEntry[]>("/permissions");
}

export function listRoles() {
  return apiFetch<Role[]>("/roles");
}

export function setRolePermission(roleId: string, permissionKey: PermissionKey, enabled: boolean) {
  return apiFetch<Role>(`/roles/${roleId}/permissions`, {
    method: "PATCH",
    body: JSON.stringify({ permissionKey, enabled }),
  });
}
