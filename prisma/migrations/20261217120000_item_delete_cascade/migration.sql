-- Permite excluir um item do baú que tenha histórico: as movimentações dele são removidas junto.
ALTER TABLE "VaultTransaction" DROP CONSTRAINT "VaultTransaction_itemId_fkey";
ALTER TABLE "VaultTransaction" ADD CONSTRAINT "VaultTransaction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "VaultItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
