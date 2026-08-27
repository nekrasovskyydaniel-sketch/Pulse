import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { registerAndLogin, testApp, uniqueEmail } from "./helpers.js";

describe("rbac", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function getRoles(token: string) {
    const response = await app.inject({ method: "GET", url: "/api/roles", headers: { authorization: `Bearer ${token}` } });
    return response.json() as Array<{ id: string; name: string; isSystem: boolean; permissions: string[] }>;
  }

  it("seeds three default roles on registration, with Admin holding every permission", async () => {
    const { token } = await registerAndLogin(app);
    const roles = await getRoles(token);

    expect(roles.map((r) => r.name).sort()).toEqual(["Admin", "Arzt", "Praxispersonal"]);

    const admin = roles.find((r) => r.name === "Admin")!;
    expect(admin.isSystem).toBe(true);
    expect(admin.permissions).toContain("users:manage");
    expect(admin.permissions).toContain("patients:write");

    const staff = roles.find((r) => r.name === "Praxispersonal")!;
    expect(staff.permissions).not.toContain("users:manage");
    expect(staff.permissions).not.toContain("roles:manage");
  });

  it("reports the acting user's permissions via /api/auth/me", async () => {
    const { token } = await registerAndLogin(app);
    const response = await app.inject({ method: "GET", url: "/api/auth/me", headers: { authorization: `Bearer ${token}` } });
    const body = response.json() as { permissions: string[] };
    expect(body.permissions).toContain("patients:write");
    expect(body.permissions).toContain("audit:read");
  });

  it("denies a user with no roles from accessing patient data", async () => {
    const { token: adminToken } = await registerAndLogin(app);

    const email = uniqueEmail("noroles");
    const created = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { email, password: "SuperSecret123!", firstName: "No", lastName: "Roles", roleIds: [] },
    });
    expect(created.statusCode).toBe(201);

    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "SuperSecret123!" } });
    const { token: noRolesToken } = login.json() as { token: string };

    const listPatients = await app.inject({
      method: "GET",
      url: "/api/patients",
      headers: { authorization: `Bearer ${noRolesToken}` },
    });
    expect(listPatients.statusCode).toBe(403);
  });

  it("restricts a Praxispersonal-only user from writing cases but allows patient writes", async () => {
    const { token: adminToken } = await registerAndLogin(app);
    const roles = await getRoles(adminToken);
    const staffRoleId = roles.find((r) => r.name === "Praxispersonal")!.id;

    const email = uniqueEmail("staff");
    await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { email, password: "SuperSecret123!", firstName: "Staff", lastName: "Member", roleIds: [staffRoleId] },
    });
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "SuperSecret123!" } });
    const { token: staffToken } = login.json() as { token: string };

    const createPatient = await app.inject({
      method: "POST",
      url: "/api/patients",
      headers: { authorization: `Bearer ${staffToken}` },
      payload: { firstName: "Staff", lastName: "Created", dateOfBirth: "1990-01-01" },
    });
    expect(createPatient.statusCode).toBe(201);
    const patientId = createPatient.json().id;

    const createCase = await app.inject({
      method: "POST",
      url: "/api/cases",
      headers: { authorization: `Bearer ${staffToken}` },
      payload: { patientId, title: "Sollte verboten sein" },
    });
    expect(createCase.statusCode).toBe(403);
  });

  it("revoking and re-granting a permission on a role takes effect immediately for its users", async () => {
    const { token: adminToken } = await registerAndLogin(app);
    const roles = await getRoles(adminToken);
    const staffRole = roles.find((r) => r.name === "Praxispersonal")!;

    const email = uniqueEmail("revoke");
    await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { email, password: "SuperSecret123!", firstName: "Revoke", lastName: "Test", roleIds: [staffRole.id] },
    });
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "SuperSecret123!" } });
    const { token: staffToken } = login.json() as { token: string };

    const beforeRevoke = await app.inject({
      method: "GET",
      url: "/api/patients",
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(beforeRevoke.statusCode).toBe(200);

    const revoke = await app.inject({
      method: "PATCH",
      url: `/api/roles/${staffRole.id}/permissions`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { permissionKey: "patients:read", enabled: false },
    });
    expect(revoke.statusCode).toBe(200);

    const afterRevoke = await app.inject({
      method: "GET",
      url: "/api/patients",
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(afterRevoke.statusCode).toBe(403);

    await app.inject({
      method: "PATCH",
      url: `/api/roles/${staffRole.id}/permissions`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { permissionKey: "patients:read", enabled: true },
    });

    const afterRegrant = await app.inject({
      method: "GET",
      url: "/api/patients",
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(afterRegrant.statusCode).toBe(200);
  });

  it("supports organization unit CRUD and rejects duplicate names", async () => {
    const { token } = await registerAndLogin(app);

    const created = await app.inject({
      method: "POST",
      url: "/api/organization-units",
      headers: { authorization: `Bearer ${token}` },
      payload: { name: "Standort Mitte" },
    });
    expect(created.statusCode).toBe(201);

    const duplicate = await app.inject({
      method: "POST",
      url: "/api/organization-units",
      headers: { authorization: `Bearer ${token}` },
      payload: { name: "Standort Mitte" },
    });
    expect(duplicate.statusCode).toBe(409);

    const list = await app.inject({
      method: "GET",
      url: "/api/organization-units",
      headers: { authorization: `Bearer ${token}` },
    });
    expect((list.json() as unknown[]).length).toBe(1);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/organization-units/${created.json().id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(deleted.statusCode).toBe(204);
  });

  it("lists admin users with their assigned role ids and supports reassigning roles", async () => {
    const { token: adminToken, userId: adminUserId } = await registerAndLogin(app);
    const roles = await getRoles(adminToken);
    const adminRoleId = roles.find((r) => r.name === "Admin")!.id;
    const doctorRoleId = roles.find((r) => r.name === "Arzt")!.id;

    const list = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const users = list.json() as Array<{ id: string; roleIds: string[] }>;
    const self = users.find((u) => u.id === adminUserId)!;
    expect(self.roleIds).toEqual([adminRoleId]);

    const reassign = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${adminUserId}/roles`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { roleIds: [doctorRoleId] },
    });
    expect(reassign.statusCode).toBe(200);
    expect(reassign.json().roleIds).toEqual([doctorRoleId]);
  });

  it("records an audit log entry for permission changes, readable via /api/audit-logs", async () => {
    const { token } = await registerAndLogin(app);
    const roles = await getRoles(token);
    const staffRole = roles.find((r) => r.name === "Praxispersonal")!;

    await app.inject({
      method: "PATCH",
      url: `/api/roles/${staffRole.id}/permissions`,
      headers: { authorization: `Bearer ${token}` },
      payload: { permissionKey: "cases:write", enabled: true },
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/audit-logs",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { entries: Array<{ action: string; entityType: string }> };
    expect(body.entries.some((e) => e.action === "GRANT_PERMISSION" && e.entityType === "Role")).toBe(true);
  });
});
