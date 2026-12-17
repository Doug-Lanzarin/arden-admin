/** Interpreta o texto lido (OCR) do quadro de um item do jogo. Puro e tolerante a pequenos erros de leitura. */
import { MAX_LEVEL, MIN_LEVEL, SUBCLASS_PARENT, type ClassGroupValue, type SubclassValue } from "./constants";

export type ItemGuess = {
  level?: number;
  classGroup?: ClassGroupValue;
  subclass?: SubclassValue;
  category?: "Arma" | "Armadura";
  /** Nome do item como aparece no quadro (ex.: "Arco de projeção de Madeira Endurecida (Master)"). */
  name?: string;
};

const WORDS: { word: string; classGroup?: ClassGroupValue; subclass?: SubclassValue }[] = [
  { word: "guerreiro", classGroup: "GUERREIRO" },
  { word: "arqueiro", classGroup: "ARQUEIRO" },
  { word: "feiticeiro", classGroup: "FEITICEIRO" },
  { word: "barbaro", subclass: "BARBARO" },
  { word: "cavaleiro", subclass: "CAVALEIRO" },
  { word: "atirador", subclass: "ATIRADOR" },
  { word: "cacador", subclass: "CACADOR" },
  { word: "warlock", subclass: "WARLOCK" },
  { word: "conjurador", subclass: "CONJURADOR" },
];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function matchWord(raw: string) {
  const w = plain(raw);
  let best: (typeof WORDS)[number] | null = null;
  let bestD = Infinity;
  for (const cand of WORDS) {
    const d = distance(w, cand.word);
    if (d < bestD) { bestD = d; best = cand; }
  }
  return best && bestD <= (best.word.length >= 8 ? 2 : 1) ? best : null;
}

const validLevel = (n: number) => Number.isInteger(n) && n >= MIN_LEVEL && n <= MAX_LEVEL;

/** Título do quadro: linha 1 (nome) + linha 2 ("de <material> (<qualidade>)"), sem o lixo que o ícone gera no OCR. */
export function parseItemName(text: string): string | undefined {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const stop = lines.findIndex((l) => /^\W*(dano|armadura)\b/i.test(plain(l)));
  if (stop < 1) return undefined; // sem a linha de "Dano"/"Armadura" não é um quadro de item
  const head = lines.slice(0, stop).slice(-4);
  const cleanFirst = (l: string) => {
    // tokens só de símbolos ("|", "]", "/") são ruído do OCR em qualquer posição
    const tokens = l.replace(/[|\\_]+/g, " ").split(/\s+/).filter((t) => /[\p{L}\d]/u.test(t));
    while (tokens.length > 1 && (tokens[0].length <= 2 || !/[\p{L}\d]/u.test(tokens[0]))) tokens.shift();
    return tokens.join(" ").replace(/[\s:;,.]+$/, "");
  };
  // O ícone gera linhas-lixo ("BT", "RR"): a primeira linha útil é a que tem uma palavra de verdade.
  const at = head.findIndex((l) => /\p{L}{3}/u.test(cleanFirst(l)));
  if (at < 0) return undefined;
  const first = cleanFirst(head[at]);
  const second = head.slice(at + 1).map((l) => /\bde\s+\p{L}.*\([^)]+\)\s*\|?\s*$/u.exec(l)?.[0]?.replace(/[\s|]+$/, "")).find(Boolean);
  return second ? `${first} ${second}` : first;
}

export function parseItemText(text: string): ItemGuess {
  const t = plain(text);
  const guess: ItemGuess = {};

  // Classe/subclasse: "Requisito Arqueiro Nível 46", "Requisito Conjurador Nível 54"...
  const req = /requisito\s+([a-z]{4,})\s+n[il1]vel\s*(\d{1,3})/.exec(t);
  if (req) {
    const m = matchWord(req[1]);
    if (m?.subclass) {
      guess.subclass = m.subclass;
      guess.classGroup = SUBCLASS_PARENT[m.subclass];
    } else if (m?.classGroup) guess.classGroup = m.classGroup;
  }

  // Level: "Nível do item 46" (cai no nível do requisito se a linha não for lida).
  const lvl = /n[il1]vel\s+do\s+item\s*(\d{1,3})/.exec(t);
  const fromReq = req ? Number(req[2]) : NaN;
  const level = lvl ? Number(lvl[1]) : fromReq;
  if (validLevel(level)) guess.level = level;
  else if (validLevel(fromReq)) guess.level = fromReq;

  // Tipo: arma tem "Dano (+N):" e "Velocidade de Ataque:" (com dois-pontos); armadura tem "Armadura: N".
  if (/^\s*dano\s*\(/m.test(t) || /velocidade\s+de\s+ataque\s*[:;]/.test(t)) guess.category = "Arma";
  else if (/armadura\s*[:;]\s*\d/.test(t)) guess.category = "Armadura";

  const name = parseItemName(text);
  if (name) guess.name = name;

  return guess;
}

/** Texto curto para avisar o que foi lido. */
export function describeGuess(g: ItemGuess, labels: { class: (c: ClassGroupValue) => string; sub: (s: SubclassValue) => string }): string {
  return [g.category, g.subclass ? `${labels.class(g.classGroup!)} · ${labels.sub(g.subclass)}` : g.classGroup ? labels.class(g.classGroup) : null, g.level ? `Level ${g.level}` : null].filter(Boolean).join(" · ");
}
