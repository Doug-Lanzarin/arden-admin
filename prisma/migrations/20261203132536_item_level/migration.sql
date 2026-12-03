-- AlterTable
ALTER TABLE "VaultItem" ADD COLUMN     "level" INTEGER,
ADD COLUMN     "nameIsAuto" BOOLEAN NOT NULL DEFAULT false;

-- Integridade: level (quando informado) entre 1 e 60.
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_level_range" CHECK ("level" IS NULL OR ("level" >= 1 AND "level" <= 60));
