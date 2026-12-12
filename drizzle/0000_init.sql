CREATE TYPE "public"."actor" AS ENUM('system', 'user');--> statement-breakpoint
CREATE TYPE "public"."category" AS ENUM('self_transfer', 'buy', 'sell', 'swap', 'wrap', 'bridge', 'lp_deposit', 'lp_withdrawal', 'stake_deposit', 'stake_withdrawal', 'income_airdrop', 'income_staking', 'income_other', 'payment_sent', 'gift_sent', 'gift_received', 'fee_only', 'spam', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."classification_source" AS ENUM('rule', 'llm', 'user');--> statement-breakpoint
CREATE TYPE "public"."direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."income_type" AS ENUM('airdrop', 'staking', 'reward', 'other');--> statement-breakpoint
CREATE TYPE "public"."lot_origin" AS ENUM('purchase', 'swap', 'income', 'transfer_in', 'unknown_basis', 'wrap');--> statement-breakpoint
CREATE TYPE "public"."question_kind" AS ENUM('outbound_unknown', 'inbound_unknown', 'missing_basis', 'missing_price', 'classification_check');--> statement-breakpoint
CREATE TYPE "public"."source_kind" AS ENUM('evm_address', 'solana_address', 'csv_generic', 'csv_coinbase');--> statement-breakpoint
CREATE TYPE "public"."tax_event_kind" AS ENUM('disposal', 'income');--> statement-breakpoint
CREATE TYPE "public"."term" AS ENUM('short', 'long');--> statement-breakpoint
CREATE TYPE "public"."workspace_status" AS ENUM('created', 'fetching', 'normalizing', 'pricing', 'classifying', 'awaiting_answers', 'computing', 'ready_for_review', 'approved', 'error');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor" "actor" NOT NULL,
	"action" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"category" "category" NOT NULL,
	"source" "classification_source" NOT NULL,
	"rule_id" text,
	"model" text,
	"confidence" numeric(5, 4) NOT NULL,
	"rationale" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"provisional" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_info_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "llm_cache" (
	"pattern_key" text PRIMARY KEY NOT NULL,
	"result" jsonb NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"engine_id" text NOT NULL,
	"source_id" uuid NOT NULL,
	"asset_key" text NOT NULL,
	"acquired_at" timestamp with time zone NOT NULL,
	"amount" numeric(78, 30) NOT NULL,
	"remaining" numeric(78, 30) NOT NULL,
	"cost_basis_usd" numeric(78, 30) NOT NULL,
	"origin" "lot_origin" NOT NULL,
	"origin_transaction_id" uuid,
	"parent_lot_id" text
);
--> statement-breakpoint
CREATE TABLE "movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"seq" integer DEFAULT 0 NOT NULL,
	"direction" "direction" NOT NULL,
	"asset_key" text NOT NULL,
	"symbol" text NOT NULL,
	"decimals" integer NOT NULL,
	"amount" numeric(78, 30) NOT NULL,
	"counterparty" text,
	"price_usd" numeric(78, 30),
	"value_usd" numeric(78, 30),
	"price_source" text
);
--> statement-breakpoint
CREATE TABLE "price_cache" (
	"asset_key" text NOT NULL,
	"hour_bucket" timestamp with time zone NOT NULL,
	"price_usd" numeric(78, 30),
	"source" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_cache_asset_key_hour_bucket_pk" PRIMARY KEY("asset_key","hour_bucket")
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"transaction_id" uuid,
	"kind" "question_kind" NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"answer" jsonb,
	"answered_at" timestamp with time zone,
	"priority" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raw_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"chain" text NOT NULL,
	"tx_hash" text NOT NULL,
	"timestamp" timestamp with time zone NOT NULL,
	"payload_kind" text NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" "source_kind" NOT NULL,
	"chain" text,
	"address" text,
	"label" text NOT NULL,
	"fetch_cursor" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"fetch_done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"report_version" integer NOT NULL,
	"kind" "tax_event_kind" NOT NULL,
	"source_id" uuid NOT NULL,
	"asset_key" text NOT NULL,
	"symbol" text NOT NULL,
	"amount" numeric(78, 30) NOT NULL,
	"acquired_at" timestamp with time zone,
	"disposed_at" timestamp with time zone,
	"proceeds_usd" numeric(78, 30),
	"cost_basis_usd" numeric(78, 30),
	"gain_usd" numeric(78, 30),
	"term" "term",
	"lot_id" text,
	"basis_unknown" boolean DEFAULT false NOT NULL,
	"is_fee" boolean DEFAULT false NOT NULL,
	"received_at" timestamp with time zone,
	"value_usd" numeric(78, 30),
	"income_type" "income_type"
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"chain" text NOT NULL,
	"tx_hash" text NOT NULL,
	"timestamp" timestamp with time zone NOT NULL,
	"from_address" text,
	"to_address" text,
	"method_sig" text,
	"method_name" text,
	"contract_name" text,
	"fee_asset" text,
	"fee_symbol" text,
	"fee_amount" numeric(78, 30),
	"fee_value_usd" numeric(78, 30),
	"fee_paid_by_source_id" uuid,
	"is_spam" boolean DEFAULT false NOT NULL,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "waitlist" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"segment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"secret_hash" text NOT NULL,
	"tax_year" integer NOT NULL,
	"status" "workspace_status" DEFAULT 'created' NOT NULL,
	"progress" jsonb DEFAULT '{"stage":"created","done":0,"total":0,"message":""}'::jsonb NOT NULL,
	"settings" jsonb NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"report_version" integer DEFAULT 0 NOT NULL,
	"report" jsonb,
	"last_error" text,
	"lease_until" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"approved_report_version" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classifications" ADD CONSTRAINT "classifications_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_transactions" ADD CONSTRAINT "raw_transactions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_transactions" ADD CONSTRAINT "raw_transactions_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_events" ADD CONSTRAINT "tax_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "class_tx_version" ON "classifications" USING btree ("transaction_id","version");--> statement-breakpoint
CREATE INDEX "lots_ws_idx" ON "lots" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "mov_tx_idx" ON "movements" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "mov_ws_idx" ON "movements" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "q_ws_idx" ON "questions" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "raw_unique" ON "raw_transactions" USING btree ("source_id","tx_hash","payload_kind");--> statement-breakpoint
CREATE INDEX "raw_ws_idx" ON "raw_transactions" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "sources_ws_idx" ON "sources" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "te_ws_ver_idx" ON "tax_events" USING btree ("workspace_id","report_version");--> statement-breakpoint
CREATE UNIQUE INDEX "tx_unique" ON "transactions" USING btree ("workspace_id","chain","tx_hash");--> statement-breakpoint
CREATE INDEX "tx_ws_ts_idx" ON "transactions" USING btree ("workspace_id","timestamp");