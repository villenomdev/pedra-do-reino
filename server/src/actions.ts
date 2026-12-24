import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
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
  heroName: z.string().trim().max(40),
  heroClass: z.enum(["", "cangaceiro", "cantador", "beato", "decifrador"]),
  heroAppearance: z.enum(["", "couro", "encarnado", "azul", "burel"]),
  heroOrigin: z.enum(["", "taperoa", "fazenda", "romaria", "recife", "belmonte"]),
  heroCreated: z.boolean(),
  quadernaStance: z.enum(["", "acreditar", "investigar", "ajudar", "desmascarar"]),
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
  heroName: "",
  heroClass: "",
  heroAppearance: "",
  heroOrigin: "",
  heroCreated: false,
  quadernaStance: "",
};

function parseList<T>(raw: string, fallback: T[]): T[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? (value as T[]) : fallback;
  } catch {
    return fallback;
  }
}

// Progresso separado por pessoa. A chave do slot vem sempre da
// identidade verificada de quem chama (ctx.viewer), nunca de argumento
// do cliente: conexão compartilhada usa o museId dela, o dono usa o
// próprio usuário, e quem a Muse do dono atende em nome de uma conexão
// grava no slot dessa conexão. A linha antiga, de quando o progresso
// era único e compartilhado, fica guardada em LEGACY_KEY como opção de
// continuar: ela nunca é salva por cima nem apagada — continuar dela
// copia o estado para o slot da pessoa.
const LEGACY_KEY = "legado-compartilhado";

function playerSlot(ctx: Ctx): {
  key: string; name: string; isOwner: boolean; verified: boolean; canSeeLegacy: boolean;
} {
  const viewer = ctx.viewer;
  if (viewer?.source === "peer") {
    return { key: `pessoa:${viewer.museId}`, name: viewer.name ?? "", isOwner: false, verified: true, canSeeLegacy: true };
  }
  if (viewer?.source === "local") {
    if (viewer.onBehalfOf) {
      return { key: `pessoa:${viewer.onBehalfOf.museId}`, name: viewer.onBehalfOf.name ?? "", isOwner: false, verified: true, canSeeLegacy: true };
    }
    if (viewer.isOwner) {
      return { key: `pessoa:${viewer.ownerUserId}`, name: "", isOwner: true, verified: true, canSeeLegacy: true };
    }
    return { key: `pessoa:${viewer.userId}`, name: "", isOwner: false, verified: true, canSeeLegacy: false };
  }
  if (viewer?.source === "cloudflare" && viewer.isOwner) {
    return { key: `dono:${viewer.shareId}`, name: "", isOwner: true, verified: true, canSeeLegacy: true };
  }
  // Sem identidade verificada (link público, visitante ou chamada sem
  // viewer): nenhum slot compartilhado — não lê o guardado e não grava.
  return { key: "sem-identidade", name: "", isOwner: false, verified: false, canSeeLegacy: false };
}

function requireVerifiedPlayer(ctx: Ctx) {
  const slot = playerSlot(ctx);
  if (!slot.verified) {
    throw new Error("Entre com a sua conta para salvar o seu progresso.");
  }
  return slot;
}

type ProgressRow = typeof schema.progress.$inferSelect;

function rowToProgress(row: ProgressRow): ProgressState {
  return {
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
    heroName: row.heroName ?? "",
    heroClass: (["cangaceiro", "cantador", "beato", "decifrador"].includes(row.heroClass)
      ? row.heroClass : "") as ProgressState["heroClass"],
    heroAppearance: (["couro", "encarnado", "azul", "burel"].includes(row.heroAppearance)
      ? row.heroAppearance : "") as ProgressState["heroAppearance"],
    heroOrigin: (["taperoa", "fazenda", "romaria", "recife", "belmonte"].includes(row.heroOrigin)
      ? row.heroOrigin : "") as ProgressState["heroOrigin"],
    heroCreated: row.heroCreated === 1,
    quadernaStance: (["acreditar", "investigar", "ajudar", "desmascarar"].includes(row.quadernaStance)
      ? row.quadernaStance : "") as ProgressState["quadernaStance"],
  };
}

async function loadSlot(ctx: Ctx, key: string): Promise<ProgressRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.progress)
    .where(eq(schema.progress.ownerKey, key))
    .limit(1);
  return rows[0] ?? null;
}

export const Actions = {
  getProgress: defineAction({
    description:
      "Carrega o progresso de quem está jogando (slot próprio, separado por pessoa) e, se existir, o progresso antigo compartilhado guardado como opção de continuar, sem apagá-lo.",
    request: z.object({}),
    response: z.object({
      progress: progressShape,
      hasSave: z.boolean(),
      updatedAt: z.string().nullable(),
      playerName: z.string(),
      isOwner: z.boolean(),
      legacy: z
        .object({
          progress: progressShape,
          hasSave: z.boolean(),
          updatedAt: z.string().nullable(),
        })
        .nullable(),
    }),
    async handler(ctx) {
      const slot = playerSlot(ctx);
      const own = slot.verified ? await loadSlot(ctx, slot.key) : null;
      const legacyRow = slot.canSeeLegacy ? await loadSlot(ctx, LEGACY_KEY) : null;
      return {
        progress: own ? rowToProgress(own) : INITIAL,
        hasSave: own !== null,
        updatedAt: own ? own.updatedAt.toISOString() : null,
        playerName: slot.name || own?.playerName || "",
        isOwner: slot.isOwner,
        legacy: legacyRow
          ? {
              progress: rowToProgress(legacyRow),
              hasSave: true,
              updatedAt: legacyRow.updatedAt.toISOString(),
            }
          : null,
      };
    },
  }),

  saveProgress: defineAction({
    description:
      "Salva automaticamente o progresso de quem está jogando no slot próprio da pessoa, sem tocar no progresso do outro jogador nem no antigo compartilhado guardado.",
    request: progressShape,
    response: z.object({ ok: z.boolean(), updatedAt: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const slot = requireVerifiedPlayer(ctx);
      const now = new Date();
      const values = {
        ownerKey: slot.key,
        playerName: slot.name,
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
        heroName: args.heroName,
        heroClass: args.heroClass,
        heroAppearance: args.heroAppearance,
        heroOrigin: args.heroOrigin,
        heroCreated: args.heroCreated ? 1 : 0,
        quadernaStance: args.quadernaStance,
        updatedAt: now,
      };
      await db
        .insert(schema.progress)
        .values(values)
        .onConflictDoUpdate({ target: schema.progress.ownerKey, set: values });
      ctx.invalidateQueries();
      return { ok: true, updatedAt: now.toISOString() };
    },
  }),

  resetProgress: defineAction({
    description:
      "Apaga só o progresso de quem está jogando e recomeça do início, mantendo o tamanho de fonte e sem tocar no progresso do outro jogador nem no antigo compartilhado guardado.",
    request: z.object({ fontSize: z.number().int().min(16).max(30) }),
    response: z.object({ progress: progressShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const slot = requireVerifiedPlayer(ctx);
      await db.delete(schema.progress).where(eq(schema.progress.ownerKey, slot.key));
      ctx.invalidateQueries();
      return { progress: { ...INITIAL, fontSize: args.fontSize } };
    },
  }),
} satisfies ActionsModule;
