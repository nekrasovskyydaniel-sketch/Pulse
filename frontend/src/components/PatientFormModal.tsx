import { useState, type FormEvent } from "react";
import type { CreatePatientInput, PatientSex } from "@pulse/shared";

interface Props {
  onClose: () => void;
  onSubmit: (input: CreatePatientInput) => Promise<void>;
}

const SEX_LABELS: Record<PatientSex, string> = {
  MALE: "Männlich",
  FEMALE: "Weiblich",
  DIVERSE: "Divers",
  UNKNOWN: "Unbekannt",
};

export function PatientFormModal({ onClose, onSubmit }: Props) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [sex, setSex] = useState<PatientSex>("UNKNOWN");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [allergies, setAllergies] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        firstName,
        lastName,
        dateOfBirth,
        sex,
        phone: phone || null,
        email: email || null,
        allergies: allergies || null,
        isFavorite: false,
      });
      onClose();
    } catch {
      setError("Patient konnte nicht angelegt werden. Bitte Eingaben prüfen.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h2 style={{ marginTop: 0 }}>Neuer Patient</h2>
        {error && <div className="auth-error">{error}</div>}
        <div className="form-grid">
          <label className="form-field">
            Vorname
            <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </label>
          <label className="form-field">
            Nachname
            <input required value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </label>
          <label className="form-field">
            Geburtsdatum
            <input type="date" required value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} />
          </label>
          <label className="form-field">
            Geschlecht
            <select value={sex} onChange={(e) => setSex(e.target.value as PatientSex)}>
              {Object.entries(SEX_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Telefon
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="form-field">
            E-Mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="form-field span-2">
            Allergien
            <textarea rows={2} value={allergies} onChange={(e) => setAllergies(e.target.value)} />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            Anlegen
          </button>
        </div>
      </form>
    </div>
  );
}
