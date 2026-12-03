export const itemInclude = {
  currentCharacter: {
    select: { id: true, name: true, subclass: true, member: { select: { id: true, name: true } } },
  },
} as const;
