ALTER TABLE progress ADD COLUMN owner_key text NOT NULL DEFAULT 'legado-compartilhado';
--> statement-breakpoint
ALTER TABLE progress ADD COLUMN player_name text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX progress_owner_key_unique ON progress (owner_key);
