import { CheckIcon, Undo2Icon, XIcon } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/action-form";
import { LocaleLink } from "@/components/i18n-provider";
import { DetailsReveal } from "@/components/telegram/details-reveal";
import { ReceiptZoom } from "@/components/telegram/receipt-zoom";
import { SellerSelect } from "@/components/telegram/seller-select";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  approveTelegramPaymentAction,
  decideTelegramRefundAction,
  rejectTelegramPaymentAction,
  requestTelegramRefundAction,
  undoTelegramPaymentAction,
  updateTelegramPaymentAction,
} from "@/lib/actions";
import { formatDateTime, formatPrice } from "@/lib/catalog";
import type { T } from "@/lib/i18n";
import { COMMISSION_PERCENT, paymentNet } from "@/lib/telegram/payment-math";
import type { DecidedPayment, PaymentToCheck, PendingRefund, Seller } from "@/lib/telegram/payments";

function Detail({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) {
  if (!value) return null;
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-muted-foreground">{label}:</dt>
      <dd dir={mono ? "ltr" : undefined} className={mono ? "font-mono break-all" : "break-words"}>
        {value}
      </dd>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

export function PaymentToCheckCard({
  t,
  payment,
  sellers,
  defaultSeller,
  manager,
  showDetails,
}: {
  t: T;
  payment: PaymentToCheck;
  sellers: Seller[];
  defaultSeller: string;
  manager: boolean;
  showDetails: boolean;
}) {
  const { receipt } = payment;
  const field = (name: string) => `${name}-${payment.messageId}`;
  const name = (
    <LocaleLink href={`/admin/telegram/${payment.chat.id}`} className="truncate font-semibold hover:underline">
      {payment.customerName ?? payment.chat.name}
    </LocaleLink>
  );
  return (
    <li className="flex flex-col gap-4 rounded-xl bg-card/70 p-4 ring-1 ring-foreground/10 sm:flex-row sm:p-6">
      <ReceiptZoom messageId={payment.messageId} isImage={payment.isImage} />

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {showDetails ? (
              <DetailsReveal header={name}>
                <dl className="grid gap-1 text-sm">
                  <Detail label={t("Telegram")} value={payment.chat.username ? `@${payment.chat.username}` : null} mono />
                  <Detail label={t("Phone")} value={payment.phones.join(", ")} mono />
                  <Detail label={t("Email")} value={payment.emails.join(", ")} mono />
                  <Detail label={t("Accounts")} value={payment.accounts.join(" · ")} />
                  <Detail label={t("Payer")} value={receipt.payerName} />
                  <Detail label={t("Paid to")} value={[receipt.recipientName, receipt.recipientAccount].filter(Boolean).join(" · ")} />
                  <Detail label={t("Transaction number")} value={receipt.transactionId} mono />
                  <Detail label={t("Date on receipt")} value={receipt.paidAt} />
                  <Detail label={t("Message")} value={payment.caption} />
                </dl>
              </DetailsReveal>
            ) : (
              name
            )}
            <span className="text-xs text-muted-foreground">
              {formatDateTime(payment.sentAt)}
              {receipt.provider ? ` · ${receipt.provider}` : ""}
              {payment.item ? ` · ${payment.item}` : ""}
            </span>
          </div>
          <span className="text-xl font-semibold text-primary">{receipt.amountEtb === null ? "—" : formatPrice(t, receipt.amountEtb)}</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {receipt.toCompany === true ? <Badge>{t("To our account")}</Badge> : null}
          {receipt.toCompany === false ? <Badge variant="destructive">{t("To another account")}</Badge> : null}
          {receipt.toCompany === null ? <Badge variant="outline">{t("Account not confirmed")}</Badge> : null}
          {payment.duplicate ? <Badge variant="destructive">{t("This transaction number was already approved")}</Badge> : null}
        </div>

        <ActionForm action={approveTelegramPaymentAction} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-4">
          <input type="hidden" name="id" value={payment.messageId} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field id={field("amount")} label={t("Money that came in (birr)")}>
              <Input id={field("amount")} name="amountEtb" type="number" min={1} required inputMode="numeric" defaultValue={receipt.amountEtb ?? payment.dealAmountEtb ?? ""} />
            </Field>
            <Field id={field("profit")} label={t("Our profit from it (birr)")}>
              <Input id={field("profit")} name="profitEtb" type="number" min={0} inputMode="numeric" placeholder="0" />
            </Field>
            <Field id={field("seller")} label={t("Sold by")}>
              <SellerSelect id={field("seller")} sellers={sellers} defaultValue={defaultSeller} />
            </Field>
            <Field id={field("item")} label={t("What was sold")}>
              <Input id={field("item")} name="item" maxLength={300} defaultValue={payment.item} />
            </Field>
          </div>
          <Field id={field("note")} label={t("Note (optional)")}>
            <Input id={field("note")} name="note" maxLength={500} />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SubmitButton className="w-fit">
              <CheckIcon data-icon="inline-start" />
              {t("Money received: approve")}
            </SubmitButton>
            <span className="text-xs text-muted-foreground">{t("The seller gets {percent}% of the profit.", { percent: COMMISSION_PERCENT })}</span>
          </div>
        </ActionForm>
        {manager ? (
          <ActionButton action={rejectTelegramPaymentAction} id={payment.messageId} variant="ghost" size="sm" className="w-fit text-destructive">
            <XIcon data-icon="inline-start" />
            {t("Not received")}
          </ActionButton>
        ) : null}
      </div>
    </li>
  );
}

const refundVariant = { PENDING: "secondary", APPROVED: "destructive", REJECTED: "outline" } as const;
const refundLabel = { PENDING: "Waiting for the admin", APPROVED: "Refunded", REJECTED: "Declined" } as const;

/** የጸደቀ ክፍያ፦ መጠኑ፣ ተመላሹ፣ ትርፉ፣ ሻጩና ኮሚሽኑ፤ ተመላሽ መጠየቅ፣ (አድሚን) ማስተካከልና መቀልበስ። */
export function ApprovedPaymentRow({ t, payment, sellers, manager }: { t: T; payment: DecidedPayment; sellers: Seller[]; manager: boolean }) {
  const messageId = payment.message.id;
  const field = (name: string) => `${name}-${messageId}`;
  const net = paymentNet(payment);
  const left = payment.amountEtb - payment.refundedEtb;
  const isImage = payment.message.mediaType === "photo" || Boolean(payment.message.mimeType?.startsWith("image/"));
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-card/70 p-4 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <LocaleLink href={`/admin/telegram/${payment.message.chat.id}`} className="font-semibold hover:underline">
              {payment.message.chat.name}
            </LocaleLink>
            {payment.item ? <span className="text-muted-foreground">· {payment.item}</span> : null}
            {net.fullyRefunded ? <Badge variant="destructive">{t("Fully refunded")}</Badge> : null}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("Sold by {name}", { name: payment.sellerName || t("Not chosen") })} · {formatDateTime(payment.paidAt)} · {t("Approved by {name}", { name: payment.decidedByName })}
            {payment.note ? ` · ${payment.note}` : ""}
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5 text-end">
          <span className="font-semibold">{formatPrice(t, net.received)}</span>
          {net.refunded > 0 ? (
            <span className="text-xs text-destructive">
              {t("Refunded")}: −{formatPrice(t, net.refunded)}
            </span>
          ) : null}
          <span className={net.profit < 0 ? "text-xs text-destructive" : "text-xs text-[#7bc862]"}>
            {t("Profit")}: {formatPrice(t, net.profit)}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("Commission ({percent}%)", { percent: COMMISSION_PERCENT })}: {formatPrice(t, net.commission)}
          </span>
        </div>
      </div>

      {payment.refunds.length > 0 ? (
        <ul className="flex flex-col gap-1 text-xs">
          {payment.refunds.map((refund) => (
            <li key={refund.id} className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <Badge variant={refundVariant[refund.status]}>{t(refundLabel[refund.status])}</Badge>
              <span className="font-medium text-foreground">{formatPrice(t, refund.amountEtb)}</span>
              <span>{refund.reason}</span>
              <span>
                · {refund.requestedByName} · {formatDateTime(refund.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <details>
        <summary className="cursor-pointer text-xs font-medium text-primary">{manager ? t("Receipt, refund and edit") : t("Receipt and refund")}</summary>
        <div className="flex flex-col gap-4 pt-3">
          <ReceiptZoom messageId={messageId} isImage={isImage} className="sm:w-32 [&_img]:h-32" />

          {left > 0 ? (
            <ActionForm action={requestTelegramRefundAction} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3">
              <input type="hidden" name="id" value={payment.id} />
              <p className="text-xs text-muted-foreground">
                {manager ? t("A refund you enter is taken off the money and the profit right away.") : t("Your request goes to the admin. When approved, it is taken off the money and the profit.")}
              </p>
              <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
                <Field id={field("refund")} label={t("Refund (birr)")}>
                  <Input id={field("refund")} name="amountEtb" type="number" min={1} max={left} required defaultValue={left} />
                </Field>
                <Field id={field("reason")} label={t("Reason")}>
                  <Input id={field("reason")} name="reason" required minLength={2} maxLength={300} />
                </Field>
                <SubmitButton size="sm" variant="outline" className="w-fit">
                  {manager ? t("Record refund") : t("Request refund")}
                </SubmitButton>
              </div>
            </ActionForm>
          ) : null}

          {manager ? (
            <>
              <ActionForm action={updateTelegramPaymentAction} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5 xl:items-end">
                <input type="hidden" name="id" value={messageId} />
                <input type="hidden" name="note" value={payment.note} />
                <Field id={field("amount")} label={t("Money that came in (birr)")}>
                  <Input id={field("amount")} name="amountEtb" type="number" min={1} required defaultValue={payment.amountEtb} />
                </Field>
                <Field id={field("profit")} label={t("Our profit from it (birr)")}>
                  <Input id={field("profit")} name="profitEtb" type="number" min={0} defaultValue={payment.profitEtb} />
                </Field>
                <Field id={field("seller")} label={t("Sold by")}>
                  <SellerSelect id={field("seller")} sellers={sellers} defaultValue={payment.sellerKey} />
                </Field>
                <Field id={field("item")} label={t("What was sold")}>
                  <Input id={field("item")} name="item" maxLength={300} defaultValue={payment.item} />
                </Field>
                <SubmitButton size="sm" className="w-fit">
                  {t("Save")}
                </SubmitButton>
              </ActionForm>
              <ActionButton action={undoTelegramPaymentAction} id={messageId} variant="ghost" size="sm" className="w-fit text-destructive">
                <Undo2Icon data-icon="inline-start" />
                {t("Undo approval")}
              </ActionButton>
            </>
          ) : null}
        </div>
      </details>
    </li>
  );
}

/** ሰራተኛ የጠየቀው ተመላሽ፦ አድሚኑ ያጸድቃል ወይም አይቀበልም፤ ሰራተኛው የራሱን ሁኔታ ብቻ ያያል። */
export function RefundRequestRow({ t, refund, manager }: { t: T; refund: PendingRefund; manager: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card/70 p-4 text-sm ring-1 ring-primary/30">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{formatPrice(t, refund.amountEtb)}</span>
          <LocaleLink href={`/admin/telegram/${refund.payment.message.chat.id}`} className="hover:underline">
            {refund.payment.message.chat.name}
          </LocaleLink>
          {refund.payment.item ? <span className="text-muted-foreground">· {refund.payment.item}</span> : null}
        </span>
        <span className="text-xs text-muted-foreground">
          {refund.reason} · {t("Asked by {name}", { name: refund.requestedByName })} · {formatDateTime(refund.createdAt)} · {t("Paid")}: {formatPrice(t, refund.payment.amountEtb)}
        </span>
      </span>
      {manager ? (
        <span className="flex items-center gap-2">
          <ActionButton action={decideTelegramRefundAction} id={refund.id} fields={{ approve: "true" }} size="sm">
            {t("Approve refund")}
          </ActionButton>
          <ActionButton action={decideTelegramRefundAction} id={refund.id} fields={{ approve: "false" }} variant="ghost" size="sm" className="text-destructive">
            {t("Decline")}
          </ActionButton>
        </span>
      ) : (
        <Badge variant="secondary">{t("Waiting for the admin")}</Badge>
      )}
    </li>
  );
}

/** "አልገባም" የተባለ ደረሰኝ (አድሚን ብቻ ያያል)፦ በስህተት ከሆነ ይቀለበሳል። */
export function RejectedPaymentRow({ t, payment }: { t: T; payment: DecidedPayment }) {
  const isImage = payment.message.mediaType === "photo" || Boolean(payment.message.mimeType?.startsWith("image/"));
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card/70 p-4 text-sm ring-1 ring-foreground/10">
      <span className="flex min-w-0 items-center gap-3">
        <ReceiptZoom messageId={payment.message.id} isImage={isImage} className="w-14 sm:w-14 [&_img]:h-14" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <LocaleLink href={`/admin/telegram/${payment.message.chat.id}`} className="font-medium hover:underline">
            {payment.message.chat.name}
          </LocaleLink>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(payment.paidAt)} · {payment.decidedByName}
          </span>
        </span>
      </span>
      <ActionButton action={undoTelegramPaymentAction} id={payment.message.id} variant="outline" size="sm">
        <Undo2Icon data-icon="inline-start" />
        {t("Undo")}
      </ActionButton>
    </li>
  );
}
