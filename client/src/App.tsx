import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { OneScreen, SafeAreaTopScrim, useSpaceViewer } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";
import brasao from "./assets/brasao.png";
import quadernaNeutro from "./assets/quaderna-neutro.png";
import juizNeutro from "./assets/juiz-neutro.png";
import cantadorNeutro from "./assets/cantador-neutro.png";
import fazendeiroSprite from "./assets/fazendeiro.png";
import { EkGame, CONVERSATION_TOTAL, heroPortrait, maxHpFor, maxManaFor, xpNextFor, type WorldEvent } from "./EkGame";
import flareCangaceiro from "./assets/flare-cangaceiro.webp";
import flareJagunco from "./assets/flare-jagunco.webp";
import flareHeroAzul from "./assets/flare-hero-azul.webp";
import flareHeroBurel from "./assets/flare-hero-burel.webp";
import {
  ATTR_KEYS, ATTR_LABELS, ATTR_NOTES, HERO_APPEARANCES, HERO_CLASSES,
  HERO_ORIGINS, NAME_SUGGESTIONS, STANCE_LABELS, heroClass, heroOrigin,
  skillFor, type AttrKey, type HeroAppearanceId, type HeroClassId,
  type HeroOriginId,
} from "./hero";

const APPEARANCE_SHEET: Record<HeroAppearanceId, string> = {
  couro: flareCangaceiro, encarnado: flareJagunco,
  azul: flareHeroAzul, burel: flareHeroBurel,
};

type ArtKey =
  | "pedra"
  | "cavaleiro"
  | "inquerito"
  | "vila"
  | "estrada"
  | "fazenda"
  | "cantoria"
  | "noite"
  | "coroa";

type Progress = ApiResponse<typeof api, "getProgress">["progress"];
type MeterKey = "fama" | "loucura" | "fe" | "culpa";
type Effects = Partial<Record<MeterKey, number>>;

interface Choice {
  label: string;
  hint?: string;
  requires?: string;
  gain?: string;
  effects: Effects;
  consequence: string;
  next: string;
}

interface Scene {
  id: string;
  kicker: string;
  title: string;
  location: string;
  locationLabel: string;
  art: ArtKey;
  folheto: number;
  paragraphs: string[];
  quote?: { speaker: string; text: string };
  choices: Choice[];
}

type InsigniaKind =
  | "sol" | "lua" | "estrela" | "cruz" | "onca" | "cavalo"
  | "boi" | "passaro" | "serpente" | "pedra" | "viola" | "coroa";

// Paleta armorial única, repetida em personagens, cenários, interface,
// mapa e capas: azul profundo e encarnado dominantes, preto, marfim,
// ocre, dourado envelhecido, couro e verde de caatinga só como acento.
const AZUL = "#173f7a";
const ENCARNADO = "#a62b1f";
const PRETO = "#14100c";
const MARFIM = "#f4ead2";
const OCRE = "#c07a1e";
const COURO = "#6b3f22";

const METERS: { key: MeterKey; label: string; color: string; insignia: InsigniaKind }[] = [
  { key: "fama", label: "Fama", color: AZUL, insignia: "estrela" },
  { key: "loucura", label: "Loucura", color: ENCARNADO, insignia: "lua" },
  { key: "fe", label: "Fé", color: OCRE, insignia: "cruz" },
  { key: "culpa", label: "Culpa", color: PRETO, insignia: "serpente" },
];

const ITEM_INSIGNIAS: Record<string, { insignia: InsigniaKind; tone: string }> = {
  "Cordel do Reino": { insignia: "estrela", tone: AZUL },
  "Medalha de São Sebastião": { insignia: "cruz", tone: OCRE },
  "Punhal do avô": { insignia: "serpente", tone: PRETO },
  "Punhal fino": { insignia: "serpente", tone: COURO },
  "Viola de cantoria": { insignia: "passaro", tone: COURO },
  "Fita azul": { insignia: "sol", tone: AZUL },
  "Fita encarnada": { insignia: "sol", tone: ENCARNADO },
};

const ITEM_DESCRIPTIONS: Record<string, string> = {
  "Cordel do Reino": "Um folheto dobrado com seus versos. Abre portas onde a palavra vale mais que a força.",
  "Medalha de São Sebastião": "Metal gasto pelo uso. Quem tem fé reconhece; quem não tem, respeita.",
  "Punhal do avô": "Lâmina curta e honrada. Resolve mato fechado — e assusta juiz.",
  "Punhal fino": "Lâmina fina tomada de um jagunço. Corta melhor que palavra atravessada (+5 de dano).",
  "Viola de cantoria": "Dez cordas afinadas para duelo de verso. Cantador sem viola é só metade.",
  "Fita azul": "Do Cordão Azul. Usá-la é declarar um lado.",
  "Fita encarnada": "Do Cordão Encarnado. Usá-la é declarar um lado.",
};

// ---------------------------------------------------------------------------
// História — textos originais escritos para este protótipo. Do livro usam-se
// apenas títulos de folhetos e nomes de personagens.
// ---------------------------------------------------------------------------

