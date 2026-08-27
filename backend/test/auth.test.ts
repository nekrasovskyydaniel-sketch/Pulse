import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { testApp, uniqueEmail } from "./helpers.js";

describe("auth", () => {
  const app = testApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it("registers a new organization + admin user and returns a JWT", async () => {
    const email = uniqueEmail("register");
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        organizationName: "Praxis Dr. Test",
        email,
        password: "SuperSecret123!",
        firstName: "Erika",
        lastName: "Testfrau",
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.token).toBeTypeOf("string");
    expect(body.user.email).toBe(email);
    expect(body.user.role).toBe("ADMIN");
  });

  it("rejects duplicate registration for the same email", async () => {
    const email = uniqueEmail("dupe");
    const payload = {
      organizationName: "Praxis Dupe",
      email,
      password: "SuperSecret123!",
      firstName: "A",
      lastName: "B",
    };
    await app.inject({ method: "POST", url: "/api/auth/register", payload });
    const second = await app.inject({ method: "POST", url: "/api/auth/register", payload });
    expect(second.statusCode).toBe(409);
  });

  it("logs in with correct credentials and rejects incorrect ones", async () => {
    const email = uniqueEmail("login");
    await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        organizationName: "Praxis Login",
        email,
        password: "SuperSecret123!",
        firstName: "A",
        lastName: "B",
      },
    });

    const good = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password: "SuperSecret123!" },
    });
    expect(good.statusCode).toBe(200);

    const bad = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password: "wrong-password" },
    });
    expect(bad.statusCode).toBe(401);
  });

  it("rejects unauthenticated access to protected routes", async () => {
    const response = await app.inject({ method: "GET", url: "/api/patients" });
    expect(response.statusCode).toBe(401);
  });
});
