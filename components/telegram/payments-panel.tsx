import { ChartColumnIcon } from "lucide-react";
import { ApprovedPaymentRow, PaymentToCheckCard, RefundRequestRow, RejectedPaymentRow } from "@/components/telegram/payment-cards";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPrice } from "@/lib/catalog";
import type { T } from "@/lib/i18n";
import type { TelegramViewer } from "@/lib/telegram/access";
import type { DbAccountCategory } from "@/lib/telegram/accounts";
import { COMMISSION_PERCENT, UNKNOWN_SELLER } from "@/lib/telegram/payment-math";
import { getPaymentsPanel, type PaymentRange, type PaymentsPanelData, type SellerRow } from "@/lib/telegram/payments";
import { cn } from "@/lib/utils";

function Tile({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "bad" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-card/70 p-4 ring-1 ring-foreground/10">
      <span className={cn("truncate text-xl font-semibold", tone === "good" ? "text-[#7bc862]" : tone === "bad" ? "text-destructive" : "text-primary")}>{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function sellerName(t: T, row: SellerRow) {
  if (row.name) return row.name;
  if (row.key === UNKNOWN_SELLER) return t("Not identified");
  return row.key.startsWith("name:") ? row.key.slice(5) : t("Not identified");
}

/** በሻጭ፦ ትክክለኛው ኮሚሽን (ከጸደቁ ክፍያዎች)፣ ግምቱ (AI ካገኛቸው ሽያጮች)፣ እንቅስቃሴ እና የሚስተካከለው። */
function Analytics({ t, data }: { t: T; data: PaymentsPanelData }) {
  const { analytics } = data;
  const fixes: string[] = [];
  if (data.toCheck.length > 0) fixes.push(t("{count} receipts are waiting to be checked.", { count: data.toCheck.length }));
  if (data.refunds.length > 0 && data.manager) fixes.push(t("{count} refund requests are waiting for your answer.", { count: data.refunds.length }));
  if (data.all && analytics.waitingChats > 0) fixes.push(t("{count} chats have waited more than an hour for a reply (last 7 days).", { count: analytics.waitingChats }));
  for (const row of analytics.rows) {
    if (row.key === UNKNOWN_SELLER) continue;
    const name = sellerName(t, row);
    if (row.waiting > 0) fixes.push(t("{name}: {count} of their chats are waiting for a reply.", { name, count: row.waiting }));
    if (row.payments > 0 && row.profit <= 0) fixes.push(t("{name}: payments have no profit entered, so no commission is counted.", { name }));
    if (row.approxSales > row.payments) fixes.push(t("{name}: AI found {count} sales in their chats that are not approved as payments yet.", { name, count: row.approxSales - row.payments }));
  }
  if (data.all && analytics.unknownReplies > 0) {
    fixes.push(
      t("{count} of {total} replies are not matched to anyone. Add each person's signature or working hours on the Staff page, or reply from the website.", {
        count: analytics.unknownReplies,
        total: analytics.totalReplies,
      })
    );
  }

  return (
    <details className="group rounded-xl bg-card/70 ring-1 ring-foreground/10">
      <summary className="flex cursor-pointer items-center gap-2 p-4 text-sm font-semibold">
        <ChartColumnIcon className="size-4 text-primary" />
        {data.all ? t("Analytics by seller") : t("My sales and commission")}
        <span className="ms-auto text-xs font-normal text-muted-foreground group-open:hidden">{t("Show")}</span>
      </summary>
      <div className="flex flex-col gap-4 border-t border-foreground/10 p-4">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Seller")}</TableHead>
                <TableHead className="text-end">{t("Payments")}</TableHead>
                <TableHead className="text-end">{t("Money received")}</TableHead>
                <TableHead className="text-end">{t("Refunded")}</TableHead>
                <TableHead className="text-end">{t("Profit")}</TableHead>
                <TableHead className="text-end">{t("Exact commission ({percent}%)", { percent: COMMISSION_PERCENT })}</TableHead>
                <TableHead className="text-end">{t("Sales AI found")}</TableHead>
                <TableHead className="text-end">{t("Approx. commission")}</TableHead>
                <TableHead className="text-end">{t("Replies")}</TableHead>
                <TableHead className="text-end">{t("Chats")}</TableHead>
                <TableHead className="text-end">{t("Waiting")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {analytics.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center text-muted-foreground">
                    {t("Nothing in this period.")}
                  </TableCell>
                </TableRow>
              ) : (
                analytics.rows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className={cn("font-medium", row.key === UNKNOWN_SELLER && "text-muted-foreground")}>{sellerName(t, row)}</TableCell>
                    <TableCell className="text-end tabular-nums">{row.payments}</TableCell>
                    <TableCell className="text-end tabular-nums">{formatPrice(t, row.received)}</TableCell>
                    <TableCell className={cn("text-end tabular-nums", row.refunded > 0 && "text-destructive")}>{formatPrice(t, row.refunded)}</TableCell>
                    <TableCell className={cn("text-end tabular-nums", row.profit < 0 ? "text-destructive" : "text-[#7bc862]")}>{formatPrice(t, row.profit)}</TableCell>
                    <TableCell className="text-end font-semibold text-primary tabular-nums">{row.key === UNKNOWN_SELLER ? "—" : formatPrice(t, row.commission)}</TableCell>
                    <TableCell className="text-end tabular-nums">
                      {row.approxSales} · {formatPrice(t, row.approxEtb)}
                    </TableCell>
                    <TableCell className="text-end text-muted-foreground tabular-nums">
                      {row.approxCommission === null || row.key === UNKNOWN_SELLER ? "—" : `≈ ${formatPrice(t, row.approxCommission)}`}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">{row.replies}</TableCell>
                    <TableCell className="text-end tabular-nums">{row.chats}</TableCell>
                    <TableCell className={cn("text-end tabular-nums", row.waiting > 0 && "text-destructive")}>{row.waiting}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("Exact commission is {percent}% of the profit of approved payments, after refunds. The approximate one uses the sales AI found in each person's chats and the average profit of approved payments{margin}.", {
            percent: COMMISSION_PERCENT,
            margin: analytics.margin === null ? "" : ` (${Math.round(analytics.margin * 100)}%)`,
          })}
        </p>
        {fixes.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-xl bg-primary/5 p-4 ring-1 ring-primary/30">
            <span className="text-sm font-semibold">{t("To fix")}</span>
            <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
              {fixes.map((fix) => (
                <li key={fix}>{fix}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  );
}

/**
 * የክፍያዎች ፓነል፦ ደረሰኝ ማየትና ማጽደቅ፣ ተመላሽ፣ ትርፍና ኮሚሽን በሻጭ። የሽያጩ በሽያጭ ገጹ፣ የትምህርት ቤቱ በትምህርት ቤቱ ዳሽቦርድ።
 */
export async function PaymentsPanel({ t, viewer, category, range }: { t: T; viewer: TelegramViewer; category: DbAccountCategory; range: PaymentRange }) {
  const data = await getPaymentsPanel(viewer, category, range);
  const { totals } = data;
  const defaultSellerFor = (owner: string | null) => (viewer.staffId ? data.mine : (owner ?? data.mine));
  const showDetails = viewer.can.customerDetails;
  const pendingCount = data.toCheck.length + data.refunds.length;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{t("Payments")}</h2>
        <p className="text-xs text-muted-foreground">
          {category === "SCHOOL"
            ? t("Receipts students sent on the School Telegram. Check the money came in, enter the profit and who sold it, then approve.")
            : t("Receipts customers sent on the Sales Telegram. Check the money came in, enter the profit and who sold it, then approve.")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label={data.all ? t("Money received (after refunds)") : t("My money received")} value={formatPrice(t, totals.received)} />
        <Tile label={t("Refunded")} value={formatPrice(t, totals.refunded)} tone={totals.refunded > 0 ? "bad" : undefined} />
        <Tile label={data.all ? t("Profit") : t("My profit")} value={formatPrice(t, totals.profit)} tone={totals.profit < 0 ? "bad" : "good"} />
        <Tile label={t("Commission ({percent}%)", { percent: COMMISSION_PERCENT })} value={formatPrice(t, totals.commission)} />
        <Tile label={t("Profit after commission")} value={formatPrice(t, totals.profit - totals.commission)} tone={totals.profit - totals.commission < 0 ? "bad" : "good"} />
      </div>

      <Analytics t={t} data={data} />

      {/* ሶስት አዝራሮች፦ የሚጠበቁ (ደረሰኝና ተመላሽ ጥያቄ)፣ የጸደቁ፣ ያልገቡ (ውድቅ)። */}
      <Tabs defaultValue={pendingCount > 0 ? "pending" : "approved"} className="gap-4">
        <TabsList className="w-full group-data-horizontal/tabs:h-auto sm:w-fit">
          <TabsTrigger value="pending" className="gap-2 px-4 py-2">
            {t("Pending")}
            {pendingCount > 0 ? <Badge>{pendingCount}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="approved" className="gap-2 px-4 py-2">
            {data.all ? t("Approved payments") : t("My approved payments")}
            <Badge variant="secondary">{data.approved.length}</Badge>
          </TabsTrigger>
          {data.manager ? (
            <TabsTrigger value="rejected" className="gap-2 px-4 py-2">
              {t("Rejected")}
              <Badge variant="outline">{data.rejected.length}</Badge>
            </TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="pending" className="flex flex-col gap-6">
          {data.refunds.length > 0 ? (
            <div className="flex flex-col gap-3">
              <h3 className="text-base font-semibold">
                {t("Refund requests")} <Badge className="ms-1 align-middle">{data.refunds.length}</Badge>
              </h3>
              <ul className="flex flex-col gap-3">
                {data.refunds.map((refund) => (
                  <RefundRequestRow key={refund.id} t={t} refund={refund} manager={data.manager} />
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            <h3 className="text-base font-semibold">{t("Payments to check")}</h3>
            {data.toCheck.length === 0 ? (
              <p className="rounded-xl bg-card/70 p-6 text-center text-muted-foreground ring-1 ring-foreground/10">{t("No receipts waiting to be checked.")}</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {data.toCheck.map((payment) => (
                  <PaymentToCheckCard
                    key={payment.messageId}
                    t={t}
                    payment={payment}
                    sellers={data.sellers}
                    defaultSeller={defaultSellerFor(payment.ownerSellerKey)}
                    manager={data.manager}
                    showDetails={showDetails}
                  />
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="approved">
          {data.approved.length === 0 ? (
            <p className="rounded-xl bg-card/70 p-6 text-center text-muted-foreground ring-1 ring-foreground/10">{t("No approved payments in this period.")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.approved.map((payment) => (
                <ApprovedPaymentRow key={payment.id} t={t} payment={payment} sellers={data.sellers} manager={data.manager} />
              ))}
            </ul>
          )}
        </TabsContent>

        {data.manager ? (
          <TabsContent value="rejected">
            {data.rejected.length === 0 ? (
              <p className="rounded-xl bg-card/70 p-6 text-center text-muted-foreground ring-1 ring-foreground/10">{t("No rejected payments in this period.")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.rejected.map((payment) => (
                  <RejectedPaymentRow key={payment.id} t={t} payment={payment} />
                ))}
              </ul>
            )}
          </TabsContent>
        ) : null}
      </Tabs>
    </section>
  );
}
