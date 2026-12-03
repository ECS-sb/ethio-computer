import "server-only";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/marketplace-errors";
import type { TelegramViewer } from "@/lib/telegram/access";
import { allowedCategories, canSeeCategory, toDbCategory } from "@/lib/telegram/accounts";
import { readProfile } from "@/lib/telegram/profile";

/**
 * ደንበኞች በቴሌግራም የላኩት የክፍያ ደረሰኝ፦ አድሚኑ ፎቶውንና የሰውየውን ዝርዝር አይቶ ብሩ መግባቱን ያረጋግጣል፣ ትርፉን ያስገባል።
 * የጸደቀው ትርፍ በ"ቻናሎችና ትርፍ" ገጽ ላይ ከቻናሎቹ ትርፍ ጋር ይደመራል።
 */

function categoriesOf(viewer: TelegramViewer) {
  return allowedCategories(viewer.can).map(toDbCategory);
}

/** ገና ያልተወሰነባቸው ደረሰኞች (ደንበኛው የላካቸው፣ AI ደረሰኝ ነው ያላቸው)፣ አዲሱ ከላይ። */
export async function getPaymentsToCheck(viewer: TelegramViewer, since: Date) {
  const rows = await db.telegramReceipt.findMany({
    where: {
      isReceipt: true,
      message: { direction: "IN", sentAt: { gte: since }, payment: { is: null }, chat: { connection: { category: { in: categoriesOf(viewer) } } } },
    },
    orderBy: { message: { sentAt: "desc" } },
    take: 100,
    select: {
      provider: true,
      amountEtb: true,
      recipientName: true,
      recipientAccount: true,
      payerName: true,
      transactionId: true,
      paidAt: true,
      toCompany: true,
      message: {
        select: {
          id: true,
          sentAt: true,
          mediaType: true,
          mimeType: true,
          text: true,
          chat: {
            select: {
              id: true,
              name: true,
              username: true,
              profile: true,
              deals: { orderBy: { dealAt: "desc" }, take: 3, select: { id: true, item: true, amountEtb: true, customerName: true, customerPhone: true } },
            },
          },
        },
      },
    },
  });

  // ተመሳሳይ የግብይት ቁጥር ቀደም ብሎ ከጸደቀ ደረሰኝ ጋር ካለ (አንድ ደረሰኝ ሁለቴ እንዳይቆጠር) ምልክት ይደረጋል።
  const ids = [...new Set(rows.map((row) => row.transactionId).filter((value): value is string => Boolean(value)))];
  const used = ids.length
    ? await db.telegramReceipt.findMany({
        where: { transactionId: { in: ids }, message: { payment: { status: "APPROVED" } } },
        select: { transactionId: true },
      })
    : [];
  const usedIds = new Set(used.map((row) => row.transactionId));

  return rows.map((row) => {
    const profile = readProfile(row.message.chat.profile);
    const deal = row.message.chat.deals[0];
    const phones = [...new Set([...row.message.chat.deals.map((item) => item.customerPhone).filter((value): value is string => Boolean(value)), ...profile.phones])];
    return {
      messageId: row.message.id,
      sentAt: row.message.sentAt,
      caption: row.message.text,
      isImage: row.message.mediaType === "photo" || Boolean(row.message.mimeType?.startsWith("image/")),
      chat: { id: row.message.chat.id, name: row.message.chat.name, username: row.message.chat.username },
      customerName: row.message.chat.deals.find((item) => item.customerName)?.customerName ?? null,
      phones,
      emails: profile.emails,
      item: deal?.item ?? "",
      dealAmountEtb: deal?.amountEtb ?? null,
      receipt: {
        provider: row.provider,
        amountEtb: row.amountEtb === null ? null : Math.round(row.amountEtb),
        recipientName: row.recipientName,
        recipientAccount: row.recipientAccount,
        payerName: row.payerName,
        transactionId: row.transactionId,
        paidAt: row.paidAt,
        toCompany: row.toCompany,
      },
      duplicate: Boolean(row.transactionId && usedIds.has(row.transactionId)),
    };
  });
}

export type PaymentToCheck = Awaited<ReturnType<typeof getPaymentsToCheck>>[number];

