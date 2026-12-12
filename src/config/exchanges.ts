/** Exchange CSV formats we read, with the steps to export each. Shared by the server parsers and the upload form. */
export const CSV_FORMATS = [
  "coinbase", "kraken", "gemini", "robinhood", "cryptocom", "binanceus", "cashapp", "bitstamp", "uphold", "generic",
] as const;
export type CsvFormat = (typeof CSV_FORMATS)[number];

export const CSV_FORMAT_LABELS: Record<CsvFormat, { label: string; howTo: string }> = {
  coinbase: { label: "Coinbase", howTo: "Coinbase: Profile > Statements > Transaction history > Generate report (CSV)." },
  kraken: { label: "Kraken", howTo: "Kraken: Documents > Export > Ledgers (CSV, all fields)." },
  gemini: { label: "Gemini", howTo: "Gemini: Account > Statements & History > Transaction history > Download as CSV." },
  robinhood: { label: "Robinhood", howTo: "Robinhood: Account > Reports and statements > Reports > Crypto (CSV)." },
  cryptocom: { label: "Crypto.com App", howTo: "Crypto.com App: Accounts > Crypto Wallet > Transaction history > Export." },
  binanceus: { label: "Binance.US", howTo: "Binance.US: Wallet > Transaction History > Generate all statements (CSV)." },
  cashapp: { label: "Cash App", howTo: "Cash App: Activity > Statements > Export CSV." },
  bitstamp: { label: "Bitstamp", howTo: "Bitstamp: Transactions > Export (CSV, all transactions)." },
  uphold: { label: "Uphold", howTo: "Uphold: Activity > the download icon > Export (CSV)." },
  generic: { label: "Generic template", howTo: "Any other exchange: copy your rows into our template (download it below)." },
};

/**
 * Coinbase is the format the demo runs on, end to end. Every other format is beta: built from the
 * exchange's documented export and tested with sample files, not yet with a real customer export.
 * Move a format into VERIFIED_FORMATS only after a real export from it has been run through the app.
 */
export const VERIFIED_FORMATS: readonly CsvFormat[] = ["coinbase"];
export const isVerifiedFormat = (f: CsvFormat) => f === "generic" || VERIFIED_FORMATS.includes(f);

export const EXCHANGE_NAMES = CSV_FORMATS.filter((f) => f !== "generic").map((f) => CSV_FORMAT_LABELS[f].label);
export const VERIFIED_EXCHANGE_NAMES = VERIFIED_FORMATS.map((f) => CSV_FORMAT_LABELS[f].label);
export const BETA_EXCHANGE_NAMES = CSV_FORMATS.filter((f) => !isVerifiedFormat(f)).map((f) => CSV_FORMAT_LABELS[f].label);
