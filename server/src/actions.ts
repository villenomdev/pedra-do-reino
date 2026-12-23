import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

const progressShape = z.object({
  sceneId: z.string().min(1).max(80),
  fama: z.number().int().min(0).max(30),
  loucura: z.number().int().min(0).max(30),
  fe: z.number().int().min(0).max(30),
  culpa: z.number().int().min(0).max(30),
  inventory: z.array(z.string().min(1).max(60)).max(20),
  visited: z.array(z.string().min(1).max(60)).max(20),
  completed: z.array(z.number().int().min(1).max(85)).max(85),
  fontSize: z.number().int().min(16).max(30),
  choicesMade: z.number().int().min(0).max(10000),
  verdict: z.string().max(60).nullable(),
  dialogueStep: z.number().int().min(0).max(50),
  history: z
    .array(z.object({ speaker: z.string().max(60), text: z.string().max(2000) }))
    .max(300),
  textSpeed: z.number().int().min(0).max(2),
  reduceMotion: z.boolean(),
  pending: z
    .object({
      text: z.string().max(2000),
      effects: z.object({
        fama: z.number().int().optional(),
        loucura: z.number().int().optional(),
        fe: z.number().int().optional(),
        culpa: z.number().int().optional(),
      }),
      gain: z.string().max(60).nullable(),
      next: z.string().min(1).max(80),
      choiceLabel: z.string().max(200),
    })
    .nullable(),
  mode: z.enum(["vn", "world"]),
  worldX: z.number().int().min(0).max(2000),
  worldY: z.number().int().min(0).max(2000),
  mounted: z.boolean(),
  dayMinutes: z.number().int().min(0).max(1439),
  collected: z.array(z.string().min(1).max(60)).max(40),
  talked: z.array(z.string().min(1).max(60)).max(40),
  level: z.number().int().min(1).max(30),
  xp: z.number().int().min(0).max(100000),
  gold: z.number().int().min(0).max(1000000),
  hp: z.number().int().min(0).max(2000),
  mana: z.number().int().min(0).max(2000),
  potions: z.number().int().min(0).max(99),
  defeated: z.array(z.string().min(1).max(60)).max(200),
  explored: z.array(z.number().int().min(0).max(10000)).max(600),
});

type ProgressState = z.infer<typeof progressShape>;

const INITIAL: ProgressState = {
  sceneId: "inicio",
  fama: 2,
  loucura: 2,
  fe: 2,
  culpa: 2,
  inventory: [],
  visited: [],
  completed: [],
  fontSize: 20,
  choicesMade: 0,
  verdict: null,
  dialogueStep: 0,
  history: [],
  textSpeed: 1,
  reduceMotion: false,
  pending: null,
  mode: "vn",
  worldX: 480,
  worldY: 840,
  mounted: false,
  dayMinutes: 480,
  collected: [],
  talked: [],
  level: 1,
  xp: 0,
  gold: 25,
  hp: 72,
  mana: 40,
  potions: 2,
  defeated: [],
  explored: [],
};

function parseList<T>(raw: string, fallback: T[]): T[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? (value as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export const Actions = {
  getProgress: defineAction({
    description:
      "Carrega o progresso salvo do jogo (cena, medidores, inventário, lugares visitados, folhetos concluídos e tamanho da fonte), ou o estado inicial se ainda não houver partida.",
    request: z.object({}),
    response: z.object({
      progress: progressShape,
      hasSave: z.boolean(),
      updatedAt: z.string().nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.progress)
        .where(eq(schema.progress.id, 1))
        .limit(1);
      const row = rows[0];
      if (!row) {
        return { progress: INITIAL, hasSave: false, updatedAt: null };
      }
      return {
        progress: {
          sceneId: row.sceneId,
          fama: row.fama,
          loucura: row.loucura,
          fe: row.fe,
          culpa: row.culpa,
          inventory: parseList<string>(row.inventory, []),
          visited: parseList<string>(row.visited, []),
          completed: parseList<number>(row.completed, []),
          fontSize: row.fontSize,
          choicesMade: row.choicesMade,
          verdict: row.verdict,
          dialogueStep: row.dialogueStep,
          history: parseList<{ speaker: string; text: string }>(row.history, []),
          textSpeed: row.textSpeed,
          reduceMotion: row.reduceMotion === 1,
          pending: row.pending
            ? (JSON.parse(row.pending) as ProgressState["pending"])
            : null,
          mode: row.mode === "world" ? ("world" as const) : ("vn" as const),
          worldX: row.worldX,
          worldY: row.worldY,
          mounted: row.mounted === 1,
          dayMinutes: ((Math.floor(row.dayMinutes) % 1440) + 1440) % 1440,
          collected: parseList<string>(row.collected, []),
          talked: parseList<string>(row.talked, []),
          level: row.level,
          xp: row.xp,
          gold: row.gold,
          hp: row.hp,
          mana: row.mana,
          potions: row.potions,
          defeated: parseList<string>(row.defeated, []),
          explored: parseList<number>(row.explored, []),
        },
        hasSave: true,
        updatedAt: row.updatedAt.toISOString(),
      };
    },
  }),

  saveProgress: defineAction({
    description:
      "Salva automaticamente o progresso do jogo após cada escolha, para continuar depois de onde parou.",
    request: progressShape,
    response: z.object({ ok: z.boolean(), updatedAt: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const values = {
        id: 1,
        sceneId: args.sceneId,
        fama: args.fama,
        loucura: args.loucura,
        fe: args.fe,
        culpa: args.culpa,
        inventory: JSON.stringify(args.inventory),
        visited: JSON.stringify(args.visited),
        completed: JSON.stringify(args.completed),
        fontSize: args.fontSize,
        choicesMade: args.choicesMade,
        verdict: args.verdict,
        dialogueStep: args.dialogueStep,
        history: JSON.stringify(args.history),
        textSpeed: args.textSpeed,
        reduceMotion: args.reduceMotion ? 1 : 0,
        pending: args.pending ? JSON.stringify(args.pending) : null,
        mode: args.mode,
        worldX: args.worldX,
        worldY: args.worldY,
        mounted: args.mounted ? 1 : 0,
        dayMinutes: args.dayMinutes,
        collected: JSON.stringify(args.collected),
        talked: JSON.stringify(args.talked),
        level: args.level,
        xp: args.xp,
        gold: args.gold,
        hp: args.hp,
        mana: args.mana,
        potions: args.potions,
        defeated: JSON.stringify(args.defeated),
        explored: JSON.stringify(args.explored),
        updatedAt: now,
      };
      await db
        .insert(schema.progress)
        .values(values)
        .onConflictDoUpdate({ target: schema.progress.id, set: values });
      ctx.invalidateQueries();
      return { ok: true, updatedAt: now.toISOString() };
    },
  }),

  resetProgress: defineAction({
    description:
      "Apaga o progresso salvo e recomeça o jogo do início, mantendo o tamanho de fonte escolhido.",
    request: z.object({ fontSize: z.number().int().min(16).max(30) }),
    response: z.object({ progress: progressShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.progress).where(eq(schema.progress.id, 1));
      ctx.invalidateQueries();
      return { progress: { ...INITIAL, fontSize: args.fontSize } };
    },
  }),
} satisfies ActionsModule;
