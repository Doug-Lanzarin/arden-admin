-- CreateEnum
CREATE TYPE "Subclass" AS ENUM ('ATIRADOR', 'CACADOR', 'WARLOCK', 'CONJURADOR', 'BARBARO', 'CAVALEIRO');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('AVAILABLE', 'LOANED');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('LOAN', 'RETURN');

-- CreateTable
CREATE TABLE "Member" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Character" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subclass" "Subclass" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Character_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaultItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "imageUrl" TEXT,
    "imagePublicId" TEXT,
    "category" TEXT,
    "description" TEXT,
    "status" "ItemStatus" NOT NULL DEFAULT 'AVAILABLE',
    "currentCharacterId" TEXT,
    "loanedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VaultItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaultTransaction" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VaultTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Authentication" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Authentication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Character_memberId_idx" ON "Character"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "Character_memberId_name_key" ON "Character"("memberId", "name");

-- CreateIndex
CREATE INDEX "VaultItem_status_idx" ON "VaultItem"("status");

-- CreateIndex
CREATE INDEX "VaultItem_category_idx" ON "VaultItem"("category");

-- CreateIndex
CREATE INDEX "VaultTransaction_itemId_idx" ON "VaultTransaction"("itemId");

-- CreateIndex
CREATE INDEX "VaultTransaction_createdAt_idx" ON "VaultTransaction"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Authentication_tokenHash_key" ON "Authentication"("tokenHash");

-- AddForeignKey
ALTER TABLE "Character" ADD CONSTRAINT "Character_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_currentCharacterId_fkey" FOREIGN KEY ("currentCharacterId") REFERENCES "Character"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultTransaction" ADD CONSTRAINT "VaultTransaction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "VaultItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultTransaction" ADD CONSTRAINT "VaultTransaction_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultTransaction" ADD CONSTRAINT "VaultTransaction_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integridade: item emprestado exige personagem e data; disponível não pode ter vínculo.
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_loan_consistency" CHECK (
  ("status" = 'LOANED' AND "currentCharacterId" IS NOT NULL AND "loanedAt" IS NOT NULL)
  OR ("status" = 'AVAILABLE' AND "currentCharacterId" IS NULL AND "loanedAt" IS NULL)
);
