import "server-only";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/marketplace-errors";
import type { TelegramViewer } from "@/lib/telegram/access";
import { canSeeCategory, type DbAccountCategory } from "@/lib/telegram/accounts";
import { adminSellerKey, commissionOf, paymentNet, sellerGroup, staffSellerKey, summarizePayments, UNKNOWN_SELLER } from "@/lib/telegram/payment-math";
import { readProfile } from "@/lib/telegram/profile";

export { summarizePayments } from "@/lib/telegram/payment-math";

/**
 * ደንበኞች በቴሌግራም የላኩት የክፍያ ደረሰኝ፦ ሰራተኛው ወይም አድሚኑ ፎቶውንና የሰውየውን ዝርዝር አይቶ ብሩ መግባቱን ያረጋግጣል፣
 * ትርፉንና የሸጠውን ሰው ያስገባል። የሽያጩ (SALES) ክፍያዎች በሽያጭ ዳሽቦርዱ፣ የትምህርት ቤቱ (SCHOOL) በትምህርት ቤቱ ዳሽቦርድ ይደመራሉ።
 * ሰራተኞች ማስገባትና ተመላሽ መጠየቅ ብቻ ይችላሉ፤ መሰረዝ፣ ማስተካከል፣ "አልገባም" ማለትና ተመላሽ ማጽደቅ የአድሚኑ ነው።
 */

const DAY = 24 * 60 * 60 * 1000;
/** ያልታዩ ደረሰኞች የቀን ማጣሪያው ምንም ይሁን ምን ለ60 ቀናት ይታያሉ (እንዳይረሱ)። */
const TO_CHECK_DAYS = 60;
/** ደንበኛው ከጻፈ ከዚህ በላይ መልስ ያላገኘ ቻት "መልስ የሚጠብቅ" ይባላል። */
const WAITING_AFTER_MS = 60 * 60 * 1000;

export type PaymentRange = { from: Date; to: Date };

// ---- ፈቃዶች

/** ደረሰኝ ማየት፣ ክፍያ ማስገባትና ተመላሽ መጠየቅ፦ የዚያን አካውንት (የሽያጭ/የትምህርት ቤት) ቻቶች የሚያይ ሁሉ። */
export function canRecordPayments(viewer: TelegramViewer, category: DbAccountCategory): boolean {
  return viewer.can.chats && canSeeCategory(viewer.can, category);
}

/** መሰረዝ (መቀልበስ)፣ ማስተካከል፣ "አልገባም" ማለትና ተመላሽ ማጽደቅ፦ አድሚን ብቻ። */
export function canManagePayments(viewer: TelegramViewer): boolean {
  return viewer.isAdmin;
}

/** የሁሉንም ሻጮች ሽያጭ፣ ትርፍና ኮሚሽን ማየት፦ አድሚን ወይም ትርፍ ማየት የተፈቀደለት። ሌሎች የራሳቸውን ብቻ ያያሉ። */
export function seesAllSellers(viewer: TelegramViewer): boolean {
  return viewer.isAdmin || viewer.can.profit;
}

export function viewerSellerKey(viewer: TelegramViewer): string {
  return viewer.staffId ? staffSellerKey(viewer.staffId) : adminSellerKey(viewer.userId);
}

function assertCanRecord(viewer: TelegramViewer, category: DbAccountCategory) {
  if (!canRecordPayments(viewer, category)) throw new DomainError("You don't have permission to do this.");
}

function assertManager(viewer: TelegramViewer) {
  if (!canManagePayments(viewer)) throw new DomainError("Only the admin can do this.");
}

// ---- ሻጮች (ኮሚሽኑ የሚቆጠርላቸው)

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

/** የሚመረጡ ሻጮች፦ ንቁ ሰራተኞች እና አድሚኖች። */
export async function listSellers() {
  const emails = adminEmails();
  const [staff, admins] = await Promise.all([
    db.telegramStaff.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
    emails.length ? db.user.findMany({ where: { email: { in: emails, mode: "insensitive" } }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }) : [],
  ]);
  return [...admins.map((user) => ({ key: adminSellerKey(user.id), name: user.name })), ...staff.map((member) => ({ key: staffSellerKey(member.id), name: member.name }))];
}

