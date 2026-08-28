import { useState } from "react";
import type { TranslationLanguage } from "@pulse/shared";
import * as translateApi from "../api/translate.js";
import { ApiError } from "../api/client.js";

const LANGUAGE_LABELS: Record<TranslationLanguage, string> = {
  DE: "Deutsch",
  EN: "Englisch",
  RU: "Russisch",
  UK: "Ukrainisch",
  AR: "Arabisch",
};

export function TranslateModal({ sourceText, onClose }: { sourceText: string; onClose: () => void }) {
  const [targetLanguage, setTargetLanguage] = useState<TranslationLanguage>("EN");
  const [result, setResult] = useState<{ text: string; provider: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleTranslate() {
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await translateApi.translate(sourceText, targetLanguage);
      setResult({ text: response.translatedText, provider: response.provider });
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError("KI-Funktionen sind nicht konfiguriert (ANTHROPIC_API_KEY fehlt).");
      } else {
        setError("Übersetzung fehlgeschlagen.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Übersetzen</h2>
        {error && <div className="auth-error">{error}</div>}

        <div className="form-field" style={{ marginBottom: 12 }}>
          Zielsprache
          <select value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value as TranslationLanguage)}>
            {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field" style={{ marginBottom: 12 }}>
          Ausgangstext
          <textarea rows={4} value={sourceText} readOnly style={{ background: "var(--color-fill)" }} />
        </div>

        {result && (
          <div className="form-field" style={{ marginBottom: 12 }}>
            Übersetzung ({result.provider === "deepl" ? "DeepL" : "Claude"})
            <textarea
              rows={4}
              value={result.text}
              readOnly
              dir={targetLanguage === "AR" ? "rtl" : "ltr"}
              style={{ textAlign: targetLanguage === "AR" ? "right" : "left" }}
            />
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Schließen
          </button>
          {result && (
            <button type="button" className="btn btn-secondary" onClick={() => navigator.clipboard.writeText(result.text)}>
              Kopieren
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={isLoading} onClick={handleTranslate}>
            {isLoading ? "Übersetzt…" : "Übersetzen"}
          </button>
        </div>
      </div>
    </div>
  );
}
