ALTER TABLE progress ADD COLUMN dialogue_step INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN history TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN text_speed INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN reduce_motion INTEGER NOT NULL DEFAULT 0;
