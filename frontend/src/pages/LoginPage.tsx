import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { ApiError } from "../api/client.js";

export function LoginPage() {
  const { user, login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/patients" replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === "login") {
        await login({ email, password });
      } else {
        await register({ organizationName, email, password, firstName, lastName });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) setError("E-Mail oder Passwort ist falsch.");
        else if (err.status === 409) setError("Diese E-Mail-Adresse ist bereits registriert.");
        else setError("Eingaben konnten nicht verarbeitet werden.");
      } else {
        setError("Ein unerwarteter Fehler ist aufgetreten.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1 className="auth-title">Pulse</h1>
        <p className="auth-subtitle">
          {mode === "login" ? "Anmelden bei Ihrer Praxis" : "Neue Praxis registrieren"}
        </p>

        {error && <div className="auth-error">{error}</div>}

        {mode === "register" && (
          <>
            <div className="auth-field">
              <label htmlFor="organizationName">Praxisname</label>
              <input
                id="organizationName"
                required
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
              />
            </div>
            <div className="auth-field">
              <label htmlFor="firstName">Vorname</label>
              <input id="firstName" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="auth-field">
              <label htmlFor="lastName">Nachname</label>
              <input id="lastName" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </>
        )}

        <div className="auth-field">
          <label htmlFor="email">E-Mail</label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="auth-field">
          <label htmlFor="password">Passwort</label>
          <input
            id="password"
            type="password"
            required
            minLength={mode === "register" ? 10 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={isSubmitting}>
          {mode === "login" ? "Anmelden" : "Registrieren"}
        </button>

        <div className="auth-switch">
          {mode === "login" ? (
            <>
              Noch keine Praxis?{" "}
              <a href="#" onClick={(e) => { e.preventDefault(); setMode("register"); setError(null); }}>
                Jetzt registrieren
              </a>
            </>
          ) : (
            <>
              Bereits registriert?{" "}
              <a href="#" onClick={(e) => { e.preventDefault(); setMode("login"); setError(null); }}>
                Zur Anmeldung
              </a>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
