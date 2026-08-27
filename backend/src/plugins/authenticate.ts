import fastifyJwt from "@fastify/jwt";
import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { env } from "../env.js";
import type { PermissionKey, UserRole } from "@pulse/shared";
import { getUserPermissionKeys } from "../lib/rbac.js";

export interface JwtPayload {
  sub: string; // user id
  organizationId: string;
  role: UserRole;
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: JwtPayload;
    user: JwtPayload;
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requirePermission: (key: PermissionKey) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export default fp(async function authenticatePlugin(fastify: FastifyInstance) {
  await fastify.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: "12h" },
  });

  fastify.decorate("authenticate", async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
    } catch {
      await reply.code(401).send({ error: "Unauthorized" });
    }
  });

  fastify.decorate("requirePermission", function (key: PermissionKey) {
    return async function (request: FastifyRequest, reply: FastifyReply) {
      const permissions = await getUserPermissionKeys(request.user.sub);
      if (!permissions.has(key)) {
        await reply.code(403).send({ error: "Forbidden", missingPermission: key });
      }
    };
  });
});
