import { describe, expect, it, vi, beforeEach } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { translateText } from "../src/lib/ai/translate.js";

describe("translateText (unit, dependency-injected)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("uses DeepL for German/English/Russian/Ukrainian when DEEPL_API_KEY is configured", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translations: [{ text: "Hallo Welt" }] }),
    });

    const result = await translateText("Hello world", "DE", { fetchImpl: fetchImpl as unknown as typeof fetch });

    expect(result).toEqual({ translatedText: "Hallo Welt", provider: "deepl" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [, requestInit] = fetchImpl.mock.calls[0];
    expect(JSON.parse(requestInit.body).target_lang).toBe("DE");
  });

  it("always routes Arabic to Claude, never DeepL, even though DEEPL_API_KEY is configured", async () => {
    const fetchImpl = vi.fn();
    const fakeClient = {
      messages: { create: vi.fn().mockResolvedValue({ content: [{ type: "text", text: "مرحبا بالعالم" }] }) },
    } as unknown as Anthropic;

    const result = await translateText("Hello world", "AR", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      anthropicClient: fakeClient,
    });

    expect(result).toEqual({ translatedText: "مرحبا بالعالم", provider: "claude" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("falls back to Claude when DEEPL_API_KEY is not set, even for a DeepL-covered language", async () => {
    const originalKey = process.env.DEEPL_API_KEY;
    delete process.env.DEEPL_API_KEY;
    vi.resetModules();

    try {
      const { translateText: translateTextFresh } = await import("../src/lib/ai/translate.js");
      const fetchImpl = vi.fn();
      const fakeClient = {
        messages: { create: vi.fn().mockResolvedValue({ content: [{ type: "text", text: "Bonjour" }] }) },
      } as unknown as Anthropic;

      const result = await translateTextFresh("Hello", "DE", {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        anthropicClient: fakeClient,
      });

      expect(result.provider).toBe("claude");
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      process.env.DEEPL_API_KEY = originalKey;
    }
  });
});
