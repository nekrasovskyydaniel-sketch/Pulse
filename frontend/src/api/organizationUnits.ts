import type { CreateOrganizationUnitInput, OrganizationUnit } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listOrganizationUnits() {
  return apiFetch<OrganizationUnit[]>("/organization-units");
}

export function createOrganizationUnit(input: CreateOrganizationUnitInput) {
  return apiFetch<OrganizationUnit>("/organization-units", { method: "POST", body: JSON.stringify(input) });
}

export function deleteOrganizationUnit(id: string) {
  return apiFetch<void>(`/organization-units/${id}`, { method: "DELETE" });
}
