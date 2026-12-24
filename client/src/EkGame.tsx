import { useEffect, useMemo, useRef, useState } from "react";
import type { ApiResponse } from "./api";
import type { api } from "./api";
import brasao from "./assets/brasao.png";
import flareQuaderna from "./assets/flare-quaderna.webp";
import flareCangaceiro from "./assets/flare-cangaceiro.webp";
import flareJagunco from "./assets/flare-jagunco.webp";
import flareVisagem from "./assets/flare-visagem.webp";
import flareNpcFazendeiro from "./assets/flare-npc-fazendeiro.webp";
import flareNpcVaqueiro from "./assets/flare-npc-vaqueiro.webp";
import flareNpcCantador from "./assets/flare-npc-cantador.webp";
import flareNpcJuiz from "./assets/flare-npc-juiz.webp";
import flareGround from "./assets/flare-ground.webp";
import flareObjects from "./assets/flare-objects.webp";
import flareHeroAzul from "./assets/flare-hero-azul.webp";
import flareHeroBurel from "./assets/flare-hero-burel.webp";
import heroAzulPortrait from "./assets/hero-azul.png";
import heroBurelPortrait from "./assets/hero-burel.png";
import cantadorPortrait from "./assets/cantador-neutro.png";
import fazendeiroPortrait from "./assets/fazendeiro.png";
import {
  heroClass, skillFor, type QuadernaStance,
} from "./hero";

type Progress = ApiResponse<typeof api, "getProgress">["progress"];
type MeterKey = "fama" | "loucura" | "fe" | "culpa";

export interface WorldEvent {
  effects: Partial<Record<MeterKey, number>>;
  collectedId?: string;
  talkedId?: string;
  clearDefeated?: boolean;
  gainItem?: string;
  quadernaStance?: QuadernaStance;
}

interface Props {
  progress: Progress;
  objectivePlace: string;
  objectiveTitle: string;
  // Guardado para quando o indicador da missão ganhar um novo lugar:
  // por enquanto ele saiu do HUD (os botões o sobrepunham), mas a missão
  // e o progresso continuam intactos.
  objectiveKicker: string;
  // A Estranha Cavalgada só está no mundo a partir da cena "A cavalgada
  // passa" (Folheto II); antes disso a estrada fica sem a tropa.
  cavalcadeVisible: boolean;
  paused: boolean;
  // Lado do botão principal de se mover (joystick + poção + cura);
  // o ataque e as habilidades de ataque/buff ficam no lado oposto.
  controlsSide: "left" | "right";
  onSaveWorld: (patch: Partial<Progress>) => void;
  onEvent: (event: WorldEvent) => void;
  onEnterScene: () => void;
}

// ---------------------------------------------------------------------------
// RPG de ação isométrico clássico (estilo Exiled Kingdoms / Diablo), com
// sprites pré-renderizados suaves dos assets abertos do Flare (CC-BY-SA 3.0,
// adaptados ao sertão): mapa em grade de losangos, personagens pequenos em
// 8 direções (parado/correr/atacar/apanhar/morrer), profundidade correta,
// colisão, loot no chão com raridade, furna escura com raio de luz,
// minimapa com área explorada e combate em tempo real por toque.
// ---------------------------------------------------------------------------

export const WORLD_W = 1600;
export const WORLD_H = 1200;
const TILE = 64;

export const WORLD_PLACES: Record<string, { x: number; y: number; label: string }> = {
  inquerito: { x: 240, y: 980, label: "Cadeia de Taperoá" },
  vila: { x: 500, y: 780, label: "Taperoá" },
  estrada: { x: 850, y: 570, label: "Estrada para Estaca-Zero" },
  fazenda: { x: 1160, y: 390, label: "Fazenda Onça Malhada" },
  pedra: { x: 1390, y: 210, label: "Pedra do Reino" },
  furna: { x: 1175, y: 125, label: "Furna escura" },
};
const VILA = { x: 500, y: 780, label: "Taperoá" };

const PATH: [number, number][] = [
  [240, 980], [380, 880], [500, 780], [660, 680], [850, 570],
  [1000, 480], [1160, 390], [1280, 300], [1390, 210],
];

