# Pulse PVS — Architekturentscheidungen

Dieses Dokument hält die Grundsatzentscheidungen fest, bevor produktiver Code
entsteht. Pulse ist ein Praxisverwaltungssystem (PVS) für Privatpraxen (GOÄ),
ohne KBV-/TI-Pflicht in Phase 1.

## Entscheidungstabelle

| Entscheidung | Wahl | Begründung |
|---|---|---|
| Frontend-Framework | React + TypeScript (Vite) | Wartbarkeit bei wachsendem Funktionsumfang, spätere Integration der KI-Module (React-basiert), schnelle Iteration ohne komplexes Build-Tooling |
| Backend | Node.js + TypeScript (Fastify) | Ein Sprach-Stack (TS) über Frontend/Backend/Shared senkt Einstiegshürde, gemeinsame Zod-Schemas via `/shared`, Fastify ist leichtgewichtig und performant für eine API mit vielen kleinen CRUD-Endpunkten |
| Datenbank | PostgreSQL (via Prisma ORM) | Relationales Modell passt zur Patient → Fall → Termin → Rechnung-Struktur; Prisma-Migrations sind versioniert und nachvollziehbar; Postgres unterstützt Row-Level-Security für spätere Mandantentrennung |
| Auth | Eigenes JWT-basiertes System (Argon2-Passwort-Hashing) mit einer einfachen Rollen-Spalte in Phase 1, erweiterbar zu vollständigen Rollen-/Rechte-Tabellen in Phase 2 | Volle Kontrolle über das granulare Berechtigungsmodell, keine Abhängigkeit von Drittanbieter-Auth für hochsensible Gesundheitsdaten |
| Feldverschlüsselung | AES-256-GCM auf Anwendungsebene für besonders sensible Freitextfelder (Diagnosen/Notizen, Versicherungsnummer) zusätzlich zu Transportverschlüsselung (TLS) und Verschlüsselung at rest auf Infrastrukturebene | Verschlüsselung wird von Anfang an eingebaut, nicht nachträglich; Defense-in-Depth für Gesundheitsdaten nach Art. 9 DSGVO |
| Hosting (Zielbild, noch nicht Teil des MVP-Codes) | C5-testierter deutscher Anbieter (z. B. IONOS, dogado, noris) | Regulatorische Pflicht für Gesundheitsdaten; die Architektur (Secrets aus Umgebungsvariablen, kein Vendor-Lock-in im Code) lässt den Umzug jederzeit zu |

## Monorepo-Struktur

```
/frontend   React + TypeScript (Vite), UI/Design-System, Seiten, API-Client
/backend    Node.js + TypeScript (Fastify), Prisma-Schema, REST-API, Auth, Verschlüsselung
/shared     Von Frontend und Backend gemeinsam genutzte Zod-Schemas & TypeScript-Typen
```

## Phasenstatus

