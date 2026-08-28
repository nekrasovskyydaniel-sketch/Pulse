import type { TranslateOutput, TranslationLanguage } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function translate(text: string, targetLanguage: TranslationLanguage) {
  return apiFetch<TranslateOutput>("/ai/translate", {
    method: "POST",
    body: JSON.stringify({ text, targetLanguage }),
  });
}
