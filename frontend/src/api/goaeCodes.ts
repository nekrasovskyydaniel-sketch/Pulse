import type { CreateGoaeCodeInput, GoaeCode } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listGoaeCodes(search?: string) {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<GoaeCode[]>(`/goae-codes${qs}`);
}

export function createGoaeCode(input: CreateGoaeCodeInput) {
  return apiFetch<GoaeCode>("/goae-codes", { method: "POST", body: JSON.stringify(input) });
}
