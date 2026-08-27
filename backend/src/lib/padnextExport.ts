import type { GoaeCode, Invoice, InvoiceItem, Organization, Patient } from "@prisma/client";

type InvoiceItemWithCode = InvoiceItem & { goaeCode: GoaeCode };
type InvoiceWithItems = Invoice & { items: InvoiceItemWithCode[] };

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatEuros(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Erzeugt einen PADneXt-orientierten XML-Export einer Rechnung.
 *
 * WICHTIG: Dies ist eine vereinfachte, an der PADneXt-Struktur orientierte
 * Startversion (Patient-/Rechnungs-/Positionsdaten in plausibler Form), aber
 * KEINE gegen das offizielle PADneXt-XSD-Schema validierte Implementierung.
 * Vor dem produktiven Einsatz mit einer privatärztlichen Verrechnungsstelle
 * muss dieser Export gegen deren konkrete PADneXt-Schemaversion geprüft und
 * ggf. angepasst werden (siehe Programmierplan Phase 3).
 */
export function generatePadnextXml(invoice: InvoiceWithItems, patient: Patient, organization: Organization): string {
  const items = invoice.items
    .map(
      (item) => `    <Position>
      <Ziffer>${escapeXml(item.goaeCode.code)}</Ziffer>
      <Bezeichnung>${escapeXml(item.goaeCode.description)}</Bezeichnung>
      <Punktzahl>${item.goaeCode.points.toString()}</Punktzahl>
      <Steigerungsfaktor>${item.factor.toString()}</Steigerungsfaktor>
      <Menge>${item.quantity}</Menge>
      ${item.justification ? `<Begruendung>${escapeXml(item.justification)}</Begruendung>\n      ` : ""}<Betrag Waehrung="EUR">${formatEuros(item.amountCents)}</Betrag>
    </Position>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<PADneXt schemaHinweis="vereinfachter Startexport, nicht XSD-validiert">
  <Absender>
    <Name>${escapeXml(organization.name)}</Name>
  </Absender>
  <Patient>
    <Vorname>${escapeXml(patient.firstName)}</Vorname>
    <Nachname>${escapeXml(patient.lastName)}</Nachname>
    <Geburtsdatum>${formatDate(patient.dateOfBirth)}</Geburtsdatum>
    ${patient.addressLine ? `<Adresse>${escapeXml(patient.addressLine)}</Adresse>` : ""}
  </Patient>
  <Rechnung>
    <Rechnungsnummer>${escapeXml(invoice.invoiceNumber)}</Rechnungsnummer>
    <Rechnungsdatum>${formatDate(invoice.issuedAt)}</Rechnungsdatum>
    ${invoice.dueAt ? `<Faelligkeitsdatum>${formatDate(invoice.dueAt)}</Faelligkeitsdatum>` : ""}
    <Gesamtbetrag Waehrung="EUR">${formatEuros(invoice.totalCents)}</Gesamtbetrag>
    <Positionen>
${items}
    </Positionen>
  </Rechnung>
</PADneXt>
`;
}
