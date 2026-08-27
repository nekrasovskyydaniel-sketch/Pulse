import PDFDocument from "pdfkit";
import type { GoaeCode, Invoice, InvoiceItem, Organization, Patient } from "@prisma/client";

type InvoiceItemWithCode = InvoiceItem & { goaeCode: GoaeCode };
type InvoiceWithItems = Invoice & { items: InvoiceItemWithCode[] };

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Entwurf",
  SENT: "Versendet",
  PAID: "Bezahlt",
  OVERDUE: "Überfällig",
  CANCELLED: "Storniert",
};

/** Renders a GOÄ invoice as a PDF buffer. Layout is intentionally simple/legible, not a branded template. */
export function renderInvoicePdf(invoice: InvoiceWithItems, patient: Patient, organization: Organization): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text(organization.name, { align: "left" });
    doc.moveDown(0.2);
    doc.fontSize(10).fillColor("#555").text("Rechnung gemäß Gebührenordnung für Ärzte (GOÄ)");
    doc.fillColor("black");
    doc.moveDown();

    doc.fontSize(14).text(`Rechnung ${invoice.invoiceNumber}`);
    doc.fontSize(10);
    doc.text(`Rechnungsdatum: ${invoice.issuedAt.toLocaleDateString("de-DE")}`);
    if (invoice.dueAt) {
      doc.text(`Fällig am: ${invoice.dueAt.toLocaleDateString("de-DE")}`);
    }
    doc.text(`Status: ${STATUS_LABELS[invoice.status] ?? invoice.status}`);
    doc.moveDown();

    doc.fontSize(11).text("Rechnungsempfänger");
    doc.fontSize(10);
    doc.text(`${patient.firstName} ${patient.lastName}`);
    doc.text(`Geboren am: ${patient.dateOfBirth.toLocaleDateString("de-DE")}`);
    if (patient.addressLine) {
      doc.text(patient.addressLine);
    }
    doc.moveDown();

    const tableTop = doc.y;
    const columns = { code: 50, description: 100, points: 300, factor: 360, quantity: 420, amount: 470 };
    doc.fontSize(9).fillColor("#555");
    doc.text("Ziffer", columns.code, tableTop);
    doc.text("Beschreibung", columns.description, tableTop);
    doc.text("Punkte", columns.points, tableTop);
    doc.text("Faktor", columns.factor, tableTop);
    doc.text("Menge", columns.quantity, tableTop);
    doc.text("Betrag", columns.amount, tableTop);
    doc.fillColor("black");
    doc.moveTo(50, tableTop + 14).lineTo(545, tableTop + 14).stroke();

    let y = tableTop + 20;
    for (const item of invoice.items) {
      doc.fontSize(9);
      doc.text(item.goaeCode.code, columns.code, y, { width: 45 });
      doc.text(item.goaeCode.description, columns.description, y, { width: 195 });
      doc.text(item.goaeCode.points.toString(), columns.points, y, { width: 55 });
      doc.text(item.factor.toString(), columns.factor, y, { width: 55 });
      doc.text(String(item.quantity), columns.quantity, y, { width: 45 });
      doc.text(formatCents(item.amountCents), columns.amount, y, { width: 75 });
      if (item.justification) {
        y += 13;
        doc.fontSize(8).fillColor("#555").text(`Begründung: ${item.justification}`, columns.description, y, { width: 400 });
        doc.fillColor("black");
      }
      y += 18;
    }

    doc.moveTo(50, y).lineTo(545, y).stroke();
    y += 10;
    doc.fontSize(11).text(`Gesamtbetrag: ${formatCents(invoice.totalCents)}`, columns.factor, y);

    doc.fontSize(8).fillColor("#888");
    doc.text(
      "Hinweis: Steigerungsfaktoren oberhalb des Regelhöchstsatzes (2,3) sind gemäß § 5 Abs. 2 GOÄ begründet.",
      50,
      doc.page.height - 80,
      { width: 495 },
    );

    doc.end();
  });
}
