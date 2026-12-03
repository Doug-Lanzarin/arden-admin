export const itemInclude = {
  currentCharacter: {
    select: { id: true, name: true, subclass: true, account: { select: { number: true } }, member: { select: { id: true, name: true } } },
  },
} as const;

/** Membro com suas contas e personagens (ordenados). */
export const memberInclude = {
  accounts: { orderBy: { number: "asc" } },
  characters: { orderBy: { name: "asc" } },
} as const;
