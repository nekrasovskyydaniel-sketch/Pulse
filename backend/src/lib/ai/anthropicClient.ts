import Anthropic from "@anthropic-ai/sdk";
import { env } from "../../env.js";

let cachedClient: Anthropic | null = null;

export function isAiConfigured(): boolean {
  return Boolean(env.ANTHROPIC_API_KEY);
}

/**
 * Lazily constructs the Anthropic client. Throws AiNotConfiguredError if no
 * API key is set — callers (routes) turn that into a 503 rather than a crash,
 * so the rest of Pulse works fine without KI features configured.
 */
export function getAnthropicClient(): Anthropic {
  if (!env.ANTHROPIC_API_KEY) {
    throw new AiNotConfiguredError();
  }
  if (!cachedClient) {
    cachedClient = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  return cachedClient;
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not configured");
    this.name = "AiNotConfiguredError";
  }
}

export const AI_MODEL = "claude-opus-5";
