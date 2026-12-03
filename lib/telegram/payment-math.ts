// የቴሌግራም ክፍያዎች ሂሳብ (ተመላሽ ሲቀነስ የሚቀረው ብር፣ ትርፍ እና የሻጩ ኮሚሽን)። ምንም database አይጠቀምም፤ በclient ኮምፖነንቶችም ይሰራል።

/** ሻጩ ከእያንዳንዱ ሽያጭ ትርፍ (ከትርፉ ብቻ፣ ተመላሹ ተቀንሶ) የሚያገኘው ኮሚሽን በመቶ። */
export const COMMISSION_PERCENT = 2;

export const UNKNOWN_SELLER = "unknown";

export type PaymentMoneyInput = { amountEtb: number; profitEtb: number; refundedEtb: number };

/**
 * ተመላሹ ከገባው ብርና ከትርፉ ይቀነሳል፦ ሙሉ በሙሉ ከተመለሰ ሽያጩ እንዳልተደረገ ይቆጠራል (ትርፉ 0)፤
 * በከፊል ከተመለሰ የተመለሰው ብር በሙሉ ከትርፉ ይቀነሳል (ኪሳራ ሊሆን ይችላል)። ኮሚሽኑ ከትርፉ ላይ ብቻ ነው፣ ኪሳራ ላይ የለም።
 */
export function paymentNet(payment: PaymentMoneyInput) {
  const refunded = Math.min(Math.max(0, payment.refundedEtb), payment.amountEtb);
  const received = payment.amountEtb - refunded;
  const fullyRefunded = payment.amountEtb > 0 && refunded >= payment.amountEtb;
  const profit = fullyRefunded ? 0 : payment.profitEtb - refunded;
  return { received, refunded, profit, commission: commissionOf(profit), fullyRefunded };
}

export function commissionOf(profit: number): number {
  return profit > 0 ? Math.round((profit * COMMISSION_PERCENT) / 100) : 0;
}

export function summarizePayments(payments: PaymentMoneyInput[]) {
  const totals = { count: 0, received: 0, refunded: 0, profit: 0, commission: 0 };
  for (const payment of payments) {
    const net = paymentNet(payment);
    totals.count += 1;
    totals.received += net.received;
    totals.refunded += net.refunded;
    totals.profit += net.profit;
    totals.commission += net.commission;
  }
  return totals;
}

export function staffSellerKey(staffId: string): string {
  return `staff:${staffId}`;
}

export function adminSellerKey(userId: string): string {
  return `admin:${userId}`;
}

/** ሻጩ ያልተመረጠባቸው የቆዩ ክፍያዎች በስማቸው ይቧደናሉ። */
export function sellerGroup(payment: { sellerKey: string; sellerName: string }): string {
  return payment.sellerKey || (payment.sellerName ? `name:${payment.sellerName}` : UNKNOWN_SELLER);
}
