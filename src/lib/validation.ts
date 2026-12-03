import { z } from "zod";
import { CLASS_GROUPS, MAX_LEVEL, MIN_LEVEL, SUBCLASSES, SUBCLASS_PARENT } from "./constants";

/** Remove espaços, parênteses e hífens; mantém "+" inicial e dígitos. */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

const phone = z
  .string({ error: "Telefone é obrigatório" })
  .transform(normalizePhone)
  .refine((v) => /^\+[1-9]\d{9,14}$/.test(v), {
    message: "Informe o telefone com código do país e DDD, ex.: +55 11 99999-8888",
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres`)
    .transform((v) => (v === "" ? null : v))
    .nullish()
    .transform((v) => v ?? null);

const requiredText = (label: string, max = 100) =>
  z.string({ error: `${label} é obrigatório` }).trim().min(1, `${label} é obrigatório`).max(max, `Máximo de ${max} caracteres`);

export const loginSchema = z.object({ token: z.string().trim().min(1, "Informe a chave de acesso").max(200) });

export const memberSchema = z.object({
  name: requiredText("Nome"),
  phone,
  notes: optionalText(1000),
});

export const characterSchema = z.object({
  name: requiredText("Nome do personagem", 50),
  // Conta do membro à qual o personagem pertence. Omitida = Conta de menor número.
  accountId: z.string().trim().min(1).max(60).optional(),
  subclass: z.enum(SUBCLASSES, { error: "Selecione uma subclasse válida" }),
});

export const itemSchema = z
  .object({
    name: optionalText(100), // opcional: vazio gera um nome automático
    category: optionalText(50),
    description: optionalText(1000),
    classGroup: z.enum(CLASS_GROUPS, { error: "Selecione a classe do item" }),
    level: z.preprocess(
      (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v)) : v),
      z.number({ error: "Informe o level do item" }).int("O level deve ser um número inteiro").min(MIN_LEVEL, `O level mínimo é ${MIN_LEVEL}`).max(MAX_LEVEL, `O level máximo é ${MAX_LEVEL}`),
    ),
    // Vazio = o item serve para todas as subclasses da classe.
    subclass: z
      .union([z.enum(SUBCLASSES), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .refine((v) => v.subclass === null || SUBCLASS_PARENT[v.subclass] === v.classGroup, {
    path: ["subclass"],
    message: "A subclasse não pertence à classe escolhida",
  });

export const loanSchema = z.object({
  characterId: requiredText("Personagem", 60),
  notes: optionalText(500),
});

export const returnSchema = z.object({ notes: optionalText(500) });

export type MemberInput = z.infer<typeof memberSchema>;
export type CharacterInput = z.infer<typeof characterSchema>;
export type ItemInput = z.infer<typeof itemSchema>;
