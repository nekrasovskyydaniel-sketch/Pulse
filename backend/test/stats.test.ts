import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { registerAndLogin, testApp } from "./helpers.js";

describe("stats", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  function wideRange() {
    const from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    return { from, to };
  }

  async function setupPaidInvoiceAndAppointment(token: string, userId: string) {
    const patientRes = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${token}` },
      payload: { firstName: "Stats", lastName: "Patient", dateOfBirth: "1990-01-01" },
    });
    const patientId = patientRes.json().id as string;

    const caseRes = await app.inject({
      method: "POST",
      url: "/api/cases",
      headers: { authorization: `Bearer ${token}` },
      payload: { patientId, title: "Statistik-Fall" },
    });
    const caseId = caseRes.json().id as string;

    const codesRes = await app.inject({
      method: "GET",
      url: "/api/goae-codes",
      headers: { authorization: `Bearer ${token}` },
    });
    const codeOne = (codesRes.json() as Array<{ id: string; code: string }>).find((c) => c.code === "1")!;

    const invoiceRes = await app.inject({
      method: "POST",
      url: "/api/invoices",
      headers: { authorization: `Bearer ${token}` },
      payload: { caseId, items: [{ goaeCodeId: codeOne.id, factor: "2.3", quantity: 1 }] },
    });
    const invoice = invoiceRes.json();

    await app.inject({
      method: "PATCH",
      url: `/api/invoices/${invoice.id}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "SENT" },
    });
    const paidRes = await app.inject({
      method: "PATCH",
      url: `/api/invoices/${invoice.id}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "PAID" },
    });
    const paidInvoice = paidRes.json();

    const now = new Date();
    const start = new Date(now.getTime() + 60 * 60 * 1000);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Kontrolle",
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
    });

    return { patientId, caseId, invoice: paidInvoice, codeOne };
  }

  it("aggregates overview KPIs (revenue, outstanding, appointments, new patients) without exposing patient data", async () => {
    const { token, userId } = await registerAndLogin(app);
    const { invoice } = await setupPaidInvoiceAndAppointment(token, userId);

    const { from, to } = wideRange();
    const response = await app.inject({
      method: "GET",
      url: `/api/stats/overview?from=${from}&to=${to}`,
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.revenueCents).toBe(invoice.totalCents);
    expect(body.appointmentCount).toBe(1);
    expect(body.newPatientCount).toBe(1);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/firstName|lastName|patientId|"Stats Patient"/);
    expect(Object.keys(body).sort()).toEqual(
      ["appointmentCount", "newPatientCount", "outstandingCents", "revenueCents"].sort(),
    );
  });

  it("buckets paid revenue by day", async () => {
    const { token, userId } = await registerAndLogin(app);
    const { invoice } = await setupPaidInvoiceAndAppointment(token, userId);

    const { from, to } = wideRange();
    const response = await app.inject({
      method: "GET",
      url: `/api/stats/revenue-by-period?from=${from}&to=${to}&granularity=day`,
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(200);
    const entries = response.json() as Array<{ periodStart: string; revenueCents: number }>;
    const total = entries.reduce((sum, e) => sum + e.revenueCents, 0);
    expect(total).toBe(invoice.totalCents);
  });

  it("ranks the most frequently billed GOÄ codes", async () => {
    const { token, userId } = await registerAndLogin(app);
    const { invoice, codeOne } = await setupPaidInvoiceAndAppointment(token, userId);

    const { from, to } = wideRange();
    const response = await app.inject({
      method: "GET",
      url: `/api/stats/top-goae-codes?from=${from}&to=${to}`,
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(200);
    const entries = response.json() as Array<{ code: string; count: number; revenueCents: number }>;
    const entry = entries.find((e) => e.code === codeOne.code)!;
    expect(entry.count).toBe(1);
    expect(entry.revenueCents).toBe(invoice.totalCents);
  });

  it("reports appointment utilization per doctor", async () => {
    const { token, userId } = await registerAndLogin(app);
    await setupPaidInvoiceAndAppointment(token, userId);

    const { from, to } = wideRange();
    const response = await app.inject({
      method: "GET",
      url: `/api/stats/utilization-by-doctor?from=${from}&to=${to}`,
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(200);
    const entries = response.json() as Array<{ doctorId: string; appointmentCount: number; bookedMinutes: number }>;
    const entry = entries.find((e) => e.doctorId === userId)!;
    expect(entry.appointmentCount).toBe(1);
    expect(entry.bookedMinutes).toBe(30);
  });

  it("denies stats access to roles without stats:read by default (Arzt, Praxispersonal)", async () => {
    const { token: adminToken } = await registerAndLogin(app);
    const rolesRes = await app.inject({ method: "GET", url: "/api/roles", headers: { authorization: `Bearer ${adminToken}` } });
    const doctorRole = (rolesRes.json() as Array<{ id: string; name: string }>).find((r) => r.name === "Arzt")!;

    const email = `nostat-${Date.now()}@test.local`;
    await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { email, password: "SuperSecret123!", firstName: "No", lastName: "Stats", roleIds: [doctorRole.id] },
    });
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "SuperSecret123!" } });
    const { token: doctorToken } = login.json() as { token: string };

    const { from, to } = wideRange();
    const response = await app.inject({
      method: "GET",
      url: `/api/stats/overview?from=${from}&to=${to}`,
      headers: { authorization: `Bearer ${doctorToken}` },
    });
    expect(response.statusCode).toBe(403);
  });
});
