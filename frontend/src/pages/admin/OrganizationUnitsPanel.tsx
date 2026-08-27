import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as unitsApi from "../../api/organizationUnits.js";

export function OrganizationUnitsPanel() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: units } = useQuery({ queryKey: ["organization-units"], queryFn: unitsApi.listOrganizationUnits });

  const createMutation = useMutation({
    mutationFn: unitsApi.createOrganizationUnit,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organization-units"] });
      setName("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: unitsApi.deleteOrganizationUnit,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["organization-units"] }),
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await createMutation.mutateAsync({ name });
    } catch {
      setError("Standort konnte nicht angelegt werden (Name evtl. bereits vergeben).");
    }
  }

  return (
    <div>
      <form className="card" style={{ marginBottom: 16, display: "flex", gap: 10, alignItems: "flex-end" }} onSubmit={handleSubmit}>
        <label className="form-field" style={{ flex: 1 }}>
          Neue Organisationseinheit
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Standort Mitte" />
        </label>
        <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
          Anlegen
        </button>
      </form>
      {error && <div className="auth-error">{error}</div>}

      {units?.length === 0 && <div className="empty-state">Keine Organisationseinheiten angelegt.</div>}
      {units?.map((unit) => (
        <div key={unit.id} className="card" style={{ marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong>{unit.name}</strong>
          <button className="btn btn-danger" onClick={() => deleteMutation.mutate(unit.id)}>
            Löschen
          </button>
        </div>
      ))}
    </div>
  );
}
