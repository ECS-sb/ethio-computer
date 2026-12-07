import { ActionButton } from "@/components/action-form";
import { LocaleLink } from "@/components/i18n-provider";
import { PaymentsPanel } from "@/components/telegram/payments-panel";
import { RangePicker } from "@/components/telegram/range-picker";
import { Badge } from "@/components/ui/badge";
import { analyzePendingTelegramAction } from "@/lib/actions";
import { formatDateTime, formatPrice } from "@/lib/catalog";
import { getLocale, getT, pageTitle } from "@/lib/i18n-server";
import { requireTelegramViewer } from "@/lib/telegram/access";
import { dealKindLabels, dealStatusLabels, paymentLabel } from "@/lib/telegram/labels";
import { getPaymentTotals } from "@/lib/telegram/payments";
import { getTelegramSales } from "@/lib/telegram/queries";
import { parseRange, presetRange } from "@/lib/telegram/school-range";

export const generateMetadata = pageTitle("Telegram sales");

/** "ያልተተነተኑትን ተንትን" አዝራሩ Claude እስኪጨርስ ይጠብቃል። */
export const maxDuration = 300;

const statusVariant = { NEGOTIATING: "outline", AGREED: "secondary", PAID: "default", DELIVERED: "default", CANCELLED: "outline" } as const;

function paymentVariant(paidToCompany: boolean | null) {
  return paidToCompany === true ? "default" : paidToCompany === false ? "destructive" : "outline";
}

/**
 * የሽያጭ ቴሌግራም ዳሽቦርድ፦ የክፍያ ደረሰኞች (የሽያጭ ቡድኑ ሁሉ ያያል፣ ያስገባል)፣ ትርፍና ኮሚሽን፣ እና AI ያገኛቸው ሽያጮች
 * (የሽያጭ ገጽ ፈቃድ ላላቸው)። የትምህርት ቤቱ ክፍያዎች በትምህርት ቤቱ ዳሽቦርድ ይደመራሉ።
 */
export default async function AdminTelegramSalesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const locale = await getLocale();
  const viewer = await requireTelegramViewer("salesAccount");
  const params = await searchParams;
  const range = params.range || params.from ? parseRange(params) : presetRange("30d");
  const seesDeals = viewer.can.sales;
  const [data, paid] = await Promise.all([
    seesDeals ? getTelegramSales(["SALES"], range) : null,
    viewer.can.profit ? getPaymentTotals("SALES", range) : null,
  ]);

  return (
    <>
      <h1 className="text-3xl font-semibold">{t("Telegram sales")}</h1>

      <RangePicker t={t} locale={locale} range={range} path="/admin/telegram/sales" />

      {data && !data.aiEnabled ? (
        <p className="rounded-xl bg-card/70 p-6 text-sm text-muted-foreground ring-1 ring-destructive/40">
          {t("AI analysis is not set up yet. Add ANTHROPIC_API_KEY in Vercel, as described in docs/telegram-setup.md.")}
        </p>
      ) : null}

      {data ? (
        <div className="grid grid-cols-2 gap-6 xl:grid-cols-5">
          {[
            { label: t("Sales today"), value: data.today.sales },
            { label: t("Paid today"), value: formatPrice(t, data.today.paidEtb) },
            { label: t("Registrations today"), value: data.today.registrations },
            { label: t("Unverified payments (7 days)"), value: data.week.unverified },
            { label: t("Paid to other accounts (7 days)"), value: data.week.otherAccount },
          ].map((tile) => (
            <div key={tile.label} className="flex flex-col gap-1 rounded-xl bg-card/70 p-6 ring-1 ring-foreground/10">
              <span className="text-3xl font-semibold text-primary">{tile.value}</span>
              <span className="text-sm text-muted-foreground">{tile.label}</span>
            </div>
          ))}
        </div>
      ) : null}

      {/* የሽያጩ ትርፍ፦ ከቻናሎቹ (ከሻጭ የተገዛበትና ለገዢ የተሸጠበት ልዩነት) እና ከጸደቁ ክፍያዎች፣ ተመላሹ ተቀንሶ። ዝርዝሩ በ"ቻናሎችና ትርፍ" ገጽ። */}
      {data && paid ? (
        <LocaleLink
          href="/admin/telegram/handovers"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-card/70 p-6 ring-1 ring-foreground/10 transition-colors hover:ring-primary/50"
        >
          <span className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">{t("Sales profit in this period")}</span>
            <span className={data.channels.profit + paid.profit < 0 ? "text-3xl font-semibold text-destructive" : "text-3xl font-semibold text-[#7bc862]"}>
              {formatPrice(t, data.channels.profit + paid.profit)}
            </span>
          </span>
          <span className="text-sm text-muted-foreground">
            {t("From channels")}: <span className="font-semibold text-foreground">{formatPrice(t, data.channels.profit)}</span>
            {" · "}
            {t("From approved payments")}: <span className="font-semibold text-foreground">{formatPrice(t, paid.profit)}</span>
            {" · "}
            {t("Refunded")}: <span className="font-semibold text-foreground">{formatPrice(t, data.channels.refunded + paid.refunded)}</span>
          </span>
          <span className="text-sm font-medium text-primary">{t("Channel handovers")} →</span>
        </LocaleLink>
      ) : null}

      <PaymentsPanel t={t} viewer={viewer} category="SALES" range={range} />

      {data ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold">{t("Sales AI found")}</h2>
              <p className="text-xs text-muted-foreground">
                {t("Found by AI from the chats ({model}). Check important sales in the chat itself.", { model: data.model })}
              </p>
            </div>
            {data.aiEnabled && data.pending.chats + data.pending.receipts > 0 && viewer.isAdmin ? (
              <ActionButton action={analyzePendingTelegramAction} id="pending" variant="outline">
                {t("Analyze pending chats ({count})", { count: data.pending.chats + data.pending.receipts })}
              </ActionButton>
            ) : null}
          </div>

          {data.deals.length === 0 ? (
            <p className="rounded-xl bg-card/70 p-6 text-center text-muted-foreground ring-1 ring-foreground/10">{t("No sales found yet.")}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {data.deals.map((deal) => (
                <li key={deal.id} className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-card/70 p-6 ring-1 ring-foreground/10">
                  <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold break-words">{deal.item}</span>
                      <Badge variant="outline">{t(dealKindLabels[deal.kind])}</Badge>
                      <Badge variant={statusVariant[deal.status]}>{t(dealStatusLabels[deal.status])}</Badge>
                    </div>
                    <span className="text-muted-foreground">
                      <LocaleLink href={`/admin/telegram/${deal.chat.id}`} className="font-medium text-foreground hover:underline">
                        {deal.customerName ?? deal.chat.name}
                      </LocaleLink>
                      {deal.customerPhone && viewer.can.customerDetails ? (
                        <span dir="ltr" className="ms-2">
                          {deal.customerPhone}
                        </span>
                      ) : null}{" "}
                      · {deal.chat.connection.ownerName} · {formatDateTime(deal.dealAt)}
                    </span>
                    {deal.note ? <p className="pt-1 text-muted-foreground">{deal.note}</p> : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-lg font-semibold">{deal.amountEtb === null ? "—" : formatPrice(t, deal.amountEtb)}</span>
                    {deal.status === "PAID" || deal.status === "DELIVERED" ? (
                      <Badge variant={paymentVariant(deal.paidToCompany)}>{t(paymentLabel(deal.paidToCompany))}</Badge>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}
