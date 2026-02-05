import { describe, expect, it } from "vitest";
import { mapHoldingRow } from "../holdings";

describe("holdings parser", () => {
  it("computes market value when missing", () => {
    const row = {
      Symbol: "AAPL",
      Quantity: "2",
      Price: "150.00",
      "As of Date": "2024-02-01",
    } as Record<string, string>;

    const parsed = mapHoldingRow(row);
    expect(parsed.marketValue).toBe(String(30000));
  });
});
