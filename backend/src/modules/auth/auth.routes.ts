import type { FastifyInstance } from "fastify";
import { loginInputSchema, registerInputSchema } from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";
import { hashPassword, verifyPassword } from "../../lib/auth.js";
import { toUserDto } from "../../lib/serialize.js";
import { writeAuditLog } from "../audit/audit.js";
import { getUserPermissionKeys, seedDefaultRolesForOrganization } from "../../lib/rbac.js";
import type { JwtPayload } from "../../plugins/authenticate.js";

export default async function authRoutes(fastify: FastifyInstance) {
  fastify.post("/api/auth/register", async (request, reply) => {
    const parsed = registerInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const { organizationName, email, password, firstName, lastName } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return reply.code(409).send({ error: "EmailAlreadyRegistered" });
    }

    const passwordHash = await hashPassword(password);

    const { user, organization } = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({ data: { name: organizationName } });
      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          email,
          passwordHash,
          firstName,
          lastName,
          role: "ADMIN",
        },
      });

      const roleIdByName = await seedDefaultRolesForOrganization(tx, organization.id);
      await tx.userRole.create({ data: { userId: user.id, roleId: roleIdByName["Admin"] } });

      return { user, organization };
    });

    await writeAuditLog({
      organizationId: organization.id,
      userId: user.id,
      action: "REGISTER",
      entityType: "Organization",
      entityId: organization.id,
    });

    const payload: JwtPayload = { sub: user.id, organizationId: user.organizationId, role: user.role };
    const token = fastify.jwt.sign(payload);
    const permissions = await getUserPermissionKeys(user.id);

    return reply.code(201).send({ token, user: toUserDto(user), permissions: Array.from(permissions) });
  });

  fastify.post("/api/auth/login", async (request, reply) => {
    const parsed = loginInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "ValidationError", details: parsed.error.flatten() });
    }
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      return reply.code(401).send({ error: "InvalidCredentials" });
    }

    await writeAuditLog({
      organizationId: user.organizationId,
      userId: user.id,
      action: "LOGIN",
      entityType: "User",
      entityId: user.id,
    });

    const payload: JwtPayload = { sub: user.id, organizationId: user.organizationId, role: user.role };
    const token = fastify.jwt.sign(payload);
    const permissions = await getUserPermissionKeys(user.id);

    return reply.send({ token, user: toUserDto(user), permissions: Array.from(permissions) });
  });

  fastify.get("/api/auth/me", { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const user = await prisma.user.findUnique({ where: { id: request.user.sub } });
    if (!user) {
      return reply.code(404).send({ error: "NotFound" });
    }
    const permissions = await getUserPermissionKeys(user.id);
    return reply.send({ user: toUserDto(user), permissions: Array.from(permissions) });
  });
}
