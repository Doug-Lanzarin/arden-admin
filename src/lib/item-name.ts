import { CLASS_LABEL, SUBCLASS_LABEL, type ClassGroupValue, type SubclassValue } from "./constants";

/** Nome automático: "Arma de Guerreiro (Cavaleiro) - Level 50". */
export function autoItemName(v: { category: string | null; classGroup: ClassGroupValue; subclass: SubclassValue | null; level: number }): string {
  const base = `${v.category ?? "Item"} de ${CLASS_LABEL[v.classGroup]}`;
  return `${v.subclass ? `${base} (${SUBCLASS_LABEL[v.subclass]})` : base} - Level ${v.level}`;
}

/** Dados de nome para gravar: nome informado é mantido; vazio gera o automático (e marca como automático). */
export function resolveItemName(v: { name: string | null; category: string | null; classGroup: ClassGroupValue; subclass: SubclassValue | null; level: number }) {
  return v.name ? { name: v.name, nameIsAuto: false } : { name: autoItemName(v), nameIsAuto: true };
}
