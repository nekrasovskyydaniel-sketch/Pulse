import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as patientsApi from "../api/patients.js";
import { PatientFormModal } from "../components/PatientFormModal.js";

export function PatientsPage() {
  const [search, setSearch] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();

  const { data: patients, isLoading } = useQuery({
    queryKey: ["patients", search, favoritesOnly],
    queryFn: () => patientsApi.listPatients({ search: search || undefined, favoritesOnly }),
  });

  const createMutation = useMutation({
    mutationFn: patientsApi.createPatient,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patients"] }),
  });

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Patienten</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + Neuer Patient
        </button>
      </div>

      <div className="toolbar">
        <input
          className="search-input"
          placeholder="Suche nach Name oder E-Mail…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          className={`toggle-chip${favoritesOnly ? " active" : ""}`}
          onClick={() => setFavoritesOnly((v) => !v)}
        >
          ★ Favoriten
        </button>
      </div>

      {isLoading && <div className="empty-state">Lädt…</div>}
      {!isLoading && patients?.length === 0 && <div className="empty-state">Keine Patienten gefunden.</div>}

      <div className="patient-grid">
        {patients?.map((patient) => (
          <Link key={patient.id} to={`/patients/${patient.id}`} className="card patient-card">
            <div className="patient-card-header">
              <h3 className="patient-name">
                {patient.firstName} {patient.lastName}
              </h3>
              {patient.isFavorite && <span className="favorite-star">★</span>}
            </div>
            <div className="patient-meta">
              {new Date(patient.dateOfBirth).toLocaleDateString("de-DE")}
              {patient.phone ? ` · ${patient.phone}` : ""}
            </div>
            {patient.allergies && <div className="allergy-banner">⚠ Allergie: {patient.allergies}</div>}
          </Link>
        ))}
      </div>

      {showForm && (
        <PatientFormModal
          onClose={() => setShowForm(false)}
          onSubmit={async (input) => {
            await createMutation.mutateAsync(input);
          }}
        />
      )}
    </div>
  );
}
