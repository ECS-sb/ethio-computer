import { after } from "next/server";
import { ArrowDownUpIcon, ChartColumnIcon } from "lucide-react";
import { LocaleLink } from "@/components/i18n-provider";
import { HandoverCard } from "@/components/telegram/handover-card";
import { RangePicker } from "@/components/telegram/range-picker";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPrice } from "@/lib/catalog";
import { getLocale, getT, pageTitle } from "@/lib/i18n-server";
import { requireTelegramViewer } from "@/lib/telegram/access";
import { summarizeChannels } from "@/lib/telegram/channels";
import { formatDuration } from "@/lib/telegram/duration";
import { getHandoverDetails, type PersonDetails } from "@/lib/telegram/handover-details";
import { getPaymentTotals } from "@/lib/telegram/payments";
import { getChannelHandovers, getLinkCandidates, type ChannelRow } from "@/lib/telegram/queries";
import { parseRange, presetRange } from "@/lib/telegram/school-range";
import { autoLinkSellers } from "@/lib/telegram/seller-match";
import { cn } from "@/lib/utils";

export const generateMetadata = pageTitle("Channel handovers");

const DAY_MS = 24 * 60 * 60 * 1000;

function Tile({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "bad" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-foreground/[0.03] p-4 ring-1 ring-foreground/10">
      <span className={cn("truncate text-xl font-semibold", tone === "good" ? "text-[#7bc862]" : tone === "bad" ? "text-destructive" : "text-primary")}>{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

/**
 * ቻናሎች በአንድ ቦታ (የቀድሞው "ቻናሎችና ትርፍ" ገጽ እዚህ ተዋህዷል)፦ በድርድር ላይ ያሉ፣ ርክክብ የሚጠብቁ (ከከፈሉበት ሰዓት ጀምሮ የሚቆጠር)፣
 * የተረከቡና የተመለሱ። ገዢውና ሻጩ ጎን ለጎን፤ ድምሩ (ገቢ፣ ለሻጮች የተከፈለ፣ ትርፍ) በ"አናሊቲክስ" ውስጥ።
 * መረጃው AI ከቻቶቹ ያገኘው ነው፤ ሰራተኛ የሚያስተካክለውንና አዝራሮቹ የሚወስኑትን AI አይቀይረውም።
 */
export default async function ChannelHandoversPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const locale = await getLocale();
  const viewer = await requireTelegramViewer("channels");
  const params = await searchParams;
  const range = params.range || params.from ? parseRange(params) : presetRange("30d");
  const sort = params.sort === "short" ? "short" : "long";
  const showMoney = viewer.can.profit;
  const showDetails = viewer.can.customerDetails;
  const [data, candidates, paid] = await Promise.all([
    getChannelHandovers(range),
    getLinkCandidates(""),
    showMoney ? getPaymentTotals("SALES", range) : null,
  ]);
  const now = new Date().getTime();
  const details = showDetails
    ? await getHandoverDetails([...data.waiting, ...data.delivered, ...data.refunded, ...data.open.slice(0, 60)])
    : new Map<string, PersonDetails>();
  // ገጹ ከተላከ በኋላ፦ ሻጭ ያልተገናኘላቸውን ቻናሎች በተላከው ኢሜይል ፈልጎ ያገናኛል (በሚቀጥለው ጊዜ ይታያል)።
  after(() => autoLinkSellers().catch(() => 0));

  // በሰዓት መደርደር፦ ረጅም የቆዩ መጀመሪያ (ነባሪ) ወይም አጭር የቆዩ መጀመሪያ። ለተረከቡት የፈጀው ጊዜ ነው።
  const span = (channel: ChannelRow) => (channel.soldAt ? (channel.deliveredAt?.getTime() ?? now) - channel.soldAt.getTime() : -1);
  const ordered = (list: ChannelRow[]) => [...list].sort((first, second) => (sort === "long" ? span(second) - span(first) : span(first) - span(second)));
  const sortHref = (value: "long" | "short") => {
    const query = new URLSearchParams();
    for (const [key, raw] of Object.entries(params)) if (typeof raw === "string" && key !== "sort") query.set(key, raw);
    query.set("sort", value);
    return `/admin/telegram/handovers?${query.toString()}`;
  };

  const waitedMs = (channel: ChannelRow) => (channel.soldAt ? now - channel.soldAt.getTime() : 0);
  const longest = data.waiting.reduce((max, channel) => Math.max(max, waitedMs(channel)), 0);
  const timed = data.delivered.filter((channel) => channel.soldAt && channel.deliveredAt);
  const average = timed.length ? timed.reduce((sum, channel) => sum + (channel.deliveredAt!.getTime() - channel.soldAt!.getTime()), 0) / timed.length : null;
  const overDay = data.waiting.filter((channel) => waitedMs(channel) >= DAY_MS).length;
  const totals = summarizeChannels(data.sold);
  const profit = totals.profit + (paid?.profit ?? 0);
  const refunded = totals.refunded + (paid?.refunded ?? 0);

  const card = (channel: ChannelRow) => (
    <HandoverCard
      key={channel.id}
      t={t}
      channel={channel}
      now={now}
      showMoney={showMoney}
      isAdmin={viewer.isAdmin}
      candidates={candidates}
      details={details}
      showDetails={showDetails}
    />
  );
  const list = (channels: ChannelRow[], emptyText: string) =>
    channels.length === 0 ? (
      <p className="rounded-xl bg-card/70 p-6 text-center text-muted-foreground ring-1 ring-foreground/10">{emptyText}</p>
    ) : (
      <ul className="flex flex-col gap-4">{channels.map(card)}</ul>
    );

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">{t("Channel handovers")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Channels bought from sellers and sold to buyers, in one place. The clock runs from the moment the buyer paid until they finish taking over the account. Found by AI from the chats; prices you edit are kept.")}
        </p>
      </div>

      <RangePicker t={t} locale={locale} range={range} path="/admin/telegram/handovers" />

      {/* ድምሩ በድሮፕዳውን፦ ርክክቡ ለሁሉም፣ ገንዘቡ ትርፍ ማየት ለሚችሉ ብቻ */}
      <details className="group rounded-xl bg-card/70 ring-1 ring-foreground/10">
        <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm">
          <span className="flex items-center gap-2 font-semibold">
            <ChartColumnIcon className="size-4 text-primary" />
            {t("Analytics")}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("Waiting for handover")}: <span className={cn("font-semibold", data.waiting.length ? "text-destructive" : "text-foreground")}>{data.waiting.length}</span>
            {showMoney ? (
              <>
                {" · "}
                {t("Profit")}: <span className={cn("font-semibold", profit < 0 ? "text-destructive" : "text-[#7bc862]")}>{formatPrice(t, profit)}</span>
              </>
            ) : null}
          </span>
          <span className="ms-auto text-xs text-muted-foreground group-open:hidden">{t("Show")}</span>
        </summary>
        <div className="flex flex-col gap-4 border-t border-foreground/10 p-4">
          {showMoney && paid ? (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
                <Tile label={t("Money received (after refunds)")} value={formatPrice(t, totals.revenue + paid.received)} />
                <Tile label={t("Paid to sellers")} value={formatPrice(t, totals.cost)} />
                <Tile label={t("Profit")} value={formatPrice(t, profit)} tone={profit < 0 ? "bad" : "good"} />
                <Tile label={t("Refunded")} value={formatPrice(t, refunded)} tone={refunded > 0 ? "bad" : undefined} />
                <Tile label={t("Channels sold")} value={totals.sold} />
              </div>
              <p className="text-xs text-muted-foreground">
                {t("From channels")}: <span className="font-semibold text-foreground">{formatPrice(t, totals.profit)}</span>
                {" · "}
                {t("From approved payments")}: <span className="font-semibold text-foreground">{formatPrice(t, paid.profit)}</span> ({paid.count})
                {" · "}
                <LocaleLink href="/admin/telegram/sales" className="font-medium text-primary hover:underline">
                  {t("Telegram sales")} →
                </LocaleLink>
              </p>
              {totals.missingCost > 0 ? (
                <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  {t("{count} sold channels have no purchase price, so their profit is not counted yet. Open them and add the price they were bought for.", { count: totals.missingCost })}
                </p>
              ) : null}
            </>
          ) : null}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            <Tile label={t("Waiting for handover")} value={data.waiting.length} tone={data.waiting.length > 0 ? "bad" : "good"} />
            <Tile label={t("Waiting more than a day")} value={overDay} tone={overDay > 0 ? "bad" : "good"} />
            <Tile label={t("Longest wait")} value={data.waiting.length ? formatDuration(t, longest) : "—"} />
            <Tile label={t("Average handover time")} value={average === null ? "—" : formatDuration(t, average)} />
            <Tile label={t("In negotiation")} value={data.open.length} />
          </div>
        </div>
      </details>

      <Tabs defaultValue={data.waiting.length > 0 ? "waiting" : "open"} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-full flex-wrap group-data-horizontal/tabs:h-auto sm:w-fit">
            <TabsTrigger value="open" className="gap-2 px-4 py-2">
              {t("In negotiation")}
              <Badge variant="secondary">{data.open.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="waiting" className="gap-2 px-4 py-2">
              {t("Waiting for handover")}
              <Badge variant={data.waiting.length ? "destructive" : "secondary"}>{data.waiting.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="delivered" className="gap-2 px-4 py-2">
              {t("Handed over")}
              <Badge variant="secondary">{data.delivered.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="refunded" className="gap-2 px-4 py-2">
              {t("Refunded")}
              <Badge variant="outline">{data.refunded.length}</Badge>
            </TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2 text-sm">
            <ArrowDownUpIcon className="size-4 text-muted-foreground" />
            {(["long", "short"] as const).map((value) => (
              <LocaleLink
                key={value}
                href={sortHref(value)}
                aria-current={sort === value ? "true" : undefined}
                className={cn(
                  "rounded-full px-3 py-1.5 ring-1 transition-colors",
                  sort === value ? "bg-primary text-primary-foreground ring-primary" : "text-muted-foreground ring-foreground/15 hover:text-foreground"
                )}
              >
                {value === "long" ? t("Longest first") : t("Shortest first")}
              </LocaleLink>
            ))}
          </div>
        </div>
        <TabsContent value="open">{list(data.open, t("No channels in progress."))}</TabsContent>
        <TabsContent value="waiting">{list(ordered(data.waiting), t("Nobody is waiting for a channel."))}</TabsContent>
        <TabsContent value="delivered">{list(ordered(data.delivered), t("No channels handed over in this period."))}</TabsContent>
        <TabsContent value="refunded">{list(ordered(data.refunded), t("No refunds in this period."))}</TabsContent>
      </Tabs>
    </>
  );
}
