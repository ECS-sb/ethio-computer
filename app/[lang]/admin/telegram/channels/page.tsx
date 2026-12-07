import { redirect } from "next/navigation";
import { localePath } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";

/** "ቻናሎችና ትርፍ" ወደ "የቻናል ርክክብ" ገጽ ተዋህዷል፤ የቆዩ ሊንኮች ወደዚያ ይሄዳሉ። */
export default async function AdminTelegramChannelsPage() {
  redirect(localePath(await getLocale(), "/admin/telegram/handovers"));
}
