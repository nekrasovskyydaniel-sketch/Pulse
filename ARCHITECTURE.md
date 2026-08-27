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

- **Phase 0 (dieser Commit):** Monorepo-Grundgerüst, CI (Lint/Typecheck/Test), diese Architekturentscheidung.
- **Phase 1 (dieser Commit, Start):** Postgres-Schema (Organizations, Users, Patients, Cases, Appointments), Backend-CRUD, JWT-Auth, Feldverschlüsselung, React-UI für Patienten- und Terminverwaltung angebunden an die echte API.
- **Phase 2–6:** Siehe Programmierplan. Rechteverwaltung/Audit-Log (Phase 2), GOÄ-Abrechnung/PADneXt (Phase 3), Statistiken (Phase 4), KI-Modul-Integration (Phase 5), Härtung/Compliance (Phase 6) sind in diesem Schema bereits so angelegt, dass sie ohne Bruch nachgezogen werden können (z. B. `users.role` als Platzhalter für die spätere `roles`/`permissions`-Tabellen, `auditLog`-Tabelle bereits vorhanden für Phase 2).

## Hinweis zur UI-Referenz

Der ursprüngliche Plan sah vor, eine bestehende Vanilla-JS-Oberfläche
(`pulse-patienten-termine.html`) als Design-Referenz zu migrieren. Diese Datei
existierte in keinem zugänglichen Repository; das Apple-orientierte
Design-System (Farb-Tokens, Light/Dark Mode, `-apple-system`-Schriftstapel,
„Live-Pille"-Statusanzeige) wurde daher direkt in React/CSS-Variablen nach der
im Plan beschriebenen Spezifikation neu umgesetzt, statt migriert.
