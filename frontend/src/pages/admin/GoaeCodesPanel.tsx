import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as goaeCodesApi from "../../api/goaeCodes.js";

export function GoaeCodesPanel() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [points, setPoints] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: codes } = useQuery({ queryKey: ["goae-codes"], queryFn: () => goaeCodesApi.listGoaeCodes() });

  const createMutation = useMutation({
    mutationFn: goaeCodesApi.createGoaeCode,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["goae-codes"] });
      setCode("");
      setDescription("");
      setPoints("");
    },
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await createMutation.mutateAsync({ code, description, points });
    } catch {
      setError("GOÄ-Ziffer konnte nicht angelegt werden (Ziffer evtl. bereits vorhanden oder Punktzahl ungültig).");
    }
  }

  return (
    <div>
      <div
        className="allergy-banner"
        style={{ marginBottom: 16, background: "var(--color-fill)", color: "var(--color-label-secondary)" }}
      >
        Diese Liste ist eine kleine Startmenge häufig zitierter Ziffern, kein vollständiges amtliches
        Gebührenverzeichnis. Vor dem produktiven Einsatz gegen die aktuell gültige GOÄ-Anlage abgleichen.
      </div>

      <form className="card" style={{ marginBottom: 16 }} onSubmit={handleSubmit}>
        <h3 style={{ marginTop: 0 }}>Neue GOÄ-Ziffer</h3>
        {error && <div className="auth-error">{error}</div>}
        <div className="form-grid">
          <label className="form-field">
            Ziffer
            <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="z. B. 200" />
          </label>
          <label className="form-field">
            Punktzahl
            <input required value={points} onChange={(e) => setPoints(e.target.value)} placeholder="z. B. 120" />
          </label>
          <label className="form-field span-2">
            Beschreibung
            <input required value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
        </div>
        <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
          <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
            Anlegen
          </button>
        </div>
      </form>

      <div className="card" style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Ziffer</th>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Beschreibung</th>
              <th style={{ textAlign: "right", padding: "8px 12px" }}>Punkte</th>
            </tr>
          </thead>
          <tbody>
            {codes?.map((c) => (
              <tr key={c.id} style={{ borderTop: "1px solid var(--color-separator)" }}>
                <td style={{ padding: "8px 12px" }}>{c.code}</td>
                <td style={{ padding: "8px 12px" }}>{c.description}</td>
                <td style={{ padding: "8px 12px", textAlign: "right" }}>{c.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
