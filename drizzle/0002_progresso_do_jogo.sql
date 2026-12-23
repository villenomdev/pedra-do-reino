DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE progress (
  id INTEGER PRIMARY KEY,
  scene_id TEXT NOT NULL,
  fama INTEGER NOT NULL,
  loucura INTEGER NOT NULL,
  fe INTEGER NOT NULL,
  culpa INTEGER NOT NULL,
  inventory TEXT NOT NULL,
  visited TEXT NOT NULL,
  completed TEXT NOT NULL,
  font_size INTEGER NOT NULL,
  choices_made INTEGER NOT NULL,
  verdict TEXT,
  updated_at INTEGER NOT NULL
);
