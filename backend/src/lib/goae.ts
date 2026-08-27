import { Prisma } from "@prisma/client";

/**
 * Der amtliche Punktwert der GOÄ (Cent je Punkt) ist bundeseinheitlich per
 * Verordnung festgelegt, nicht praxisindividuell konfigurierbar, und ändert
 * sich nur durch eine GOÄ-Novellierung. Vor Produktivbetrieb gegen die
 * aktuell gültige Fassung der Gebührenordnung für Ärzte prüfen.
 */
export const GOAE_POINT_VALUE_CENTS = new Prisma.Decimal("5.82873");

/**
 * Berechnet den Rechnungsbetrag einer GOÄ-Position in ganzen Cent:
 * Punktzahl × Punktwert × Steigerungsfaktor × Menge, kaufmännisch gerundet.
 */
export function calculateInvoiceItemAmountCents(params: {
  points: Prisma.Decimal | number | string;
  factor: Prisma.Decimal | number | string;
  quantity: number;
}): number {
  const amount = new Prisma.Decimal(params.points)
    .mul(GOAE_POINT_VALUE_CENTS)
    .mul(params.factor)
    .mul(params.quantity);
  return amount.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * GOÄ §5 Abs. 2: Steigerungsfaktoren oberhalb des Regelhöchstsatzes (2,3 für
 * die meisten Leistungen) erfordern eine schriftliche Begründung auf der
 * Rechnung.
 */
export const REGELHOECHSTSATZ = new Prisma.Decimal("2.3");

export function requiresJustification(factor: Prisma.Decimal | number | string): boolean {
  return new Prisma.Decimal(factor).greaterThan(REGELHOECHSTSATZ);
}
