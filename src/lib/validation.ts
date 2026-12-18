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
  // Só na edição: move o personagem para outro membro (a conta passa a ser uma conta do novo membro).
  memberId: z.string().trim().min(1).max(60).optional(),
  subclass: z.enum(SUBCLASSES, { error: "Selecione uma subclasse válida" }),
});

export const accountSchema = z.object({ label: optionalText(60) });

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

// --- Formulário público de inscrição ---
export const MAX_SUBMISSION_ACCOUNTS = 10;
export const MAX_SUBMISSION_CHARACTERS = 20;

export const submissionAccountsSchema = z
  .array(
    z.object({
      characters: z
        .array(characterSchema.pick({ name: true, subclass: true }))
        .min(1, "Cada conta precisa de pelo menos um personagem")
        .max(MAX_SUBMISSION_CHARACTERS, `No máximo ${MAX_SUBMISSION_CHARACTERS} personagens por conta`),
    }),
  )
  .min(1, "Informe pelo menos uma conta")
  .max(MAX_SUBMISSION_ACCOUNTS, `No máximo ${MAX_SUBMISSION_ACCOUNTS} contas`)
  .superRefine((accounts, ctx) => {
    // Nome de personagem é único por membro: não pode repetir entre as contas da mesma inscrição.
    const seen = new Set<string>();
    accounts.forEach((acc, ai) =>
      acc.characters.forEach((c, ci) => {
        const key = c.name.toLowerCase();
        if (seen.has(key)) ctx.addIssue({ code: "custom", path: [ai, "characters", ci, "name"], message: `O personagem "${c.name}" aparece mais de uma vez` });
        seen.add(key);
      }),
    );
  });

export const submissionSchema = z.object({
  name: requiredText("Nome", 100),
  phone,
  code: z.string().trim().max(100).optional(),
  website: z.string().max(200).optional(), // campo-armadilha (honeypot): humanos não preenchem
  accounts: submissionAccountsSchema,
});

export type SubmissionAccounts = { characters: { name: string; subclass: (typeof SUBCLASSES)[number] }[] }[];

/** Edição de uma inscrição pendente pelo administrador (sem código nem honeypot). */
export const submissionEditSchema = submissionSchema.pick({ name: true, phone: true, accounts: true });

export const loanRequestSchema = z.object({
  itemId: requiredText("Item", 60),
  characterName: requiredText("Nome do personagem", 60),
  phone,
  notes: optionalText(300),
  code: z.string().max(100).optional(),
  website: z.string().max(200).optional(),
});
