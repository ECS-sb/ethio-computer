-- CreateEnum
CREATE TYPE "TelegramPaymentStatus" AS ENUM ('APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "telegram_payment" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "status" "TelegramPaymentStatus" NOT NULL,
    "amountEtb" INTEGER NOT NULL DEFAULT 0,
    "profitEtb" INTEGER NOT NULL DEFAULT 0,
    "item" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "paidAt" TIMESTAMP(3) NOT NULL,
    "decidedById" TEXT,
    "decidedByName" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "telegram_payment_messageId_key" ON "telegram_payment"("messageId");

-- CreateIndex
CREATE INDEX "telegram_payment_paidAt_idx" ON "telegram_payment"("paidAt");

-- AddForeignKey
ALTER TABLE "telegram_payment" ADD CONSTRAINT "telegram_payment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "telegram_message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

