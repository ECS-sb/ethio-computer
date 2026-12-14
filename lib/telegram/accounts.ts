// የድርጅቱ የቴሌግራም አካውንቶች በምድብ፦ የሽያጩ፣ የትምህርት ቤቱ (e-learning) እና የአድሚኑ የግል። ሰራተኞች የተፈቀደላቸውን ምድብ ብቻ ያያሉ። ምንም database አይጠቀምም።
import type { MessageKey } from "@/lib/messages";
import type { Permission, Permissions } from "@/lib/telegram/permissions";

export const ACCOUNT_CATEGORIES = ["sales", "school", "personal"] as const;
export type AccountCategory = (typeof ACCOUNT_CATEGORIES)[number];
export type DbAccountCategory = "SALES" | "SCHOOL" | "PERSONAL";

export const categoryLabels: Record<AccountCategory, MessageKey> = { sales: "Sales Telegram", school: "School Telegram", personal: "Personal Telegram" };

/** personalAccount ለሰራተኞች ፈጽሞ አይበራም (አድሚኑ ብቻ)። */
const permissionFor: Record<AccountCategory, Permission> = { sales: "salesAccount", school: "schoolAccount", personal: "personalAccount" };

const toDb: Record<AccountCategory, DbAccountCategory> = { sales: "SALES", school: "SCHOOL", personal: "PERSONAL" };

export function toDbCategory(category: AccountCategory): DbAccountCategory {
  return toDb[category];
}

export function fromDbCategory(category: DbAccountCategory): AccountCategory {
  return category === "SCHOOL" ? "school" : category === "PERSONAL" ? "personal" : "sales";
}

export function isAccountCategory(value: string): value is AccountCategory {
  return (ACCOUNT_CATEGORIES as readonly string[]).includes(value);
}

/** ሰራተኛው ማየት የሚችላቸው ምድቦች (አድሚኑ ሁሉንም)። */
export function allowedCategories(can: Permissions): AccountCategory[] {
  return ACCOUNT_CATEGORIES.filter((category) => can[permissionFor[category]]);
}

export function canSeeCategory(can: Permissions, category: DbAccountCategory | AccountCategory): boolean {
  const id = isAccountCategory(category) ? category : fromDbCategory(category);
  return can[permissionFor[id]];
}

/** የተጠየቀው ምድብ ካልተፈቀደ (ወይም ካልተጠየቀ) የመጀመሪያው የተፈቀደው፤ ምንም ካልተፈቀደ null። */
export function resolveCategory(requested: string, can: Permissions): AccountCategory | null {
  const allowed = allowedCategories(can);
  return allowed.find((category) => category === requested) ?? allowed[0] ?? null;
}
