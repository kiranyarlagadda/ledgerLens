import { describe, expect, it } from "vitest";
import { loadConfig } from "../config";

describe("config", () => {
  it("rejects public bind without flag", () => {
    const original = { ...process.env };
    process.env.LEDGERLENS_BIND_ADDR = "0.0.0.0";
    process.env.LEDGERLENS_ALLOW_PUBLIC_BIND = "false";
    process.env.LEDGERLENS_SESSION_SECRET = "x".repeat(32);

    expect(() => loadConfig()).toThrow();

    process.env = original;
  });

  it("requires trust proxy hops or cidrs when enabled", () => {
    const original = { ...process.env };
    process.env.LEDGERLENS_SESSION_SECRET = "x".repeat(32);
    process.env.LEDGERLENS_TRUST_PROXY = "true";
    delete process.env.LEDGERLENS_TRUST_PROXY_HOPS;
    delete process.env.LEDGERLENS_TRUST_PROXY_CIDRS;

    expect(() => loadConfig()).toThrow();

    process.env = original;
  });

  it("accepts trust proxy hops when enabled", () => {
    const original = { ...process.env };
    process.env.LEDGERLENS_SESSION_SECRET = "x".repeat(32);
    process.env.LEDGERLENS_TRUST_PROXY = "true";
    process.env.LEDGERLENS_TRUST_PROXY_HOPS = "1";

    const config = loadConfig();
    expect(config.trustProxy).toBe(1);

    process.env = original;
  });
});
