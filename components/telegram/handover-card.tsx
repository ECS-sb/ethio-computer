import { ArrowLeftRightIcon, CheckIcon, ColumnsIcon, ExternalLinkIcon, LoaderIcon, RotateCcwIcon, Undo2Icon } from "lucide-react";
import { ActionButton } from "@/components/action-form";
import { LocaleLink } from "@/components/i18n-provider";
import { candidateLabel } from "@/components/telegram/channel-card";
import { ChannelLinkDialog } from "@/components/telegram/channel-dialogs";
import { HandoverTimer } from "@/components/telegram/handover-timer";
import { Badge } from "@/components/ui/badge";
import { channelHandoverAction } from "@/lib/actions";
import { formatDateTime, formatPrice } from "@/lib/catalog";
import type { T } from "@/lib/i18n";
import { channelMoney } from "@/lib/telegram/channels";
import type { ChannelRow } from "@/lib/telegram/queries";
import { cn } from "@/lib/utils";

function hrefFor(link: string): string {
  return /^https?:\/\//i.test(link) ? link : link.startsWith("@") ? "" : `https://${link}`;
}

function Person({ t, label, chat, money, moneyLabel, empty, action }: {
  t: T;
  label: string;
  chat: { id: string; name: string } | null;
  money: number | null;
  moneyLabel: string;
  empty: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-xl bg-foreground/[0.03] p-4 ring-1 ring-foreground/10">
      <span className="text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">{label}</span>
      {chat ? (
        <LocaleLink href={`/admin/telegram/${chat.id}`} className="truncate font-semibold hover:text-primary hover:underline">
          {chat.name}
        </LocaleLink>
      ) : (
        <span className="text-muted-foreground">{empty}</span>
      )}
      <span className="text-xs text-muted-foreground">
        {moneyLabel}: <span className="font-semibold text-foreground">{money === null ? "—" : formatPrice(t, money)}</span>
      </span>
      {action}
    </div>
  );
}

/**
 * አንድ የተከፈለ ቻናል፦ ገዢውና ሻጩ ጎን ለጎን (ከገዢው የገባው፣ ለሻጩ የተላከው፣ ትርፉ)፣ ገዢው ከከፈለ ጀምሮ የሚቆጥረው ሰዓት፣
 * እና "በሂደት ላይ" / "ተረክቧል" / "ተመላሽ" አዝራሮች።
 */