export type Seller = Awaited<ReturnType<typeof listSellers>>[number];

async function resolveSeller(key: string): Promise<{ key: string; name: string }> {
  const seller = (await listSellers()).find((item) => item.key === key);
  if (!seller) throw new DomainError("Choose who sold it.");
  return seller;
}

// ---- ቻቱን ያመጣው ሰው (ለግምቱ)

type CreditRow = { id: string; owner: string | null; topStaff: string | null; topUser: string | null };

/** ቻቱ ለማን ይቆጠራል፦ የተመደበለት ሰራተኛ፣ ካልሆነ ብዙ የመለሰው ሰራተኛ፣ ካልሆነ ከዌብሳይቱ ብዙ የመለሰው አድሚን። */
async function creditChats(chatIds: string[]): Promise<Map<string, string>> {
  if (chatIds.length === 0) return new Map();
  const rows = await db.$queryRaw<CreditRow[]>`
    SELECT c.id, c."ownerStaffId" AS owner,
      (SELECT m."staffId" FROM telegram_message m
        WHERE m."chatId" = c.id AND m.direction = 'OUT' AND m."staffId" IS NOT NULL AND m."broadcastId" IS NULL
        GROUP BY m."staffId" ORDER BY COUNT(*) DESC LIMIT 1) AS "topStaff",
      (SELECT m."sentByUserId" FROM telegram_message m
        WHERE m."chatId" = c.id AND m.direction = 'OUT' AND m."sentByUserId" IS NOT NULL AND m."staffId" IS NULL AND m."broadcastId" IS NULL
        GROUP BY m."sentByUserId" ORDER BY COUNT(*) DESC LIMIT 1) AS "topUser"
    FROM telegram_chat c WHERE c.id = ANY(${chatIds})`;
  return new Map(
    rows.map((row) => [row.id, row.owner ? staffSellerKey(row.owner) : row.topStaff ? staffSellerKey(row.topStaff) : row.topUser ? adminSellerKey(row.topUser) : UNKNOWN_SELLER])
  );
}

// ---- የሚታዩ ደረሰኞች

const inCategory = (category: DbAccountCategory) => ({ connection: { category } });

