-- CreateEnum
CREATE TYPE "TelegramRefundStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "telegram_payment" ADD COLUMN     "refundedEtb" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sellerKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sellerName" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "telegram_refund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amountEtb" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "status" "TelegramRefundStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT,
    "requestedByName" TEXT NOT NULL,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_refund_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "telegram_refund_paymentId_idx" ON "telegram_refund"("paymentId");

-- CreateIndex
CREATE INDEX "telegram_refund_status_idx" ON "telegram_refund"("status");

-- CreateIndex
CREATE INDEX "telegram_payment_sellerKey_idx" ON "telegram_payment"("sellerKey");

-- AddForeignKey
ALTER TABLE "telegram_refund" ADD CONSTRAINT "telegram_refund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "telegram_payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ያሉት ክፍያዎች፦ ሻጩ ገና ስላልተመረጠ ያጸደቀው ሰው ስም ይቀመጣል (አድሚኑ ማስተካከል ይችላል)
UPDATE "telegram_payment" SET "sellerName" = "decidedByName" WHERE "sellerName" = '';