const SCENES: Record<string, Scene> = {
  "inquerito-1": {
    id: "inquerito-1",
    kicker: "O Inquérito",
    title: "Diga seu nome, réu",
    location: "inquerito",
    locationLabel: "Cadeia de Taperoá",
    art: "inquerito",
    folheto: 0,
    paragraphs: [
      "A sala da Cadeia de Taperoá cheira a papel velho e café frio. É aqui que Dom Pedro Dinis Ferreira-Quaderna escreve e narra o inquérito — e é aqui que você, personagem novo nesta história, senta para escutar. Do outro lado da mesa, o juiz-corregedor ajeita os óculos e olha para Quaderna como quem olha para uma conta que não fecha.",
      "Quaderna é cronista-fidalgo, rapsodo-acadêmico e poeta-escrivão, membro do Instituto Genealógico e Histórico do Sertão do Cariri, criado na Fazenda Onça Malhada e entendido em heráldica e em onças. Segundo os autos, é também suspeito de coisas que nem os autos sabem explicar direito. A defesa dele é uma só: contar. Contar tudo, do começo, com a grandeza que os fatos merecem — e talvez um pouco mais. A sua parte, daqui em diante, é andar o sertão e decidir o que fazer com esse relato.",
    ],
    quote: { speaker: "O juiz", text: "Nome, profissão e ocupação, Quaderna. Sem floreio, se for capaz." },
    choices: [
      {
        label: "Deixar Quaderna se apresentar com pompa",
        hint: "Títulos, brasões e uma reverência",
        effects: { fama: 2, loucura: 1 },
        consequence:
          "Quaderna enumera títulos que nenhum cartório registrou — cronista-fidalgo, rapsodo-acadêmico, poeta-escrivão do Instituto Genealógico e Histórico do Sertão do Cariri — com tanta convicção que o escrivão anota todos. O juiz suspira. A sala, porém, já está do seu lado.",
        next: "inquerito-2",
      },
      {
        label: "Sugerir que ele responda como poeta humilde",
        hint: "Cabeça baixa, voz mansa",
        effects: { fe: 1, fama: 1 },
        consequence:
          "«Sou um pobre cantador, meritíssimo, que só tem a viola e a fé», diz Quaderna, seguindo seu conselho. O juiz amolece um grau. Poeta humilde costuma ser menos perigoso que fidalgo pomposo.",
        next: "inquerito-2",
      },
      {
        label: "Provocar: e o senhor, quem é para julgar?",
        hint: "E o senhor, quem é para me julgar?",
        effects: { culpa: 2, fama: 1 },
        consequence:
          "O silêncio que se segue tem peso de pedra. O escrivão para de escrever. Quaderna ganha respeito na sala — e você, fama de quem não baixa a cabeça.",
        next: "inquerito-2",
      },
    ],
  },
  "inquerito-2": {
    id: "inquerito-2",
    kicker: "O Inquérito",
    title: "Como tudo começou",
    location: "inquerito",
    locationLabel: "Cadeia de Taperoá",
    art: "inquerito",
    folheto: 0,
    paragraphs: [
      "O juiz bate a caneta na mesa, impaciente. Quer saber da cavalgada que passou por Taperoá três anos atrás, dos cavaleiros que ninguém viu e da pedra que, segundo você, guarda um reino inteiro.",
      "Você respira fundo. Toda grande história precisa de um começo à altura — e o seu, você garante, foi naquela manhã de feira, quando o sertão ainda dormia inocente.",
    ],
    quote: { speaker: "O juiz", text: "Comece pelo princípio. E atenha-se aos fatos." },
    choices: [
      {
        label: "Tirar um cordel do bolso e mostrar",
        hint: "A prova impressa dos seus feitos",
        gain: "Cordel do Reino",
        effects: { fama: 1 },
        consequence:
          "Você desdobra o folheto com solenidade de quem apresenta uma escritura. «Está tudo aqui, em verso, que é a forma mais verdadeira de dizer.» O juiz guarda o cordel como prova — ou como lembrança.",
        next: "folheto1-1",
      },
      {
        label: "Jurar dizer só a verdade",
        hint: "Mão no peito, olhos no céu",
        effects: { fe: 2 },
        consequence:
          "Você jura por tudo que é sagrado. O juiz, homem de missa, baixa a guarda. Verdade jurada ainda é verdade, mesmo vindo de poeta.",
        next: "folheto1-1",
      },
      {
        label: "Avisar que os fatos são pequenos demais",
        hint: "A verdade precisa de enfeite para caber",
        effects: { loucura: 2, fama: 1 },
        consequence:
          "«Meritíssimo, fato sem enfeite é corpo sem roupa: pode até ser verdade, mas não se apresenta em sociedade.» O escrivão ri. O juiz anota alguma coisa que você prefere não ler.",
        next: "folheto1-1",
      },
    ],
  },
  "folheto1-1": {
    id: "folheto1-1",
    kicker: "Folheto I",
    title: "Pequeno Cantar Acadêmico a Modo de Introdução",
    location: "vila",
    locationLabel: "Taperoá, manhã de feira",
    art: "vila",
    folheto: 1,
    paragraphs: [
      "Naquela manhã, Taperoá, no Sertão do Cariri, acordou com sino, poeira e cheiro de rapadura, em clima de feira de cavalos. Você atravessou a praça com o passo de quem sabe que a História, mais cedo ou mais tarde, ia precisar do seu nome.",
      "Na feira, o povo já se juntava: vaqueiros de gibão, beatas de véu, meninos correndo atrás de nada. Era o palco perfeito para um herói se apresentar — ou para um homem comum fazer uma boa ação sem plateia.",
    ],
    choices: [
      {
        label: "Declamar versos no meio da feira",
        hint: "A praça inteira como plateia",
        effects: { fama: 2 },
        consequence:
          "Você sobe num caixote e solta a voz. Em dez minutos, a feira inteira sabe seu nome — e metade já inventou um apelido carinhoso para você.",
        next: "folheto1-2",
      },
      {
        label: "Ajudar uma velha com o feixe de lenha",
        hint: "Sem plateia, sem verso",
        gain: "Medalha de São Sebastião",
        effects: { fe: 2 },
        consequence:
          "A velha, agradecida, pendura no seu pescoço uma medalha de São Sebastião, gasta de tanto ser apertada em hora de aperto. «Para o senhor se guardar, meu filho.»",
        next: "folheto1-2",
      },
      {
        label: "Observar os estranhos da praça",
        hint: "Dois homens de chapéu baixo, olhando a estrada",
        effects: { loucura: 1, culpa: 1 },
        consequence:
          "Você repara nos dois estranhos que não compram nada e só olham para a estrada, como quem espera notícia. Quando percebem seu olhar, somem entre as barracas. Fica a pulga atrás da orelha.",
        next: "folheto1-2",
      },
    ],
  },
  "folheto1-2": {
    id: "folheto1-2",
    kicker: "Folheto I",
    title: "O baú da família",
    location: "vila",
    locationLabel: "Casa dos Quaderna, Taperoá",
    art: "pedra",
    folheto: 1,
    paragraphs: [
      "De volta em casa, você abre o baú onde a família guarda o que sobrou das glórias antigas: papéis amarelados, um brasão desenhado à mão e objetos que já viram tempos melhores.",
      "Um herói não sai para o sertão de mãos vazias. Escolha o que levar — o resto fica esperando a próxima aventura.",
    ],
    choices: [
      {
        label: "Levar o punhal do avô",
        hint: "Lâmina curta, honra longa",
        gain: "Punhal do avô",
        effects: { culpa: 1 },
        consequence:
          "O punhal pesa na cintura como pesa um sobrenome. Você se sente mais fidalgo — e um pouco mais suspeito, aos olhos de qualquer juiz.",
        next: "folheto1-3",
      },
      {
        label: "Levar a viola de cantoria",
        hint: "Dez cordas contra o mundo",
        gain: "Viola de cantoria",
        effects: { fama: 1 },
        consequence:
          "Você afina as cordas e o quarto inteiro parece escutar. Com uma viola, qualquer estrada vira palco e qualquer estranho vira plateia.",
        next: "folheto1-3",
      },
      {
        label: "Levar só a palavra e a fé",
        hint: "Mãos vazias, peito cheio",
        effects: { fe: 2, loucura: 1 },
        consequence:
          "Você fecha o baú sem tirar nada. Herói de verdade, você decide, carrega o reino por dentro. É bonito. É também um risco, se o sertão discordar.",
        next: "folheto1-3",
      },
    ],
  },
  "folheto1-3": {
    id: "folheto1-3",
    kicker: "Folheto I",
    title: "Notícia de cavaleiros",
    location: "vila",
    locationLabel: "Taperoá, fim de tarde",
    art: "cavaleiro",
    folheto: 1,
    paragraphs: [
      "No fim da tarde, um menino chega correndo da estrada que liga Taperoá à Vila de Estaca-Zero: viu cavaleiros ao longe, muitos, com bandeiras e jaulas de onças, levantando poeira como um exército de outro século.",
      "Taperoá prende a respiração. Cavaleiro com estandarte, naquela terra, ou é festa, ou é guerra, ou é o passado voltando para cobrar uma dívida antiga. Doutor Samuel Wandernes, promotor e poeta, já chamava aquilo de desfilada moura.",
    ],
    choices: [
      {
        label: "Montar e ir ver com os próprios olhos",
        hint: "Sozinho, antes que a poeira baixe",
        effects: { fama: 1, loucura: 1 },
        consequence:
          "Você monta sem esperar ninguém. Se é a História chegando, que ela encontre você a cavalo, e não escondido atrás da porta.",
        next: "juiz-1",
      },
      {
        label: "Avisar Taperoá e organizar a vigília",
        hint: "Sino, lamparinas e gente na praça de Taperoá",
        effects: { fe: 1, fama: 1 },
        consequence:
          "Você manda tocar o sino e junta o povo na praça, com lamparina e reza. Seja o que for que vem pela estrada de Estaca-Zero, vai encontrar Taperoá acordada — e você no meio dela, como um capitão.",
        next: "juiz-1",
      },
      {
        label: "Esconder-se e observar de longe",
        hint: "Prudência também é virtude de herói",
        effects: { culpa: 1 },
        consequence:
          "Você se posta atrás do muro do cemitério, de onde se vê a estrada inteira. Prudente, sim. Mas, contando depois, essa parte você vai enfeitar bastante.",
        next: "juiz-1",
      },
    ],
  },
  "juiz-1": {
    id: "juiz-1",
    kicker: "O Inquérito",
    title: "O juiz interrompe",
    location: "inquerito",
    locationLabel: "Cadeia de Taperoá",
    art: "inquerito",
    folheto: 1,
    paragraphs: [
      "De volta à sala do inquérito, o juiz levanta a mão. A caneta dele parou de escrever há algum tempo, o que nunca é bom sinal.",
    ],
    quote: {
      speaker: "O juiz",
      text: "Cavaleiros com bandeiras e jaulas de onças. Quantos? De onde vinham? E por que ninguém mais de Taperoá confirma isso?",
    },
    choices: [
      {
        label: "Engrandecer: eram dezenas, um exército",
        hint: "Se é para contar, que seja grande",
        effects: { loucura: 2, fama: 1 },
        consequence:
          "«Cerca de quarenta cavaleiros, meritíssimo, fora os matinadores, Frei Simão e os carros de jaula. A poeira não deixava contar direito, e poeira de exército é assim mesmo.» O escrivão volta a escrever, agora mais rápido.",
        next: "cavalgada-1",
      },
      {
        label: "Manter a versão sóbria",
        hint: "Alguns cavaleiros, ao longe, sem certeza",
        effects: { culpa: -1 },
        consequence:
          "Você admite que era longe, que havia poeira, que certeza mesmo, nenhuma. O juiz assente devagar. Sinceridade, vindo de você, quase o convence.",
        next: "cavalgada-1",
      },
      {
        label: "Apelar para a fé do juiz",
        hint: "Há coisas que só quem crê enxerga",
        effects: { fe: 1, culpa: -1 },
        consequence:
          "«O senhor sabe, meritíssimo: há sinais que não se veem com os olhos.» O juiz, que sabe, fica em silêncio um instante a mais do que devia.",
        next: "cavalgada-1",
      },
    ],
  },
  "cavalgada-1": {
    id: "cavalgada-1",
    kicker: "Folheto II",
    title: "O Caso da Estranha Cavalgada",
    location: "estrada",
    locationLabel: "Estrada para a Vila de Estaca-Zero",
    art: "estrada",
    folheto: 2,
    paragraphs: [
      "Na manhã seguinte, a estrada para a Vila de Estaca-Zero guardava o rastro: marcas de ferradura em fila, fundas, como se os cavalos carregassem peso de armadura — ou de segredo. Ao lado do caminho, lajedos enormes de pedra cinza e marrom, enfeitados de macambiras roxas e amarelas e coroas-de-frade de topes vermelho-sangue.",
      "O rastro seguia para o lado da Fazenda Onça Malhada e, depois, para onde a caatinga fecha e só quem conhece o caminho passa. As cercas de pedra faiscavam ao sol sertanejo, respondendo ao brilho das moedas e brochas que a tropa carregava. O sol já subia, impaciente, como um juiz de chapéu de couro.",
    ],
    choices: [
      {
        label: "Seguir o rastro pela estrada",
        hint: "Ferradura por ferradura",
        effects: { fama: 1 },
        consequence:
          "Você segue o rastro com olho de rastreador e pose de cavaleiro antigo. Cada marca na poeira vira, na sua cabeça, um capítulo inteiro.",
        next: "cantoria-1",
      },
      {
        label: "Cortar caminho pela caatinga",
        hint: "Mato fechado, espinho e atalho",
        requires: "Punhal do avô",
        effects: { loucura: 1 },
        consequence:
          "Com o punhal do avô, você abre caminho no mato como quem abre página de livro antigo. Sai do outro lado arranhado, vitorioso e meia hora na frente do rastro.",
        next: "cantoria-1",
      },
      {
        label: "Perguntar ao vaqueiro da porteira",
        hint: "Quem vive na estrada sabe da estrada",
        effects: { fe: 1 },
        consequence:
          "O vaqueiro cospe no chão, pensa e diz: «Passou gente de noite, seu Quaderna. Gente que não pede licença nem dá bom-dia.» Não é prova, mas é quase um testemunho.",
        next: "cantoria-1",
      },
    ],
  },
  "cantoria-1": {
    id: "cantoria-1",
    kicker: "Folheto II — Duelo de Cantoria",
    title: "O cantador da encruzilhada",
    location: "estrada",
    locationLabel: "Encruzilhada da estrada de Estaca-Zero",
    art: "cantoria",
    folheto: 2,
    paragraphs: [
      "Na encruzilhada, um cantador de chapéu de couro afina a viola debaixo de um juazeiro. É gente do Cordão Encarnado, pela fita no chapéu, e ele reconhece você de longe.",
      "No sertão, encruzilhada com cantador só tem uma saída honrosa: duelo de verso. Ele canta o mote e espera sua resposta — rimada, no tema, sem tropeçar.",
    ],
    quote: {
      speaker: "O cantador encarnado",
      text: "«Quem cruza a Pedra ao meio-dia / ouve sino sem igreja; / quem se diz rei dessa terra / que primeiro o povo veja!»",
    },
    choices: [
      {
        label: "Responder no tema e na rima",
        hint: "«O sino toca na pedra, / quem escuta é quem tem fé; / rei sem povo é só poeira, / meu reino é o que Deus quer!»",
        effects: { fama: 2 },
        consequence:
          "Rima certa, tema certo, e ainda uma ponta de teologia. O cantador ri, vencido com gosto, e bate palmas na viola. «Esse aí canta como quem manda.»",
        next: "cantoria-2",
      },
      {
        label: "Responder com verso bonito, mas fora do tema",
        hint: "Falar do mar, da lua e de uma saudade antiga",
        effects: { loucura: 1 },
        consequence:
          "Seu verso é lindo e não tem nada a ver com a pedra, o sino ou o rei. O cantador coça a cabeça: «Bonito, seu Quaderna. Mas o senhor fugiu do mote.»",
        next: "cantoria-2",
      },
      {
        label: "Insultar o cantador em verso",
        hint: "Rima com «chapéu» e falta de respeito",
        effects: { culpa: 1, fama: 1 },
        consequence:
          "A rima acerta e a educação erra feio. O cantador guarda a viola devagar, do jeito de quem guarda uma faca. Você ganhou o duelo e um inimigo.",
        next: "cantoria-2",
      },
    ],
  },
  "cantoria-2": {
    id: "cantoria-2",
    kicker: "Folheto II — Duelo de Cantoria",
    title: "Segundo mote",
    location: "estrada",
    locationLabel: "Encruzilhada da estrada de Estaca-Zero",
    art: "cantoria",
    folheto: 2,
    paragraphs: [
      "O cantador não se dá por vencido. Aperta a fita encarnada do chapéu, cospe na poeira e lança o segundo mote, mais afiado que o primeiro.",
    ],
    quote: {
      speaker: "O cantador encarnado",
      text: "«Teu cordão é só conversa, / teu brasão é papelão; / mostra a cor da tua bandeira / ou entrega o coração!»",
    },
    choices: [
      {
        label: "Responder com a viola, em galope",
        hint: "Ritmo rápido, rima fechada, bandeira erguida",
        requires: "Viola de cantoria",
        effects: { fama: 3 },
        consequence:
          "Você pega a viola e responde em galope, sem respirar, até o juazeiro parecer bater folha em palmas. O cantador tira o chapéu. Duelo encerrado, fama selada.",
        next: "fazenda-1",
      },
      {
        label: "Responder com calma e rima certa",
        hint: "«Minha bandeira é o sertão, / meu brasão é a palavra; / quem canta com coração / não precisa de outra lavra.»",
        effects: { fama: 2, fe: 1 },
        consequence:
          "Verso limpo, sem pressa e sem medo. O cantador assente, respeitoso: «Palavra também é bandeira, seu Quaderna. Dessa eu não discordo.»",
        next: "fazenda-1",
      },
      {
        label: "Declarar-se rei e encerrar o duelo",
        hint: "Majestade não rima por obrigação",
        effects: { loucura: 2, culpa: 1 },
        consequence:
          "Você se levanta, ergue o queixo e declara o duelo encerrado por decreto real. O cantador ri tanto que quase cai do banco. Rei, talvez. Vencedor do duelo, nem tanto.",
        next: "fazenda-1",
      },
    ],
  },
  "fazenda-1": {
    id: "fazenda-1",
    kicker: "Folheto II",
    title: "A porteira da Onça Malhada",
    location: "fazenda",
    locationLabel: "Fazenda Onça Malhada",
    art: "fazenda",
    folheto: 2,
    paragraphs: [
      "O rastro dos cavaleiros termina — ou se esconde — na porteira da Fazenda Onça Malhada, do seu tio e padrinho Dom Pedro Sebastião Garcia-Barretto, onde você se criou. Dois cachorros enormes guardam a entrada com o entusiasmo de quem não recebe visita há anos.",
      "Atrás da cerca, a casa-grande observa em silêncio. Na varanda da frente, a onça-pintada mansa criada solta no terreiro levanta a cabeça e reconhece você antes de qualquer gente.",
    ],
    choices: [
      {
        label: "Mostrar o cordel e pedir entrada como poeta",
        hint: "Poeta conhecido não é estranho",
        requires: "Cordel do Reino",
        effects: { fama: 2 },
        consequence:
          "Você ergue o folheto como quem ergue um salvo-conduto. Um vaqueiro lê o título, reconhece seu nome e manda os cachorros calarem. A porteira se abre.",
        next: "fazenda-2",
      },
      {
        label: "Mostrar a medalha e pedir água em nome de Deus",
        hint: "Hospitalidade é lei antiga do sertão",
        requires: "Medalha de São Sebastião",
        effects: { fe: 2 },
        consequence:
          "A medalha brilha no sol e a velha da casa aparece na janela. «Água para quem vem em nome de Deus não se nega.» A porteira se abre com reza e tudo.",
        next: "fazenda-2",
      },
      {
        label: "Gritar seu nome e títulos para a casa",
        hint: "Se a casa dorme, que acorde sabendo quem chegou",
        effects: { fama: 1, loucura: 1 },
        consequence:
          "Você anuncia nome, títulos e intenções em voz de praça pública. Os cachorros latem, a casa acorda e alguém, lá dentro, manda abrir — nem que seja para você parar de gritar.",
        next: "fazenda-2",
      },
      {
        label: "Pular a cerca pelos fundos",
        hint: "Sem anúncio, sem permissão",
        effects: { culpa: 2 },
        consequence:
          "Você entra como quem não deve — ou como quem deve muito. Os cachorros quase pegam sua perna, e a fazenda inteira fica sabendo da sua chegada do pior jeito.",
        next: "fazenda-2",
      },
    ],
  },
  "fazenda-2": {
    id: "fazenda-2",
    kicker: "Folheto II",
    title: "Azul ou encarnado, na varanda?",
    location: "fazenda",
    locationLabel: "Varanda da frente da Fazenda Onça Malhada",
    art: "fazenda",
    folheto: 2,
    paragraphs: [
      "Na varanda da frente da Onça Malhada, café passado, conversa séria e a onça mansa dormindo a dois passos. Seu tio e padrinho, Dom Pedro Sebastião Garcia-Barretto, quer saber de que lado você está na disputa que divide a terra: o Cordão Azul, dos que guardam a tradição e a fé antiga, ou o Cordão Encarnado, dos que querem o sertão novo, a qualquer preço.",
      "Na mesa, duas fitas esperam: uma azul, uma encarnada. No sertão, fita no chapéu vale mais que assinatura em papel.",
    ],
    quote: { speaker: "Dom Pedro Sebastião Garcia-Barretto", text: "E então, afilhado? Azul ou encarnado?" },
    choices: [
      {
        label: "Pegar a fita azul",
        hint: "Tradição, fé e o reino que há de vir",
        gain: "Fita azul",
        effects: { fe: 2, fama: 1 },
        consequence:
          "Você amarra a fita azul no chapéu com solenidade de coroação. Seu tio e padrinho sorri: «Sabia. Você tem cara de quem espera o rei voltar.»",
        next: "noite-1",
      },
      {
        label: "Pegar a fita encarnada",
        hint: "O sertão novo, custe o que custar",
        gain: "Fita encarnada",
        effects: { fama: 1, culpa: 1 },
        consequence:
          "A fita encarnada no seu chapéu muda o ar da varanda. Dom Pedro Sebastião fica sério: «Então é assim.» Você ganhou um lado — e perdeu a neutralidade.",
        next: "noite-1",
      },
      {
        label: "Recusar as duas: seu cordão é o da poesia",
        hint: "Nem azul, nem encarnado: dourado de verso",
        effects: { loucura: 2, fama: 1 },
        consequence:
          "«Meu cordão, padrinho, é o da poesia, que não se amarra em chapéu nenhum.» Ele ri, sem saber se você é gênio ou doido. Você também não sabe. É esse o charme.",
        next: "noite-1",
      },
    ],
  },
  "noite-1": {
    id: "noite-1",
    kicker: "Folheto II",
    title: "A noite e a visagem",
    location: "fazenda",
    locationLabel: "Fazenda Onça Malhada, de noite",
    art: "noite",
    folheto: 2,
    paragraphs: [
      "Você dorme na rede da varanda da Onça Malhada, com a fazenda inteira respirando em volta e a onça mansa guardando o terreiro. No meio da noite, acorda com um som que não sabe se é vento, sino distante ou casco de cavalo parado, esperando.",
      "Ao longe, recortada contra a lua, a Pedra do Reino parece maior do que de dia — como se, à noite, ela lembrasse do reino que guarda.",
    ],
    choices: [
      {
        label: "Rezar até o som passar",
        hint: "Oração antiga, aprendida de cor",
        effects: { fe: 2, loucura: 1 },
        consequence:
          "Você reza baixinho, palavra por palavra, até o coração acompanhar o ritmo. O som passa — ou você passa a não temê-lo, que no sertão dá quase no mesmo.",
        next: "cavalgada-2",
      },
      {
        label: "Levantar e anotar tudo em verso",
        hint: "Visagem que não vira verso se perde",
        effects: { fama: 2, loucura: 1 },
        consequence:
          "À luz da lamparina, você escreve a noite inteira: a pedra, a lua, o sino que ninguém tocou. Ao amanhecer, tem um folheto novo e olheiras de profeta.",
        next: "cavalgada-2",
      },
      {
        label: "Fingir que dorme e não ver nada",
        hint: "Há noites em que não ver é sabedoria",
        effects: { culpa: 1 },
        consequence:
          "Você fecha os olhos com força e decide que não viu nada. Mas, no inquérito, essa é justamente a parte que o juiz vai apertar: «E o senhor, dormia?»",
        next: "cavalgada-2",
      },
    ],
  },
  "cavalgada-2": {
    id: "cavalgada-2",
    kicker: "Folheto II",
    title: "A cavalgada passa",
    location: "estrada",
    locationLabel: "Estrada de Estaca-Zero, véspera de Pentecostes, perto do meio-dia",
    art: "cavaleiro",
    folheto: 2,
    paragraphs: [
      "É véspera de Pentecostes, 1º de junho de 1935, perto do meio-dia, e eles passam pela estrada de Estaca-Zero sob o sol sertanejo escaldante: à frente, o primeiro matinador a cavalo com a bandeira de ouro e preto — três onças vermelhas sobre ouro, contra-arminhos de prata sobre preto —, o segundo matinador a pé com a travessa de gaviões e carcarás e Frei Simão de burel branco, Coração-de-Jesus de seda vermelha no peito e estandarte de goles com sol, pomba e coroa de ouro.",
      "Atrás vêm cerca de quarenta cavaleiros de couro castanho, chapelões coroados de estrelas e moedas, arreios de medalhas faiscando e véstias poeirentas, e os carros de jaula: a onça-pintada dourada de manchas pretas e tons vermelhos, puxada por dois burros tosados e escovados, a onça-parda suçuarana, o par de pavões de cauda aberta como joia e a onça-negra Maçaroca de lombo pardo. É a Estranha Cavalgada, desfilada moura, feira de cavalos, companhia de circo e tribo cigano-sertaneja errante numa tropa só — agora a vinte passos de você, e o coração bate como tambor de festa junina. Examine cada figura de perto na estrada, se tiver coragem.",
    ],
    choices: [
      {
        label: "Seguir a cavalgada de longe",
        hint: "Sem ser visto, sem perder o rastro",
        effects: { fama: 1, loucura: 1 },
        consequence:
          "Você segue a cavalgada até onde a estrada dobra para a Pedra, entre lajedos de macambiras roxas e amarelas e coroas-de-frade de topes vermelho-sangue. Eles não olham para trás. Gente que não olha para trás ou é exército, ou é assombração — e você anota as duas hipóteses.",
        next: "pedra-1",
      },
      {
        label: "Chamar pelos cavaleiros em voz alta",
        hint: "«Quem vem lá, em nome de quem?»",
        effects: { fama: 2, culpa: 1 },
        consequence:
          "Sua voz corta o meio-dia. A fila inteira para por um instante — um instante só, gaviões e carcarás mexendo a cabeça na travessa — e depois segue, sem responder. Silêncio de cavaleiro também é resposta, e das mais assustadoras.",
        next: "pedra-1",
      },
      {
        label: "Esconder-se e contar os cavaleiros",
        hint: "Um, dois, três... para contar ao juiz",
        effects: { culpa: -1 },
        consequence:
          "De trás do juazeiro, você conta: cerca de quarenta cavaleiros, dois matinadores, Frei Simão, quatro jaulas e bandeiras que Doutor Pedro Gouveia, do Instituto, saberia ler brasão por brasão. Números certos, sem enfeite. É a parte mais sóbria do seu depoimento — e a que o juiz menos vai acreditar.",
        next: "pedra-1",
      },
    ],
  },
  "pedra-1": {
    id: "pedra-1",
    kicker: "Folheto II",
    title: "Diante da Pedra do Reino",
    location: "pedra",
    locationLabel: "A Pedra do Reino",
    art: "pedra",
    folheto: 2,
    paragraphs: [
      "A cavalgada some na direção da Pedra, e você fica diante dela: duas rochas enormes, erguidas no meio do sertão como porta de um reino que ninguém mais vê.",
      "Dizem os antigos que ali houve um reino, um rei esperado e um tesouro de fé. Dizem os novos que é só pedra. Você, que é poeta, sabe que pedra nenhuma é só pedra quando um povo inteiro sonha em cima dela.",
    ],
    choices: [
      {
        label: "Subir a Pedra até o topo",
        hint: "O sertão inteiro aos seus pés",
        effects: { loucura: 1, fama: 1 },
        consequence:
          "Você sobe agarrado nas fendas da rocha, com o vento empurrando e o coração mandando. Lá de cima, o sertão parece um mapa de um reino possível.",
        next: "pedra-2",
      },
      {
        label: "Deixar uma oferenda ao pé da Pedra",
        hint: "Um verso dobrado, uma oração, um respeito",
        effects: { fe: 2 },
        consequence:
          "Você dobra um verso seu e o coloca numa fenda da rocha, como quem entrega uma carta ao reino escondido. Se o rei voltar, vai saber seu nome.",
        next: "pedra-2",
      },
      {
        label: "Procurar marcas da cavalgada na pedra",
        hint: "Ferradura, cinza, qualquer prova",
        effects: { culpa: -1, fama: 1 },
        consequence:
          "Você examina o chão como um perito: cinza de fogueira recente, marca de ferradura, um fio de fita preso num espinho. Prova pouca, mas prova. O juiz vai ter que engolir essa.",
        next: "pedra-2",
      },
    ],
  },
  "pedra-2": {
    id: "pedra-2",
    kicker: "Folheto II",
    title: "O Quinto Império, por um instante",
    location: "pedra",
    locationLabel: "Topo da Pedra do Reino",
    art: "coroa",
    folheto: 2,
    paragraphs: [
      "No alto da Pedra, com o sol nascendo e o sertão dourado até onde a vista alcança, você entende — ou inventa, que às vezes é o mesmo gesto — o tamanho do seu sonho: um Quinto Império sertanejo, onde o poeta é rei e a palavra é lei.",
      "É um instante só. Mas há instantes que um homem carrega pelo resto da vida, e depois precisa explicar a um juiz.",
    ],
    choices: [
      {
        label: "Coroar-se rei, ali mesmo, em imaginação",
        hint: "Coroa de sol, trono de pedra, súditos de vento",
        effects: { loucura: 3, fama: 2 },
        consequence:
          "Você ergue os braços e se coroa com o sol nascendo atrás da cabeça. Ninguém vê. Todo mundo, um dia, vai ouvir falar. É assim que nascem os reinos e os inquéritos.",
        next: "retorno-1",
      },
      {
        label: "Ajoelhar-se e agradecer",
        hint: "Antes de ser rei, ser grato",
        effects: { fe: 3 },
        consequence:
          "Você se ajoelha na pedra quente e agradece pela vista, pela vida e pelo sonho. Se um dia houver reino, que comece assim: de joelhos, e não de espada.",
        next: "retorno-1",
      },
      {
        label: "Guardar o instante em segredo",
        hint: "Nem tudo se conta — nem ao juiz",
        effects: { culpa: -1, loucura: 1 },
        consequence:
          "Você desce da Pedra sem contar a ninguém o que sentiu lá em cima. Segredo guardado pesa menos que segredo contado — e rende mais, quando virar verso.",
        next: "retorno-1",
      },
    ],
  },
  "retorno-1": {
    id: "retorno-1",
    kicker: "Folheto II",
    title: "A volta à vila",
    location: "vila",
    locationLabel: "Taperoá, de volta",
    art: "vila",
    folheto: 2,
    paragraphs: [
      "Você volta a Taperoá com poeira na roupa e a história inteira na cabeça, maior do que quando saiu. Na praça, o povo quer saber: e os cavaleiros? E a Pedra? E o reino? Na Gazeta de Taperoá, Taparica já prepara a ilustração do folheto, e Lino Pedra-Verde já rima a cantiga do caso.",
      "É o momento mais perigoso da aventura de um poeta: a hora de contar. Contar de menos mata a fama. Contar demais alimenta o inquérito.",
    ],
    choices: [
      {
        label: "Contar tudo, com grandeza e exagero",
        hint: "A praça merece um espetáculo",
        effects: { fama: 2, loucura: 1, culpa: 1 },
        consequence:
          "Você conta a cavalgada como se fosse a volta de um exército encantado. A praça aplaude, os meninos repetem e, em três dias, a história já tem dragão. O juiz, quando ouvir, vai adorar — do jeito errado.",
        next: "inquerito-final-1",
      },
      {
        label: "Contar pouco, com mistério",
        hint: "«Vi o que vi. O resto é da Pedra.»",
        effects: { fama: 1, culpa: -1 },
        consequence:
          "Você conta o essencial e cala o resto, com ar de quem guarda segredo de Estado. Mistério bem administrado vale mais que exagero: o povo completa a história sozinho.",
        next: "inquerito-final-1",
      },
      {
        label: "Cantar a aventura em cordel na praça",
        hint: "Verso rimado, história selada",
        requires: "Cordel do Reino",
        effects: { fama: 3 },
        consequence:
          "Você canta a cavalgada em verso, do rastro à Pedra, e a praça inteira aprende o refrão. História cantada vira verdade do povo — e verdade do povo, juiz nenhum desmancha fácil.",
        next: "inquerito-final-1",
      },
    ],
  },
  "inquerito-final-1": {
    id: "inquerito-final-1",
    kicker: "O Inquérito",
    title: "As contradições",
    location: "inquerito",
    locationLabel: "Cadeia de Taperoá",
    art: "inquerito",
    folheto: 2,
    paragraphs: [
      "De volta à Cadeia de Taperoá, o juiz fecha o caderno de anotações e olha para você por cima dos óculos. A história acabou — a sua versão dela, pelo menos. Lá fora, o Bacharel Clemente Hará de Ravasco Anvérsio defende o Oncismo Negro-Tapuia do Brasil: fidelidade à realidade e às Onças do Sertão.",
      "Agora vem a parte em que ele decide o que você é: um gênio incompreendido, um doido inofensivo ou um suspeito perigoso. E ele decide com o que você disser a seguir.",
    ],
    quote: {
      speaker: "O juiz",
      text: "Sua história tem uma desfilada moura que ninguém viu, jaulas de onças, um reino dentro de uma pedra e um rei que é o senhor mesmo. O que me diz?",
    },
    choices: [
      {
        label: "Defender-se como gênio incompreendido",
        hint: "Todo gênio parece doido para quem não entende",
        effects: { fama: 2, loucura: 1 },
        consequence:
          "«Meritíssimo, a História está cheia de gênios que os juízes do tempo deles chamaram de doidos.» O juiz não ri. Também não manda prender. É um começo.",
        next: "inquerito-final-2",
      },
      {
        label: "Defender-se pela fé",
        hint: "Quem crê não precisa provar tudo",
        effects: { fe: 2, culpa: -1 },
        consequence:
          "«Eu só contei o que vi e o que creio. Se a fé é crime, meritíssimo, metade do sertão está presa comigo.» O juiz, homem de missa, mexe-se na cadeira.",
        next: "inquerito-final-2",
      },
      {
        label: "Confessar o medo e a verdade simples",
        hint: "Sem enfeite, pela primeira vez",
        effects: { culpa: -2, fama: -1 },
        consequence:
          "Você baixa a cabeça e admite: teve medo, exagerou um pouco, queria ser importante. É a frase mais verdadeira do inquérito inteiro — e a que mais desarma o juiz.",
        next: "inquerito-final-2",
      },
    ],
  },
  "inquerito-final-2": {
    id: "inquerito-final-2",
    kicker: "O Inquérito",
    title: "A última palavra",
    location: "inquerito",
    locationLabel: "Cadeia de Taperoá",
    art: "inquerito",
    folheto: 2,
    paragraphs: [
      "O escrivão molha a pena. O juiz cruza as mãos. Lá fora, a vila espera notícias suas como quem espera chuva.",
      "Você tem direito a uma última palavra antes do veredito parcial. Escolha como quer ser lembrado — pelo menos até o próximo folheto.",
    ],
    quote: { speaker: "O juiz", text: "Última palavra, Quaderna. Faça bom uso dela." },
    choices: [
      {
        label: "Um verso de despedida, de pé",
        hint: "Se for para cair, que seja rimando",
        effects: { fama: 2, loucura: 1 },
        consequence:
          "Você se levanta e recita um verso sobre a Pedra, o rei que há de vir e o poeta que fica. A sala inteira escuta em silêncio. Até o juiz.",
        next: "veredito",
      },
      {
        label: "Pedir perdão e prometer juízo",
        hint: "Cabeça baixa, coração aberto",
        effects: { fe: 1, culpa: -2 },
        consequence:
          "«Perdão pelo exagero, meritíssimo. Prometo juízo.» Ninguém na sala acredita na promessa, mas todo mundo acredita no pedido. Às vezes basta.",
        next: "veredito",
      },
      {
        label: "Anunciar que a história continua",
        hint: "Isto foi só o Folheto II, meritíssimo",
        effects: { loucura: 2, fama: 1, culpa: 1 },
        consequence:
          "«Meritíssimo, isto foi só o começo. Ainda faltam a emboscada, o castelo, a demanda do Sangral...» O juiz olha para o escrivão como quem olha para um homem condenado a ouvir. Na Gazeta, Taparica já risca a capa do próximo folheto.",
        next: "veredito",
      },
    ],
  },
};