async function getPaymentsToCheck(category: DbAccountCategory, now: Date) {
  const rows = await db.telegramReceipt.findMany({
    where: {
      isReceipt: true,
      message: { direction: "IN", sentAt: { gte: new Date(now.getTime() - TO_CHECK_DAYS * DAY) }, payment: { is: null }, chat: inCategory(category) },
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
              ownerStaffId: true,
              deals: { orderBy: { dealAt: "desc" }, take: 3, select: { item: true, amountEtb: true, customerName: true, customerPhone: true } },
            },
          },
        },
      },
    },
  });

  // ተመሳሳይ የግብይት ቁጥር ቀደም ብሎ ከጸደቀ ደረሰኝ ጋር ካለ (አንድ ደረሰኝ ሁለቴ እንዳይቆጠር) ምልክት ይደረጋል።
  const ids = [...new Set(rows.map((row) => row.transactionId).filter((value): value is string => Boolean(value)))];
  const used = ids.length
    ? await db.telegramReceipt.findMany({ where: { transactionId: { in: ids }, message: { payment: { status: "APPROVED" } } }, select: { transactionId: true } })
    : [];
  const usedIds = new Set(used.map((row) => row.transactionId));

  return rows.map((row) => {
    const { chat } = row.message;
    const profile = readProfile(chat.profile);
    const deal = chat.deals[0];
    const phones = [...new Set([...chat.deals.map((item) => item.customerPhone).filter((value): value is string => Boolean(value)), ...profile.phones])];
    return {
      messageId: row.message.id,
      sentAt: row.message.sentAt,
      caption: row.message.text,
      isImage: row.message.mediaType === "photo" || Boolean(row.message.mimeType?.startsWith("image/")),
      chat: { id: chat.id, name: chat.name, username: chat.username },
      ownerSellerKey: chat.ownerStaffId ? staffSellerKey(chat.ownerStaffId) : null,
      customerName: chat.deals.find((item) => item.customerName)?.customerName ?? null,
      phones,
      emails: profile.emails,
      accounts: [...profile.forSale, ...profile.accounts].map((account) => `${account.platform}: ${account.value}`),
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

// ---- የተወሰነባቸው ክፍያዎች

const paymentSelect = {
  id: true,
  status: true,
  amountEtb: true,
  profitEtb: true,
  refundedEtb: true,
  item: true,
  note: true,
  sellerKey: true,
  sellerName: true,
  paidAt: true,
  decidedById: true,
  decidedByName: true,
  decidedAt: true,
  message: { select: { id: true, mediaType: true, mimeType: true, chat: { select: { id: true, name: true } } } },
  refunds: { orderBy: { createdAt: "desc" }, select: { id: true, amountEtb: true, reason: true, status: true, requestedByName: true, decidedByName: true, createdAt: true } },
} as const;

/** የጸደቁ (ብሩ የገባ) ወይም "አልገባም" የተባሉ ክፍያዎች፣ በተከፈለበት ቀን። */
export async function getDecidedPayments(category: DbAccountCategory, range: PaymentRange, status: "APPROVED" | "REJECTED" = "APPROVED") {
  return db.telegramPayment.findMany({
    where: { status, paidAt: { gte: range.from, lt: range.to }, message: { chat: inCategory(category) } },
    orderBy: { paidAt: "desc" },
    take: 300,
    select: paymentSelect,
  });
}

export type DecidedPayment = Awaited<ReturnType<typeof getDecidedPayments>>[number];

async function getPendingRefunds(category: DbAccountCategory) {
  return db.telegramRefund.findMany({
    where: { status: "PENDING", payment: { message: { chat: inCategory(category) } } },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      amountEtb: true,
      reason: true,
      requestedById: true,
      requestedByName: true,
      createdAt: true,
      payment: { select: { id: true, amountEtb: true, refundedEtb: true, item: true, sellerName: true, message: { select: { id: true, chat: { select: { id: true, name: true } } } } } },
    },
  });
}

export type PendingRefund = Awaited<ReturnType<typeof getPendingRefunds>>[number];

// ---- በሻጭ፦ ትክክለኛው 2% (ከጸደቁ ክፍያዎች)፣ ግምቱ (AI ካገኛቸው ሽያጮች)፣ እንቅስቃሴና የሚስተካከለው

type ReplyRow = { key: string; messages: number; chats: number };
type WaitingRow = { key: string; chats: number };

async function getSellerAnalytics(category: DbAccountCategory, range: PaymentRange, approved: DecidedPayment[], sellers: Seller[], now: Date) {
  const waitingSince = new Date(now.getTime() - 7 * DAY);
  const waitingBefore = new Date(now.getTime() - WAITING_AFTER_MS);
  const [deals, replies, waiting] = await Promise.all([
    db.telegramDeal.findMany({
      where: { dealAt: { gte: range.from, lt: range.to }, status: { in: ["PAID", "DELIVERED"] }, paidToCompany: { not: false }, amountEtb: { gt: 0 }, chat: inCategory(category) },
      select: { chatId: true, amountEtb: true },
    }),
    db.$queryRaw<ReplyRow[]>`
      SELECT CASE WHEN m."staffId" IS NOT NULL THEN 'staff:' || m."staffId"
                  WHEN m."sentByUserId" IS NOT NULL THEN 'admin:' || m."sentByUserId"
                  ELSE ${UNKNOWN_SELLER} END AS key,
        COUNT(*)::int AS messages, COUNT(DISTINCT m."chatId")::int AS chats
      FROM telegram_message m
      JOIN telegram_chat c ON c.id = m."chatId"
      JOIN telegram_connection k ON k.id = c."connectionId"
      WHERE k.category::text = ${category} AND m.direction = 'OUT' AND m."broadcastId" IS NULL AND m."sentAt" >= ${range.from} AND m."sentAt" < ${range.to}
      GROUP BY 1`,
    db.$queryRaw<WaitingRow[]>`
      SELECT COALESCE('staff:' || c."ownerStaffId", ${UNKNOWN_SELLER}) AS key, COUNT(*)::int AS chats
      FROM telegram_chat c
      JOIN telegram_connection k ON k.id = c."connectionId"
      WHERE k.category::text = ${category} AND c."lastDirection" = 'IN' AND c."lastInboundAt" >= ${waitingSince} AND c."lastInboundAt" < ${waitingBefore}
      GROUP BY 1`,
  ]);

  const exact = summarizePayments(approved);
  // ግምቱ፦ AI ያገኘው የሽያጭ ብር × የጸደቁት ክፍያዎች አማካይ የትርፍ ድርሻ (ገና የጸደቀ ከሌለ ትርፉ አይገመትም)።
  const margin = exact.received > 0 ? exact.profit / exact.received : null;
  const credit = await creditChats([...new Set(deals.map((deal) => deal.chatId))]);

  type Row = {
    key: string;
    name: string | null;
    payments: number;
    received: number;
    refunded: number;
    profit: number;
    commission: number;
    approxSales: number;
    approxEtb: number;
    approxCommission: number | null;
    replies: number;
    chats: number;
    waiting: number;
  };
  const names = new Map(sellers.map((seller) => [seller.key, seller.name]));
  // ከዌብሳይቱ የመለሱ ነገር ግን በሻጮች ዝርዝር የሌሉ ሰዎች (ለምሳሌ የቀድሞ አድሚን) ስማቸው ይፈለጋል።
  const missing = replies.map((reply) => reply.key).filter((key) => key.startsWith("admin:") && !names.has(key));
  if (missing.length) {
    const users = await db.user.findMany({ where: { id: { in: missing.map((key) => key.slice(6)) } }, select: { id: true, name: true } });
    for (const user of users) names.set(adminSellerKey(user.id), user.name);
  }
  const rows = new Map<string, Row>();
  const row = (key: string, name?: string) => {
    let value = rows.get(key);
    if (!value) {
      value = { key, name: names.get(key) ?? name ?? null, payments: 0, received: 0, refunded: 0, profit: 0, commission: 0, approxSales: 0, approxEtb: 0, approxCommission: null, replies: 0, chats: 0, waiting: 0 };
      rows.set(key, value);
    }
    return value;
  };

  for (const payment of approved) {
    const item = row(sellerGroup(payment), payment.sellerName || undefined);
    const net = paymentNet(payment);
    item.payments += 1;
    item.received += net.received;
    item.refunded += net.refunded;
    item.profit += net.profit;
    item.commission += net.commission;
  }
  for (const deal of deals) {
    const item = row(credit.get(deal.chatId) ?? UNKNOWN_SELLER);
    item.approxSales += 1;
    item.approxEtb += deal.amountEtb ?? 0;
  }
  for (const reply of replies) {
    const item = row(reply.key);
    item.replies += reply.messages;
    item.chats += reply.chats;
  }
  for (const entry of waiting) row(entry.key).waiting += entry.chats;
  for (const item of rows.values()) item.approxCommission = margin === null ? null : commissionOf(Math.round(item.approxEtb * margin));

  const order = new Map(sellers.map((seller, index) => [seller.key, index]));
  const list = [...rows.values()].sort((a, b) => (order.get(a.key) ?? 1000) - (order.get(b.key) ?? 1000) || b.profit - a.profit);
  const totalReplies = replies.reduce((sum, reply) => sum + reply.messages, 0);
  const unknownReplies = replies.find((reply) => reply.key === UNKNOWN_SELLER)?.messages ?? 0;
  return {
    rows: list,
    margin,
    totalReplies,
    unknownReplies,
    waitingChats: waiting.reduce((sum, entry) => sum + entry.chats, 0),
  };
}

export type SellerRow = Awaited<ReturnType<typeof getSellerAnalytics>>["rows"][number];

/** የክፍያዎቹ ፓነል የሚያስፈልገው ሁሉ (በሽያጭ ገጹና በትምህርት ቤቱ ዳሽቦርድ)። ሰራተኛው ሁሉንም ማየት ካልቻለ የራሱ ብቻ ይመለሳል። */
export async function getPaymentsPanel(viewer: TelegramViewer, category: DbAccountCategory, range: PaymentRange, now = new Date()) {
  const all = seesAllSellers(viewer);
  const manager = canManagePayments(viewer);
  const mine = viewerSellerKey(viewer);
  const [toCheck, approved, rejected, refunds, sellers] = await Promise.all([
    getPaymentsToCheck(category, now),
    getDecidedPayments(category, range),
    manager ? getDecidedPayments(category, range, "REJECTED") : [],
    getPendingRefunds(category),
    listSellers(),
  ]);
  const analytics = await getSellerAnalytics(category, range, approved, sellers, now);
  const ownPayment = (payment: DecidedPayment) => payment.sellerKey === mine || payment.decidedById === viewer.userId;
  const visible = all ? approved : approved.filter(ownPayment);
  return {
    all,
    manager,
    mine,
    sellers,
    toCheck,
    approved: visible,
    totals: summarizePayments(visible),
    rejected,
    refunds: manager ? refunds : refunds.filter((refund) => refund.requestedById === viewer.userId),
    analytics: { ...analytics, rows: all ? analytics.rows : analytics.rows.filter((item) => item.key === mine) },
  };
}

export type PaymentsPanelData = Awaited<ReturnType<typeof getPaymentsPanel>>;

/** የሽያጭ ገጹ ትርፍ ካርድ እና "ቻናሎችና ትርፍ" ገጽ፦ የጸደቁ ክፍያዎች ድምር (ተመላሹ ተቀንሶ)። */
export async function getPaymentTotals(category: DbAccountCategory, range: PaymentRange) {
  return summarizePayments(await getDecidedPayments(category, range));
}

// ---- ለውጦች

export type PaymentDecision = { approve: boolean; amountEtb: number; profitEtb: number; item: string; note: string; sellerKey: string };

async function loadReceiptMessage(messageId: string) {
  const message = await db.telegramMessage.findUnique({
    where: { id: messageId },
    select: { id: true, sentAt: true, receipt: { select: { isReceipt: true } }, chat: { select: { connection: { select: { category: true } } } } },
  });
  if (!message?.receipt) throw new DomainError("This payment was already checked.");
  return { ...message, category: message.chat.connection.category };
}

function checkAmounts(amountEtb: number, profitEtb: number) {
  if (amountEtb <= 0) throw new DomainError("Enter the amount that came in.");
  if (profitEtb > amountEtb) throw new DomainError("The profit can't be more than the money that came in.");
}

/** ብሩ ገብቷል (ከትርፉና ከሻጩ ጋር) ወይም አልገባም ("አልገባም" አድሚን ብቻ)። */
export async function decidePayment(viewer: TelegramViewer, messageId: string, decision: PaymentDecision) {
  const message = await loadReceiptMessage(messageId);
  assertCanRecord(viewer, message.category);
  if (!decision.approve) assertManager(viewer);
  if (decision.approve) checkAmounts(decision.amountEtb, decision.profitEtb);
  const seller = decision.approve ? await resolveSeller(decision.sellerKey) : { key: "", name: "" };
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
      sellerKey: seller.key,
      sellerName: seller.name,
      paidAt: message.sentAt,
      decidedById: viewer.userId,
      decidedByName: viewer.name,
    },
  });
}

