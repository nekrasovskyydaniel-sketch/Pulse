import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { NoteDraftContent } from "@pulse/shared";
import { AI_MODEL, getAnthropicClient } from "./anthropicClient.js";
import { MEDICAL_SYSTEM_PROMPT } from "./guardrails.js";
import { noteDraftAiSchema } from "./schemas.js";

const SUPPORTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

const INSTRUCTION =
  "Fasse dieses medizinische Dokument als Notiz für die Patientenakte zusammen und markiere wichtige Einzelpunkte (Allergien, Medikation, Diagnosen, offene Aufgaben).";

export type DocumentToNoteInput =
  | { kind: "file"; fileBuffer: Buffer; mediaType: string }
  | { kind: "text"; text: string };

export async function generateNoteDraft(
  input: DocumentToNoteInput,
  client: Anthropic = getAnthropicClient(),
): Promise<NoteDraftContent> {
  const content: Anthropic.Messages.ContentBlockParam[] = [];

  if (input.kind === "file") {
    if (input.mediaType === "application/pdf") {
      content.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: input.fileBuffer.toString("base64") },
      });
    } else if (SUPPORTED_IMAGE_TYPES.has(input.mediaType)) {
      content.push({
        type: "image",
        source: {
          type: "base64",
          media_type: input.mediaType as "image/png" | "image/jpeg" | "image/webp" | "image/gif",
          data: input.fileBuffer.toString("base64"),
        },
      });
    } else {
      throw new UnsupportedDocumentTypeError(input.mediaType);
    }
    content.push({ type: "text", text: INSTRUCTION });
  } else {
    content.push({
      type: "text",
      text: `${INSTRUCTION}\n\nText:\n"""\n${input.text}\n"""`,
    });
  }

  const response = await client.messages.parse({
    model: AI_MODEL,
    max_tokens: 4096,
    system: MEDICAL_SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
    output_config: { format: zodOutputFormat(noteDraftAiSchema) },
  });

  if (!response.parsed_output) {
    throw new Error("Failed to parse note draft from model response");
  }
  return response.parsed_output;
}

export class UnsupportedDocumentTypeError extends Error {
  constructor(public readonly mediaType: string) {
    super(`Unsupported document type: ${mediaType}`);
    this.name = "UnsupportedDocumentTypeError";
  }
}
