import "server-only";
import { db } from "@/lib/db";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const LOOKBACK_DAYS = 90;

/** "email.abalo@gmail.com" ያሉ ቅድመ ቃሎችን (ሰዎች "email." ብለው ሲጽፉ) ያጸዳል። */
function cleanEmail(raw: string): string {
  return raw.toLowerCase().replace(/^email\./, "").replace(/\.$/, "");
}

/**
 * ሻጩን በራሱ ማግኘት፦ ቻናሉን ስናስረክብ የአካውንቱን ኢሜይል ለገዢው እንልካለን፤ ያው ኢሜይል ቀድሞ ከሻጩ ቻት (ገቢ መልዕክት) ውስጥ መጥቷል።
 * ኢሜይሉ ከአንድ ቻት ብቻ ከመጣ ያ ቻት ሻጩ ነው። ከ"ለገዢው ላክ" የተላከ መልዕክትም ከየትኛው ቻት እንደመጣ ይነግረናል።
 * ብዙ ቻቶች ሲመሳሰሉ አይገምትም (ሰራተኛው በእጅ ያገናኛል)፤ የተገናኘን አይቀይርም።
 */
export async function autoLinkSellers(now = new Date()): Promise<number> {
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const channels = await db.telegramChannel.findMany({
    where: { sellerChatId: null, buyerChatId: { not: null }, saleStatus: { in: ["AGREED", "PAID", "DELIVERED"] }, lastActivityAt: { gte: since } },
    select: { id: true, platform: true, buyerChatId: true, lockedFields: true, key: true, link: true, title: true },
    take: 60,
  });
  let linked = 0;

  for (const channel of channels) {
    const buyerChatId = channel.buyerChatId!;
    const sent = await db.telegramMessage.findMany({
      where: { chatId: buyerChatId, direction: "OUT", sentAt: { gte: since }, OR: [{ text: { contains: "@" } }, { relayedFromId: { not: null } }] },
      select: { text: true, sentAt: true, relayedFromId: true },
      take: 200,
    });
    const votes = new Map<string, number>();
    const vote = (chatId: string, weight: number) => votes.set(chatId, (votes.get(chatId) ?? 0) + weight);

    const relayIds = sent.map((message) => message.relayedFromId).filter((value): value is string => Boolean(value));
    if (relayIds.length) {
      const sources = await db.telegramMessage.findMany({ where: { id: { in: relayIds }, chatId: { not: buyerChatId } }, select: { chatId: true } });
      for (const source of sources) vote(source.chatId, 3);
    }

    const emails = new Map<string, Date>();
    for (const message of sent) {
      for (const raw of message.text.match(EMAIL) ?? []) {
        const email = cleanEmail(raw);
        if (!emails.has(email) || message.sentAt > emails.get(email)!) emails.set(email, message.sentAt);
      }
    }
    for (const [email, lastSent] of emails) {
      const from = await db.telegramMessage.findMany({
        where: { direction: "IN", chatId: { not: buyerChatId }, chat: { connection: { category: { not: "PERSONAL" } } }, text: { contains: email, mode: "insensitive" }, sentAt: { gte: since, lte: lastSent } },
        select: { chatId: true },
        distinct: ["chatId"],
        take: 5,
      });
      // ብዙ ቻቶች ላይ የሚገኝ ኢሜይል (ለምሳሌ የድርጅቱ) ሻጩን አይለይም።
      if (from.length === 1) vote(from[0].chatId, 2);
    }

    const ranked = [...votes.entries()].sort((first, second) => second[1] - first[1]);
    if (ranked.length === 0 || (ranked.length > 1 && ranked[0][1] === ranked[1][1])) continue;
    const sellerChatId = ranked[0][0];

    // ሻጩ ቻት ላይ AI ያገኘው (ገዢ የሌለው) ቻናል ካለ ሁለቱ አንድ ይሆናሉ፤ ካልሆነ ሻጩ በቀጥታ ይገናኛል።
    const sellerSide = await db.telegramChannel.findFirst({
      where: { sellerChatId, buyerChatId: null },
      orderBy: { lastActivityAt: "desc" },
    });
    if (sellerSide) {
      await db.$transaction([
        db.telegramChannel.delete({ where: { id: sellerSide.id } }),
        db.telegramChannel.update({
          where: { id: channel.id },
          data: {
            sellerChatId,
            purchasePrice: sellerSide.purchasePrice,
            paidToSellerEtb: sellerSide.paidToSellerEtb,
            sourceStatus: sellerSide.sourceStatus,
            key: channel.key ?? sellerSide.key,
            link: channel.link ?? sellerSide.link,
            lockedFields: [...new Set([...channel.lockedFields, ...sellerSide.lockedFields, "linked", "autoLinked"])],
          },
        }),
      ]);
    } else {
      await db.telegramChannel.update({ where: { id: channel.id }, data: { sellerChatId, lockedFields: [...new Set([...channel.lockedFields, "linked", "autoLinked"])] } });
    }
    linked += 1;
  }
  return linked;
}
