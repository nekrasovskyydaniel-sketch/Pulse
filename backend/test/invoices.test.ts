import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { registerAndLogin, testApp } from "./helpers.js";

describe("invoices", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function setup() {
    const auth = await registerAndLogin(app);
    const patientRes = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${auth.token}` },
      payload: { firstName: "Rechnungs", lastName: "Patient", dateOfBirth: "1980-01-01" },
    });
    const patientId = patientRes.json().id as string;

    const caseRes = await app.inject({
      method: "POST",
      url: "/api/cases",
      headers: { authorization: `Bearer ${auth.token}` },
      payload: { patientId, title: "Behandlung" },
    });
    const caseId = caseRes.json().id as string;

    const codesRes = await app.inject({
      method: "GET",
      url: "/api/goae-codes",
      headers: { authorization: `Bearer ${auth.token}` },
    });
    const codes = codesRes.json() as Array<{ id: string; code: string; points: string }>;
    const codeOne = codes.find((c) => c.code === "1")!;

    return { ...auth, patientId, caseId, codeOne };
  }

  it("calculates the invoice amount as points × point value × factor × quantity, rounded to whole cents", async () => {
    const { token, caseId, codeOne } = await setup();

    const created = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] },
    });

    expect(created.statusCode).toBe(201);
    const invoice = created.json();
    expect(invoice.items[0].amountCents).toBe(1072);
    expect(invoice.totalCents).toBe(1072);
    expect(invoice.status).toBe("DRAFT");
    expect(invoice.invoiceNumber).toMatch(/^R-\d{4}-0001$/);
  });

  it("requires a justification above the Regelhöchstsatz of 2.3 and accepts it when provided", async () => {
    const { token, caseId, codeOne } = await setup();

    const withoutJustification = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "3.5", quantity: 1 }] },
    });
    expect(withoutJustification.statusCode).toBe(400);
    expect(withoutJustification.json().error).toContain("JustificationRequired");

    const withJustification = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        caseId,
        items: [{ goaeCodeId: codeOne.id, factor: "3.5", quantity: 1, justification: "Erschwerte Untersuchung" }],
      },
    });
    expect(withJustification.statusCode).toBe(201);
    expect(withJustification.json().items[0].amountCents).toBe(1632);
  });

  it("assigns sequential invoice numbers per organization", async () => {
    const { token, caseId, codeOne } = await setup();
    const payload = { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] };

    const first = await app.inject({ method: "POST", url: "/api/invoices", headers: { authorization: `Bearer ${token}` }, payload });
    const second = await app.inject({ method: "POST", url: "/api/invoices", headers: { authorization: `Bearer ${token}` }, payload });

    const firstNumber = first.json().invoiceNumber as string;
    const secondNumber = second.json().invoiceNumber as string;
    const firstSeq = Number(firstNumber.split("-")[2]);
    const secondSeq = Number(secondNumber.split("-")[2]);
    expect(secondSeq).toBe(firstSeq + 1);
  });

  it("denies invoice access to a user without invoices permissions", async () => {
    const { token: adminToken, caseId, codeOne } = await setup();

    const rolesRes = await app.inject({ method: "GET", url: "/api/roles", headers: { authorization: `Bearer ${adminToken}` } });
    const staffRole = (rolesRes.json() as Array<{ id: string; name: string }>).find((r) => r.name === "Praxispersonal")!;

    // Revoke invoices:read/write from Praxispersonal to prove the guard is real, not just default-on.
    await app.inject({
      method: "PATCH",
      url: `/api/roles/${staffRole.id}/permissions`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { permissionKey: "invoices:read", enabled: false },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/roles/${staffRole.id}/permissions`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { permissionKey: "invoices:write", enabled: false },
    });

    const email = `nobilling-${Date.now()}@test.local`;
    await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { email, password: "SuperSecret123!", firstName: "No", lastName: "Billing", roleIds: [staffRole.id] },
    });
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "SuperSecret123!" } });
    const { token: staffToken } = login.json() as { token: string };

    const list = await app.inject({ method: "GET", url: "/api/invoices", headers: { authorization: `Bearer ${staffToken}` } });
    expect(list.statusCode).toBe(403);

    const create = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${staffToken}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] },
    });
    expect(create.statusCode).toBe(403);
  });

  it("locks line items once an invoice leaves DRAFT, and tracks paidAt on PAID", async () => {
    const { token, caseId, codeOne } = await setup();

    const created = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] },
    });
    const invoiceId = created.json().id as string;

    const sent = await app.inject({
      method: "PATCH",
      url: `/api/invoices/${invoiceId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "SENT" },
    });
    expect(sent.statusCode).toBe(200);

    const editAfterSent = await app.inject({
      method: "PATCH",
      url: `/api/invoices/${invoiceId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 2 }] },
    });
    expect(editAfterSent.statusCode).toBe(400);
    expect(editAfterSent.json().error).toBe("InvoiceNotEditable");

    const paid = await app.inject({
      method: "PATCH",
      url: `/api/invoices/${invoiceId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "PAID" },
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json().paidAt).not.toBeNull();
  });

  it("bumps the reminder level and marks the invoice overdue on each dunning call", async () => {
    const { token, caseId, codeOne } = await setup();

    const created = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] },
    });
    const invoiceId = created.json().id as string;

    await app.inject({
      method: "PATCH",
      url: `/api/invoices/${invoiceId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "SENT" },
    });

    const remind1 = await app.inject({
      method: "POST",
      url: `/api/invoices/${invoiceId}/remind`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(remind1.statusCode).toBe(200);
    expect(remind1.json().status).toBe("OVERDUE");
    expect(remind1.json().reminderLevel).toBe(1);

    const remind2 = await app.inject({
      method: "POST",
      url: `/api/invoices/${invoiceId}/remind`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(remind2.json().reminderLevel).toBe(2);
  });

  it("exports a PDF and a PADneXt XML for an invoice", async () => {
    const { token, caseId, codeOne } = await setup();

    const created = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] },
    });
    const invoice = created.json();

    const pdf = await app.inject({
      method: "GET",
      url: `/api/invoices/${invoice.id}/pdf`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe("%PDF");

    const xml = await app.inject({
      method: "GET",
      url: `/api/invoices/${invoice.id}/padnext`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(xml.statusCode).toBe(200);
    expect(xml.headers["content-type"]).toBe("application/xml");
    expect(xml.body).toContain(invoice.invoiceNumber);
    expect(xml.body).toContain("Rechnungs");
  });
});
