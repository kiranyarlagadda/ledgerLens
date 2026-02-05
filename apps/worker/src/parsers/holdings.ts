import { parseAmountToCents, parseDate, parseQuantity } from "./common";
import type { RawRow } from "./transactions";

export type ParsedHolding = {
  asOfDate: string;
  symbol: string;
  name: string | null;
  quantity: string;
  price: string | null;
  marketValue: string;
  costBasis: string | null;
};

export function mapHoldingRow(row: RawRow): ParsedHolding {
  const asOf = row["As of Date"] || row["As Of"] || row["Date"] || "";
  const asOfDate = asOf
    ? parseDate(asOf)
    : parseDate(new Date().toISOString().slice(0, 10));

  const symbol = (row["Symbol"] || row["Ticker"] || "").trim();
  if (!symbol) {
    throw new Error("Missing symbol");
  }

  const name = (row["Name"] || row["Description"] || "").trim() || null;
  const quantityValue = row["Quantity"] || row["Shares"] || "";
  const quantity = parseQuantity(quantityValue).toString();

  const priceValue = row["Price"] || row["Last Price"] || "";
  const marketValueValue = row["Market Value"] || row["MarketValue"] || "";
  const costBasisValue = row["Cost Basis"] || row["CostBasis"] || "";

  const price = priceValue ? String(parseAmountToCents(priceValue)) : null;
  let marketValue = marketValueValue
    ? String(parseAmountToCents(marketValueValue))
    : null;

  if (!marketValue) {
    if (!price) {
      throw new Error("Missing market value or price");
    }
    const computed = Math.round(Number(price) * Number(quantity));
    marketValue = String(computed);
  }

  const costBasis = costBasisValue ? String(parseAmountToCents(costBasisValue)) : null;

  return {
    asOfDate,
    symbol,
    name,
    quantity,
    price,
    marketValue,
    costBasis,
  };
}
