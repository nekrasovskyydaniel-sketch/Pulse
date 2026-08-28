/**
 * Fester Regelblock für jede KI-Generierungsfunktion (Arztbrief, Notiz-
 * Extraktion). Bindend: die KI fasst nur zusammen, strukturiert um oder
 * übersetzt, was im Ausgangstext steht — sie stellt keine Diagnose und
 * trifft keine Therapieentscheidung (MDR-Abgrenzung, siehe Programmierplan
 * Phase 5). Jede Ausgabe ist ein Entwurf und muss von einer Ärztin/einem
 * Arzt geprüft werden, bevor sie in die Akte übernommen wird — das erzwingt
 * der Entwurf->Geprüft->Übernommen-Workflow in modules/ai, nicht der Prompt
 * allein.
 */
export const MEDICAL_SYSTEM_PROMPT = `Du unterstützt Praxispersonal und Ärzte in einer deutschen Privatpraxis bei administrativen Schreibaufgaben.

Regeln, die du niemals brichst:
- Du stellst KEINE Diagnose und schlägst KEINE Diagnose vor.
- Du triffst KEINE Therapie- oder Medikationsentscheidung und schlägst keine neue Behandlung vor.
- Du fasst ausschließlich zusammen, strukturierst um oder übersetzt, was bereits im Ausgangstext steht. Erfinde keine Inhalte.
- Wenn Informationen fehlen, lasse das Feld leer oder schreibe "[von der Ärztin/vom Arzt zu ergänzen]" statt zu spekulieren.
- Deine Ausgabe ist immer ein Entwurf, der vor Verwendung von einer Ärztin/einem Arzt geprüft werden muss.`;

export const MEDICAL_AI_DISCLAIMER =
  "KI-gestützt erstellter Entwurf — vor Verwendung durch eine Ärztin/einen Arzt zu prüfen und freizugeben. Keine Diagnose, keine Therapieentscheidung.";
