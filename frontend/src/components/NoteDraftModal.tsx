import { useState } from "react";
import type { AiDraft, NoteDraftContent, NoteHighlightCategory } from "@pulse/shared";
import * as aiDraftsApi from "../api/aiDrafts.js";

const CATEGORY_LABELS: Record<NoteHighlightCategory, string> = {
  ALLERGY: "Allergie",
  MEDICATION: "Medikation",
  DIAGNOSIS: "Diagnose",
  ACTION_ITEM: "Offene Aufgabe",
  OTHER: "Sonstiges",
};

const STATUS_LABELS: Record<AiDraft["status"], string> = {
  DRAFT: "Entwurf",
  REVIEWED: "Geprüft",
  APPLIED: "Übernommen",
  REJECTED: "Verworfen",
};

export function NoteDraftModal({
  draft,
  onClose,
  onChanged,
}: {
  draft: AiDraft;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [content, setContent] = useState<NoteDraftContent>(draft.content as NoteDraftContent);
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

  function updateHighlight(index: number, patch: Partial<NoteDraftContent["highlights"][number]>) {
    setContent((prev) => ({
      ...prev,
      highlights: prev.highlights.map((h, i) => (i === index ? { ...h, ...patch } : h)),
    }));
  }

  function removeHighlight(index: number) {
    setContent((prev) => ({ ...prev, highlights: prev.highlights.filter((_, i) => i !== index) }));
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: 600 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Notiz-Entwurf</h2>
        <div className="patient-meta" style={{ marginBottom: 12 }}>
          Status: {STATUS_LABELS[status]} · KI-gestützt erstellt — vor Übernahme zu prüfen.
        </div>
        {error && <div className="auth-error">{error}</div>}

        <label className="form-field" style={{ marginBottom: 12 }}>
          Zusammenfassung
          <textarea
            rows={4}
            value={content.summary}
            disabled={readOnly}
            onChange={(e) => setContent((prev) => ({ ...prev, summary: e.target.value }))}
          />
        </label>

        <div className="form-field" style={{ marginBottom: 6 }}>
          Wichtige Einzelpunkte
        </div>
        {content.highlights.map((h, i) => (
          <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
            <select
              value={h.category}
              disabled={readOnly}
              onChange={(e) => updateHighlight(i, { category: e.target.value as NoteHighlightCategory })}
              style={{ width: 140 }}
            >
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <input
              style={{ flex: 1 }}
              value={h.text}
              disabled={readOnly}
              onChange={(e) => updateHighlight(i, { text: e.target.value })}
            />
            {!readOnly && (
              <button type="button" className="btn btn-secondary" onClick={() => removeHighlight(i)}>
                Entfernen
              </button>
            )}
          </div>
        ))}
        {content.highlights.length === 0 && <div className="patient-meta">Keine Einzelpunkte.</div>}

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
                  In Notizen übernehmen
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
