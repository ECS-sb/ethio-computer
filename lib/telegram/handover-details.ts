import "server-only";
import { db } from "@/lib/db";
import { loadCompanyProfile } from "@/lib/telegram/company";
import { detectSideDeal, normalizePhone } from "@/lib/telegram/detect";
import { readProfile } from "@/lib/telegram/profile";
import type { ChannelRow } from "@/lib/telegram/queries";

export type ReceiptShot = { messageId: string; isImage: boolean; amountEtb: number | null; provider: string | null; sentAt: Date; incoming: boolean };

export type PersonDetails = {
  username: string | null;
  phones: string[];
  emails: string[];
  banks: string[];
  links: string[];
  receipts: ReceiptShot[];
};

const MAX = 6;
const uniq = (values: string[]) => [...new Map(values.filter(Boolean).map((value) => [value.toLowerCase(), value])).values()].slice(0, MAX);

/**
 * የአይን ምልክቱ ዝርዝር፦ ለገዢው ስልክ፣ ኢሜይል እና የከፈለበት ደረሰኝ (ስክሪንሹት)፤ ለሻጩ ስልክ፣ የባንክ አካውንት፣ የቻናሉ ሊንክና
 * እኛ የከፈልነው ደረሰኝ። ስልክና የባንክ ቁጥሮች ሰውየው ከላካቸው መልዕክቶች ይወጣሉ፤ ደረሰኞቹ Claude ያነበባቸው ናቸው።
 */
export async function getHandoverDetails(channels: ChannelRow[]): Promise<Map<string, PersonDetails>> {
  const chatIds = [...new Set(channels.flatMap((channel) => [channel.buyerChat?.id, channel.sellerChat?.id]).filter((value): value is string => Boolean(value)))];
  const result = new Map<string, PersonDetails>();
  if (chatIds.length === 0) return result;

  const [chats, messages, receipts] = await Promise.all([
    db.telegramChat.findMany({ where: { id: { in: chatIds } }, select: { id: true, username: true, profile: true } }),
    db.telegramMessage.findMany({
      where: { chatId: { in: chatIds }, direction: "IN", text: { not: "" }, deletedAt: null },
      orderBy: { sentAt: "desc" },
      take: 6000,
      select: { chatId: true, text: true },
    }),
    db.telegramReceipt.findMany({
      where: { isReceipt: true, message: { chatId: { in: chatIds } } },
      orderBy: { message: { sentAt: "desc" } },
      take: 400,
      select: { amountEtb: true, provider: true, message: { select: { id: true, chatId: true, sentAt: true, direction: true, mediaType: true, mimeType: true } } },
    }),
  ]);

  // የድርጅቱ ስልኮች፣ ሂሳቦችና የቴሌግራም አካውንቶች (ደንበኞች መልሰው ሲጠቅሷቸው) በደንበኛው ዝርዝር ውስጥ አይገቡም።
  const { allow } = loadCompanyProfile();
  const companyHandles = [...allow.usernames, "ethiocomputer"].map((name) => name.toLowerCase());
  const notCompanyPhone = (phone: string) => !allow.phones.has(normalizePhone(phone) ?? phone);
  const notCompanyLink = (link: string) => !companyHandles.some((handle) => link.toLowerCase().includes(handle));
  for (const chat of chats) {
    const profile = readProfile(chat.profile);
    const phones = profile.phones.filter(notCompanyPhone);
    const banks: string[] = [];
    for (const message of messages) {
      if (message.chatId !== chat.id) continue;
      for (const finding of detectSideDeal(message.text, allow)) {
        if (finding.type === "PHONE_NUMBER") phones.push(finding.evidence);
        if (finding.type === "BANK_ACCOUNT") banks.push(finding.evidence);
      }
    }
    result.set(chat.id, {
      username: chat.username,
      phones: uniq(phones),
      emails: uniq(profile.emails),
      banks: uniq(banks),
      links: uniq([...profile.forSale, ...profile.accounts].map((account) => `${account.platform}: ${account.value}`).filter(notCompanyLink)),
      receipts: receipts
        .filter((receipt) => receipt.message.chatId === chat.id)
        .slice(0, 4)
        .map((receipt) => ({
          messageId: receipt.message.id,
          isImage: receipt.message.mediaType === "photo" || Boolean(receipt.message.mimeType?.startsWith("image/")),
          amountEtb: receipt.amountEtb === null ? null : Math.round(receipt.amountEtb),
          provider: receipt.provider,
          sentAt: receipt.message.sentAt,
          incoming: receipt.message.direction === "IN",
        })),
    });
  }
  return result;
}
