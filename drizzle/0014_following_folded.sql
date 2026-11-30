ALTER TABLE account_personal ADD COLUMN following INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE account_personal ADD COLUMN folded INTEGER NOT NULL DEFAULT 0;
