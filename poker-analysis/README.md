# GGPoker Turnier-Analyse aus Screenshots (Prototyp)

Eigenständiges Python-Modul zur **Post-Session-Analyse** von Screenshots
bereits abgeschlossener GGPoker-Turniere: Karten, Positionen, Aktionen und
Beträge werden per OCR/Computer Vision aus Screenshots extrahiert, zu
Händen zusammengeführt, in SQLite gespeichert und zu Spieler-Statistiken
(eigene + Gegner) aggregiert.

**Kein Screen-Capture, kein Polling, keine Anbindung an ein laufendes
Spiel.** Reine Analyse von Bilddateien, die der Nutzer bereitstellt.

Dieses Modul lebt unabhängig vom restlichen Pulse-Repository (einem
Arztpraxis-Verwaltungssystem) in diesem eigenen Ordner und teilt sich
keinen Code, keine Datenbank und keine Abhängigkeiten damit.

## Status: Prototyp

Es liegen aktuell **keine echten GGPoker-Screenshots** vor. Damit die
komplette Pipeline (OCR → Kartenerkennung → Review → Datenmodell →
Stat-Engine → Reporting) trotzdem end-to-end demonstrierbar und testbar
ist, generiert `scripts/generate_sample_screenshot.py` **synthetische
Test-Screenshots**, die die relevanten Werte als Klartext an fest
definierten Koordinaten rendern (siehe `config/layout_desktop_v1.yaml`).

**Vor produktiver Nutzung mit echten Screenshots ist zwingend eine
Neukalibrierung nötig** — siehe Abschnitt „Kalibrierung" unten. Ohne das
liefert die OCR-Extraktion auf echten Screenshots keine sinnvollen Werte,
da die ROI-Koordinaten aktuell nur auf die synthetischen Test-Bilder passen.

## Architektur (Module)

```
src/pulse_poker/
  extraction/   Screenshot -> Rohwerte (ROI-Config, Tesseract-OCR, Kartenerkennung, manuelles Review)
  model/        Domänenmodell (Hand/PlayerSeat/Action) + SQLite-Schema + Hand-Zusammenführung
  stats/        Stat-Engine (VPIP/PFR/3Bet/CBet/WTSD/AF/...) + GTO-Referenzwerte/Leak-Erkennung
  classify/     Spielertyp-Klassifikation (TAG/LAG/...) + Bet-Sizing-Musteranalyse
  reporting/    Charts (plotly/matplotlib) + HTML-/PDF-Report
  dashboard/    Streamlit-Dashboard
scripts/        CLI-Einstiegspunkte (siehe unten) + Test-Daten-Generierung
config/         ROI-Layout-Konfiguration, Beispiel-Import-Manifest
tests/          pytest-Suite (Stat-Engine, Klassifikation, Leak-Erkennung) + synthetische Test-Screenshots
```

Die Module sind bewusst voneinander entkoppelt: Die Stat-Engine arbeitet
auf dem `Hand`-Domänenmodell (`model/domain.py`) und ist unabhängig davon,
ob die Daten aus Screenshot-OCR oder einem klassischen
Hand-History-Textparser stammen.

## Setup

```bash
cd poker-analysis
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -e .          # macht `pulse_poker` importierbar

# Systemabhängigkeit: Tesseract OCR
sudo apt-get install tesseract-ocr    # Debian/Ubuntu
# macOS: brew install tesseract
```

## Nutzung

### 1. Prototyp: Extraktion aus EINEM Screenshot

```bash
python scripts/generate_sample_screenshot.py   # erzeugt Test-Screenshots in tests/sample_data/
python scripts/prototype_extract.py tests/sample_data/sample_table_snapshot_hand001_flop.png \
    --type table_snapshot [--review]
```

Gibt alle erkannten Felder (Karten, Positionen, Stacks, Pot, Aktionen)
zur Kontrolle auf der Konsole aus. `--review` öffnet einen interaktiven
Korrektur-Prompt pro Feld, bevor mit der vollen Pipeline weitergearbeitet wird.

