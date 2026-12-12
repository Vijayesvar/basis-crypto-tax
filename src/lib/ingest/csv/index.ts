/**
 * Registry of supported exchange CSV formats. Each entry knows how to recognize its own header row,
 * how to parse it into GenericRows, and how the user gets the file out of the exchange.
 */
import { parseCoinbase } from "./coinbase";
import { parseGenericCsv } from "./generic";
import { parseBinanceUs } from "./exchanges/binanceus";
import { parseBitstamp } from "./exchanges/bitstamp";
import { parseCashApp } from "./exchanges/cashapp";
import { parseCryptoCom } from "./exchanges/cryptocom";
import { parseGemini } from "./exchanges/gemini";
import { parseKraken } from "./exchanges/kraken";
import { parseRobinhood } from "./exchanges/robinhood";
import { parseUphold } from "./exchanges/uphold";
import { headerKeys, type ParseResult } from "./table";
import { CsvFormatError } from "./types";

import { CSV_FORMAT_LABELS, CSV_FORMATS, type CsvFormat } from "@/config/exchanges";

export { CSV_FORMATS, type CsvFormat };

interface FormatInfo {
  label: string;
  howTo: string;
  parse: (text: string) => ParseResult;
  /** True when one header line (normalized keys) belongs to this format. */
  detect: (cols: string[]) => boolean;
}

const has = (cols: string[], ...keys: string[]) => keys.every((k) => cols.includes(k));

const PARSERS: Record<CsvFormat, Omit<FormatInfo, "label" | "howTo">> = {
  coinbase: {
    parse: parseCoinbase, detect: (c) => has(c, "timestamp", "transactiontype", "asset") && (c.includes("quantitytransacted") || c.includes("quantity")),
  },
  kraken: {
    parse: parseKraken, detect: (c) => has(c, "txid", "refid", "time", "type", "asset", "amount", "fee"),
  },
  gemini: {
    parse: parseGemini, detect: (c) => has(c, "date", "type", "symbol", "specification") || (has(c, "date", "type", "symbol") && c.some((k) => /^([a-z0-9]+)amount\1$/.test(k))),
  },
  robinhood: {
    parse: parseRobinhood, detect: (c) => has(c, "activitydate", "instrument", "transcode") || (has(c, "side", "symbol", "quantity") && (c.includes("timeentered") || c.includes("createdat"))),
  },
  cryptocom: {
    parse: parseCryptoCom, detect: (c) => has(c, "timestamputc", "transactiondescription", "currency", "amount", "transactionkind"),
  },
  binanceus: {
    parse: parseBinanceUs, detect: (c) => has(c, "time", "category", "operation") && c.some((k) => k.startsWith("realizedamountfor")),
  },
  cashapp: {
    parse: parseCashApp, detect: (c) => has(c, "transactionid", "transactiontype", "assettype", "assetamount"),
  },
  bitstamp: {
    parse: parseBitstamp, detect: (c) => has(c, "type", "datetime", "amount", "value") && (c.includes("subtype") || c.includes("account")),
  },
  uphold: {
    parse: parseUphold, detect: (c) => has(c, "destinationamount", "destinationcurrency", "originamount", "origincurrency"),
  },
  generic: {
    parse: (t) => ({ rows: parseGenericCsv(t), skipped: {} }), detect: (c) => has(c, "timestamputc", "type", "asset", "amount"),
  },
};

export const FORMAT_INFO = Object.fromEntries(CSV_FORMATS.map((f) => [f, { ...CSV_FORMAT_LABELS[f], ...PARSERS[f] }])) as Record<CsvFormat, FormatInfo>;

/** Which known format a file is in, from its first lines. Null when none match. */
export function detectCsvFormat(text: string): CsvFormat | null {
  const lines = headerKeys(text);
  for (const f of CSV_FORMATS) if (lines.some((cols) => FORMAT_INFO[f].detect(cols))) return f;
  return null;
}

export function parseExchangeCsv(text: string, format: CsvFormat | "auto"): ParseResult & { format: CsvFormat } {
  const f = format === "auto" ? detectCsvFormat(text) : format;
  if (!f) {
    throw new CsvFormatError(`We couldn't tell which exchange this file is from. Pick the exchange from the list, or copy your rows into the generic template. Supported: ${CSV_FORMATS.filter((x) => x !== "generic").map((x) => FORMAT_INFO[x].label).join(", ")}.`);
  }
  return { ...FORMAT_INFO[f].parse(text), format: f };
}
