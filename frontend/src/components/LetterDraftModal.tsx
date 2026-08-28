import { useState } from "react";
import type { AiDraft, LetterDraftContent } from "@pulse/shared";
import * as aiDraftsApi from "../api/aiDrafts.js";

const FIELD_LABELS: { key: keyof LetterDraftContent; label: string; rows: number }[] = [
  { key: "subject", label: "Betreff", rows: 1 },
  { key: "salutation", label: "Anrede", rows: 1 },
  { key: "anamnese", label: "Anamnese", rows: 3 },
  { key: "befund", label: "Befund", rows: 3 },
  { key: "empfehlung", label: "Empfehlung", rows: 3 },
  { key: "closing", label: "Grußformel", rows: 1 },
];

export function LetterDraftModal({
  draft,
  onClose,
  onChanged,
}: {
  draft: AiDraft;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [content, setContent] = useState<LetterDraftContent>(draft.content as LetterDraftContent);
  const [status, setStatus] = useState(draft.status);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const readOnly = status === "APPLIED" || status === "REJECTED";

  async function save(markReviewed: boolean) {
    setIsBusy(true);
    setError(null);
    try {
      const updated = await aiDraftsApi.updateAiDraft(draft.id, { content, markReviewed });
      setStatus(updated.status);
      onChanged();
    } catch {
      setError("Speichern fehlgeschlagen.");
    } finally {
      setIsBusy(false);
    }
  }

  async function apply() {
    setIsBusy(true);
    setError(null);
    try {
      const updated = await aiDraftsApi.applyAiDraft(draft.id);
      setStatus(updated.status);
      onChanged();
      await aiDraftsApi.downloadLetterPdf(draft.id, `arztbrief-${draft.id.slice(0, 8)}.pdf`);
    } catch {
      setError("Übernehmen fehlgeschlagen. Bitte zuerst als geprüft markieren.");
    } finally {
      setIsBusy(false);
    }
  }

  async function reject() {
    setIsBusy(true);
    try {
      await aiDraftsApi.rejectAiDraft(draft.id);
      onChanged();
      onClose();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: 640 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Arztbrief-Entwurf</h2>
        <div className="patient-meta" style={{ marginBottom: 12 }}>
          Status: {STATUS_LABELS[status]} · KI-gestützt erstellt — vor Verwendung zu prüfen und freizugeben.
        </div>
        {error && <div className="auth-error">{error}</div>}

        {FIELD_LABELS.map(({ key, label, rows }) => (
          <label key={key} className="form-field" style={{ marginBottom: 10 }}>
            {label}
            <textarea
              rows={rows}
              value={content[key]}
              disabled={readOnly}
              onChange={(e) => setContent((prev) => ({ ...prev, [key]: e.target.value }))}
            />
          </label>
        ))}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Schließen
          </button>
          {!readOnly && (
            <>
              <button type="button" className="btn btn-danger" disabled={isBusy} onClick={reject}>
                Verwerfen
              </button>
              <button type="button" className="btn btn-secondary" disabled={isBusy} onClick={() => save(false)}>
                Speichern
              </button>
              {status === "DRAFT" && (
                <button type="button" className="btn btn-secondary" disabled={isBusy} onClick={() => save(true)}>
                  Als geprüft markieren
                </button>
              )}
              {status === "REVIEWED" && (
                <button type="button" className="btn btn-primary" disabled={isBusy} onClick={apply}>
                  Übernehmen &amp; PDF
                </button>
              )}
            </>
          )}
          {status === "APPLIED" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => aiDraftsApi.downloadLetterPdf(draft.id, `arztbrief-${draft.id.slice(0, 8)}.pdf`)}
            >
              PDF herunterladen
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const STATUS_LABELS: Record<AiDraft["status"], string> = {
  DRAFT: "Entwurf",
  REVIEWED: "Geprüft",
  APPLIED: "Übernommen",
  REJECTED: "Verworfen",
};
