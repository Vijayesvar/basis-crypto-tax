import {
  pgTable, uuid, text, integer, boolean, jsonb, timestamp, numeric, pgEnum, primaryKey, uniqueIndex, index, serial,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const amount = (name: string) => numeric(name, { precision: 78, scale: 30, mode: "string" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const workspaceStatus = pgEnum("workspace_status", [
  "created", "fetching", "normalizing", "pricing", "classifying", "awaiting_answers", "computing", "ready_for_review", "approved", "error",
]);
export const sourceKind = pgEnum("source_kind", ["evm_address", "solana_address", "csv_generic", "csv_coinbase", "bitcoin_address", "csv_exchange"]);
export const direction = pgEnum("direction", ["in", "out"]);
export const category = pgEnum("category", [
  "self_transfer", "buy", "sell", "swap", "wrap", "bridge", "lp_deposit", "lp_withdrawal", "stake_deposit", "stake_withdrawal",
  "income_airdrop", "income_staking", "income_other", "payment_sent", "gift_sent", "gift_received", "fee_only", "spam", "unknown",
]);
export const classificationSource = pgEnum("classification_source", ["rule", "llm", "user"]);
export const questionKind = pgEnum("question_kind", ["outbound_unknown", "inbound_unknown", "missing_basis", "missing_price", "classification_check"]);
export const lotOrigin = pgEnum("lot_origin", ["purchase", "swap", "income", "transfer_in", "unknown_basis", "wrap"]);
export const taxEventKind = pgEnum("tax_event_kind", ["disposal", "income"]);
export const term = pgEnum("term", ["short", "long"]);
export const incomeType = pgEnum("income_type", ["airdrop", "staking", "reward", "other"]);
export const actor = pgEnum("actor", ["system", "user"]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  secretHash: text("secret_hash").notNull(),
  taxYear: integer("tax_year").notNull(),
  status: workspaceStatus("status").notNull().default("created"),
  progress: jsonb("progress").$type<{ stage: string; done: number; total: number; message: string }>().notNull().default({ stage: "created", done: 0, total: 0, message: "" }),
  settings: jsonb("settings").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  reportVersion: integer("report_version").notNull().default(0),
  report: jsonb("report"),
  lastError: text("last_error"),
  leaseUntil: ts("lease_until"),
  approvedAt: ts("approved_at"),
  approvedReportVersion: integer("approved_report_version"),
  /** Optional question-only link an accountant can send to their client. Hash only; the token is shown once. */
  clientSecretHash: text("client_secret_hash"),
  clientName: text("client_name"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const sources = pgTable("sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  kind: sourceKind("kind").notNull(),
  chain: text("chain"),
  address: text("address"),
  label: text("label").notNull(),
  /** csv_exchange only: which exchange layout the file was read as (see src/lib/ingest/csv). */
  format: text("format"),
  fetchCursor: jsonb("fetch_cursor").notNull().default({}),
  fetchDone: boolean("fetch_done").notNull().default(false),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("sources_ws_idx").on(t.workspaceId)]);

export const rawTransactions = pgTable("raw_transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
  chain: text("chain").notNull(),
  txHash: text("tx_hash").notNull(),
  timestamp: ts("timestamp").notNull(),
  payloadKind: text("payload_kind").notNull(),
  payload: jsonb("payload").notNull(),
}, (t) => [
  uniqueIndex("raw_unique").on(t.sourceId, t.txHash, t.payloadKind),
  index("raw_ws_idx").on(t.workspaceId),
]);

export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  chain: text("chain").notNull(),
  txHash: text("tx_hash").notNull(),
  timestamp: ts("timestamp").notNull(),
  fromAddress: text("from_address"),
  toAddress: text("to_address"),
  methodSig: text("method_sig"),
  methodName: text("method_name"),
  contractName: text("contract_name"),
  feeAsset: text("fee_asset"),
  feeSymbol: text("fee_symbol"),
  feeAmount: amount("fee_amount"),
  feeValueUsd: amount("fee_value_usd"),
  feePaidBySourceId: uuid("fee_paid_by_source_id"),
  isSpam: boolean("is_spam").notNull().default(false),
  meta: jsonb("meta").notNull().default({}),
}, (t) => [
  uniqueIndex("tx_unique").on(t.workspaceId, t.chain, t.txHash),
  index("tx_ws_ts_idx").on(t.workspaceId, t.timestamp),
]);

export const movements = pgTable("movements", {
  id: uuid("id").primaryKey().defaultRandom(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id, { onDelete: "cascade" }),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull().default(0),
  direction: direction("direction").notNull(),
  assetKey: text("asset_key").notNull(),
  symbol: text("symbol").notNull(),
  decimals: integer("decimals").notNull(),
  amount: amount("amount").notNull(),
  counterparty: text("counterparty"),
  priceUsd: amount("price_usd"),
  valueUsd: amount("value_usd"),
  priceSource: text("price_source"),
}, (t) => [index("mov_tx_idx").on(t.transactionId), index("mov_ws_idx").on(t.workspaceId)]);

export const classifications = pgTable("classifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  category: category("category").notNull(),
  source: classificationSource("source").notNull(),
  ruleId: text("rule_id"),
  model: text("model"),
  confidence: numeric("confidence", { precision: 5, scale: 4, mode: "string" }).notNull(),
  rationale: text("rationale").notNull(),
  details: jsonb("details").notNull().default({}),
  provisional: boolean("provisional").notNull().default(false),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("class_tx_version").on(t.transactionId, t.version)]);

