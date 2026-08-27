import type { Appointment, CreateAppointmentInput, UpdateAppointmentInput } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listAppointments(params: { from: string; to: string; doctorId?: string; patientId?: string }) {
  const query = new URLSearchParams({ from: params.from, to: params.to });
  if (params.doctorId) query.set("doctorId", params.doctorId);
  if (params.patientId) query.set("patientId", params.patientId);
  return apiFetch<Appointment[]>(`/appointments?${query.toString()}`);
}

export function createAppointment(input: CreateAppointmentInput, force = false) {
  return apiFetch<Appointment>(`/appointments${force ? "?force=true" : ""}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAppointment(id: string, input: UpdateAppointmentInput, force = false) {
  return apiFetch<Appointment>(`/appointments/${id}${force ? "?force=true" : ""}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function cancelAppointment(id: string) {
  return apiFetch<void>(`/appointments/${id}`, { method: "DELETE" });
}
