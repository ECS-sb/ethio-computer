import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { DbAccountCategory } from "@/lib/telegram/accounts";
import { aiEnabled, AI_MODEL } from "@/lib/telegram/ai";
import { countPending } from "@/lib/telegram/analyze";
import { summarizeChannels } from "@/lib/telegram/channels";
import { startOfTodayInAddis, summarizeDeals } from "@/lib/telegram/stats";

const DAY = 24 * 60 * 60 * 1000;

/** categories፦ ሰራተኛው ማየት የሚችላቸው የአካውንት ምድቦች (የትምህርት ቤቱ ምዝገባዎች ለሽያጭ ሰራተኛ አይታዩም)። */
/** range፦ የሽያጮቹ ዝርዝርና የቻናሎቹ ትርፍ የሚቆጠሩበት ጊዜ (ካልተሰጠ ባለፉት 30 ቀናት)። የ"ዛሬ" እና "7 ቀን" ቁጥሮች ሁልጊዜ ይቆጠራሉ። */
export async function getTelegramSales(categories: DbAccountCategory[], range?: { from: Date; to: Date }) {
  const now = Date.now();
  const today = startOfTodayInAddis();
  const weekAgo = new Date(now - 7 * DAY);
  const from = range?.from ?? new Date(now - 30 * DAY);
  const to = range?.to ?? new Date(now + DAY);
  const earliest = from < weekAgo ? from : weekAgo;
  const [all, pending, soldChannels] = await Promise.all([
    db.telegramDeal.findMany({
      where: { dealAt: { gte: earliest }, chat: { connection: { category: { in: categories } } } },
      orderBy: { dealAt: "desc" },
      take: 600,
      select: {
        id: true,
        kind: true,
        item: true,
        amountEtb: true,
        status: true,
        paidToCompany: true,
        customerName: true,
        customerPhone: true,
        note: true,
        dealAt: true,
        chat: { select: { id: true, name: true, username: true, connection: { select: { ownerName: true } } } },
      },
    }),
    countPending(),
    db.telegramChannel.findMany({
      where: { soldAt: { gte: from, lt: to } },
      select: { purchasePrice: true, paidToSellerEtb: true, salePrice: true, buyerPaidEtb: true, refundedEtb: true, saleStatus: true },
    }),
  ]);
  const deals = all.filter((deal) => deal.dealAt >= from && deal.dealAt < to);
  return {
    deals,
    channels: summarizeChannels(soldChannels),
    today: summarizeDeals(all.filter((deal) => deal.dealAt >= today)),
    week: summarizeDeals(all.filter((deal) => deal.dealAt >= weekAgo)),
    pending,
    aiEnabled: aiEnabled(),
    model: AI_MODEL,
  };
}

export const TELEGRAM_CHAT_PAGE = 300;

/** የአንድ ቻናል መዝገብ ከሻጩና ከገዢው ቻት ስሞች ጋር (በቻቱ ገጽ፣ በቻናሎች ዝርዝር እና በቻናሉ ገጽ)። */
export const channelSelect = {
  id: true,
  platform: true,
  title: true,
  link: true,
  purchasePrice: true,
  paidToSellerEtb: true,
  sourceStatus: true,
  salePrice: true,
  buyerPaidEtb: true,
  refundedEtb: true,
  saleStatus: true,
  soldAt: true,
  handoverStartedAt: true,
  deliveredAt: true,
  lastActivityAt: true,
  lockedFields: true,
  sellerChat: { select: { id: true, name: true } },
  buyerChat: { select: { id: true, name: true } },
} satisfies Prisma.TelegramChannelSelect;

export type ChannelRow = Prisma.TelegramChannelGetPayload<{ select: typeof channelSelect }>;

/** በእጅ ለማገናኘት፦ ገዢ የሌላቸው የሻጭ ቻናሎች እና ሻጭ የሌላቸው የገዢ ቻናሎች (ከዚህ ቻት ውጭ)። */
export async function getLinkCandidates(chatId: string) {
  const [sellerOnly, buyerOnly] = await Promise.all([
    db.telegramChannel.findMany({
      where: { buyerChatId: null, sellerChatId: { not: null }, NOT: { sellerChatId: chatId } },
      orderBy: { lastActivityAt: "desc" },
      take: 60,
      select: channelSelect,
    }),
    db.telegramChannel.findMany({
      where: { sellerChatId: null, buyerChatId: { not: null }, NOT: { buyerChatId: chatId } },
      orderBy: { lastActivityAt: "desc" },
      take: 60,
      select: channelSelect,
    }),
  ]);
  return { sellerOnly, buyerOnly };
}

export async function getTelegramChannel(id: string) {
  return db.telegramChannel.findUnique({ where: { id }, select: channelSelect });
}

