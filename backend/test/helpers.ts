import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";

export function testApp() {
  return buildApp();
}

export function uniqueEmail(prefix: string) {
  return `${prefix}-${randomUUID()}@test.local`;
}

export async function registerAndLogin(app: ReturnType<typeof testApp>) {
  const email = uniqueEmail("doctor");
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      organizationName: `Test Praxis ${randomUUID()}`,
      email,
      password: "SuperSecret123!",
      firstName: "Test",
      lastName: "Doctor",
    },
  });
  const body = response.json() as { token: string; user: { id: string; organizationId: string } };
  return { token: body.token, userId: body.user.id, organizationId: body.user.organizationId, email };
}