### 2. Batch-Import mehrerer Screenshots/Hände

Eine Manifest-Datei (siehe `config/sample_manifest.json`) beschreibt, welche
Screenshots zu welcher Hand gehören und welche Street sie zeigen:

```bash
python scripts/import_batch.py config/sample_manifest.json [--review] --db data/poker.db
```

Führt Preflop/Flop/Turn/River-Screenshots derselben Hand zusammen
(`model/hand_builder.py`) und speichert sie in SQLite.

### 3. Dashboard (Stats, Leaks, Klassifikation, Export)

```bash
streamlit run src/pulse_poker/dashboard/app.py -- --db data/poker.db
```

Zeigt pro Spieler VPIP/PFR/3-Bet/AF/etc., positionale Heatmap,
GTO-Abgleich mit Klartext-Leaks, Spielertyp-Klassifikation (TAG/LAG/...),
Bet-Sizing-Muster sowie HTML-/PDF-Export.

### 4. Tests

```bash
pytest
```

Die Tests laufen auf synthetischen `Hand`-Objekten (kein OCR nötig) und
decken Stat-Engine, Leak-Erkennung und Klassifikation ab.

## Kalibrierung (sobald echte Screenshots vorliegen)

1. Einen echten Screenshot mit dem Kalibrierungs-Tool rastern:
   ```bash
   python scripts/calibrate_roi.py pfad/zum/echten_screenshot.png
   ```
   Erzeugt `..._echten_screenshot.grid.png` mit beschrifteten Pixel-Linien
   alle 50px, um Koordinaten optisch abzulesen.
2. Für jede benötigte Information (Pot, Stacks, Positionen, Karten, Namen,
   Aktionen) die x/y/Breite/Höhe in `config/layout_desktop_v1.yaml` unter
   dem passenden `screenshot_types`-Eintrag eintragen (oder eine neue
   Layout-Datei für eine andere Auflösung/Client-Version anlegen).
3. **Kartenerkennung:** Im echten GGPoker-Client sind Karten Grafiken, keine
   Text-Icons — reine OCR (`extraction/card_recognition.py::parse_card_text`)
   wird dort vermutlich NICHT zuverlässig funktionieren. Stattdessen
   `TemplateCardMatcher` in derselben Datei mit 52 aus echten Screenshots
   ausgeschnittenen Referenzbildern befüllen (ein PNG pro Karte, Dateiname
   z.B. `As.png`).
4. Mit `scripts/prototype_extract.py --review` gegen den echten Screenshot
   verifizieren, bis alle Felder stimmen.

## Bekannte Einschränkungen des Prototyp-Stands

- **Aktionsreihenfolge:** Da pro Street nur EIN Screenshot vorgesehen ist
  (kein Bild pro Einzelaktion), approximiert `hand_builder.py` die
  Handlungsreihenfolge über die Sitznummer, nicht die tatsächliche
  Poker-Reihenfolge. 3-Bet-/C-Bet-Erkennung in der Stat-Engine ist dadurch
  nur so präzise wie diese Annäherung — siehe Docstring in
  `stats/engine.py`. Zeigt ein Screenshot-Typ zusätzlich ein Aktions-Log,
  sollte dieses stattdessen als Quelle für die Reihenfolge genutzt werden.
- **Street-Zuordnung:** Muss beim Import aktuell manuell im Manifest
  angegeben werden (`import_batch.py`); eine Heuristik über die Anzahl
  sichtbarer Board-Karten wäre eine naheliegende spätere Automatisierung.
- **GTO-Referenzwerte** (`stats/gto_reference.py`) sind grobe, in der
  Trainingsliteratur gängige Richtwerte für 6-Max-Turniere — keine
  Solver-Outputs. Sie dienen zur groben Leak-Erkennung, nicht als exakte
  Zielwerte.
- **Kleine Stichproben:** Bei Screenshot-basierter Erfassung ist mit wenigen
  Händen pro Gegner zu rechnen; die Klassifikation (`classify/player_types.py`)
  verweigert daher unterhalb von `min_hands` (Default 25) eine Aussage.
