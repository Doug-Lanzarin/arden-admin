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
