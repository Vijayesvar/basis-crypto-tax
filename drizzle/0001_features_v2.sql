ALTER TYPE "public"."source_kind" ADD VALUE 'bitcoin_address';--> statement-breakpoint
ALTER TYPE "public"."source_kind" ADD VALUE 'csv_exchange';--> statement-breakpoint
CREATE TABLE "broker_forms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_id" uuid,
	"broker" text NOT NULL,
	"lines" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "format" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "client_secret_hash" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "client_name" text;--> statement-breakpoint
ALTER TABLE "broker_forms" ADD CONSTRAINT "broker_forms_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broker_forms" ADD CONSTRAINT "broker_forms_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bf_ws_idx" ON "broker_forms" USING btree ("workspace_id");