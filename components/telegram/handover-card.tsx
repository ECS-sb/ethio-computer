import { ArrowLeftRightIcon, CheckIcon, ColumnsIcon, ExternalLinkIcon, LoaderIcon, RotateCcwIcon, Undo2Icon, UnlinkIcon } from "lucide-react";
import { ActionButton } from "@/components/action-form";
import { LocaleLink } from "@/components/i18n-provider";
import { candidateLabel } from "@/components/telegram/channel-card";
import { ChannelEditDialog, ChannelLinkDialog } from "@/components/telegram/channel-dialogs";
import { DetailsReveal } from "@/components/telegram/details-reveal";
import { HandoverTimer } from "@/components/telegram/handover-timer";
import { ReceiptZoom } from "@/components/telegram/receipt-zoom";
import { Badge } from "@/components/ui/badge";
import { channelHandoverAction, unlinkTelegramChannelAction } from "@/lib/actions";
import { formatDateTime, formatPrice } from "@/lib/catalog";
import type { T } from "@/lib/i18n";
import { channelMoney } from "@/lib/telegram/channels";
import type { PersonDetails } from "@/lib/telegram/handover-details";
import { channelStatusLabels } from "@/lib/telegram/labels";
import type { ChannelRow } from "@/lib/telegram/queries";
import { cn } from "@/lib/utils";

function hrefFor(link: string): string {
  return /^https?:\/\//i.test(link) ? link : link.startsWith("@") ? "" : `https://${link}`;
}

function DetailRow({ label, values, ltr = true }: { label: string; values: string[]; ltr?: boolean }) {
  if (values.length === 0) return null;
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-baseline gap-2">
      <span className="text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">{label}</span>
      <span className="flex min-w-0 flex-col">
        {values.map((value) => (
          <span key={value} dir={ltr ? "ltr" : "auto"} className="text-start text-xs break-all select-all">
            {value}
          </span>
        ))}
      </span>
    </div>
  );
}

