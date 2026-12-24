// Personagem criado pelo jogador — nova direção do jogo: quem joga é um
// personagem novo do sertão, e Quaderna vira o NPC central da Cadeia de
// Taperoá, contando o relato e pregando o Quinto Império. Classes como
// nos RPGs de ação clássicos, com sotaque nordestino e armorial.

export type HeroClassId = "cangaceiro" | "cantador" | "beato" | "decifrador";
export type HeroAppearanceId = "couro" | "encarnado" | "azul" | "burel";
export type HeroOriginId = "taperoa" | "fazenda" | "romaria" | "recife" | "belmonte";
export type QuadernaStance = "acreditar" | "investigar" | "ajudar" | "desmascarar";

export type AttrKey = "forca" | "agilidade" | "vigor" | "intelecto" | "personalidade" | "fe";

export const ATTR_LABELS: Record<AttrKey, string> = {
  forca: "Força",
  agilidade: "Agilidade",
  vigor: "Vigor",
  intelecto: "Intelecto",
  personalidade: "Personalidade",
  fe: "Fé",
};
export const ATTR_NOTES: Record<AttrKey, string> = {
  forca: "dano corpo a corpo",
  agilidade: "crítico e reflexo",
  vigor: "vida máxima",
  intelecto: "mana e leitura de sinais",
  personalidade: "diálogos e fama",
  fe: "reza e proteção",
};
export const ATTR_KEYS: AttrKey[] = [
  "forca", "agilidade", "vigor", "intelecto", "personalidade", "fe",
];

export interface HeroSkill {
  // Posição nos botões de ação: 0 área, 1 cura (junto do joystick),
  // 2 investida (junto do ATACAR). A habilidade inicial da classe ocupa
  // o seu botão com nome, custo e força próprios.
  index: 0 | 1 | 2;
  name: string;
  glyph: string;
  tone: string;
  mana: number;
  cd: number;
  desc: string;
  // Multiplicador de dano (área/investida) ou fração de cura (reza).
  power: number;
}

export interface HeroClass {
  id: HeroClassId;
  label: string;
  desc: string;
  attrs: Record<AttrKey, number>;
  hpBonus: number;
  manaBonus: number;
  damageBonus: number;
  critBonus: number;
  startingItem: string;
  defaultAppearance: HeroAppearanceId;
  skill: HeroSkill;
}

export const HERO_CLASSES: HeroClass[] = [
  {
    id: "cangaceiro",
    label: "Cangaceiro",
    desc: "Gibão de couro, cartucheira e punhal sempre à mão. Conhece a caatinga pelo cheiro da poeira e resolve a conversa curta antes que ela vire comprida.",
    attrs: { forca: 8, agilidade: 8, vigor: 7, intelecto: 4, personalidade: 5, fe: 4 },
    hpBonus: 14, manaBonus: 0, damageBonus: 3, critBonus: 0.06,
    startingItem: "Punhal fino",
    defaultAppearance: "couro",
    skill: {
      index: 2, name: "Bote do Punhal", glyph: "➤", tone: "#8a5a1e",
      mana: 8, cd: 6, power: 1.7,
      desc: "Avança num salto curto e golpeia forte quem estiver na frente.",
    },
  },
  {
    id: "cantador",
    label: "Cantador",
    desc: "Viola nas costas e verso na ponta da língua. Na feira, na encruzilhada e no duelo de mote, a palavra dele vale mais que bala — e às vezes corta mais.",
    attrs: { forca: 5, agilidade: 7, vigor: 5, intelecto: 7, personalidade: 9, fe: 5 },
    hpBonus: 0, manaBonus: 10, damageBonus: 1, critBonus: 0.04,
    startingItem: "Viola de cantoria",
    defaultAppearance: "encarnado",
    skill: {
      index: 0, name: "Verso Cortante", glyph: "♪", tone: "#1d4e89",
      mana: 10, cd: 5, power: 1.45,
      desc: "Um verso tão afiado que fere todos os inimigos ao redor.",
    },
  },
  {
    id: "beato",
    label: "Beato",
    desc: "Burel claro, rosário gasto e passo de romeiro. Anda de capela em capela rezando pelos outros — e o sertão, em troca, costuma poupar quem reza.",
    attrs: { forca: 6, agilidade: 4, vigor: 8, intelecto: 5, personalidade: 6, fe: 9 },
    hpBonus: 18, manaBonus: 8, damageBonus: 0, critBonus: 0,
    startingItem: "Medalha de São Sebastião",
    defaultAppearance: "burel",
    skill: {
      index: 1, name: "Reza de São Sebastião", glyph: "✚", tone: "#3f5a36",
      mana: 12, cd: 11, power: 0.55,
      desc: "Reza antiga que fecha ferida e devolve o fôlego.",
    },
  },
  {
    id: "decifrador",
    label: "Decifrador",
    desc: "Lê brasão, rastro, folheto e pedra riscada como quem lê carta. Veio atrás dos sinais do Reino — e desconfia de tudo que Quaderna conta, inclusive do que é verdade.",
    attrs: { forca: 4, agilidade: 6, vigor: 5, intelecto: 9, personalidade: 6, fe: 5 },
    hpBonus: 0, manaBonus: 16, damageBonus: 1, critBonus: 0.08,
    startingItem: "Cordel do Reino",
    defaultAppearance: "azul",
    skill: {
      index: 0, name: "Decifrar o Sinal", glyph: "✦", tone: "#173f7a",
      mana: 9, cd: 5, power: 1.35,
      desc: "Lê o ponto fraco de quem cerca e fere todos ao redor.",
    },
  },
];

