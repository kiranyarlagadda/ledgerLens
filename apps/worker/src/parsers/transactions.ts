import { normalizeDescription, parseAmountToCents, parseDate } from "./common";

export type RawRow = Record<string, string>;

export type ParsedTransaction = {
  postedDate: string;
  amountSigned: string;
  descriptionRaw: string;
  normalizedDescription: string;
  merchantName: string | null;
  externalTxnId?: string | null;
};

export function mapChaseRow(row: RawRow): ParsedTransaction {
  const postedDate = parseDate(row["Post Date"] || row["Transaction Date"] || "");
  const description = [row["Description"], row["Memo"]]
    .filter(Boolean)
    .join(" ")
    .trim();
  const amountCents = parseAmountToCents(row["Amount"] || "");
  const normalized = normalizeDescription(description || "");

  return {
    postedDate,
    amountSigned: String(amountCents * -1),
    descriptionRaw: description,
    normalizedDescription: normalized,
    merchantName: normalized || null,
  };
}

export function mapSofiRow(row: RawRow): ParsedTransaction {
  const postedDate = parseDate(row["Date"] || "");
  const description = row["Description"] || "";
  const amountCents = parseAmountToCents(row["Amount"] || "");
  const normalized = normalizeDescription(description || "");

  return {
    postedDate,
    amountSigned: String(amountCents),
    descriptionRaw: description,
    normalizedDescription: normalized,
    merchantName: normalized || null,
  };
}

export function mapGenericRow(row: RawRow, accountType: string): ParsedTransaction {
  const postedDate = parseDate(row["Date"] || row["Posted Date"] || "");
  const description = row["Description"] || row["Memo"] || "";

  let amountCents: number;
  if (row["Amount"]) {
    amountCents = parseAmountToCents(row["Amount"]);
  } else if (row["Debit"] || row["Credit"]) {
    const debit = row["Debit"] ? parseAmountToCents(row["Debit"]) : 0;
    const credit = row["Credit"] ? parseAmountToCents(row["Credit"]) : 0;
    amountCents = credit - debit;
  } else {
    throw new Error("Missing amount columns");
  }

  if (accountType === "credit") {
    amountCents *= -1;
  }

  const normalized = normalizeDescription(description || "");
  return {
    postedDate,
    amountSigned: String(amountCents),
    descriptionRaw: description,
    normalizedDescription: normalized,
    merchantName: normalized || null,
  };
}

export function detectTemplate(
  headers: string[],
  institution: string
): "chase" | "sofi" | "generic" {
  const headerSet = new Set(headers.map((h) => h.trim()));
  if (institution === "chase") {
    if (headerSet.has("Post Date") && headerSet.has("Amount")) {
      return "chase";
    }
  }
  if (institution === "sofi") {
    if (headerSet.has("Date") && headerSet.has("Amount")) {
      return "sofi";
    }
  }
  return "generic";
}
