// Diese Datei nutzt bewusst "zod/v4", NICHT das reguläre "zod" (v3), das der
// Rest des Projekts (inkl. @pulse/shared) verwendet: der Anthropic-SDK-Helfer
// `zodOutputFormat()` verlangt Schemas vom Typ `zod/v4`'s `ZodType`, die mit
// v3-Schemas nicht kompatibel sind. Die Feldform ist absichtlich identisch zu
// `letterDraftContentSchema`/`noteDraftContentSchema` aus @pulse/shared — nur
// als reine strukturelle Vorgabe für die Anthropic-Structured-Outputs-API,
// nicht zur Validierung von API-Ein-/Ausgaben (das übernimmt weiterhin die
// v3-Variante in @pulse/shared).
import { z } from "zod/v4";

export const letterDraftAiSchema = z.object({
  subject: z.string().describe("Betreffzeile des Arztbriefs"),
  salutation: z.string().describe("Anrede, z. B. 'Sehr geehrte Frau Kollegin,'"),
  anamnese: z.string().describe("Anamnese/Vorgeschichte, aus den Notizen zusammengefasst"),
  befund: z.string().describe("Befund/Untersuchungsergebnisse, aus den Notizen zusammengefasst"),
  empfehlung: z
    .string()
    .describe("Empfehlung/weiteres Vorgehen — nur was in den Notizen bereits angedacht ist, keine neue Therapieentscheidung"),
  closing: z.string().describe("Grußformel, z. B. 'Mit freundlichen kollegialen Grüßen'"),
});

export const noteHighlightAiSchema = z.object({
  category: z.enum(["ALLERGY", "MEDICATION", "DIAGNOSIS", "ACTION_ITEM", "OTHER"]),
  text: z.string(),
});

export const noteDraftAiSchema = z.object({
  summary: z.string().describe("Kurze Zusammenfassung des Dokuments/Textes als Notiz für die Patientenakte"),
  highlights: z.array(noteHighlightAiSchema).describe("Wichtige Einzelpunkte: Allergien, Medikation, Diagnosen, offene Aufgaben"),
});
