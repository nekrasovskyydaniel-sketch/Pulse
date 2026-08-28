import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { LetterDraftContent } from "@pulse/shared";
import { AI_MODEL, getAnthropicClient } from "./anthropicClient.js";
import { MEDICAL_SYSTEM_PROMPT } from "./guardrails.js";
import { letterDraftAiSchema } from "./schemas.js";

export interface GenerateLetterDraftParams {
  patientName: string;
  patientDob: string;
  caseTitle?: string | null;
  notesText: string;
}

export async function generateLetterDraft(
  params: GenerateLetterDraftParams,
  client: Anthropic = getAnthropicClient(),
): Promise<LetterDraftContent> {
  const response = await client.messages.parse({
    model: AI_MODEL,
    max_tokens: 4096,
    system: MEDICAL_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Erstelle aus den folgenden Notizen einen strukturierten Arztbrief-Entwurf für die Patientenakte.

Patient: ${params.patientName}, geboren am ${params.patientDob}.
${params.caseTitle ? `Fall: ${params.caseTitle}.` : ""}

Notizen:
"""
${params.notesText}
"""`,
      },
    ],
    output_config: { format: zodOutputFormat(letterDraftAiSchema) },
  });

  if (!response.parsed_output) {
    throw new Error("Failed to parse letter draft from model response");
  }
  return response.parsed_output;
}