/** መጠኑን፣ ትርፉን ወይም ሻጩን ማስተካከል (አድሚን ብቻ)። */
export async function updatePayment(viewer: TelegramViewer, messageId: string, input: Omit<PaymentDecision, "approve">) {
  assertManager(viewer);
  checkAmounts(input.amountEtb, input.profitEtb);
  const seller = await resolveSeller(input.sellerKey);
  const result = await db.telegramPayment.updateMany({
    where: { messageId, status: "APPROVED" },
    data: { amountEtb: input.amountEtb, profitEtb: input.profitEtb, item: input.item, note: input.note, sellerKey: seller.key, sellerName: seller.name },
  });
  if (result.count === 0) throw new DomainError("This payment was already checked.");
}

/** ውሳኔውን መቀልበስ (አድሚን ብቻ)፦ ደረሰኙ ወደ "የሚታዩ ክፍያዎች" ይመለሳል፣ ትርፉና ተመላሾቹም ከድምሩ ይወጣሉ። */
export async function undoPayment(viewer: TelegramViewer, messageId: string) {
  assertManager(viewer);
  await db.telegramPayment.deleteMany({ where: { messageId } });
}

/** ተመላሽ፦ ሰራተኛው ሲጠይቅ አድሚኑ እስኪያጸድቅ ይጠብቃል፤ አድሚኑ ራሱ ሲያስገባ ወዲያው ይጸድቃል። */
export async function requestRefund(viewer: TelegramViewer, paymentId: string, amountEtb: number, reason: string) {
  const payment = await db.telegramPayment.findUnique({
    where: { id: paymentId },
    select: { status: true, amountEtb: true, refundedEtb: true, message: { select: { chat: { select: { connection: { select: { category: true } } } } } } },
  });
  if (!payment || payment.status !== "APPROVED") throw new DomainError("This payment was already checked.");
  assertCanRecord(viewer, payment.message.chat.connection.category);
  if (amountEtb <= 0 || amountEtb > payment.amountEtb - payment.refundedEtb) throw new DomainError("The refund can't be more than what is left of the payment.");
  const approveNow = canManagePayments(viewer);
  await db.$transaction(async (tx) => {
    await tx.telegramRefund.create({
      data: {
        paymentId,
        amountEtb,
        reason,
        status: approveNow ? "APPROVED" : "PENDING",
        requestedById: viewer.userId,
        requestedByName: viewer.name,
        ...(approveNow ? { decidedByName: viewer.name, decidedAt: new Date() } : {}),
      },
    });
    if (approveNow) await tx.telegramPayment.update({ where: { id: paymentId }, data: { refundedEtb: { increment: amountEtb } } });
  });
}

/** የተጠየቀ ተመላሽን ማጽደቅ ወይም አለመቀበል (አድሚን ብቻ)። */
export async function decideRefund(viewer: TelegramViewer, refundId: string, approve: boolean) {
  assertManager(viewer);
  await db.$transaction(async (tx) => {
    const refund = await tx.telegramRefund.findUnique({ where: { id: refundId }, select: { status: true, amountEtb: true, paymentId: true, payment: { select: { amountEtb: true, refundedEtb: true } } } });
    if (!refund || refund.status !== "PENDING") throw new DomainError("This refund was already decided.");
    if (approve && refund.amountEtb > refund.payment.amountEtb - refund.payment.refundedEtb) throw new DomainError("The refund can't be more than what is left of the payment.");
    const changed = await tx.telegramRefund.updateMany({
      where: { id: refundId, status: "PENDING" },
      data: { status: approve ? "APPROVED" : "REJECTED", decidedByName: viewer.name, decidedAt: new Date() },
    });
    if (changed.count === 0) throw new DomainError("This refund was already decided.");
    if (approve) await tx.telegramPayment.update({ where: { id: refund.paymentId }, data: { refundedEtb: { increment: refund.amountEtb } } });
  });
}
