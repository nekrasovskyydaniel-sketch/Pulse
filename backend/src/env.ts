import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(4000),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  FIELD_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "FIELD_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // KI-Funktionen (Phase 5) — optional; ohne ANTHROPIC_API_KEY antworten die
  // /api/ai/*-Endpunkte mit 503 statt zu crashen (siehe lib/ai/anthropic.ts).
  ANTHROPIC_API_KEY: z.string().optional(),
  // DeepL wird für DE/EN/RU/UK genutzt, wenn konfiguriert; Arabisch sowie
  // jeder Fall ohne DEEPL_API_KEY läuft über Claude (siehe lib/ai/translate.ts).
  DEEPL_API_KEY: z.string().optional(),
  DEEPL_API_URL: z.string().default("https://api-free.deepl.com/v2/translate"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment configuration");
}

export const env = parsed.data;
