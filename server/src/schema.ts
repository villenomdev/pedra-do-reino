import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Single-player game progress: one row (id = 1) holding the current scene,
// the four meters, inventory, visited places, completed folhetos and the
// reader's preferred font size, so the game resumes where it stopped.
export const progress = sqliteTable("progress", {
  id: integer("id").primaryKey(),
  sceneId: text("scene_id").notNull(),
  fama: integer("fama").notNull(),
  loucura: integer("loucura").notNull(),
  fe: integer("fe").notNull(),
  culpa: integer("culpa").notNull(),
  inventory: text("inventory").notNull(),
  visited: text("visited").notNull(),
  completed: text("completed").notNull(),
  fontSize: integer("font_size").notNull(),
  choicesMade: integer("choices_made").notNull(),
  verdict: text("verdict"),
  dialogueStep: integer("dialogue_step").notNull().default(0),
  history: text("history").notNull().default("[]"),
  textSpeed: integer("text_speed").notNull().default(1),
  reduceMotion: integer("reduce_motion").notNull().default(0),
  pending: text("pending"),
  mode: text("mode").notNull().default("vn"),
  worldX: integer("world_x").notNull().default(480),
  worldY: integer("world_y").notNull().default(840),
  mounted: integer("mounted").notNull().default(0),
  dayMinutes: integer("day_minutes").notNull().default(480),
  collected: text("collected").notNull().default("[]"),
  talked: text("talked").notNull().default("[]"),
  // RPG de ação (estilo Exiled Kingdoms): nível, experiência, ouro,
  // vida, mana, poções e inimigos já derrotados.
  level: integer("level").notNull().default(1),
  xp: integer("xp").notNull().default(0),
  gold: integer("gold").notNull().default(25),
  hp: integer("hp").notNull().default(72),
  mana: integer("mana").notNull().default(40),
  potions: integer("potions").notNull().default(2),
  defeated: text("defeated").notNull().default("[]"),
  // Células do mapa já exploradas (minimapa com névoa, estilo Diablo).
  explored: text("explored").notNull().default("[]"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
