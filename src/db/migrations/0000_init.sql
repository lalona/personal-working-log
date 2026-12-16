CREATE TYPE "public"."email_kind" AS ENUM('magic_link', 'report', 'reminder', 'owner_decision');--> statement-breakpoint
CREATE TYPE "public"."email_language" AS ENUM('es', 'en');--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."fx_source" AS ENUM('banxico', 'manual');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('draft', 'sent', 'approved', 'changes_requested', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."revision_status" AS ENUM('sent', 'approved', 'changes_requested', 'cancelled');--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"reviewer_name" text NOT NULL,
	"reviewer_email" text NOT NULL,
	"rate_usd" numeric(10, 2) NOT NULL,
	"iva_percent" numeric(5, 2) NOT NULL,
	"email_language" "email_language" DEFAULT 'es' NOT NULL,
	"jira_base_url" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clients_rate_positive" CHECK ("clients"."rate_usd" > 0),
	CONSTRAINT "clients_iva_range" CHECK ("clients"."iva_percent" BETWEEN 0 AND 100),
	CONSTRAINT "clients_jira_base_url_format" CHECK ("clients"."jira_base_url" IS NULL OR ("clients"."jira_base_url" LIKE 'https://_%' AND "clients"."jira_base_url" NOT LIKE '%/'))
);
--> statement-breakpoint
CREATE TABLE "email_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "email_kind" NOT NULL,
	"revision_id" uuid,
	"to" text NOT NULL,
	"subject" text NOT NULL,
	"status" "email_status" NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_revision_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"time_entry_id" uuid,
	"work_date" date NOT NULL,
	"minutes" integer NOT NULL,
	"description" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "report_revision_items_revision_id_position_unique" UNIQUE("revision_id","position"),
	CONSTRAINT "report_revision_items_minutes_quarter" CHECK ("report_revision_items"."minutes" >= 15 AND "report_revision_items"."minutes" % 15 = 0)
);
--> statement-breakpoint
CREATE TABLE "report_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"token" text NOT NULL,
	"client_name" text NOT NULL,
	"reviewer_name" text NOT NULL,
	"reviewer_email" text NOT NULL,
	"email_language" "email_language" NOT NULL,
	"jira_base_url" text,
	"rate_usd" numeric(10, 2) NOT NULL,
	"iva_percent" numeric(5, 2) NOT NULL,
	"fx_rate" numeric(10, 4) NOT NULL,
	"fx_date" date NOT NULL,
	"fx_source" "fx_source" NOT NULL,
	"total_minutes" integer NOT NULL,
	"subtotal_usd" numeric(12, 2) NOT NULL,
	"subtotal_mxn" numeric(14, 2) NOT NULL,
	"iva_mxn" numeric(14, 2) NOT NULL,
	"total_mxn" numeric(14, 2) NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"status" "revision_status" DEFAULT 'sent' NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"email_sent_ok" boolean DEFAULT false NOT NULL,
	"first_opened_at" timestamp with time zone,
	"reminders_sent" integer DEFAULT 0 NOT NULL,
	"last_reminder_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	"decision_by_name" text,
	"decision_comment" text,
	"decision_ip" text,
	"decision_user_agent" text,
	CONSTRAINT "report_revisions_token_unique" UNIQUE("token"),
	CONSTRAINT "report_revisions_report_id_revision_unique" UNIQUE("report_id","revision"),
	CONSTRAINT "report_revisions_revision_positive" CHECK ("report_revisions"."revision" >= 1),
	CONSTRAINT "report_revisions_rate_positive" CHECK ("report_revisions"."rate_usd" > 0),
	CONSTRAINT "report_revisions_iva_range" CHECK ("report_revisions"."iva_percent" BETWEEN 0 AND 100),
	CONSTRAINT "report_revisions_fx_positive" CHECK ("report_revisions"."fx_rate" > 0),
	CONSTRAINT "report_revisions_total_minutes_positive" CHECK ("report_revisions"."total_minutes" > 0),
	CONSTRAINT "report_revisions_period_order" CHECK ("report_revisions"."period_end" >= "report_revisions"."period_start"),
	CONSTRAINT "report_revisions_reminders_non_negative" CHECK ("report_revisions"."reminders_sent" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"status" "report_status" DEFAULT 'draft' NOT NULL,
	"current_revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_current_revision_non_negative" CHECK ("reports"."current_revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"owner_name" text DEFAULT '' NOT NULL,
	"default_iva_percent" numeric(5, 2) DEFAULT '16.00' NOT NULL,
	"reminder_after_days" integer DEFAULT 3 NOT NULL,
	"timezone" text DEFAULT 'America/Denver' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1),
	CONSTRAINT "settings_default_iva_range" CHECK ("settings"."default_iva_percent" BETWEEN 0 AND 100),
	CONSTRAINT "settings_reminder_days_positive" CHECK ("settings"."reminder_after_days" >= 1)
);
--> statement-breakpoint
CREATE TABLE "time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"minutes" integer NOT NULL,
	"start_time" time,
	"end_time" time,
	"description" text NOT NULL,
	"report_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "time_entries_minutes_quarter" CHECK ("time_entries"."minutes" >= 15 AND "time_entries"."minutes" % 15 = 0),
	CONSTRAINT "time_entries_description_not_blank" CHECK ("time_entries"."description" ~ '[^[:space:]]'),
	CONSTRAINT "time_entries_start_end_pair" CHECK (("time_entries"."start_time" IS NULL AND "time_entries"."end_time" IS NULL) OR ("time_entries"."start_time" IS NOT NULL AND "time_entries"."end_time" IS NOT NULL AND "time_entries"."end_time" > "time_entries"."start_time"))
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_log" ADD CONSTRAINT "email_log_revision_id_report_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."report_revisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revision_items" ADD CONSTRAINT "report_revision_items_revision_id_report_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."report_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revision_items" ADD CONSTRAINT "report_revision_items_time_entry_id_time_entries_id_fk" FOREIGN KEY ("time_entry_id") REFERENCES "public"."time_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revisions" ADD CONSTRAINT "report_revisions_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_log_revision_id_idx" ON "email_log" USING btree ("revision_id");--> statement-breakpoint
CREATE INDEX "report_revision_items_time_entry_id_idx" ON "report_revision_items" USING btree ("time_entry_id");--> statement-breakpoint
CREATE INDEX "reports_client_id_idx" ON "reports" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "reports_status_idx" ON "reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "time_entries_client_id_work_date_idx" ON "time_entries" USING btree ("client_id","work_date");--> statement-breakpoint
CREATE INDEX "time_entries_report_id_idx" ON "time_entries" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");