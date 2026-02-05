import crypto from "node:crypto";

export function normalizeDescription(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function parseDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const month = match[1].padStart(2, "0");
    const day = match[2].padStart(2, "0");
    const year = match[3];
    return `${year}-${month}-${day}`;
  }
  throw new Error(`Unsupported date format: ${value}`);
}

export function parseAmountToCents(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("Missing amount");
  }
  const negative = trimmed.startsWith("(") && trimmed.endsWith(")");
  const cleaned = trimmed.replace(/[(),$]/g, "").replace(/,/g, "");
  const amount = Number(cleaned);
  if (Number.isNaN(amount)) {
    throw new Error(`Invalid amount: ${value}`);
  }
  let cents = Math.round(amount * 100);
  if (negative) {
    cents = -cents;
  }
  return cents;
}

export function parseQuantity(value: string) {
  const cleaned = value.replace(/,/g, "").trim();
  const qty = Number(cleaned);
  if (Number.isNaN(qty)) {
    throw new Error(`Invalid quantity: ${value}`);
  }
  return qty;
}

export function computeFingerprint(
  accountId: string,
  postedDate: string,
  amountSigned: string,
  normalizedDescription: string,
  externalTxnId?: string | null
) {
  const seed = [
    accountId,
    postedDate,
    amountSigned,
    normalizedDescription,
    externalTxnId ?? "",
  ].join("|");
  return crypto.createHash("sha256").update(seed).digest("hex");
}