/** የጸደቁ (ብሩ የገባ) ወይም "አልገባም" የተባሉ ክፍያዎች፣ በተከፈለበት ቀን። */
export async function getApprovedPayments(viewer: TelegramViewer, since: Date, status: "APPROVED" | "REJECTED" = "APPROVED") {
  return db.telegramPayment.findMany({
    where: { status, paidAt: { gte: since }, message: { chat: { connection: { category: { in: categoriesOf(viewer) } } } } },
    orderBy: { paidAt: "desc" },
    take: 300,
    select: {
      id: true,
      amountEtb: true,
      profitEtb: true,
      item: true,
      note: true,
      paidAt: true,
      decidedByName: true,
      decidedAt: true,
      message: { select: { id: true, chat: { select: { id: true, name: true } } } },
    },
  });
}

export type ApprovedPayment = Awaited<ReturnType<typeof getApprovedPayments>>[number];

export function summarizePayments(payments: { amountEtb: number; profitEtb: number }[]) {
  return payments.reduce((totals, payment) => ({ count: totals.count + 1, received: totals.received + payment.amountEtb, profit: totals.profit + payment.profitEtb }), {
    count: 0,
    received: 0,
    profit: 0,
  });
}

export type PaymentDecision = { approve: boolean; amountEtb: number; profitEtb: number; item: string; note: string };

async function loadReceiptMessage(viewer: TelegramViewer, messageId: string) {
  const message = await db.telegramMessage.findUnique({
    where: { id: messageId },
    select: { id: true, sentAt: true, direction: true, receipt: { select: { isReceipt: true } }, chat: { select: { connection: { select: { category: true } } } } },
  });
  if (!message || !canSeeCategory(viewer.can, message.chat.connection.category)) throw new DomainError("You don't have permission to do this.");
  return message;
}

/** ብሩ ገብቷል (ከትርፉ ጋር) ወይም አልገባም። አንዴ የተወሰነበት ደረሰኝ "ቀልብስ" ካልተባለ እንደገና አይወሰንበትም። */
export async function decidePayment(viewer: TelegramViewer, messageId: string, decision: PaymentDecision) {
  const message = await loadReceiptMessage(viewer, messageId);
  if (decision.approve && decision.amountEtb <= 0) throw new DomainError("Enter the amount that came in.");
  if (decision.profitEtb > decision.amountEtb) throw new DomainError("The profit can't be more than the money that came in.");
  const existing = await db.telegramPayment.findUnique({ where: { messageId }, select: { id: true } });
  if (existing) throw new DomainError("This payment was already checked.");
  await db.telegramPayment.create({
    data: {
      messageId: message.id,
      status: decision.approve ? "APPROVED" : "REJECTED",
      amountEtb: decision.approve ? decision.amountEtb : 0,
      profitEtb: decision.approve ? decision.profitEtb : 0,
      item: decision.item,
      note: decision.note,
      paidAt: message.sentAt,
      decidedById: viewer.userId,
      decidedByName: viewer.name,
    },
  });
}

/** ትርፉን ወይም መጠኑን ማስተካከል (ለተጸደቀ ክፍያ)። */
export async function updatePayment(viewer: TelegramViewer, messageId: string, input: { amountEtb: number; profitEtb: number; item: string; note: string }) {
  await loadReceiptMessage(viewer, messageId);
  if (input.amountEtb <= 0) throw new DomainError("Enter the amount that came in.");
  if (input.profitEtb > input.amountEtb) throw new DomainError("The profit can't be more than the money that came in.");
  const result = await db.telegramPayment.updateMany({ where: { messageId, status: "APPROVED" }, data: input });
  if (result.count === 0) throw new DomainError("This payment was already checked.");
}

/** ውሳኔውን መቀልበስ፦ ደረሰኙ ወደ "የሚታዩ ክፍያዎች" ይመለሳል፣ ትርፉም ከድምሩ ይወጣል። */
export async function undoPayment(viewer: TelegramViewer, messageId: string) {
  await loadReceiptMessage(viewer, messageId);
  await db.telegramPayment.deleteMany({ where: { messageId } });
}
