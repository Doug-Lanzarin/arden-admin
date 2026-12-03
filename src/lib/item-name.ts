import { CLASS_LABEL, SUBCLASS_LABEL, type ClassGroupValue, type SubclassValue } from "./constants";

/** Nome automático quando o item é cadastrado sem nome: "Arma de Guerreiro (Cavaleiro)". */
export function defaultItemName(v: { name: string | null; category: string | null; classGroup: ClassGroupValue; subclass: SubclassValue | null }): string {
  if (v.name) return v.name;
  const base = `${v.category ?? "Item"} de ${CLASS_LABEL[v.classGroup]}`;
  return v.subclass ? `${base} (${SUBCLASS_LABEL[v.subclass]})` : base;
}
