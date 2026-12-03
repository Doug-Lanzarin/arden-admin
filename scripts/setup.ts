/**
 * Inicialização segura: gera a chave de acesso UMA única vez.
 * O token é impresso apenas neste terminal; só o hash vai para o banco.
 *
 * Uso: npm run setup
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { generateToken, hashToken } from "../src/lib/token";

async function main() {
  const db = new PrismaClient();
  try {
    const existing = await db.authentication.count();
    if (existing > 0) {
      console.log("A chave de acesso já foi gerada anteriormente. Nada foi alterado.");
      console.log("Por segurança, ela não pode ser exibida novamente nem regenerada por este comando.");
      return;
    }

    const token = generateToken();
    // Cria somente se ainda não existir nenhuma (protege contra execução concorrente).
    const created = await db.$transaction(async (tx) => {
      if ((await tx.authentication.count()) > 0) return false;
      await tx.authentication.create({ data: { tokenHash: hashToken(token) } });
      return true;
    });
    if (!created) {
      console.log("A chave de acesso já foi gerada anteriormente. Nada foi alterado.");
      return;
    }

    const line = "=".repeat(72);
    console.log(`\n${line}\n  CHAVE DE ACESSO — copie agora e guarde em local seguro.\n  Ela NÃO será exibida novamente.\n\n  ${token}\n${line}\n`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error("Falha na inicialização:", e instanceof Error ? e.message : e);
  process.exit(1);
});
