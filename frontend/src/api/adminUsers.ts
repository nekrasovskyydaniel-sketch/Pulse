import type { AdminUser, CreateUserInput } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listAdminUsers() {
  return apiFetch<AdminUser[]>("/admin/users");
}

export function createAdminUser(input: CreateUserInput) {
  return apiFetch<AdminUser>("/admin/users", { method: "POST", body: JSON.stringify(input) });
}

export function setUserRoles(userId: string, roleIds: string[]) {
  return apiFetch<AdminUser>(`/admin/users/${userId}/roles`, {
    method: "PATCH",
    body: JSON.stringify({ roleIds }),
  });
}