/** የቻናሎች ዝርዝር፦ በተመረጠው ጊዜ ውስጥ የተሸጡ (ትርፉ የሚቆጠርባቸው) እና በዚያ ጊዜ እንቅስቃሴ የነበራቸው። */
export async function getTelegramChannels(since: Date) {
  return db.telegramChannel.findMany({
    where: { OR: [{ soldAt: { gte: since } }, { lastActivityAt: { gte: since } }] },
    orderBy: [{ lastActivityAt: "desc" }],
    take: 500,
    select: channelSelect,
  });
}

/**
 * የቻናሎች ገጽ (ርክክብና ትርፍ በአንድ)፦ በድርድር ላይ ያሉ (በተመረጠው ጊዜ እንቅስቃሴ የነበራቸው)፣ ርክክብ የሚጠበቁ (PAID፣ ሁሉም)፣
 * የተረከቡና የተመለሱ (በተመረጠው ጊዜ የከፈሉ)። ትርፉ የሚቆጠረው በተመረጠው ጊዜ ገዢው በከፈለባቸው ላይ ነው።
 */
export async function getChannelHandovers(range: { from: Date; to: Date }) {
  const [waiting, finished, open] = await Promise.all([
    db.telegramChannel.findMany({ where: { saleStatus: "PAID" }, orderBy: [{ soldAt: "asc" }], take: 300, select: channelSelect }),
    db.telegramChannel.findMany({
      where: { saleStatus: { in: ["DELIVERED", "REFUNDED"] }, OR: [{ soldAt: { gte: range.from, lt: range.to } }, { soldAt: null, lastActivityAt: { gte: range.from, lt: range.to } }] },
      orderBy: [{ soldAt: "desc" }],
      take: 300,
      select: channelSelect,
    }),
    db.telegramChannel.findMany({
      where: { lastActivityAt: { gte: range.from, lt: range.to }, OR: [{ saleStatus: null }, { saleStatus: { in: ["NEGOTIATING", "AGREED"] } }] },
      orderBy: [{ lastActivityAt: "desc" }],
      take: 300,
      select: channelSelect,
    }),
  ]);
  const inRange = (channel: { soldAt: Date | null }) => channel.soldAt !== null && channel.soldAt >= range.from && channel.soldAt < range.to;
  return {
    open,
    waiting,
    delivered: finished.filter((channel) => channel.saleStatus === "DELIVERED"),
    refunded: finished.filter((channel) => channel.saleStatus === "REFUNDED"),
    /** ትርፍ የሚቆጠርባቸው፦ በተመረጠው ጊዜ ገዢው የከፈለባቸው (ርክክብ የሚጠብቁትን ጨምሮ) */
    sold: [...waiting.filter(inRange), ...finished.filter(inRange)],
  };
}

export async function getTelegramChat(id: string) {
  const chat = await db.telegramChat.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      username: true,
      chatId: true,
      createdAt: true,
      lastInboundAt: true,
      aiSummary: true,
      analyzedAt: true,
      profile: true,
      tags: true,
      _count: { select: { messages: true } },
      connection: { select: { ownerName: true, ownerUsername: true, canReply: true, isEnabled: true, category: true } },
      suggestedReply: true,
      suggestedForMessageId: true,
      ownerStaffId: true,
      ownerManual: true,
      ownerStaff: { select: { name: true } },
      deals: {
        orderBy: { dealAt: "desc" },
        select: { id: true, kind: true, item: true, amountEtb: true, status: true, paidToCompany: true, note: true, dealAt: true },
      },
      channelsSold: { orderBy: { lastActivityAt: "desc" }, select: channelSelect },
      channelsBought: { orderBy: { lastActivityAt: "desc" }, select: channelSelect },
      alerts: {
        orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
        select: { id: true, type: true, severity: true, evidence: true, resolved: true, createdAt: true, messageId: true },
      },
    },
  });
  if (!chat) return null;
  const messages = await db.telegramMessage.findMany({
    where: { chatId: id },
    orderBy: [{ sentAt: "desc" }, { messageId: "desc" }],
    take: TELEGRAM_CHAT_PAGE,
    select: {
      id: true,
      direction: true,
      senderName: true,
      viaBot: true,
      text: true,
      mediaType: true,
      mimeType: true,
      mediaFile: { select: { width: true, height: true } },
      sentAt: true,
      editedAt: true,
      previousText: true,
      deletedAt: true,
      sentByName: true,
      relayedFromId: true,
      broadcastId: true,
      staffSource: true,
      staff: { select: { name: true } },
      receipt: {
        select: { isReceipt: true, provider: true, amountEtb: true, recipientName: true, recipientAccount: true, transactionId: true, toCompany: true },
      },
    },
  });
  const flagged = new Set(chat.alerts.filter((alert) => !alert.resolved && alert.messageId).map((alert) => alert.messageId));
  return {
    ...chat,
    // BigInt ወደ ብራውዘር (client component) ሊላክ ስለማይችል ጽሑፍ ይደረጋል።
    chatId: chat.chatId.toString(),
    messages: messages.reverse().map((message) => ({ ...message, flagged: flagged.has(message.id) })),
    truncated: messages.length === TELEGRAM_CHAT_PAGE,
    aiEnabled: aiEnabled(),
  };
}
