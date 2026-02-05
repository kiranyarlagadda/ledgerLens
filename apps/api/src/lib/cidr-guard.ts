import ipaddr from "ipaddr.js";
import { FastifyRequest } from "fastify";

const LOOPBACK_CIDRS = ["127.0.0.1/32", "::1/128"].map((cidr) =>
  ipaddr.parseCIDR(cidr)
);

function parseCidrs(cidrs: string[]) {
  return cidrs.map((cidr) => ipaddr.parseCIDR(cidr));
}

function normalizeIp(ip: string) {
  const cleaned = ip.split("%", 1)[0];
  if (!ipaddr.isValid(cleaned)) {
    throw new Error("Invalid IP address");
  }
  return ipaddr.process(cleaned);
}

function isLoopback(ip: string) {
  const addr = normalizeIp(ip);
  return LOOPBACK_CIDRS.some(([cidr, length]) => addr.match(cidr, length));
}

export function buildCidrGuard(allowedCidrs: string[]) {
  const parsedCidrs = parseCidrs(allowedCidrs);
  return async function cidrGuard(request: FastifyRequest) {
    const ip = request.ip;
    if (!ip) {
      request.log.warn("Missing request IP, rejecting request");
      throw new Error("Forbidden");
    }

    try {
      if (isLoopback(ip)) {
        return;
      }

      const addr = normalizeIp(ip);
      const allowed = parsedCidrs.some(([cidr, length]) =>
        addr.match(cidr, length)
      );

      if (!allowed) {
        request.log.warn({ ip }, "Blocked request outside allowed CIDRs");
        const err = new Error("Forbidden");
        (err as any).statusCode = 403;
        throw err;
      }
    } catch (err) {
      request.log.warn({ ip, err }, "Unable to validate request IP");
      const error = new Error("Forbidden");
      (error as any).statusCode = 403;
      throw error;
    }
  };
}
