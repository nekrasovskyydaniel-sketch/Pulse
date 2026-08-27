import type { FastifyInstance } from "fastify";
import { createGoaeCodeInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { toGoaeCodeDto } from "../../lib/serialize.js";

export default async function goaeCodesRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  // GOÄ codes are global reference data (not organization-scoped), needed by
  // anyone who can view or create invoices.
  fastify.get("/api/goae-codes", { preHandler: fastify.requirePermission("invoices:read") }, async (request) => {
    const { search } = request.query as { search?: string };
    const codes = await prisma.goaeCode.findMany({
      where: search
        ? {
            OR: [
              { code: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { code: "asc" },
    });
    return codes.map(toGoaeCodeDto);
  });

  fastify.post(
    "/api/goae-codes",
    { preHandler: fastify.requirePermission("goae_codes:manage") },
    async (request, reply) => {
      const parsed = createGoaeCodeInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
      }
      const input = parsed.data;

      const existing = await prisma.goaeCode.findUnique({ where: { code: input.code } });
      if (existing) {
        return reply.code(409).send({ error: "GoaeCodeAlreadyExists" });
      }

      const created = await prisma.goaeCode.create({
        data: {
          code: input.code,
          description: input.description,
          points: input.points,
          category: input.category ?? null,
        },
      });

      return reply.code(201).send(toGoaeCodeDto(created));
    },
  );
}
