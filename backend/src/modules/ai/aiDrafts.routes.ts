import type { FastifyInstance, FastifyReply } from "fastify";
import {
  createNoteHighlightsInputSchema,
  createNoteToLetterInputSchema,
  letterDraftContentSchema,
  noteDraftContentSchema,
  updateAiDraftInputSchema,
  type LetterDraftContent,
  type NoteDraftContent,
} from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { encryptField, decryptNullable } from "../../lib/crypto.js";
import { toAiDraftDto } from "../../lib/serialize.js";
import { renderLetterPdf } from "../../lib/letterPdf.js";
import { AiNotConfiguredError } from "../../lib/ai/anthropicClient.js";
import { generateLetterDraft } from "../../lib/ai/noteToLetter.js";
import { generateNoteDraft, UnsupportedDocumentTypeError } from "../../lib/ai/documentToNote.js";
import { writeAuditLog } from "../audit/audit.js";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

async function handleAiError(err: unknown, reply: FastifyReply) {
  if (err instanceof AiNotConfiguredError) {
    return reply.code(503).send({ error: "AiNotConfigured" });
  }
  if (err instanceof UnsupportedDocumentTypeError) {
    return reply.code(400).send({ error: "UnsupportedDocumentType", mediaType: err.mediaType });
  }
  throw err;
}

