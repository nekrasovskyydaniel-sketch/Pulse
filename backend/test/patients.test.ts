import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { registerAndLogin, testApp } from "./helpers.js";

describe("patients", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it("creates a patient, encrypts sensitive fields at rest, and returns decrypted values via the API", async () => {
    const { token, organizationId } = await registerAndLogin(app);

    const createResponse = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        firstName: "Max",
        lastName: "Mustermann",
        dateOfBirth: "1985-04-12",
        sex: "MALE",
        allergies: "Penicillin",
        notes: "Bevorzugt Vormittagstermine",
        isFavorite: true,
      },
    });

    expect(createResponse.statusCode).toBe(201);
    const patient = createResponse.json();
    expect(patient.allergies).toBe("Penicillin");
    expect(patient.notes).toBe("Bevorzugt Vormittagstermine");

    const rawRow = await prisma.patient.findUniqueOrThrow({ where: { id: patient.id } });
    expect(rawRow.allergiesEnc).not.toContain("Penicillin");
    expect(rawRow.organizationId).toBe(organizationId);

    const getResponse = await app.inject({
      method: "GET",
      url: `/api/patients/${patient.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.json().allergies).toBe("Penicillin");
  });

  it("scopes patients to the requesting organization", async () => {
    const orgA = await registerAndLogin(app);
    const orgB = await registerAndLogin(app);

    const created = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${orgA.token}` },
      payload: { firstName: "Only", lastName: "InOrgA", dateOfBirth: "1990-01-01" },
    });
    const patientId = created.json().id;

    const crossOrgRead = await app.inject({
      method: "GET",
      url: `/api/patients/${patientId}`,
      headers: { authorization: `Bearer ${orgB.token}` },
    });
    expect(crossOrgRead.statusCode).toBe(404);
  });

  it("updates and soft-deletes a patient", async () => {
    const { token } = await registerAndLogin(app);

    const created = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${token}` },
      payload: { firstName: "Delete", lastName: "Me", dateOfBirth: "2000-01-01" },
    });
    const patientId = created.json().id;

    const updated = await app.inject({
      method: "PATCH",
      url: `/api/patients/${patientId}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { isFavorite: true },
    });
    expect(updated.json().isFavorite).toBe(true);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/patients/${patientId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(deleted.statusCode).toBe(204);

    const afterDelete = await app.inject({
      method: "GET",
      url: `/api/patients/${patientId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(afterDelete.statusCode).toBe(404);

    const dbRow = await prisma.patient.findUniqueOrThrow({ where: { id: patientId } });
    expect(dbRow.deletedAt).not.toBeNull();
  });
});
