-- AlterEnum
ALTER TYPE "TelegramAccountCategory" ADD VALUE 'PERSONAL';

-- AlterTable
ALTER TABLE "telegram_connection" ADD COLUMN "label" TEXT;