function PersonDetailsBody({ t, title, details, extraLinks }: { t: T; title: string; details: PersonDetails | undefined; extraLinks: string[] }) {
  const links = [...new Set([...extraLinks, ...(details?.links ?? [])])];
  const empty = !details || (!details.username && !details.phones.length && !details.emails.length && !details.banks.length && !links.length && !details.receipts.length);
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-foreground/[0.03] p-4 ring-1 ring-foreground/10">
      <span className="text-xs font-semibold text-primary">{title}</span>
      {empty ? <p className="text-xs text-muted-foreground">{t("No details found in the chat yet.")}</p> : null}
      {details?.username ? (
        <DetailRow label={t("Username")} values={[`@${details.username}`]} />
      ) : null}
      <DetailRow label={t("Phone")} values={details?.phones ?? []} />
      <DetailRow label={t("Bank account")} values={details?.banks ?? []} />
      <DetailRow label={t("Email")} values={details?.emails ?? []} />
      <DetailRow label={t("Channel link")} values={links} />
      {details && details.receipts.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">{t("Payment screenshots")}</span>
          <div className="flex flex-wrap gap-2">
            {details.receipts.map((receipt) => (
              <div key={receipt.messageId} className="flex w-24 flex-col gap-1">
                <ReceiptZoom messageId={receipt.messageId} isImage={receipt.isImage} className="[&_img]:h-24" />
                <span className="text-[0.65rem] text-muted-foreground">
                  {receipt.amountEtb === null ? "" : formatPrice(t, receipt.amountEtb)} {receipt.incoming ? "" : `· ${t("We sent")}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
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
  const name = chat ? (
    <LocaleLink href={`/admin/telegram/${chat.id}`} className="truncate font-semibold hover:text-primary hover:underline">
      {chat.name}
    </LocaleLink>
  ) : (
    <span className="text-muted-foreground">{empty}</span>
  );
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 self-stretch rounded-xl bg-foreground/[0.03] p-4 ring-1 ring-foreground/10">
      <span className="text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">{label}</span>
      {name}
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
  candidates,
  details,
  showDetails,
}: {
  t: T;
  channel: ChannelRow;
  now: number;
  showMoney: boolean;
  isAdmin: boolean;
  candidates: { sellerOnly: ChannelRow[]; buyerOnly: ChannelRow[] };
  details: Map<string, PersonDetails>;
  showDetails: boolean;
}) {
  const money = channelMoney(channel);
  const inMoney = channel.buyerPaidEtb ?? channel.salePrice;
  const outMoney = channel.paidToSellerEtb ?? channel.purchasePrice;
  const waiting = channel.saleStatus === "PAID";
  const realized = money.realized;
  const started = Boolean(channel.handoverStartedAt);
  const linked = Boolean(channel.sellerChat && channel.buyerChat);
  const href = channel.link ? hrefFor(channel.link) : "";
  const openStatus = channel.saleStatus ?? channel.sourceStatus ?? "NEGOTIATING";
  const status = !realized
    ? { label: t(channelStatusLabels[openStatus]), className: "bg-foreground/5 text-muted-foreground ring-foreground/15" }
    : waiting
      ? started
        ? { label: t("In progress"), className: "bg-primary/15 text-primary ring-primary/40" }
        : { label: t("Waiting for handover"), className: "bg-destructive/10 text-destructive ring-destructive/30" }
      : channel.saleStatus === "DELIVERED"
        ? { label: t("Handed over"), className: "bg-[#7bc862]/15 text-[#7bc862] ring-[#7bc862]/40" }
        : { label: t("Refunded"), className: "bg-destructive/10 text-destructive ring-destructive/30" };
  const label = (item: ChannelRow) => ({ id: item.id, label: candidateLabel(t, item) });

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
          <span className="text-xs text-muted-foreground">
            {channel.soldAt ? t("Paid at {time}", { time: formatDateTime(channel.soldAt) }) : t("Last message {time}", { time: formatDateTime(channel.lastActivityAt) })}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className={cn("rounded-full px-3 py-1 text-xs font-semibold ring-1", status.className)}>{status.label}</span>
          {realized && channel.soldAt && channel.saleStatus !== "REFUNDED" ? (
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

      {/* ገዢውና ሻጩ ጎን ለጎን፤ በመሃል ትርፉ */}
      <div className="grid items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr] lg:grid-cols-[1fr_auto_1fr_auto]">
        <Person
          t={t}
          label={t("Buyer")}
          chat={channel.buyerChat}
          money={inMoney}
          moneyLabel={channel.buyerPaidEtb === null ? t("Price") : t("Money in")}
          empty={t("Not linked yet")}
          action={!channel.buyerChat ? <ChannelLinkDialog channelId={channel.id} needs="buyer" candidates={candidates.buyerOnly.map(label)} /> : null}
        />
        <ArrowLeftRightIcon className="size-5 shrink-0 self-center justify-self-center text-primary" />
        <Person
          t={t}
          label={t("Seller")}
          chat={channel.sellerChat}
          money={showMoney ? outMoney : null}
          moneyLabel={channel.paidToSellerEtb === null ? t("Bought for") : t("Sent to seller")}
          empty={t("Not linked yet")}
          action={!channel.sellerChat ? <ChannelLinkDialog channelId={channel.id} needs="seller" candidates={candidates.sellerOnly.map(label)} /> : null}
        />
        {showMoney ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-foreground/[0.03] px-5 py-3 ring-1 ring-foreground/10 sm:col-span-3 lg:col-span-1 lg:min-w-32">
            <span className="text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">{t("Profit")}</span>
            <span className={cn("text-lg font-semibold", money.profit === null ? "text-muted-foreground" : money.profit < 0 ? "text-destructive" : "text-[#7bc862]")}>
              {money.profit === null ? "—" : formatPrice(t, money.profit)}
            </span>
            {money.refunded > 0 ? <span className="text-xs text-destructive">{t("Refunded: {amount}", { amount: formatPrice(t, money.refunded) })}</span> : null}
            {money.missingCost ? <span className="text-center text-[0.65rem] text-destructive">{t("Add the price it was bought for")}</span> : null}
          </div>
        ) : null}
      </div>

      {/* አንድ የአይን ምልክት፦ የገዢውና የሻጩ ዝርዝር ጎን ለጎን */}
      {showDetails && (channel.buyerChat || channel.sellerChat) ? (
        <DetailsReveal header={<span className="text-xs font-medium text-muted-foreground">{t("Buyer and seller details")}</span>}>
          <div className="grid gap-2 sm:grid-cols-2">
            <PersonDetailsBody
              t={t}
              title={`${t("Buyer")}${channel.buyerChat ? ` · ${channel.buyerChat.name}` : ""}`}
              details={channel.buyerChat ? details.get(channel.buyerChat.id) : undefined}
              extraLinks={[]}
            />
            <PersonDetailsBody
              t={t}
              title={`${t("Seller")}${channel.sellerChat ? ` · ${channel.sellerChat.name}` : ""}`}
              details={channel.sellerChat ? details.get(channel.sellerChat.id) : undefined}
              extraLinks={channel.link ? [channel.link] : []}
            />
          </div>
        </DetailsReveal>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {linked ? (
            <LocaleLink href={`/admin/telegram/channels/${channel.id}`} className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-primary/40 hover:bg-primary/10">
              <ColumnsIcon className="size-3.5" />
              {t("Both chats side by side")}
            </LocaleLink>
          ) : null}
          {linked ? (
            <ActionButton action={unlinkTelegramChannelAction} id={channel.id} variant="ghost" size="xs" title={t("Unlink")}>
              <UnlinkIcon />
              {t("Unlink")}
            </ActionButton>
          ) : null}
          {showMoney ? (
            <ChannelEditDialog
              channel={{
                id: channel.id,
                title: channel.title,
                purchasePrice: channel.purchasePrice,
                paidToSellerEtb: channel.paidToSellerEtb,
                sourceStatus: channel.sourceStatus,
                salePrice: channel.salePrice,
                buyerPaidEtb: channel.buyerPaidEtb,
                refundedEtb: channel.refundedEtb,
                saleStatus: channel.saleStatus,
              }}
            />
          ) : null}
        </div>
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
          ) : realized && isAdmin ? (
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
