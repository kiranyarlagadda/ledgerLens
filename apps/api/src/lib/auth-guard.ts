import { FastifyReply, FastifyRequest } from "fastify";

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
) {
  if (!request.session.userId) {
    return reply.code(401).send({ error: "Unauthorized" });
  }
}
