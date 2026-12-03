CREATE TABLE "auth_refresh_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"family_id" text NOT NULL,
	"user_id" text NOT NULL,
	"claims" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"family_expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "auth_revoked_token_families" (
	"family_id" text PRIMARY KEY NOT NULL,
	"revoked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competitions" ADD COLUMN "created_by_id" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
CREATE INDEX "auth_refresh_tokens_family_idx" ON "auth_refresh_tokens" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "auth_refresh_tokens_user_idx" ON "auth_refresh_tokens" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competitions_deadline_idx" ON "competitions" USING btree ("deadline");--> statement-breakpoint
CREATE INDEX "competitions_category_idx" ON "competitions" USING btree ("category");--> statement-breakpoint
CREATE INDEX "invitations_sender_idx" ON "invitations" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "invitations_receiver_idx" ON "invitations" USING btree ("receiver_id");--> statement-breakpoint
CREATE INDEX "invitations_competition_idx" ON "invitations" USING btree ("competition_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_pending_unique_idx" ON "invitations" USING btree ("sender_id","receiver_id","competition_id") WHERE "invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "peer_reviews_reviewee_idx" ON "peer_reviews" USING btree ("reviewee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "peer_reviews_unique_idx" ON "peer_reviews" USING btree ("reviewer_id","reviewee_id","competition_id");