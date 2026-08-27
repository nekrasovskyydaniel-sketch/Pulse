import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as patientsApi from "../api/patients.js";
import * as casesApi from "../api/cases.js";
import * as appointmentsApi from "../api/appointments.js";
import { InvoiceList } from "../components/InvoiceList.js";
import { InvoiceFormModal } from "../components/InvoiceFormModal.js";
import { useAuth } from "../context/AuthContext.js";

type Tab = "overview" | "cases" | "appointments" | "notes";

export function PatientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);
  const [invoicingCaseId, setInvoicingCaseId] = useState<string | null>(null);

  const { data: patient, isLoading } = useQuery({
    queryKey: ["patients", id],
    queryFn: () => patientsApi.getPatient(id!),
    enabled: Boolean(id),
  });

  const { data: cases } = useQuery({
    queryKey: ["cases", id],
    queryFn: () => casesApi.listCases(id!),
    enabled: Boolean(id) && tab === "cases",
  });

  const { data: appointments } = useQuery({
    queryKey: ["appointments", "patient", id],
    queryFn: () =>
      appointmentsApi.listAppointments({
        from: new Date(2000, 0, 1).toISOString(),
        to: new Date(2100, 0, 1).toISOString(),
        patientId: id,
      }),
    enabled: Boolean(id) && tab === "appointments",
  });

  const updateMutation = useMutation({
    mutationFn: (input: Parameters<typeof patientsApi.updatePatient>[1]) => patientsApi.updatePatient(id!, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patients", id] }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => patientsApi.deletePatient(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      navigate("/patients");
    },
  });

  const createCaseMutation = useMutation({
    mutationFn: casesApi.createCase,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cases", id] }),
  });

  if (isLoading || !patient) {
    return <div className="empty-state">Lädt…</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {patient.firstName} {patient.lastName}{" "}
            {patient.isFavorite && <span className="favorite-star">★</span>}
          </h1>
          <div className="patient-meta">{new Date(patient.dateOfBirth).toLocaleDateString("de-DE")}</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn btn-secondary"
            onClick={() => updateMutation.mutate({ isFavorite: !patient.isFavorite })}
          >
            {patient.isFavorite ? "Favorit entfernen" : "Als Favorit markieren"}
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (confirm("Patient wirklich löschen?")) deleteMutation.mutate();
            }}
          >
            Löschen
          </button>
        </div>
      </div>

      {patient.allergies && <div className="allergy-banner" style={{ marginBottom: 16 }}>⚠ Allergie: {patient.allergies}</div>}

      <div className="tabs">
        <button className={`tab${tab === "overview" ? " active" : ""}`} onClick={() => setTab("overview")}>
          Übersicht
        </button>
        <button className={`tab${tab === "cases" ? " active" : ""}`} onClick={() => setTab("cases")}>
          Fälle
        </button>
        <button className={`tab${tab === "appointments" ? " active" : ""}`} onClick={() => setTab("appointments")}>
          Termine
        </button>
        <button className={`tab${tab === "notes" ? " active" : ""}`} onClick={() => setTab("notes")}>
          Notizen
        </button>
      </div>

      {tab === "overview" && (
        <div className="card">
          <div className="form-grid">
            <div>
              <div className="patient-meta">Telefon</div>
              <div>{patient.phone || "—"}</div>
            </div>
            <div>
              <div className="patient-meta">E-Mail</div>
              <div>{patient.email || "—"}</div>
            </div>
            <div>
              <div className="patient-meta">Adresse</div>
              <div>{patient.addressLine || "—"}</div>
            </div>
            <div>
              <div className="patient-meta">Versicherungsnummer</div>
              <div>{patient.insuranceNumber || "—"}</div>
            </div>
          </div>
        </div>
      )}

      {tab === "cases" && (
        <div>
          <button
            className="btn btn-secondary"
            style={{ marginBottom: 12 }}
            onClick={() => {
              const title = prompt("Titel des Behandlungsfalls?");
              if (title) createCaseMutation.mutate({ patientId: id!, title });
            }}
          >
            + Neuer Fall
          </button>
          {cases?.length === 0 && <div className="empty-state">Keine Fälle vorhanden.</div>}
          {cases?.map((c) => {
            const isExpanded = expandedCaseId === c.id;
            return (
              <div key={c.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <strong>{c.title}</strong>
                    <div className="patient-meta">
                      {c.status === "OPEN" ? "Offen" : "Abgeschlossen"} · eröffnet am{" "}
                      {new Date(c.openedAt).toLocaleDateString("de-DE")}
                    </div>
                  </div>
                  {hasPermission("invoices:read") && (
                    <button className="btn btn-secondary" onClick={() => setExpandedCaseId(isExpanded ? null : c.id)}>
                      {isExpanded ? "Rechnungen verbergen" : "Rechnungen anzeigen"}
                    </button>
                  )}
                </div>
                {isExpanded && (
                  <div style={{ marginTop: 14 }}>
                    {hasPermission("invoices:write") && (
                      <button
                        className="btn btn-primary"
                        style={{ marginBottom: 10 }}
                        onClick={() => setInvoicingCaseId(c.id)}
                      >
                        + Neue Rechnung
                      </button>
                    )}
                    <InvoiceList caseId={c.id} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {invoicingCaseId && (
        <InvoiceFormModal
          caseId={invoicingCaseId}
          onClose={() => setInvoicingCaseId(null)}
          onCreated={() => queryClient.invalidateQueries({ queryKey: ["invoices", "case", invoicingCaseId] })}
        />
      )}

      {tab === "appointments" && (
        <div>
          {appointments?.length === 0 && <div className="empty-state">Keine Termine vorhanden.</div>}
          {appointments?.map((a) => (
            <div key={a.id} className="card" style={{ marginBottom: 10 }}>
              <strong>{a.title}</strong>
              <div className="patient-meta">
                {new Date(a.startTime).toLocaleString("de-DE")} – {new Date(a.endTime).toLocaleTimeString("de-DE")} ·{" "}
                {a.status}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "notes" && (
        <div className="card">
          <textarea
            rows={8}
            style={{ width: "100%", border: "none", background: "transparent", resize: "vertical" }}
            defaultValue={patient.notes ?? ""}
            onChange={(e) => setNotesDraft(e.target.value)}
          />
          <div className="modal-actions">
            <button
              className="btn btn-primary"
              disabled={notesDraft === null}
              onClick={() => notesDraft !== null && updateMutation.mutate({ notes: notesDraft })}
            >
              Speichern
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
