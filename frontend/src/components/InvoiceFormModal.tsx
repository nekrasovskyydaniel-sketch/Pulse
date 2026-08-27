import { useState } from "react";
import type { GoaeCode } from "@pulse/shared";
import * as goaeCodesApi from "../api/goaeCodes.js";
import * as invoicesApi from "../api/invoices.js";
import { ApiError } from "../api/client.js";

interface LineItem {
  key: string;
  goaeCode: GoaeCode;
  factor: string;
  quantity: number;
  justification: string;
}

interface Props {
  caseId: string;
  onClose: () => void;
  onCreated: () => void;
}

function estimateCents(points: string, factor: string, quantity: number): number {
  const p = Number(points);
  const f = Number(factor);
  if (!Number.isFinite(p) || !Number.isFinite(f)) return 0;
  return Math.round(p * 5.82873 * f * quantity);
}

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

export function InvoiceFormModal({ caseId, onClose, onCreated }: Props) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<GoaeCode[]>([]);
  const [items, setItems] = useState<LineItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSearch(value: string) {
    setSearch(value);
    if (value.trim().length < 1) {
      setResults([]);
      return;
    }
    const found = await goaeCodesApi.listGoaeCodes(value);
    setResults(found);
  }

  function addItem(code: GoaeCode) {
    setItems((prev) => [
      ...prev,
      { key: `${code.id}-${prev.length}`, goaeCode: code, factor: "2.3", quantity: 1, justification: "" },
    ]);
    setSearch("");
    setResults([]);
  }

  function updateItem(key: string, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  const total = items.reduce((sum, item) => sum + estimateCents(item.goaeCode.points, item.factor, item.quantity), 0);

  async function handleSubmit() {
    setError(null);
    if (items.length === 0) {
      setError("Mindestens eine GOÄ-Ziffer hinzufügen.");
      return;
    }
    setIsSubmitting(true);
    try {
      await invoicesApi.createInvoice({
        caseId,
        items: items.map((item) => ({
          goaeCodeId: item.goaeCode.id,
          factor: item.factor,
          quantity: item.quantity,
          justification: item.justification || null,
        })),
      });
      onCreated();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && String(err.body && (err.body as { error?: string }).error).startsWith("JustificationRequired")) {
        setError("Für Steigerungsfaktoren über 2,3 ist eine Begründung erforderlich.");
      } else {
        setError("Rechnung konnte nicht erstellt werden. Bitte Eingaben prüfen.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: 640 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Neue Rechnung</h2>
        {error && <div className="auth-error">{error}</div>}

        <div className="form-field" style={{ marginBottom: 12 }}>
          GOÄ-Ziffer suchen
          <input value={search} onChange={(e) => handleSearch(e.target.value)} placeholder="z. B. 1 oder Beratung" />
        </div>
        {results.length > 0 && (
          <div className="card" style={{ marginBottom: 12, padding: 8 }}>
            {results.map((code) => (
              <div
                key={code.id}
                style={{ padding: "6px 8px", cursor: "pointer", display: "flex", justifyContent: "space-between" }}
                onClick={() => addItem(code)}
              >
                <span>
                  <strong>Ziffer {code.code}</strong> · {code.description}
                </span>
                <span className="patient-meta">{code.points} Pkt.</span>
              </div>
            ))}
          </div>
        )}

        {items.length === 0 && <div className="empty-state">Noch keine Positionen hinzugefügt.</div>}

        {items.map((item) => {
          const requiresJustification = Number(item.factor) > 2.3;
          return (
            <div key={item.key} className="card" style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <strong>Ziffer {item.goaeCode.code}</strong> · {item.goaeCode.description}
                  <div className="patient-meta">{item.goaeCode.points} Punkte</div>
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => removeItem(item.key)}>
                  Entfernen
                </button>
              </div>
              <div className="form-grid" style={{ marginTop: 10 }}>
                <label className="form-field">
                  Steigerungsfaktor
                  <input
                    value={item.factor}
                    onChange={(e) => updateItem(item.key, { factor: e.target.value })}
                    placeholder="2.3"
                  />
                </label>
                <label className="form-field">
                  Menge
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => updateItem(item.key, { quantity: Number(e.target.value) || 1 })}
                  />
                </label>
                {requiresJustification && (
                  <label className="form-field span-2">
                    Begründung (Pflicht ab Faktor 2,3)
                    <textarea
                      rows={2}
                      value={item.justification}
                      onChange={(e) => updateItem(item.key, { justification: e.target.value })}
                    />
                  </label>
                )}
              </div>
              <div className="patient-meta" style={{ textAlign: "right", marginTop: 6 }}>
                {formatCents(estimateCents(item.goaeCode.points, item.factor, item.quantity))}
              </div>
            </div>
          );
        })}

        {items.length > 0 && (
          <div style={{ textAlign: "right", fontWeight: 700, marginBottom: 12 }}>Geschätzter Gesamtbetrag: {formatCents(total)}</div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={isSubmitting} onClick={handleSubmit}>
            Rechnung erstellen
          </button>
        </div>
      </div>
    </div>
  );
}
