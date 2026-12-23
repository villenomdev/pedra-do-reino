ALTER TABLE progress ADD COLUMN level INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN gold INTEGER NOT NULL DEFAULT 25;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN hp INTEGER NOT NULL DEFAULT 72;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN mana INTEGER NOT NULL DEFAULT 40;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN potions INTEGER NOT NULL DEFAULT 2;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN defeated TEXT NOT NULL DEFAULT '[]';
