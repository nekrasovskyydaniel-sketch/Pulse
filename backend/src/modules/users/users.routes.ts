import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { toUserDto } from "../../lib/serialize.js";

export default async function usersRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);

  // GET /api/users — used by the frontend to populate doctor pickers.
  fastify.get("/api/users", async (request) => {
    const { organizationId } = request.user;
    const users = await prisma.user.findMany({
      where: { organizationId },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
    return users.map(toUserDto);
  });
}
