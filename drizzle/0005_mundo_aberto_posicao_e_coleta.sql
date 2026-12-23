ALTER TABLE progress ADD COLUMN mode text NOT NULL DEFAULT 'vn';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN world_x integer NOT NULL DEFAULT 480;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN world_y integer NOT NULL DEFAULT 840;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN mounted integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN day_minutes integer NOT NULL DEFAULT 480;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN collected text NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN talked text NOT NULL DEFAULT '[]';