// Ordem narrativa das cenas. A Estranha Cavalgada só entra no mundo quando
// chega a vez dela: a cena "A cavalgada passa" (Folheto II), depois da
// noite na Onça Malhada. Antes disso há só a notícia dos cavaleiros e o
// rastro na estrada — a tropa não fica plantada na encruzilhada desde o
// começo. Quem já passou dessa etapa continua vendo a cavalgada; quem
// ainda não chegou não a vê, mesmo que tenha examinado alguma figura dela
// numa versão anterior — o exame fica registrado no progresso e vale
// quando ela chegar, sem antecipar a tropa.
const SCENE_ORDER: string[] = [
  "inicio", "inquerito-1", "inquerito-2", "folheto1-1", "folheto1-2",
  "folheto1-3", "juiz-1", "cavalgada-1", "cantoria-1", "cantoria-2",
  "fazenda-1", "fazenda-2", "noite-1", "cavalgada-2", "pedra-1",
  "pedra-2", "retorno-1", "inquerito-final-1", "inquerito-final-2",
  "veredito",
];
function cavalcadeHasArrived(p: Progress): boolean {
  const effectiveScene = p.pending?.next ?? p.sceneId;
  return SCENE_ORDER.indexOf(effectiveScene) >= SCENE_ORDER.indexOf("cavalgada-2");
}

const FOLHETOS: string[] = [
  "Pequeno Cantar Acadêmico a Modo de Introdução",
  "O Caso da Estranha Cavalgada",
  "A Aventura da Emboscada Sertaneja",
  "O Caso do Fazendeiro Degolado",
  "Primeira Notícia dos Quadernas e da Pedra do Reino",
  "O Primeiro Império",
  "O Segundo Império",
  "O Terceiro Império",
  "O Quarto Império",
  "O Quinto Império",
  "A Aventura de Rosa e de La Condessa",
  "O Reino da Poesia",
  "O Caso da Cavalhada",
  "O Caso do Castelo Sertanejo",
  "O Sonho do Castelo Verdadeiro",
  "A Viagem",
  "A Primeira Caçada Aventurosa",
  "A Segunda Caçada Aventurosa",
  "O Caso da Coroa Extraviada",
  "A Terceira Caçada Aventurosa",
  "As Pedras do Reino",
  "A Sagração do Quinto Império",
  "Crônica dos Garcia-Barrettos",
  "O Caso do Filósofo Sertanejo",
  "O Fidalgo dos Engenhos",
  "O Caso dos Três Emparedados",
  "A Academia e o Gênio Brasileiro Desconhecido",
  "A Sessão a Cavalo e o Gênio da Raça",
  "O Gênio Máximo da Humanidade",
  "A Filosofia do Penetral",
  "O Romance do Castelo",
  "A Trágica Desaventura do Rei Zumbi dos Palmares",
  "O Estranho Caso do Cavaleiro Diabólico",
  "Marítima Odisseia de um Fidalgo Brasileiro",
  "A Trágica Desaventura de Dom Sebastião, Rei de Portugal e do Brasil",
  "O Gênio da Raça e o Cantador da Borborema",
  "A Teia do Meu Processo",
  "O Caso da Cabeçada Involuntária",
  "O Cordão Azul e o Cordão Encarnado",
  "Cantar dos Nossos Cavalos",
  "As Armas e os Barões Assinalados",
  "O Duelo",
  "O Almoço do Condenado",
  "A Visagem da Moça Caetana",
  "As Desventuras de um Corno Desambicioso",
  "O Reino da Pedra Fina",
  "A Aventura dos Cachorros Amaldiçoados",
  "A Confissão da Possessa",
  "A Cadeia",
  "O Inquérito",
  "O Crime Indecifrável",
  "Os Três Irmãos Sertanejos",
  "Meus Doze Pares de França",
  "A Parada dos Fidalgos Sertanejos",
  "De Novo a Cavalgada",
  "A Visagem da Besta Bruzacã",
  "Invasão e Tomada da Vila",
  "A Aventura da Onça Mijadeira",
  "O Grande Pretendente",
  "A Furna Misteriosa",
  "O Caso do Cego Teológico",
  "O Atentado Misterioso",
  "O Encontro de Dois Irmãos",
  "A Cachorra Cantadeira e o Anel Misterioso",
  "De Novo a Pedra do Reino",
  "A Filha Noiva do Pai, ou Amor, Culpa e Perdão",
  "O Emissário do Azul e as Juras de Castidade",
  "O Caso do Cachorro Mal Comportado",
  "A Estranha Aventura do Cavalo Concertante",
  "O Carneiro Cabeludo",
  "O Caso do Jaguar Sarnento",
  "O Almoço do Profeta",
  "Cavalhadas de São João na Judeia",
  "A Astrosa Desaventura dos Gaviões Cegadores",
  "O Ajudante de Profeta",
  "A Gruta Sumeriana do Deserto Sertanejo",
  "Cantar do Fidalgo Pobre",
  "A Cegueira Epopeica",
  "O Emissário do Cordão Encarnado",
  "O Roteiro do Tesouro",
  "A Cantiga da Velha do Badalo",
  "A Demanda do Sangral",
  "O Vinho da Pedra do Reino",
  "O Enviado do Divino",
  "A Sagração do Gênio Brasileiro Desconhecido",
];

function roman(n: number): string {
  const table: [number, string][] = [
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let rest = n;
  let out = "";
  for (const [value, glyph] of table) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}

interface Verdict {
  id: string;
  title: string;
  text: string;
}

function computeVerdict(p: Progress): Verdict {
  if (p.culpa >= 7) {
    return {
      id: "suspeito-perigoso",
      title: "Suspeito perigoso",
      text: "O juiz fecha o caderno com força. «O senhor é perigoso, Quaderna. Não pelo que fez — pelo que faz os outros acreditarem.» Você continua preso, sob vigilância, e a vila inteira comenta. Mas repare: suspeito perigoso também é um título. E título, no sertão, é começo de lenda.",
    };
  }
  if (p.fama >= 8 && p.loucura >= 4) {
    return {
      id: "genio-incompreendido",
      title: "Gênio incompreendido",
      text: "O juiz tira os óculos e esfrega os olhos. «Não sei se o senhor é um gênio ou um doido, Quaderna. Mas sei que ninguém inventa uma história dessas sem ter um dom.» Você sai do inquérito de cabeça erguida, com a fama maior do que quando entrou. O reino, por enquanto, continua dentro da Pedra — e dentro de você.",
    };
  }
  if (p.loucura >= 6) {
    return {
      id: "doido-inofensivo",
      title: "Doido inofensivo",
      text: "O juiz balança a cabeça, quase sorrindo. «O senhor é um doido, Quaderna. Mas um doido inofensivo, daqueles que a vila protege.» Você está livre para voltar à praça, à viola e aos seus reinos imaginários. Liberdade com fama de doido: há destinos piores para um poeta.",
    };
  }
  if (p.fe >= 8) {
    return {
      id: "genio-incompreendido",
      title: "Gênio incompreendido",
      text: "O juiz fica um tempo em silêncio. «A sua fé é maior que as suas provas, Quaderna. E, nesta terra, isso ainda conta.» Você sai livre e respeitado, com a medalha no peito e a certeza de que o Quinto Império, se vier, virá primeiro para quem acredita.",
    };
  }
  return {
    id: "doido-inofensivo",
    title: "Doido inofensivo",
    text: "O juiz suspira e manda soltar você. «Vá, Quaderna. Vá contar suas histórias na praça, que é o seu lugar.» Você sai livre, nem gênio consagrado nem culpado condenado — apenas o poeta de Taperoá, com a Pedra esperando a próxima aventura.",
  };
}

const clampMeter = (v: number) => Math.max(0, Math.min(15, v));

// Insígnias heráldicas originais, desenhadas no mesmo traço de gravura:
// sol, lua, estrela, cruz, onça, cavalo, boi, pássaro, serpente, pedra,
// viola e coroa. Usadas em medidores, inventário, mapa, capas e faixas.
function Insignia({ kind, className }: { kind: InsigniaKind; className?: string }) {
  const cut = "#f4ead2";
  let content: ReactNode = null;
  if (kind === "sol") {
    content = (
      <>
        <path d="M24 2v8M24 38v8M2 24h8M38 24h8M8 8l6 6M34 34l6 6M40 8l-6 6M14 34l-6 6" fill="none" stroke="currentColor" strokeWidth="3.6" />
        <circle cx="24" cy="24" r="8.5" fill="none" stroke="currentColor" strokeWidth="3.6" />
        <circle cx="24" cy="24" r="2.8" fill="currentColor" />
      </>
    );
  } else if (kind === "lua") {
    content = (
      <>
        <path d="M33 4a20 20 0 1 0 11 28A16 16 0 0 1 33 4z" fill="currentColor" />
        <polygon points="37,6 39,12 45,12 40.5,16 42,22 37,18.5 32,22 33.5,16 29,12 35,12" fill="currentColor" />
      </>
    );
  } else if (kind === "estrela") {
    content = (
      <polygon
        points="24,2 28.6,15.4 40,8.5 32.6,19.4 46,24 32.6,28.6 40,39.5 28.6,32.6 24,46 19.4,32.6 8,39.5 15.4,28.6 2,24 15.4,19.4 8,8.5 19.4,15.4"
        fill="currentColor"
      />
    );
  } else if (kind === "cruz") {
    content = (
      <>
        <polygon points="19,3 29,3 29,14 41,14 41,25 29,25 29,45 19,45 19,25 7,25 7,14 19,14" fill="currentColor" />
        <polygon points="24,16 27.5,19.5 24,23 20.5,19.5" fill={cut} />
      </>
    );
  } else if (kind === "onca") {
    content = (
      <>
        <path d="M5 13c-2 9 1 14 7 16l2 12h5l-1-10h13l1 10h5l-2-13c4-1 7-4 8-8l5-1-3-6-5 2c-2-3-6-5-11-5H13c-4 0-7 1-8 3z" fill="currentColor" />
        <polygon points="36,6 40,2 41,9" fill="currentColor" />
        <circle cx="16" cy="18" r="2.2" fill={cut} />
        <circle cx="24" cy="15" r="2.2" fill={cut} />
        <circle cx="29" cy="21" r="2.2" fill={cut} />
        <circle cx="41" cy="13" r="1.6" fill={cut} />
      </>
    );
  } else if (kind === "cavalo") {
    content = (
      <>
        <path d="M13 45V27c0-8 3-14 9-18l3-6 5 5c6 1 10 5 12 11l2 8-7 2-4-6c-3 2-5 5-6 9v13z" fill="currentColor" />
        <path d="M18 14c-3 5-4 11-4 18" fill="none" stroke={cut} strokeWidth="2.4" />
        <circle cx="31" cy="17" r="2" fill={cut} />
      </>
    );
  } else if (kind === "boi") {
    content = (
      <>
        <path d="M4 8c5 7 11 10 20 10s15-3 20-10" fill="none" stroke="currentColor" strokeWidth="4.4" />
        <polygon points="8,20 15,17 14,25" fill="currentColor" />
        <polygon points="40,20 33,17 34,25" fill="currentColor" />
        <polygon points="15,15 33,15 36,29 30,43 18,43 12,29" fill="currentColor" />
        <circle cx="19" cy="26" r="2" fill={cut} />
        <circle cx="29" cy="26" r="2" fill={cut} />
        <circle cx="24" cy="37" r="4" fill="none" stroke={cut} strokeWidth="2.2" />
      </>
    );
  } else if (kind === "passaro") {
    content = (
      <>
        <path d="M6 35c9 2 17-1 22-8l7-10 7-2-4 7c1 8-3 16-11 20l-3 4h-4l1-4c-6 0-11-2-15-7z" fill="currentColor" />
        <path d="M15 33c5 0 10-3 13-8" fill="none" stroke={cut} strokeWidth="2.4" />
        <path d="M8 35l-4 7M13 37l-2 7" stroke="currentColor" strokeWidth="3" fill="none" />
        <circle cx="34" cy="19" r="1.8" fill={cut} />
      </>
    );
  } else if (kind === "serpente") {
    content = (
      <>
        <path d="M13 43c15 0 21-6 21-14S29 16 20 16c-6 0-9-3-8-8" fill="none" stroke="currentColor" strokeWidth="5.4" />
        <polygon points="6,1 19,4 10,13" fill="currentColor" />
        <path d="M7 4L2 1M7 6L2 7" stroke="currentColor" strokeWidth="2.2" fill="none" />
        <circle cx="11" cy="6" r="1.5" fill={cut} />
      </>
    );
  } else if (kind === "pedra") {
    content = (
      <>
        <polygon points="9,45 12,11 20,6 22,45" fill="currentColor" />
        <polygon points="26,45 28,6 36,11 39,45" fill="currentColor" />
        <path d="M14 18l5-2M14 28l6-2M31 18l4 2M30 28l6 2" stroke={cut} strokeWidth="2" fill="none" />
        <circle cx="24" cy="7" r="3.2" fill="currentColor" />
      </>
    );
  } else if (kind === "viola") {
    content = (
      <>
        <polygon points="26,19 37,3 42,6 31,22" fill="currentColor" />
        <path d="M23 19c5 0 8 3 8 7 0 3-2 5-4 6 3 1 6 4 6 8a10 7.5 0 1 1-20 0c0-4 3-7 6-8-2-1-4-3-4-6 0-4 3-7 8-7z" fill="currentColor" />
        <circle cx="23" cy="34" r="3.6" fill={cut} />
      </>
    );
  } else {
    content = (
      <>
        <polygon points="5,37 8,15 17,25 24,9 31,25 40,15 43,37" fill="currentColor" />
        <rect x="5" y="38" width="38" height="6" fill="currentColor" />
        <circle cx="8" cy="12" r="3" fill="currentColor" />
        <circle cx="24" cy="6" r="3" fill="currentColor" />
        <circle cx="40" cy="12" r="3" fill="currentColor" />
      </>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      {content}
    </svg>
  );
}

// Faixa ornamental de tapeçaria/cerâmica com insígnias e losangos.
function ArmorialBand({ className = "" }: { className?: string }) {
  const kinds: InsigniaKind[] = [
    "sol", "lua", "estrela", "cruz", "onca", "cavalo",
    "boi", "passaro", "serpente", "pedra", "coroa",
  ];
  const tones = ["text-[#e3b94e]", "text-[#f4ead2]", "text-[#c07a1e]"];
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-between overflow-hidden border-y-2 border-[#14100c] bg-[#173f7a] px-1.5 py-[3px] ${className}`}
    >
      {kinds.map((kind, i) => (
        <span key={i} className="flex shrink-0 items-center gap-1.5">
          <Insignia kind={kind} className={`h-4 w-4 ${tones[i % tones.length]}`} />
          <span className="h-1.5 w-1.5 rotate-45 border border-[#c9971c] bg-[#a62b1f]" />
        </span>
      ))}
    </div>
  );
}

// Rosácea geométrica dos cantos do palco e dos painéis.
function Rosace({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="22" fill="#173f7a" stroke="#c9971c" strokeWidth="2.4" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <ellipse
          key={angle}
          cx="24"
          cy="12"
          rx="5"
          ry="8.5"
          fill="#a62b1f"
          stroke="#c9971c"
          strokeWidth="1.4"
          transform={`rotate(${angle} 24 24)`}
        />
      ))}
      <circle cx="24" cy="24" r="6" fill="#c9971c" stroke="#14100c" strokeWidth="2" />
      <circle cx="24" cy="24" r="2.2" fill="#14100c" />
    </svg>
  );
}

