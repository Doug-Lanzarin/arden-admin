-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_memberId_number_key" ON "Account"("memberId", "number");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Dados existentes: todo membro ganha a "Conta 1" e seus personagens passam a pertencer a ela.
INSERT INTO "Account" ("id", "memberId", "number")
SELECT 'acc_' || md5(random()::text || "id"), "id", 1 FROM "Member";

-- AlterTable (coluna nula primeiro, preenche, depois torna obrigatória)
ALTER TABLE "Character" ADD COLUMN "accountId" TEXT;

UPDATE "Character" c
SET "accountId" = a."id"
FROM "Account" a
WHERE a."memberId" = c."memberId" AND a."number" = 1;

ALTER TABLE "Character" ALTER COLUMN "accountId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Character_accountId_idx" ON "Character"("accountId");

-- AddForeignKey
ALTER TABLE "Character" ADD CONSTRAINT "Character_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
