import PDFDocument from "pdfkit";
import type { Organization, Patient } from "@prisma/client";
import type { LetterDraftContent } from "@pulse/shared";
import { MEDICAL_AI_DISCLAIMER } from "./ai/guardrails.js";

/** Renders an approved (APPLIED) AI-drafted letter as a PDF buffer. */
export function renderLetterPdf(content: LetterDraftContent, patient: Patient, organization: Organization): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(14).text(organization.name);
    doc.moveDown();
    doc.fontSize(10).text(new Date().toLocaleDateString("de-DE"), { align: "right" });
    doc.moveDown();

    doc.fontSize(12).text(`Betrifft: ${content.subject}`);
    doc.moveDown();
    doc.fontSize(10).text(`Patient: ${patient.firstName} ${patient.lastName}, geboren am ${patient.dateOfBirth.toLocaleDateString("de-DE")}`);
    doc.moveDown();

    doc.fontSize(11).text(content.salutation);
    doc.moveDown();

    doc.fontSize(10).text("Anamnese", { underline: true });
    doc.fontSize(10).text(content.anamnese);
    doc.moveDown();

    doc.fontSize(10).text("Befund", { underline: true });
    doc.fontSize(10).text(content.befund);
    doc.moveDown();

    doc.fontSize(10).text("Empfehlung", { underline: true });
    doc.fontSize(10).text(content.empfehlung);
    doc.moveDown(2);

    doc.fontSize(11).text(content.closing);

    doc.fontSize(7).fillColor("#888").text(MEDICAL_AI_DISCLAIMER, 50, doc.page.height - 70, { width: 495 });

    doc.end();
  });
}
