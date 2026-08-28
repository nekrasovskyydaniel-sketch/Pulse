import type { AiDraft, CreateNoteHighlightsInput, CreateNoteToLetterInput, UpdateAiDraftInput } from "@pulse/shared";
import { ApiError, apiFetch, getToken } from "./client.js";

export function createNoteToLetter(input: CreateNoteToLetterInput) {
  return apiFetch<AiDraft>("/ai/note-to-letter", { method: "POST", body: JSON.stringify(input) });
}

export function createNoteHighlights(input: CreateNoteHighlightsInput) {
  return apiFetch<AiDraft>("/ai/note-highlights", { method: "POST", body: JSON.stringify(input) });
}

export async function uploadDocumentToNote(params: { patientId: string; caseId?: string; file: File }): Promise<AiDraft> {
  const token = getToken();
  const form = new FormData();
  form.set("patientId", params.patientId);
  if (params.caseId) form.set("caseId", params.caseId);
  form.set("file", params.file);

  const response = await fetch("/api/ai/document-to-note", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const body = await response.json().catch(() => undefined);
  if (!response.ok) {
    throw new ApiError(response.status, body);
  }
  return body as AiDraft;
}

export function listAiDrafts(params: { patientId?: string; caseId?: string } = {}) {
  const query = new URLSearchParams();
  if (params.patientId) query.set("patientId", params.patientId);
  if (params.caseId) query.set("caseId", params.caseId);
  const qs = query.toString();
  return apiFetch<AiDraft[]>(`/ai-drafts${qs ? `?${qs}` : ""}`);
}

export function updateAiDraft(id: string, input: UpdateAiDraftInput) {
  return apiFetch<AiDraft>(`/ai-drafts/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function applyAiDraft(id: string) {
  return apiFetch<AiDraft>(`/ai-drafts/${id}/apply`, { method: "POST" });
}

export function rejectAiDraft(id: string) {
  return apiFetch<void>(`/ai-drafts/${id}`, { method: "DELETE" });
}

export async function downloadLetterPdf(id: string, filename: string): Promise<void> {
  const token = getToken();
  const response = await fetch(`/api/ai-drafts/${id}/pdf`, {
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
