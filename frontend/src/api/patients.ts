import type { CreatePatientInput, Patient, UpdatePatientInput } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listPatients(params: { search?: string; favoritesOnly?: boolean } = {}) {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.favoritesOnly) query.set("favoritesOnly", "true");
  const qs = query.toString();
  return apiFetch<Patient[]>(`/patients${qs ? `?${qs}` : ""}`);
}

export function getPatient(id: string) {
  return apiFetch<Patient>(`/patients/${id}`);
}

export function createPatient(input: CreatePatientInput) {
  return apiFetch<Patient>("/patients", { method: "POST", body: JSON.stringify(input) });
}

export function updatePatient(id: string, input: UpdatePatientInput) {
  return apiFetch<Patient>(`/patients/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deletePatient(id: string) {
  return apiFetch<void>(`/patients/${id}`, { method: "DELETE" });
}