// Escudo com insígnia: medidores, inventário, mapa e capas.
function ShieldBadge({
  kind,
  tone,
  className = "h-11 w-10",
}: {
  kind: InsigniaKind;
  tone: string;
  className?: string;
}) {
  return (
    <span className={`shield-clip flex shrink-0 bg-[#14100c] p-[3px] ${className}`} aria-hidden="true">
      <span
        className="shield-clip flex w-full items-center justify-center"
        style={{ backgroundColor: tone }}
      >
        <Insignia
          kind={kind}
          className={`h-[62%] w-[62%] ${tone === MARFIM ? "text-[#14100c]" : "text-[#f4ead2]"}`}
        />
      </span>
    </span>
  );
}



// ---------------------------------------------------------------------------
// Interface do RPG de ação: o mundo isométrico é a tela principal; a
// história acontece em janelas de diálogo com escolhas sobre o mundo,
// como no gênero. Personagem, mochila, missões, mapa, diário e ajustes
// abrem em painéis sobre o jogo.
// ---------------------------------------------------------------------------

type Panel = "none" | "personagem" | "mochila" | "missoes" | "mapa" | "diario" | "ajustes";

const PLACES: { id: string; label: string; x: number; y: number; insignia: InsigniaKind }[] = [
  { id: "inquerito", label: "Cadeia de Taperoá", x: 16, y: 86, insignia: "coroa" },
  { id: "vila", label: "Taperoá", x: 29, y: 63, insignia: "cruz" },
  { id: "gazeta", label: "Gazeta de Taperoá", x: 45, y: 76, insignia: "viola" },
  { id: "cavalgada", label: "A Estranha Cavalgada", x: 49, y: 53, insignia: "onca" },
  { id: "estrada", label: "Estrada de Estaca-Zero", x: 62, y: 41, insignia: "cavalo" },
  { id: "fazenda", label: "Fazenda Onça Malhada", x: 74, y: 30, insignia: "boi" },
  { id: "pedra", label: "Pedra do Reino", x: 87, y: 14, insignia: "pedra" },
];

// Mapa-múndi da região do romance (carta armorial, sem escala): cidades
// nomeadas e estradas-região ligando os lugares, com vilarejos, sítios,
// fazendas, capelas e furnas como pontos menores. Nesta etapa só a
// região de Taperoá é jogável; os demais lugares são destinos futuros,
// marcados como ainda não abertos — sem fingir que já dá para ir.
interface WorldPlace {
  id: string; label: string; x: number; y: number;
  kind: "cidade" | "pedra" | "vilarejo" | "fazenda" | "capela" | "furna" | "sitio";
  insignia: InsigniaKind; playable: boolean; desc: string;
}
const WORLD_PLACES_MAP: WorldPlace[] = [
  { id: "taperoa", label: "Taperoá", x: 27, y: 47, kind: "cidade", insignia: "cruz", playable: true,
    desc: "Região jogável agora: vila, Cadeia onde Quaderna conta o relato, Gazeta, estrada de Estaca-Zero, Fazenda Onça Malhada, furna escura e a Pedra ao fundo. É aqui que sua história começa." },
  { id: "pedra-reino", label: "Pedra do Reino", x: 50, y: 40, kind: "pedra", insignia: "pedra", playable: false,
    desc: "No centro da carta, como no centro do relato de Quaderna: as duas torres de pedra onde ele jura que o Quinto Império há de nascer. Dá para chegar à Pedra pela região de Taperoá; a região própria dela ainda não abriu." },
  { id: "belmonte", label: "São José do Belmonte", x: 46, y: 71, kind: "cidade", insignia: "sol", playable: false,
    desc: "Cidade ao sul da Pedra, terra das pedras e das histórias de reino enterrado. Destino futuro: a estrada-região já está desenhada, mas a região ainda não abriu." },
  { id: "carnauba", label: "Carnaúba", x: 67, y: 66, kind: "cidade", insignia: "passaro", playable: false,
    desc: "Cidade a sudeste, de feira grande e cantoria, na estrada que desce para o mar. Destino futuro: ainda não aberto nesta etapa." },
  { id: "recife", label: "Recife", x: 84, y: 41, kind: "cidade", insignia: "coroa", playable: false,
    desc: "A capital, na beira do mar: jornal, porto e gente que acha o sertão uma história inventada. Destino futuro: ainda não aberto nesta etapa." },
  { id: "estaca-zero", label: "Vila de Estaca-Zero", x: 36, y: 63, kind: "vilarejo", insignia: "cavalo", playable: false,
    desc: "Vilarejo no fim da estrada que sai de Taperoá — por onde a Estranha Cavalgada passa quando chega a vez dela. O vilarejo em si ainda não abriu." },
  { id: "onca-malhada", label: "Fazenda Onça Malhada", x: 19, y: 24, kind: "fazenda", insignia: "boi", playable: true,
    desc: "Fazenda do tio e padrinho de Quaderna, dentro da região jogável de Taperoá: varanda, onça mansa solta e porteira." },
  { id: "capela-caminho", label: "Capela Cruzeiro", x: 61, y: 47, kind: "capela", insignia: "cruz", playable: false,
    desc: "Capela de beira de estrada a leste da Pedra, com cruzeiro, santo de barro e flores de papel. Ponto da região, ainda sem área própria." },
  { id: "furna-escura", label: "Furna escura", x: 39, y: 22, kind: "furna", insignia: "lua", playable: true,
    desc: "Boca de pedra ao norte da Onça Malhada, dentro da região de Taperoá: o escuro fecha em volta e as visagens moram lá." },
  { id: "sitio-lajedo", label: "Sítio do Lajedo", x: 57, y: 56, kind: "sitio", insignia: "serpente", playable: false,
    desc: "Sítio entre lajedos e macambiras, no caminho para Belmonte. Ponto futuro da região." },
  { id: "sitio-acude", label: "Açude Velho", x: 18, y: 61, kind: "sitio", insignia: "boi", playable: false,
    desc: "Açude velho a sudoeste de Taperoá, espelho de céu no meio da caatinga. Ponto futuro da região." },
];
const WORLD_ROADS: string[] = [
  // Estradas-região pontilhadas, como na carta de referência:
  // Taperoá–Pedra–Recife, Pedra–Belmonte–Carnaúba–Recife e
  // Taperoá–Estaca-Zero–Belmonte.
  "M27 47 Q38 40 50 40 Q68 38 84 41",
  "M50 40 Q48 58 46 71 Q56 70 67 66 Q78 55 84 41",
  "M27 47 Q31 56 36 63 Q41 68 46 71",
  "M23 29 Q25 38 27 47",
];

// Quem aparece na cavalgada, quem é só mencionado e os lugares e termos
// da lista de aparências. Personagem sem roupa descrita entra pelo papel.
const CAVALCADE_PEOPLE: [string, string][] = [
  ["Quaderna, o narrador", "Cronista-fidalgo, rapsodo-acadêmico e poeta-escrivão; membro do Instituto Genealógico e Histórico do Sertão do Cariri, criado na Fazenda Onça Malhada, entendido em heráldica e em onças."],
  ["Primeiro matinador", "À frente, a cavalo, com a bandeira de ouro e preto: três onças vermelhas sobre ouro e contra-arminhos de prata sobre preto."],
  ["Segundo matinador", "Atrás, a pé, com o varapau de travessa coberta de gaviões e carcarás amarrados pelos pés às argolas."],
  ["Frei Simão", "Monge-cavaleiro e frade-cangaceiro: burel branco, Coração-de-Jesus de seda vermelha, cartucheira sobre o hábito, mosquetão às costas e estandarte de goles com sol de dezesseis raios, pomba e coroa de ouro."],
  ["Os cavaleiros", "Cerca de quarenta, de couro castanho, gibões e perneiras com placas e brochas de metal, chapelões coroados de estrelas e moedas, arreios de medalhas e esporas de estrela de fogo."],
  ["Taparica Pajeú-Quaderna", "Meio-irmão, lenhador e riscador das ilustrações dos folhetos; copiou a primeira bandeira e talhou a segunda em casca de cajá."],
  ["Doutor Samuel Wandernes", "Intelectual, poeta e promotor da comarca; chamou a tropa de desfilada moura."],
  ["Doutor Pedro Gouveia", "Fundador do Instituto Genealógico e Histórico do Sertão do Cariri; explicou o simbolismo das bandeiras."],
  ["Cantador Lino Pedra-Verde", "Cantador e poeta; fez folheto sobre o caso da cavalgada."],
  ["Dom Pedro Sebastião Garcia-Barretto", "Tio e padrinho de Quaderna, dono da Fazenda Onça Malhada, onde a onça-pintada mansa era criada solta na varanda da frente."],
  ["Eusébio Monteiro", "Amigo de rua de Quaderna, citado nas histórias de onça."],
  ["Bacharel Clemente Hará de Ravasco Anvérsio", "Advogado, filósofo e mestre-escola; lidera o Oncismo Negro-Tapuia do Brasil."],
];
const CAVALCADE_MENTIONED: [string, string][] = [
  ["Antônio Gonçalves Dias", "Poeta e visionário que previu a cavalgada."],
  ["Severino Montenegro", "Poeta pernambucano do soneto famoso do guerreiro mouro."],
  ["Joaquim de Souza-Andrade", "Bardo brasileiro dos versos de onças no sertão."],
  ["Antônio Conselheiro", "Viu visões em Canudos, o império pedregoso e sitiado."],
  ["Padre Aristides Ferreira", "Padre-cangaceiro degolado em Piancó, em 1926."],
  ["Doutor Manuel de Oliveira Lima", "Acadêmico pernambucano que escreveu de bispos e monges medievais de armadura."],
];
const CAVALCADE_PLACES: [string, string][] = [
  ["Taperoá e a estrada de Estaca-Zero", "Vila do Sertão do Cariri e a estrada que a liga à Vila de Estaca-Zero, por onde a tropa passou na véspera de Pentecostes, perto do meio-dia."],
  ["Fazenda Onça Malhada", "Varanda da frente onde a onça-pintada mansa era criada solta; Quaderna se criou ali."],
  ["Cadeia de Taperoá", "Onde Quaderna escreve e narra o inquérito."],
  ["Gazeta de Taperoá", "Onde ele imprime os folhetos, com ilustrações riscadas por Taparica."],
  ["Instituto e Oncismo", "O Instituto Genealógico e Histórico do Sertão do Cariri exige curso completo de bandeiras, brasões e assuntos armoriais; o Oncismo Negro-Tapuia do Brasil exige fidelidade à realidade e às Onças do Sertão."],
  ["Termos de brasão", "De goles é o vermelho do campo; contra-arminhos são as sementinhas de prata; aspa, ou santor, é a cruz diagonal."],
  ["Canudos e Piancó", "Só menções nas falas e nos folhetos — não são lugares desta estrada."],
];

interface Step { speaker: string; portrait: string; tone: string; text: string }
function buildSteps(scene: Scene): Step[] {
  const steps: Step[] = scene.paragraphs.map((text) => ({
    speaker: "Quaderna conta", portrait: quadernaNeutro, tone: AZUL, text,
  }));
  if (scene.quote) {
    const s = scene.quote.speaker;
    steps.push({
      speaker: s,
      portrait: s.includes("juiz") ? juizNeutro : s.includes("cantador") ? cantadorNeutro : s.includes("Sebastião") ? fazendeiroSprite : quadernaNeutro,
      tone: s.includes("juiz") ? PRETO : s.includes("cantador") ? ENCARNADO : s.includes("Sebastião") ? COURO : AZUL,
      text: scene.quote.text,
    });
  }
  return steps;
}

function effectChips(effects: Effects, gain?: string | null) {
  const chips: { label: string; good: boolean }[] = [];
  for (const meter of METERS) {
    const delta = effects[meter.key];
    if (delta) chips.push({ label: `${meter.label} ${delta > 0 ? "+" : ""}${delta}`, good: meter.key === "culpa" ? delta < 0 : delta > 0 });
  }
  if (gain) chips.push({ label: `Item: ${gain}`, good: true });
  return chips;
}

