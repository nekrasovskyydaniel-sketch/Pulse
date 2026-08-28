import type Anthropic from "@anthropic-ai/sdk";
import type { TranslationLanguage } from "@pulse/shared";
import { env } from "../../env.js";
import { AI_MODEL, getAnthropicClient } from "./anthropicClient.js";

// DeepL covers these four directly. Arabic is not a DeepL target language, so
// it always falls through to Claude — as does every language when
// DEEPL_API_KEY is unset, so translation still works with only an Anthropic
// key configured.
const DEEPL_TARGET_LANG: Partial<Record<TranslationLanguage, string>> = {
  DE: "DE",
  EN: "EN-US",
  RU: "RU",
  UK: "UK",
};

const LANGUAGE_NAMES: Record<TranslationLanguage, string> = {
  DE: "Deutsch",
  EN: "Englisch",
  RU: "Russisch",
  UK: "Ukrainisch",
  AR: "Arabisch",
};

export interface TranslateResult {
  translatedText: string;
  provider: "deepl" | "claude";
}

export async function translateText(
  text: string,
  targetLanguage: TranslationLanguage,
  deps: { anthropicClient?: Anthropic; fetchImpl?: typeof fetch } = {},
): Promise<TranslateResult> {
  const deeplTarget = DEEPL_TARGET_LANG[targetLanguage];
  if (deeplTarget && env.DEEPL_API_KEY) {
    const translatedText = await translateWithDeepl(text, deeplTarget, deps.fetchImpl ?? fetch);
    return { translatedText, provider: "deepl" };
  }

  const client = deps.anthropicClient ?? getAnthropicClient();
  const translatedText = await translateWithClaude(text, targetLanguage, client);
  return { translatedText, provider: "claude" };
}

async function translateWithDeepl(text: string, targetLang: string, fetchImpl: typeof fetch): Promise<string> {
  const response = await fetchImpl(env.DEEPL_API_URL, {
    method: "POST",
    headers: {
      Authorization: `DeepL-Auth-Key ${env.DEEPL_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: [text], target_lang: targetLang }),
  });

  if (!response.ok) {
    throw new Error(`DeepL request failed with status ${response.status}`);
  }

  const body = (await response.json()) as { translations: Array<{ text: string }> };
  const translated = body.translations[0]?.text;
  if (translated === undefined) {
    throw new Error("DeepL response contained no translation");
  }
  return translated;
}

async function translateWithClaude(text: string, targetLanguage: TranslationLanguage, client: Anthropic): Promise<string> {
  const response = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 4096,
    system:
      "Du übersetzt medizinische und administrative Texte präzise und wortgetreu. Gib ausschließlich die Übersetzung zurück, ohne Erklärungen, Anmerkungen oder Anführungszeichen.",
    messages: [
      {
        role: "user",
        content: `Übersetze den folgenden Text ins ${LANGUAGE_NAMES[targetLanguage]}:\n\n${text}`,
      },
    ],
  });

  const textBlock = response.content.find((block): block is Anthropic.TextBlock => block.type === "text");
  if (!textBlock) {
    throw new Error("Claude translation response contained no text block");
  }
  return textBlock.text.trim();
}
