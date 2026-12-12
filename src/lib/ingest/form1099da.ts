/**
 * Reads Form 1099-DA lines from a CSV. Brokers don't share one CSV layout, so columns are read by name:
 *   asset:        Code | Token code | Symbol | Ticker | Asset | Description | Name of digital asset
 *   units:        Units | Number of units | Quantity
 *   acquired:     Date acquired
 *   sold:         Date sold or disposed | Date sold | Date disposed
 *   proceeds:     Proceeds | Gross proceeds
 *   basis:        Cost or other basis | Cost basis | Basis   (often blank: brokers report basis only for 2026+ sales)
 *   reported:     Basis reported to IRS (Yes/No)
 * Our own template has exactly these headers (see FORM_1099DA_TEMPLATE).
 */
import Papa from "papaparse";
import { D } from "@/lib/util/decimal";
import { CsvFormatError, normKey } from "./csv/types";
import { num, parseDate, pick } from "./csv/table";

export interface Form1099DaLine {
  line: number;
  asset: string;
  description: string;
  units: string;
  dateAcquired: string | null; // yyyy-MM-dd
  dateSold: string; // yyyy-MM-dd
  proceeds: string;
  basis: string | null;
  basisReportedToIrs: boolean | null;
}

export const FORM_1099DA_TEMPLATE = `Description,Units,Date acquired,Date sold or disposed,Proceeds,Cost or other basis,Basis reported to IRS
Ethereum (ETH),1.5,,06/12/2025,3880.50,,No
Bitcoin (BTC),0.02,01/15/2026,03/02/2026,1900.00,1750.00,Yes
`;

const CODE = ["code", "tokencode", "digitalassetcode", "symbol", "ticker"];
const DESC = ["description", "nameofdigitalasset", "digitalasset", "asset", "name"];
const UNITS = ["units", "numberofunits", "quantity", "amount"];
const ACQ = ["dateacquired", "acquired"];
const SOLD = ["datesoldordisposed", "datesold", "datedisposed", "dateofsale", "saledate"];
const PROCEEDS = ["proceeds", "grossproceeds", "proceedsusd"];
const BASIS = ["costorotherbasis", "costbasis", "basis"];
const REPORTED = ["basisreportedtoirs", "basisreported", "coveredsecurity", "covered"];

const NAMES: Record<string, string> = {
  bitcoin: "BTC", ethereum: "ETH", ether: "ETH", solana: "SOL", "usd coin": "USDC", tether: "USDT", dogecoin: "DOGE", litecoin: "LTC",
  cardano: "ADA", polygon: "POL", avalanche: "AVAX", chainlink: "LINK", xrp: "XRP", ripple: "XRP", uniswap: "UNI", shiba: "SHIB",
};

export function assetFromText(code: string | undefined, desc: string): string {
  if (code) return code.trim().toUpperCase();
  const paren = desc.match(/\(([A-Za-z0-9]{2,10})\)/);
  if (paren) return paren[1]!.toUpperCase();
  const amt = desc.match(/^[\d.,]+\s+([A-Za-z0-9]{2,10})\b/);
  if (amt) return amt[1]!.toUpperCase();
  const lower = desc.toLowerCase();
  for (const [name, sym] of Object.entries(NAMES)) if (lower.startsWith(name)) return sym;
  return (desc.trim().split(/\s+/)[0] ?? "").toUpperCase();
}

const day = (v: string | undefined) => {
  const d = parseDate(v);
  return d ? d.toISOString().slice(0, 10) : null;
};

export function parse1099Da(text: string): Form1099DaLine[] {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, "").trim(), { header: true, skipEmptyLines: "greedy", transformHeader: normKey });
  const f = parsed.meta.fields ?? [];
  const has = (k: string[]) => k.some((x) => f.includes(x));
  const missing = [["asset or description", [...CODE, ...DESC]], ["date sold", SOLD], ["proceeds", PROCEEDS]].filter(([, k]) => !has(k as string[])).map(([n]) => n);
  if (missing.length) throw new CsvFormatError(`This doesn't look like a Form 1099-DA export. Missing columns: ${missing.join(", ")}. Found: ${f.join(", ") || "nothing"}. Download our template to see the layout.`);
  const out: Form1099DaLine[] = [];
  parsed.data.forEach((r, i) => {
    const line = i + 2;
    const desc = pick(r, DESC) ?? "";
    const asset = assetFromText(pick(r, CODE), desc);
    const proceeds = num(pick(r, PROCEEDS));
    const sold = day(pick(r, SOLD));
    if (!asset && !proceeds) return;
    if (!sold) throw new CsvFormatError(`Line ${line}: can't read the date sold "${pick(r, SOLD) ?? ""}".`);
    if (!proceeds) throw new CsvFormatError(`Line ${line}: proceeds must be a number.`);
    const units = num(pick(r, UNITS)) ?? desc.match(/^([\d.,]+)\s/)?.[1]?.replace(/,/g, "") ?? null;
    if (!units || new D(units).lte(0)) throw new CsvFormatError(`Line ${line}: we need the number of units sold to match this line.`);
    const rep = (pick(r, REPORTED) ?? "").toLowerCase();
    out.push({
      line, asset, description: desc || asset, units: new D(units).abs().toFixed(), dateAcquired: day(pick(r, ACQ)), dateSold: sold,
      proceeds: new D(proceeds).toFixed(), basis: num(pick(r, BASIS)),
      basisReportedToIrs: /^(y|yes|true|x|1|covered)$/.test(rep) ? true : /^(n|no|false|0|noncovered|not covered)$/.test(rep) ? false : null,
    });
  });
  if (!out.length) throw new CsvFormatError("No 1099-DA lines found in that file.");
  return out;
}
