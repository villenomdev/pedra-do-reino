ALTER TABLE progress ADD COLUMN hero_name text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN hero_class text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN hero_appearance text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN hero_origin text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN hero_created integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN quaderna_stance text NOT NULL DEFAULT '';
