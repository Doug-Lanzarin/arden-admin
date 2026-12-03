-- CreateEnum
CREATE TYPE "ClassGroup" AS ENUM ('GUERREIRO', 'ARQUEIRO', 'FEITICEIRO');

-- AlterTable
ALTER TABLE "VaultItem" ADD COLUMN     "classGroup" "ClassGroup",
ADD COLUMN     "subclass" "Subclass";

-- CreateIndex
CREATE INDEX "VaultItem_classGroup_subclass_idx" ON "VaultItem"("classGroup", "subclass");

-- Integridade: a subclasse do item precisa pertencer à classe escolhida.
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_class_consistency" CHECK (
  "subclass" IS NULL
  OR (COALESCE("classGroup" = 'GUERREIRO' AND "subclass" IN ('BARBARO', 'CAVALEIRO'), false))
  OR (COALESCE("classGroup" = 'ARQUEIRO' AND "subclass" IN ('ATIRADOR', 'CACADOR'), false))
  OR (COALESCE("classGroup" = 'FEITICEIRO' AND "subclass" IN ('WARLOCK', 'CONJURADOR'), false))
);
