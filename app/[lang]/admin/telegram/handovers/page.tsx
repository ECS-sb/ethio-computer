import { formatDuration } from "@/components/telegram/handover-timer";
import { HandoverCard } from "@/components/telegram/handover-card";
import { RangePicker } from "@/components/telegram/range-picker";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPrice } from "@/lib/catalog";
import { getLocale, getT, pageTitle } from "@/lib/i18n-server";
import { requireTelegramViewer } from "@/lib/telegram/access";
import { channelMoney } from "@/lib/telegram/channels";
import { getChannelHandovers, getLinkCandidates, type ChannelRow } from "@/lib/telegram/queries";
import { parseRange, presetRange } from "@/lib/telegram/school-range";
import { cn } from "@/lib/utils";

export const generateMetadata = pageTitle("Channel handovers");

function Tile({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "bad" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-card/70 p-5 ring-1 ring-foreground/10">
      <span className={cn("truncate text-2xl font-semibold", tone === "good" ? "text-[#7bc862]" : tone === "bad" ? "text-destructive" : "text-primary")}>{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

/**
 * የቻናል ርክክብ፦ ቻናል ለመግዛት የከፈሉ ገዢዎች ለብቻቸው። ከከፈሉበት ሰዓት ጀምሮ አካውንቱን ተረክበው እስኪጨርሱ ይቆጠራል፤
 * ገዢውና ሻጩ ጎን ለጎን ይታያሉ። መረጃው AI ከቻቶቹ ያገኘው ነው፤ አዝራሮቹ የሚሰጡት ውሳኔ AI አይቀይረውም።
 */
export default async function ChannelHandoversPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const locale = await getLocale();
  const viewer = await requireTelegramViewer("channels");
  const params = await searchParams;
  const range = params.range || params.from ? parseRange(params) : presetRange("30d");
  const [data, candidates] = await Promise.all([getChannelHandovers(range), getLinkCandidates("")]);
  const now = new Date().getTime();
  const showMoney = viewer.can.profit;

  const waitedMs = (channel: ChannelRow) => (channel.soldAt ? now - channel.soldAt.getTime() : 0);
  const longest = data.waiting.reduce((max, channel) => Math.max(max, waitedMs(channel)), 0);
  const timed = data.delivered.filter((channel) => channel.soldAt && channel.deliveredAt);
  const average = timed.length ? timed.reduce((sum, channel) => sum + (channel.deliveredAt!.getTime() - channel.soldAt!.getTime()), 0) / timed.length : null;
  const overDay = data.waiting.filter((channel) => waitedMs(channel) >= 24 * 60 * 60 * 1000).length;
  const profit = data.delivered.reduce((sum, channel) => sum + (channelMoney(channel).profit ?? 0), 0);

  const card = (channel: ChannelRow) => (
    <HandoverCard key={channel.id} t={t} channel={channel} now={now} showMoney={showMoney} isAdmin={viewer.isAdmin} sellerCandidates={candidates.sellerOnly} />
  );
  const empty = (text: string) => <p className="rounded-xl bg-card/70 p-6 text-center text-muted-foreground ring-1 ring-foreground/10">{text}</p>;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">{t("Channel handovers")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Buyers who paid for a channel. The clock runs from the moment they paid until they finish taking over the account. Found by AI from the chats.")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Tile label={t("Waiting for handover")} value={data.waiting.length} tone={data.waiting.length > 0 ? "bad" : "good"} />
        <Tile label={t("Waiting more than a day")} value={overDay} tone={overDay > 0 ? "bad" : "good"} />
        <Tile label={t("Longest wait")} value={data.waiting.length ? formatDuration(t, longest) : "—"} />
        <Tile label={t("Average handover time")} value={average === null ? "—" : formatDuration(t, average)} />
        {showMoney ? <Tile label={t("Profit from handed over")} value={formatPrice(t, profit)} tone={profit < 0 ? "bad" : "good"} /> : <Tile label={t("Handed over")} value={data.delivered.length} tone="good" />}
      </div>

      <RangePicker t={t} locale={locale} range={range} path="/admin/telegram/handovers" />

      <Tabs defaultValue="waiting" className="gap-4">
        <TabsList className="w-full group-data-horizontal/tabs:h-auto sm:w-fit">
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
        <TabsContent value="waiting">
          {data.waiting.length === 0 ? empty(t("Nobody is waiting for a channel.")) : <ul className="flex flex-col gap-4">{data.waiting.map(card)}</ul>}
        </TabsContent>
        <TabsContent value="delivered">
          {data.delivered.length === 0 ? empty(t("No channels handed over in this period.")) : <ul className="flex flex-col gap-4">{data.delivered.map(card)}</ul>}
        </TabsContent>
        <TabsContent value="refunded">
          {data.refunded.length === 0 ? empty(t("No refunds in this period.")) : <ul className="flex flex-col gap-4">{data.refunded.map(card)}</ul>}
        </TabsContent>
      </Tabs>
    </>
  );
}