export function HandoverCard({
  t,
  channel,
  now,
  showMoney,
  isAdmin,
  sellerCandidates,
}: {
  t: T;
  channel: ChannelRow;
  now: number;
  showMoney: boolean;
  isAdmin: boolean;
  sellerCandidates: ChannelRow[];
}) {
  const money = channelMoney(channel);
  const inMoney = channel.buyerPaidEtb ?? channel.salePrice;
  const outMoney = channel.paidToSellerEtb ?? channel.purchasePrice;
  const waiting = channel.saleStatus === "PAID";
  const started = Boolean(channel.handoverStartedAt);
  const href = channel.link ? hrefFor(channel.link) : "";
  const status = waiting
    ? started
      ? { label: t("In progress"), className: "bg-primary/15 text-primary ring-primary/40" }
      : { label: t("Waiting for handover"), className: "bg-destructive/10 text-destructive ring-destructive/30" }
    : channel.saleStatus === "DELIVERED"
      ? { label: t("Handed over"), className: "bg-[#7bc862]/15 text-[#7bc862] ring-[#7bc862]/40" }
      : { label: t("Refunded"), className: "bg-destructive/10 text-destructive ring-destructive/30" };

  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-card/70 p-5 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge variant="outline">{channel.platform}</Badge>
            <span dir="auto" className="min-w-0 font-semibold break-words">
              {channel.title}
            </span>
          </div>
          {channel.link ? (
            href ? (
              <a href={href} target="_blank" rel="noreferrer" dir="ltr" className="flex min-w-0 items-center gap-1 text-xs text-primary hover:underline">
                <span className="truncate">{channel.link}</span>
                <ExternalLinkIcon className="size-3 shrink-0" />
              </a>
            ) : (
              <span dir="ltr" className="text-xs text-muted-foreground">
                {channel.link}
              </span>
            )
          ) : null}
          {channel.soldAt ? <span className="text-xs text-muted-foreground">{t("Paid at {time}", { time: formatDateTime(channel.soldAt) })}</span> : null}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className={cn("rounded-full px-3 py-1 text-xs font-semibold ring-1", status.className)}>{status.label}</span>
          {channel.soldAt && channel.saleStatus !== "REFUNDED" ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {waiting ? t("Waiting") : t("Took")}
              {waiting || channel.deliveredAt ? (
                <HandoverTimer from={channel.soldAt.toISOString()} to={channel.deliveredAt?.toISOString() ?? null} now={now} className="text-base" />
              ) : (
                <span>—</span>
              )}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        <Person t={t} label={t("Buyer")} chat={channel.buyerChat} money={inMoney} moneyLabel={t("Money in")} empty={t("Not linked yet")} />
        <ArrowLeftRightIcon className="size-5 shrink-0 self-center text-primary" />
        <Person
          t={t}
          label={t("Seller")}
          chat={channel.sellerChat}
          money={showMoney ? outMoney : null}
          moneyLabel={t("Sent to seller")}
          empty={t("Not linked yet")}
          action={
            !channel.sellerChat ? (
              <ChannelLinkDialog channelId={channel.id} needs="seller" candidates={sellerCandidates.map((item) => ({ id: item.id, label: candidateLabel(t, item) }))} />
            ) : null
          }
        />
        {showMoney ? (
          <div className="flex shrink-0 flex-col items-center justify-center rounded-xl bg-foreground/[0.03] px-5 py-3 ring-1 ring-foreground/10 sm:min-w-32">
            <span className="text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">{t("Profit")}</span>
            <span className={cn("text-lg font-semibold", money.profit === null ? "text-muted-foreground" : money.profit < 0 ? "text-destructive" : "text-[#7bc862]")}>
              {money.profit === null ? "—" : formatPrice(t, money.profit)}
            </span>
            {money.refunded > 0 ? <span className="text-xs text-destructive">{t("Refunded: {amount}", { amount: formatPrice(t, money.refunded) })}</span> : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {channel.sellerChat && channel.buyerChat ? (
          <LocaleLink href={`/admin/telegram/channels/${channel.id}`} className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <ColumnsIcon className="size-3.5" />
            {t("Both chats side by side")}
          </LocaleLink>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {waiting ? (
            <>
              {!started ? (
                <ActionButton action={channelHandoverAction} id={channel.id} fields={{ step: "progress" }} variant="outline" size="sm" className="rounded-full">
                  <LoaderIcon />
                  {t("In progress")}
                </ActionButton>
              ) : null}
              <ActionButton action={channelHandoverAction} id={channel.id} fields={{ step: "done" }} size="sm" className="rounded-full">
                <CheckIcon />
                {t("Done")}
              </ActionButton>
              {isAdmin ? (
                <ActionButton action={channelHandoverAction} id={channel.id} fields={{ step: "refund" }} variant="destructive" size="sm" className="rounded-full">
                  <RotateCcwIcon />
                  {t("Refund")}
                </ActionButton>
              ) : null}
            </>
          ) : isAdmin ? (
            <>
              {channel.saleStatus === "DELIVERED" ? (
                <ActionButton action={channelHandoverAction} id={channel.id} fields={{ step: "refund" }} variant="ghost" size="sm" className="rounded-full text-destructive">
                  <RotateCcwIcon />
                  {t("Refund")}
                </ActionButton>
              ) : null}
              <ActionButton action={channelHandoverAction} id={channel.id} fields={{ step: "reopen" }} variant="ghost" size="sm" className="rounded-full">
                <Undo2Icon />
                {t("Back to waiting")}
              </ActionButton>
            </>
          ) : null}
        </div>
      </div>
    </li>
  );
}
