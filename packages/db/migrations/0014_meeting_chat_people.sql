ALTER TABLE "conversation_members" ADD COLUMN "in_call_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversation_members" ADD COLUMN "removed_from_call_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "first_message_at" timestamp with time zone;