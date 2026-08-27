import { describe, expect, it } from "vitest";
import { decryptField, encryptField } from "../src/lib/crypto.js";

describe("field encryption", () => {
  it("round-trips plaintext through AES-256-GCM", () => {
    const plaintext = "Penicillinallergie, Notfallkontakt: 0151-1234567";
    const encrypted = encryptField(plaintext);

    expect(encrypted).not.toEqual(plaintext);
    expect(encrypted.split(".").length).toBe(3);
    expect(decryptField(encrypted)).toBe(plaintext);
  });

  it("produces different ciphertext for the same plaintext (random IV)", () => {
    const a = encryptField("same value");
    const b = encryptField("same value");
    expect(a).not.toEqual(b);
  });

  it("rejects a tampered ciphertext", () => {
    const encrypted = encryptField("secret");
    const [iv, tag, data] = encrypted.split(".");
    const tampered = [iv, tag, Buffer.from("tampered").toString("base64")].join(".");
    expect(() => decryptField(tampered)).toThrow();
  });
});