- **Phase 0 (abgeschlossen):** Monorepo-Grundgerüst, CI (Lint/Typecheck/Test), diese Architekturentscheidung.
- **Phase 1 (abgeschlossen):** Postgres-Schema (Organizations, Users, Patients, Cases, Appointments), Backend-CRUD, JWT-Auth, Feldverschlüsselung, React-UI für Patienten- und Terminverwaltung angebunden an die echte API.
- **Phase 2 (abgeschlossen):** Organisationseinheiten (`organization_units`) sowie ein vollständiges, granulares Rechtemodell (`permissions`, `roles`, `role_permissions`, `user_roles`) ersetzen die grobe `users.role`-Spalte aus Phase 1 als tatsächliche Autorisierungsgrundlage (die Spalte bleibt als informelles Label/JWT-Feld erhalten). Jede Registrierung erhält automatisch drei Standardrollen (Admin/Arzt/Praxispersonal) mit sinnvollen Default-Berechtigungen, die über die Admin-Oberfläche „Verwaltung" (Matrix-Ansicht Rollen × Rechte) angepasst werden können. Jeder Lese-/Schreibzugriff auf Patienten, Fälle und Termine erzeugt einen `audit_logs`-Eintrag; die Admin-Oberfläche stellt dafür einen paginierten Viewer bereit. Berechtigungsänderungen wirken sofort (keine erneute Anmeldung nötig), da der Server sie pro Request aus der Datenbank auflöst statt im JWT zu cachen.
- **Phase 3 (abgeschlossen):** GOÄ-Abrechnung. Neue Tabellen `goae_codes` (Ziffern-Stammdaten, mit einer kleinen, klar als Startmenge gekennzeichneten Beispielbestückung — kein vollständiges amtliches Gebührenverzeichnis), `invoices`, `invoice_items` und `invoice_sequences` (atomarer, pro Praxis/Jahr fortlaufender Zähler für Rechnungsnummern wie `R-2026-0007`). Der gesetzlich fixierte GOÄ-Punktwert sowie die Berechnung (Punktzahl × Punktwert × Steigerungsfaktor × Menge, kaufmännisch auf Cent gerundet) leben zentral in `backend/src/lib/goae.ts`; Steigerungsfaktoren über dem Regelhöchstsatz von 2,3 verlangen serverseitig eine Begründung (GOÄ §5 Abs. 2). Rechnungen durchlaufen den Status Entwurf → Versendet → Bezahlt/Überfällig/Storniert; Positionen sind nur im Entwurf editierbar. Ein einfaches Mahnwesen (Mahnstufe + Zeitpunkt) ist über einen eigenen Endpunkt abbildbar. Für jede Rechnung gibt es einen PDF-Export (pdfkit) und einen PADneXt-orientierten XML-Export — Letzterer ist ausdrücklich eine vereinfachte, **nicht gegen das offizielle PADneXt-XSD validierte** Startversion, die vor dem produktiven Einsatz mit einer Verrechnungsstelle geprüft werden muss. Zwei neue Berechtigungen (`invoices:read`/`invoices:write`) sind Arzt und Praxispersonal standardmäßig zugewiesen, `goae_codes:manage` ist admin-exklusiv (Verwaltung → „GOÄ-Ziffern").
- **Phase 4 (abgeschlossen):** Statistiken/Dashboard. Vier Aggregations-Endpunkte (`/api/stats/overview`, `/revenue-by-period`, `/top-goae-codes`, `/utilization-by-doctor`) liefern ausschließlich über Datum, Behandler oder GOÄ-Ziffer aggregierte Kennzahlen — keine Antwort enthält Patientennamen oder andere einzelpatientenbezogene Felder, was ein dedizierter Test explizit prüft. Die neue Berechtigung `stats:read` ist standardmäßig nur der Admin-Rolle zugewiesen. Das Frontend-Dashboard (Nav-Punkt „Dashboard", nur sichtbar mit `stats:read`) zeigt vier Kennzahlen-Kacheln (Umsatz, Außenstände, Termine, neue Patienten), ein Umsatz-Balkendiagramm mit Hover-Tooltip und zwei Tabellen/Ranglisten (häufigste GOÄ-Ziffern, Auslastung je Behandler) hinter einem gemeinsamen Datumsbereich-Filter (Presets: 7/30/90 Tage, dieser Monat).
- **Phase 5–6:** Siehe Programmierplan. KI-Modul-Integration (Phase 5), Härtung/Compliance (Phase 6) sind noch offen.

## Hinweis zur UI-Referenz

Der ursprüngliche Plan sah vor, eine bestehende Vanilla-JS-Oberfläche
(`pulse-patienten-termine.html`) als Design-Referenz zu migrieren. Diese Datei
existierte in keinem zugänglichen Repository; das Apple-orientierte
Design-System (Farb-Tokens, Light/Dark Mode, `-apple-system`-Schriftstapel,
„Live-Pille"-Statusanzeige) wurde daher direkt in React/CSS-Variablen nach der
im Plan beschriebenen Spezifikation neu umgesetzt, statt migriert.
