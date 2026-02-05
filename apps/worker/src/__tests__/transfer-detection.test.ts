import { describe, expect, it } from "vitest";
import { detectTransfersForBatch } from "../transfer-detection";

describe("transfer detection", () => {
  it("creates transfer groups for matched pairs", async () => {
    const calls: string[] = [];
    const client = {
      query: async (sql: string) => {
        calls.push(sql);
        if (sql.startsWith("SELECT t1")) {
          return { rows: [{ out_id: "a", in_id: "b" }] };
        }
        if (sql.startsWith("INSERT INTO transfer_groups")) {
          return { rows: [{ id: "g1" }] };
        }
        return { rows: [] };
      },
    };

    await detectTransfersForBatch(client, "batch-1");

    expect(calls.some((c) => c.includes("INSERT INTO transfer_groups"))).toBe(true);
    expect(calls.some((c) => c.includes("UPDATE transactions"))).toBe(true);
  });
});
