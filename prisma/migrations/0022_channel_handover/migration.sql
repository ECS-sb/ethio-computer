-- የቻናል ርክክብ፦ "በሂደት ላይ" የተባለበትና አካውንቱ ተረክቦ ያለቀበት ጊዜ
ALTER TABLE "telegram_channel" ADD COLUMN "handoverStartedAt" TIMESTAMP(3);
ALTER TABLE "telegram_channel" ADD COLUMN "deliveredAt" TIMESTAMP(3);
CREATE INDEX "telegram_channel_saleStatus_idx" ON "telegram_channel"("saleStatus");