function distToPath(x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i < PATH.length - 1; i++) {
    const a = PATH[i] ?? [0, 0];
    const b = PATH[i + 1] ?? [0, 0];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy)));
  }
  return best;
}

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const hash2 = (x: number, y: number) => {
  let n = Math.imul(Math.round(x * 10) | 0, 374761393) + Math.imul(Math.round(y * 10) | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

// ---------------------------------------------------------------------------
// A Estranha Cavalgada na estrada de Taperoá para a Vila de Estaca-Zero,
// como Quaderna a conta: véspera de Pentecostes, perto do meio-dia, sol
// sertanejo fazendo o metal brilhar e poeira na tropa inteira. Na frente,
// o primeiro matinador a cavalo com a bandeira de ouro e preto, o segundo
// matinador a pé com a travessa de gaviões e carcarás e Frei Simão de
// burel branco com o estandarte de goles; atrás, os cavaleiros de couro
// castanho e os carros de jaula com as onças e os pavões. Cada figura pode
// ser examinada de perto; a descrição segue a lista de aparências, sem
// inventar roupa para quem a lista não descreve. A tropa inteira só entra
// no mundo na cena "A cavalgada passa" (Folheto II), via cavalcadeVisible;
// antes disso a estrada fica normal, só com o rastro e a notícia dela.
// ---------------------------------------------------------------------------
interface CavalcadeSpot {
  id: string; name: string; label: string; x: number; y: number;
  first: string; again: string;
  effects: Partial<Record<MeterKey, number>>; effectLabel: string;
}
const CAVALCADE_SPOTS: CavalcadeSpot[] = [
  {
    id: "cavalgada-matinador-1", name: "Primeiro matinador", x: 1025, y: 462,
    label: "o primeiro matinador e sua bandeira",
    first: "À frente de tudo, a cavalo, o primeiro matinador ergue a bandeira partida em dois campos: à direita, campo de ouro com três onças vermelhas; ao outro lado, campo preto semeado de contra-arminhos de prata. O metal e o pano brilham no sol do meio-dia. Foi esse desenho que Taparica copiou depois para os folhetos de Quaderna.",
    again: "Três onças vermelhas sobre ouro de um lado; contra-arminhos de prata sobre preto do outro. Bandeira de quem entende de brasão — ou de quem quer que o sertão inteiro entenda.",
    effects: { fama: 1 }, effectLabel: "Fama +1 · +8 XP",
  },
  {
    id: "cavalgada-matinador-2", name: "Segundo matinador", x: 972, y: 494,
    label: "o segundo matinador e a travessa de aves",
    first: "Logo atrás, a pé, o segundo matinador carrega um varapau pesado com uma travessa mais curta no topo. A travessa vem coberta de gaviões e carcarás amarrados pelos pés a argolas pregadas na madeira. As aves mexem a cabeça, donas de si, como estandarte vivo da tropa.",
    again: "Gaviões e carcarás presos pelos pés às argolas da travessa. Taparica talhou essa imagem depois em casca de cajá, para ilustrar o folheto.",
    effects: { loucura: 1 }, effectLabel: "Loucura +1 · +8 XP",
  },
  {
    id: "cavalgada-frei-simao", name: "Frei Simão, monge-cavaleiro", x: 920, y: 525,
    label: "Frei Simão e o estandarte de goles",
    first: "Terceiro do grupo da frente, a cavalo, Frei Simão — monge-cavaleiro, frade-cangaceiro — veste burel branco com um grande Coração-de-Jesus sangrento e flamejante bordado em seda vermelha no peito. Sem chapéu de couro, traz por cima do hábito o cinturão sertanejo com cartucheira e correias cheias de balas, o mosquetão às costas em correia atravessada no peito e, sob o hábito erguido para montar, calças-perneiras, esporas e sapatões como os outros cavaleiros. A lança de marmeleiro, fincada no cepo da sela, sustenta o estandarte mais alto que largo: campo de goles com peças de ouro, chamas nos quatro cantos, sol de dezesseis raios de centro vazio em anel ao redor de uma pomba em voo e, abaixo, coroa real com globo e cruz — tudo ouro sobre vermelho.",
    again: "Burel branco, coração de seda vermelha, cartucheira por cima do hábito e estandarte de goles com sol, pomba e coroa de ouro. Reza e carabina na mesma pessoa: o sertão entende.",
    effects: { fe: 1 }, effectLabel: "Fé +1 · +8 XP",
  },
  {
    id: "cavalgada-cavaleiros", name: "Os cavaleiros", x: 845, y: 620,
    label: "os cavaleiros de couro",
    first: "Cerca de quarenta cavaleiros de couro castanho e castanho-negro: calças-perneiras com placas fortes de reforço nos joelhos, gibões duros de pele de cabra com placas nos ombros e brochas de metal nas bordas e nos emblemas, sapatões de couro castanho e chapelões de couro de abas largas, dobradas e viradas, coroados de estrelas e moedas — três nas abas, incontáveis na frente e nas jugulares. As véstias de pano vêm poeirentas, os arreios cobertos de medalhas e moedas faiscando ao sol e as esporas parecem estrelas de fogo. A tropa inteira lembra uma desfilada moura, feira de cavalos, companhia de circo e tribo cigano-sertaneja errante, tudo ao mesmo tempo.",
    again: "Couro castanho, brochas e moedas brilhando, poeira nas véstias e esporas de estrela. Gente que não pede licença nem dá bom-dia — mas que o sertão inteiro para para olhar.",
    effects: { fama: 1 }, effectLabel: "Fama +1 · +8 XP",
  },
  {
    id: "cavalgada-onca-pintada", name: "Jaula da onça-pintada", x: 797, y: 500,
    label: "a jaula da onça-pintada",
    first: "Num carro puxado por dois burros tosados rente e escovados, arreios em estilo cigano-sertanejo, a jaula guarda uma onça-pintada esplêndida: pelo dourado de manchas pretas, aqui e ali tingido de vermelho que se mistura ao fulvo e muda de tom sob o sol sertanejo. Ela anda de um lado para o outro da jaula, dona do próprio brilho.",
    again: "Dourada, manchada de preto e de vermelho, na jaula do carro dos dois burros escovados. Quaderna, criado na Onça Malhada, conhece onça pelo olhar — e essa devolve o olhar.",
    effects: { fama: 1 }, effectLabel: "Fama +1 · +8 XP",
  },
  {
    id: "cavalgada-onca-parda", name: "Jaula da onça-parda", x: 715, y: 549,
    label: "a jaula da onça-parda",
    first: "Em jaula semelhante vem a onça-parda, a suçuarana, também chamada onça-de-bode: pelo fulvo sem manchas, corpo comprido e paciência de quem espera a noite. No meio do barulho da tropa, ela é o animal mais calmo da estrada.",
    again: "A suçuarana fulva descansa na jaula como se a desfilada inteira fosse só poeira passando. E talvez, para ela, seja.",
    effects: {}, effectLabel: "+8 XP",
  },
  {
    id: "cavalgada-pavoes", name: "Jaula dos pavões", x: 634, y: 598,
    label: "a jaula dos pavões",
    first: "Um par de pavões em jaula semelhante. O macho abre a cauda ao sol como um leque incrustado de joias e pedras preciosas, verde, azul e ouro mudando a cada passo do carro. A fêmea, discreta, olha a estrada como quem já viu desfilada melhor.",
    again: "A cauda do pavão continua aberta ao sol, joia sobre joia. Nem o estandarte de Frei Simão compete com esse brilho sem esforço.",
    effects: { fe: 1 }, effectLabel: "Fé +1 · +8 XP",
  },
  {
    id: "cavalgada-onca-negra", name: "Jaula da onça-negra", x: 552, y: 647,
    label: "a jaula da onça-negra",
    first: "Na última jaula, a onça-negra, a Maçaroca, cruzamento da preta com a pintada: pelo preto aveludado, lombo pardo sobre a espinha e, sob o preto, manchas luminosas meio pretas, meio vermelhas. É a onça lombo-pardo; a toda preta chamam onça-tigre, ou lombo-preto. Na sombra da jaula, as manchas dela parecem acesas por dentro.",
    again: "Preta aveludada, lombo pardo, manchas meio pretas meio vermelhas brilhando na sombra. A Maçaroca é o mistério que fecha a tropa.",
    effects: { loucura: 1 }, effectLabel: "Loucura +1 · +8 XP",
  },
  {
    id: "onca-malhadada-varanda", name: "Onça mansa da varanda", x: 1105, y: 452,
    label: "a onça-pintada mansa da varanda",
    first: "Na varanda da frente da Fazenda Onça Malhada, a onça-pintada mansa criada solta no terreiro descansa como dona da casa. Foi aqui, na fazenda do tio e padrinho Dom Pedro Sebastião Garcia-Barretto, que Quaderna se criou — e aprendeu de onça e de heráldica com a mesma atenção.",
    again: "A onça mansa da varanda boceja. Para quem se criou na Onça Malhada, jaula nenhuma da cavalgada causa espanto maior que respeito.",
    effects: { fe: 1 }, effectLabel: "Fé +1 · +8 XP",
  },
];
// Cavaleiros visíveis da tropa (a conta de Quaderna é de cerca de quarenta;
// o resto some na poeira da estrada). [x, y, cor do cavalo, fase]
const CAVALEIRO_POS: [number, number, string, number][] = [
  [886, 561, "#6e4a2c", 0.0], [916, 613, "#8a6238", 3.1],
  [839, 589, "#d8cfc0", 0.9], [869, 641, "#6e4a2c", 4.0],
  [792, 617, "#4a3220", 1.2], [822, 669, "#5a3d24", 4.6],
  [745, 645, "#8a6238", 0.5], [775, 697, "#3c2a1a", 5.2],
];
// Lajedos enormes junto à estrada, com macambiras e coroas-de-frade.
const LAJEDOS: [number, number, number][] = [
  [745, 468, 92], [585, 545, 80], [1015, 585, 86], [1135, 445, 78], [420, 700, 84],
];

// Objetos do atlas do Flare: [x, y, largura, altura, âncoraX, âncoraY]
const OBJ: Record<string, [number, number, number, number, number, number]> = {
  deadTree2: [0, 0, 152, 282, 56, 286], tree3: [154, 0, 182, 214, 90, 192],
  tree4: [338, 0, 184, 203, 90, 194], deadTree: [524, 0, 178, 196, 82, 176],
  tree2: [704, 0, 169, 169, 73, 156], tree1: [0, 284, 177, 168, 81, 161],
  cave: [179, 284, 92, 160, 48, 140], cave2: [273, 284, 92, 159, 44, 139],
  pillar: [367, 284, 81, 133, 33, 114], cliff2: [450, 284, 74, 130, 37, 122],
  cliff1: [526, 284, 74, 124, 37, 122], signpost: [602, 284, 80, 120, 32, 115],
  tent: [684, 284, 96, 104, 48, 80], cross: [782, 284, 64, 86, 26, 72],
  fenceB: [848, 284, 82, 78, 48, 74], chest: [932, 284, 88, 74, 40, 54],
  campfire: [0, 454, 72, 72, 36, 54], fenceA: [74, 454, 64, 68, 16, 62],
  reeds: [140, 454, 68, 60, 36, 46], grass: [210, 454, 64, 58, 29, 44],
  grass2: [276, 454, 72, 57, 30, 40], bush: [350, 454, 64, 52, 28, 35],
  stump: [416, 454, 66, 52, 30, 31], crate2: [484, 454, 51, 48, 22, 32],
  wood: [537, 454, 66, 48, 32, 32], crate: [605, 454, 52, 46, 22, 31],
  rock1: [659, 454, 65, 45, 42, 32], bush2: [726, 454, 65, 42, 28, 28],
  rock3: [793, 454, 48, 40, 24, 30], rock2: [843, 454, 44, 38, 22, 31],
};
// Linhas do chão: seco, areia da estrada, pedra da vila, pedra escura da furna
const GROUND_ROWS: Record<string, { row: number; count: number }> = {
  dry: { row: 0, count: 8 }, sand: { row: 1, count: 4 },
  stone: { row: 2, count: 8 }, dark: { row: 3, count: 4 },
};

interface Decor { kind: string; x: number; y: number; s: number; solid: boolean }
const DECOR: Decor[] = (() => {
  const rand = seeded(20261222);
  const out: Decor[] = [];
  const kinds: [string, number][] = [
    ["tree1", 3], ["tree2", 3], ["tree3", 2], ["tree4", 2], ["deadTree", 2],
    ["bush", 4], ["bush2", 3], ["grass", 5], ["grass2", 4], ["rock1", 2],
    ["rock2", 2], ["rock3", 2], ["cacto", 3], ["stump", 1],
  ];
  const bag: string[] = [];
  for (const [k, n] of kinds) for (let i = 0; i < n; i++) bag.push(k);
  let guard = 0;
  while (out.length < 210 && guard < 9000) {
    guard++;
    const x = 40 + rand() * (WORLD_W - 80);
    const y = 40 + rand() * (WORLD_H - 80);
    if (distToPath(x, y) < 84) continue;
    if (Object.values(WORLD_PLACES).some((p) => Math.hypot(x - p.x, y - p.y) < 175)) continue;
    if (Math.hypot(x - 1085, y - 300) < 120) continue;
    // A cavalgada e os lajedos ficam livres de árvore e pedra por cima.
    if (CAVALCADE_SPOTS.some((p) => Math.hypot(x - p.x, y - p.y) < 145)) continue;
    if (CAVALEIRO_POS.some(([px, py]) => Math.hypot(x - px, y - py) < 108)) continue;
    if (LAJEDOS.some(([px, py, pw]) => Math.hypot(x - px, y - py) < pw + 26)) continue;
    const kind = bag[Math.floor(rand() * bag.length)] ?? "grass";
    const solid = kind.startsWith("tree") || kind.startsWith("dead") || kind.startsWith("rock") || kind === "cacto";
    out.push({ kind, x, y, s: 0.75 + rand() * 0.55, solid });
  }
  return out;
})();

interface BuildingDef {
  x: number; y: number; bw: number; bd: number; bh: number; name?: string;
  style: "casa" | "igreja" | "fazenda" | "inquerito"; trim: string; roof: string;
  chimney?: boolean; porch?: boolean;
}
const BUILDINGS: BuildingDef[] = [
  { x: 240, y: 950, bw: 176, bd: 124, bh: 88, name: "Cadeia de Taperoá", style: "inquerito", trim: "#3d4a56", roof: "#9a5540" },
  { x: 408, y: 800, bw: 108, bd: 86, bh: 60, style: "casa", trim: "#a62b1f", roof: "#b06044", chimney: true },
  { x: 596, y: 796, bw: 108, bd: 86, bh: 60, name: "Gazeta de Taperoá", style: "casa", trim: "#2c5a8a", roof: "#a85a40", chimney: true },
  { x: 500, y: 742, bw: 130, bd: 102, bh: 100, name: "Taperoá", style: "igreja", trim: "#2c5a8a", roof: "#b06044" },
  { x: 1160, y: 356, bw: 196, bd: 134, bh: 82, name: "Fazenda Onça Malhada", style: "fazenda", trim: "#8a3324", roof: "#a85a40", chimney: true, porch: true },
];
// Cercas: [x1, y1, x2, y2] alinhadas aos eixos do mundo
const FENCES: [number, number, number, number][] = [
  [338, 862, 470, 862], [556, 868, 680, 868],
  [1006, 428, 1006, 516], [1006, 516, 1136, 516],
  [1240, 470, 1360, 470],
];
const PROPS: { kind: string; x: number; y: number; s: number; troop?: boolean }[] = [
  { kind: "crate", x: 336, y: 1016, s: 1 }, { kind: "crate2", x: 364, y: 1030, s: 0.9 },
  { kind: "wood", x: 436, y: 892, s: 1 }, { kind: "crate", x: 644, y: 890, s: 1.05 },
  { kind: "crate2", x: 672, y: 902, s: 0.9 }, { kind: "wood", x: 1284, y: 452, s: 1.1 },
  { kind: "campfire", x: 872, y: 612, s: 1 },
  { kind: "cross", x: 652, y: 492, s: 0.95 }, { kind: "chest", x: 1218, y: 158, s: 0.95 },
  { kind: "tent", x: 1312, y: 452, s: 1 }, { kind: "campfire", x: 1272, y: 486, s: 0.9 },
  // Barracas e caixas da tropa: feira de cavalos e companhia de circo.
  // Só aparecem junto com a cavalgada, quando a narrativa chegar nela.
  { kind: "tent", x: 668, y: 478, s: 0.95, troop: true }, { kind: "tent", x: 492, y: 586, s: 0.9, troop: true },
  { kind: "crate", x: 716, y: 502, s: 0.95, troop: true }, { kind: "crate2", x: 540, y: 612, s: 0.9, troop: true },
  { kind: "wood", x: 880, y: 462, s: 0.95, troop: true },
  { kind: "reeds", x: 1012, y: 330, s: 1 }, { kind: "reeds", x: 1158, y: 326, s: 0.9 },
  { kind: "reeds", x: 1086, y: 352, s: 0.85 },
];

const OBSTACLES: { x: number; y: number; r: number }[] = [
  ...BUILDINGS.map((b) => ({ x: b.x, y: b.y, r: Math.max(b.bw, b.bd) * 0.46 })),
  { x: 1390, y: 190, r: 92 }, { x: 1175, y: 108, r: 58 }, { x: 850, y: 545, r: 24 },
  ...DECOR.filter((d) => d.solid).map((d) => ({ x: d.x, y: d.y, r: d.kind.startsWith("rock") ? 24 : 20 })),
  ...FENCES.flatMap(([x1, y1, x2, y2]) => {
    const pts: { x: number; y: number; r: number }[] = [];
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 0; d <= len; d += 32) {
      pts.push({ x: x1 + ((x2 - x1) * d) / len, y: y1 + ((y2 - y1) * d) / len, r: 17 });
    }
    return pts;
  }),
];
function collide(x: number, y: number, radius: number): [number, number] {
  let nx = x;
  let ny = y;
  for (const o of OBSTACLES) {
    const dx = nx - o.x;
    const dy = ny - o.y;
    const d = Math.hypot(dx, dy);
    const min = o.r + radius;
    if (d < min && d > 0.01) {
      nx = o.x + (dx / d) * min;
      ny = o.y + (dy / d) * min;
    }
  }
  return [Math.max(36, Math.min(WORLD_W - 36, nx)), Math.max(46, Math.min(WORLD_H - 30, ny))];
}

interface Npc {
  id: string; name: string; x: number; y: number; sheet: string; dir: number;
  first: string; again: string;
  effects: Partial<Record<MeterKey, number>>; effectLabel: string;
}
const NPCS: Npc[] = [
  {
    // Quaderna virou NPC central: fica na porta da Cadeia de Taperoá, com
    // a aparência do livro (pele morena carregada, gandola e calça cáquis,
    // alpercatas, chapéu de couro liso, sem estrela e sem bainha
    // flutuante), contando o relato e pregando o Quinto Império. A
    // conversa com ele tem escolhas próprias (ver interact).
    id: "npc-quaderna", name: "Dom Pedro Dinis Ferreira-Quaderna", x: 182, y: 1052, sheet: "quaderna", dir: 5,
    first: "Na porta da Cadeia de Taperoá, de gandola e calça cáquis, alpercatas-de-rabicho e chapéu de couro liso, Quaderna escreve num caderno grosso e levanta os olhos como quem reconhece um personagem que ainda não inventou. «Chegou na hora certa. Eu sou Dom Pedro Dinis Ferreira-Quaderna, cronista-fidalgo e poeta-escrivão, e estou contando, sob inquérito, como a Estranha Cavalgada passou por Taperoá e como o Quinto Império há de nascer da Pedra do Reino. O juiz quer provas. O sertão quer a história. E você — veio acreditar, investigar, ajudar ou desmascarar?»",
    again: "«Voltou. Bom sinal: quem escuta meu relato uma vez sempre volta para ouvir o resto. O Quinto Império não se faz só de pedra e bandeira, faz-se de quem acredita — ou de quem duvida com método. Vá à estrada, à fazenda e à Pedra, e depois me conte o que viu: eu ponho no folheto.»",
    effects: {}, effectLabel: "",
  },
  {
    id: "npc-cantador", name: "O cantador encarnado", x: 945, y: 660, sheet: "npcCantador", dir: 7,
    first: "«O sertão inteiro já sabe do inquérito de Quaderna. Canta comigo um mote aqui na encruzilhada, que cantador parado enferruja.» Vocês cantam dois versos e a estrada inteira parece escutar.",
    again: "«De novo por aqui? A Pedra continua lá em cima, esperando quem tenha coragem e rima. E cuidado: a caatinga anda cheia de onça e de jagunço. A furna, então, nem se fala.»",
    effects: { fama: 1 }, effectLabel: "Fama +1",
  },
  {
    id: "npc-fazendeiro", name: "Dom Pedro Sebastião Garcia-Barretto", x: 1215, y: 445, sheet: "npcFazendeiro", dir: 6,
    first: "Dom Pedro Sebastião Garcia-Barretto, tio e padrinho de Quaderna e dono da Fazenda Onça Malhada, recebe você na varanda da frente, onde a onça-pintada mansa é criada solta. «Se for subir para a Pedra, leve água e juízo — nessa ordem. E se o juiz perguntar, diga que aqui ninguém viu cavaleiro nenhum.» Ele pisca. Você entende.",
    again: "«O café está no fogo. A onça da varanda já te reconheceu — sinal de que Quaderna falou de você. Mas a porteira, como sempre, é por sua conta — e os cachorros andam bravos.»",
    effects: { fe: 1 }, effectLabel: "Fé +1",
  },
  {
    id: "npc-vaqueiro", name: "O vaqueiro da porteira", x: 1088, y: 568, sheet: "npcVaqueiro", dir: 5,
    first: "«Passou gente de noite pela estrada. Gente que não pede licença nem dá bom-dia. O rastro ia para o lado da Pedra.»",
    again: "«O rastro continua lá, se quiser olhar de novo. De noite, nem chegue perto da furna: dizem que as visagens descem e o escuro lá dentro é de outro mundo.»",
    effects: { loucura: 1 }, effectLabel: "Loucura +1",
  },
  {
    id: "npc-juiz", name: "O juiz-corregedor", x: 320, y: 1010, sheet: "npcJuiz", dir: 5,
    first: "O juiz toma ar na porta da Cadeia de Taperoá, onde Quaderna escreve e narra o inquérito, e olha você por cima dos óculos. «Veio ouvir o réu, foi? Não se afaste muito. A história dele ainda não terminou — e a sua, pelo visto, está começando.»",
    again: "«Ainda por aqui? O inquérito espera, Quaderna espera, e eu também. E nada de arranjar briga em Taperoá.»",
    effects: { culpa: 1 }, effectLabel: "Culpa +1",
  },
  {
    // Sem roupa descrita na lista: vale o papel — meio-irmão, lenhador e
    // riscador das ilustrações dos folhetos impressos na Gazeta.
    id: "npc-taparica", name: "Taparica Pajeú-Quaderna", x: 662, y: 838, sheet: "npcVaqueiro", dir: 7,
    first: "Na porta da Gazeta de Taperoá, onde Quaderna imprime os folhetos, Taparica — meio-irmão, lenhador e riscador das ilustrações — mostra a cópia que fez da primeira bandeira: três onças vermelhas sobre ouro, contra-arminhos de prata sobre preto. «E a segunda, a da travessa de gaviões e carcarás, talhei em casca de cajá. Folheto sem desenho é história pela metade.»",
    again: "«Traz o próximo folheto que eu risco a capa. Se tiver onça, melhor: onça eu desenho de olho fechado.»",
    effects: { fama: 1 }, effectLabel: "Fama +1",
  },
  {
    id: "npc-lino", name: "Cantador Lino Pedra-Verde", x: 548, y: 868, sheet: "npcCantador", dir: 6,
    first: "Lino Pedra-Verde, cantador e poeta, já fez folheto sobre o caso da cavalgada. «Quaderna conta no inquérito e eu canto na feira. No fim, quem guarda a história é o verso — o resto é poeira de estrada.»",
    again: "«Meu folheto da cavalgada vende mais que rapadura em dia de feira. Quaderna devia cobrar direitos de personagem.»",
    effects: { fama: 1 }, effectLabel: "Fama +1",
  },
  {
    id: "npc-eusebio", name: "Eusébio Monteiro", x: 432, y: 872, sheet: "npcFazendeiro", dir: 5,
    first: "Eusébio Monteiro, amigo de rua de Quaderna, é citado em toda história de onça do sertão. «Onça de verdade é a mansa da varanda da Onça Malhada. As da jaula da cavalgada são onça de desfilada: bonita, mas com plateia.»",
    again: "«Se for contar história de onça no inquérito, capricha. Juiz nenhum resiste a uma onça bem contada.»",
    effects: { loucura: 1 }, effectLabel: "Loucura +1",
  },
  {
    id: "npc-samuel", name: "Doutor Samuel Wandernes", x: 356, y: 1052, sheet: "npcJuiz", dir: 7,
    first: "Doutor Samuel Wandernes, intelectual, poeta e promotor da comarca, foi quem chamou a cavalgada de desfilada moura. «Aquilo era um comboio de mal-assombrados, feira de cavalos e companhia de circo numa tropa só. Severino Montenegro descreveu guerreiro mouro em soneto famoso; Quaderna viu — ou diz que viu — a tropa inteira passar em Taperoá.» Ele também cita, de passagem, as visões de Antônio Conselheiro em Canudos e o Padre Aristides Ferreira, degolado em Piancó em 1926 — nomes de folheto, não gente da estrada.",
    again: "«Desfilada moura. Guarde a expressão: promotor também sabe fazer verso quando quer.»",
    effects: { loucura: 1 }, effectLabel: "Loucura +1",
  },
  {
    id: "npc-pedro-gouveia", name: "Doutor Pedro Gouveia", x: 128, y: 1022, sheet: "npcFazendeiro", dir: 5,
    first: "Doutor Pedro Gouveia, fundador do Instituto Genealógico e Histórico do Sertão do Cariri — onde Quaderna, cronista-fidalgo e rapsodo-acadêmico, fez curso completo de bandeiras, brasões e assuntos armoriais — explica o simbolismo dos estandartes: «Campo de goles é o vermelho do estandarte de Frei Simão, com peças de ouro; contra-arminhos são as sementinhas de prata no campo preto da primeira bandeira; e aspa, ou santor, é a cruz diagonal dos brasões. Quem não sabe heráldica não lê a cavalgada.»",
    again: "«De goles, contra-arminhos, aspa ou santor: repita até virar reflexo. O Instituto agradece.»",
    effects: { fe: 1 }, effectLabel: "Fé +1",
  },
  {
    id: "npc-clemente", name: "Bacharel Clemente Hará de Ravasco Anvérsio", x: 288, y: 1092, sheet: "npcJuiz", dir: 6,
    first: "O Bacharel Clemente Hará de Ravasco Anvérsio — advogado, filósofo e mestre-escola — lidera o Oncismo Negro-Tapuia do Brasil, movimento literário que exige fidelidade à realidade e às Onças do Sertão. «Gonçalves Dias, poeta e visionário, previu essa cavalgada; Joaquim de Souza-Andrade fez versos de onças no sertão; e Manuel de Oliveira Lima escreveu de bispos e monges medievais de armadura. Frei Simão é a prova viva de que eles tinham razão.»",
    again: "«Fidelidade à realidade e às Onças do Sertão. O Oncismo Negro-Tapuia não aceita menos.»",
    effects: { fama: 1 }, effectLabel: "Fama +1",
  },
];
// Conversas e exames que contam no painel de missões.
export const CONVERSATION_TOTAL = NPCS.length + CAVALCADE_SPOTS.length;

interface Collectible {
  id: string; x: number; y: number; label: string; text: string;
  effects: Partial<Record<MeterKey, number>>; effectLabel: string; tone: string;
}
const COLLECTIBLES: Collectible[] = [
  { id: "cordel-1", x: 395, y: 905, label: "Cordel perdido na estrada", text: "Um folheto amarrado num juazeiro, com versos de um cantador sem nome. Você lê, decora e guarda a melhor rima para o próximo duelo.", effects: { fama: 1 }, effectLabel: "Fama +1", tone: "#2c5a8a" },
  { id: "cordel-2", x: 620, y: 845, label: "Verso riscado na cerca", text: "Alguém riscou um verso na madeira da cerca: «Quem sonha reino na pedra / acorda rei na palavra.» Você assina embaixo, mentalmente.", effects: { loucura: 1 }, effectLabel: "Loucura +1", tone: "#a62b1f" },
  { id: "cordel-3", x: 652, y: 492, label: "Cruzeiro da estrada", text: "Um cruzeiro de madeira com fitas de promessa. Você para, tira o chapéu e reza uma oração curta, das antigas.", effects: { fe: 1 }, effectLabel: "Fé +1", tone: "#c07a1e" },
  { id: "cordel-4", x: 985, y: 640, label: "Marca de ferradura funda", text: "Na poeira, uma ferradura marcada fundo demais para cavalo comum — como se carregasse armadura, ou segredo. Você anota o lugar.", effects: { loucura: 1 }, effectLabel: "Loucura +1", tone: "#a62b1f" },
  { id: "cordel-5", x: 1085, y: 300, label: "Açude da Onça Malhada", text: "O açude espelha o céu azul e encarnado do fim de tarde. Por um instante, o sertão inteiro cabe numa poça — e você é o rei dela.", effects: { fe: 1 }, effectLabel: "Fé +1", tone: "#2c5a8a" },
  { id: "cordel-6", x: 1300, y: 430, label: "Fita presa num espinho", text: "Um fio de fita encarnada preso num galho de caatinga, na altura de um chapéu de cavaleiro. Prova pouca, mas prova.", effects: { fama: 1 }, effectLabel: "Fama +1", tone: "#a62b1f" },
  { id: "cordel-7", x: 1460, y: 330, label: "Cinza de fogueira recente", text: "Cinza ainda morna ao pé da Pedra, em círculo perfeito. Alguém acampou aqui sem deixar rastro de chegada. Você guarda um punhado.", effects: { loucura: 1 }, effectLabel: "Loucura +1", tone: "#3a3a3a" },
  { id: "cordel-8", x: 150, y: 760, label: "Capelinha do caminho", text: "Uma capelinha caiada com um santo de barro e flores de papel. Você deixa um verso dobrado aos pés do santo, como quem deixa carta.", effects: { fe: 1 }, effectLabel: "Fé +1", tone: "#c07a1e" },
];

// --- Inimigos ---------------------------------------------------------------
type EnemyKind = "cangaceiro" | "jagunco" | "onca" | "cachorro" | "visagem";
interface EnemyDef { id: string; kind: EnemyKind; x: number; y: number; level: number }
const ENEMY_DEFS: EnemyDef[] = [
  { id: "cachorro-1", kind: "cachorro", x: 700, y: 760, level: 1 },
  { id: "cachorro-2", kind: "cachorro", x: 705, y: 828, level: 1 },
  { id: "cangaceiro-1", kind: "cangaceiro", x: 612, y: 462, level: 1 },
  { id: "onca-1", kind: "onca", x: 640, y: 470, level: 2 },
  { id: "cangaceiro-2", kind: "cangaceiro", x: 905, y: 398, level: 2 },
  { id: "cachorro-3", kind: "cachorro", x: 1090, y: 470, level: 2 },
  { id: "cachorro-4", kind: "cachorro", x: 1230, y: 330, level: 2 },
  { id: "jagunco-1", kind: "jagunco", x: 1010, y: 390, level: 3 },
  { id: "onca-2", kind: "onca", x: 1180, y: 250, level: 3 },
  { id: "jagunco-2", kind: "jagunco", x: 1280, y: 360, level: 3 },
  { id: "cangaceiro-3", kind: "cangaceiro", x: 1330, y: 470, level: 3 },
  { id: "onca-3", kind: "onca", x: 1450, y: 430, level: 4 },
  { id: "jagunco-3", kind: "jagunco", x: 1300, y: 150, level: 4 },
  { id: "visagem-1", kind: "visagem", x: 1215, y: 195, level: 4 },
  { id: "visagem-2", kind: "visagem", x: 1115, y: 105, level: 5 },
  { id: "visagem-3", kind: "visagem", x: 1252, y: 88, level: 5 },
  { id: "cangaceiro-4", kind: "cangaceiro", x: 430, y: 620, level: 2 },
  { id: "onca-4", kind: "onca", x: 300, y: 520, level: 2 },
  { id: "cachorro-5", kind: "cachorro", x: 660, y: 1040, level: 1 },
];
const ENEMY_INFO: Record<EnemyKind, { name: string; hp: number; dmg: number; speed: number; xp: number; gold: [number, number]; sheet?: string }> = {
  cachorro: { name: "Cachorro bravo", hp: 26, dmg: 4, speed: 158, xp: 14, gold: [0, 3] },
  cangaceiro: { name: "Cangaceiro", hp: 44, dmg: 7, speed: 112, xp: 26, gold: [4, 12], sheet: "cangaceiro" },
  jagunco: { name: "Jagunço encarnado", hp: 62, dmg: 11, speed: 118, xp: 38, gold: [8, 18], sheet: "jagunco" },
  onca: { name: "Onça da caatinga", hp: 54, dmg: 12, speed: 176, xp: 36, gold: [0, 5] },
  visagem: { name: "Visagem da furna", hp: 80, dmg: 14, speed: 102, xp: 60, gold: [10, 26], sheet: "visagem" },
};
const RARE_DROPS: { item: string; rarity: string; color: string }[] = [
  { item: "Punhal fino", rarity: "raro", color: "#6ab4ff" },
  { item: "Fita azul", rarity: "incomum", color: "#7ee08a" },
  { item: "Fita encarnada", rarity: "incomum", color: "#7ee08a" },
  { item: "Medalha de São Sebastião", rarity: "épico", color: "#e3b94e" },
];

interface Enemy {
  def: EnemyDef; x: number; y: number; hp: number; maxHp: number;
  homeX: number; homeY: number; wanderA: number; wanderT: number;
  attackCd: number; flash: number; dir: number; dead: boolean; deathT: number;
  phase: number; moving: boolean; attackT: number; slot: number;
}
interface Loot {
  id: number; x: number; y: number; kind: "gold" | "potion" | "item";
  label: string; amount: number; color: string; t: number;
}
interface Dust { x: number; y: number; vx: number; vy: number; t: number; life: number; size: number }
interface FloatText { x: number; y: number; text: string; color: string; t: number; big?: boolean }
interface Effect { kind: "swing" | "ring" | "heal" | "dash"; x: number; y: number; a: number; t: number }

export const maxHpFor = (level: number, classId = "") =>
  60 + level * 12 + (heroClass(classId)?.hpBonus ?? 0);
export const maxManaFor = (level: number, classId = "") =>
  32 + level * 8 + (heroClass(classId)?.manaBonus ?? 0);
export const xpNextFor = (level: number) => Math.round(70 * Math.pow(level, 1.35));

function dayPhase(minutes: number): { label: string; tint: string; night: boolean } {
  const h = minutes / 60;
  if (h >= 5 && h < 7) return { label: "Amanhecer", tint: "rgba(232,150,80,0.14)", night: false };
  if (h >= 7 && h < 12) return { label: "Manhã", tint: "rgba(255,236,190,0.03)", night: false };
  if (h >= 12 && h < 16) return { label: "Meio-dia", tint: "rgba(255,242,200,0.05)", night: false };
  if (h >= 16 && h < 18.5) return { label: "Tarde", tint: "rgba(255,205,130,0.09)", night: false };
  if (h >= 18.5 && h < 20) return { label: "Entardecer", tint: "rgba(205,95,55,0.17)", night: false };
  return { label: "Noite", tint: "rgba(12,18,54,0.42)", night: true };
}
const normMinutes = (m: number) => ((Math.floor(m) % 1440) + 1440) % 1440;
const clockLabel = (m: number) =>
  `${String(Math.floor(normMinutes(m) / 60)).padStart(2, "0")}:${String(normMinutes(m) % 60).padStart(2, "0")}`;
// Direção 0-7 do Flare a partir da velocidade em espaço de tela:
// 4=leste, 5=sudeste, 6=sul, 7=sudoeste, 0=oeste, 1=noroeste, 2=norte, 3=nordeste.
const dir8 = (svx: number, svy: number) =>
  ((Math.round(Math.atan2(svy, svx) / (Math.PI / 4)) + 4) % 8 + 8) % 8;

const IMG_SRC: Record<string, string> = {
  quaderna: flareQuaderna, cangaceiro: flareCangaceiro, jagunco: flareJagunco,
  visagem: flareVisagem, npcFazendeiro: flareNpcFazendeiro, npcVaqueiro: flareNpcVaqueiro,
  npcCantador: flareNpcCantador, npcJuiz: flareNpcJuiz,
  heroAzul: flareHeroAzul, heroBurel: flareHeroBurel,
  ground: flareGround, objects: flareObjects,
};
// Aparência escolhida na criação -> folha de sprite do jogador e retrato
// do HUD. Quaderna (NPC) continua com a folha e o retrato dele.
const HERO_SHEET: Record<string, string> = {
  couro: "cangaceiro", encarnado: "jagunco", azul: "heroAzul", burel: "heroBurel",
};
const HERO_PORTRAIT: Record<string, string> = {
  couro: fazendeiroPortrait, encarnado: cantadorPortrait,
  azul: heroAzulPortrait, burel: heroBurelPortrait,
};
export function heroSheetKey(appearance: string): string {
  return HERO_SHEET[appearance] ?? "heroAzul";
}
export function heroPortrait(appearance: string): string {
  return HERO_PORTRAIT[appearance] ?? heroAzulPortrait;
}
// Linhas das folhas de personagem (célula 128, âncora 64/112)
const ANIM_ROW: Record<string, number> = { stance: 0, run: 8, swing: 16, hit: 24, die: 32 };

export function EkGame({
  progress, objectivePlace, objectiveTitle, cavalcadeVisible,
  paused, controlsSide, onSaveWorld, onEvent, onEnterScene,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});

  const [hud, setHud] = useState({
    hp: progress.hp, mana: progress.mana, level: progress.level,
    xp: progress.xp, gold: progress.gold, potions: progress.potions,
    minutes: normMinutes(progress.dayMinutes),
    target: null as null | { name: string; level: number; hp: number; maxHp: number },
    cds: [0, 0, 0], explored: 0, inFurna: false,
  });
  const [dialogue, setDialogue] = useState<{
    name: string; text: string; chip?: string;
    choices?: {
      stance: QuadernaStance; label: string; hint: string;
      effects: Partial<Record<MeterKey, number>>; effectLabel: string; reply: string;
    }[];
  } | null>(null);
  const [dead, setDead] = useState(false);
  const [nearLabel, setNearLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const g = useRef({
    x: progress.worldX, y: progress.worldY, dir: 6, moving: false,
    hp: Math.max(1, progress.hp), mana: progress.mana,
    level: progress.level, xp: progress.xp, gold: progress.gold,
    potions: progress.potions, minutes: normMinutes(progress.dayMinutes),
    enemies: [] as Enemy[], floats: [] as FloatText[], effects: [] as Effect[],
    loot: [] as Loot[], lootSeq: 1,
    defeated: new Set(progress.defeated),
    explored: new Set(progress.explored ?? []),
    attackCd: 0, cds: [0, 0, 0], hurtT: 0,
    walkPhase: 0, speedSm: 0, attackAnim: 0, attackDir: 6, dashAnim: 0,
    dust: [] as Dust[], lastFoot: 0,
    moveTarget: null as null | { x: number; y: number },
    attackTargetId: null as string | null,
    lastSave: 0, toastT: 0, dead: false, exploredCell: -1,
  });
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0 });
  const pausedRef = useRef(paused);
  pausedRef.current = paused || dialogue !== null || dead;
  const saveRef = useRef(onSaveWorld);
  saveRef.current = onSaveWorld;
  const eventRef = useRef(onEvent);
  eventRef.current = onEvent;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const objectiveRef = useRef({ objectivePlace, objectiveTitle });
  objectiveRef.current = { objectivePlace, objectiveTitle };
  const cavalcadeRef = useRef(cavalcadeVisible);
  cavalcadeRef.current = cavalcadeVisible;
  const nearRef = useRef<{ kind: string; label: string; npc?: Npc; item?: Collectible; spot?: CavalcadeSpot } | null>(null);
  // Retângulos reais dos painéis do HUD (data-hud), medidos no DOM, para os
  // nomes desenhados no canvas nunca ficarem escondidos atrás deles.
  // Caches de desenho: chão estático fora da tela, sombra suave e vinheta,
  // para o quadro só compor o que muda (personagens, efeitos, nomes).
  const groundCacheRef = useRef<{
    canvas: HTMLCanvasElement | null; ox: number; oy: number;
    w: number; h: number; zoom: number; dpr: number; groundReady: boolean;
  }>({ canvas: null, ox: 0, oy: 0, w: 0, h: 0, zoom: 0, dpr: 0, groundReady: false });
  const shadowSpriteRef = useRef<HTMLCanvasElement | null>(null);
  const vignetteRef = useRef<{ key: string; grad: CanvasGradient | null }>({ key: "", grad: null });
  const textWidthRef = useRef<Map<string, number>>(new Map());
  const hudRectsRef = useRef<{
    t: number; w: number; h: number;
    rects: { l: number; t: number; r: number; b: number }[];
  }>({ t: -1, w: 0, h: 0, rects: [] });

  const objective = WORLD_PLACES[objectivePlace] ?? VILA;
  const phase = dayPhase(hud.minutes);

  function spawnEnemies() {
    const st = g.current;
    st.enemies = ENEMY_DEFS.filter((d) => !st.defeated.has(d.id)).map((def) => {
      const info = ENEMY_INFO[def.kind];
      const maxHp = Math.round(info.hp * (1 + (def.level - 1) * 0.45));
      return {
        def, x: def.x, y: def.y, hp: maxHp, maxHp, homeX: def.x, homeY: def.y,
        wanderA: Math.random() * Math.PI * 2, wanderT: Math.random() * 3,
        attackCd: 0, flash: 0, dir: 6, dead: false, deathT: 0,
        phase: Math.random(), moving: false, attackT: 0,
        slot: hash2(def.x, def.y) * Math.PI * 2,
      };
    });
  }

  function showToast(text: string) {
    setToast(text);
    g.current.toastT = 3.8;
  }

  function persist() {
    const st = g.current;
    saveRef.current({
      worldX: Math.round(st.x), worldY: Math.round(st.y),
      dayMinutes: normMinutes(st.minutes), mounted: false,
      hp: Math.max(0, Math.round(st.hp)), mana: Math.round(st.mana),
      level: st.level, xp: st.xp, gold: st.gold, potions: st.potions,
      defeated: Array.from(st.defeated).slice(0, 200),
      explored: Array.from(st.explored).slice(0, 600),
    });
  }
  const persistRef = useRef(persist);
  persistRef.current = persist;

  function weaponBonus() {
    const inv = progressRef.current.inventory;
    return inv.includes("Punhal do avô") ? 7 : inv.includes("Punhal fino") ? 5
      : inv.includes("Viola de cantoria") ? 3 : 0;
  }
  function playerDamage() {
    const st = g.current;
    const cls = heroClass(progressRef.current.heroClass);
    const base = 8 + st.level * 2 + weaponBonus() + (cls?.damageBonus ?? 0)
      + Math.floor(progressRef.current.fama / 2);
    const crit = Math.random() < 0.12 + (cls?.critBonus ?? 0);
    return { amount: Math.round(base * (0.85 + Math.random() * 0.4) * (crit ? 1.7 : 1)), crit };
  }
  function gainXp(amount: number) {
    const st = g.current;
    st.xp += amount;
    while (st.xp >= xpNextFor(st.level) && st.level < 30) {
      st.xp -= xpNextFor(st.level);
      st.level += 1;
      st.hp = maxHpFor(st.level, progressRef.current.heroClass);
      st.mana = maxManaFor(st.level, progressRef.current.heroClass);
      st.floats.push({ x: st.x, y: st.y - 40, text: `NÍVEL ${st.level}!`, color: "#e3b94e", t: 0, big: true });
      showToast(`Você subiu para o nível ${st.level}. Vida e mana restauradas.`);
    }
  }
  function dropLoot(enemy: Enemy) {
    const st = g.current;
    const info = ENEMY_INFO[enemy.def.kind];
    const gold = info.gold[0] + Math.round(Math.random() * (info.gold[1] - info.gold[0]));
    const scatter = () => (Math.random() * 56 - 28);
    if (gold > 0) {
      st.loot.push({
        id: st.lootSeq++, x: enemy.x + scatter(), y: enemy.y + scatter(),
        kind: "gold", label: `${gold} réis`, amount: gold, color: "#e3b94e", t: 0,
      });
    }
    if (Math.random() < 0.24) {
      st.loot.push({
        id: st.lootSeq++, x: enemy.x + scatter(), y: enemy.y + scatter(),
        kind: "potion", label: "Poção de vida", amount: 1, color: "#ff8a7a", t: 0,
      });
    }
    const rareChance = enemy.def.kind === "visagem" ? 0.3
      : enemy.def.kind === "jagunco" ? 0.16 : enemy.def.kind === "cangaceiro" ? 0.1 : 0.03;
    if (Math.random() < rareChance) {
      const owned = progressRef.current.inventory;
      const options = RARE_DROPS.filter((r) => !owned.includes(r.item));
      const drop = options[Math.floor(Math.random() * options.length)];
      if (drop) {
        st.loot.push({
          id: st.lootSeq++, x: enemy.x + scatter(), y: enemy.y + scatter(),
          kind: "item", label: drop.item, amount: 1, color: drop.color, t: 0,
        });
        showToast(`Caiu no chão: ${drop.item} (${drop.rarity}). Toque para pegar.`);
      }
    }
  }
  function damageEnemy(enemy: Enemy, amount: number, crit: boolean) {
    const st = g.current;
    enemy.hp -= amount;
    enemy.flash = 0.16;
    st.floats.push({
      x: enemy.x + (Math.random() * 24 - 12), y: enemy.y - 66,
      text: crit ? `${amount}!` : `${amount}`,
      color: crit ? "#ffd94e" : "#ffffff", t: 0, big: crit,
    });
    if (enemy.hp <= 0 && !enemy.dead) {
      enemy.dead = true;
      enemy.deathT = 0;
      const info = ENEMY_INFO[enemy.def.kind];
      const xp = Math.round(info.xp * (1 + (enemy.def.level - 1) * 0.4));
      st.defeated.add(enemy.def.id);
      gainXp(xp);
      dropLoot(enemy);
      showToast(`${info.name} derrotado · +${xp} XP`);
      persistRef.current();
    }
  }

  function nearestEnemy(maxDist: number): Enemy | null {
    const st = g.current;
    let best: Enemy | null = null;
    let bestD = maxDist;
    for (const e of st.enemies) {
      if (e.dead) continue;
      if (e.def.kind === "visagem" && !dayPhase(st.minutes).night
        && Math.hypot(e.x - 1175, e.y - 125) > 240) continue;
      const d = Math.hypot(e.x - st.x, e.y - st.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function attack() {
    const st = g.current;
    if (pausedRef.current || st.attackCd > 0 || st.dead) return;
    st.attackCd = 0.52;
    st.attackAnim = 0.42;
    const target = nearestEnemy(170);
    if (target) {
      const svx = (target.x - st.x) - (target.y - st.y);
      const svy = ((target.x - st.x) + (target.y - st.y)) * 0.5;
      st.attackDir = dir8(svx, svy);
      st.dir = st.attackDir;
    } else {
      st.attackDir = st.dir;
    }
    const angle = target ? Math.atan2(target.y - st.y, target.x - st.x) : 0.6;
    st.effects.push({ kind: "swing", x: st.x, y: st.y, a: angle, t: 0 });
    if (target && Math.hypot(target.x - st.x, target.y - st.y) <= 92) {
      const { amount, crit } = playerDamage();
      damageEnemy(target, amount, crit);
    } else if (target) {
      st.attackTargetId = target.def.id;
    }
  }

  function skill(index: number) {
    const st = g.current;
    if (pausedRef.current || st.dead || (st.cds[index] ?? 0) > 0) return;
    // A habilidade inicial da classe ocupa o seu botão com custo, recarga
    // e força próprios; os outros botões seguem genéricos.
    const def = skillFor(progressRef.current.heroClass, index as 0 | 1 | 2);
    if (index === 0) {
      if (st.mana < def.mana) { showToast(`Mana insuficiente para ${def.name}.`); return; }
      st.mana -= def.mana; st.cds[0] = def.cd;
      st.attackAnim = 0.42; st.attackDir = st.dir;
      st.effects.push({ kind: "ring", x: st.x, y: st.y, a: 0, t: 0 });
      let hit = 0;
      for (const e of st.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - st.x, e.y - st.y) <= 128) {
          const { amount, crit } = playerDamage();
          damageEnemy(e, Math.round(amount * def.power), crit);
          hit++;
        }
      }
      if (hit === 0) showToast(`${def.name}: nenhum inimigo por perto.`);
    } else if (index === 1) {
      if (st.mana < def.mana) { showToast(`Mana insuficiente para ${def.name}.`); return; }
      if (st.hp >= maxHpFor(st.level, progressRef.current.heroClass)) { showToast("Sua vida já está cheia."); return; }
      st.mana -= def.mana; st.cds[1] = def.cd;
      const heal = Math.round(maxHpFor(st.level, progressRef.current.heroClass) * def.power);
      st.hp = Math.min(maxHpFor(st.level, progressRef.current.heroClass), st.hp + heal);
      st.effects.push({ kind: "heal", x: st.x, y: st.y, a: 0, t: 0 });
      st.floats.push({ x: st.x, y: st.y - 76, text: `+${heal}`, color: "#7ee08a", t: 0, big: true });
    } else {
      if (st.mana < def.mana) { showToast(`Mana insuficiente para ${def.name}.`); return; }
      st.mana -= def.mana; st.cds[2] = def.cd;
      st.dashAnim = 0.38;
      st.attackAnim = 0.42;
      const target = nearestEnemy(270);
      const angle = target
        ? Math.atan2(target.y - st.y, target.x - st.x)
        : [Math.PI, -Math.PI * 0.75, -Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4, Math.PI / 2, Math.PI * 0.75][st.dir] ?? 0;
      st.attackDir = dir8(Math.cos(angle) - Math.sin(angle), (Math.cos(angle) + Math.sin(angle)) * 0.5);
      st.dir = st.attackDir;
      st.effects.push({ kind: "dash", x: st.x, y: st.y, a: angle, t: 0 });
      const [nx, ny] = collide(st.x + Math.cos(angle) * 150, st.y + Math.sin(angle) * 150, 14);
      st.x = nx; st.y = ny;
      if (!progressRef.current.reduceMotion) {
        for (let i = 0; i < 10; i++) {
          st.dust.push({
            x: st.x - Math.cos(angle) * i * 13, y: st.y - Math.sin(angle) * i * 13,
            vx: -Math.cos(angle) * 26 + (Math.random() * 30 - 15),
            vy: -Math.sin(angle) * 26 + (Math.random() * 30 - 15),
            t: 0, life: 0.5 + Math.random() * 0.3, size: 6 + Math.random() * 7,
          });
        }
      }
      for (const e of st.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - st.x, e.y - st.y) <= 86) {
          const { amount, crit } = playerDamage();
          damageEnemy(e, Math.round(amount * def.power), crit);
        }
      }
    }
  }

  function drinkPotion() {
    const st = g.current;
    if (pausedRef.current || st.dead) return;
    if (st.potions <= 0) { showToast("Sem poções. Compre em Taperoá ou derrote inimigos."); return; }
    if (st.hp >= maxHpFor(st.level, progressRef.current.heroClass)) { showToast("Sua vida já está cheia."); return; }
    st.potions -= 1;
    const heal = Math.round(maxHpFor(st.level, progressRef.current.heroClass) * 0.5);
    st.hp = Math.min(maxHpFor(st.level, progressRef.current.heroClass), st.hp + heal);
    st.floats.push({ x: st.x, y: st.y - 76, text: `+${heal}`, color: "#7ee08a", t: 0, big: true });
    persistRef.current();
  }

  function computeNear() {
    const st = g.current;
    const obj = WORLD_PLACES[objectiveRef.current.objectivePlace] ?? VILA;
    const candidates: { kind: string; label: string; d: number; npc?: Npc; item?: Collectible; spot?: CavalcadeSpot }[] = [];
    const dObj = Math.hypot(st.x - obj.x, st.y - obj.y);
    if (dObj < 135) candidates.push({ kind: "objective", label: `Missão: ${objectiveRef.current.objectiveTitle}`, d: dObj });
    const dVila = Math.hypot(st.x - VILA.x, st.y - VILA.y);
    if (dVila < 150) {
      candidates.push({ kind: "rest", label: "Descansar em Taperoá (10 réis)", d: dVila + 30 });
      candidates.push({ kind: "shop", label: "Comprar poção de vida (15 réis)", d: dVila + 55 });
    }
    for (const npc of NPCS) {
      const d = Math.hypot(st.x - npc.x, st.y - npc.y);
      if (d < 95) candidates.push({ kind: "npc", label: `Falar com ${npc.name}`, d, npc });
    }
    for (const spot of CAVALCADE_SPOTS) {
      // Antes da vez dela, a cavalgada não está na estrada nem para
      // examinar; a onça mansa da varanda fica sempre.
      if (!cavalcadeRef.current && spot.id.startsWith("cavalgada-")) continue;
      const d = Math.hypot(st.x - spot.x, st.y - spot.y);
      const radius = spot.id === "cavalgada-cavaleiros" ? 145 : 118;
      if (d < radius) candidates.push({ kind: "cavalcade", label: `Examinar ${spot.label}`, d: d - 12, spot });
    }
    for (const item of COLLECTIBLES) {
      if (progressRef.current.collected.includes(item.id)) continue;
      const d = Math.hypot(st.x - item.x, st.y - item.y);
      if (d < 74) candidates.push({ kind: "item", label: `Examinar: ${item.label}`, d, item });
    }
    candidates.sort((a, b) => a.d - b.d);
    return candidates[0] ?? null;
  }

  function interact() {
    const near = nearRef.current;
    const st = g.current;
    if (!near || pausedRef.current) return;
    if (near.kind === "objective") {
      persistRef.current();
      onEnterScene();
      return;
    }
    if (near.kind === "shop") {
      if (st.gold < 15) {
        setDialogue({ name: "Venda de Taperoá", text: "«Poção de vida é 15 réis. Volta quando o bolso estiver mais cheio — ou quando derrubar algum jagunço por aí.»" });
        return;
      }
      st.gold -= 15;
      st.potions += 1;
      showToast(`Poção comprada. Você tem ${st.potions} na mochila.`);
      persistRef.current();
      return;
    }
    if (near.kind === "rest") {
      const cost = Math.min(10, st.gold);
      st.gold -= cost;
      st.hp = maxHpFor(st.level, progressRef.current.heroClass);
      st.mana = maxManaFor(st.level, progressRef.current.heroClass);
      st.minutes = 7 * 60;
      st.defeated.clear();
      st.loot = [];
      spawnEnemies();
      eventRef.current({ effects: {}, clearDefeated: true });
      setDialogue({
        name: "Descanso em Taperoá",
        text: `Você dorme numa rede em Taperoá, come cuscuz com café e acorda com o sino da igreja. Vida e mana restauradas${cost > 0 ? ` por ${cost} réis` : ""}. Os perigos da caatinga, porém, voltaram aos seus lugares.`,
      });
      persistRef.current();
      return;
    }
    if (near.kind === "npc" && near.npc) {
      const npc = near.npc;
      const first = !progressRef.current.talked.includes(npc.id);
      if (npc.id === "npc-quaderna") {
        // Quaderna conta o relato e prega o Quinto Império; o jogador
        // decide a postura diante dele. Os medidores viram reputação:
        // só a primeira escolha mexe neles, para não virar fazenda de
        // pontos; depois dá para mudar de postura sem efeito novo.
        setDialogue({
          name: npc.name,
          text: first ? npc.first : npc.again,
          choices: [
            {
              stance: "acreditar", label: "Acreditar no relato",
              hint: "O Quinto Império começa em quem crê",
              effects: { fe: 2, loucura: 1 }, effectLabel: "Fé +2 · Loucura +1",
              reply: "Os olhos de Quaderna acendem como lamparina em capela. «Então você também vê. A Pedra guarda o reino, a cavalgada foi o sinal, e nós — nós somos a prova viva de que o Quinto Império já começou. Vá, veja a estrada com olhos de quem crê, e volte para me contar.»",
            },
            {
              stance: "investigar", label: "Investigar antes de crer",
              hint: "Prova, rastro e testemunha",
              effects: { fama: 1, culpa: 1 }, effectLabel: "Fama +1 · Culpa +1",
              reply: "Quaderna sorri de lado, nem ofendido nem surpreso. «Investigue, pois. Pergunte ao vaqueiro pelo rastro, ao cantador pelo mote, à fazenda pela onça. Só cuidado: quem investiga meu relato costuma voltar com mais perguntas do que trouxe — e com fama de teimoso.»",
            },
            {
              stance: "ajudar", label: "Ajudar a contar e provar",
              hint: "Folheto, estrada e testemunha",
              effects: { fama: 2, fe: 1 }, effectLabel: "Fama +2 · Fé +1",
              reply: "«Ajuda!» Quaderna bate a mão no caderno como quem sela um pacto. «Então somos dois cronistas agora. Eu conto, você anda o sertão e traz o que viu: rastro, verso, jaula, pedra. A Gazeta imprime, Taparica risca, e o juiz que se prepare.»",
            },
            {
              stance: "desmascarar", label: "Desmascarar o exagero",
              hint: "Separar fato de floreio",
              effects: { culpa: 2, fama: 1 }, effectLabel: "Culpa +2 · Fama +1",
              reply: "Quaderna ergue o queixo, ofendido com elegância. «Desmascarar? Meu caro, a verdade sem floreio é só metade da verdade. Mas vá: procure a contradição, aperte as testemunhas. Se achar o fio solto, traga aqui — eu mesmo ponho no folheto, com seu nome.»",
            },
          ],
        });
        return;
      }
      if (first) eventRef.current({ effects: npc.effects, talkedId: npc.id });
      setDialogue({ name: npc.name, text: first ? npc.first : npc.again, chip: first ? npc.effectLabel : undefined });
      return;
    }
    if (near.kind === "cavalcade" && near.spot) {
      const spot = near.spot;
      const first = !progressRef.current.talked.includes(spot.id);
      if (first) {
        eventRef.current({ effects: spot.effects, talkedId: spot.id });
        gainXp(8);
      }
      setDialogue({ name: spot.name, text: first ? spot.first : spot.again, chip: first ? spot.effectLabel : undefined });
      persistRef.current();
      return;
    }
    if (near.kind === "item" && near.item) {
      const item = near.item;
      eventRef.current({ effects: item.effects, collectedId: item.id });
      gainXp(10);
      setDialogue({ name: item.label, text: item.text, chip: `${item.effectLabel} · +10 XP` });
      persistRef.current();
    }
  }
  function chooseStance(choice: NonNullable<NonNullable<typeof dialogue>["choices"]>[number]) {
    const first = !progressRef.current.talked.includes("npc-quaderna");
    eventRef.current({
      effects: first ? choice.effects : {},
      talkedId: "npc-quaderna",
      quadernaStance: choice.stance,
    });
    setDialogue({
      name: "Dom Pedro Dinis Ferreira-Quaderna",
      text: choice.reply,
      chip: first ? choice.effectLabel : "Postura registrada",
    });
  }
  const actionsRef = useRef({ attack, skill, drinkPotion, interact });
  actionsRef.current = { attack, skill, drinkPotion, interact };

  function revive() {
    const st = g.current;
    st.x = VILA.x; st.y = VILA.y + 95;
    st.hp = maxHpFor(st.level, progressRef.current.heroClass);
    st.mana = maxManaFor(st.level, progressRef.current.heroClass);
    st.gold = Math.max(0, st.gold - Math.round(st.gold * 0.1));
    st.dead = false;
    st.attackTargetId = null;
    setDead(false);
    showToast("Você acorda em Taperoá, com a cabeça doendo e a história maior do que o tombo.");
    persistRef.current();
  }

  // --- Laço principal: movimento, IA, combate, loot e desenho isométrico ---
  useEffect(() => {
    for (const [key, src] of Object.entries(IMG_SRC)) {
      // Só baixa a folha da aparência escolhida (as outras duas folhas de
      // herói são grandes e não entram nesta partida).
      if ((key === "heroAzul" || key === "heroBurel")
        && heroSheetKey(progressRef.current.heroAppearance) !== key) continue;
      const img = new Image();
      img.src = src;
      imagesRef.current[key] = img;
    }
    spawnEnemies();
    let raf = 0;
    let last = performance.now();
    let hudT = 0;

    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const st = g.current;
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (canvas && wrap) {
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        // Celular: teto de 1,5 no DPR (menos pixels para compor, sem
        // perder nitidez perceptível no sprite); desktop até 2.
        const dpr = Math.min(Math.min(w, h) < 600 ? 1.5 : 2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        if (!pausedRef.current && !st.dead) update(dt, now);
        draw(canvas, w, h, dpr, now / 1000);
      }
      hudT += dt;
      if (hudT > 0.12) {
        hudT = 0;
        const target = pausedRef.current ? null : nearestEnemy(250);
        const nextHud = {
          hp: Math.max(0, Math.round(st.hp)), mana: Math.round(st.mana),
          level: st.level, xp: st.xp, gold: st.gold, potions: st.potions,
          minutes: Math.floor(st.minutes),
          target: target
            ? { name: ENEMY_INFO[target.def.kind].name, level: target.def.level, hp: Math.max(0, Math.round(target.hp)), maxHp: target.maxHp }
            : null,
          cds: [...st.cds], explored: st.explored.size,
          inFurna: Math.hypot(st.x - 1175, st.y - 125) < 215,
        };
        // HUD em DOM só atualiza quando algo visível muda (evita
        // re-render do minimapa e dos botões a cada 120 ms).
        setHud((prev) => {
          const same = prev.hp === nextHud.hp && prev.mana === nextHud.mana
            && prev.level === nextHud.level && prev.xp === nextHud.xp
            && prev.gold === nextHud.gold && prev.potions === nextHud.potions
            && prev.minutes === nextHud.minutes && prev.explored === nextHud.explored
            && prev.inFurna === nextHud.inFurna
            && prev.cds.every((c, i) => Math.abs(c - (nextHud.cds[i] ?? 0)) < 0.05)
            && JSON.stringify(prev.target) === JSON.stringify(nextHud.target);
          return same ? prev : nextHud;
        });
        const near = pausedRef.current ? null : computeNear();
        nearRef.current = near;
        setNearLabel(near?.label ?? null);
        if (st.toastT > 0) {
          st.toastT -= 0.12;
          if (st.toastT <= 0) setToast(null);
        }
      }
      raf = requestAnimationFrame(loop);
    };

    function update(dt: number, now: number) {
      const st = g.current;
      const prevX = st.x;
      const prevY = st.y;
      st.attackCd = Math.max(0, st.attackCd - dt);
      for (let i = 0; i < st.cds.length; i++) st.cds[i] = Math.max(0, (st.cds[i] ?? 0) - dt);
      st.hurtT = Math.max(0, st.hurtT - dt);
      st.attackAnim = Math.max(0, st.attackAnim - dt);
      st.dashAnim = Math.max(0, st.dashAnim - dt);
      st.mana = Math.min(maxManaFor(st.level, progressRef.current.heroClass), st.mana + dt * 1.6);
      st.minutes = (st.minutes + dt * 3.2) % 1440;
      const night = dayPhase(st.minutes).night;

      // Área explorada para o minimapa.
      const cx = Math.floor(st.x / TILE);
      const cy = Math.floor(st.y / TILE);
      const cellNow = cy * 1000 + cx;
      if (cellNow !== st.exploredCell) {
        st.exploredCell = cellNow;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const gx = cx + dx;
          const gy = cy + dy;
          if (gx >= 0 && gy >= 0 && gx < WORLD_W / TILE && gy < WORLD_H / TILE) {
            st.explored.add(gy * (WORLD_W / TILE) + gx);
          }
        }
      }
      }

      // Movimento tipo Diablo: joystick, teclado, toque/segurar no chão
      // anda até lá, toque/segurar no inimigo persegue e ataca sem parar.
      let vx = joyRef.current.x;
      let vy = joyRef.current.y;
      const keys = keysRef.current;
      if (keys.has("left")) vx -= 1;
      if (keys.has("right")) vx += 1;
      if (keys.has("up")) vy -= 1;
      if (keys.has("down")) vy += 1;
      const joyMag = Math.min(1, Math.hypot(vx, vy));
      let wx = vx + vy;
      let wy = vy - vx;
      let speed = 130 + 115 * joyMag;
      if (joyMag > 0.12) {
        st.moveTarget = null;
        st.attackTargetId = null;
      } else if (st.attackTargetId) {
        const target = st.enemies.find((e) => e.def.id === st.attackTargetId && !e.dead);
        if (!target) st.attackTargetId = null;
        else {
          const d = Math.hypot(target.x - st.x, target.y - st.y);
          if (d <= 84) {
            wx = 0; wy = 0;
            actionsRef.current.attack();
          } else {
            wx = (target.x - st.x) / d;
            wy = (target.y - st.y) / d;
            speed = 245;
          }
        }
      } else if (st.moveTarget) {
        const dx = st.moveTarget.x - st.x;
        const dy = st.moveTarget.y - st.y;
        const d = Math.hypot(dx, dy);
        if (d < 14) st.moveTarget = null;
        else { wx = dx / d; wy = dy / d; speed = 245; }
      }
      const len = Math.hypot(wx, wy);
      st.moving = len > 0.12;
      if (st.moving) {
        const nx = st.x + (wx / Math.max(1, len)) * speed * dt;
        const ny = st.y + (wy / Math.max(1, len)) * speed * dt;
        const [cxp, cyp] = collide(nx, ny, 14);
        st.x = cxp; st.y = cyp;
      }

      // Direção em 8 vias e fase do passo pela distância percorrida.
      {
        const dxw = st.x - prevX;
        const dyw = st.y - prevY;
        const dist = Math.hypot(dxw, dyw);
        const svx = dxw - dyw;
        const svy = (dxw + dyw) * 0.5;
        const spd = dt > 0 ? Math.hypot(svx, svy) / dt : 0;
        st.speedSm += (spd - st.speedSm) * Math.min(1, dt * 14);
        if (dist > 0.05 && spd > 16) {
          st.walkPhase = (st.walkPhase + dist / 132) % 1;
          if (st.attackAnim <= 0) st.dir = dir8(svx, svy);
          const foot = Math.floor(st.walkPhase * 2);
          if (foot !== st.lastFoot) {
            st.lastFoot = foot;
            if (!progressRef.current.reduceMotion && st.speedSm > 70) {
              st.dust.push({
                x: st.x + (Math.random() * 14 - 7), y: st.y + (Math.random() * 9 - 4),
                vx: -dxw * 2 + (Math.random() * 20 - 10),
                vy: -dyw * 2 + (Math.random() * 20 - 10),
                t: 0, life: 0.45 + Math.random() * 0.25, size: 5 + Math.random() * 6,
              });
            }
          }
        }
        for (const d of st.dust) {
          d.t += dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
        }
        st.dust = st.dust.filter((d) => d.t < d.life);
      }

      // Loot no chão: passar por cima pega.
      for (const item of [...st.loot]) {
        item.t += dt;
        if (Math.hypot(item.x - st.x, item.y - st.y) < 48) {
          st.loot = st.loot.filter((l) => l.id !== item.id);
          if (item.kind === "gold") {
            st.gold += item.amount;
            st.floats.push({ x: st.x, y: st.y - 70, text: `+${item.amount} réis`, color: "#e3b94e", t: 0 });
          } else if (item.kind === "potion") {
            st.potions += 1;
            showToast(`Poção de vida pega. Você tem ${st.potions}.`);
          } else {
            eventRef.current({ effects: {}, gainItem: item.label });
            showToast(`${item.label} guardado na mochila.`);
          }
          persistRef.current();
        }
      }

      // Inimigos: percebem, cercam o personagem e se separam uns dos outros.
      const inSafeTown =
        Math.hypot(st.x - VILA.x, st.y - VILA.y) < 170 ||
        Math.hypot(st.x - 240, st.y - 980) < 155;
      for (const e of st.enemies) {
        e.flash = Math.max(0, e.flash - dt);
        e.attackT = Math.max(0, e.attackT - dt);
        if (e.dead) { e.deathT += dt; continue; }
        const inFurna = Math.hypot(e.x - 1175, e.y - 125) < 260;
        if (e.def.kind === "visagem" && !night && !inFurna) continue;
        e.attackCd = Math.max(0, e.attackCd - dt);
        const info = ENEMY_INFO[e.def.kind];
        const dPlayer = Math.hypot(st.x - e.x, st.y - e.y);
        const dHome = Math.hypot(e.homeX - e.x, e.homeY - e.y);
        const aggro = night || inFurna ? 255 : 212;
        let mx = 0, my = 0, espeed = 0;
        if (!inSafeTown && dPlayer < aggro && dHome < 440) {
          // Ponto de cerco ao redor do personagem, um ângulo para cada um.
          const tx = st.x + Math.cos(e.slot) * 46;
          const ty = st.y + Math.sin(e.slot) * 46;
          const dSlot = Math.hypot(tx - e.x, ty - e.y);
          if (dPlayer > 56 || dSlot > 30) {
            mx = (tx - e.x) / (dSlot || 1);
            my = (ty - e.y) / (dSlot || 1);
            espeed = info.speed;
          }
          if (dPlayer <= 60 && e.attackCd <= 0) {
            e.attackCd = 1.45;
            e.attackT = 0.4;
            e.dir = dir8((st.x - e.x) - (st.y - e.y), ((st.x - e.x) + (st.y - e.y)) * 0.5);
            const armor = 2 + Math.floor(st.level / 2)
              + (progressRef.current.inventory.includes("Medalha de São Sebastião") ? 2 : 0);
            const raw = info.dmg * (1 + (e.def.level - 1) * 0.35) * (night ? 1.15 : 1);
            const dmg = Math.max(1, Math.round(raw * (0.8 + Math.random() * 0.45) - armor));
            st.hp -= dmg;
            st.hurtT = 0.35;
            st.floats.push({ x: st.x, y: st.y - 82, text: `-${dmg}`, color: "#ff6b5e", t: 0, big: true });
            if (st.hp <= 0) {
              st.hp = 0;
              st.dead = true;
              setDead(true);
              persistRef.current();
            }
          }
        } else if (dHome > 26) {
          mx = (e.homeX - e.x) / (dHome || 1);
          my = (e.homeY - e.y) / (dHome || 1);
          espeed = info.speed * 0.55;
          if (dHome < 60) e.hp = Math.min(e.maxHp, e.hp + dt * 6);
        } else {
          e.wanderT -= dt;
          if (e.wanderT <= 0) {
            e.wanderT = 2 + Math.random() * 3;
            e.wanderA = Math.random() * Math.PI * 2;
          }
          mx = Math.cos(e.wanderA); my = Math.sin(e.wanderA);
          espeed = info.speed * 0.22;
        }
        // Separação entre inimigos próximos.
        for (const other of st.enemies) {
          if (other === e || other.dead) continue;
          const dx = e.x - other.x;
          const dy = e.y - other.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.01 && d < 44) {
            mx += (dx / d) * 0.7;
            my += (dy / d) * 0.7;
            if (espeed === 0) espeed = info.speed * 0.4;
          }
        }
        const mlen = Math.hypot(mx, my);
        e.moving = espeed > 5 && mlen > 0.05;
        if (e.moving) {
          const nx = e.x + (mx / mlen) * espeed * dt;
          const ny = e.y + (my / mlen) * espeed * dt;
          const [cxp, cyp] = collide(nx, ny, 13);
          const moved = Math.hypot(cxp - e.x, cyp - e.y);
          e.dir = dir8((cxp - e.x) - (cyp - e.y), ((cxp - e.x) + (cyp - e.y)) * 0.5);
          e.x = cxp; e.y = cyp;
          e.phase = (e.phase + moved / 118) % 1;
        }
      }
      if (st.enemies.some((e) => e.dead && e.deathT >= 0.85)) {
        st.enemies = st.enemies.filter((e) => !e.dead || e.deathT < 0.85);
      }
      for (const f of st.floats) f.t += dt;
      if (st.floats.some((f) => f.t >= 1.15)) st.floats = st.floats.filter((f) => f.t < 1.15);
      for (const f of st.effects) f.t += dt;
      if (st.effects.some((f) => f.t >= 0.45)) st.effects = st.effects.filter((f) => f.t < 0.45);

      if (now - st.lastSave > 6000) {
        st.lastSave = now;
        persistRef.current();
      }
    }

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") keysRef.current.add("left");
      else if (k === "arrowright" || k === "d") keysRef.current.add("right");
      else if (k === "arrowup" || k === "w") keysRef.current.add("up");
      else if (k === "arrowdown" || k === "s") keysRef.current.add("down");
      else if (k === " " || k === "j") actionsRef.current.attack();
      else if (k === "1") actionsRef.current.skill(0);
      else if (k === "2") actionsRef.current.skill(1);
      else if (k === "3") actionsRef.current.skill(2);
      else if (k === "q") actionsRef.current.drinkPotion();
      else if (k === "e" || k === "enter") actionsRef.current.interact();
      else return;
      if (k.startsWith("arrow") || k === " ") e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") keysRef.current.delete("left");
      if (k === "arrowright" || k === "d") keysRef.current.delete("right");
      if (k === "arrowup" || k === "w") keysRef.current.delete("up");
      if (k === "arrowdown" || k === "s") keysRef.current.delete("down");
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  function draw(canvas: HTMLCanvasElement, w: number, h: number, dpr: number, t: number) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const st = g.current;
    const zoom = w < 480 ? 1.0 : 1.16;
    const SX = 0.58 * zoom;
    const SY = 0.29 * zoom;
    const iso = (x: number, y: number) => ({ x: (x - y) * SX, y: (x + y) * SY });
    const cam = iso(st.x, st.y);
    const S = (x: number, y: number) => {
      const p = iso(x, y);
      return { x: w / 2 + p.x - cam.x, y: h / 2 + 24 + p.y - cam.y };
    };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = "#6e5a38";
    ctx.fillRect(0, 0, w, h);
    const img = (key: string) => {
      const image = imagesRef.current[key];
      return image && image.complete && image.naturalWidth > 0 ? image : null;
    };
    const calm = progressRef.current.reduceMotion;
    const night = dayPhase(st.minutes).night;

    // --- Chão em grade isométrica de losangos (tiles do Flare) ---
    // O terreno é estático: fica num canvas fora da tela maior que a
    // vista (margem de 192px) e só é redesenhado quando a câmera sai da
    // margem, muda o tamanho/zoom/DPR ou a imagem do chão termina de
    // carregar. No quadro normal é um único drawImage.
    const groundImg = img("ground");
    const tileW = TILE * 2 * SX;
    const tileH = TILE * 2 * SY;
    {
      const M = 192;
      const cacheW = w + 2 * M;
      const cacheH = h + 2 * M;
      const gc = groundCacheRef.current;
      const viewL = cam.x - w / 2;
      const viewT = cam.y - h / 2 - 24;
      const stale = !gc.canvas || gc.w !== cacheW || gc.h !== cacheH
        || gc.zoom !== zoom || gc.dpr !== dpr || gc.groundReady !== !!groundImg
        || viewL < gc.ox + 8 || viewT < gc.oy + 8
        || viewL + w > gc.ox + cacheW - 8 || viewT + h > gc.oy + cacheH - 8;
      if (stale) {
        gc.ox = Math.floor((viewL - M) / 64) * 64;
        gc.oy = Math.floor((viewT - M) / 32) * 32;
        gc.w = cacheW; gc.h = cacheH; gc.zoom = zoom; gc.dpr = dpr;
        gc.groundReady = !!groundImg;
        if (!gc.canvas) gc.canvas = document.createElement("canvas");
        gc.canvas.width = Math.round(cacheW * dpr);
        gc.canvas.height = Math.round(cacheH * dpr);
        const gctx = gc.canvas.getContext("2d");
        if (gctx) {
          gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          gctx.imageSmoothingEnabled = true;
          gctx.fillStyle = "#6e5a38";
          gctx.fillRect(0, 0, cacheW, cacheH);
          // Faixa de mundo coberta pelo cache (inversa do isométrico nos
          // cantos), para iterar só os losangos que podem aparecer.
          const inv = (sx: number, sy: number) => {
            const a = sx / SX;
            const b = sy / SY;
            return { x: (a + b) / 2, y: (b - a) / 2 };
          };
          const corners = [
            inv(gc.ox, gc.oy), inv(gc.ox + cacheW, gc.oy),
            inv(gc.ox, gc.oy + cacheH), inv(gc.ox + cacheW, gc.oy + cacheH),
          ];
          const gx0 = Math.max(-640, Math.floor(Math.min(...corners.map((c) => c.x)) / TILE) * TILE - TILE);
          const gx1 = Math.min(WORLD_W + 640, Math.ceil(Math.max(...corners.map((c) => c.x)) / TILE) * TILE + TILE);
          const gy0 = Math.max(-640, Math.floor(Math.min(...corners.map((c) => c.y)) / TILE) * TILE - TILE);
          const gy1 = Math.min(WORLD_H + 640, Math.ceil(Math.max(...corners.map((c) => c.y)) / TILE) * TILE + TILE);
          for (let gy = gy0; gy < gy1; gy += TILE) {
            for (let gx = gx0; gx < gx1; gx += TILE) {
              const cx = gx + TILE / 2;
              const cy = gy + TILE / 2;
              const ip = iso(cx, cy);
              const px = ip.x - gc.ox;
              const py = ip.y - gc.oy;
              if (px < -tileW || px > cacheW + tileW || py < -tileH || py > cacheH + tileH) continue;
              const dPath = distToPath(cx, cy);
              const dFurna = Math.hypot(cx - 1175, cy - 125);
              const dVila = Math.hypot(cx - VILA.x, cy - VILA.y);
              const dInq = Math.hypot(cx - 240, cy - 980);
              const dPedra = Math.hypot(cx - 1390, cy - 210);
              let set = "dry";
              if (dFurna < 225) set = "dark";
              else if (dVila < 205 || dInq < 180) set = "stone";
              else if (dPath < 46 || dPedra < 190) set = "sand";
              else if (dPath < 78 && hash2(gx, gy) > 0.45) set = "sand";
              const outside = cx < 0 || cy < 0 || cx > WORLD_W || cy > WORLD_H;
              if (outside) set = "dry";
              const spec = GROUND_ROWS[set] ?? GROUND_ROWS["dry"]!;
              const variant = Math.floor(hash2(gx * 1.3, gy * 2.1) * spec.count) % spec.count;
              if (groundImg) {
                gctx.drawImage(
                  groundImg, variant * 96, spec.row * 48, 96, 48,
                  px - tileW / 2 - 0.6, py - tileH / 2 - 0.3, tileW + 1.2, tileH + 0.6,
                );
                if (outside) {
                  gctx.beginPath();
                  gctx.moveTo(px, py - tileH / 2);
                  gctx.lineTo(px + tileW / 2, py);
                  gctx.lineTo(px, py + tileH / 2);
                  gctx.lineTo(px - tileW / 2, py);
                  gctx.closePath();
                  gctx.fillStyle = "rgba(52,40,22,0.45)";
                  gctx.fill();
                }
              } else {
                gctx.beginPath();
                gctx.moveTo(px, py - tileH / 2);
                gctx.lineTo(px + tileW / 2, py);
                gctx.lineTo(px, py + tileH / 2);
                gctx.lineTo(px - tileW / 2, py);
                gctx.closePath();
                gctx.fillStyle = set === "sand" ? "#c8a869" : set === "stone" ? "#8d8574" : set === "dark" ? "#4a463e" : "#8a7a48";
                gctx.fill();
              }
            }
          }
        }
      }
      if (gc.canvas) {
        ctx.drawImage(gc.canvas, gc.ox - viewL, gc.oy - viewT, cacheW, cacheH);
      }
    }

    // Açude
    {
      const p = S(1085, 300);
      const grad = ctx.createRadialGradient(p.x - 20 * zoom, p.y - 12 * zoom, 8, p.x, p.y, 96 * zoom);
      grad.addColorStop(0, "#4a86b8");
      grad.addColorStop(0.65, "#2c5f8f");
      grad.addColorStop(1, "#1d4468");
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 98 * zoom, 49 * zoom, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#9a7c4c";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 90 * zoom, 44 * zoom, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(220,240,255,0.5)";
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) {
        const hx = hash2(i * 31.7, 7.3);
        const hy = hash2(3.1, i * 17.3);
        const tw = calm ? 0.5 : 0.3 + 0.7 * Math.abs(Math.sin(t * 1.6 + i * 1.37));
        ctx.globalAlpha = 0.55 * tw;
        ctx.beginPath();
        const sx = p.x + (hx - 0.5) * 138 * zoom;
        const sy = p.y + (hy - 0.5) * 58 * zoom;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (10 + (i % 3) * 7) * zoom, sy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Nomes (personagens, inimigos, construções, lugares, loot) não são
    // desenhados na hora: entram numa fila e são desenhados por cima do
    // mundo no fim do quadro, desviando dos painéis do HUD (medidos no DOM
    // via data-hud) e das bordas da tela, para nunca ficarem escondidos
    // atrás do HUD, do minimapa ou do cartão de missão.
    type PendingLabel = {
      wx: number; wy: number; sx: number; sy: number;
      text: string; color: string; size: number; prio: number;
      bold?: boolean; pill?: boolean;
      barFrac?: number; barColor?: string;
      badge?: boolean; shield?: boolean;
    };
    const pendingLabels: PendingLabel[] = [];
    const label = (
      x: number, y: number, text: string, color = "#f4ead2", size = 12.5,
      opts: Partial<PendingLabel> = {},
    ) => {
      // Nome de quem está longe demais não entra: sem isso, dono fora da
      // tela puxava o rótulo para dentro, disputando espaço com o HUD.
      if (Math.hypot(x - st.x, y - st.y) > 430) return;
      const p = S(x, y);
      pendingLabels.push({
        wx: x, wy: y, sx: p.x, sy: p.y, text, color, size, prio: 3, ...opts,
      });
    };
    const drawLabels = () => {
      // Mede os painéis do HUD no DOM (cache curto; o cartão de alvo e o
      // de missão mudam de altura conforme o texto).
      const cache = hudRectsRef.current;
      if (t - cache.t > 0.12 || cache.w !== w || cache.h !== h) {
        const wrap = wrapRef.current;
        const base = canvas.getBoundingClientRect();
        cache.rects = wrap
          ? Array.from(wrap.querySelectorAll("[data-hud]")).map((el) => {
              const r = el.getBoundingClientRect();
              return {
                l: r.left - base.left, t: r.top - base.top,
                r: r.right - base.left, b: r.bottom - base.top,
              };
            })
          : [];
        cache.t = t; cache.w = w; cache.h = h;
      }
      const hudRects = cache.rects;
      type Box = { l: number; t: number; r: number; b: number };
      const placed: Box[] = [];
      const hits = (a: Box, b: Box, pad = 3) =>
        a.l < b.r + pad && a.r > b.l - pad && a.t < b.b + pad && a.b > b.t - pad;
      const inFurnaDark = Math.hypot(st.x - 1175, st.y - 125) < 300;
      const ordered = pendingLabels.sort((a, b) => a.prio - b.prio);
      for (const lb of ordered) {
        ctx.font = `${lb.bold ? "bold" : "600"} ${lb.size}px Georgia, serif`;
        const widthKey = `${lb.bold ? "b" : "6"}${lb.size}|${lb.text}`;
        let measured = textWidthRef.current.get(widthKey);
        if (measured === undefined) {
          measured = ctx.measureText(lb.text).width;
          if (textWidthRef.current.size > 400) textWidthRef.current.clear();
          textWidthRef.current.set(widthKey, measured);
        }
        const tw = lb.badge ? 20 * zoom : lb.shield ? 40 * zoom : measured;
        const bw = tw + (lb.pill ? 12 : 8);
        const bh = lb.badge ? 20 * zoom : lb.shield ? 52 * zoom
          : lb.size + 7 + (lb.barFrac !== undefined ? 12 : 0);
        const ox = lb.sx - bw / 2;
        const oy = lb.sy - bh + (lb.badge || lb.shield ? bh / 2 : 4);
        // Dono fora da tela: não desenha. Sem isso, nome de lugar longe
        // era puxado para dentro da tela com um fio cruzando a cena.
        if (lb.sx < -24 || lb.sx > w + 24 || lb.sy < -16 || lb.sy > h + 16) continue;
        if (ox + bw < -6 || ox > w + 6 || oy + bh < -6 || oy > h + 6) continue;
        const clampX = (x: number) => Math.max(4, Math.min(w - bw - 4, x));
        const clampY = (y: number) => Math.max(4, Math.min(h - bh - 4, y));
        const candidates: { x: number; y: number }[] = [
          { x: ox, y: oy },
          { x: clampX(ox), y: clampY(oy) },
        ];
        for (const r of hudRects) {
          candidates.push(
            { x: clampX(ox), y: r.b + 5 },
            { x: clampX(ox), y: r.t - bh - 5 },
            { x: r.l - bw - 5, y: clampY(oy) },
            { x: r.r + 5, y: clampY(oy) },
            { x: clampX(r.l), y: r.b + 5 },
            { x: clampX(r.r - bw), y: r.b + 5 },
          );
        }
        for (const dy of [bh + 3, -(bh + 3), 2 * (bh + 3), -2 * (bh + 3)]) {
          candidates.push({ x: clampX(ox), y: oy + dy });
        }
        let best: Box | null = null;
        let bestScore = Infinity;
        for (const c of candidates) {
          const box: Box = { l: c.x, t: c.y, r: c.x + bw, b: c.y + bh };
          const out = Math.max(0, 4 - box.l) + Math.max(0, box.r - (w - 4))
            + Math.max(0, 4 - box.t) + Math.max(0, box.b - (h - 4));
          const collisions = hudRects.filter((r) => hits(box, r)).length
            + placed.filter((r) => hits(box, r, 2)).length;
          const dist = Math.hypot(box.l - ox, box.t - oy);
          const score = collisions * 10000 + out * 500 + dist;
          if (score < bestScore) { bestScore = score; best = box; }
        }
        if (!best) continue;
        const cx = (best.l + best.r) / 2;
        const displaced = Math.hypot(best.l - ox, best.t - oy);
        // Selo e escudo deslocados demais viram enfeite flutuando sem dono:
        // melhor sumirem até o dono sair de trás do HUD.
        if (lb.badge && displaced > 110) continue;
        if (lb.shield && displaced > 210) continue;
        // Nome deslocado demais flutua longe do dono e confunde: some até
        // o dono entrar de verdade na tela ou sair de trás do HUD.
        if (!lb.badge && !lb.shield && displaced > 170) continue;
        placed.push(best);
        // Na furna escura, nome longe do Quaderna esmaece com o escuro.
        let alpha = 1;
        if (inFurnaDark) {
          const d = Math.hypot(lb.wx - st.x, lb.wy - st.y);
          alpha = Math.max(0.22, Math.min(1, 1 - (d - 260) / 320));
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        // Fio ligando o nome deslocado ao dono dele.
        if (displaced > 30 && displaced <= 190 && !lb.badge) {
          ctx.beginPath();
          ctx.moveTo(cx, (best.t + best.b) / 2);
          ctx.lineTo(lb.sx, lb.sy);
          ctx.strokeStyle = "rgba(20,14,6,0.6)";
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.strokeStyle = "rgba(227,185,78,0.75)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        if (lb.badge) {
          ctx.beginPath();
          ctx.arc(cx, (best.t + best.b) / 2, 10 * zoom, 0, Math.PI * 2);
          ctx.fillStyle = "#c9971c";
          ctx.fill();
          ctx.font = `bold ${14 * zoom}px Georgia, serif`;
          ctx.textAlign = "center";
          ctx.lineJoin = "round";
          ctx.lineWidth = 3.5 * zoom;
          ctx.strokeStyle = "#000000";
          ctx.strokeText("!", cx, (best.t + best.b) / 2 + 5 * zoom);
          ctx.fillStyle = "#ffffff";
          ctx.fillText("!", cx, (best.t + best.b) / 2 + 5 * zoom);
        } else if (lb.shield) {
          ctx.save();
          ctx.translate(cx, (best.t + best.b) / 2);
          ctx.scale(zoom, zoom);
          ctx.beginPath();
          ctx.moveTo(0, -24); ctx.lineTo(19, -17); ctx.lineTo(19, 7); ctx.lineTo(0, 27);
          ctx.lineTo(-19, 7); ctx.lineTo(-19, -17);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, -24, 0, 27);
          grad.addColorStop(0, "#c03a2a");
          grad.addColorStop(1, "#8a2418");
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = "rgba(244,234,210,0.9)";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = "bold 27px Georgia, serif";
          ctx.textAlign = "center";
          ctx.lineJoin = "round";
          ctx.lineWidth = 5;
          ctx.strokeStyle = "#000000";
          ctx.strokeText("!", 0, 11);
          ctx.fillStyle = "#ffffff";
          ctx.fillText("!", 0, 11);
          ctx.restore();
        } else {
          const baseline = best.t + lb.size + 2;
          if (lb.pill) {
            ctx.fillStyle = "rgba(16,12,6,0.72)";
            ctx.beginPath();
            ctx.roundRect(best.l, best.t + 1, bw, lb.size + 6, 4);
            ctx.fill();
          }
          ctx.font = `${lb.bold ? "bold" : "600"} ${lb.size}px Georgia, serif`;
          ctx.textAlign = "center";
          // Fonte branca com borda preta, proporcional ao tamanho do nome.
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.min(4.5, Math.max(3, lb.size * 0.3));
          ctx.strokeStyle = "rgba(0,0,0,0.95)";
          ctx.strokeText(lb.text, cx, baseline);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(lb.text, cx, baseline);
          if (lb.barFrac !== undefined) {
            const barW = 46;
            const barY = baseline + 4;
            ctx.fillStyle = "rgba(18,12,6,0.78)";
            ctx.beginPath();
            ctx.roundRect(cx - barW / 2 - 1.5, barY - 1.5, barW + 3, 8, 3);
            ctx.fill();
            ctx.fillStyle = "#40150f";
            ctx.fillRect(cx - barW / 2, barY, barW, 5);
            ctx.fillStyle = lb.barColor ?? "#c0392b";
            ctx.fillRect(cx - barW / 2, barY, barW * Math.max(0, Math.min(1, lb.barFrac)), 5);
          }
        }
        ctx.restore();
      }
    };
    const softShadow = (x: number, y: number, rx: number, alpha = 0.3) => {
      // Sombra suave a partir de um sprite radial pré-desenhado, em vez
      // de criar um gradiente novo para cada personagem/objeto.
      if (!shadowSpriteRef.current) {
        const spr = document.createElement("canvas");
        spr.width = 128; spr.height = 64;
        const sctx = spr.getContext("2d");
        if (sctx) {
          const grad = sctx.createRadialGradient(64, 32, 2, 64, 32, 62);
          grad.addColorStop(0, "rgba(26,18,8,0.32)");
          grad.addColorStop(1, "rgba(26,18,8,0)");
          sctx.save();
          sctx.translate(64, 32);
          sctx.scale(1, 0.5);
          sctx.translate(-64, -32);
          sctx.fillStyle = grad;
          sctx.fillRect(0, -32, 128, 128);
          sctx.restore();
        }
        shadowSpriteRef.current = spr;
      }
      const p = S(x, y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha / 0.32));
      ctx.drawImage(shadowSpriteRef.current, p.x - rx, p.y - rx * 0.42, rx * 2, rx * 0.84);
      ctx.restore();
    };
    // Objeto do atlas do Flare, ancorado no chão.
    const drawObj = (kind: string, x: number, y: number, scale: number, alpha = 1) => {
      const spec = OBJ[kind];
      const atlas = img("objects");
      if (!spec || !atlas) return;
      const [ox, oy, ow, oh, ax, ay] = spec;
      const p = S(x, y);
      const dw = ow * scale * zoom;
      const dh = oh * scale * zoom;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(atlas, ox, oy, ow, oh, p.x - ax * scale * zoom, p.y - ay * scale * zoom, dw, dh);
      ctx.restore();
    };
    // Folha de personagem do Flare: célula 128, âncora (64,112).
    const drawChar = (
      sheetKey: string, x: number, y: number, anim: string, dir: number,
      frame: number, size: number, alpha = 1, flash = false,
    ) => {
      const sheet = img(sheetKey);
      const p = S(x, y);
      softShadow(x, y + 3, size * 0.3, 0.32 * alpha);
      if (!sheet) return;
      const row = (ANIM_ROW[anim] ?? 0) + dir;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (flash) ctx.filter = "brightness(2.3) saturate(0.25)";
      ctx.drawImage(
        sheet, frame * 128, row * 128, 128, 128,
        p.x - size / 2, p.y - (112 / 128) * size, size, size,
      );
      ctx.restore();
    };
    const drawNpc = (npc: Npc) => {
      const sheet = img(npc.sheet);
      const p = S(npc.x, npc.y);
      const dPlayer = Math.hypot(st.x - npc.x, st.y - npc.y);
      const dir = dPlayer < 240
        ? dir8((st.x - npc.x) - (st.y - npc.y), ((st.x - npc.x) + (st.y - npc.y)) * 0.5)
        : npc.dir;
      softShadow(npc.x, npc.y + 3, 30 * zoom, 0.32);
      if (sheet) {
        const seq = [0, 1, 2, 3, 2, 1];
        const frame = calm ? 0 : seq[Math.floor(t * 1.5 + npc.x) % seq.length] ?? 0;
        const size = 100 * zoom;
        ctx.drawImage(sheet, frame * 128, dir * 128, 128, 128, p.x - size / 2, p.y - (112 / 128) * size, size, size);
      }
      label(npc.x, npc.y + 26, npc.name, "#f4ead2", 12.5, { prio: 1 });
      if (!progressRef.current.talked.includes(npc.id) && dPlayer < 430) {
        const bounce = calm ? 0 : Math.sin(t * 3) * 3;
        // O selo "!" também desvia do HUD, junto com o nome.
        pendingLabels.push({
          wx: npc.x, wy: npc.y,
          sx: p.x + 26 * zoom, sy: p.y - 82 * zoom + bounce,
          text: "!", color: "#241a0c", size: 14, prio: 1, badge: true,
        });
      }
    };

    type Pt = { x: number; y: number };
    const up = (p: Pt, dz: number): Pt => ({ x: p.x, y: p.y - dz * zoom });
    const lerp = (a: Pt, b: Pt, k: number): Pt => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const poly = (pts: Pt[], fill: string | CanvasGradient) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const line = (a: Pt, b: Pt, color: string, width: number) => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.lineCap = "butt";
    };
    const shade = (hex: string, amt: number) => {
      const n = parseInt(hex.slice(1), 16);
      const r = Math.max(0, Math.min(255, (n >> 16) + amt));
      const gg = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
      const bb = Math.max(0, Math.min(255, (n & 0xff) + amt));
      return `rgb(${r},${gg},${bb})`;
    };

    // Construção do sertão: parede caiada suave, fundação de pedra, telha
    // de barro com fileiras, venezianas, varanda e torre sineira. Some
    // (fica translúcida) quando o personagem passa atrás dela.
    const building = (b: BuildingDef) => {
      const behind = st.x > b.x - b.bw / 2 - 26 && st.x < b.x + b.bw / 2 + 26
        && st.y < b.y + b.bd / 2 && st.y > b.y - b.bd / 2 - 90;
      const alpha = behind ? 0.34 : 1;
      const wall = "#efe3c4";
      const seed = b.x * 3.1 + b.y * 1.7;
      const cornerB = S(b.x + b.bw / 2, b.y - b.bd / 2);
      const cornerC = S(b.x + b.bw / 2, b.y + b.bd / 2);
      const cornerD = S(b.x - b.bw / 2, b.y + b.bd / 2);
      ctx.save();
      ctx.globalAlpha = alpha;
      // Sombra suave projetada
      const shGrad = ctx.createRadialGradient(cornerC.x, cornerC.y, 10, cornerC.x, cornerC.y, b.bw * SX * 1.25);
      shGrad.addColorStop(0, "rgba(30,20,10,0.34)");
      shGrad.addColorStop(1, "rgba(30,20,10,0)");
      ctx.beginPath();
      ctx.ellipse(cornerC.x + 14 * zoom, cornerC.y + 6, b.bw * SX * 1.2, b.bw * SY * 0.95, 0, 0, Math.PI * 2);
      ctx.fillStyle = shGrad;
      ctx.fill();

      const facePt = (p1: Pt, p2: Pt, u: number, v: number): Pt => up(lerp(p1, p2, u), v);
      const faceQuad = (p1: Pt, p2: Pt, u0: number, u1: number, v0: number, v1: number, fill: string) =>
        poly([facePt(p1, p2, u0, v0), facePt(p1, p2, u1, v0), facePt(p1, p2, u1, v1), facePt(p1, p2, u0, v1)], fill);
      const archPoly = (p1: Pt, p2: Pt, u: number, du: number, v0: number, v1: number, fill: string) => {
        const pts: Pt[] = [facePt(p1, p2, u - du, v0), facePt(p1, p2, u - du, v1)];
        for (let i = 1; i < 8; i++) {
          const a = Math.PI - (i / 8) * Math.PI;
          pts.push(facePt(p1, p2, u + Math.cos(a) * du, v1 + Math.sin(a) * du * 52));
        }
        pts.push(facePt(p1, p2, u + du, v1), facePt(p1, p2, u + du, v0));
        poly(pts, fill);
      };
      const drawWindow = (p1: Pt, p2: Pt, faceLen: number, u: number, v0: number, v1: number) => {
        const du = 12 / faceLen;
        const lit = night && hash2(seed + u * 91, v0) > 0.25;
        const glass = lit ? "#ffca6a" : "#2e3d47";
        if (b.style === "igreja") {
          archPoly(p1, p2, u, du + 4 / faceLen, v0 - 3, v1, shade(b.trim, -16));
          archPoly(p1, p2, u, du, v0, v1, glass);
          line(facePt(p1, p2, u, v0), facePt(p1, p2, u, v1 + 9), shade(b.trim, -16), 2.4);
        } else {
          if (b.style === "casa" || b.style === "fazenda") {
            for (const side of [-1, 1]) {
              const su0 = side < 0 ? u - du - 16 / faceLen : u + du + 3 / faceLen;
              const su1 = side < 0 ? u - du - 3 / faceLen : u + du + 16 / faceLen;
              faceQuad(p1, p2, su0, su1, v0, v1, b.trim);
              for (let i = 1; i < 5; i++) {
                const v = v0 + ((v1 - v0) * i) / 5;
                line(facePt(p1, p2, su0, v), facePt(p1, p2, su1, v), "rgba(20,14,8,0.35)", 1.4);
              }
            }
          }
          faceQuad(p1, p2, u - du - 3 / faceLen, u + du + 3 / faceLen, v0 - 3, v1 + 3, shade(b.trim, -20));
          faceQuad(p1, p2, u - du, u + du, v0, v1, glass);
          if (!lit) {
            const rp = facePt(p1, p2, u - du * 0.4, v1 - 7);
            ctx.fillStyle = "rgba(200,228,255,0.5)";
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, 5 * zoom, 3 * zoom, -0.5, 0, Math.PI * 2);
            ctx.fill();
          }
          line(facePt(p1, p2, u, v0), facePt(p1, p2, u, v1), shade(b.trim, -20), 2.2);
          line(facePt(p1, p2, u - du, (v0 + v1) / 2), facePt(p1, p2, u + du, (v0 + v1) / 2), shade(b.trim, -20), 2.2);
          if (b.style === "inquerito") {
            for (const off of [-0.55, 0.55]) {
              line(facePt(p1, p2, u + du * off, v0), facePt(p1, p2, u + du * off, v1), "#333a40", 1.8);
            }
          }
        }
        faceQuad(p1, p2, u - du - 5 / faceLen, u + du + 5 / faceLen, v0 - 6, v0 - 3, "#a08a6a");
      };
      const drawDoor = (p1: Pt, p2: Pt, faceLen: number, u: number, height: number) => {
        const du = 14 / faceLen;
        const wood = "#6e4a2c";
        if (b.style === "igreja") {
          archPoly(p1, p2, u, du + 5 / faceLen, 0, height, shade(b.trim, -16));
          archPoly(p1, p2, u, du, 0, height, wood);
        } else {
          faceQuad(p1, p2, u - du - 4 / faceLen, u + du + 4 / faceLen, 0, height + 4, shade(b.trim, -20));
          faceQuad(p1, p2, u - du, u + du, 0, height, wood);
          faceQuad(p1, p2, u - du - 8 / faceLen, u + du + 8 / faceLen, height + 4, height + 10, "#4f3420");
        }
        for (const off of [-0.5, 0, 0.5]) {
          line(facePt(p1, p2, u + du * off, 2), facePt(p1, p2, u + du * off, height - 2), "rgba(24,14,6,0.4)", 1.6);
        }
        const knob = facePt(p1, p2, u + du * 0.6, height * 0.48);
        ctx.beginPath();
        ctx.arc(knob.x, knob.y, 2.6 * zoom, 0, Math.PI * 2);
        ctx.fillStyle = "#c9971c";
        ctx.fill();
      };
      const drawFace = (p1: Pt, p2: Pt, faceLen: number, base: string, faceSeed: number) => {
        // Fundação de pedra
        faceQuad(p1, p2, 0, 1, 0, 11, base === wall ? "#8d7a5f" : "#77644c");
        for (let wx = 18; wx < faceLen; wx += 24) {
          line(facePt(p1, p2, wx / faceLen, 0), facePt(p1, p2, wx / faceLen, 11), "rgba(30,20,10,0.35)", 1.4);
        }
        // Parede caiada com gradiente e manchas suaves
        const top = facePt(p1, p2, 0.5, b.bh);
        const bot = facePt(p1, p2, 0.5, 11);
        const grad = ctx.createLinearGradient(bot.x, bot.y, top.x, top.y);
        grad.addColorStop(0, shade(base, -22));
        grad.addColorStop(0.55, base);
        grad.addColorStop(1, shade(base, 10));
        faceQuad(p1, p2, 0, 1, 11, b.bh, grad as unknown as string);
        for (let i = 0; i < 12; i++) {
          const u = hash2(faceSeed + i * 13.7, i * 3.1);
          const v = 16 + hash2(i * 7.9, faceSeed + i) * (b.bh - 28);
          const p = facePt(p1, p2, u, v);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, (6 + hash2(i, faceSeed) * 10) * zoom, (4 + hash2(faceSeed, i) * 6) * zoom, 0, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 ? "rgba(150,118,78,0.13)" : "rgba(255,252,240,0.16)";
          ctx.fill();
        }
        const pil = b.style === "igreja" || b.style === "inquerito" ? shade(b.trim, 4) : shade(base, -24);
        faceQuad(p1, p2, 0, 9 / faceLen, 11, b.bh, pil);
        faceQuad(p1, p2, 1 - 9 / faceLen, 1, 11, b.bh, pil);
        faceQuad(p1, p2, 0, 1, b.bh - 8, b.bh, "rgba(34,22,12,0.26)");
        if (b.style === "igreja") faceQuad(p1, p2, 0, 1, b.bh - 15, b.bh - 9, b.trim);
      };

      drawFace(cornerD, cornerC, b.bw, wall, seed);
      drawFace(cornerC, cornerB, b.bd, shade(wall, -34), seed + 500);
      const winV0 = b.style === "fazenda" ? b.bh * 0.36 : b.bh * 0.4;
      const winV1 = b.style === "fazenda" ? b.bh * 0.6 : b.style === "igreja" ? b.bh * 0.78 : b.bh * 0.74;
      drawWindow(cornerD, cornerC, b.bw, 0.19, winV0, winV1);
      drawWindow(cornerD, cornerC, b.bw, 0.81, winV0, winV1);
      drawWindow(cornerC, cornerB, b.bd, 0.32, winV0, winV1);
      drawWindow(cornerC, cornerB, b.bd, 0.7, winV0, winV1);
      drawDoor(cornerD, cornerC, b.bw, 0.5, b.style === "igreja" ? 56 : b.style === "inquerito" ? 52 : 45);
      if (b.style === "igreja") {
        const p = facePt(cornerD, cornerC, 0.5, b.bh * 0.86);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11 * zoom, 0, Math.PI * 2);
        ctx.fillStyle = b.trim;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5 * zoom, 0, Math.PI * 2);
        ctx.fillStyle = night ? "#ffca6a" : "#2e3d47";
        ctx.fill();
      }
      if (b.style === "inquerito" || b.name === "Gazeta de Taperoá") {
        const sign = b.style === "inquerito" ? "CADEIA" : "GAZETA";
        faceQuad(cornerD, cornerC, 0.38, 0.62, b.bh * 0.76, b.bh * 0.9, "#2e3d47");
        const p = facePt(cornerD, cornerC, 0.5, b.bh * 0.83);
        ctx.font = `bold ${11 * zoom}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3 * zoom;
        ctx.strokeStyle = "#000000";
        ctx.strokeText(sign, p.x, p.y + 4 * zoom);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(sign, p.x, p.y + 4 * zoom);
      }
      if (b.porch) {
        poly(
          [S(b.x - b.bw / 2 + 2, b.y + b.bd / 2 + 2), S(b.x + b.bw / 2 - 2, b.y + b.bd / 2 + 2),
           S(b.x + b.bw / 2 + 6, b.y + b.bd / 2 + 42), S(b.x - b.bw / 2 - 6, b.y + b.bd / 2 + 42)],
          "#a8895e",
        );
        const attachV = b.bh * 0.7;
        const outerV = b.bh * 0.54;
        const pA = up(S(b.x - b.bw / 2 + 4, b.y + b.bd / 2), attachV);
        const pB = up(S(b.x + b.bw / 2 - 4, b.y + b.bd / 2), attachV);
        const pC = up(S(b.x + b.bw / 2 + 4, b.y + b.bd / 2 + 40), outerV);
        const pD = up(S(b.x - b.bw / 2 - 4, b.y + b.bd / 2 + 40), outerV);
        poly([pA, pB, pC, pD], shade(b.roof, -14));
        for (let i = 1; i < 9; i++) {
          line(lerp(pA, pB, i / 9), lerp(pD, pC, i / 9), "rgba(80,34,18,0.32)", 1.8);
        }
        line(pD, pC, shade(b.roof, -44), 4.5);
        for (const wx of [b.x - b.bw / 2 + 16, b.x - b.bw / 6, b.x + b.bw / 6, b.x + b.bw / 2 - 16]) {
          const ground = S(wx, b.y + b.bd / 2 + 36);
          line(ground, up(ground, outerV + 2), "#5f4026", 6.5);
        }
      }
      // Telhado de telha de barro
      const rh = Math.min(64, b.bd * 0.54);
      const ridgeL = up(S(b.x - b.bw / 2 - 12, b.y), b.bh + rh);
      const ridgeR = up(S(b.x + b.bw / 2 + 12, b.y), b.bh + rh);
      const eaveL = up(S(b.x - b.bw / 2 - 12, b.y + b.bd / 2 + 15), b.bh - 5);
      const eaveR = up(S(b.x + b.bw / 2 + 12, b.y + b.bd / 2 + 15), b.bh - 5);
      poly([up(cornerC, b.bh), up(cornerB, b.bh), up(S(b.x + b.bw / 2, b.y), b.bh + rh)], shade(wall, -22));
      const roofGrad = ctx.createLinearGradient(eaveL.x, eaveL.y, ridgeL.x, ridgeL.y);
      roofGrad.addColorStop(0, shade(b.roof, -26));
      roofGrad.addColorStop(0.6, b.roof);
      roofGrad.addColorStop(1, shade(b.roof, 22));
      poly([eaveL, eaveR, ridgeR, ridgeL], roofGrad);
      const rows = 7;
      for (let r = 1; r < rows; r++) {
        const k = r / rows;
        line(lerp(eaveL, ridgeL, k), lerp(eaveR, ridgeR, k), "rgba(84,36,20,0.42)", 2.2);
        line(lerp(eaveL, ridgeL, k + 0.03), lerp(eaveR, ridgeR, k + 0.03), "rgba(255,224,190,0.18)", 1.6);
      }
      const cols = Math.max(9, Math.round(b.bw / 16));
      for (let i = 0; i <= cols; i++) {
        line(lerp(eaveL, eaveR, i / cols), lerp(ridgeL, ridgeR, i / cols), "rgba(84,36,20,0.26)", 1.8);
      }
      line(eaveL, eaveR, shade(b.roof, -48), 5.5);
      line(ridgeL, ridgeR, shade(b.roof, 36), 6.5);
      if (b.chimney) {
        const base = lerp(lerp(eaveL, eaveR, 0.74), lerp(ridgeL, ridgeR, 0.74), 0.6);
        ctx.fillStyle = "#9a6a4a";
        ctx.fillRect(base.x - 10 * zoom, base.y - 40 * zoom, 20 * zoom, 44 * zoom);
        ctx.fillStyle = "#6e4a30";
        ctx.fillRect(base.x - 13 * zoom, base.y - 47 * zoom, 26 * zoom, 8 * zoom);
        for (let i = 0; i < 5; i++) {
          const frac = calm ? i / 5 : (t * 0.13 + i / 5) % 1;
          const sx = base.x + frac * 30 * zoom + Math.sin(t * 1.3 + i * 2.1) * 4;
          const sy = base.y - 54 * zoom - frac * 74 * zoom;
          const size = (8 + frac * 15) * zoom;
          const g2 = ctx.createRadialGradient(sx, sy, 1, sx, sy, size);
          g2.addColorStop(0, `rgba(236,230,218,${0.4 * (1 - frac)})`);
          g2.addColorStop(1, "rgba(236,230,218,0)");
          ctx.beginPath();
          ctx.arc(sx, sy, size, 0, Math.PI * 2);
          ctx.fillStyle = g2;
          ctx.fill();
        }
      }
      if (b.style === "inquerito") {
        const top = up(S(b.x, b.y), b.bh + rh + 52);
        line(up(S(b.x, b.y), b.bh + rh - 4), top, "#453222", 4);
        for (let i = 0; i < 4; i++) {
          const wave = calm ? 0 : Math.sin(t * 5 + i * 1.1) * 3;
          ctx.fillStyle = i % 2 === 0 ? "#2c5a8a" : "#a62b1f";
          ctx.beginPath();
          ctx.moveTo(top.x + 2 + i * 12 * zoom, top.y + 3 + wave);
          ctx.lineTo(top.x + 2 + (i + 1) * 12 * zoom, top.y + 3 + (calm ? 0 : Math.sin(t * 5 + (i + 1) * 1.1) * 3));
          ctx.lineTo(top.x + 2 + (i + 1) * 12 * zoom, top.y + 19 * zoom + (calm ? 0 : Math.sin(t * 5 + (i + 1) * 1.1) * 3));
          ctx.lineTo(top.x + 2 + i * 12 * zoom, top.y + 19 * zoom + wave);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (b.style === "igreja") {
        // Torre sineira
        const p = S(b.x, b.y);
        const tw = 32 * zoom;
        const baseY = p.y - (b.bh + 24) * zoom;
        const topY = p.y - (b.bh + 106) * zoom;
        ctx.fillStyle = "#eadbb8";
        ctx.fillRect(p.x - tw / 2, topY, tw, baseY - topY);
        ctx.fillStyle = "rgba(120,95,60,0.3)";
        ctx.fillRect(p.x + tw / 6, topY, tw / 3, baseY - topY);
        ctx.fillStyle = b.trim;
        ctx.fillRect(p.x - tw / 2, topY + 8 * zoom, tw, 6 * zoom);
        ctx.fillRect(p.x - tw / 2, baseY - 14 * zoom, tw, 6 * zoom);
        const bellW = 16 * zoom;
        const bellTop = topY + 22 * zoom;
        const bellBot = topY + 58 * zoom;
        ctx.beginPath();
        ctx.moveTo(p.x - bellW / 2, bellBot);
        ctx.lineTo(p.x - bellW / 2, bellTop + bellW / 2);
        ctx.arc(p.x, bellTop + bellW / 2, bellW / 2, Math.PI, 0);
        ctx.lineTo(p.x + bellW / 2, bellBot);
        ctx.closePath();
        ctx.fillStyle = "#232a31";
        ctx.fill();
        ctx.fillStyle = "#b08a3a";
        ctx.beginPath();
        ctx.moveTo(p.x - 5.5 * zoom, bellBot - 4 * zoom);
        ctx.lineTo(p.x - 3 * zoom, bellTop + 11 * zoom);
        ctx.lineTo(p.x + 3 * zoom, bellTop + 11 * zoom);
        ctx.lineTo(p.x + 5.5 * zoom, bellBot - 4 * zoom);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = b.trim;
        ctx.fillRect(p.x - tw / 2 - 5 * zoom, topY - 7 * zoom, tw + 10 * zoom, 8 * zoom);
        const spireTop = topY - 54 * zoom;
        poly(
          [{ x: p.x - tw / 2 - 4 * zoom, y: topY - 7 * zoom }, { x: p.x + tw / 2 + 4 * zoom, y: topY - 7 * zoom }, { x: p.x, y: spireTop }],
          shade(b.roof, -8),
        );
        poly(
          [{ x: p.x, y: topY - 7 * zoom }, { x: p.x + tw / 2 + 4 * zoom, y: topY - 7 * zoom }, { x: p.x, y: spireTop }],
          "rgba(50,20,10,0.3)",
        );
        ctx.strokeStyle = "#3a2c1c";
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(p.x, spireTop - 24 * zoom);
        ctx.lineTo(p.x, spireTop + 2);
        ctx.moveTo(p.x - 8 * zoom, spireTop - 16 * zoom);
        ctx.lineTo(p.x + 8 * zoom, spireTop - 16 * zoom);
        ctx.stroke();
      }
      ctx.restore();
      if (b.name) label(b.x, b.y + b.bd / 2 + (b.porch ? 68 : 34), b.name, "#f4ead2", 14);
    };

    // --- Itens ordenados por profundidade (x + y) ---
    type DrawItem = { depth: number; fn: () => void };
    const items: DrawItem[] = [];
    const push = (x: number, y: number, fn: () => void) => {
      // Só entra na fila (e na ordenação por profundidade) o que está
      // dentro da câmera com margem para construções altas e rótulos.
      const p = S(x, y);
      if (p.x < -340 || p.x > w + 340 || p.y < -380 || p.y > h + 180) return;
      items.push({ depth: x + y, fn });
    };

    const drawCacto = (x: number, y: number, s: number) => {
      const p = S(x, y);
      softShadow(x, y + 2, 22 * s * zoom, 0.28);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s * zoom, s * zoom);
      const grad = ctx.createLinearGradient(-9, 0, 9, 0);
      grad.addColorStop(0, "#4a7a44");
      grad.addColorStop(0.55, "#3c6638");
      grad.addColorStop(1, "#2c4f2a");
      ctx.fillStyle = grad;
      const column = (cx: number, top: number, bottom: number, r: number) => {
        ctx.beginPath();
        ctx.roundRect(cx - r, top, r * 2, bottom - top, r);
        ctx.fill();
      };
      column(0, -58, 0, 8);
      ctx.beginPath();
      ctx.roundRect(-23, -38, 16, 9, 4.5);
      ctx.fill();
      column(-18, -52, -30, 6);
      ctx.beginPath();
      ctx.roundRect(7, -30, 16, 9, 4.5);
      ctx.fill();
      column(18, -46, -22, 6);
      ctx.strokeStyle = "rgba(230,240,210,0.55)";
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 10; i++) {
        const sx = -5 + hash2(x + i, i) * 10;
        const sy = -54 + hash2(i, y + i) * 48;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 2.4, sy - 2.4);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -60, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = "#c94f6d";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -60, 2, 0, Math.PI * 2);
      ctx.fillStyle = "#e3b94e";
      ctx.fill();
      ctx.restore();
    };

    // --- A Estranha Cavalgada e o ambiente da estrada de Estaca-Zero ---
    // Rótulo em pílula acima da figura, só quando Quaderna está perto o
    // bastante para a tropa importar; desvia do HUD como os outros nomes.
    const screenLabel = (
      x: number, y: number, dy: number, text: string,
      color = "#f4ead2", size = 12.5, prio = 1,
    ) => {
      if (Math.hypot(st.x - x, st.y - y) > 400) return;
      const p = S(x, y);
      pendingLabels.push({
        wx: x, wy: y, sx: p.x, sy: p.y + dy * zoom,
        text, color, size, prio, bold: true, pill: true,
      });
    };
    const spotBadge = (spot: CavalcadeSpot, dy: number) => {
      if (progressRef.current.talked.includes(spot.id)) return;
      if (Math.hypot(st.x - spot.x, st.y - spot.y) > 380) return;
      const p = S(spot.x, spot.y);
      const bounce = calm ? 0 : Math.sin(t * 3 + spot.x) * 3;
      pendingLabels.push({
        wx: spot.x, wy: spot.y,
        sx: p.x + 44 * zoom, sy: p.y + dy * zoom + bounce,
        text: "!", color: "#241a0c", size: 14, prio: 1, badge: true,
      });
    };
    const spotById = (id: string) =>
      CAVALCADE_SPOTS.find((s) => s.id === id) ?? CAVALCADE_SPOTS[0]!;
    // Brilho de metal ao sol sertanejo (moedas, brochas, esporas, cristais).
    const gleam = (x: number, y: number, r: number, phase: number) => {
      const a = calm ? 0.55 : 0.2 + 0.8 * Math.max(0, Math.sin(t * 2.7 + phase));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = "#fff3c4";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
      ctx.moveTo(x - r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.6);
      ctx.moveTo(x + r * 0.6, y - r * 0.6); ctx.lineTo(x - r * 0.6, y + r * 0.6);
      ctx.stroke();
      ctx.restore();
    };
    const dustPuff = (x: number, y: number, r: number, phase: number) => {
      if (calm) return;
      const k = 0.5 + 0.5 * Math.sin(t * 1.9 + phase);
      ctx.beginPath();
      ctx.ellipse(x, y, r * (0.8 + k * 0.5), r * 0.42 * (0.8 + k * 0.5), 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(216,190,140,${0.16 + k * 0.14})`;
      ctx.fill();
    };
    // Oncinha heráldica da primeira bandeira.
    const miniJaguar = (x: number, y: number, s: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(12, -3, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(9, -6); ctx.lineTo(11, -10); ctx.lineTo(13, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-9, 3, 3, 7);
      ctx.fillRect(-3, 4, 3, 6);
      ctx.fillRect(5, 4, 3, 6);
      ctx.fillRect(9, 3, 3, 7);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.quadraticCurveTo(-17, -6, -15, -12);
      ctx.stroke();
      ctx.restore();
    };
    // Contra-arminho de prata: losango com três pingos.
    const ermine = (x: number, y: number, s: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -5); ctx.lineTo(3, 0); ctx.lineTo(0, 5); ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
      for (const dx of [-3.4, 0, 3.4]) {
        ctx.beginPath();
        ctx.arc(dx, 7.5, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };
    // Primeira bandeira: campo de ouro com três onças vermelhas e campo
    // preto semeado de contra-arminhos de prata, ondulando ao vento.
    const drawFirstFlag = (poleX: number, groundY: number) => {
      const topY = groundY - 158;
      ctx.strokeStyle = "#4a3220";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(poleX, groundY - 58);
      ctx.lineTo(poleX, topY);
      ctx.stroke();
      ctx.lineCap = "butt";
      const wave = (k: number) => (calm ? 0 : Math.sin(t * 3.4 + k * 2.6) * 3.2 * k);
      const fw = 86;
      const fh = 54;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(poleX, topY + 2);
      ctx.quadraticCurveTo(poleX + fw * 0.55, topY - 3 + wave(0.55), poleX + fw, topY + 4 + wave(1));
      ctx.lineTo(poleX + fw, topY + fh + wave(1));
      ctx.quadraticCurveTo(poleX + fw * 0.55, topY + fh + 5 + wave(0.55), poleX, topY + fh);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = "#171310";
      ctx.fillRect(poleX, topY - 6, fw / 2, fh + 14);
      const gold = ctx.createLinearGradient(poleX + fw / 2, topY, poleX + fw, topY + fh);
      gold.addColorStop(0, "#e3b94e");
      gold.addColorStop(1, "#b8861e");
      ctx.fillStyle = gold;
      ctx.fillRect(poleX + fw / 2, topY - 6, fw / 2, fh + 14);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 2; c++) {
          ermine(poleX + 11 + c * 21 + (r % 2) * 6, topY + 11 + r * 17, 0.95, "#e8e4da");
        }
      }
      miniJaguar(poleX + fw * 0.72, topY + 13, 0.95, "#a62b1f");
      miniJaguar(poleX + fw * 0.66, topY + 29, 0.95, "#a62b1f");
      miniJaguar(poleX + fw * 0.74, topY + 45, 0.95, "#a62b1f");
      ctx.fillStyle = "rgba(20,14,6,0.16)";
      ctx.fillRect(poleX + fw * 0.3, topY - 6, 7, fh + 14);
      ctx.fillRect(poleX + fw * 0.78, topY - 6, 6, fh + 14);
      ctx.restore();
      ctx.strokeStyle = "rgba(24,16,8,0.65)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(poleX, topY + 2);
      ctx.quadraticCurveTo(poleX + fw * 0.55, topY - 3 + wave(0.55), poleX + fw, topY + 4 + wave(1));
      ctx.lineTo(poleX + fw, topY + fh + wave(1));
      ctx.quadraticCurveTo(poleX + fw * 0.55, topY + fh + 5 + wave(0.55), poleX, topY + fh);
      ctx.closePath();
      ctx.stroke();
      gleam(poleX, topY - 3, 6, 1.3);
    };
    // Estandarte de Frei Simão: campo de goles, peças de ouro, chamas nos
    // cantos, sol de dezesseis raios em anel ao redor da pomba e coroa
    // real com globo e cruz abaixo. Mais alto que largo.
    const drawFreiBanner = (poleX: number, groundY: number) => {
      const topY = groundY - 172;
      ctx.strokeStyle = "#5a4026";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(poleX, groundY - 52);
      ctx.lineTo(poleX, topY);
      ctx.stroke();
      ctx.lineCap = "butt";
      const bw = 50;
      const bh = 76;
      const sway = calm ? 0 : Math.sin(t * 2.6) * 2.4;
      ctx.save();
      ctx.translate(poleX + 3, topY + 3);
      ctx.rotate(sway * 0.006);
      const red = ctx.createLinearGradient(0, 0, bw, bh);
      red.addColorStop(0, "#b03224");
      red.addColorStop(1, "#7e1f16");
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.roundRect(0, 0, bw, bh, 3);
      ctx.fill();
      ctx.strokeStyle = "#e3b94e";
      ctx.lineWidth = 2;
      ctx.strokeRect(3, 3, bw - 6, bh - 6);
      // Chamas de ouro nos quatro cantos.
      ctx.fillStyle = "#e3b94e";
      for (const [cx, cy, flip] of [[9, 12, 1], [bw - 9, 12, -1], [9, bh - 14, 1], [bw - 9, bh - 14, -1]] as const) {
        ctx.beginPath();
        ctx.moveTo(cx - 4 * flip, cy + 5);
        ctx.quadraticCurveTo(cx - 5 * flip, cy - 3, cx, cy - 8);
        ctx.quadraticCurveTo(cx + 5 * flip, cy - 3, cx + 4 * flip, cy + 5);
        ctx.quadraticCurveTo(cx, cy + 2, cx - 4 * flip, cy + 5);
        ctx.fill();
      }
      // Sol de dezesseis raios, centro vazio em anel, pomba em voo dentro.
      const sunX = bw / 2;
      const sunY = 30;
      ctx.strokeStyle = "#e3b94e";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r1 = 13;
        const r2 = i % 2 === 0 ? 20 : 16.5;
        ctx.beginPath();
        ctx.moveTo(sunX + Math.cos(a) * r1, sunY + Math.sin(a) * r1);
        ctx.lineTo(sunX + Math.cos(a) * r2, sunY + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.arc(sunX, sunY, 12.5, 0, Math.PI * 2);
      ctx.strokeStyle = "#e3b94e";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // Pomba em voo, de ouro claro.
      ctx.fillStyle = "#f4ead2";
      ctx.beginPath();
      ctx.ellipse(sunX, sunY + 2, 7, 3.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sunX - 2, sunY + 1);
      ctx.quadraticCurveTo(sunX - 9, sunY - 8, sunX - 13, sunY - 7);
      ctx.quadraticCurveTo(sunX - 7, sunY - 1, sunX - 3, sunY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sunX + 1, sunY);
      ctx.quadraticCurveTo(sunX + 6, sunY - 9, sunX + 11, sunY - 8);
      ctx.quadraticCurveTo(sunX + 7, sunY - 1, sunX + 3, sunY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sunX + 7.5, sunY - 1.5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      // Coroa real com globo e cruz, abaixo do sol.
      const crownY = bh - 17;
      ctx.fillStyle = "#e3b94e";
      ctx.beginPath();
      ctx.moveTo(sunX - 11, crownY + 7);
      ctx.lineTo(sunX - 9, crownY - 3);
      ctx.lineTo(sunX - 4, crownY + 2);
      ctx.lineTo(sunX, crownY - 6);
      ctx.lineTo(sunX + 4, crownY + 2);
      ctx.lineTo(sunX + 9, crownY - 3);
      ctx.lineTo(sunX + 11, crownY + 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(sunX - 11, crownY + 7, 22, 3.4);
      ctx.beginPath();
      ctx.arc(sunX, crownY - 10, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e3b94e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sunX, crownY - 19);
      ctx.lineTo(sunX, crownY - 12);
      ctx.moveTo(sunX - 3.4, crownY - 16.5);
      ctx.lineTo(sunX + 3.4, crownY - 16.5);
      ctx.stroke();
      ctx.restore();
      gleam(poleX, topY - 3, 6, 4.1);
    };
    // Cavalo arreado de medalhas e moedas com cavaleiro de couro — ou, no
    // caso de Frei Simão, de burel branco sem chapéu. Perfil voltado para
    // a estrada de Estaca-Zero, passo marcado no lugar e poeira nos cascos.
    const drawMounted = (
      x: number, y: number, horseColor: string, phase: number,
      opts: { habit?: boolean; flag?: "primeira" | "frei"; scale?: number } = {},
    ) => {
      const p = S(x, y);
      const sc = (opts.scale ?? 1) * zoom;
      softShadow(x, y + 4, 52 * sc, 0.3);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(sc, sc);
      const step = calm ? 0 : Math.sin(t * 3.1 + phase);
      const bob = calm ? 0 : Math.abs(Math.sin(t * 3.1 + phase)) * -2.2;
      dustPuff(-34, -1, 13, phase);
      dustPuff(34, -1, 12, phase + 2.2);
      const dark = shade(horseColor, -34);
      const light = shade(horseColor, 30);
      // Pernas (pares alternados) e rabo.
      ctx.strokeStyle = dark;
      ctx.lineWidth = 6.5;
      ctx.lineCap = "round";
      const leg = (hx: number, swing: number, lift: number) => {
        ctx.beginPath();
        ctx.moveTo(hx, -40 + bob);
        ctx.lineTo(hx + swing * 0.5, -20);
        ctx.lineTo(hx + swing, -2 - lift);
        ctx.stroke();
      };
      leg(-36, step * 9, Math.max(0, step) * 4);
      leg(-25, -step * 9, Math.max(0, -step) * 4);
      leg(27, -step * 9, Math.max(0, -step) * 4);
      leg(38, step * 9, Math.max(0, step) * 4);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-47, -58 + bob);
      ctx.quadraticCurveTo(-60, -44 + bob, -56, -18 + (calm ? 0 : Math.sin(t * 2.2 + phase) * 3));
      ctx.stroke();
      // Corpo, pescoço e cabeça.
      const bodyGrad = ctx.createLinearGradient(0, -72 + bob, 0, -34 + bob);
      bodyGrad.addColorStop(0, light);
      bodyGrad.addColorStop(0.55, horseColor);
      bodyGrad.addColorStop(1, dark);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, -52 + bob, 49, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(30, -66 + bob);
      ctx.quadraticCurveTo(48, -86 + bob, 60, -92 + bob);
      ctx.lineTo(76, -82 + bob);
      ctx.quadraticCurveTo(82, -76 + bob, 76, -71 + bob);
      ctx.lineTo(58, -68 + bob);
      ctx.quadraticCurveTo(46, -56 + bob, 40, -44 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(56, -92 + bob); ctx.lineTo(58, -102 + bob); ctx.lineTo(63, -93 + bob);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();
      // Crina.
      ctx.strokeStyle = dark;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(34, -68 + bob);
      ctx.quadraticCurveTo(46, -88 + bob, 58, -94 + bob);
      ctx.stroke();
      ctx.fillStyle = "#1c130a";
      ctx.beginPath();
      ctx.arc(64, -84 + bob, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(76, -75 + bob, 1.9, 0, Math.PI * 2);
      ctx.fill();
      // Arreios: peitoral e manta com medalhas e moedas faiscando.
      ctx.strokeStyle = "#4a2c14";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(38, -62 + bob);
      ctx.quadraticCurveTo(30, -44 + bob, 36, -34 + bob);
      ctx.stroke();
      ctx.fillStyle = opts.habit ? "#a62b1f" : "#2c5a8a";
      ctx.beginPath();
      ctx.roundRect(-20, -66 + bob, 42, 26, 5);
      ctx.fill();
      ctx.fillStyle = "#e3b94e";
      ctx.fillRect(-20, -45 + bob, 42, 3.4);
      ctx.fillStyle = "#5a3d24";
      ctx.beginPath();
      ctx.roundRect(-13, -74 + bob, 27, 11, 4);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const mx = -16 + i * 6.4;
        const my = -40 + bob + (i % 2) * 2;
        ctx.beginPath();
        ctx.arc(mx, my, 2.7, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? "#e8e4da" : "#e3b94e";
        ctx.fill();
        if (i % 3 === 0) gleam(mx, my, 5.5, phase + i * 1.7);
      }
      for (let i = 0; i < 4; i++) {
        const mx = 37 - i * 1.6;
        const my = -58 + bob + i * 6.5;
        ctx.beginPath();
        ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? "#e3b94e" : "#e8e4da";
        ctx.fill();
      }
      // Cavaleiro.
      const hipY = -72 + bob;
      const shoulderY = -102 + bob;
      const leather = "#6b3f22";
      const leatherDark = "#4a2c14";
      // Perna de trás e calça-perneira com placa no joelho.
      ctx.strokeStyle = leatherDark;
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, hipY + 4);
      ctx.lineTo(10, -50 + bob);
      ctx.lineTo(6, -28 + bob);
      ctx.stroke();
      if (opts.habit) {
        // Burel branco caindo dos dois lados do cavalo.
        const habitGrad = ctx.createLinearGradient(0, shoulderY, 0, -34 + bob);
        habitGrad.addColorStop(0, "#fbf6e8");
        habitGrad.addColorStop(1, "#ddd0b2");
        ctx.fillStyle = habitGrad;
        ctx.beginPath();
        ctx.moveTo(-13, shoulderY + 2);
        ctx.quadraticCurveTo(-24, -58 + bob, -20, -36 + bob);
        ctx.lineTo(16, -36 + bob);
        ctx.quadraticCurveTo(18, -66 + bob, 13, shoulderY + 2);
        ctx.quadraticCurveTo(0, shoulderY - 5, -13, shoulderY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(120,100,70,0.5)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-8, -66 + bob);
        ctx.quadraticCurveTo(-10, -50 + bob, -8, -38 + bob);
        ctx.moveTo(8, -66 + bob);
        ctx.quadraticCurveTo(10, -50 + bob, 9, -38 + bob);
        ctx.stroke();
        // Mosquetão às costas, correia atravessada no peito.
        ctx.strokeStyle = "#2e2118";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-17, shoulderY - 6);
        ctx.lineTo(14, -62 + bob);
        ctx.stroke();
        ctx.strokeStyle = "#453222";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-19, shoulderY - 11);
        ctx.lineTo(-13, shoulderY - 2);
        ctx.stroke();
        // Coração-de-Jesus de seda vermelha, sangrento e flamejante.
        const hx = 1;
        const hy = -92 + bob;
        ctx.fillStyle = "#b01e14";
        ctx.beginPath();
        ctx.moveTo(hx, hy + 10);
        ctx.bezierCurveTo(hx - 11, hy + 1, hx - 8, hy - 9, hx - 3.4, hy - 9);
        ctx.bezierCurveTo(hx - 1, hy - 9, hx, hy - 6, hx, hy - 4);
        ctx.bezierCurveTo(hx, hy - 6, hx + 1, hy - 9, hx + 3.4, hy - 9);
        ctx.bezierCurveTo(hx + 8, hy - 9, hx + 11, hy + 1, hx, hy + 10);
        ctx.fill();
        ctx.fillStyle = "#e86a2a";
        for (const fx of [-4.5, 0, 4.5]) {
          ctx.beginPath();
          ctx.moveTo(hx + fx - 2.2, hy - 9);
          ctx.quadraticCurveTo(hx + fx, hy - 17, hx + fx + 2.2, hy - 9);
          ctx.quadraticCurveTo(hx + fx, hy - 11, hx + fx - 2.2, hy - 9);
          ctx.fill();
        }
        ctx.strokeStyle = "rgba(90,10,6,0.8)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(hx - 3, hy - 2);
        ctx.lineTo(hx + 3, hy + 5);
        ctx.stroke();
        // Cinturão sertanejo com cartucheira e balas por cima do hábito.
        ctx.fillStyle = leatherDark;
        ctx.fillRect(-14, -74 + bob, 29, 7);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = "#c9971c";
          ctx.fillRect(-12 + i * 4.6, -73 + bob, 3, 5);
        }
        ctx.fillStyle = leather;
        ctx.beginPath();
        ctx.roundRect(9, -72 + bob, 10, 12, 2);
        ctx.fill();
      } else {
        // Gibão duro de pele de cabra, placas nos ombros, brochas de metal.
        const gibao = ctx.createLinearGradient(0, shoulderY, 0, hipY);
        gibao.addColorStop(0, "#7a4a28");
        gibao.addColorStop(1, "#4a2c14");
        ctx.fillStyle = gibao;
        ctx.beginPath();
        ctx.moveTo(-12, shoulderY + 2);
        ctx.quadraticCurveTo(0, shoulderY - 6, 13, shoulderY + 2);
        ctx.lineTo(11, hipY + 6);
        ctx.lineTo(-11, hipY + 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#8a6238";
        ctx.beginPath();
        ctx.ellipse(11, shoulderY + 5, 6.5, 4.6, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-11, shoulderY + 5, 6.5, 4.6, -0.4, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 5; i++) {
          const bx = -9 + i * 4.6;
          ctx.beginPath();
          ctx.arc(bx, hipY + 2, 2.1, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 ? "#e8e4da" : "#e3b94e";
          ctx.fill();
          if (i === 2) gleam(bx, hipY + 2, 5, phase + 0.8);
        }
        ctx.strokeStyle = "rgba(30,18,8,0.55)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, shoulderY + 2);
        ctx.lineTo(0, hipY + 5);
        ctx.stroke();
      }
      // Perna da frente: perneira de couro, placa no joelho, véstia
      // poeirenta na canela, sapatão e espora de estrela de fogo.
      ctx.strokeStyle = leather;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(0, hipY + 5);
      ctx.lineTo(17, -52 + bob);
      ctx.stroke();
      ctx.strokeStyle = "#a8895e";
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(17, -52 + bob);
      ctx.lineTo(13, -30 + bob);
      ctx.stroke();
      ctx.fillStyle = "#8a6238";
      ctx.beginPath();
      ctx.ellipse(17, -52 + bob, 5.6, 4.4, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = leatherDark;
      ctx.beginPath();
      ctx.roundRect(9, -33 + bob, 13, 6, 2.5);
      ctx.fill();
      gleam(7, -29 + bob, 5.5, phase + 2.6);
      // Braço e rédeas (ou a mão erguida segurando a bandeira/lança).
      ctx.strokeStyle = opts.habit ? "#efe4c8" : leather;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(8, shoulderY + 7);
      if (opts.flag) ctx.lineTo(25, -84 + bob);
      else ctx.lineTo(24, -76 + bob);
      ctx.stroke();
      ctx.fillStyle = "#c98a5e";
      ctx.beginPath();
      ctx.arc(opts.flag ? 25 : 24, (opts.flag ? -84 : -76) + bob, 3.6, 0, Math.PI * 2);
      ctx.fill();
      if (!opts.flag) {
        ctx.strokeStyle = "rgba(46,32,18,0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(24, -76 + bob);
        ctx.quadraticCurveTo(48, -72 + bob, 70, -78 + bob);
        ctx.stroke();
      }
      // Cabeça: Frei Simão sem chapéu; os outros de chapelão de couro de
      // abas largas e viradas, coroado de estrelas e moedas.
      ctx.fillStyle = "#c98a5e";
      ctx.beginPath();
      ctx.arc(2, shoulderY - 10, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2e2118";
      ctx.beginPath();
      ctx.arc(6.5, shoulderY - 11, 1.5, 0, Math.PI * 2);
      ctx.fill();
      if (opts.habit) {
        ctx.fillStyle = "#3a2a1a";
        ctx.beginPath();
        ctx.arc(0, shoulderY - 14, 8.6, Math.PI * 0.95, Math.PI * 1.95);
        ctx.quadraticCurveTo(2, shoulderY - 19, -8, shoulderY - 13);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#5a3d24";
        ctx.beginPath();
        ctx.ellipse(2, shoulderY - 16, 21, 5.6, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#6b4a2c";
        ctx.beginPath();
        ctx.roundRect(-8, shoulderY - 27, 20, 12, 5);
        ctx.fill();
        ctx.fillStyle = "#4a2c14";
        ctx.fillRect(-8, shoulderY - 18, 20, 3.4);
        for (let i = 0; i < 5; i++) {
          const cx = -14 + i * 8;
          ctx.beginPath();
          ctx.arc(cx, shoulderY - 17.5 + Math.abs(i - 2) * 1.1, 2.3, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 ? "#e8e4da" : "#e3b94e";
          ctx.fill();
        }
        for (const cx of [-4, 2, 8]) {
          ctx.beginPath();
          ctx.arc(cx, shoulderY - 22, 2, 0, Math.PI * 2);
          ctx.fillStyle = "#e3b94e";
          ctx.fill();
        }
        gleam(2, shoulderY - 22, 5.5, phase + 1.1);
        // Jugular com moedas.
        ctx.strokeStyle = "#4a2c14";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6, shoulderY - 15);
        ctx.quadraticCurveTo(-4, shoulderY - 4, 1, shoulderY - 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-3.4, shoulderY - 7, 2, 0, Math.PI * 2);
        ctx.fillStyle = "#e3b94e";
        ctx.fill();
      }
      if (opts.flag === "primeira") drawFirstFlag(26, 0);
      if (opts.flag === "frei") drawFreiBanner(27, 0);
      ctx.restore();
    };
    // Ave de rapina pousada na travessa, presa pelos pés à argola.
    const drawRaptor = (x: number, y: number, carcara: boolean, phase: number) => {
      const bob = calm ? 0 : Math.sin(t * 2.4 + phase) * 1.6;
      ctx.save();
      ctx.translate(x, y);
      // Pés amarrados e argola pregada na madeira.
      ctx.strokeStyle = "#3a2a1a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-3, -12);
      ctx.lineTo(-2, 0);
      ctx.moveTo(3, -12);
      ctx.lineTo(2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 1.5, 3, 0, Math.PI * 2);
      ctx.strokeStyle = "#6e6a62";
      ctx.stroke();
      // Cauda e corpo.
      ctx.fillStyle = carcara ? "#2e2a26" : "#6e4a2c";
      ctx.beginPath();
      ctx.moveTo(-4, -18);
      ctx.lineTo(-9, -4);
      ctx.lineTo(-1, -6);
      ctx.closePath();
      ctx.fill();
      const bodyGrad = ctx.createLinearGradient(0, -34, 0, -10);
      bodyGrad.addColorStop(0, carcara ? "#453f38" : "#8a6238");
      bodyGrad.addColorStop(1, carcara ? "#211d1a" : "#54381e");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, -21, 8.5, 12.5, 0.18, 0, Math.PI * 2);
      ctx.fill();
      // Asa dobrada.
      ctx.fillStyle = carcara ? "#17140f" : "#453016";
      ctx.beginPath();
      ctx.ellipse(-2.5, -21, 5, 10, 0.3, 0, Math.PI * 2);
      ctx.fill();
      if (!carcara) {
        ctx.strokeStyle = "rgba(244,234,210,0.5)";
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-6, -27 + i * 5);
          ctx.lineTo(1, -24 + i * 5);
          ctx.stroke();
        }
      }
      // Cabeça: carcará de cara clara e bico laranja; gavião de bico curvo.
      ctx.fillStyle = carcara ? "#e8dcc2" : "#7a5636";
      ctx.beginPath();
      ctx.arc(4.5, -35 + bob, 5.6, 0, Math.PI * 2);
      ctx.fill();
      if (carcara) {
        ctx.fillStyle = "#211d1a";
        ctx.beginPath();
        ctx.arc(3.4, -38 + bob, 4.6, Math.PI * 0.9, Math.PI * 1.9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = carcara ? "#e07820" : "#2e2118";
      ctx.beginPath();
      ctx.moveTo(9, -37 + bob);
      ctx.quadraticCurveTo(14, -35 + bob, 11, -31 + bob);
      ctx.quadraticCurveTo(9, -33 + bob, 8, -34 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#14100c";
      ctx.beginPath();
      ctx.arc(6, -36 + bob, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    // Segundo matinador a pé, com o varapau e a travessa de aves.
    const drawSecondMatinador = (spot: CavalcadeSpot) => {
      const p = S(spot.x, spot.y);
      softShadow(spot.x, spot.y + 3, 30 * zoom, 0.32);
      const sheet = img("npcVaqueiro");
      if (sheet) {
        const seq = [0, 1, 2, 3, 2, 1];
        const frame = calm ? 0 : seq[Math.floor(t * 1.5 + spot.x) % seq.length] ?? 0;
        const size = 92 * zoom;
        ctx.drawImage(sheet, frame * 128, 5 * 128, 128, 128, p.x - size / 2, p.y - (112 / 128) * size, size, size);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(zoom, zoom);
      dustPuff(6, -1, 11, 0.7);
      // Varapau pesado e travessa mais curta no topo.
      ctx.strokeStyle = "#4a3220";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(24, -6);
      ctx.lineTo(24, -148);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-26, -142);
      ctx.lineTo(74, -142);
      ctx.stroke();
      ctx.lineCap = "butt";
      const birds: [number, boolean][] = [
        [-18, false], [-2, true], [14, false], [30, true], [46, false], [63, true],
      ];
      birds.forEach(([bx, carcara], i) => drawRaptor(bx, -144, carcara, i * 1.9));
      ctx.restore();
      screenLabel(spot.x, spot.y, -196, "Segundo matinador · gaviões e carcarás", "#f4ead2", 12, 1);
      spotBadge(spot, -168);
    };
    // Onça de jaula em perfil, andando de um lado para o outro.
    const drawCagedJaguar = (kind: "pintada" | "parda" | "negra", phase: number) => {
      const pace = calm ? 0 : Math.sin(t * 0.9 + phase) * 7;
      const stride = calm ? 0 : Math.sin(t * 3.4 + phase) * 6;
      ctx.save();
      ctx.translate(pace, 0);
      const base = kind === "pintada" ? "#d9a03c" : kind === "parda" ? "#b8895a" : "#211c1a";
      const dark = kind === "pintada" ? "#a87424" : kind === "parda" ? "#8a6238" : "#100d0c";
      const light = kind === "pintada" ? "#f0c268" : kind === "parda" ? "#d3ab7a" : "#3a3230";
      ctx.strokeStyle = dark;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      const leg = (hx: number, swing: number) => {
        ctx.beginPath();
        ctx.moveTo(hx, -52);
        ctx.lineTo(hx + swing, -36);
        ctx.stroke();
      };
      leg(-30, stride);
      leg(-20, -stride);
      leg(24, -stride);
      leg(33, stride);
      ctx.strokeStyle = base;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(-42, -66);
      ctx.quadraticCurveTo(-56, -58, -52, -42 + (calm ? 0 : Math.sin(t * 2 + phase) * 3));
      ctx.stroke();
      const grad = ctx.createLinearGradient(0, -82, 0, -46);
      grad.addColorStop(0, light);
      grad.addColorStop(0.6, base);
      grad.addColorStop(1, dark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -64, 44, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      if (kind === "negra") {
        // Lombo pardo sobre a espinha.
        ctx.strokeStyle = "rgba(150,104,62,0.9)";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(-38, -78);
        ctx.quadraticCurveTo(0, -86, 36, -78);
        ctx.stroke();
      }
      if (kind === "parda") {
        ctx.fillStyle = "rgba(244,234,210,0.55)";
        ctx.beginPath();
        ctx.ellipse(2, -52, 30, 9, 0, 0, Math.PI);
        ctx.fill();
      }
      // Cabeça.
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(43, -74, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(54, -68, 8, 5.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = light;
      ctx.fill();
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.moveTo(34, -84); ctx.lineTo(37, -94); ctx.lineTo(43, -85);
      ctx.moveTo(46, -86); ctx.lineTo(51, -94); ctx.lineTo(54, -84);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = kind === "negra" ? "#e86a2a" : "#a62b1f";
      ctx.beginPath();
      ctx.arc(48, -76, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2e2118";
      ctx.beginPath();
      ctx.arc(60, -69, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Manchas: pretas e tons vermelhos na pintada; luminosas meio
      // pretas meio vermelhas na negra; nenhuma na parda.
      if (kind !== "parda") {
        const spots: [number, number, number][] = [
          [-30, -72, 4.4], [-14, -60, 3.8], [2, -74, 4.6], [16, -60, 3.6],
          [28, -72, 3.4], [-22, -56, 3], [8, -56, 3.2], [-38, -62, 3.2],
        ];
        for (const [sx, sy, r] of spots) {
          if (kind === "pintada") {
            ctx.fillStyle = "rgba(166,43,31,0.5)";
            ctx.beginPath();
            ctx.arc(sx + 2, sy + 2, r + 2.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "rgba(30,20,10,0.88)";
          } else {
            ctx.fillStyle = "rgba(200,60,30,0.75)";
            ctx.beginPath();
            ctx.arc(sx, sy, r + 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "rgba(8,6,6,0.92)";
          }
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(sx + r * 0.9, sy - r * 0.7, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };
    // Par de pavões: macho de cauda aberta ao sol, fêmea discreta.
    const drawPeacocks = (phase: number) => {
      const sway = calm ? 0 : Math.sin(t * 1.4 + phase) * 2;
      ctx.save();
      // Leque iridescente do macho.
      ctx.translate(-16, -38);
      for (let i = 0; i < 13; i++) {
        const a = Math.PI * (0.08 + (i / 12) * 0.84);
        const fx = Math.cos(a) * -46 + sway * (i / 12);
        const fy = -Math.sin(a) * 52;
        ctx.strokeStyle = i % 2 ? "#1d7a6e" : "#2c9a5a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(fx * 0.55, fy * 0.6, fx, fy);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(fx, fy, 5.4, 7.4, a - Math.PI / 2, 0, Math.PI * 2);
        ctx.fillStyle = "#1d6e8a";
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(fx, fy, 3.2, 4.6, a - Math.PI / 2, 0, Math.PI * 2);
        ctx.fillStyle = "#2ca86e";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = "#e3b94e";
        ctx.fill();
      }
      ctx.restore();
      // Corpo do macho.
      ctx.fillStyle = "#1d4e89";
      ctx.beginPath();
      ctx.ellipse(-14, -48, 15, 10, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1d4e89";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, -54);
      ctx.quadraticCurveTo(2, -68, 4, -76);
      ctx.stroke();
      ctx.fillStyle = "#2c6eb8";
      ctx.beginPath();
      ctx.arc(5, -78, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#2ca86e";
      ctx.lineWidth = 1.8;
      for (const dx of [-3, 0, 3]) {
        ctx.beginPath();
        ctx.moveTo(5, -82);
        ctx.lineTo(5 + dx, -90);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(5 + dx, -91, 1.9, 0, Math.PI * 2);
        ctx.fillStyle = "#2ca86e";
        ctx.fill();
      }
      ctx.fillStyle = "#14100c";
      ctx.beginPath();
      ctx.arc(7, -79, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#6e5a44";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-18, -40); ctx.lineTo(-18, -34);
      ctx.moveTo(-9, -40); ctx.lineTo(-9, -34);
      ctx.stroke();
      // Fêmea.
      ctx.fillStyle = "#8a7a5e";
      ctx.beginPath();
      ctx.ellipse(34, -48, 14, 9.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6e5f48";
      ctx.beginPath();
      ctx.moveTo(22, -52);
      ctx.lineTo(6, -42);
      ctx.lineTo(24, -40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#3f7a6e";
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(44, -54);
      ctx.quadraticCurveTo(49, -66, 50, -72);
      ctx.stroke();
      ctx.fillStyle = "#8a7a5e";
      ctx.beginPath();
      ctx.arc(51, -74, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#14100c";
      ctx.beginPath();
      ctx.arc(53, -75, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#6e5a44";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(30, -40); ctx.lineTo(30, -34);
      ctx.moveTo(39, -40); ctx.lineTo(39, -34);
      ctx.stroke();
    };
    // Burro tosado e escovado, arreios cigano-sertanejos.
    const drawDonkey = (x: number, y: number, phase: number) => {
      const step = calm ? 0 : Math.sin(t * 3 + phase) * 5;
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = "#6e6258";
      ctx.lineWidth = 5.5;
      ctx.lineCap = "round";
      const leg = (hx: number, swing: number) => {
        ctx.beginPath();
        ctx.moveTo(hx, -30);
        ctx.lineTo(hx + swing, -2);
        ctx.stroke();
      };
      leg(-24, step);
      leg(-15, -step);
      leg(18, -step);
      leg(26, step);
      const grad = ctx.createLinearGradient(0, -56, 0, -26);
      grad.addColorStop(0, "#a89a8a");
      grad.addColorStop(1, "#776a5c");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -42, 34, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(22, -52);
      ctx.quadraticCurveTo(36, -64, 44, -66);
      ctx.lineTo(56, -58);
      ctx.quadraticCurveTo(58, -52, 52, -50);
      ctx.lineTo(38, -48);
      ctx.quadraticCurveTo(30, -40, 28, -32);
      ctx.closePath();
      ctx.fill();
      // Orelhas compridas e focinho claro.
      ctx.fillStyle = "#8a7c6c";
      ctx.beginPath();
      ctx.ellipse(40, -76, 3.6, 11, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(47, -75, 3.6, 11, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8dcc8";
      ctx.beginPath();
      ctx.ellipse(53, -54, 6.5, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1c130a";
      ctx.beginPath();
      ctx.arc(46, -62, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#5a4f44";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-33, -50);
      ctx.quadraticCurveTo(-42, -38, -39, -20);
      ctx.stroke();
      // Arreios coloridos com moedas.
      ctx.strokeStyle = "#a62b1f";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(24, -54);
      ctx.quadraticCurveTo(18, -40, 22, -28);
      ctx.stroke();
      ctx.strokeStyle = "#2c5a8a";
      ctx.beginPath();
      ctx.moveTo(-6, -57);
      ctx.quadraticCurveTo(-8, -42, -5, -28);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-14 + i * 9, -30, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? "#e8e4da" : "#e3b94e";
        ctx.fill();
      }
      gleam(22, -42, 5, phase + 1.4);
      ctx.restore();
    };
    // Carro de jaula da tropa.
    const drawCageCart = (spot: CavalcadeSpot, kind: "pintada" | "parda" | "pavoes" | "negra") => {
      const p = S(spot.x, spot.y);
      softShadow(spot.x, spot.y + 4, 74 * zoom, 0.3);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(zoom * 0.9, zoom * 0.9);
      dustPuff(-46, -2, 14, spot.x);
      dustPuff(46, -2, 13, spot.y);
      if (kind === "pintada") {
        // Dois burros tosados e escovados puxando o carro.
        ctx.strokeStyle = "#5a4026";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(56, -36);
        ctx.lineTo(96, -30);
        ctx.moveTo(56, -28);
        ctx.lineTo(98, -16);
        ctx.stroke();
        drawDonkey(104, -8, 0.4);
        drawDonkey(122, 8, 2.5);
      } else {
        // Varais apoiados: a tropa está parada na estrada.
        ctx.strokeStyle = "#5a4026";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(56, -34);
        ctx.lineTo(94, -4);
        ctx.moveTo(56, -26);
        ctx.lineTo(88, -2);
        ctx.stroke();
        ctx.lineCap = "butt";
      }
      // Rodas de raios.
      const wheel = (wx: number, wy: number, r: number) => {
        ctx.beginPath();
        ctx.arc(wx, wy, r, 0, Math.PI * 2);
        ctx.strokeStyle = "#4a3220";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = "#6e4a2c";
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + (calm ? 0 : t * 0.25);
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + Math.cos(a) * r, wy + Math.sin(a) * r);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(wx, wy, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#8a6238";
        ctx.fill();
      };
      wheel(-40, -16, 17);
      wheel(42, -14, 19);
      // Estrado de tábuas.
      ctx.fillStyle = "#7a5636";
      ctx.beginPath();
      ctx.roundRect(-64, -38, 128, 13, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(40,24,10,0.5)";
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(-64 + i * 21, -38);
        ctx.lineTo(-64 + i * 21, -25);
        ctx.stroke();
      }
      // Animal dentro, antes das grades.
      if (kind === "pavoes") drawPeacocks(spot.x);
      else drawCagedJaguar(kind, spot.x * 0.01);
      // Jaula: grades verticais e horizontais, cantos reforçados.
      ctx.strokeStyle = "rgba(52,44,38,0.92)";
      ctx.lineWidth = 3;
      for (let i = 0; i <= 9; i++) {
        const bx = -58 + i * 13;
        ctx.beginPath();
        ctx.moveTo(bx, -36);
        ctx.lineTo(bx, -104);
        ctx.stroke();
      }
      for (const by of [-104, -82, -60, -38]) {
        ctx.beginPath();
        ctx.moveTo(-60, by);
        ctx.lineTo(60, by);
        ctx.stroke();
      }
      ctx.strokeStyle = "#3a2c1c";
      ctx.lineWidth = 5;
      ctx.strokeRect(-60, -106, 120, 70);
      // Cobertura de palha sobre a jaula.
      ctx.fillStyle = "#b89a5e";
      ctx.beginPath();
      ctx.moveTo(-66, -104);
      ctx.quadraticCurveTo(0, -124, 66, -104);
      ctx.lineTo(58, -100);
      ctx.quadraticCurveTo(0, -114, -58, -100);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(110,82,40,0.6)";
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(-60 + i * 17, -106);
        ctx.lineTo(-52 + i * 15, -113);
        ctx.stroke();
      }
      ctx.restore();
      const names: Record<string, string> = {
        pintada: "Onça-pintada na jaula",
        parda: "Onça-parda · suçuarana",
        pavoes: "Par de pavões",
        negra: "Onça-negra · Maçaroca",
      };
      screenLabel(spot.x, spot.y, -128, names[kind] ?? spot.name, "#f4ead2", 12, 1);
      spotBadge(spot, -104);
    };
    // Onça-pintada mansa deitada na varanda da Onça Malhada.
    const drawVerandaJaguar = (spot: CavalcadeSpot) => {
      const p = S(spot.x, spot.y);
      softShadow(spot.x, spot.y + 3, 44 * zoom, 0.28);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(zoom, zoom);
      const breathe = calm ? 0 : Math.sin(t * 1.6) * 1.4;
      ctx.strokeStyle = "#a87424";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-40, -12);
      ctx.quadraticCurveTo(-56, -6, -50, 2);
      ctx.stroke();
      const grad = ctx.createLinearGradient(0, -34, 0, -6);
      grad.addColorStop(0, "#f0c268");
      grad.addColorStop(1, "#c98a2e");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -16 + breathe * 0.4, 44, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(22, -12, 26, 8, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(38, -26 + breathe, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(29, -36 + breathe); ctx.lineTo(32, -45 + breathe); ctx.lineTo(38, -37 + breathe);
      ctx.moveTo(42, -37 + breathe); ctx.lineTo(47, -45 + breathe); ctx.lineTo(50, -35 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(30,20,10,0.88)";
      for (const [sx, sy, r] of [[-28, -22, 4], [-10, -13, 3.4], [6, -24, 4.2], [20, -14, 3.2], [-18, -27, 3]] as const) {
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "#2e2118";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(42, -27 + breathe);
      ctx.quadraticCurveTo(46, -25 + breathe, 50, -27 + breathe);
      ctx.stroke();
      ctx.restore();
      screenLabel(spot.x, spot.y, -66, "Onça mansa da varanda", "#f4ead2", 12, 2);
      spotBadge(spot, -44);
    };
    // Macambira roxa ou amarela em roseta.
    const drawMacambira = (x: number, y: number, s: number, purple: boolean) => {
      const p = S(x, y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s * zoom, s * zoom);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const len = 17 + (i % 3) * 4;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = purple
          ? (i % 2 ? "#7a3a7e" : "#9a4a8e")
          : (i % 2 ? "#d9a832" : "#b8861e");
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(4.5, -len * 0.55, 0, -len);
        ctx.quadraticCurveTo(-4.5, -len * 0.55, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = purple ? "#e3b94e" : "#a62b1f";
      ctx.fill();
      ctx.restore();
    };
    // Coroa-de-frade de topo vermelho-sangue.
    const drawCoroaDeFrade = (x: number, y: number, s: number) => {
      const p = S(x, y);
      softShadow(x, y + 2, 18 * s * zoom, 0.26);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s * zoom, s * zoom);
      const grad = ctx.createRadialGradient(-6, -24, 4, 0, -14, 24);
      grad.addColorStop(0, "#5a8a4e");
      grad.addColorStop(1, "#2c4f2a");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -15, 19, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(20,40,18,0.55)";
      ctx.lineWidth = 1.8;
      for (const dx of [-12, -6, 0, 6, 12]) {
        ctx.beginPath();
        ctx.moveTo(dx * 0.7, -29);
        ctx.quadraticCurveTo(dx, -15, dx * 0.7, -2);
        ctx.stroke();
      }
      ctx.fillStyle = "#a6120e";
      ctx.beginPath();
      ctx.ellipse(0, -30, 10, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d92a1e";
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(-7 + i * 2.9, -31.5 + (i % 2), 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };
    // Lajedo enorme de pedra cinza-marrom junto à estrada, com plantas.
    const drawLajedo = (x: number, y: number, wdt: number, seed: number) => {
      const pts: [number, number][] = [
        [x - wdt, y + wdt * 0.1], [x - wdt * 0.42, y - wdt * 0.44],
        [x + wdt * 0.38, y - wdt * 0.34], [x + wdt, y + wdt * 0.16],
        [x + wdt * 0.3, y + wdt * 0.46], [x - wdt * 0.5, y + wdt * 0.4],
      ];
      const screen = pts.map(([px, py]) => S(px, py));
      const c = S(x, y);
      const grad = ctx.createLinearGradient(c.x, c.y - 40 * zoom, c.x, c.y + 40 * zoom);
      grad.addColorStop(0, "#9a8d7a");
      grad.addColorStop(0.6, "#7d6f5c");
      grad.addColorStop(1, "#5f5242");
      poly(screen.map((pt) => ({ x: pt.x, y: pt.y + 7 * zoom })), "rgba(40,30,18,0.4)");
      poly(screen, grad);
      ctx.strokeStyle = "rgba(40,32,22,0.55)";
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const a = screen[i % screen.length]!;
        const b = screen[(i + 2) % screen.length]!;
        const mid = lerp(a, b, 0.5);
        ctx.beginPath();
        ctx.moveTo(lerp(a, c, 0.35).x, lerp(a, c, 0.35).y);
        ctx.lineTo(mid.x + (hash2(seed + i, i) - 0.5) * 22 * zoom, mid.y);
        ctx.lineTo(lerp(b, c, 0.3).x, lerp(b, c, 0.3).y);
        ctx.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const gx = c.x + (hash2(seed + i * 3.1, i) - 0.5) * wdt * 1.15 * zoom;
        const gy = c.y + (hash2(i, seed + i * 1.7) - 0.5) * wdt * 0.5 * zoom;
        if (i % 3 === 0) gleam(gx, gy, 4.6, seed + i * 2.3);
      }
      drawMacambira(x - wdt * 0.55, y + wdt * 0.18, 0.95, true);
      drawMacambira(x + wdt * 0.42, y - wdt * 0.1, 0.8, false);
      drawCoroaDeFrade(x + wdt * 0.68, y + wdt * 0.3, 0.9);
      drawCoroaDeFrade(x - wdt * 0.15, y - wdt * 0.3, 0.7);
    };
    // Cerca de pedra faiscando ao sol, com cristais na pedra.
    const drawStoneFence = (x1: number, y1: number, x2: number, y2: number) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.floor(len / 17);
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const wx = x1 + (x2 - x1) * k;
        const wy = y1 + (y2 - y1) * k;
        const p = S(wx, wy);
        const r = (8.5 + hash2(wx, wy) * 3.4) * zoom;
        for (const row of [0, 1]) {
          const ox = row ? r * 0.5 : 0;
          const oy = -row * r * 0.95;
          const grad = ctx.createRadialGradient(p.x + ox - r * 0.3, p.y + oy - r * 0.5, 2, p.x + ox, p.y + oy, r * 1.2);
          grad.addColorStop(0, "#b3a48c");
          grad.addColorStop(1, "#6e6050");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(p.x + ox, p.y + oy - r * 0.4, r, r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        if (i % 4 === 1) gleam(p.x, p.y - r * 1.5, 5, wx * 0.05);
      }
    };
    // Placa da estrada e placa do Instituto.
    const drawRoadSign = () => {
      const p = S(806, 606);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(zoom, zoom);
      ctx.fillStyle = "#5a4026";
      ctx.fillRect(-3, -64, 6, 64);
      const board = (by: number, text: string, dir: number) => {
        ctx.fillStyle = "#7a5636";
        ctx.beginPath();
        ctx.moveTo(dir > 0 ? -34 : 34, by);
        ctx.lineTo(dir > 0 ? 30 : -30, by);
        ctx.lineTo(dir > 0 ? 40 : -40, by + 8);
        ctx.lineTo(dir > 0 ? 30 : -30, by + 16);
        ctx.lineTo(dir > 0 ? -34 : 34, by + 16);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(40,24,10,0.6)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.font = "bold 9.5px Georgia, serif";
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "#000000";
        ctx.strokeText(text, dir > 0 ? 1 : -1, by + 11.5);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, dir > 0 ? 1 : -1, by + 11.5);
      };
      board(-64, "ESTACA-ZERO", 1);
      board(-44, "TAPEROÁ", -1);
      ctx.restore();
    };
    const drawInstitutoSign = () => {
      const p = S(112, 972);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(zoom, zoom);
      ctx.fillStyle = "#5a4026";
      ctx.fillRect(-3, -46, 6, 46);
      ctx.fillStyle = "#173f7a";
      ctx.beginPath();
      ctx.roundRect(-42, -72, 84, 30, 3);
      ctx.fill();
      ctx.strokeStyle = "#c9971c";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#000000";
      ctx.font = "bold 10px Georgia, serif";
      ctx.lineWidth = 2.8;
      ctx.strokeText("INSTITUTO", 0, -59);
      ctx.font = "bold 8px Georgia, serif";
      ctx.lineWidth = 2.4;
      ctx.strokeText("GENEALÓGICO E HISTÓRICO", 0, -48);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px Georgia, serif";
      ctx.fillText("INSTITUTO", 0, -59);
      ctx.font = "bold 8px Georgia, serif";
      ctx.fillText("GENEALÓGICO E HISTÓRICO", 0, -48);
      ctx.restore();
      screenLabel(112, 972, -88, "Instituto do Sertão do Cariri", "#f4ead2", 11.5, 3);
    };

    // Ambiente: lajedos, cercas de pedra, plantas e placas.
    for (const [lx, ly, lw] of LAJEDOS) {
      push(lx - 70, ly - 70, () => drawLajedo(lx, ly, lw, lx * 0.13));
    }
    const stoneFences: [number, number, number, number][] = [
      [600, 512, 712, 452], [862, 442, 972, 384], [430, 648, 528, 592],
      [1062, 520, 1152, 470], [318, 782, 408, 730],
    ];
    for (const [fx1, fy1, fx2, fy2] of stoneFences) {
      push((fx1 + fx2) / 2, (fy1 + fy2) / 2, () => drawStoneFence(fx1, fy1, fx2, fy2));
    }
    const plantClusters: [number, number][] = [
      [690, 690], [960, 610], [520, 760], [1240, 300], [300, 880], [1330, 560],
    ];
    plantClusters.forEach(([px, py], i) => {
      push(px, py, () => {
        drawMacambira(px, py, 1, i % 2 === 0);
        drawMacambira(px + 34, py + 18, 0.75, i % 2 !== 0);
        drawCoroaDeFrade(px - 30, py + 14, 0.95);
      });
    });
    push(806, 606, drawRoadSign);
    push(112, 972, drawInstitutoSign);

    // A tropa: grupo da frente, cavaleiros e carros de jaula, examináveis
    // e ordenados por profundidade — mas só a partir da cena "A cavalgada
    // passa" (Folheto II). Antes disso a estrada e a encruzilhada ficam
    // normais, sem a tropa amontoada. A onça da varanda fica sempre.
    if (cavalcadeRef.current) {
      const matinador1 = spotById("cavalgada-matinador-1");
      push(matinador1.x, matinador1.y, () => {
        drawMounted(matinador1.x, matinador1.y, "#5a3d24", 0.6, { flag: "primeira", scale: 0.94 });
        screenLabel(matinador1.x, matinador1.y, -182, "Primeiro matinador", "#e3b94e", 12.5, 1);
        spotBadge(matinador1, -152);
      });
      const matinador2 = spotById("cavalgada-matinador-2");
      push(matinador2.x, matinador2.y, () => drawSecondMatinador(matinador2));
      const frei = spotById("cavalgada-frei-simao");
      push(frei.x, frei.y, () => {
        drawMounted(frei.x, frei.y, "#3c2a1a", 2.2, { habit: true, flag: "frei", scale: 0.94 });
        screenLabel(frei.x, frei.y, -198, "Frei Simão · monge-cavaleiro", "#f4ead2", 12.5, 1);
        spotBadge(frei, -168);
      });
      for (const [cx, cy, horse, phase] of CAVALEIRO_POS) {
        push(cx, cy, () => drawMounted(cx, cy, horse, phase, { scale: 0.84 }));
      }
      const cavaleiros = spotById("cavalgada-cavaleiros");
      push(cavaleiros.x, cavaleiros.y - 40, () => {
        screenLabel(cavaleiros.x, cavaleiros.y, -150, "Cavaleiros · cerca de quarenta", "#f4ead2", 12.5, 1);
        spotBadge(cavaleiros, -120);
      });
      const carts: [string, "pintada" | "parda" | "pavoes" | "negra"][] = [
        ["cavalgada-onca-pintada", "pintada"],
        ["cavalgada-onca-parda", "parda"],
        ["cavalgada-pavoes", "pavoes"],
        ["cavalgada-onca-negra", "negra"],
      ];
      for (const [id, kind] of carts) {
        const spot = spotById(id);
        push(spot.x, spot.y, () => drawCageCart(spot, kind));
      }
    }
    {
      const varanda = spotById("onca-malhadada-varanda");
      push(varanda.x, varanda.y, () => drawVerandaJaguar(varanda));
    }

    for (const d of DECOR) {
      const p = S(d.x, d.y);
      if (p.x < -170 || p.x > w + 170 || p.y < -260 || p.y > h + 80) continue;
      push(d.x, d.y, () => {
        if (d.kind === "cacto") drawCacto(d.x, d.y, d.s);
        else {
          const isTree = d.kind.startsWith("tree") || d.kind.startsWith("dead");
          const inFront = isTree && d.x + d.y > st.x + st.y
            && Math.abs(d.x - st.x) < 95 && Math.abs(d.y - st.y) < 110;
          drawObj(d.kind, d.x, d.y, d.s * (isTree ? 0.58 : 0.85), inFront ? 0.42 : 1);
        }
      });
    }
    for (const b of BUILDINGS) push(b.x, b.y + b.bd / 2, () => building(b));
    for (const [x1, y1, x2, y2] of FENCES) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const alongX = Math.abs(x2 - x1) > Math.abs(y2 - y1);
      for (let d = 32; d <= len; d += 64) {
        const fx = x1 + ((x2 - x1) * d) / len;
        const fy = y1 + ((y2 - y1) * d) / len;
        push(fx, fy, () => drawObj(alongX ? "fenceB" : "fenceA", fx, fy, 0.92));
      }
    }
    for (const prop of PROPS) {
      if (prop.troop && !cavalcadeRef.current) continue;
      push(prop.x, prop.y, () => drawObj(prop.kind, prop.x, prop.y, prop.s));
    }
    // Varal da vila
    push(612, 912, () => {
      const a = S(556, 912);
      const bPt = S(668, 912);
      for (const p of [a, bPt]) {
        ctx.fillStyle = "#5f4026";
        ctx.fillRect(p.x - 3, p.y - 50 * zoom, 6, 50 * zoom);
      }
      line({ x: a.x, y: a.y - 48 * zoom }, { x: bPt.x, y: bPt.y - 48 * zoom }, "rgba(30,22,14,0.7)", 1.8);
      const clothes = ["#f4ead2", "#a62b1f", "#2c5a8a", "#e3b94e"];
      clothes.forEach((color, i) => {
        const p = lerp(a, bPt, 0.14 + i * 0.24);
        const sway = calm ? 0 : Math.sin(t * 2.2 + i * 1.7) * 2.6;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(p.x - 10 * zoom + sway * 0.3, p.y - 48 * zoom, 20 * zoom, 24 * zoom, 2);
        ctx.fill();
        ctx.fillStyle = "rgba(30,20,10,0.16)";
        ctx.fillRect(p.x + 2 * zoom + sway * 0.3, p.y - 48 * zoom, 8 * zoom, 24 * zoom);
      });
    });
    // Encruzilhada: juazeiro grande
    push(850, 540, () => {
      drawObj("tree3", 850, 540, 0.78);
      label(850, 614, "Encruzilhada", "#f4ead2", 13.5);
    });
    // Pedra do Reino: torres de pedra do Flare
    push(1390, 205, () => {
      drawObj("cliff1", 1342, 218, 2.05);
      drawObj("cliff2", 1438, 222, 2.3);
      drawObj("pillar", 1390, 232, 1.5);
      drawObj("rock3", 1318, 252, 1.2);
      drawObj("rock1", 1470, 258, 1.25);
      drawObj("cross", 1390, 262, 0.9);
      label(1390, 292, "Pedra do Reino", "#f4ead2", 15);
    });
    // Furna escura: boca da caverna
    push(1175, 118, () => {
      drawObj("cave2", 1128, 128, 1.55);
      drawObj("cave", 1226, 132, 1.7);
      drawObj("rock2", 1088, 158, 1.1);
      drawObj("rock1", 1272, 166, 1.15);
      label(1175, 196, "Furna escura", "#cfd8ff", 13.5);
    });
    // Gado pastando
    for (let i = 0; i < 3; i++) {
      const cx = 1060 + i * 72 + Math.sin(t * 0.16 + i * 2.1) * 30;
      const cy = 478 + (i % 2) * 44 + Math.cos(t * 0.13 + i * 1.7) * 15;
      push(cx, cy, () => {
        const p = S(cx, cy);
        softShadow(cx, cy + 4, 36 * zoom, 0.26);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(zoom, zoom);
        const step = calm ? 0 : Math.sin(t * 2.4 + i * 2.1) * 3.6;
        ctx.strokeStyle = "#8a7a66";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-20, -6); ctx.lineTo(-20 + step, 12);
        ctx.moveTo(-11, -6); ctx.lineTo(-11 - step, 12);
        ctx.moveTo(16, -6); ctx.lineTo(16 - step, 12);
        ctx.moveTo(24, -6); ctx.lineTo(24 + step, 12);
        ctx.stroke();
        const grad = ctx.createLinearGradient(0, -34, 0, -2);
        grad.addColorStop(0, "#f7efdc");
        grad.addColorStop(1, "#d8c8a8");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(-30, -34, 58, 30, 13);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(26, -36); ctx.lineTo(46, -27); ctx.lineTo(44, -8); ctx.lineTo(26, -5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#8a6238";
        ctx.beginPath();
        ctx.ellipse(-8, -19, 9, 7, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(12, -26, 6, 4.5, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#6e5a44";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-30, -28);
        ctx.quadraticCurveTo(-38, -16, -36, -4 + (calm ? 0 : Math.sin(t * 3 + i) * 3));
        ctx.stroke();
        ctx.restore();
      });
    }
    // Achados da história
    for (const item of COLLECTIBLES) {
      if (progressRef.current.collected.includes(item.id)) continue;
      push(item.x, item.y, () => {
        const p = S(item.x, item.y);
        const pulse = 22 + (calm ? 0 : Math.sin(t * 3 + item.x) * 3.5);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, pulse * zoom, pulse * 0.5 * zoom, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(227,185,78,0.9)";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.save();
        ctx.translate(p.x, p.y - 14 * zoom + (calm ? 0 : Math.sin(t * 2.4 + item.x) * 2.5));
        ctx.scale(zoom, zoom);
        ctx.beginPath();
        ctx.moveTo(0, -15); ctx.lineTo(13, -10); ctx.lineTo(13, 4); ctx.lineTo(0, 16);
        ctx.lineTo(-13, 4); ctx.lineTo(-13, -10);
        ctx.closePath();
        ctx.fillStyle = item.tone;
        ctx.fill();
        ctx.strokeStyle = "rgba(244,234,210,0.85)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#e3b94e";
        ctx.font = "bold 14px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("★", 0, 4);
        ctx.restore();
      });
    }
    // Loot no chão, com nome e cor de raridade
    for (const item of st.loot) {
      push(item.x, item.y, () => {
        const p = S(item.x, item.y);
        const bob = calm ? 0 : Math.sin(t * 3.4 + item.id * 1.7) * 2;
        softShadow(item.x, item.y + 2, 17 * zoom, 0.3);
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        ctx.scale(zoom, zoom);
        if (item.kind === "gold") {
          for (const [ox, oy, r] of [[-8, -2, 6], [0, -5, 7], [8, -2, 6], [-3, -9, 5.5], [4, -9, 5]] as const) {
            ctx.beginPath();
            ctx.ellipse(ox, oy, r, r * 0.62, 0, 0, Math.PI * 2);
            ctx.fillStyle = "#d9a832";
            ctx.fill();
            ctx.strokeStyle = "rgba(120,80,10,0.65)";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        } else if (item.kind === "potion") {
          ctx.beginPath();
          ctx.roundRect(-3, -20, 6, 6, 2);
          ctx.fillStyle = "#8a6238";
          ctx.fill();
          const grad = ctx.createRadialGradient(-3, -10, 2, 0, -6, 11);
          grad.addColorStop(0, "#ff9a8a");
          grad.addColorStop(1, "#a62b1f");
          ctx.beginPath();
          ctx.arc(0, -6, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(-3.4, -10, 2.6, 1.7, -0.6, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255,0.65)";
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -19); ctx.lineTo(8, -8); ctx.lineTo(0, 2); ctx.lineTo(-8, -8);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, -19, 0, 2);
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.45, item.color);
          grad.addColorStop(1, item.color);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.8)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
        label(item.x, item.y - 34 / zoom, item.label, item.color, 12, {
          prio: 2, bold: true, pill: true,
        });
      });
    }
    for (const npc of NPCS) push(npc.x, npc.y, () => drawNpc(npc));

    // Inimigos
    for (const e of st.enemies) {
      const inFurna = Math.hypot(e.x - 1175, e.y - 125) < 260;
      if (e.def.kind === "visagem" && !night && !inFurna && !e.dead) continue;
      push(e.x, e.y, () => {
        const info = ENEMY_INFO[e.def.kind];
        const alpha = e.dead ? Math.max(0.15, 1 - e.deathT / 0.85) : 1;
        if (info.sheet) {
          let anim = "stance";
          let frame = Math.floor(t * 1.6 + e.phase * 4) % 4;
          if (e.dead) {
            anim = "die";
            frame = Math.min(5, Math.floor((e.deathT / 0.85) * 6));
          } else if (e.attackT > 0) {
            anim = "swing";
            frame = Math.min(3, Math.floor(((0.4 - e.attackT) / 0.4) * 4));
          } else if (e.moving) {
            anim = "run";
            frame = Math.floor(e.phase * 8) % 8;
          }
          drawChar(info.sheet, e.x, e.y, anim, e.dir, frame, 100 * zoom, alpha, e.flash > 0);
        } else {
          // Cachorro e onça desenhados suaves, com patas alternando.
          const p = S(e.x, e.y);
          const onca = e.def.kind === "onca";
          const flip = [0, 1, 7].includes(e.dir) ? -1 : 1;
          softShadow(e.x, e.y + 3, 34 * zoom, 0.3 * alpha);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.scale(flip * zoom, zoom);
          if (e.dead) ctx.rotate(Math.min(1, e.deathT / 0.5) * 1.15);
          const stride = e.moving && !e.dead && !calm;
          const legSwing = stride ? Math.sin(e.phase * Math.PI * 2) * 10 : 0;
          const bodyBob = stride ? -Math.abs(Math.sin(e.phase * Math.PI * 2)) * 3 : 0;
          const lunge = e.attackT > 0 && !calm ? Math.sin(((0.4 - e.attackT) / 0.4) * Math.PI) * 9 : 0;
          ctx.translate(lunge, bodyBob);
          const base = e.flash > 0 ? "#ffffff" : onca ? "#c98a3e" : "#7d5a38";
          const dark = e.flash > 0 ? "#e8e8e8" : onca ? "#a86f2c" : "#5f4226";
          ctx.strokeStyle = dark;
          ctx.lineWidth = 5.5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-22, -9); ctx.lineTo(-22 + legSwing, 5 - Math.max(0, legSwing) * 0.3);
          ctx.moveTo(-13, -9); ctx.lineTo(-13 - legSwing, 5 - Math.max(0, -legSwing) * 0.3);
          ctx.moveTo(17, -9); ctx.lineTo(17 - legSwing, 5 - Math.max(0, -legSwing) * 0.3);
          ctx.moveTo(26, -9); ctx.lineTo(26 + legSwing, 5 - Math.max(0, legSwing) * 0.3);
          ctx.stroke();
          const wag = calm ? 0 : Math.sin(t * (stride ? 10 : 4.5) + e.phase * 6) * 6;
          ctx.strokeStyle = base;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-32, -28);
          ctx.quadraticCurveTo(-50, -38 + wag, -47, -54 + wag);
          ctx.stroke();
          const grad = ctx.createLinearGradient(0, -40, 0, -8);
          grad.addColorStop(0, shade(onca ? "#c98a3e" : "#7d5a38", 26));
          grad.addColorStop(1, dark);
          ctx.fillStyle = e.flash > 0 ? "#ffffff" : grad;
          ctx.beginPath();
          ctx.roundRect(-33, -39, 61, 30, 14);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(33, -37, 14.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(23, -48); ctx.lineTo(27, -59); ctx.lineTo(35, -49);
          ctx.moveTo(37, -49); ctx.lineTo(45, -57); ctx.lineTo(47, -45);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(44, -31, 8, 5.5, 0, 0, Math.PI * 2);
          ctx.fillStyle = shade(onca ? "#c98a3e" : "#7d5a38", 34);
          ctx.fill();
          if (onca && e.flash <= 0) {
            ctx.fillStyle = "rgba(40,26,12,0.75)";
            for (const [ox, oy, r] of [[-18, -28, 3.6], [0, -20, 3.2], [13, -30, 3.8], [-6, -34, 3], [20, -20, 2.8]] as const) {
              ctx.beginPath();
              ctx.arc(ox, oy, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.fillStyle = "#a62b1f";
          ctx.beginPath();
          ctx.arc(38, -39, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (!e.dead) {
          // Nome e barra de vida andam juntos ao desviar do HUD.
          label(e.x, e.y - 86 / zoom, `${info.name} · nv ${e.def.level}`, "#ffc4b8", 11.5, {
            prio: 1, barFrac: e.hp / e.maxHp, barColor: "#c0392b",
          });
        }
      });
    }

    // Poeira dos pés
    push(st.x, st.y - 1, () => {
      for (const d of st.dust) {
        const p = S(d.x, d.y);
        const k = d.t / d.life;
        const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, d.size * zoom * (0.7 + k));
        grad.addColorStop(0, `rgba(216,190,140,${0.36 * (1 - k)})`);
        grad.addColorStop(1, "rgba(216,190,140,0)");
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, d.size * zoom * (0.7 + k), d.size * 0.45 * zoom * (0.7 + k), 0, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }
    });

    // Personagem do jogador
    push(st.x, st.y, () => {
      let anim = "stance";
      let frame = calm ? 0 : [0, 1, 2, 3, 2, 1][Math.floor(t * 1.6) % 6] ?? 0;
      let dir = st.dir;
      if (st.attackAnim > 0) {
        anim = "swing";
        dir = st.attackDir;
        frame = Math.min(3, Math.floor(((0.42 - st.attackAnim) / 0.42) * 4));
      } else if (st.hurtT > 0.22) {
        anim = "hit";
        frame = 0;
      } else if (st.speedSm > 18) {
        anim = "run";
        frame = Math.floor(st.walkPhase * 8) % 8;
      }
      {
        const pp = S(st.x, st.y);
        ctx.beginPath();
        ctx.ellipse(pp.x, pp.y + 3, 27 * zoom, 13 * zoom, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(227,185,78,0.75)";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      drawChar(heroSheetKey(progressRef.current.heroAppearance), st.x, st.y, anim, dir, frame, 104 * zoom, 1, st.hurtT > 0.24);
      label(st.x, st.y + 28, progressRef.current.heroName || "Viajante", "#e3b94e", 12.5, { prio: 0 });
    });

    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) item.fn();

    // Marcador da missão
    {
      const obj = WORLD_PLACES[objectiveRef.current.objectivePlace] ?? VILA;
      const p = S(obj.x, obj.y);
      const bounce = calm ? 0 : Math.sin(t * 3.2) * 5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 50 * zoom, 25 * zoom, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(227,185,78,0.9)";
      ctx.lineWidth = 3;
      ctx.stroke();
      // O escudo da missão também desvia do HUD, como os nomes.
      pendingLabels.push({
        wx: obj.x, wy: obj.y,
        sx: p.x, sy: p.y - 128 * zoom + bounce,
        text: "!", color: "#f4ead2", size: 27, prio: 1, shield: true,
      });
    }

    // Efeitos de combate
    for (const f of st.effects) {
      const p = S(f.x, f.y);
      const k = f.t / 0.45;
      if (f.kind === "ring") {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 16 * zoom, (28 + k * 102) * zoom, (14 + k * 51) * zoom, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(227,185,78,${1 - k})`;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.fillStyle = `rgba(166,43,31,${0.3 * (1 - k)})`;
        ctx.fill();
      } else if (f.kind === "swing") {
        ctx.save();
        ctx.translate(p.x, p.y - 46 * zoom);
        ctx.scale(zoom, zoom);
        ctx.rotate(f.a * 0.4 + (Math.cos(f.a) < 0 ? Math.PI : 0));
        ctx.beginPath();
        ctx.arc(0, 0, 54, -1.05 + k * 1.55, -0.18 + k * 1.55);
        ctx.strokeStyle = `rgba(250,244,226,${0.9 * (1 - k)})`;
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
      } else if (f.kind === "heal") {
        ctx.font = `bold ${22 * zoom}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = 4 * zoom;
        ctx.strokeStyle = `rgba(0,0,0,${0.95 * (1 - k)})`;
        ctx.fillStyle = `rgba(255,255,255,${1 - k})`;
        for (let i = 0; i < 5; i++) {
          const hx = p.x + Math.sin(i * 2.4 + t * 4) * 30 * zoom;
          const hy = p.y - (26 + k * 72 + i * 8) * zoom;
          ctx.strokeText("+", hx, hy);
          ctx.fillText("+", hx, hy);
        }
      } else {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, (42 + k * 38) * zoom, (19 + k * 17) * zoom, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(244,234,210,${0.75 * (1 - k)})`;
        ctx.lineWidth = 4.5;
        ctx.stroke();
      }
    }

    // Véu do dia/noite, escuridão da furna e vinheta suave
    ctx.fillStyle = dayPhase(st.minutes).tint;
    ctx.fillRect(0, 0, w, h);
    const dFurna = Math.hypot(st.x - 1175, st.y - 125);
    if (dFurna < 300) {
      const strength = Math.min(1, (300 - dFurna) / 130);
      const pp = S(st.x, st.y);
      const radius = Math.max(w, h) * 0.72;
      const grad = ctx.createRadialGradient(pp.x, pp.y - 30 * zoom, 60 * zoom, pp.x, pp.y - 30 * zoom, radius);
      grad.addColorStop(0, "rgba(6,6,18,0)");
      grad.addColorStop(0.32, `rgba(6,6,18,${0.35 * strength})`);
      grad.addColorStop(0.62, `rgba(4,4,14,${0.88 * strength})`);
      grad.addColorStop(1, `rgba(2,2,10,${0.97 * strength})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Brilho quente ao redor do personagem dentro da furna
      const glow = ctx.createRadialGradient(pp.x, pp.y - 34 * zoom, 4, pp.x, pp.y - 34 * zoom, 130 * zoom);
      glow.addColorStop(0, `rgba(255,196,110,${0.2 * strength})`);
      glow.addColorStop(1, "rgba(255,196,110,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }
    const vigKey = `${w}x${h}|${night ? 1 : 0}`;
    if (vignetteRef.current.key !== vigKey || !vignetteRef.current.grad) {
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
      grad.addColorStop(0, "rgba(14,9,4,0)");
      grad.addColorStop(1, night ? "rgba(8,8,20,0.42)" : "rgba(20,12,5,0.26)");
      vignetteRef.current = { key: vigKey, grad };
    }
    const vig = vignetteRef.current.grad ?? "rgba(20,12,5,0.26)";
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    if (st.hurtT > 0) {
      ctx.fillStyle = `rgba(166,43,31,${st.hurtT * 0.42})`;
      ctx.fillRect(0, 0, w, h);
    }
    // Números de dano flutuantes
    for (const f of st.floats) {
      const p = S(f.x, f.y);
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.15);
      ctx.font = `bold ${(f.big ? 23 : 17) * zoom}px Georgia, serif`;
      ctx.textAlign = "center";
      // Número branco com borda preta proporcional ao tamanho.
      ctx.lineJoin = "round";
      ctx.lineWidth = (f.big ? 6 : 5) * zoom;
      ctx.strokeStyle = "rgba(0,0,0,0.95)";
      const yy = p.y - f.t * 48 * zoom;
      ctx.strokeText(f.text, p.x, yy);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(f.text, p.x, yy);
      ctx.globalAlpha = 1;
    }
    // Nomes por cima de tudo no canvas, desviando do HUD.
    drawLabels();
  }

  // Em celular em pé o palco gira 90° (jogo deitado): as coordenadas de
  // tela do toque precisam voltar para os eixos do palco antes de virar
  // posição no mundo ou direção do joystick.
  function stageRotated() {
    return window.matchMedia("(orientation: portrait) and (max-width: 767px)").matches;
  }

  function canvasToWorld(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const rotated = stageRotated();
    const w = rotated ? rect.height : rect.width;
    const h = rotated ? rect.width : rect.height;
    const localX = rotated ? e.clientY - rect.top : e.clientX - rect.left;
    const localY = rotated ? h - (e.clientX - rect.left) : e.clientY - rect.top;
    const zoom = w < 480 ? 1.0 : 1.16;
    const dx = localX - w / 2;
    const dy = localY - (h / 2 + 24);
    const a = dx / (0.58 * zoom);
    const b = dy / (0.29 * zoom);
    return {
      x: g.current.x + (a + b) / 2,
      y: g.current.y + (b - a) / 2,
    };
  }
  function tapAt(wx: number, wy: number) {
    const st = g.current;
    // Loot primeiro: tocar no item anda até ele e pega.
    let bestLoot: Loot | null = null;
    let bestLootD = 92;
    for (const item of st.loot) {
      const d = Math.hypot(item.x - wx, item.y - wy);
      if (d < bestLootD) { bestLootD = d; bestLoot = item; }
    }
    if (bestLoot) {
      st.moveTarget = { x: bestLoot.x, y: bestLoot.y };
      st.attackTargetId = null;
      return;
    }
    let best: Enemy | null = null;
    let bestD = 98;
    for (const enemy of st.enemies) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.x - wx, enemy.y - wy);
      if (d < bestD) { bestD = d; best = enemy; }
    }
    if (best) {
      st.attackTargetId = best.def.id;
      st.moveTarget = null;
      if (Math.hypot(best.x - st.x, best.y - st.y) <= 92) attack();
    } else {
      st.moveTarget = {
        x: Math.max(36, Math.min(WORLD_W - 36, wx)),
        y: Math.max(46, Math.min(WORLD_H - 30, wy)),
      };
      st.attackTargetId = null;
    }
  }
  function onCanvasTap(e: React.PointerEvent<HTMLCanvasElement>) {
    if (pausedRef.current) return;
    const { x, y } = canvasToWorld(e);
    tapAt(x, y);
  }
  function onCanvasHold(e: React.PointerEvent<HTMLCanvasElement>) {
    if (pausedRef.current || e.buttons === 0) return;
    const { x, y } = canvasToWorld(e);
    tapAt(x, y);
  }

  const maxHp = maxHpFor(hud.level, progress.heroClass);
  const maxMana = maxManaFor(hud.level, progress.heroClass);
  const xpNext = xpNextFor(hud.level);

  const skillBtn = (
    index: number, label: string, glyph: string, mana: number, cdMax: number, tone: string,
  ) => {
    const cd = hud.cds[index] ?? 0;
    return (
      <button
        type="button"
        aria-label={`${label}${heroClass(progress.heroClass)?.skill.index === index ? " — habilidade inicial da sua classe" : ""} (custa ${mana} de mana)`}
        onClick={() => skill(index)}
        className="wood-btn relative flex h-14 w-14 shrink-0 flex-col items-center justify-center overflow-hidden rounded-full"
        style={{ "--wood-tone": tone } as React.CSSProperties}
      >
        <span aria-hidden="true" className="wood-glyph text-2xl font-bold leading-none">{glyph}</span>
        <span aria-hidden="true" className="wood-label text-[10px] font-bold leading-tight">{mana} MP</span>
        {cd > 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 bg-black/60"
            style={{ height: `${Math.min(100, (cd / cdMax) * 100)}%` }}
          />
        )}
        {cd > 0 && (
          <span aria-hidden="true" className="wood-glyph absolute inset-0 flex items-center justify-center font-bold">
            {Math.ceil(cd)}
          </span>
        )}
      </button>
    );
  };

  // Células do minimapa memoizadas: só recalculam quando uma área nova
  // é explorada, não a cada atualização do HUD.
  const exploredRects = useMemo(() => Array.from(g.current.explored).map((cell) => {
    const gx = cell % (WORLD_W / TILE);
    const gy = Math.floor(cell / (WORLD_W / TILE));
    const wx = gx * TILE + TILE / 2;
    const wy = gy * TILE + TILE / 2;
    const fill = Math.hypot(wx - 1175, wy - 125) < 225 ? "#3d3a34"
      : distToPath(wx, wy) < 60 ? "#c8a869"
      : Math.hypot(wx - VILA.x, wy - VILA.y) < 205 ? "#9a8f76" : "#7d6c42";
    return <rect key={cell} x={gx * TILE} y={gy * TILE} width={TILE} height={TILE} fill={fill} />;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [hud.explored]);
  const pathPoints = useMemo(() => PATH.map(([x, y]) => `${x},${y}`).join(" "), []);
  return (
    <div
      ref={wrapRef}
      className="absolute inset-0 overflow-hidden bg-[#6e5a38]"
      aria-label="RPG de ação isométrico do sertão"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        role="img"
        aria-label={cavalcadeVisible
          ? "Sertão isométrico: Cadeia de Taperoá, Taperoá, Gazeta, a Estranha Cavalgada na estrada de Estaca-Zero, Fazenda Onça Malhada, Pedra do Reino e furna escura. Toque no chão para andar, no inimigo para atacar, no loot para pegar e chegue perto da cavalgada para examinar."
          : "Sertão isométrico: Cadeia de Taperoá, Taperoá, Gazeta, a estrada de Estaca-Zero, Fazenda Onça Malhada, Pedra do Reino e furna escura. Toque no chão para andar, no inimigo para atacar e no loot para pegar. A Estranha Cavalgada ainda não chegou: ela aparece na estrada quando a narrativa chegar na vez dela."}
        onPointerDown={onCanvasTap}
        onPointerMove={onCanvasHold}
      />

      {/* HUD superior esquerdo: retrato, nível, vida, mana, XP e ouro */}
      <div data-hud className="absolute left-2 top-2 z-30 flex items-start gap-2">
        <div className="wood-frame relative h-14 w-12 shrink-0 overflow-hidden rounded-md bg-[#6b4a2a] sm:h-16 sm:w-14">
          <img src={heroPortrait(progress.heroAppearance)} alt={progress.heroName || "Seu personagem"} className="h-full w-full object-cover object-top [filter:contrast(1.03)]" />
          <span className="absolute bottom-0 right-0 rounded-tl-md bg-[#a62b1f] px-1 text-[11px] font-bold leading-tight text-[#fdf3da]">
            {hud.level}
          </span>
        </div>
        <div className="wood-plank w-[138px] rounded-md px-2 py-1.5 sm:w-[222px]">
          <p className="flex items-baseline justify-between text-[11px] font-bold sm:text-[13px]">
            <span className="min-w-0 truncate">{progress.heroName || "Viajante"}{heroClass(progress.heroClass) ? ` · ${heroClass(progress.heroClass)?.label}` : ""} · nível {hud.level}</span>
            <span className="text-[#7e1f16]">{hud.gold} réis</span>
          </p>
          <div className="relative mt-0.5 h-[18px] overflow-hidden rounded border border-black/70 bg-black/60" role="img" aria-label={`Vida ${hud.hp} de ${maxHp}`}>
            <div className="h-full bg-gradient-to-b from-[#d84a3a] to-[#96231a] transition-all duration-200" style={{ width: `${(hud.hp / maxHp) * 100}%` }} />
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
              {hud.hp} / {maxHp}
            </span>
          </div>
          <div className="relative mt-1 h-[14px] overflow-hidden rounded border border-black/70 bg-black/60" role="img" aria-label={`Mana ${hud.mana} de ${maxMana}`}>
            <div className="h-full bg-gradient-to-b from-[#4a86c8] to-[#24486e] transition-all duration-200" style={{ width: `${(hud.mana / maxMana) * 100}%` }} />
            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
              {hud.mana} / {maxMana}
            </span>
          </div>
          <div className="mt-1 h-[7px] overflow-hidden rounded border border-black/70 bg-black/60" role="img" aria-label={`Experiência ${hud.xp} de ${xpNext}`}>
            <div className="h-full bg-gradient-to-b from-[#e3b94e] to-[#a87c1e]" style={{ width: `${Math.min(100, (hud.xp / xpNext) * 100)}%` }} />
          </div>
        </div>
      </div>

      {/* Alvo atual */}
      {hud.target && (
        <div data-hud className="wood-plank absolute left-2 top-[112px] z-30 w-[172px] rounded-md px-2 py-1 text-center sm:left-1/2 sm:top-2 sm:w-[190px] sm:-translate-x-1/2">
          <p className="text-[12px] font-bold leading-tight text-[#7e1f16]">
            {hud.target.name} · nível {hud.target.level}
          </p>
          <div className="mt-0.5 h-[10px] overflow-hidden rounded border border-black/70 bg-black/70">
            <div className="h-full bg-gradient-to-b from-[#d84a3a] to-[#96231a] transition-all duration-150" style={{ width: `${(hud.target.hp / hud.target.maxHp) * 100}%` }} />
          </div>
        </div>
      )}

      {/* Minimapa com área explorada e selo da hora do dia, os dois com a
          mesma largura (140px, o tamanho do selo com o rótulo mais longo,
          "Entardecer"): o minimapa foi alargado só na horizontal, com a
          altura de sempre e sem distorcer o conteúdo — o desenho do mundo
          mantém a proporção (meet) e o fundo escuro preenche as laterais,
          como área ainda não explorada. O indicador da missão saiu do HUD
          porque os botões o sobrepunham; a missão segue no círculo dourado
          do minimapa e no progresso salvo. */}
      <div data-hud className="absolute right-2 top-2 z-30 flex flex-col items-end gap-1.5">
        <svg
          viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
          preserveAspectRatio="xMidYMid meet"
          className="wood-frame h-[56px] w-[140px] rounded-md bg-[#241a10] sm:h-[76px]"
          role="img"
          aria-label={`Minimapa do sertão, ${hud.explored} áreas exploradas, com sua posição e a missão`}
        >
          {exploredRects}
          <polyline points={pathPoints} fill="none" stroke="#a62b1f" strokeWidth="20" strokeDasharray="52 40" opacity="0.75" />
          {Object.values(WORLD_PLACES).map((p) => (
            <circle key={p.label} cx={p.x} cy={p.y} r="30" fill="#2c5a8a" stroke="#fdf3da" strokeWidth="11" />
          ))}
          <circle cx={objective.x} cy={objective.y} r="54" fill="none" stroke="#e3b94e" strokeWidth="22" />
          <circle cx={g.current.x} cy={g.current.y} r="42" fill="#d84a3a" stroke="#fdf3da" strokeWidth="15" />
        </svg>
        <p className="wood-plank w-[140px] whitespace-nowrap rounded-md px-2 py-0.5 text-center text-[12px] font-bold">
          <span aria-hidden="true">{hud.inFurna ? "🕯" : phase.night ? "☾" : "☀"}</span>{" "}
          {hud.inFurna ? "Furna escura" : `${phase.label} · ${clockLabel(hud.minutes)}`}
        </p>
      </div>

      {/* Avisos de loot e nível */}
      {toast && (
        <p data-hud role="status" className="wood-plank absolute bottom-[172px] left-2 z-30 max-w-[72%] rounded-md px-2.5 py-1.5 text-[13px] font-bold leading-snug">
          {toast}
        </p>
      )}

      {/* Controles em xilogravura de madeira, em dois grupos principais:
          se mover (joystick + poção + cura) de um lado e atacar (ataque +
          habilidades de ataque/buff) do outro. O lado de cada grupo troca
          nos Ajustes (controlsSide); dentro do grupo, os botões menores
          ficam para o centro da tela, ao alcance do polegar. */}
      {!dialogue && !dead && (() => {
        const moveLeft = controlsSide === "left";
        const joystick = (
          <div
            role="application"
            aria-label="Joystick para andar pelo sertão"
            className="wood-joy relative h-[118px] w-[118px] shrink-0 touch-none rounded-full"
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const sx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
              const sy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
              const dx = stageRotated() ? sy : sx;
              const dy = stageRotated() ? -sx : sy;
              const len = Math.hypot(dx, dy) || 1;
              const cl = Math.min(1, len);
              joyRef.current = { x: (dx / len) * cl, y: (dy / len) * cl };
              setKnob({ x: joyRef.current.x * 34, y: joyRef.current.y * 34 });
            }}
            onPointerMove={(e) => {
              if (e.buttons === 0) return;
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const sx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
              const sy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
              const dx = stageRotated() ? sy : sx;
              const dy = stageRotated() ? -sx : sy;
              const len = Math.hypot(dx, dy) || 1;
              const cl = Math.min(1, len);
              joyRef.current = { x: (dx / len) * cl, y: (dy / len) * cl };
              setKnob({ x: joyRef.current.x * 34, y: joyRef.current.y * 34 });
            }}
            onPointerUp={() => { joyRef.current = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); }}
            onPointerCancel={() => { joyRef.current = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); }}
          >
            <span aria-hidden="true" className="wood-glyph absolute left-1/2 top-1 -translate-x-1/2 text-[13px] font-bold">▲</span>
            <span aria-hidden="true" className="wood-glyph absolute bottom-1 left-1/2 -translate-x-1/2 text-[13px] font-bold">▼</span>
            <span aria-hidden="true" className="wood-glyph absolute left-1.5 top-1/2 -translate-y-1/2 text-[13px] font-bold">◀</span>
            <span aria-hidden="true" className="wood-glyph absolute right-1.5 top-1/2 -translate-y-1/2 text-[13px] font-bold">▶</span>
            <span
              aria-hidden="true"
              className="wood-btn absolute left-1/2 top-1/2 flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold"
              style={{
                "--wood-tone": "#8a5a2b",
                transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
              } as React.CSSProperties}
            >
              <span className="wood-glyph">✥</span>
            </span>
          </div>
        );
        // Poção e cura junto do botão de se mover.
        const sustain = (
          <div className="flex flex-col gap-2">
            {(() => { const d = skillFor(progress.heroClass, 1); return skillBtn(1, `${d.name}: ${d.desc}`, d.glyph, d.mana, d.cd, d.tone); })()}
            <button
              type="button"
              aria-label={`Beber poção de vida (${hud.potions} na mochila)`}
              onClick={drinkPotion}
              className="wood-btn relative flex h-14 w-14 shrink-0 flex-col items-center justify-center overflow-hidden rounded-full"
              style={{ "--wood-tone": "#93321f" } as React.CSSProperties}
            >
              <span aria-hidden="true" className="wood-glyph text-2xl font-bold leading-none">⚗</span>
              <span aria-hidden="true" className="wood-label text-[10px] font-bold leading-tight">×{hud.potions}</span>
            </button>
          </div>
        );
        // Habilidades de ataque/buff junto do ataque normal.
        const skills = (
          <div className="flex flex-col items-center gap-2">
            {(() => { const d = skillFor(progress.heroClass, 0); return skillBtn(0, `${d.name}: ${d.desc}`, d.glyph, d.mana, d.cd, d.tone); })()}
            {(() => { const d = skillFor(progress.heroClass, 2); return skillBtn(2, `${d.name}: ${d.desc}`, d.glyph, d.mana, d.cd, d.tone); })()}
          </div>
        );
        const attackBtn = (
          <button
            type="button"
            aria-label="Atacar o inimigo mais próximo"
            onClick={attack}
            onPointerDown={() => attack()}
            className="wood-btn flex h-[84px] w-[84px] shrink-0 flex-col items-center justify-center rounded-full"
            style={{ "--wood-tone": "#a62b1f" } as React.CSSProperties}
          >
            <span aria-hidden="true" className="wood-glyph text-4xl font-bold leading-none">⚔</span>
            <span aria-hidden="true" className="wood-label text-[11px] font-bold">ATACAR</span>
          </button>
        );
        const moveCluster = (
          <div
            data-hud
            className={`absolute bottom-4 z-30 flex items-end gap-2 ${moveLeft ? "left-3" : "right-3 flex-row-reverse"}`}
          >
            {joystick}
            {sustain}
          </div>
        );
        const attackCluster = (
          <div
            data-hud
            className={`absolute bottom-4 z-30 flex flex-col gap-2 ${moveLeft ? "right-3 items-end" : "left-3 items-start"}`}
          >
            {nearLabel && (
              <button
                type="button"
                onClick={interact}
                className="wood-plank vn-pulse-ring max-w-[220px] rounded-md px-3 py-2 text-left font-bold leading-tight"
                style={{ fontSize: Math.max(14, Math.min(17, progress.fontSize - 3)) }}
              >
                {nearLabel}
              </button>
            )}
            <div className={`flex items-end gap-2 ${moveLeft ? "" : "flex-row-reverse"}`}>
              {skills}
              {attackBtn}
            </div>
          </div>
        );
        return (
          <>
            {moveCluster}
            {attackCluster}
            <p data-hud className="wood-plank pointer-events-none absolute bottom-2 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-md px-3 py-1 text-[12px] font-bold lg:block">
              Toque no chão para andar · segure no inimigo para atacar · WASD · Espaço · 1/2/3 · Q poção · E interagir
            </p>
          </>
        );
      })()}

      {/* Diálogo de encontro em pergaminho */}
      {dialogue && (
        <div className="absolute inset-x-3 bottom-3 z-40">
          <div className="tapestry-bg arm-frame rounded-md px-4 py-3 text-[#2a1e12]">
            <p className="inline-block rounded bg-[#b3541e] px-3 py-0.5 font-bold text-[#fdf3da]">
              {dialogue.name}
            </p>
            {dialogue.chip && (
              <span className="ml-2 inline-block rounded bg-[#2c5a8a] px-3 py-0.5 font-bold text-[#fdf3da]">
                {dialogue.chip}
              </span>
            )}
            <p className="mt-2 max-h-[26dvh] overflow-y-auto leading-relaxed" style={{ fontSize: progress.fontSize, lineHeight: 1.5 }}>
              {dialogue.text}
            </p>
            {dialogue.choices ? (
              <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2" aria-label="Sua postura diante do relato de Quaderna">
                {dialogue.choices.map((choice, i) => (
                  <button
                    key={choice.stance}
                    type="button"
                    onClick={() => chooseStance(choice)}
                    className="flex items-start gap-2 border-2 border-[#14100c] bg-[#4a3319]/95 px-3 py-2 text-left shadow-[3px_3px_0_rgba(20,16,12,0.8)] active:bg-[#8a5a1e]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#14100c] bg-[#a62b1f] font-bold text-[#f4ead2]">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold leading-snug">{choice.label}</span>
                      <span className="block text-sm italic leading-snug">{choice.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDialogue(null)}
                className="mt-2.5 w-full rounded-md bg-[#b3541e] px-4 py-2.5 text-lg font-bold text-[#fdf3da] shadow-[0_3px_10px_rgba(0,0,0,0.4)]"
              >
                Continuar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Morte e retorno à vila */}
      {dead && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#14100c]/85 p-4">
          <div className="tapestry-bg arm-frame w-full max-w-md rounded-md px-5 py-5 text-center text-[#2a1e12]">
            <img src={brasao} alt="" className="mx-auto h-20 w-auto" />
            <h2 className="mt-2 text-2xl font-bold">{progress.heroName ? `${progress.heroName} caiu no sertão` : "Você caiu no sertão"}</h2>
            <p className="mt-2 leading-relaxed" style={{ fontSize: progress.fontSize, lineHeight: 1.5 }}>
              O povo de Taperoá encontrou você caído na estrada e carregou seu corpo
              de volta, como quem carrega um folheto molhado. Você perde um décimo
              dos seus réis — mas a história, essa ninguém tira.
            </p>
            <button
              type="button"
              onClick={revive}
              className="mt-4 w-full rounded-md bg-[#b3541e] px-4 py-3 text-lg font-bold text-[#fdf3da] shadow-[0_3px_10px_rgba(0,0,0,0.4)]"
            >
              Acordar em Taperoá
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
