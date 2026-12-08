-- CreateTable
CREATE TABLE "LoanRequest" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "characterName" TEXT NOT NULL,
    "notes" TEXT,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "LoanRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LoanRequest_status_createdAt_idx" ON "LoanRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LoanRequest_itemId_idx" ON "LoanRequest"("itemId");

-- AddForeignKey
ALTER TABLE "LoanRequest" ADD CONSTRAINT "LoanRequest_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "VaultItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
