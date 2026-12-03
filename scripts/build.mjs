// Build do projeto. Em produção na Vercel, aplica as migrações pendentes do banco antes de compilar,
// para que atualizações do sistema não exijam rodar comandos manualmente.
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

run("npx prisma generate");
if (process.env.VERCEL_ENV === "production") {
  console.log("Produção: aplicando migrações do banco…");
  run("npx prisma migrate deploy");
}
run("npx next build");
