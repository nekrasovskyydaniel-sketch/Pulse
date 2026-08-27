import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { registerAndLogin, testApp } from "./helpers.js";

describe("appointments", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function setupPatient(token: string) {
    const res = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${token}` },
      payload: { firstName: "App", lastName: "Ointment", dateOfBirth: "1995-06-01" },
    });
    return res.json().id as string;
  }

  it("creates an appointment and detects a scheduling conflict for the same doctor", async () => {
    const { token, userId } = await registerAndLogin(app);
    const patientId = await setupPatient(token);

    const first = await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Erstgespräch",
        startTime: "2026-09-01T09:00:00.000Z",
        endTime: "2026-09-01T09:30:00.000Z",
      },
    });
    expect(first.statusCode).toBe(201);

    const overlapping = await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Kontrolle",
        startTime: "2026-09-01T09:15:00.000Z",
        endTime: "2026-09-01T09:45:00.000Z",
      },
    });
    expect(overlapping.statusCode).toBe(409);
    expect(overlapping.json().error).toBe("SchedulingConflict");

    const forced = await app.inject({
      method: "POST",
      url: "/api/appointments?force=true",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Kontrolle (überbucht)",
        startTime: "2026-09-01T09:15:00.000Z",
        endTime: "2026-09-01T09:45:00.000Z",
      },
    });
    expect(forced.statusCode).toBe(201);
  });

  it("does not flag a conflict against a cancelled appointment", async () => {
    const { token, userId } = await registerAndLogin(app);
    const patientId = await setupPatient(token);

    const created = await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Slot A",
        startTime: "2026-09-02T10:00:00.000Z",
        endTime: "2026-09-02T10:30:00.000Z",
      },
    });
    const appointmentId = created.json().id;

    await app.inject({
      method: "DELETE",
      url: `/api/appointments/${appointmentId}`,
      headers: { authorization: `Bearer ${token}` },
    });

    const secondBooking = await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Slot A neu",
        startTime: "2026-09-02T10:00:00.000Z",
        endTime: "2026-09-02T10:30:00.000Z",
      },
    });
    expect(secondBooking.statusCode).toBe(201);
  });

  it("returns appointments within a date range", async () => {
    const { token, userId } = await registerAndLogin(app);
    const patientId = await setupPatient(token);

    await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "In Range",
        startTime: "2026-09-03T08:00:00.000Z",
        endTime: "2026-09-03T08:30:00.000Z",
      },
    });
    await app.inject({
      method: "POST",
      url: "/api/appointments",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        patientId,
        doctorId: userId,
        title: "Out Of Range",
        startTime: "2026-10-03T08:00:00.000Z",
        endTime: "2026-10-03T08:30:00.000Z",
      },
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/appointments?from=2026-09-01T00:00:00.000Z&to=2026-09-30T23:59:59.000Z",
      headers: { authorization: `Bearer ${token}` },
    });
    const titles = (response.json() as Array<{ title: string }>).map((a) => a.title);
    expect(titles).toContain("In Range");
    expect(titles).not.toContain("Out Of Range");
  });
});