export function App() {
  const query = useQuery({ queryKey: ["progress"], queryFn: () => api.getProgress({}) });
  const [state, setState] = useState<Progress | null>(null);
  const [panel, setPanel] = useState<Panel>("none");
  // Lado dos botões principais: onde fica o grupo de se mover (joystick,
  // poção e cura); atacar e habilidades ficam no outro lado. Preferência
  // do aparelho, guardada neste navegador.
  const [controlsSide, setControlsSide] = useState<"left" | "right">(() => {
    try {
      return window.localStorage.getItem("pedra-do-reino-controles") === "right" ? "right" : "left";
    } catch {
      return "left";
    }
  });
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [session, setSession] = useState(0);
  // Entrada do jogo: tela inicial (continuar ou começar de novo),
  // criação de personagem e o jogo em si. Quem já tem progresso entra
  // nele sem perder nada; a criação vale para jogo novo — ou, no modo
  // "adopt", para dar nome e classe a um progresso antigo mantendo tudo.
  const [entry, setEntry] = useState<"title" | "create" | "game">("title");
  const [createMode, setCreateMode] = useState<"new" | "adopt">("new");
  const [heroNameInput, setHeroNameInput] = useState("");
  const [heroNameError, setHeroNameError] = useState("");
  const [nameSuggestion, setNameSuggestion] = useState(0);
  const [draftClass, setDraftClass] = useState<HeroClassId>("cantador");
  const [draftAppearance, setDraftAppearance] = useState<HeroAppearanceId>("encarnado");
  const [draftOrigin, setDraftOrigin] = useState<HeroOriginId>("taperoa");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmLegacy, setConfirmLegacy] = useState(false);
  // Progresso separado por pessoa: o estado da tela é sempre o slot de
  // quem está jogando; o progresso antigo compartilhado vem à parte,
  // guardado, e continuar dele copia o estado para o slot da pessoa
  // sem apagar nem sobrescrever o original.
  const viewer = useSpaceViewer();
  const legacy = query.data?.legacy ?? null;
  const legacyStarted = legacy !== null && legacy.progress.sceneId !== "inicio";
  const playerLabel =
    viewer?.you.name || query.data?.playerName ||
    (viewer?.you.owner ? viewer.host.name : null) || "você";
  const [mapSelected, setMapSelected] = useState<string>("taperoa");
  const stateRef = useRef<Progress | null>(null);
  stateRef.current = state;

  useEffect(() => {
    if (query.data && state === null) setState(query.data.progress);
  }, [query.data, state]);

  const save = useMutation({
    mutationFn: (p: Progress) => api.saveProgress(p),
    onSuccess: () => setSaveNote("Seu progresso salvo"),
    onError: () => setSaveNote("Não foi possível salvar agora; o jogo continua nesta tela."),
  });
  const reset = useMutation({
    mutationFn: (fontSize: number) => api.resetProgress({ fontSize }),
    onSuccess: (data) => {
      setState((prev) => prev ? { ...data.progress, reduceMotion: prev.reduceMotion } : data.progress);
      setConfirmRestart(false);
      setPanel("none");
      setSaveNote("");
      setEntry("title");
      setSession((s) => s + 1);
    },
    onError: () => setSaveNote("Não foi possível recomeçar agora."),
  });

  const scene: Scene | undefined = state ? SCENES[state.sceneId] : undefined;
  const verdict = useMemo(
    () => (state && state.sceneId === "veredito" ? computeVerdict(state) : null),
    [state],
  );
  const steps = useMemo(() => (scene ? buildSteps(scene) : []), [scene]);
  const started = state !== null && state.sceneId !== "inicio";
  const pending = state?.pending ?? null;
  const stepIndex = state ? Math.min(state.dialogueStep, steps.length) : 0;
  const inChoices = started && !pending && scene !== undefined && stepIndex >= steps.length;
  const currentStep: Step | undefined = steps[stepIndex];
  const dialogueOpen = started && state?.mode === "vn";

  // Salvamento com debounce: rajadas (loot, combate, posição) viram uma
  // gravação só; o estado na tela atualiza na hora e o pendente é
  // gravado ao esconder/fechar a página, sem perder progresso.
  const pendingSaveRef = useRef<Progress | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const saveMutateRef = useRef(save.mutate);
  saveMutateRef.current = save.mutate;
  useEffect(() => {
    const flush = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        saveMutateRef.current(pending);
      }
    };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);
  function persist(next: Progress) {
    const clean: Progress = {
      ...next,
      worldX: Math.max(0, Math.min(2000, Math.round(next.worldX) || 500)),
      worldY: Math.max(0, Math.min(2000, Math.round(next.worldY) || 860)),
      dayMinutes: ((Math.floor(next.dayMinutes) % 1440) + 1440) % 1440,
    };
    setState(clean);
    pendingSaveRef.current = clean;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        saveMutateRef.current(pending);
      }
    }, 600);
  }
  function appendHistory(base: Progress, entries: { speaker: string; text: string }[]) {
    return [...base.history, ...entries].slice(-300);
  }
  function openCreation(mode: "new" | "adopt") {
    setCreateMode(mode);
    setConfirmReplace(false);
    setHeroNameError("");
    if (mode === "adopt" && state?.heroName) setHeroNameInput(state.heroName);
    setPanel("none");
    setEntry("create");
  }
  function continueLegacy() {
    if (!legacy || !state) return;
    if (started && !confirmLegacy) {
      setConfirmLegacy(true);
      return;
    }
    setConfirmLegacy(false);
    setSession((s) => s + 1);
    setEntry("game");
    setSaveNote("Progresso guardado copiado para o seu slot; o original continua guardado.");
    persist({ ...legacy.progress, fontSize: state.fontSize });
  }
  function confirmCreation() {
    if (!state) return;
    const name = heroNameInput.trim();
    if (!name) {
      setHeroNameError("Dê um nome ao personagem para começar.");
      return;
    }
    const cls = heroClass(draftClass);
    const origin = heroOrigin(draftOrigin);
    if (!cls || !origin) return;
    if (createMode === "new" && started && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    setSession((s) => s + 1);
    setEntry("game");
    if (createMode === "adopt") {
      // Dá identidade ao progresso existente sem apagar nada dele.
      persist({
        ...state,
        heroName: name, heroClass: draftClass,
        heroAppearance: draftAppearance, heroOrigin: draftOrigin,
        heroCreated: true,
        inventory: state.inventory.includes(cls.startingItem)
          ? state.inventory : [...state.inventory, cls.startingItem].slice(0, 20),
        hp: Math.min(Math.max(1, state.hp), maxHpFor(state.level, draftClass)),
        mana: Math.min(state.mana, maxManaFor(state.level, draftClass)),
      });
      return;
    }
    const meters = { fama: 2, loucura: 2, fe: 2, culpa: 2 };
    meters[origin.meter] += 1;
    persist({
      ...state, ...meters,
      sceneId: "inquerito-1", mode: "world",
      inventory: [cls.startingItem], visited: ["vila"], completed: [],
      choicesMade: 0, verdict: null, dialogueStep: 0, pending: null,
      history: [{
        speaker: "Começo da história",
        text: `${name}, ${cls.label.toLowerCase()} — ${origin.label.toLowerCase()} — chega a Taperoá ouvindo falar de um réu que conta, sob inquérito, a passagem de uma cavalgada estranha e o nascimento de um reino na pedra. Na porta da Cadeia, Quaderna espera quem queira escutar.`,
      }],
      worldX: 500, worldY: 880, mounted: false, dayMinutes: 480,
      collected: [], talked: [],
      level: 1, xp: 0, gold: 25,
      hp: maxHpFor(1, draftClass), mana: maxManaFor(1, draftClass),
      potions: 2, defeated: [], explored: [],
      heroName: name, heroClass: draftClass,
      heroAppearance: draftAppearance, heroOrigin: draftOrigin,
      heroCreated: true, quadernaStance: "",
    });
  }
  function saveWorld(patch: Partial<Progress>) {
    const current = stateRef.current;
    if (!current) return;
    persist({ ...current, ...patch });
  }
  function applyWorldEvent(event: WorldEvent) {
    const current = stateRef.current;
    if (!current) return;
    persist({
      ...current,
      fama: clampMeter(current.fama + (event.effects.fama ?? 0)),
      loucura: clampMeter(current.loucura + (event.effects.loucura ?? 0)),
      fe: clampMeter(current.fe + (event.effects.fe ?? 0)),
      culpa: clampMeter(current.culpa + (event.effects.culpa ?? 0)),
      collected: event.collectedId && !current.collected.includes(event.collectedId)
        ? [...current.collected, event.collectedId] : current.collected,
      talked: event.talkedId && !current.talked.includes(event.talkedId)
        ? [...current.talked, event.talkedId] : current.talked,
      defeated: event.clearDefeated ? [] : current.defeated,
      inventory: event.gainItem && !current.inventory.includes(event.gainItem)
        ? [...current.inventory, event.gainItem] : current.inventory,
      quadernaStance: event.quadernaStance ?? current.quadernaStance,
    });
  }
  function advance() {
    if (!state || panel !== "none" || !dialogueOpen) return;
    if (pending) {
      const nextScene = SCENES[pending.next];
      const travels = nextScene !== undefined && scene !== undefined && nextScene.location !== scene.location;
      persist({
        ...state,
        mode: travels || pending.next === "veredito" ? (pending.next === "veredito" ? "vn" : "world") : "vn",
        sceneId: pending.next,
        dialogueStep: 0,
        pending: null,
        history: appendHistory(state, [
          { speaker: "Sua escolha diante do relato", text: pending.choiceLabel },
          { speaker: "Quaderna conta", text: pending.text },
        ]),
        visited: nextScene ? Array.from(new Set([...state.visited, nextScene.location])) : state.visited,
      });
      return;
    }
    if (verdict) {
      persist({ ...state, mode: "world" });
      return;
    }
    if (scene && currentStep && stepIndex < steps.length) {
      persist({
        ...state,
        dialogueStep: stepIndex + 1,
        history: appendHistory(state, [{ speaker: currentStep.speaker, text: currentStep.text }]),
      });
    }
  }
  function choose(choice: Choice) {
    if (!state || !scene) return;
    const nextScene = SCENES[choice.next];
    const inventory = choice.gain && !state.inventory.includes(choice.gain)
      ? [...state.inventory, choice.gain] : state.inventory;
    const completed = new Set(state.completed);
    if (scene.folheto === 1 && nextScene && nextScene.folheto === 2) completed.add(1);
    if (choice.next === "veredito") { completed.add(1); completed.add(2); }
    const meters = {
      fama: clampMeter(state.fama + (choice.effects.fama ?? 0)),
      loucura: clampMeter(state.loucura + (choice.effects.loucura ?? 0)),
      fe: clampMeter(state.fe + (choice.effects.fe ?? 0)),
      culpa: clampMeter(state.culpa + (choice.effects.culpa ?? 0)),
    };
    persist({
      ...state, ...meters, inventory,
      completed: Array.from(completed).sort((a, b) => a - b),
      choicesMade: state.choicesMade + 1,
      verdict: choice.next === "veredito" ? computeVerdict({ ...state, ...meters }).id : state.verdict,
      pending: {
        text: choice.consequence, effects: choice.effects,
        gain: choice.gain ?? null, next: choice.next, choiceLabel: choice.label,
      },
    });
  }
  function changeControlsSide(side: "left" | "right") {
    setControlsSide(side);
    try {
      window.localStorage.setItem("pedra-do-reino-controles", side);
    } catch {
      // Sem armazenamento neste navegador: vale só nesta sessão.
    }
  }
  function changeFont(delta: number) {
    if (!state) return;
    const fontSize = Math.max(16, Math.min(30, state.fontSize + delta));
    if (fontSize !== state.fontSize) persist({ ...state, fontSize });
  }

  if (query.isPending || state === null) {
    return (
      <div className="game-text min-h-screen bg-[#14100c] px-4 py-10 text-center text-[#ffffff]">
        <SafeAreaTopScrim backgroundColor="#14100c" />
        <ArmorialBand />
        <img src={brasao} alt="" className="mx-auto mt-8 h-44 w-auto" />
        <p className="mt-4 text-lg font-bold">Abrindo o folheto…</p>
        <ArmorialBand className="mt-8" />
      </div>
    );
  }
  if (query.error) {
    return (
      <div className="game-text min-h-screen bg-[#14100c] px-4 py-10 text-center text-[#ffffff]">
        <SafeAreaTopScrim backgroundColor="#14100c" />
        <ArmorialBand />
        <img src={brasao} alt="" className="mx-auto mt-8 h-44 w-auto" />
        <p className="mt-4 text-lg font-bold">Não foi possível carregar o progresso salvo.</p>
        <button type="button" onClick={() => query.refetch()} className="banner-clip mt-4 bg-[#a62b1f] px-8 py-2.5 font-bold text-[#f4ead2]">
          Tentar de novo
        </button>
        <ArmorialBand className="mt-8" />
      </div>
    );
  }

  const objectiveScene = pending ? SCENES[pending.next] : scene;
  const cavalcadeVisible = cavalcadeHasArrived(state);
  const currentLocation = state.sceneId === "inicio" ? "vila" : state.sceneId === "veredito" ? "inquerito" : (scene?.location ?? "vila");
  const weapon = state.inventory.includes("Punhal do avô") ? "Punhal do avô" : state.inventory.includes("Punhal fino") ? "Punhal fino" : state.inventory.includes("Viola de cantoria") ? "Viola de cantoria" : "Palavra e punho";
  const myClass = heroClass(state.heroClass);
  const myOrigin = heroOrigin(state.heroOrigin);
  const armorName = state.inventory.includes("Fita azul") ? "Fita azul do Cordão" : state.inventory.includes("Fita encarnada") ? "Fita encarnada do Cordão"
    : (HERO_APPEARANCES.find((a) => a.id === state.heroAppearance)?.label ?? "Roupa de estrada e chapéu de couro");
  const damage = 8 + state.level * 2 + (myClass?.damageBonus ?? 0) + (weapon === "Punhal do avô" ? 7 : weapon === "Punhal fino" ? 5 : weapon === "Viola de cantoria" ? 3 : 0) + Math.floor(state.fama / 2);
  const attrGrowth: Record<AttrKey, number> = {
    forca: state.level - 1 + Math.floor(state.fama / 3),
    agilidade: state.level - 1,
    vigor: state.level - 1 + Math.floor(state.fe / 3),
    intelecto: Math.floor(state.loucura / 2),
    personalidade: Math.floor(state.fama / 2),
    fe: Math.floor(state.fe / 2),
  };
  const attributes: { label: string; value: number; note: string }[] = ATTR_KEYS.map((key) => ({
    label: ATTR_LABELS[key],
    value: (myClass?.attrs[key] ?? 5) + (myOrigin?.attr === key ? 1 : 0) + attrGrowth[key],
    note: ATTR_NOTES[key],
  }));
  const draftCls = heroClass(draftClass);
  const draftOrg = heroOrigin(draftOrigin);
  const selectedPlace = WORLD_PLACES_MAP.find((place) => place.id === mapSelected) ?? WORLD_PLACES_MAP[0]!;
  // Abas como plaquinhas de arte popular nordestina (referência do Suco
  // Tang): fundo terracota pintado, sol e mandacaru desenhados simples
  // nos cantos e borda branca tracejada tipo bordado ao redor (.stitched-tab).
  const panelButton = (key: Panel, label: string, insignia: InsigniaKind, tone: string) => (
    <button
      key={key}
      type="button"
      aria-pressed={panel === key}
      onClick={() => setPanel(panel === key ? "none" : key)}
      className="stitched-tab flex flex-col items-center gap-0.5 whitespace-nowrap px-0.5 pb-2 pt-1.5 text-[11px] font-bold leading-tight tracking-tight phone-landscape:pb-1.5 phone-landscape:pt-1 phone-landscape:text-[10px]"
      style={{ "--tab-tone": tone } as React.CSSProperties}
    >
      {/* Desenho simples do sertão nos cantos da plaquinha */}
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="absolute right-1.5 top-1 h-3.5 w-3.5 opacity-90 phone-landscape:h-3 phone-landscape:w-3">
        <circle cx="12" cy="12" r="4.6" fill="#f2c14e" stroke="#fff7e8" strokeWidth="1.4" />
        <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M19.4 4.6l-2.1 2.1M6.7 17.3l-2.1 2.1" stroke="#fff7e8" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      </svg>
      <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false" className="absolute bottom-1 left-1.5 h-4.5 w-3.5 opacity-85 phone-landscape:h-4">
        <path d="M10 27V9M10 15H5.5a2.5 2.5 0 0 1-2.5-2.5V8M10 18h4.5A2.5 2.5 0 0 0 17 15.5V11" stroke="#fff7e8" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <path d="M3 27h14" stroke="#fff7e8" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <Insignia kind={insignia} className="h-5 w-5 text-[#fff7e8] drop-shadow-[0_1px_1px_rgba(46,20,5,0.8)] phone-landscape:h-4 phone-landscape:w-4" />
      {label}
    </button>
  );

  return (
    <div className="game-viewport bg-[#14100c] text-[#f4ead2]">
      <SafeAreaTopScrim backgroundColor="#14100c" />
      {/* Jogo deitado na horizontal: em celular em pé, o palco inteiro gira
          90° dentro da tela (largura e altura trocadas), então basta virar o
          aparelho para jogar deitado. Em paisagem/desktop fica normal. */}
      <div className="game-stage">
      <OneScreen maxWidth="none" className="bg-[#14100c] text-[#f4ead2]">
        <div className="px-2 pt-2 phone-landscape:pt-1">
          <div className="phone-landscape:hidden">
            <ArmorialBand />
          </div>
          <div className="mt-2 flex items-stretch justify-between gap-2 phone-landscape:mt-0">
            <p className="banner-clip flex min-w-0 flex-1 items-center gap-2 bg-[#173f7a] py-2 pl-3 pr-6 text-[13px] font-bold leading-tight tracking-wide text-[#f4ead2] sm:text-[15px] phone-landscape:py-1">
              <Insignia kind="sol" className="h-5 w-5 shrink-0 text-[#e3b94e] sm:h-6 sm:w-6" />
              <span className="min-w-0">
                {entry !== "game"
                  ? "Romance d'A Pedra do Reino — mundo aberto armorial"
                  : verdict && dialogueOpen
                    ? "Veredito parcial"
                    : objectiveScene
                      ? `${objectiveScene.kicker} — ${objectiveScene.title}`
                      : "O sertão de Quaderna"}
              </span>
            </p>
            <button
              type="button"
              aria-label={`Inverter lados dos botões principais. Agora mover à ${controlsSide === "left" ? "esquerda" : "direita"} e atacar à ${controlsSide === "left" ? "direita" : "esquerda"}.`}
              aria-pressed={controlsSide === "right"}
              onClick={() => changeControlsSide(controlsSide === "left" ? "right" : "left")}
              className="wood-plank shrink-0 rounded-md px-2.5 py-1.5 text-[12px] font-bold leading-tight"
            >
              <span aria-hidden="true">⇄ </span>Lados
            </button>
            <div className="flex shrink-0 items-center gap-1.5" aria-label="Tamanho da fonte">
              <button type="button" aria-label="Diminuir fonte" onClick={() => changeFont(-2)} className="shield-clip min-w-11 bg-[#a62b1f] px-2 pb-3 pt-1.5 font-bold text-[#f4ead2]">A−</button>
              <span aria-label="Tamanho atual da fonte" className="min-w-7 text-center font-bold">{state.fontSize}</span>
              <button type="button" aria-label="Aumentar fonte" onClick={() => changeFont(2)} className="shield-clip min-w-11 bg-[#173f7a] px-2 pb-3 pt-1.5 text-lg font-bold text-[#f4ead2]">A+</button>
            </div>
          </div>
          {saveNote && (
            <p role="status" className="mt-1 text-sm text-[#e3b94e] phone-landscape:hidden">
              {saveNote}{state.choicesMade > 0 ? ` · nível ${state.level} · ${state.choicesMade} escolhas feitas` : ""}
            </p>
          )}
        </div>

        <OneScreen.Fill className="min-h-0 px-2 pt-2 phone-landscape:pt-1">
          <section
            aria-label="Mundo do jogo: sertão isométrico explorável com combate em tempo real"
            className="relative h-full overflow-hidden border-[3px] border-[#14100c] bg-[#8a5a2b] shadow-[0_0_0_2px_#c9971c,0_0_24px_rgba(0,0,0,0.65)]"
          >
            <EkGame
              key={session}
              progress={state}
              objectivePlace={objectiveScene?.location ?? "vila"}
              objectiveTitle={verdict ? "Explorar o sertão livremente" : (objectiveScene?.title ?? "Continuar a história")}
              objectiveKicker={verdict ? "Missão cumprida" : (objectiveScene?.kicker ?? "Missão")}
              cavalcadeVisible={cavalcadeVisible}
              paused={entry !== "game" || dialogueOpen || panel !== "none"}
              controlsSide={controlsSide}
              onSaveWorld={saveWorld}
              onEvent={applyWorldEvent}
              onEnterScene={() => {
                const current = stateRef.current;
                if (current) persist({ ...current, mode: "vn" });
              }}
            />

            {/* Tela inicial: continuar o progresso ou começar com
                personagem novo. Quaderna virou NPC; quem joga é você. */}
            {entry === "title" && (
              <div className="absolute inset-0 z-40 overflow-y-auto bg-[#14100c]/78 px-4 py-5 phone-landscape:px-3 phone-landscape:py-2">
                <div className="mx-auto max-w-md text-center phone-landscape:grid phone-landscape:max-w-3xl phone-landscape:grid-cols-[1fr_290px] phone-landscape:items-center phone-landscape:gap-4 phone-landscape:text-left">
                  <div>
                  <img src={brasao} alt="Brasão da Pedra do Reino: escudo azul e encarnado com sol, lua e as duas torres de pedra" className="mx-auto h-24 w-auto drop-shadow-[0_6px_10px_rgba(0,0,0,0.8)] phone-landscape:mx-0 phone-landscape:h-9" />
                  <p className="mt-1 font-bold tracking-[0.22em] text-[#e3b94e] [text-shadow:0_2px_8px_rgba(0,0,0,0.95)] phone-landscape:hidden">ROMANCE D'A PEDRA DO REINO</p>
                  <h1 className="mx-auto mt-1 bg-[#a62b1f]/95 px-4 py-1.5 text-[30px] font-bold leading-tight text-[#f4ead2] shadow-lg [clip-path:polygon(0_0,100%_0,calc(100%-16px)_50%,100%_100%,0_100%,16px_50%)] phone-landscape:text-[22px]">
                    O Reino e o Relato
                  </h1>
                  <p className="mt-1.5 italic text-[#f4ead2] [text-shadow:0_2px_8px_rgba(0,0,0,0.95)] phone-landscape:hidden">
                    RPG de mundo aberto armorial — crie seu personagem, ouça Quaderna e ande o sertão
                  </p>
                  <div className="tapestry-bg arm-frame mt-3 px-4 py-3 text-left phone-landscape:mt-2 phone-landscape:px-3 phone-landscape:py-2">
                    <p className="leading-relaxed" style={{ fontSize: Math.min(state.fontSize, 15), lineHeight: 1.4 }}>
                      Você <strong>não é Quaderna</strong>. Você é um personagem novo do
                      sertão — cangaceiro, cantador, beato ou decifrador — que chega a
                      Taperoá enquanto <strong>Dom Pedro Dinis Ferreira-Quaderna</strong>,
                      preso na Cadeia, conta sob inquérito a passagem da Estranha
                      Cavalgada e prega o nascimento do Quinto Império na Pedra do
                      Reino. Acredite, investigue, ajude ou desmascare: suas escolhas
                      mexem em <strong>Fama</strong>, <strong>Loucura</strong>, <strong>Fé</strong> e <strong>Culpa</strong>,
                      a sua reputação no sertão.
                    </p>
                    <ul className="mt-2 space-y-1 text-[15px] leading-snug phone-landscape:hidden">
                      <li><strong>Mapa-múndi:</strong> Taperoá é a região jogável agora; Pedra do Reino no centro, São José do Belmonte, Carnaúba e Recife já estão na carta como destinos futuros.</li>
                      <li><strong>Horizontal:</strong> o jogo já abre deitado — vire o celular deitado para jogar.</li>
                      <li><strong>Andar e lutar:</strong> joystick de madeira, botão ⚔ e a habilidade inicial da sua classe nos botões de ação.</li>
                      <li><strong>Cavalgada:</strong> a tropa só entra na estrada quando o relato chegar na vez dela.</li>
                    </ul>
                    <p className="mt-2 text-sm phone-landscape:hidden">
                      Protótipo pessoal de fã, para uso privado, inspirado em{" "}
                      <em>Romance d'A Pedra do Reino</em>, de Ariano Suassuna. Sem afiliação
                      com o autor, herdeiros ou editora. Textos e ilustrações originais; do
                      livro usam-se apenas títulos de folhetos e nomes de personagens.
                    </p>
                  </div>
                  </div>
                  <div className="phone-landscape:self-center">
                  {started ? (
                    <>
                      <button type="button" onClick={() => setEntry("game")} className="banner-clip mt-3 flex w-full items-center justify-center gap-2 bg-[#a62b1f] px-4 py-3 text-xl font-bold text-[#f4ead2] shadow-lg phone-landscape:mt-0 phone-landscape:py-2 phone-landscape:text-lg">
                        <Insignia kind="cavalo" className="h-7 w-7 text-[#e3b94e]" />
                        Continuar seu progresso{state.heroName ? ` como ${state.heroName}` : ""}
                        <Insignia kind="sol" className="h-7 w-7 text-[#e3b94e]" />
                      </button>
                      <p className="mt-1.5 text-sm font-bold text-[#f4ead2] [text-shadow:0_2px_8px_rgba(0,0,0,0.95)] phone-landscape:mt-1 phone-landscape:text-[13px] phone-landscape:leading-tight">
                        Progresso de {playerLabel} · nível {state.level} · {state.choicesMade} escolhas · missão: {objectiveScene ? `${objectiveScene.kicker} — ${objectiveScene.title}` : "explorar o sertão"}
                        {state.heroCreated ? "" : " · personagem ainda sem nome e classe: dá para criar no painel Herói, sem perder o progresso"}
                      </p>
                      <button type="button" onClick={() => openCreation("new")} className="banner-clip mt-2 flex w-full items-center justify-center gap-2 bg-[#173f7a] px-4 py-2.5 text-lg font-bold text-[#f4ead2] shadow-lg phone-landscape:py-1.5 phone-landscape:text-base">
                        <Insignia kind="coroa" className="h-6 w-6 text-[#e3b94e]" />
                        Começar com personagem novo
                      </button>
                      <p className="mt-1 text-sm text-[#f4ead2]/90 [text-shadow:0_2px_8px_rgba(0,0,0,0.95)] phone-landscape:hidden">
                        Cada pessoa tem seu progresso: começar de novo apaga só o seu, depois de confirmar. O do outro jogador e o antigo compartilhado guardado ficam intactos.
                      </p>
                    </>
                  ) : (
                    <button type="button" onClick={() => openCreation("new")} className="banner-clip mt-3 flex w-full items-center justify-center gap-2 bg-[#a62b1f] px-4 py-3 text-xl font-bold text-[#f4ead2] shadow-lg">
                      <Insignia kind="cavalo" className="h-7 w-7 text-[#e3b94e]" />
                      Criar personagem
                      <Insignia kind="sol" className="h-7 w-7 text-[#e3b94e]" />
                    </button>
                  )}
                  {legacyStarted && legacy && (
                    <>
                      <button type="button" onClick={continueLegacy} className="banner-clip mt-2 flex w-full items-center justify-center gap-2 bg-[#3f5a36] px-4 py-2.5 text-lg font-bold text-[#f4ead2] shadow-lg phone-landscape:py-1.5 phone-landscape:text-base">
                        <Insignia kind="lua" className="h-6 w-6 text-[#e3b94e]" />
                        {confirmLegacy ? "Sim, copiar o guardado para o meu slot" : "Continuar o progresso guardado"}
                      </button>
                      <p className="mt-1 text-sm font-bold text-[#f4ead2] [text-shadow:0_2px_8px_rgba(0,0,0,0.95)] phone-landscape:text-[13px] phone-landscape:leading-tight">
                        {confirmLegacy
                          ? "Isso substitui só o seu progresso atual. O guardado continua guardado, sem apagar."
                          : `Antigo progresso compartilhado · nível ${legacy.progress.level}${legacy.progress.heroName ? ` · ${legacy.progress.heroName}` : ""} · ao continuar, ele é copiado para o seu slot e o original fica guardado.`}
                      </p>
                    </>
                  )}
                  <button type="button" onClick={() => setPanel("mapa")} className="banner-clip mt-2 flex w-full items-center justify-center gap-2 bg-[#6b3f22] px-4 py-2.5 text-lg font-bold text-[#f4ead2] shadow-lg phone-landscape:py-1.5 phone-landscape:text-base">
                    <Insignia kind="pedra" className="h-6 w-6 text-[#e3b94e]" />
                    Ver o mapa-múndi
                  </button>
                  </div>
                </div>
              </div>
            )}

            {/* Criação de personagem: nome, aparência, classe, atributos,
                habilidade inicial e origem. */}
            {entry === "create" && draftCls && draftOrg && (
              <div className="absolute inset-0 z-40 overflow-y-auto bg-[#14100c]/88 px-3 py-4">
                <div className="mx-auto max-w-3xl">
                  <h2 className="banner-clip bg-[#a62b1f] px-4 py-2 text-center text-2xl font-bold text-[#f4ead2] shadow-lg">
                    {createMode === "adopt" ? "Dar nome e classe ao personagem" : "Criação de personagem"}
                  </h2>
                  <p className="mt-2 text-center font-bold text-[#f4ead2] [text-shadow:0_2px_8px_rgba(0,0,0,0.95)]">
                    {createMode === "adopt"
                      ? "Seu progresso continua o mesmo — nível, missões, mochila e reputação ficam. Só ganha nome, classe, aparência e origem. O progresso do outro jogador não é tocado."
                      : "Quem chega a Taperoá para ouvir o relato de Quaderna?"}
                  </p>

                  <div className="tapestry-bg arm-frame mt-3 px-4 py-3">
                    <label htmlFor="hero-name" className="font-bold">Nome do personagem</label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        id="hero-name"
                        type="text"
                        value={heroNameInput}
                        maxLength={40}
                        autoComplete="off"
                        placeholder="Ex.: Zé do Lajedo"
                        aria-invalid={heroNameError !== ""}
                        aria-describedby={heroNameError ? "hero-name-error" : undefined}
                        onChange={(e) => { setHeroNameInput(e.target.value); setHeroNameError(""); }}
                        className="min-w-0 flex-1 border-2 border-[#14100c] bg-[#2a1c0e]/90 px-3 py-2 text-lg font-bold text-[#ffffff]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = (nameSuggestion + 1) % NAME_SUGGESTIONS.length;
                          setNameSuggestion(next);
                          setHeroNameInput(NAME_SUGGESTIONS[next] ?? "");
                          setHeroNameError("");
                        }}
                        className="wood-plank shrink-0 rounded-md px-3 py-2 font-bold"
                      >
                        Sugerir nome
                      </button>
                    </div>
                    {heroNameError && (
                      <p id="hero-name-error" role="alert" className="mt-1 font-bold text-[#ffb3a3]">{heroNameError}</p>
                    )}

                    <h3 className="mt-4 font-bold">Classe</h3>
                    <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Escolher classe">
                      {HERO_CLASSES.map((cls) => (
                        <button
                          key={cls.id}
                          type="button"
                          aria-pressed={draftClass === cls.id}
                          onClick={() => { setDraftClass(cls.id); setDraftAppearance(cls.defaultAppearance); }}
                          className="border-2 border-[#14100c] bg-[#4a3319]/95 px-3 py-2.5 text-left shadow-[3px_3px_0_rgba(20,16,12,0.8)]"
                          style={draftClass === cls.id ? { outline: "3px solid #e3b94e", outlineOffset: "2px" } : undefined}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-lg font-bold">{cls.label}</span>
                            <span className="banner-clip bg-[#173f7a] py-0.5 pl-2.5 pr-5 text-sm font-bold text-[#f4ead2]">
                              {cls.skill.glyph} {cls.skill.name}
                            </span>
                          </span>
                          <span className="mt-1 block text-sm leading-snug">{cls.desc}</span>
                          <span className="mt-1.5 block text-sm font-bold">
                            {ATTR_KEYS.map((key) => `${ATTR_LABELS[key]} ${cls.attrs[key]}`).join(" · ")}
                          </span>
                          <span className="block text-sm italic">
                            Habilidade inicial: {cls.skill.name} ({cls.skill.mana} de mana) — {cls.skill.desc} Começa com {cls.startingItem}.
                          </span>
                        </button>
                      ))}
                    </div>

                    <h3 className="mt-4 font-bold">Aparência</h3>
                    <div className="mt-1.5 flex gap-3">
                      <div className="w-[92px] shrink-0 overflow-hidden border-[3px] border-[#14100c] bg-[#6b4a2a]">
                        <img
                          src={heroPortrait(draftAppearance)}
                          alt={`Retrato da aparência escolhida: ${HERO_APPEARANCES.find((a) => a.id === draftAppearance)?.label ?? ""}`}
                          className="h-[124px] w-full object-cover object-top"
                        />
                      </div>
                      <div className="grid min-w-0 flex-1 grid-cols-2 gap-2" role="group" aria-label="Escolher aparência">
                        {HERO_APPEARANCES.map((appearance) => (
                          <button
                            key={appearance.id}
                            type="button"
                            aria-pressed={draftAppearance === appearance.id}
                            aria-label={`Aparência: ${appearance.label}. ${appearance.desc}`}
                            onClick={() => setDraftAppearance(appearance.id)}
                            className="flex items-center gap-2 border-2 border-[#14100c] bg-[#4a3319]/95 px-2 py-1.5 text-left shadow-[3px_3px_0_rgba(20,16,12,0.8)]"
                            style={draftAppearance === appearance.id ? { outline: "3px solid #e3b94e", outlineOffset: "2px" } : undefined}
                          >
                            <span
                              aria-hidden="true"
                              className="h-14 w-11 shrink-0 bg-no-repeat"
                              style={{
                                backgroundImage: `url(${APPEARANCE_SHEET[appearance.id]})`,
                                backgroundSize: "800% 4000%",
                                backgroundPosition: "0% 15.4%",
                              }}
                            />
                            <span className="min-w-0">
                              <span className="block text-sm font-bold leading-tight">{appearance.label}</span>
                              <span className="block text-[13px] italic leading-tight">{appearance.desc}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <h3 className="mt-4 font-bold">Origem</h3>
                    <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Escolher origem">
                      {HERO_ORIGINS.map((origin) => (
                        <button
                          key={origin.id}
                          type="button"
                          aria-pressed={draftOrigin === origin.id}
                          onClick={() => setDraftOrigin(origin.id)}
                          className="border-2 border-[#14100c] bg-[#4a3319]/95 px-3 py-2 text-left shadow-[3px_3px_0_rgba(20,16,12,0.8)]"
                          style={draftOrigin === origin.id ? { outline: "3px solid #e3b94e", outlineOffset: "2px" } : undefined}
                        >
                          <span className="font-bold">{origin.label}</span>
                          <span className="block text-sm leading-snug">{origin.desc}</span>
                          <span className="block text-sm font-bold">{ATTR_LABELS[origin.attr]} +1 · {origin.meterLabel}</span>
                        </button>
                      ))}
                    </div>

                    <h3 className="mt-4 font-bold">Atributos de {heroNameInput.trim() || "seu personagem"} · {draftCls.label}</h3>
                    <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {ATTR_KEYS.map((key) => (
                        <div key={key} className="border-2 border-[#14100c] bg-[#3d2a15]/95 px-2 py-1.5 text-center">
                          <p className="text-[12px] font-bold uppercase tracking-wide">{ATTR_LABELS[key]}</p>
                          <p className="text-xl font-bold leading-tight">
                            {draftCls.attrs[key] + (draftOrg.attr === key ? 1 : 0)}
                          </p>
                          <p className="text-[11px] italic leading-tight">{ATTR_NOTES[key]}</p>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-sm font-bold">
                      Vida {maxHpFor(1, draftClass)} · Mana {maxManaFor(1, draftClass)} · Habilidade inicial{" "}
                      {draftCls.skill.glyph} {draftCls.skill.name} nos botões de ação · Item inicial: {draftCls.startingItem}
                    </p>
                  </div>

                  {createMode === "new" && started && (
                    <p role="alert" className="mt-3 border-2 border-[#e3b94e] bg-[#7e1f16]/95 px-3 py-2 text-center font-bold text-[#f4ead2]">
                      {confirmReplace
                        ? "Tem certeza? Só o seu progresso será apagado e o jogo começa do zero em Taperoá. O progresso do outro jogador e o antigo compartilhado guardado ficam intactos."
                        : "Atenção: começar com personagem novo apaga só o seu progresso. O do outro jogador e o guardado não são tocados."}
                    </p>
                  )}
                  <button type="button" onClick={confirmCreation} className="banner-clip mt-3 flex w-full items-center justify-center gap-2 bg-[#a62b1f] px-4 py-3 text-xl font-bold text-[#f4ead2] shadow-lg">
                    <Insignia kind="sol" className="h-7 w-7 text-[#e3b94e]" />
                    {createMode === "adopt"
                      ? "Salvar personagem e voltar ao sertão"
                      : confirmReplace
                        ? "Sim, apagar o meu e começar em Taperoá"
                        : "Começar em Taperoá"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setConfirmReplace(false); setEntry(started && createMode === "adopt" ? "game" : "title"); }}
                    className="banner-clip mt-2 w-full bg-[#173f7a] px-4 py-2.5 text-lg font-bold text-[#f4ead2] shadow-lg"
                  >
                    Voltar
                  </button>
                </div>
              </div>
            )}

            {/* Janela de diálogo com escolhas */}
            {dialogueOpen && (
              <div className="absolute inset-x-2 bottom-2 z-40 sm:inset-x-4">
                <div className="tapestry-bg arm-frame text-[#1c150e]">
                  <ArmorialBand />
                  <div className="flex gap-3 px-3.5 py-3 sm:px-4">
                    <div className="hidden w-[76px] shrink-0 sm:block">
                      <div className="overflow-hidden border-[3px] border-[#14100c] bg-[#6b4a2a]">
                        <img
                          src={verdict ? juizNeutro : pending ? quadernaNeutro : (currentStep?.portrait ?? quadernaNeutro)}
                          alt=""
                          className="h-[104px] w-full object-cover object-top"
                        />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className="banner-clip inline-flex items-center gap-1.5 py-1 pl-3 pr-6 font-bold tracking-wide text-[#f4ead2]"
                          style={{ backgroundColor: verdict ? PRETO : pending ? AZUL : (currentStep?.tone ?? AZUL) }}
                        >
                          {verdict ? `Veredito parcial — ${verdict.title}` : pending ? "Quaderna conta" : inChoices ? "O que você faz diante do relato?" : (currentStep?.speaker ?? "")}
                        </p>
                        {!verdict && (
                          <button
                            type="button"
                            onClick={() => persist({ ...state, mode: "world" })}
                            className="shrink-0 border-2 border-[#14100c] bg-[#3d2a15]/95 px-2 py-1 text-[13px] font-bold"
                          >
                            Voltar ao sertão
                          </button>
                        )}
                      </div>
                      {scene && !pending && !verdict && (
                        <p className="mt-1 text-sm font-bold italic text-[#7e1f16]">
                          {scene.kicker} · {scene.locationLabel} · relato de Quaderna — você escuta, pergunta e decide como agir
                        </p>
                      )}
                      {pending && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Efeitos da escolha">
                          {effectChips(pending.effects, pending.gain).map((chip) => (
                            <span key={chip.label} className={`banner-clip py-0.5 pl-2.5 pr-5 text-sm font-bold text-[#f4ead2] ${chip.good ? "bg-[#173f7a]" : "bg-[#a62b1f]"}`}>
                              {chip.label}
                            </span>
                          ))}
                        </div>
                      )}
                      {!inChoices && (
                        <p className="mt-1.5 max-h-[30dvh] overflow-y-auto leading-relaxed" style={{ fontSize: state.fontSize, lineHeight: 1.55 }}>
                          {pending ? pending.text : verdict ? verdict.text : (currentStep?.text ?? "")}
                        </p>
                      )}
                      {inChoices && scene ? (
                        <div className="mt-2 max-h-[42dvh] space-y-1.5 overflow-y-auto pr-1" aria-label="Suas escolhas">
                          {scene.choices.map((choice, i) => {
                            const locked = choice.requires !== undefined && !state.inventory.includes(choice.requires);
                            return (
                              <button
                                key={choice.label}
                                type="button"
                                disabled={locked}
                                onClick={() => choose(choice)}
                                className={`flex w-full items-start gap-2.5 border-2 border-[#14100c] px-3 py-2 text-left shadow-[3px_3px_0_rgba(20,16,12,0.8)] ${locked ? "cursor-not-allowed bg-[#5a4630] opacity-70" : "bg-[#4a3319]/95 active:bg-[#8a5a1e]"}`}
                              >
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#14100c] bg-[#a62b1f] font-bold text-[#f4ead2]">
                                  {i + 1}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block font-bold leading-snug" style={{ fontSize: Math.max(15, state.fontSize - 2) }}>
                                    {choice.label}
                                  </span>
                                  {choice.hint && (
                                    <span className="mt-0.5 block italic leading-snug text-[#66563f]" style={{ fontSize: Math.max(13, state.fontSize - 5) }}>
                                      {choice.hint}
                                    </span>
                                  )}
                                  {locked && <span className="mt-0.5 block font-bold text-[#7e1f16]">Requer: {choice.requires}</span>}
                                  {!locked && choice.requires && <span className="mt-0.5 block font-bold text-[#173f7a]">Usa: {choice.requires}</span>}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : verdict ? (
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <button type="button" onClick={advance} className="banner-clip bg-[#173f7a] px-3 py-2.5 font-bold text-[#f4ead2]">Explorar o sertão</button>
                          <button type="button" onClick={() => setPanel("missoes")} className="banner-clip bg-[#a62b1f] px-3 py-2.5 font-bold text-[#f4ead2]">Ver missões e folhetos</button>
                          <button type="button" onClick={() => setPanel("ajustes")} className="banner-clip bg-[#6b3f22] px-3 py-2.5 font-bold text-[#f4ead2]">Jogar de novo</button>
                        </div>
                      ) : (
                        <button type="button" onClick={advance} className="mt-3 w-full rounded-md bg-[#b3541e] px-4 py-2.5 text-lg font-bold text-[#fdf3da] shadow-[0_3px_10px_rgba(0,0,0,0.4)]">
                          Continuar ▸
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Painéis */}
            {panel !== "none" && (
              <div className="absolute inset-0 z-50 flex items-stretch justify-center bg-[#14100c]/80 p-3">
                <div
                  role="dialog"
                  aria-label={
                    panel === "personagem" ? "Personagem" : panel === "mochila" ? "Mochila e equipamento"
                    : panel === "missoes" ? "Missões e folhetos" : panel === "mapa" ? "Mapa-múndi da região"
                    : panel === "diario" ? "Diário" : "Ajustes"
                  }
                  className="tapestry-bg arm-frame relative flex w-full max-w-xl flex-col text-[#1c150e] phone-landscape:max-w-3xl"
                >
                  <Rosace className="pointer-events-none absolute -left-1 -top-1 z-10 h-9 w-9" />
                  <Rosace className="pointer-events-none absolute -right-1 -top-1 z-10 h-9 w-9" />
                  <div className="flex items-center justify-between gap-2 bg-[#173f7a] px-11 py-2 text-[#f4ead2]">
                    <h2 className="text-base font-bold leading-tight sm:text-lg">
                      {panel === "personagem" && "Personagem"}
                      {panel === "mochila" && "Mochila e equipamento"}
                      {panel === "missoes" && "Missões e folhetos"}
                      {panel === "mapa" && "Mapa-múndi da região"}
                      {panel === "diario" && "Diário do sertão"}
                      {panel === "ajustes" && "Ajustes"}
                    </h2>
                    <button type="button" aria-label="Fechar painel" onClick={() => setPanel("none")} className="banner-clip min-w-11 shrink-0 whitespace-nowrap bg-[#a62b1f] py-1 pl-3 pr-5 font-bold text-[#f4ead2]">
                      Fechar
                    </button>
                  </div>
                  <ArmorialBand />
                  <div className="overflow-y-auto px-4 py-3">
                    {panel === "personagem" && (
                      <div>
                        <div className="flex items-center gap-3">
                          <div className="w-[84px] shrink-0 overflow-hidden border-[3px] border-[#14100c] bg-[#6b4a2a]">
                            <img src={heroPortrait(state.heroAppearance)} alt={state.heroName || "Seu personagem"} className="h-[112px] w-full object-cover object-top" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-lg font-bold leading-tight">{state.heroName || "Viajante sem nome"}{myClass ? ` · ${myClass.label}` : ""}</p>
                            <p className="italic text-[#66563f]">
                              {myClass ? myClass.desc : "Progresso antigo, de antes da criação de personagem. Quaderna virou NPC na Cadeia; dê nome e classe a quem você joga, sem perder nada."}
                              {myOrigin ? ` Origem: ${myOrigin.label}.` : ""}
                              {state.quadernaStance ? ` ${STANCE_LABELS[state.quadernaStance]}.` : " Ainda não decidiu sua postura diante do relato de Quaderna — fale com ele na Cadeia."}
                            </p>
                            {!state.heroCreated && (
                              <button type="button" onClick={() => openCreation("adopt")} className="banner-clip mt-2 bg-[#a62b1f] px-3 py-2 font-bold text-[#f4ead2]">
                                Criar personagem (mantém o progresso)
                              </button>
                            )}
                            <p className="mt-1 font-bold">
                              Nível {state.level} · XP {state.xp}/{xpNextFor(state.level)} · {state.gold} réis
                            </p>
                            <p className="text-sm">
                              Vida {Math.max(0, state.hp)}/{maxHpFor(state.level, state.heroClass)} · Mana {state.mana}/{maxManaFor(state.level, state.heroClass)} ·
                              Dano ~{damage} · Armadura {2 + Math.floor(state.level / 2)}
                            </p>
                          </div>
                        </div>
                        <h3 className="mt-4 font-bold">Atributos</h3>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {attributes.map((attr) => (
                            <div key={attr.label} className="border-2 border-[#14100c] bg-[#4a3319]/95 px-2.5 py-2 shadow-[3px_3px_0_rgba(20,16,12,0.8)]">
                              <p className="flex items-baseline justify-between font-bold">
                                <span>{attr.label}</span><span className="text-xl">{attr.value}</span>
                              </p>
                              <p className="text-[13px] italic text-[#66563f]">{attr.note}</p>
                            </div>
                          ))}
                        </div>
                        <h3 className="mt-4 font-bold">Reputação no sertão</h3>
                        <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-3">
                          {METERS.map((meter) => (
                            <div key={meter.key} className="flex items-center gap-2">
                              <ShieldBadge kind={meter.insignia} tone={meter.color} className="h-12 w-11" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between">
                                  <span className="font-bold">{meter.label}</span>
                                  <span className="font-bold">{state[meter.key]}</span>
                                </div>
                                <div className="h-4 border-2 border-[#14100c] bg-[#3d2a15]/95" role="img" aria-label={`Barra de ${meter.label}: ${state[meter.key]} de 15`}>
                                  <div className="meter-fill h-full" style={{ width: `${Math.round((state[meter.key] / 15) * 100)}%`, backgroundColor: meter.color }} />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <h3 className="mt-4 font-bold">Habilidades</h3>
                        <ul className="mt-1.5 space-y-2">
                          {([0, 1, 2] as const).map((index) => {
                            const def = skillFor(state.heroClass, index);
                            const initial = myClass?.skill.index === index;
                            return (
                              <li key={index} className="border-2 border-[#14100c] bg-[#4a3319]/95 px-3 py-2 shadow-[3px_3px_0_rgba(20,16,12,0.8)]">
                                <span className="font-bold">
                                  {def.glyph} {def.name}
                                  {initial ? ` · habilidade inicial de ${myClass?.label}` : ""}
                                </span>
                                <span className="block text-sm text-[#4a3a26]">
                                  {def.mana} de mana · recarga {def.cd}s · {def.desc}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {panel === "mochila" && (
                      <div>
                        <h3 className="font-bold">Equipamento</h3>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {[
                            ["Arma", weapon, "viola" as InsigniaKind, COURO],
                            ["Cordão", armorName, "sol" as InsigniaKind, state.inventory.includes("Fita encarnada") ? ENCARNADO : AZUL],
                            ["Amuleto", state.inventory.includes("Medalha de São Sebastião") ? "Medalha de São Sebastião" : "Nenhum", "cruz" as InsigniaKind, OCRE],
                          ].map(([slot, name, insignia, tone]) => (
                            <div key={slot as string} className="border-2 border-[#14100c] bg-[#4a3319]/95 px-2 py-2 text-center shadow-[3px_3px_0_rgba(20,16,12,0.8)]">
                              <ShieldBadge kind={insignia as InsigniaKind} tone={tone as string} className="mx-auto h-12 w-11" />
                              <p className="mt-1 text-[12px] font-bold uppercase tracking-wide text-[#7e1f16]">{slot}</p>
                              <p className="text-sm font-bold leading-tight">{name}</p>
                            </div>
                          ))}
                        </div>
                        <h3 className="mt-4 font-bold">Mochila</h3>
                        <div className="mt-1.5 grid grid-cols-4 gap-2">
                          {Array.from({ length: 8 }).map((_, i) => {
                            const item = state.inventory[i];
                            const badge = item ? (ITEM_INSIGNIAS[item] ?? { insignia: "estrela" as InsigniaKind, tone: AZUL }) : null;
                            return (
                              <div key={i} className="flex min-h-[86px] flex-col items-center justify-center border-2 border-[#14100c] bg-[#3d2a15]/95 px-1 py-2 text-center">
                                {item && badge ? (
                                  <>
                                    <ShieldBadge kind={badge.insignia} tone={badge.tone} className="h-11 w-10" />
                                    <span className="mt-1 text-[12px] font-bold leading-tight">{item}</span>
                                  </>
                                ) : (
                                  <span className="text-[12px] italic text-[#66563f]">vazio</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-3 flex items-center gap-3 border-2 border-[#14100c] bg-[#4a3319]/95 px-3 py-2 shadow-[3px_3px_0_rgba(20,16,12,0.8)]">
                          <span className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-[#14100c] bg-[#7e1f16] text-xl font-bold text-[#f4ead2]">⚗</span>
                          <p>
                            <span className="font-bold">Poções de vida: {state.potions}</span>
                            <span className="block text-sm text-[#4a3a26]">
                              Use o botão ⚗ no jogo (ou a tecla Q). Inimigos derrubam poções e réis; descansar em Taperoá restaura tudo.
                            </span>
                          </p>
                        </div>
                        {state.inventory.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {state.inventory.map((item) => (
                              <li key={item} className="border-b-2 border-dashed border-[#c07a1e] pb-1.5">
                                <span className="font-bold">{item}</span>
                                <span className="block text-sm text-[#4a3a26]">{ITEM_DESCRIPTIONS[item] ?? ""}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="mt-3 font-bold">Ouro: {state.gold} réis</p>
                      </div>
                    )}

                    {panel === "missoes" && (
                      <div>
                        <div className="border-[3px] border-[#14100c] bg-[#173f7a] px-3.5 py-3 text-[#f4ead2] shadow-[4px_4px_0_rgba(20,16,12,0.85)]">
                          <p className="text-sm font-bold uppercase tracking-wide text-[#e3b94e]">Missão atual</p>
                          <p className="mt-0.5 text-lg font-bold leading-tight">
                            {verdict ? "Explorar o sertão livremente" : objectiveScene ? `${objectiveScene.kicker} — ${objectiveScene.title}` : "Continuar a história"}
                          </p>
                          <p className="mt-1 italic text-[#f4ead2]/90">
                            {verdict
                              ? "O veredito parcial saiu. O sertão continua aberto: lute, explore, examine a cavalgada e descanse em Taperoá. As outras regiões do mapa-múndi ainda vão abrir."
                              : `Siga o relato de Quaderna: vá até ${objectiveScene?.locationLabel ?? "o lugar marcado"} e toque no botão da missão ao chegar. O escudo encarnado no minimapa mostra o caminho, e a aba Mapa mostra o mapa-múndi da região.`}
                          </p>
                        </div>
                        <p className="mt-3 text-[#4a3a26]">
                          Achados do sertão: {state.collected.length} de 8 · Conversas e exames da cavalgada: {Math.min(state.talked.length, CONVERSATION_TOTAL)} de {CONVERSATION_TOTAL} ·
                          Folhetos concluídos: {state.completed.length} de 85. Este protótipo joga os Folhetos I e II.
                          {cavalcadeVisible
                            ? " A Estranha Cavalgada está na estrada de Estaca-Zero, entre Taperoá e a encruzilhada: examine matinadores, Frei Simão, cavaleiros e jaulas de perto."
                            : " A Estranha Cavalgada ainda não chegou: ela entra na estrada de Estaca-Zero quando a narrativa chegar em “A cavalgada passa”, do Folheto II. Até lá, só a notícia e o rastro dela."}
                        </p>
                        <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                          {FOLHETOS.map((title, index) => {
                            const number = index + 1;
                            const done = state.completed.includes(number);
                            const playable = number <= 2;
                            const cycle: InsigniaKind[] = ["sol", "lua", "estrela", "cruz", "onca", "cavalo", "boi", "passaro", "serpente", "pedra", "coroa", "viola"];
                            const tones = [AZUL, ENCARNADO, PRETO, COURO];
                            return (
                              <li key={number} className="flex items-center gap-2.5 border-2 border-[#14100c] bg-[#4a3319]/95 px-2.5 py-2 shadow-[3px_3px_0_rgba(20,16,12,0.8)]">
                                <ShieldBadge
                                  kind={cycle[index % cycle.length] ?? "sol"}
                                  tone={done || playable ? (tones[index % tones.length] ?? AZUL) : "#3a2c1c"}
                                  className="h-11 w-10"
                                />
                                <span className="min-w-0">
                                  <span className="block text-[12px] font-bold tracking-wide text-[#7e1f16]">
                                    FOLHETO {roman(number)} · {done ? "concluído" : playable ? "neste protótipo" : "bloqueado"}
                                  </span>
                                  <span className="block font-bold leading-snug" style={{ fontSize: Math.max(15, state.fontSize - 3) }}>{title}</span>
                                </span>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    )}

                    {panel === "mapa" && (
                      <div>
                        <p className="mb-2 font-bold phone-landscape:hidden">
                          Mapa-múndi da região do romance — carta armorial em xilogravura, sem escala.
                          Toque num lugar para saber dele. <span className="text-[#e3b94e]">Taperoá é a região jogável agora</span>;
                          os demais lugares já estão na carta como destinos futuros, ainda não abertos.
                        </p>
                        <div className="parchment-map relative overflow-hidden" role="group" aria-label="Mapa-múndi da região: Taperoá jogável, Pedra do Reino no centro, São José do Belmonte, Carnaúba e Recife como destinos futuros">
                          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-[380px] w-full phone-landscape:h-[198px]" aria-hidden="true">
                            {/* Mar a leste, com hachura de xilogravura */}
                            <path d="M92 0 L100 0 L100 100 L74 100 Q80 78 86 62 Q92 48 90 34 Q89 16 92 0 Z" fill="#7fa3b8" opacity="0.55" />
                            {Array.from({ length: 16 }).map((_, i) => (
                              <path key={i} d={`M${86 + (i % 3) * 4} ${6 + i * 6} q3 -1.6 6 0`} fill="none" stroke="#2c4a5e" strokeWidth="0.45" opacity="0.7" />
                            ))}
                            {/* Rio Pajeú e rio do norte, em azul lavado */}
                            <path d="M4 66 Q16 60 24 66 Q34 74 38 86 Q40 94 38 100" fill="none" stroke="#3d6e8f" strokeWidth="1.1" opacity="0.85" />
                            <path d="M4 34 Q14 38 22 34 Q34 29 44 34" fill="none" stroke="#3d6e8f" strokeWidth="0.9" opacity="0.7" />
                            {/* Serras entalhadas */}
                            {([[14, 16], [24, 12], [62, 14], [72, 20], [58, 86], [30, 88]] as const).map(([mx, my], i) => (
                              <g key={i} stroke="#2a1c0e" strokeWidth="0.55" fill="none" opacity="0.75">
                                <path d={`M${mx - 7} ${my + 4} L${mx - 2} ${my - 3} L${mx + 1} ${my + 1} L${mx + 4} ${my - 4} L${mx + 8} ${my + 4}`} />
                                <path d={`M${mx - 4} ${my + 4} L${mx - 1} ${my} M${mx + 3} ${my + 4} L${mx + 5} ${my - 1}`} />
                              </g>
                            ))}
                            {/* Mandacarus */}
                            {([[10, 46], [66, 34], [16, 80], [76, 86], [44, 16]] as const).map(([cx, cy], i) => (
                              <path key={i} d={`M${cx} ${cy + 4} V${cy - 3} M${cx} ${cy} H${cx - 2} V${cy - 2} M${cx} ${cy + 1} H${cx + 2} V${cy - 1.5}`} stroke="#2a1c0e" strokeWidth="0.8" fill="none" strokeLinecap="round" />
                            ))}
                            {/* Estradas-região pontilhadas */}
                            {WORLD_ROADS.map((d) => (
                              <path key={d} d={d} fill="none" stroke="#2a1c0e" strokeWidth="0.85" strokeDasharray="0.1 2.1" strokeLinecap="round" opacity="0.9" />
                            ))}
                            {/* Pedra do Reino no centro: torres de pedra e bandeira encarnada */}
                            <g>
                              <path d="M44 46 L46.5 30 L48.5 38 L50 26 L51.8 37 L54 29 L56.5 46 Z" fill="#cbb27f" stroke="#2a1c0e" strokeWidth="0.8" />
                              <path d="M47 44 L48.6 34 M50.4 44 L50.2 31 M53.4 44 L52.6 35" stroke="#2a1c0e" strokeWidth="0.45" opacity="0.7" />
                              <path d="M50 26 V21.5" stroke="#2a1c0e" strokeWidth="0.8" />
                              <path d="M50 21.5 Q54 20.4 57.5 21.8 Q54 23 50 24 Z" fill="#a62b1f" stroke="#2a1c0e" strokeWidth="0.5" />
                            </g>
                            {/* Rosa dos ventos */}
                            <g transform="translate(11 13)" stroke="#2a1c0e" fill="#2a1c0e">
                              <path d="M0 -8 L1.4 -1.4 L8 0 L1.4 1.4 L0 8 L-1.4 1.4 L-8 0 L-1.4 -1.4 Z" fill="none" strokeWidth="0.7" />
                              <path d="M0 -8 L0.9 0 L0 8 L-0.9 0 Z" />
                              <path d="M-8 0 L0 0.9 L8 0 L0 -0.9 Z" opacity="0.75" />
                              <circle r="1.5" fill="#e9d7ae" strokeWidth="0.6" />
                              <text y="-9.6" textAnchor="middle" fontSize="4.4" fontWeight="bold" stroke="none">N</text>
                              <text y="13" textAnchor="middle" fontSize="4.4" fontWeight="bold" stroke="none">S</text>
                              <text x="-10.6" y="1.6" textAnchor="middle" fontSize="4.4" fontWeight="bold" stroke="none">O</text>
                              <text x="10.6" y="1.6" textAnchor="middle" fontSize="4.4" fontWeight="bold" stroke="none">L</text>
                            </g>
                            <text x="95" y="30" textAnchor="middle" fontSize="3.1" fontWeight="bold" fill="#2a1c0e" transform="rotate(90 95 30)">OCEANO ATLÂNTICO</text>
                            <text x="13" y="73" fontSize="3" fontStyle="italic" fill="#2a1c0e">Rio Pajeú</text>
                            {/* Naviozinho no mar */}
                            <g transform="translate(93 66)" stroke="#2a1c0e" fill="none" strokeWidth="0.6">
                              <path d="M-3.4 2.4 Q0 4 3.6 2.4 L2.6 0.8 H-2.4 Z" fill="#e9d7ae" />
                              <path d="M0 0.8 V-4.6 M0 -4.6 Q2.8 -3.4 0 -1.8 M0 -3.4 Q-2.4 -2.4 0 -1.2" />
                            </g>
                          </svg>
                          <Rosace className="pointer-events-none absolute left-1 top-1 h-7 w-7 opacity-80" />
                          <Rosace className="pointer-events-none absolute right-1 top-1 h-7 w-7 opacity-80" />
                          <Rosace className="pointer-events-none absolute bottom-1 left-1 h-7 w-7 opacity-80" />
                          <Rosace className="pointer-events-none absolute bottom-1 right-1 h-7 w-7 opacity-80" />
                          {WORLD_PLACES_MAP.map((place) => {
                            const selected = place.id === mapSelected;
                            const major = place.kind === "cidade" || place.kind === "pedra";
                            return (
                              <button
                                key={place.id}
                                type="button"
                                aria-pressed={selected}
                                aria-label={`${place.label}${place.playable ? " — região jogável agora" : " — destino futuro, ainda não aberto"}`}
                                onClick={() => setMapSelected(place.id)}
                                className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                                style={{ left: `${place.x}%`, top: `${place.y}%`, minHeight: 0 }}
                              >
                                <span className={selected ? "block rounded-full outline outline-[3px] outline-[#a62b1f] outline-offset-2" : "block"}>
                                  <ShieldBadge
                                    kind={place.insignia}
                                    tone={place.playable ? AZUL : place.kind === "pedra" ? ENCARNADO : "#e9d7ae"}
                                    className={major ? "mx-auto h-9 w-8" : "mx-auto h-7 w-6"}
                                  />
                                </span>
                                <span className={`map-place-label mt-0.5 block whitespace-nowrap font-bold uppercase leading-tight ${major ? "text-[11px]" : "text-[9px]"}`}>
                                  {place.label}
                                </span>
                                {place.id === "taperoa" && (
                                  <span className="map-place-label block text-[10px] font-bold uppercase leading-tight text-[#7e1f16]">
                                    jogável agora
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-3 border-2 border-[#14100c] bg-[#4a3319]/95 px-3.5 py-3 shadow-[3px_3px_0_rgba(20,16,12,0.8)]" aria-live="polite">
                          <p className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-lg font-bold">{selectedPlace.label}</span>
                            <span className={`banner-clip py-0.5 pl-2.5 pr-5 text-sm font-bold text-[#f4ead2] ${selectedPlace.playable ? "bg-[#173f7a]" : "bg-[#6b3f22]"}`}>
                              {selectedPlace.playable ? "Região jogável agora" : "Destino futuro — ainda não aberto"}
                            </span>
                          </p>
                          <p className="mt-1 leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.5 }}>
                            {selectedPlace.desc}
                          </p>
                        </div>
                        <p className="mt-2 text-sm font-bold">
                          Escudo azul: jogável agora · escudo encarnado: a Pedra, centro do relato · escudo de pergaminho:
                          vilarejos, sítios, fazendas, capelas, furnas e cidades ainda por abrir, ligados pelas estradas-região pontilhadas.
                        </p>
                        <h3 className="mt-4 font-bold">Dentro da região de Taperoá (jogável)</h3>
                        <ul className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {PLACES.filter((place) => cavalcadeVisible || place.id !== "cavalgada").map((place) => (
                            <li key={place.id} className="flex items-center gap-2 border-2 border-[#14100c] bg-[#4a3319]/95 px-2.5 py-1.5">
                              <ShieldBadge
                                kind={place.insignia}
                                tone={place.id === currentLocation ? ENCARNADO : state.visited.includes(place.id) ? AZUL : COURO}
                                className="h-9 w-8 shrink-0"
                              />
                              <span className="font-bold leading-tight">
                                {place.label}
                                {place.id === currentLocation ? " · missão aqui" : state.visited.includes(place.id) ? " · já visitado" : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3 leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.55 }}>
                          Da Cadeia de Taperoá — onde Quaderna conta o relato — à Pedra do Reino, o caminho
                          passa pela Gazeta onde ele imprime os folhetos e segue pela estrada para a Vila de
                          Estaca-Zero{cavalcadeVisible
                            ? ", onde a Estranha Cavalgada está parada entre lajedos e cercas de pedra"
                            : ", por onde a Estranha Cavalgada ainda vai passar quando o relato chegar na vez dela"},
                          até a Fazenda Onça Malhada. Fora da estrada, a caatinga tem onça, cangaceiro e
                          jagunço — e, de noite, visagem perto da Pedra.
                        </p>
                      </div>
                    )}

                    {panel === "diario" && (
                      <div>
                        <h3 className="font-bold">Sua postura diante de Quaderna</h3>
                        <p className="mt-1 leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.55 }}>
                          {state.quadernaStance
                            ? `${STANCE_LABELS[state.quadernaStance]}. Fale com ele de novo na porta da Cadeia de Taperoá para mudar de postura — a reputação só mexeu na primeira escolha.`
                            : "Você ainda não falou com Quaderna na porta da Cadeia de Taperoá. Ele conta o relato e prega o Quinto Império; você decide acreditar, investigar, ajudar ou desmascarar."}
                        </p>
                        <h3 className="mt-4 font-bold">A Estranha Cavalgada — quem aparece</h3>
                        <p className="mt-1 leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.55 }}>
                          Véspera de Pentecostes, 1º de junho de 1935, perto do meio-dia,
                          na estrada de Taperoá para a Vila de Estaca-Zero. {cavalcadeVisible
                            ? "Examine a tropa de perto no mapa;"
                            : "A tropa só entra na estrada quando a narrativa chegar em “A cavalgada passa”, do Folheto II; até lá, esta é a referência de quem vem nela."} Fale com as pessoas em Taperoá, na
                          Gazeta, na Cadeia e na Onça Malhada.
                        </p>
                        <ul className="mt-2 space-y-2">
                          {CAVALCADE_PEOPLE.map(([name, desc]) => (
                            <li key={name} className="border-b-2 border-dashed border-[#c07a1e] pb-1.5">
                              <span className="font-bold text-[#7e1f16]">{name}</span>
                              <span className="block leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.5 }}>{desc}</span>
                            </li>
                          ))}
                        </ul>
                        <h3 className="mt-4 font-bold">Só mencionados nas falas e nos folhetos</h3>
                        <ul className="mt-2 space-y-2">
                          {CAVALCADE_MENTIONED.map(([name, desc]) => (
                            <li key={name} className="border-b-2 border-dashed border-[#c07a1e] pb-1.5">
                              <span className="font-bold text-[#7e1f16]">{name}</span>
                              <span className="block leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.5 }}>{desc}</span>
                            </li>
                          ))}
                        </ul>
                        <h3 className="mt-4 font-bold">Lugares, instituições e termos</h3>
                        <ul className="mt-2 space-y-2">
                          {CAVALCADE_PLACES.map(([name, desc]) => (
                            <li key={name} className="border-b-2 border-dashed border-[#c07a1e] pb-1.5">
                              <span className="font-bold text-[#7e1f16]">{name}</span>
                              <span className="block leading-relaxed" style={{ fontSize: Math.max(15, state.fontSize - 2), lineHeight: 1.5 }}>{desc}</span>
                            </li>
                          ))}
                        </ul>
                        <h3 className="mt-5 font-bold">Falas registradas</h3>
                        {state.history.length === 0 ? (
                          <p className="text-[#66563f]">Nenhuma fala registrada ainda. Avance a missão e o diário aparece aqui.</p>
                        ) : (
                          <ol className="space-y-3">
                            {[...state.history].reverse().map((entry, i) => (
                              <li key={i} className="flex gap-2.5 border-b-2 border-dashed border-[#c07a1e] pb-2">
                                <ShieldBadge
                                  kind={entry.speaker.includes("juiz") ? "coroa" : entry.speaker.includes("cantador") ? "viola" : entry.speaker.includes("Sebastião") ? "boi" : entry.speaker.includes("Escolha") ? "estrela" : "sol"}
                                  tone={entry.speaker.includes("juiz") ? PRETO : entry.speaker.includes("cantador") ? ENCARNADO : entry.speaker.includes("Sebastião") ? COURO : AZUL}
                                  className="mt-0.5 h-10 w-9"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-[#7e1f16]">{entry.speaker}</p>
                                  <p className="whitespace-pre-line leading-relaxed" style={{ fontSize: state.fontSize, lineHeight: 1.55 }}>{entry.text}</p>
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}

                    {panel === "ajustes" && (
                      <div className="space-y-5">
                        <div>
                          <h3 className="font-bold">Como jogar</h3>
                          <ul className="mt-1.5 space-y-1 leading-snug">
                            <li><strong>Horizontal:</strong> o jogo abre deitado na horizontal; com o celular em pé, vire o aparelho deitado e o sertão fica largo, com os botões ao alcance dos polegares.</li>
                            <li><strong>Andar:</strong> joystick de madeira, toque ou segure no chão, WASD ou setas. Junto do joystick ficam a <strong>poção</strong> ⚗ (tecla Q) e a <strong>cura</strong> ✚ da Reza de São Sebastião (tecla 2).</li>
                            <li><strong>Atacar:</strong> botão ⚔, ou toque e segure no inimigo para perseguir e bater sem parar. Espaço ou J também. Junto do ataque ficam as <strong>habilidades de ataque</strong> (teclas 1 e 3) — uma delas é a <strong>habilidade inicial da sua classe</strong>, com nome e custo próprios.</li>
                            <li><strong>Loot:</strong> inimigos derrubam réis, poções e itens com nome e cor de raridade. Toque no item ou passe por cima para pegar.</li>
                            <li><strong>Interagir:</strong> placa de madeira da missão, sobre o grupo do ataque, ou tecla E.</li>
                            <li><strong>Taperoá segura:</strong> descanse por 10 réis para curar tudo e compre poções por 15 réis. Na porta da Cadeia fica <strong>Quaderna</strong>, contando o relato; na Gazeta, fale com Taparica; na Cadeia, também com Samuel, Pedro Gouveia e Clemente.</li>
                            <li><strong>Mapa-múndi:</strong> na aba Mapa, a carta da região em xilogravura — Taperoá jogável agora; Pedra do Reino, São José do Belmonte, Carnaúba e Recife como destinos futuros.</li>
                            <li><strong>Cavalgada:</strong> {cavalcadeVisible
                              ? "na estrada de Estaca-Zero, examine o primeiro e o segundo matinador, Frei Simão, os cavaleiros e as jaulas da onça-pintada, da onça-parda, dos pavões e da onça-negra."
                              : "ela ainda não chegou. A tropa entra na estrada de Estaca-Zero quando a narrativa chegar em “A cavalgada passa”, do Folheto II; aí dá para examinar matinadores, Frei Simão, cavaleiros e jaulas."} Na varanda da Onça Malhada está a onça mansa.</li>
                            <li><strong>Furna escura:</strong> ao norte da Onça Malhada, o escuro fecha em volta e só um raio de luz acompanha você. As visagens moram lá.</li>
                          </ul>
                        </div>
                        <div>
                          <h3 className="font-bold">Lado dos botões principais</h3>
                          <p className="mt-1 leading-snug">
                            O grupo de se mover (joystick, poção e cura) fica de um
                            lado e o de atacar (ataque e habilidades) do outro.
                            Troque se você joga melhor com os polegares invertidos.
                          </p>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Lado dos botões principais">
                            <button
                              type="button"
                              aria-pressed={controlsSide === "left"}
                              onClick={() => changeControlsSide("left")}
                              className="wood-plank rounded-md px-3 py-2.5 text-left font-bold leading-snug"
                              style={controlsSide === "left" ? { outline: "3px solid #c9971c", outlineOffset: "2px" } : undefined}
                            >
                              ✥ Mover à esquerda
                              <span className="block text-sm font-normal">⚔ Atacar à direita{controlsSide === "left" ? " · usando agora" : ""}</span>
                            </button>
                            <button
                              type="button"
                              aria-pressed={controlsSide === "right"}
                              onClick={() => changeControlsSide("right")}
                              className="wood-plank rounded-md px-3 py-2.5 text-left font-bold leading-snug"
                              style={controlsSide === "right" ? { outline: "3px solid #c9971c", outlineOffset: "2px" } : undefined}
                            >
                              ✥ Mover à direita
                              <span className="block text-sm font-normal">⚔ Atacar à esquerda{controlsSide === "right" ? " · usando agora" : ""}</span>
                            </button>
                          </div>
                        </div>
                        <div>
                          <h3 className="font-bold">Tamanho da fonte</h3>
                          <div className="mt-2 flex items-center gap-2">
                            <button type="button" aria-label="Diminuir fonte nos ajustes" onClick={() => changeFont(-2)} className="shield-clip min-w-12 bg-[#a62b1f] px-3 pb-3.5 pt-2 font-bold text-[#f4ead2]">A−</button>
                            <span className="min-w-8 text-center text-lg font-bold">{state.fontSize}</span>
                            <button type="button" aria-label="Aumentar fonte nos ajustes" onClick={() => changeFont(2)} className="shield-clip min-w-12 bg-[#173f7a] px-3 pb-3.5 pt-2 text-lg font-bold text-[#f4ead2]">A+</button>
                          </div>
                        </div>
                        <div className="border-t-2 border-dashed border-[#c07a1e] pt-4">
                          <h3 className="font-bold">Partida</h3>
                          {!confirmRestart ? (
                            <button type="button" onClick={() => setConfirmRestart(true)} className="banner-clip mt-2 w-full bg-[#3d2a15]/95 px-3 py-2.5 font-bold text-[#1c150e]">
                              Recomeçar do início
                            </button>
                          ) : (
                            <div className="mt-2 space-y-2">
                              <p className="font-bold">Apagar só o seu progresso e recomeçar? O do outro jogador e o antigo compartilhado guardado ficam intactos.</p>
                              <div className="grid grid-cols-2 gap-2">
                                <button type="button" onClick={() => reset.mutate(state.fontSize)} disabled={reset.isPending} className="banner-clip bg-[#a62b1f] px-3 py-2.5 font-bold text-[#f4ead2]">Sim, recomeçar</button>
                                <button type="button" onClick={() => setConfirmRestart(false)} className="banner-clip bg-[#173f7a] px-3 py-2.5 font-bold text-[#f4ead2]">Cancelar</button>
                              </div>
                            </div>
                          )}
                          <p className="mt-3 text-sm text-[#66563f]">
                            Protótipo pessoal de fã, para uso privado. Textos originais;
                            do livro usam-se apenas títulos de folhetos e nomes de personagens.
                          </p>
                          <p className="mt-2 text-sm text-[#66563f]">
                            Gráficos do mundo e dos personagens: assets abertos do{" "}
                            <a
                              href="https://github.com/flareteam/flare-game/wiki/Credits"
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-[#7e3a12] underline"
                            >
                              Flare
                            </a>{" "}
                            (Clint Bellanger e colaboradores), licenciados em CC-BY-SA 3.0,
                            adaptados ao sertão — cores, recortes e composição — e
                            compartilhados sob a mesma licença. Retratos e brasão são
                            ilustrações próprias do jogo.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </OneScreen.Fill>

        <nav aria-label="Painéis do jogo" className="grid grid-cols-6 gap-1.5 px-2 pb-2 pt-2 phone-landscape:pb-1 phone-landscape:pt-1">
          {panelButton("personagem", "Herói", "coroa", "#a65a30")}
          {panelButton("mochila", "Mochila", "viola", "#9a4a26")}
          {panelButton("missoes", "Missões", "estrela", "#b06a33")}
          {panelButton("mapa", "Mapa", "pedra", "#8f4a24")}
          {panelButton("diario", "Diário", "lua", "#a05228")}
          {panelButton("ajustes", "Ajustes", "sol", "#97552e")}
        </nav>
        <div className="phone-landscape:hidden">
          <p className="hidden px-2 pb-2 text-center text-sm text-[#f4ead2]/75 sm:block">
            Explore o sertão isométrico, lute em tempo real, suba de nível e siga o
            escudo encarnado para a missão. O progresso salva sozinho.
          </p>
        </div>
      </OneScreen>
      </div>
    </div>
  );
}