export function heroClass(id: string): HeroClass | null {
  return HERO_CLASSES.find((c) => c.id === id) ?? null;
}

// Habilidades genéricas dos outros botões, para quem ainda não tem classe
// (progresso antigo) e para os botões que não são o inicial da classe.
export const GENERIC_SKILLS: HeroSkill[] = [
  {
    index: 0, name: "Verso Cortante", glyph: "♪", tone: "#1d4e89",
    mana: 12, cd: 6, power: 1.25,
    desc: "Dano em área ao redor do personagem.",
  },
  {
    index: 1, name: "Reza de São Sebastião", glyph: "✚", tone: "#3f5a36",
    mana: 16, cd: 14, power: 0.38,
    desc: "Restaura parte da vida.",
  },
  {
    index: 2, name: "Investida do Cavaleiro", glyph: "➤", tone: "#8a5a1e",
    mana: 10, cd: 8, power: 1.4,
    desc: "Avança até o inimigo e golpeia forte.",
  },
];

export function skillFor(classId: string, index: 0 | 1 | 2): HeroSkill {
  const cls = heroClass(classId);
  if (cls && cls.skill.index === index) return cls.skill;
  return GENERIC_SKILLS[index] ?? GENERIC_SKILLS[0]!;
}

export interface HeroAppearance {
  id: HeroAppearanceId;
  label: string;
  desc: string;
}

export const HERO_APPEARANCES: HeroAppearance[] = [
  { id: "couro", label: "Gibão de couro escuro", desc: "Couro gasto de estrada, capuz e botas de couro." },
  { id: "encarnado", label: "Camisa encarnada", desc: "Vermelho de Cordão Encarnado, para ser visto de longe." },
  { id: "azul", label: "Roupa azul do Cordão", desc: "Azul armorial de Taperoá, chapéu de couro liso." },
  { id: "burel", label: "Burel claro de romeiro", desc: "Pano claro de promessa, chapéu de couro liso." },
];

export interface HeroOrigin {
  id: HeroOriginId;
  label: string;
  desc: string;
  attr: AttrKey;
  meter: "fama" | "loucura" | "fe" | "culpa";
  meterLabel: string;
}

export const HERO_ORIGINS: HeroOrigin[] = [
  {
    id: "taperoa", label: "Filho de Taperoá",
    desc: "Nasceu ouvindo sino, feira e folheto. Todo mundo na vila sabe seu nome — ou acha que sabe.",
    attr: "personalidade", meter: "fama", meterLabel: "Fama +1",
  },
  {
    id: "fazenda", label: "Criado em fazenda da caatinga",
    desc: "Aprendeu a ler céu, rastro e humor de onça antes de aprender a ler papel.",
    attr: "vigor", meter: "fe", meterLabel: "Fé +1",
  },
  {
    id: "romaria", label: "Romeiro de capela em capela",
    desc: "Veio pagando promessa e ficou por causa da história que ouviu na porta da Cadeia.",
    attr: "fe", meter: "fe", meterLabel: "Fé +1",
  },
  {
    id: "recife", label: "Viajante vindo do Recife",
    desc: "Trouxe livro, jornal e desconfiança da capital. O sertão ainda está decidindo o que fazer com você.",
    attr: "intelecto", meter: "loucura", meterLabel: "Loucura +1",
  },
  {
    id: "belmonte", label: "Gente de São José do Belmonte",
    desc: "Cresceu à sombra das pedras e ouvindo falar de reino enterrado. Veio ver com os próprios olhos.",
    attr: "agilidade", meter: "fama", meterLabel: "Fama +1",
  },
];

export function heroOrigin(id: string): HeroOrigin | null {
  return HERO_ORIGINS.find((o) => o.id === id) ?? null;
}

export const STANCE_LABELS: Record<QuadernaStance, string> = {
  acreditar: "Acredita no relato de Quaderna",
  investigar: "Investiga o relato de Quaderna",
  ajudar: "Ajuda Quaderna a contar e provar",
  desmascarar: "Quer desmascarar Quaderna",
};

export const NAME_SUGGESTIONS = [
  "Zé do Lajedo", "Maria do Carmo", "Tonho da Porteira", "Rita de Cássia",
  "Severino do Alto", "Ana do Açude", "Chico Pedra-Verde", "Luzia do Sertão",
  "Manoel da Viola", "Cícera das Capelas",
];
