import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Progresso separado por pessoa: uma linha por jogador (owner_key é a
// identidade verificada de quem joga), mais a linha antiga
// 'legado-compartilhado', guardada como opção de continuar sem ser
// apagada nem sobrescrita — ao continuar dela, o jogo copia o estado
// para o slot da pessoa. Cada linha guarda cena, medidores, inventário,
// lugares visitados, folhetos concluídos, personagem criado e fonte.
export const progress = sqliteTable("progress", {
  id: integer("id").primaryKey(),
  ownerKey: text("owner_key").notNull().default("legado-compartilhado"),
  playerName: text("player_name").notNull().default(""),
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
  // Personagem criado pelo jogador (nova direção: Quaderna vira NPC).
  // Progresso antigo sem personagem fica com os campos vazios e pode
  // continuar; a criação vale para jogo novo ou para dar identidade ao
  // progresso existente sem apagar nada.
  heroName: text("hero_name").notNull().default(""),
  heroClass: text("hero_class").notNull().default(""),
  heroAppearance: text("hero_appearance").notNull().default(""),
  heroOrigin: text("hero_origin").notNull().default(""),
  heroCreated: integer("hero_created").notNull().default(0),
  // Postura diante do relato de Quaderna: acreditar, investigar, ajudar
  // ou desmascarar (vazio até a primeira conversa na Cadeia).
  quadernaStance: text("quaderna_stance").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [uniqueIndex("progress_owner_key_unique").on(table.ownerKey)]);
