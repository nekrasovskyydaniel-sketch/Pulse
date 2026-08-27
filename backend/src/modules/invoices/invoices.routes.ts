import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { createInvoiceInputSchema, updateInvoiceInputSchema, type InvoiceItemInput } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { calculateInvoiceItemAmountCents, requiresJustification } from "../../lib/goae.js";
import { toInvoiceDto } from "../../lib/serialize.js";
import { renderInvoicePdf } from "../../lib/invoicePdf.js";
import { generatePadnextXml } from "../../lib/padnextExport.js";
import { writeAuditLog } from "../audit/audit.js";

const invoiceInclude = { items: { include: { goaeCode: true } } } satisfies Prisma.InvoiceInclude;

async function nextInvoiceNumber(tx: Prisma.TransactionClient, organizationId: string): Promise<string> {
  const year = new Date().getFullYear();
  const sequence = await tx.invoiceSequence.upsert({
    where: { organizationId_year: { organizationId, year } },
    create: { organizationId, year, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });
  return `R-${year}-${String(sequence.lastNumber).padStart(4, "0")}`;
}

interface PreparedItem {
  goaeCodeId: string;
  factor: string;
  quantity: number;
  justification: string | null;
  amountCents: number;
}

async function prepareItems(
  tx: Prisma.TransactionClient,
  organizationId: string,
  items: InvoiceItemInput[],
): Promise<{ prepared: PreparedItem[]; totalCents: number } | { error: string }> {
  const codes = await tx.goaeCode.findMany({ where: { id: { in: items.map((i) => i.goaeCodeId) } } });
  const codeById = new Map(codes.map((c) => [c.id, c]));

  const prepared: PreparedItem[] = [];
  let totalCents = 0;

  for (const item of items) {
    const code = codeById.get(item.goaeCodeId);
    if (!code) {
      return { error: `GoaeCodeNotFound:${item.goaeCodeId}` };
    }
    if (requiresJustification(item.factor) && !item.justification?.trim()) {
      return { error: `JustificationRequired:${item.goaeCodeId}` };
    }
    const amountCents = calculateInvoiceItemAmountCents({
      points: code.points,
      factor: item.factor,
      quantity: item.quantity,
    });
    prepared.push({
      goaeCodeId: item.goaeCodeId,
      factor: item.factor,
      quantity: item.quantity,
      justification: item.justification ?? null,
      amountCents,
    });
    totalCents += amountCents;
  }

  // organizationId is unused directly here (codes are global) but kept in the
  // signature for a future org-scoped GOÄ price list without changing callers.
  void organizationId;

  return { prepared, totalCents };
}

export default async function invoicesRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  fastify.get(
    "/api/invoices",
    { preHandler: fastify.requirePermission("invoices:read") },
    async (request) => {
      const { organizationId } = request.user;
      const { caseId, patientId } = request.query as { caseId?: string; patientId?: string };

      const invoices = await prisma.invoice.findMany({
        where: { organizationId, ...(caseId ? { caseId } : {}), ...(patientId ? { patientId } : {}) },
        include: invoiceInclude,
        orderBy: { issuedAt: "desc" },
      });

      return invoices.map(toInvoiceDto);
    },
  );

  fastify.get(
    "/api/invoices/:id",
    { preHandler: fastify.requirePermission("invoices:read") },
    async (request, reply) => {
      const { organizationId } = request.user;
      const { id } = request.params as { id: string };

      const invoice = await prisma.invoice.findFirst({
        where: { id, organizationId },
        include: invoiceInclude,
      });
      if (!invoice) {
        return reply.code(404).send({ error: "NotFound" });
      }
      return toInvoiceDto(invoice);
    },
  );

  fastify.post(
    "/api/invoices",
    { preHandler: fastify.requirePermission("invoices:write") },
    async (request, reply) => {
      const { organizationId, sub: userId } = request.user;
      const parsed = createInvoiceInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
      }
      const input = parsed.data;

      const foundCase = await prisma.case.findFirst({ where: { id: input.caseId, organizationId } });
      if (!foundCase) {
        return reply.code(404).send({ error: "CaseNotFound" });
      }

      const result = await prisma.$transaction(async (tx) => {
        const itemsResult = await prepareItems(tx, organizationId, input.items);
        if ("error" in itemsResult) {
          return itemsResult;
        }

        const invoiceNumber = await nextInvoiceNumber(tx, organizationId);

        const created = await tx.invoice.create({
          data: {
            organizationId,
            caseId: input.caseId,
            patientId: foundCase.patientId,
            invoiceNumber,
            dueAt: input.dueAt ? new Date(input.dueAt) : null,
            totalCents: itemsResult.totalCents,
            items: { create: itemsResult.prepared },
          },
          include: invoiceInclude,
        });

        return { created };
      });

      if ("error" in result) {
        return reply.code(400).send({ error: result.error });
      }

      await writeAuditLog({
        organizationId,
        userId,
        action: "CREATE",
        entityType: "Invoice",
        entityId: result.created.id,
      });

      return reply.code(201).send(toInvoiceDto(result.created));
    },
  );

  fastify.patch(
    "/api/invoices/:id",
    { preHandler: fastify.requirePermission("invoices:write") },
    async (request, reply) => {
      const { organizationId, sub: userId } = request.user;
      const { id } = request.params as { id: string };

      const parsed = updateInvoiceInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
      }
      const input = parsed.data;

      const existing = await prisma.invoice.findFirst({ where: { id, organizationId } });
      if (!existing) {
        return reply.code(404).send({ error: "NotFound" });
      }

      if (input.items && existing.status !== "DRAFT") {
        return reply.code(400).send({ error: "InvoiceNotEditable" });
      }

      const result = await prisma.$transaction(async (tx) => {
        let itemsUpdate: Prisma.InvoiceUpdateInput = {};

        if (input.items) {
          const itemsResult = await prepareItems(tx, organizationId, input.items);
          if ("error" in itemsResult) {
            return itemsResult;
          }
          await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
          itemsUpdate = {
            totalCents: itemsResult.totalCents,
            items: { create: itemsResult.prepared },
          };
        }

        const updated = await tx.invoice.update({
          where: { id },
          data: {
            ...itemsUpdate,
            ...(input.dueAt !== undefined ? { dueAt: input.dueAt ? new Date(input.dueAt) : null } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.status === "PAID" ? { paidAt: new Date() } : {}),
          },
          include: invoiceInclude,
        });

        return { updated };
      });

      if ("error" in result) {
        return reply.code(400).send({ error: result.error });
      }

      await writeAuditLog({
        organizationId,
        userId,
        action: "UPDATE",
        entityType: "Invoice",
        entityId: id,
        metadata: input.status ? { status: input.status } : undefined,
      });

      return toInvoiceDto(result.updated);
    },
  );

  fastify.post(
    "/api/invoices/:id/remind",
    { preHandler: fastify.requirePermission("invoices:write") },
    async (request, reply) => {
      const { organizationId, sub: userId } = request.user;
      const { id } = request.params as { id: string };

      const existing = await prisma.invoice.findFirst({ where: { id, organizationId } });
      if (!existing) {
        return reply.code(404).send({ error: "NotFound" });
      }
      if (existing.status !== "SENT" && existing.status !== "OVERDUE") {
        return reply.code(400).send({ error: "InvoiceNotRemindable" });
      }

      const updated = await prisma.invoice.update({
        where: { id },
        data: {
          status: "OVERDUE",
          reminderLevel: { increment: 1 },
          lastReminderAt: new Date(),
        },
        include: invoiceInclude,
      });

      await writeAuditLog({
        organizationId,
        userId,
        action: "REMIND",
        entityType: "Invoice",
        entityId: id,
        metadata: { reminderLevel: updated.reminderLevel },
      });

      return toInvoiceDto(updated);
    },
  );

  async function loadInvoiceForExport(organizationId: string, id: string) {
    const invoice = await prisma.invoice.findFirst({ where: { id, organizationId }, include: invoiceInclude });
    if (!invoice) return null;
    const [patient, organization] = await Promise.all([
      prisma.patient.findUniqueOrThrow({ where: { id: invoice.patientId } }),
      prisma.organization.findUniqueOrThrow({ where: { id: organizationId } }),
    ]);
    return { invoice, patient, organization };
  }

  fastify.get(
    "/api/invoices/:id/pdf",
    { preHandler: fastify.requirePermission("invoices:read") },
    async (request, reply) => {
      const { organizationId, sub: userId } = request.user;
      const { id } = request.params as { id: string };

      const loaded = await loadInvoiceForExport(organizationId, id);
      if (!loaded) {
        return reply.code(404).send({ error: "NotFound" });
      }

      const pdfBuffer = await renderInvoicePdf(loaded.invoice, loaded.patient, loaded.organization);

      await writeAuditLog({
        organizationId,
        userId,
        action: "EXPORT_PDF",
        entityType: "Invoice",
        entityId: id,
      });

      return reply
        .header("Content-Type", "application/pdf")
        .header("Content-Disposition", `attachment; filename="${loaded.invoice.invoiceNumber}.pdf"`)
        .send(pdfBuffer);
    },
  );

  fastify.get(
    "/api/invoices/:id/padnext",
    { preHandler: fastify.requirePermission("invoices:read") },
    async (request, reply) => {
      const { organizationId, sub: userId } = request.user;
      const { id } = request.params as { id: string };

      const loaded = await loadInvoiceForExport(organizationId, id);
      if (!loaded) {
        return reply.code(404).send({ error: "NotFound" });
      }

      const xml = generatePadnextXml(loaded.invoice, loaded.patient, loaded.organization);

      await writeAuditLog({
        organizationId,
        userId,
        action: "EXPORT_PADNEXT",
        entityType: "Invoice",
        entityId: id,
      });

      return reply
        .header("Content-Type", "application/xml")
        .header("Content-Disposition", `attachment; filename="${loaded.invoice.invoiceNumber}.padx.xml"`)
        .send(xml);
    },
  );
}
