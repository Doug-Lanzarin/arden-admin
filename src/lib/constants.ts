export const SUBCLASSES = [
  "ATIRADOR",
  "CACADOR",
  "WARLOCK",
  "CONJURADOR",
  "BARBARO",
  "CAVALEIRO",
] as const;
export type SubclassValue = (typeof SUBCLASSES)[number];

export const SUBCLASS_LABEL: Record<SubclassValue, string> = {
  ATIRADOR: "Atirador",
  CACADOR: "Caçador",
  WARLOCK: "Warlock",
  CONJURADOR: "Conjurador",
  BARBARO: "Bárbaro",
  CAVALEIRO: "Cavaleiro",
};

export const SUBCLASS_COLOR: Record<SubclassValue, string> = {
  ATIRADOR: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  CACADOR: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  WARLOCK: "border-purple-500/40 bg-purple-500/10 text-purple-300",
  CONJURADOR: "border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-300",
  BARBARO: "border-red-500/40 bg-red-500/10 text-red-300",
  CAVALEIRO: "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const SESSION_COOKIE = "arden_session";

/** Tipos de item selecionáveis no cadastro. Categorias antigas (texto livre) continuam válidas. */
export const ITEM_CATEGORIES = ["Arma", "Armadura", "Outro"] as const;

export const CLASS_GROUPS = ["GUERREIRO", "ARQUEIRO", "FEITICEIRO"] as const;
export type ClassGroupValue = (typeof CLASS_GROUPS)[number];

export const CLASS_LABEL: Record<ClassGroupValue, string> = {
  GUERREIRO: "Guerreiro",
  ARQUEIRO: "Arqueiro",
  FEITICEIRO: "Feiticeiro",
};

/** Hierarquia classe → subclasses. */
export const CLASS_SUBCLASSES: Record<ClassGroupValue, readonly SubclassValue[]> = {
  GUERREIRO: ["BARBARO", "CAVALEIRO"],
  ARQUEIRO: ["ATIRADOR", "CACADOR"],
  FEITICEIRO: ["WARLOCK", "CONJURADOR"],
};

export const SUBCLASS_PARENT: Record<SubclassValue, ClassGroupValue> = {
  BARBARO: "GUERREIRO",
  CAVALEIRO: "GUERREIRO",
  ATIRADOR: "ARQUEIRO",
  CACADOR: "ARQUEIRO",
  WARLOCK: "FEITICEIRO",
  CONJURADOR: "FEITICEIRO",
};

/** Faixa de level dos itens (1 a 60). */
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 60;
export const LEVELS = Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, i) => MIN_LEVEL + i);