export const questions = pgTable("questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "cascade" }),
  kind: questionKind("kind").notNull(),
  prompt: text("prompt").notNull(),
  options: jsonb("options").notNull(),
  details: jsonb("details").notNull().default({}),
  answer: jsonb("answer"),
  answeredAt: ts("answered_at"),
  priority: integer("priority").notNull().default(0),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("q_ws_idx").on(t.workspaceId)]);

export const lots = pgTable("lots", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  engineId: text("engine_id").notNull(),
  sourceId: uuid("source_id").notNull(),
  assetKey: text("asset_key").notNull(),
  acquiredAt: ts("acquired_at").notNull(),
  amount: amount("amount").notNull(),
  remaining: amount("remaining").notNull(),
  costBasisUsd: amount("cost_basis_usd").notNull(),
  origin: lotOrigin("origin").notNull(),
  originTransactionId: uuid("origin_transaction_id"),
  parentLotId: text("parent_lot_id"),
}, (t) => [index("lots_ws_idx").on(t.workspaceId)]);

export const taxEvents = pgTable("tax_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  transactionId: uuid("transaction_id").notNull(),
  reportVersion: integer("report_version").notNull(),
  kind: taxEventKind("kind").notNull(),
  sourceId: uuid("source_id").notNull(),
  assetKey: text("asset_key").notNull(),
  symbol: text("symbol").notNull(),
  amount: amount("amount").notNull(),
  acquiredAt: ts("acquired_at"),
  disposedAt: ts("disposed_at"),
  proceedsUsd: amount("proceeds_usd"),
  costBasisUsd: amount("cost_basis_usd"),
  gainUsd: amount("gain_usd"),
  term: term("term"),
  lotId: text("lot_id"),
  basisUnknown: boolean("basis_unknown").notNull().default(false),
  isFee: boolean("is_fee").notNull().default(false),
  receivedAt: ts("received_at"),
  valueUsd: amount("value_usd"),
  incomeType: incomeType("income_type"),
}, (t) => [index("te_ws_ver_idx").on(t.workspaceId, t.reportVersion)]);

/** Broker Form 1099-DA lines the user uploaded, checked against our own disposals. Never changes tax results. */
export const brokerForms = pgTable("broker_forms", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
  broker: text("broker").notNull(),
  lines: jsonb("lines").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("bf_ws_idx").on(t.workspaceId)]);

export const priceCache = pgTable("price_cache", {
  assetKey: text("asset_key").notNull(),
  hourBucket: ts("hour_bucket").notNull(),
  priceUsd: amount("price_usd"),
  source: text("source").notNull(),
  fetchedAt: ts("fetched_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.assetKey, t.hourBucket] })]);

export const llmCache = pgTable("llm_cache", {
  patternKey: text("pattern_key").primaryKey(),
  result: jsonb("result").notNull(),
  model: text("model").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const contractInfoCache = pgTable("contract_info_cache", {
  key: text("key").primaryKey(),
  name: text("name"),
  fetchedAt: ts("fetched_at").notNull().defaultNow(),
});

export const waitlist = pgTable("waitlist", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  segment: text("segment"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  actor: actor("actor").notNull(),
  action: text("action").notNull(),
  data: jsonb("data").notNull().default({}),
  createdAt: ts("created_at").notNull().default(sql`now()`),
});
