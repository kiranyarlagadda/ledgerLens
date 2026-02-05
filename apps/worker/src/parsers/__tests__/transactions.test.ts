import { describe, expect, it } from "vitest";
import { mapChaseRow, mapGenericRow, detectTemplate } from "../transactions";

describe("transaction parsers", () => {
  it("maps Chase rows with negative spend", () => {
    const row = {
      "Post Date": "01/02/2024",
      Description: "COFFEE SHOP",
      Amount: "12.34",
    } as Record<string, string>;

    const parsed = mapChaseRow(row);
    expect(parsed.postedDate).toBe("2024-01-02");
    expect(parsed.amountSigned).toBe(String(-1234));
  });

  it("maps generic credit rows with inverted sign", () => {
    const row = {
      Date: "2024-01-05",
      Description: "PAYMENT",
      Amount: "50.00",
    } as Record<string, string>;

    const parsed = mapGenericRow(row, "credit");
    expect(parsed.amountSigned).toBe(String(-5000));
  });

  it("detects Chase template", () => {
    const headers = ["Post Date", "Amount", "Description"];
    const template = detectTemplate(headers, "chase");
    expect(template).toBe("chase");
  });
});