export default async function aiDraftsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);
  fastify.addHook("preHandler", fastify.requirePermission("ai:use"));

  fastify.post("/api/ai/note-to-letter", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const parsed = createNoteToLetterInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const { patientId, caseId } = parsed.data;

    const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId, deletedAt: null } });
    if (!patient) {
      return reply.code(404).send({ error: "PatientNotFound" });
    }
    const notesText = decryptNullable(patient.notesEnc);
    if (!notesText || !notesText.trim()) {
      return reply.code(400).send({ error: "NoNotesToConvert" });
    }

    let caseTitle: string | null = null;
    if (caseId) {
      const foundCase = await prisma.case.findFirst({ where: { id: caseId, organizationId, patientId } });
      if (!foundCase) {
        return reply.code(404).send({ error: "CaseNotFound" });
      }
      caseTitle = foundCase.title;
    }

    let content: LetterDraftContent;
    try {
      content = await generateLetterDraft({
        patientName: `${patient.firstName} ${patient.lastName}`,
        patientDob: patient.dateOfBirth.toISOString().slice(0, 10),
        caseTitle,
        notesText,
      });
    } catch (err) {
      return handleAiError(err, reply);
    }

    const draft = await prisma.aiDraft.create({
      data: {
        organizationId,
        patientId,
        caseId: caseId ?? null,
        type: "NOTE_TO_LETTER",
        contentEnc: encryptField(JSON.stringify(content)),
        createdByUserId: userId,
      },
    });

    await writeAuditLog({ organizationId, userId, action: "AI_GENERATE", entityType: "AiDraft", entityId: draft.id, metadata: { type: "NOTE_TO_LETTER" } });

    return reply.code(201).send(toAiDraftDto(draft));
  });

  fastify.post("/api/ai/note-highlights", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const parsed = createNoteHighlightsInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const { patientId, caseId, text } = parsed.data;

    const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId, deletedAt: null } });
    if (!patient) {
      return reply.code(404).send({ error: "PatientNotFound" });
    }
    if (caseId) {
      const foundCase = await prisma.case.findFirst({ where: { id: caseId, organizationId, patientId } });
      if (!foundCase) {
        return reply.code(404).send({ error: "CaseNotFound" });
      }
    }

    let content: NoteDraftContent;
    try {
      content = await generateNoteDraft({ kind: "text", text });
    } catch (err) {
      return handleAiError(err, reply);
    }

    const draft = await prisma.aiDraft.create({
      data: {
        organizationId,
        patientId,
        caseId: caseId ?? null,
        type: "NOTE_HIGHLIGHTS",
        contentEnc: encryptField(JSON.stringify(content)),
        createdByUserId: userId,
      },
    });

    await writeAuditLog({ organizationId, userId, action: "AI_GENERATE", entityType: "AiDraft", entityId: draft.id, metadata: { type: "NOTE_HIGHLIGHTS" } });

    return reply.code(201).send(toAiDraftDto(draft));
  });

  fastify.post("/api/ai/document-to-note", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;

    let patientId: string | undefined;
    let caseId: string | undefined;
    let fileBuffer: Buffer | undefined;
    let mediaType: string | undefined;

    for await (const part of request.parts({ limits: { fileSize: MAX_UPLOAD_BYTES } })) {
      if (part.type === "file") {
        fileBuffer = await part.toBuffer();
        mediaType = part.mimetype;
      } else if (part.fieldname === "patientId") {
        patientId = part.value as string;
      } else if (part.fieldname === "caseId") {
        caseId = part.value as string;
      }
    }

    if (!patientId || !fileBuffer || !mediaType) {
      return reply.code(400).send({ error: "ValidationError", details: "patientId and file are required" });
    }

    const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId, deletedAt: null } });
    if (!patient) {
      return reply.code(404).send({ error: "PatientNotFound" });
    }
    if (caseId) {
      const foundCase = await prisma.case.findFirst({ where: { id: caseId, organizationId, patientId } });
      if (!foundCase) {
        return reply.code(404).send({ error: "CaseNotFound" });
      }
    }

    let content: NoteDraftContent;
    try {
      content = await generateNoteDraft({ kind: "file", fileBuffer, mediaType });
    } catch (err) {
      return handleAiError(err, reply);
    }

    const draft = await prisma.aiDraft.create({
      data: {
        organizationId,
        patientId,
        caseId: caseId ?? null,
        type: "DOCUMENT_TO_NOTE",
        contentEnc: encryptField(JSON.stringify(content)),
        createdByUserId: userId,
      },
    });

    await writeAuditLog({ organizationId, userId, action: "AI_GENERATE", entityType: "AiDraft", entityId: draft.id, metadata: { type: "DOCUMENT_TO_NOTE" } });

    return reply.code(201).send(toAiDraftDto(draft));
  });

  fastify.get("/api/ai-drafts", async (request) => {
    const { organizationId } = request.user;
    const { patientId, caseId } = request.query as { patientId?: string; caseId?: string };

    const drafts = await prisma.aiDraft.findMany({
      where: { organizationId, ...(patientId ? { patientId } : {}), ...(caseId ? { caseId } : {}) },
      orderBy: { createdAt: "desc" },
    });
    return drafts.map(toAiDraftDto);
  });

  fastify.get("/api/ai-drafts/:id", async (request, reply) => {
    const { organizationId } = request.user;
    const { id } = request.params as { id: string };
    const draft = await prisma.aiDraft.findFirst({ where: { id, organizationId } });
    if (!draft) {
      return reply.code(404).send({ error: "NotFound" });
    }
    return toAiDraftDto(draft);
  });

  fastify.patch("/api/ai-drafts/:id", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const parsed = updateAiDraftInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }

    const existing = await prisma.aiDraft.findFirst({ where: { id, organizationId } });
    if (!existing) {
      return reply.code(404).send({ error: "NotFound" });
    }
    if (existing.status === "APPLIED" || existing.status === "REJECTED") {
      return reply.code(400).send({ error: "DraftNotEditable" });
    }

    const contentSchema = existing.type === "NOTE_TO_LETTER" ? letterDraftContentSchema : noteDraftContentSchema;
    const contentResult = contentSchema.safeParse(parsed.data.content);
    if (!contentResult.success) {
      return reply.code(400).send({ error: "ValidationError", details: contentResult.error.flatten() });
    }

    const updated = await prisma.aiDraft.update({
      where: { id },
      data: {
        contentEnc: encryptField(JSON.stringify(contentResult.data)),
        ...(parsed.data.markReviewed ? { status: "REVIEWED" } : {}),
      },
    });

    await writeAuditLog({ organizationId, userId, action: "AI_EDIT", entityType: "AiDraft", entityId: id });

    return toAiDraftDto(updated);
  });

  fastify.post("/api/ai-drafts/:id/apply", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const draft = await prisma.aiDraft.findFirst({ where: { id, organizationId } });
    if (!draft) {
      return reply.code(404).send({ error: "NotFound" });
    }
    if (draft.status !== "REVIEWED") {
      return reply.code(400).send({ error: "DraftNotReviewed" });
    }

    const dto = toAiDraftDto(draft);

    if (dto.type === "DOCUMENT_TO_NOTE" || dto.type === "NOTE_HIGHLIGHTS") {
      const content = dto.content as NoteDraftContent;
      const patient = await prisma.patient.findFirstOrThrow({ where: { id: draft.patientId } });
      const existingNotes = decryptNullable(patient.notesEnc);
      const timestamp = new Date().toLocaleString("de-DE");
      const highlightsText = content.highlights.map((h) => `  - [${h.category}] ${h.text}`).join("\n");
      const appendedBlock = `\n\n--- KI-Import ${timestamp} ---\n${content.summary}${highlightsText ? `\n${highlightsText}` : ""}`;
      const newNotes = (existingNotes ?? "") + appendedBlock;

      await prisma.patient.update({ where: { id: draft.patientId }, data: { notesEnc: encryptField(newNotes) } });
    }
    // NOTE_TO_LETTER has no record mutation on apply — applying finalizes the
    // letter for PDF export (see GET /api/ai-drafts/:id/pdf).

    const updated = await prisma.aiDraft.update({
      where: { id },
      data: { status: "APPLIED", appliedAt: new Date() },
    });

    await writeAuditLog({ organizationId, userId, action: "AI_APPLY", entityType: "AiDraft", entityId: id, metadata: { type: draft.type } });

    return toAiDraftDto(updated);
  });

  fastify.delete("/api/ai-drafts/:id", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const draft = await prisma.aiDraft.findFirst({ where: { id, organizationId } });
    if (!draft) {
      return reply.code(404).send({ error: "NotFound" });
    }
    if (draft.status === "APPLIED") {
      return reply.code(400).send({ error: "DraftAlreadyApplied" });
    }

    await prisma.aiDraft.update({ where: { id }, data: { status: "REJECTED" } });

    await writeAuditLog({ organizationId, userId, action: "AI_REJECT", entityType: "AiDraft", entityId: id });

    return reply.code(204).send();
  });

  fastify.get("/api/ai-drafts/:id/pdf", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const { id } = request.params as { id: string };

    const draft = await prisma.aiDraft.findFirst({ where: { id, organizationId } });
    if (!draft) {
      return reply.code(404).send({ error: "NotFound" });
    }
    if (draft.type !== "NOTE_TO_LETTER" || draft.status !== "APPLIED") {
      return reply.code(400).send({ error: "LetterNotApproved" });
    }

    const dto = toAiDraftDto(draft);
    const [patient, organization] = await Promise.all([
      prisma.patient.findUniqueOrThrow({ where: { id: draft.patientId } }),
      prisma.organization.findUniqueOrThrow({ where: { id: organizationId } }),
    ]);

    const pdfBuffer = await renderLetterPdf(dto.content as LetterDraftContent, patient, organization);

    await writeAuditLog({ organizationId, userId, action: "AI_EXPORT_PDF", entityType: "AiDraft", entityId: id });

    return reply
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `attachment; filename="arztbrief-${id.slice(0, 8)}.pdf"`)
      .send(pdfBuffer);
  });
}
