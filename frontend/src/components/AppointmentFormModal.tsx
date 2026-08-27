import { useState, type FormEvent } from "react";
import type { Appointment, AppointmentType, Patient, User } from "@pulse/shared";
import { ApiError } from "../api/client.js";

interface Props {
  patients: Patient[];
  doctors: User[];
  initial?: Appointment;
  defaultStart?: Date;
  defaultDoctorId?: string;
  onClose: () => void;
  onSubmit: (input: {
    patientId: string;
    doctorId: string;
    title: string;
    type: AppointmentType;
    startTime: string;
    endTime: string;
  }, force: boolean) => Promise<void>;
  onCancelAppointment?: () => Promise<void>;
}

const TYPE_LABELS: Record<AppointmentType, string> = {
  CONSULTATION: "Beratung",
  FOLLOW_UP: "Kontrolle",
  PROCEDURE: "Eingriff",
  EMERGENCY: "Notfall",
  OTHER: "Sonstiges",
};

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AppointmentFormModal({
  patients,
  doctors,
  initial,
  defaultStart,
  defaultDoctorId,
  onClose,
  onSubmit,
  onCancelAppointment,
}: Props) {
  const start = initial ? new Date(initial.startTime) : defaultStart ?? new Date();
  const end = initial ? new Date(initial.endTime) : new Date(start.getTime() + 30 * 60000);

  const [patientId, setPatientId] = useState(initial?.patientId ?? patients[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState(initial?.doctorId ?? defaultDoctorId ?? doctors[0]?.id ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType] = useState<AppointmentType>(initial?.type ?? "CONSULTATION");
  const [startTime, setStartTime] = useState(toLocalInputValue(start));
  const [endTime, setEndTime] = useState(toLocalInputValue(end));
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Appointment[] | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(force: boolean) {
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(
        {
          patientId,
          doctorId,
          title,
          type,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
        },
        force,
      );
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const body = err.body as { conflicts: Appointment[] };
        setConflicts(body.conflicts);
      } else {
        setError("Termin konnte nicht gespeichert werden. Bitte Eingaben prüfen.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit(false);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h2 style={{ marginTop: 0 }}>{initial ? "Termin bearbeiten" : "Neuer Termin"}</h2>
        {error && <div className="auth-error">{error}</div>}

        {conflicts && conflicts.length > 0 && (
          <div className="allergy-banner" style={{ marginBottom: 12 }}>
            Terminkonflikt mit: {conflicts.map((c) => c.title).join(", ")}
          </div>
        )}

        <div className="form-grid">
          <label className="form-field span-2">
            Titel
            <input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="form-field">
            Patient
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              required
              disabled={Boolean(initial)}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Behandler
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.firstName} {d.lastName}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Art
            <select value={type} onChange={(e) => setType(e.target.value as AppointmentType)}>
              {Object.entries(TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Beginn
            <input type="datetime-local" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </label>
          <label className="form-field">
            Ende
            <input type="datetime-local" required value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </label>
        </div>

        <div className="modal-actions">
          {initial && onCancelAppointment && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: "auto" }}
              onClick={() => onCancelAppointment().then(onClose)}
            >
              Termin absagen
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          {conflicts && conflicts.length > 0 ? (
            <button type="button" className="btn btn-danger" disabled={isSubmitting} onClick={() => submit(true)}>
              Trotzdem buchen
            </button>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              Speichern
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
