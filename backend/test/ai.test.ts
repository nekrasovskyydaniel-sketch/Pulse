import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { decryptField } from "../src/lib/crypto.js";
import { registerAndLogin, testApp } from "./helpers.js";

const mockParse = vi.fn();
const mockCreate = vi.fn();

vi.mock("@anthropic-ai/sdk", () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: { parse: mockParse, create: mockCreate },
    })),
  };
});

function buildMultipart(
  fields: Record<string, string>,
  file: { fieldname: string; filename: string; contentType: string; data: Buffer },
) {
  const boundary = "----pulseTestBoundary";
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldname}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    ),
  );
  chunks.push(file.data);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

describe("ai", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function setupPatientWithNotes(token: string, notes: string) {
    const res = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${token}` },
      payload: { firstName: "Ada", lastName: "Beispiel", dateOfBirth: "1975-03-04", notes },
    });
    return res.json().id as string;
  }

  it("sends the MDR guardrail system prompt when generating a letter draft", async () => {
    const { token } = await registerAndLogin(app);
    const patientId = await setupPatientWithNotes(token, "Patient berichtet über Kopfschmerzen seit 3 Tagen.");

    mockParse.mockResolvedValueOnce({
      parsed_output: {
        subject: "Vorstellung wegen Kopfschmerzen",
        salutation: "Sehr geehrte Frau Kollegin,",
        anamnese: "Kopfschmerzen seit 3 Tagen.",
        befund: "Unauffällig.",
        empfehlung: "Verlaufskontrolle.",
        closing: "Mit freundlichen kollegialen Grüßen",
      },
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/ai/note-to-letter",
      headers: { authorization: `Bearer ${token}` },
      payload: { patientId },
    });

    expect(response.statusCode).toBe(201);
    const systemPrompt = mockParse.mock.calls[0][0].system as string;
    expect(systemPrompt).toContain("KEINE Diagnose");
    expect(systemPrompt).toContain("KEINE Therapie");
  });

  it("stores the generated letter draft encrypted and returns it decrypted", async () => {
    const { token } = await registerAndLogin(app);
    const patientId = await setupPatientWithNotes(token, "Kontrolluntersuchung unauffällig.");

    mockParse.mockResolvedValueOnce({
      parsed_output: {
        subject: "Kontrolluntersuchung",
        salutation: "Sehr geehrter Herr Kollege,",
        anamnese: "Kontrolluntersuchung.",
        befund: "Unauffällig.",
        empfehlung: "Keine weiteren Maßnahmen.",
        closing: "Mit freundlichen Grüßen",
      },
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/ai/note-to-letter",
      headers: { authorization: `Bearer ${token}` },
      payload: { patientId },
    });

    expect(response.statusCode).toBe(201);
    const draft = response.json();
    expect(draft.status).toBe("DRAFT");
    expect(draft.type).toBe("NOTE_TO_LETTER");
    expect(draft.content.subject).toBe("Kontrolluntersuchung");

    const row = await prisma.aiDraft.findUniqueOrThrow({ where: { id: draft.id } });
    expect(row.contentEnc).not.toContain("Kontrolluntersuchung");
    expect(JSON.parse(decryptField(row.contentEnc)).subject).toBe("Kontrolluntersuchung");
  });

  it("requires the draft to be reviewed before it can be applied, and locks it afterwards", async () => {
    const { token } = await registerAndLogin(app);
    const patientId = await setupPatientWithNotes(token, "Notiz für Arztbrief-Test.");

    mockParse.mockResolvedValueOnce({
      parsed_output: {
        subject: "Betreff",
        salutation: "Anrede",
        anamnese: "Anamnese",
        befund: "Befund",
        empfehlung: "Empfehlung",
        closing: "Gruß",
      },
    });
    const created = await app.inject({
      method: "POST",
      url: "/api/ai/note-to-letter",
      headers: { authorization: `Bearer ${token}` },
      payload: { patientId },
    });
    const draftId = created.json().id as string;

    const applyTooEarly = await app.inject({
      method: "POST",
      url: `/api/ai-drafts/${draftId}/apply`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(applyTooEarly.statusCode).toBe(400);
    expect(applyTooEarly.json().error).toBe("DraftNotReviewed");

    const reviewed = await app.inject({
      method: "PATCH",
      url: `/api/ai-drafts/${draftId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { content: created.json().content, markReviewed: true },
    });
    expect(reviewed.json().status).toBe("REVIEWED");

    const applied = await app.inject({
      method: "POST",
      url: `/api/ai-drafts/${draftId}/apply`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(applied.statusCode).toBe(200);
    expect(applied.json().status).toBe("APPLIED");
    expect(applied.json().appliedAt).not.toBeNull();

    const editAfterApply = await app.inject({
      method: "PATCH",
      url: `/api/ai-drafts/${draftId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { content: created.json().content },
    });
    expect(editAfterApply.statusCode).toBe(400);
    expect(editAfterApply.json().error).toBe("DraftNotEditable");

    const pdf = await app.inject({
      method: "GET",
      url: `/api/ai-drafts/${draftId}/pdf`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe("%PDF");
  });

  it("appends reviewed note-highlights content to the patient's notes on apply", async () => {
    const { token } = await registerAndLogin(app);
    const patientId = await setupPatientWithNotes(token, "Bestehende Notiz.");

    mockParse.mockResolvedValueOnce({
      parsed_output: {
        summary: "Patient hat eine Penicillin-Allergie und nimmt Ibuprofen.",
        highlights: [
          { category: "ALLERGY", text: "Penicillin" },
          { category: "MEDICATION", text: "Ibuprofen" },
        ],
      },
    });

    const created = await app.inject({
      method: "POST",
      url: "/api/ai/note-highlights",
      headers: { authorization: `Bearer ${token}` },
      payload: { patientId, text: "Patient erwähnt Penicillin-Allergie, nimmt aktuell Ibuprofen." },
    });
    expect(created.statusCode).toBe(201);
    const draftId = created.json().id as string;

    await app.inject({
      method: "PATCH",
      url: `/api/ai-drafts/${draftId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { content: created.json().content, markReviewed: true },
    });

    const applied = await app.inject({
      method: "POST",
      url: `/api/ai-drafts/${draftId}/apply`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(applied.statusCode).toBe(200);

    const patientRes = await app.inject({
      method: "GET",
      url: `/api/patients/${patientId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    const notes = patientRes.json().notes as string;
    expect(notes).toContain("Bestehende Notiz.");
    expect(notes).toContain("Penicillin-Allergie und nimmt Ibuprofen");
    expect(notes).toContain("KI-Import");
  });

  it("extracts highlights from an uploaded document via document-to-note", async () => {
    const { token } = await registerAndLogin(app);
    const patientId = await setupPatientWithNotes(token, "");

    mockParse.mockResolvedValueOnce({
      parsed_output: {
        summary: "Laborbefund unauffällig.",
        highlights: [{ category: "OTHER", text: "Kontrolle in 4 Wochen" }],
      },
    });

    const { body, contentType } = buildMultipart(
      { patientId },
      { fieldname: "file", filename: "befund.pdf", contentType: "application/pdf", data: Buffer.from("%PDF-1.4 fake") },
    );

    const response = await app.inject({
      method: "POST",
      url: "/api/ai/document-to-note",
      headers: { authorization: `Bearer ${token}`, "content-type": contentType },
      payload: body,
    });

    expect(response.statusCode).toBe(201);
    expect(response.json().type).toBe("DOCUMENT_TO_NOTE");
    expect(response.json().content.summary).toBe("Laborbefund unauffällig.");
  });

  it("denies AI endpoints to a role without ai:use", async () => {
    const { token: adminToken } = await registerAndLogin(app);
    const rolesRes = await app.inject({ method: "GET", url: "/api/roles", headers: { authorization: `Bearer ${adminToken}` } });
    const staffRole = (rolesRes.json() as Array<{ id: string; name: string }>).find((r) => r.name === "Praxispersonal")!;

    await app.inject({
      method: "PATCH",
      url: `/api/roles/${staffRole.id}/permissions`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { permissionKey: "ai:use", enabled: false },
    });

    const email = `noai-${Date.now()}@test.local`;
    await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { email, password: "SuperSecret123!", firstName: "No", lastName: "Ai", roleIds: [staffRole.id] },
    });
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "SuperSecret123!" } });
    const { token: staffToken } = login.json() as { token: string };

    const response = await app.inject({
      method: "POST",
      url: "/api/ai/translate",
      headers: { authorization: `Bearer ${staffToken}` },
      payload: { text: "Hallo", targetLanguage: "EN" },
    });
    expect(response.statusCode).toBe(403);
  });

  it("translates via Claude and returns the provider used", async () => {
    const { token } = await registerAndLogin(app);

    mockCreate.mockResolvedValueOnce({
      content: [{ type: "text", text: "مرحبا" }],
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/ai/translate",
      headers: { authorization: `Bearer ${token}` },
      payload: { text: "Hallo", targetLanguage: "AR" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ translatedText: "مرحبا", provider: "claude" });
  });
});
