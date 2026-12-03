-- AlterTable
ALTER TABLE "VaultItem" ADD COLUMN "shareToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "VaultItem_shareToken_key" ON "VaultItem"("shareToken");
