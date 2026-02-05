import { z } from "zod";

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value === "string") {
    return ["1", "true", "yes", "on"].includes(value.toLowerCase());
  }
  return value;
}, z.boolean());

const numberFromEnv = z.preprocess((value) => {
  if (typeof value === "string" && value.trim() !== "") {
    return Number(value);
  }
  return value;
}, z.number());

const cidrList = z.preprocess((value) => {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}, z.array(z.string()));

const envSchema = z.object({
  PORT: numberFromEnv.default(3001),
  BIND_ADDR: z.string().default("127.0.0.1"),
  ALLOW_PUBLIC_BIND: booleanFromEnv.default(false),
  ALLOW_LAN_BIND: booleanFromEnv.default(false),
  ALLOWED_CIDRS: cidrList.default([]),
  TRUST_PROXY: booleanFromEnv.default(false),
  TRUST_PROXY_HOPS: numberFromEnv.optional(),
  TRUST_PROXY_CIDRS: cidrList.default([]),
  SECURE_COOKIE: booleanFromEnv.default(false),
  STORE_RAW_ROWS: booleanFromEnv.default(false),
  UPLOAD_DIR: z.string().default("uploads"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  DATABASE_URL: z
    .string()
    .default("postgres://ledgerlens:ledgerlens@127.0.0.1:5432/ledgerlens"),
  SESSION_SECRET: z.string().min(32),
});

export type AppConfig = ReturnType<typeof loadConfig>;

export function loadConfig() {
  const env = envSchema.parse({
    PORT: process.env.LEDGERLENS_PORT ?? process.env.PORT,
    BIND_ADDR: process.env.LEDGERLENS_BIND_ADDR ?? process.env.BIND_ADDR,
    ALLOW_PUBLIC_BIND:
      process.env.LEDGERLENS_ALLOW_PUBLIC_BIND ??
      process.env.ALLOW_PUBLIC_BIND,
    ALLOW_LAN_BIND:
      process.env.LEDGERLENS_ALLOW_LAN ?? process.env.ALLOW_LAN_BIND,
    ALLOWED_CIDRS:
      process.env.LEDGERLENS_ALLOWED_CIDRS ?? process.env.ALLOWED_CIDRS,
    TRUST_PROXY: process.env.LEDGERLENS_TRUST_PROXY ?? process.env.TRUST_PROXY,
    TRUST_PROXY_HOPS:
      process.env.LEDGERLENS_TRUST_PROXY_HOPS ??
      process.env.TRUST_PROXY_HOPS,
    TRUST_PROXY_CIDRS:
      process.env.LEDGERLENS_TRUST_PROXY_CIDRS ??
      process.env.TRUST_PROXY_CIDRS,
    SECURE_COOKIE:
      process.env.LEDGERLENS_SECURE_COOKIE ?? process.env.SECURE_COOKIE,
    STORE_RAW_ROWS:
      process.env.LEDGERLENS_STORE_RAW_ROWS ?? process.env.STORE_RAW_ROWS,
    UPLOAD_DIR:
      process.env.LEDGERLENS_UPLOAD_DIR ?? process.env.UPLOAD_DIR,
    REDIS_URL:
      process.env.LEDGERLENS_REDIS_URL ?? process.env.REDIS_URL,
    DATABASE_URL:
      process.env.LEDGERLENS_DATABASE_URL ?? process.env.DATABASE_URL,
    SESSION_SECRET:
      process.env.LEDGERLENS_SESSION_SECRET ??
      process.env.SESSION_SECRET ??
      "",
  });

  const bindAddr = env.BIND_ADDR;
  const isLoopback =
    bindAddr === "127.0.0.1" || bindAddr === "::1" || bindAddr === "localhost";

  if (bindAddr === "0.0.0.0" && !env.ALLOW_PUBLIC_BIND) {
    throw new Error(
      "BIND_ADDR=0.0.0.0 is not allowed unless LEDGERLENS_ALLOW_PUBLIC_BIND=true"
    );
  }

  if (env.ALLOW_LAN_BIND && env.ALLOWED_CIDRS.length === 0) {
    throw new Error(
      "LEDGERLENS_ALLOWED_CIDRS is required when LAN bind is enabled"
    );
  }

  if (!isLoopback && bindAddr !== "0.0.0.0") {
    if (!env.ALLOW_LAN_BIND) {
      throw new Error(
        "LAN bind requires LEDGERLENS_ALLOW_LAN=true and LEDGERLENS_ALLOWED_CIDRS"
      );
    }
  }

  let trustProxy: boolean | number | string[] = false;
  if (env.TRUST_PROXY) {
    if (env.TRUST_PROXY_CIDRS.length > 0) {
      trustProxy = env.TRUST_PROXY_CIDRS;
    } else if (
      typeof env.TRUST_PROXY_HOPS === "number" &&
      !Number.isNaN(env.TRUST_PROXY_HOPS)
    ) {
      trustProxy = env.TRUST_PROXY_HOPS;
    } else {
      throw new Error(
        "LEDGERLENS_TRUST_PROXY requires LEDGERLENS_TRUST_PROXY_CIDRS or LEDGERLENS_TRUST_PROXY_HOPS"
      );
    }
  }

  return {
    port: env.PORT,
    bindAddr: env.BIND_ADDR,
    allowPublicBind: env.ALLOW_PUBLIC_BIND,
    allowLanBind: env.ALLOW_LAN_BIND,
    allowedCidrs: env.ALLOWED_CIDRS,
    trustProxy,
    secureCookie: env.SECURE_COOKIE,
    storeRawRows: env.STORE_RAW_ROWS,
    uploadDir: env.UPLOAD_DIR,
    redisUrl: env.REDIS_URL,
    databaseUrl: env.DATABASE_URL,
    sessionSecret: env.SESSION_SECRET,
  };
}
