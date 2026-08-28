import type { FastifyInstance } from "fastify";
import { translateInputSchema } from "@pulse/shared";
import { translateText } from "../../lib/ai/translate.js";
import { AiNotConfiguredError } from "../../lib/ai/anthropicClient.js";
import { writeAuditLog } from "../audit/audit.js";

export default async function translateRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);
  fastify.addHook("preHandler", fastify.requirePermission("ai:use"));

  fastify.post("/api/ai/translate", async (request, reply) => {
    const { organizationId, sub: userId } = request.user;
    const parsed = translateInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }

    let result;
    try {
      result = await translateText(parsed.data.text, parsed.data.targetLanguage);
    } catch (err) {
      if (err instanceof AiNotConfiguredError) {
        return reply.code(503).send({ error: "AiNotConfigured" });
      }
      throw err;
    }

    await writeAuditLog({
      organizationId,
      userId,
      action: "AI_TRANSLATE",
      entityType: "Translation",
      metadata: { targetLanguage: parsed.data.targetLanguage, provider: result.provider },
    });

    return result;
  });
}
