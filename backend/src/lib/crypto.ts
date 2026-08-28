import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "../env.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // recommended IV length for GCM
const KEY = Buffer.from(env.FIELD_ENCRYPTION_KEY, "hex");

/**
 * Encrypts a plaintext string for storage as an opaque "*Enc" column.
 * Output format: base64(iv) + "." + base64(authTag) + "." + base64(ciphertext)
 */
export function encryptField(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString("base64"), authTag.toString("base64"), ciphertext.toString("base64")].join(".");
}

/** Inverse of {@link encryptField}. Throws if the payload was tampered with. */
export function decryptField(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted field payload");
  }
  const [ivB64, tagB64, dataB64] = parts;
  // Empty-string plaintext legitimately produces an empty ciphertext segment
  // (base64 of a zero-length buffer is ""), so only iv/tag being absent is
  // actually malformed — dataB64 == "" is valid and must not be rejected.
  if (!ivB64 || !tagB64) {
    throw new Error("Malformed encrypted field payload");
  }
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(dataB64, "base64");
  const decipher = createDecipheriv(ALGORITHM, KEY, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

/** Encrypts a nullable field, passing null/undefined through unchanged. */
export function encryptNullable(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return encryptField(value);
}

/** Decrypts a nullable field, passing null through unchanged. */
export function decryptNullable(value: string | null): string | null {
  if (value === null) return null;
  return decryptField(value);
}
