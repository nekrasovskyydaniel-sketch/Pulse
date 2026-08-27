import type { Case, CreateCaseInput } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listCases(patientId: string) {
  return apiFetch<Case[]>(`/cases?patientId=${patientId}`);
}

export function createCase(input: CreateCaseInput) {
  return apiFetch<Case>("/cases", { method: "POST", body: JSON.stringify(input) });
}
