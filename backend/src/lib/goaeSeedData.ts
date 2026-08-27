import { prisma } from "./prisma.js";

/**
 * Kleine, illustrative Startmenge häufig zitierter GOÄ-Ziffern. Dies ist
 * KEIN vollständiges oder rechtsverbindliches Gebührenverzeichnis — vor
 * Produktivbetrieb gegen die aktuell gültige Anlage zur GOÄ abgleichen und
 * über die Admin-Oberfläche ("Verwaltung" → "GOÄ-Ziffern") vervollständigen.
 */
const STARTER_GOAE_CODES = [
  { code: "1", description: "Beratung – auch mittels Fernsprecher", points: "80" },
  { code: "3", description: "Eingehende, das gewöhnliche Maß übersteigende Beratung", points: "150" },
  { code: "5", description: "Symptombezogene Untersuchung", points: "80" },
  { code: "6", description: "Vollständige körperliche Untersuchung", points: "150" },
  { code: "7", description: "Kurze Bescheinigung", points: "30" },
  { code: "250", description: "Kleine Blutentnahme", points: "30" },
] as const;

export async function ensureGoaeCodesSeeded(): Promise<void> {
  for (const entry of STARTER_GOAE_CODES) {
    await prisma.goaeCode.upsert({
      where: { code: entry.code },
      update: {},
      create: entry,
    });
  }
}
