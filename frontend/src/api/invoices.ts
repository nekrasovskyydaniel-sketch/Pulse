import type { CreateInvoiceInput, Invoice, UpdateInvoiceInput } from "@pulse/shared";
import { apiFetch, getToken } from "./client.js";

export function listInvoices(params: { caseId?: string; patientId?: string } = {}) {
  const query = new URLSearchParams();
  if (params.caseId) query.set("caseId", params.caseId);
  if (params.patientId) query.set("patientId", params.patientId);
  const qs = query.toString();
  return apiFetch<Invoice[]>(`/invoices${qs ? `?${qs}` : ""}`);
}

export function createInvoice(input: CreateInvoiceInput) {
  return apiFetch<Invoice>("/invoices", { method: "POST", body: JSON.stringify(input) });
}

export function updateInvoice(id: string, input: UpdateInvoiceInput) {
  return apiFetch<Invoice>(`/invoices/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function remindInvoice(id: string) {
  return apiFetch<Invoice>(`/invoices/${id}/remind`, { method: "POST" });
}

/** Downloads a binary invoice export (PDF/PADneXt) and saves it via a synthetic anchor click. */
export async function downloadInvoiceFile(id: string, kind: "pdf" | "padnext", filename: string): Promise<void> {
  const token = getToken();
  const response = await fetch(`/api/invoices/${id}/${kind}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status}`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
