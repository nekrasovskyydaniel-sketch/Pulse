# Pulse — Praxisverwaltungssystem (PVS)

Praxisverwaltungssystem für Privatpraxen (GOÄ): Patienten- und Terminmanagement,
mit Blick auf die spätere Erweiterung um Rechteverwaltung, GOÄ-Abrechnung,
Statistiken und KI-gestützte Assistenzfunktionen.

Siehe [`ARCHITECTURE.md`](./ARCHITECTURE.md) für die Architekturentscheidungen
und den Phasenplan.

## Struktur

```
/frontend   React + TypeScript (Vite) — UI
/backend    Node.js + TypeScript (Fastify) — REST-API, Prisma/PostgreSQL
/shared     Gemeinsame Zod-Schemas & TypeScript-Typen
```

## Voraussetzungen

- Node.js 20+
- PostgreSQL 16 (lokal oder via Docker)

## Setup

```bash
npm install

# Backend-Umgebungsvariablen konfigurieren
cp backend/.env.example backend/.env
# DATABASE_URL, JWT_SECRET und FIELD_ENCRYPTION_KEY in backend/.env anpassen
# (Secrets generieren: openssl rand -hex 32)

# Datenbankschema anwenden
npm run prisma:migrate:dev --workspace backend

# Optional: Demo-Daten einspielen (Login admin@pulse-demo.local / ChangeMe123!)
npm run prisma:seed --workspace backend
```

## Entwicklung

```bash
npm run dev:backend   # http://localhost:4000
npm run dev:frontend  # http://localhost:5173 (proxyt /api zum Backend)
```

## Qualitätssicherung

```bash
npm run typecheck
npm run lint
npm run test     # Backend-Integrationstests gegen eine echte PostgreSQL-Instanz
npm run build
```

## Sicherheit

- Passwort-Hashing mit Argon2id
- JWT-basierte Authentifizierung, mandantenscharf (jede Anfrage ist auf die
  `organizationId` des angemeldeten Nutzers beschränkt)
- Sensible Patientenfelder (Versicherungsnummer, Allergien, Notizen) werden
  auf Anwendungsebene mit AES-256-GCM verschlüsselt gespeichert
- HSTS-Header über Helmet; TLS-Terminierung erfolgt beim Hosting-Provider
- Jeder Zugriff auf Patienten, Fälle und Termine erzeugt einen Eintrag im
  Audit-Log (`audit_logs`), als Grundlage für die DSGVO-Nachweisbarkeit
- Granulares Rechtemodell (`permissions`/`roles`/`role_permissions`/
  `user_roles`): jeder API-Endpunkt prüft eine konkrete Berechtigung statt
  einer groben Rolle; jede neu registrierte Praxis erhält automatisch die
  Standardrollen Admin/Arzt/Praxispersonal, anpassbar unter „Verwaltung" →
  „Rollen & Rechte"

## GOÄ-Abrechnung

Aus einem Behandlungsfall (Patienten-Detailseite → Tab „Fälle") lässt sich
eine Rechnung mit einer oder mehreren GOÄ-Positionen erstellen. Der Betrag
wird serverseitig aus Punktzahl × amtlichem Punktwert × Steigerungsfaktor ×
Menge berechnet (`backend/src/lib/goae.ts`); Faktoren über 2,3 verlangen eine
Begründung. Jede Rechnung kann als PDF oder als vereinfachter,
PADneXt-orientierter XML-Export heruntergeladen werden — Letzterer ist eine
Startversion, die vor dem produktiven Einsatz gegen das Schema der jeweiligen
Verrechnungsstelle geprüft werden muss. Die mitgelieferte GOÄ-Ziffernliste
(„Verwaltung" → „GOÄ-Ziffern") ist eine kleine Beispielmenge, kein
vollständiges Gebührenverzeichnis.

## Statistiken / Dashboard

Der Nav-Punkt „Dashboard" (sichtbar mit der Berechtigung `stats:read`, per
Default nur für die Admin-Rolle) zeigt Umsatz, Außenstände, Terminanzahl und
Neupatienten für einen wählbaren Zeitraum, ein Umsatz-Balkendiagramm, die
häufigsten GOÄ-Ziffern sowie die Terminauslastung je Behandler. Alle
Endpunkte liefern ausschließlich aggregierte Werte — keine Einzelpatienten-
oder Namensdaten.

## KI-Assistenz

Auf der Patienten-Detailseite (Tab „Notizen") lassen sich Notizen KI-gestützt
in einen strukturierten Arztbrief-Entwurf umwandeln, Kernpunkte (Allergien,
Medikation, Diagnosen, offene Aufgaben) extrahieren, und Texte nach
Deutsch/Englisch/Russisch/Ukrainisch/Arabisch übersetzen; im Tab „Fälle"
lässt sich zusätzlich ein Dokument (PDF/Bild) importieren und als Notiz
zusammenfassen. Jeder Entwurf durchläuft **Entwurf → Geprüft → Übernommen**
(oder Verworfen) und wird nie automatisch in die Akte geschrieben — siehe
`backend/src/lib/ai/guardrails.ts` für den festen Regelblock, der
Diagnosevorschläge und Therapieentscheidungen ausschließt.

Voraussetzung: `ANTHROPIC_API_KEY` in `backend/.env` (ohne diesen Key
antworten die `/api/ai/*`-Endpunkte mit 503, der Rest von Pulse funktioniert
unverändert). Optional zusätzlich `DEEPL_API_KEY` — wird dann für
Deutsch/Englisch/Russisch/Ukrainisch genutzt (günstiger/schneller), Arabisch
läuft immer über Claude. Berechtigung: `ai:use` (Arzt und Praxispersonal
standardmäßig zugewiesen).
