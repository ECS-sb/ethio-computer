import { CheckIcon, ExternalLinkIcon, FileTextIcon, Undo2Icon, XIcon } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/action-form";
import { LocaleLink } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { approveTelegramPaymentAction, rejectTelegramPaymentAction, undoTelegramPaymentAction, updateTelegramPaymentAction } from "@/lib/actions";
import { formatDateTime, formatPrice } from "@/lib/catalog";
import type { T } from "@/lib/i18n";
import type { ApprovedPayment, PaymentToCheck } from "@/lib/telegram/payments";

/** የደረሰኙ ፎቶ (ሲነካ ኦሪጅናሉ በአዲስ ትር ይከፈታል)፤ ፎቶ ካልሆነ (PDF) የመክፈቻ ሊንክ። */
function ReceiptImage({ t, payment }: { t: T; payment: PaymentToCheck }) {
  const src = `/api/telegram/media/${payment.messageId}`;
  if (!payment.isImage) {
    return (
      <a href={src} target="_blank" rel="noreferrer" className="flex h-40 w-full items-center justify-center gap-2 rounded-xl bg-muted/50 text-sm text-primary ring-1 ring-foreground/10 sm:w-48">
        <FileTextIcon className="size-5" />
        {t("Open receipt")}
      </a>
    );
  }
  return (
    <a href={`${src}?full=1`} target="_blank" rel="noreferrer" className="block shrink-0" title={t("Open full size")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ፎቶው ፈቃድ በሚጠይቅ API ይመጣል */}
      <img src={src} alt={t("Payment receipt")} loading="lazy" className="h-56 w-full rounded-xl bg-muted object-contain ring-1 ring-foreground/10 sm:w-48" />
    </a>
  );
}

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

export function PaymentToCheckCard({ t, payment }: { t: T; payment: PaymentToCheck }) {
  const { receipt } = payment;
  const field = (name: string) => `${name}-${payment.messageId}`;
  return (
    <li className="flex flex-col gap-4 rounded-xl bg-card/70 p-6 ring-1 ring-foreground/10 sm:flex-row">
      <ReceiptImage t={t} payment={payment} />

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <LocaleLink href={`/admin/telegram/${payment.chat.id}`} className="font-semibold hover:underline">
              {payment.customerName ?? payment.chat.name}
            </LocaleLink>
            <span className="text-xs text-muted-foreground">
              {payment.chat.username ? <span dir="ltr">@{payment.chat.username} · </span> : null}
              {formatDateTime(payment.sentAt)}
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

        <dl className="grid gap-1 text-sm sm:grid-cols-2">
          <Detail label={t("Phone")} value={payment.phones.join(", ")} mono />
          <Detail label={t("Email")} value={payment.emails.join(", ")} mono />
          <Detail label={t("Paid with")} value={receipt.provider} />
          <Detail label={t("Payer")} value={receipt.payerName} />
          <Detail label={t("Paid to")} value={[receipt.recipientName, receipt.recipientAccount].filter(Boolean).join(" · ")} />
          <Detail label={t("Transaction number")} value={receipt.transactionId} mono />
          <Detail label={t("Date on receipt")} value={receipt.paidAt} />
          <Detail label={t("What they bought")} value={payment.item} />
          <Detail label={t("Message")} value={payment.caption} />
        </dl>

        <ActionForm action={approveTelegramPaymentAction} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-4">
          <input type="hidden" name="id" value={payment.messageId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("amount")}>{t("Money that came in (birr)")}</Label>
              <Input id={field("amount")} name="amountEtb" type="number" min={1} required inputMode="numeric" defaultValue={receipt.amountEtb ?? payment.dealAmountEtb ?? ""} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("profit")}>{t("Our profit from it (birr)")}</Label>
              <Input id={field("profit")} name="profitEtb" type="number" min={0} inputMode="numeric" placeholder="0" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("item")}>{t("What was sold")}</Label>
              <Input id={field("item")} name="item" maxLength={300} defaultValue={payment.item} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("note")}>{t("Note (optional)")}</Label>
              <Input id={field("note")} name="note" maxLength={500} />
            </div>
          </div>
          <SubmitButton className="w-fit">
            <CheckIcon data-icon="inline-start" />
            {t("Money received: approve")}
          </SubmitButton>
        </ActionForm>
        <ActionButton action={rejectTelegramPaymentAction} id={payment.messageId} variant="ghost" size="sm" className="w-fit text-destructive">
          <XIcon data-icon="inline-start" />
          {t("Not received")}
        </ActionButton>
      </div>
    </li>
  );
}

/** የጸደቀ ክፍያ፦ መጠኑ፣ ትርፉ፣ ማን እንዳጸደቀው፤ ማስተካከልና መቀልበስ ይቻላል። */
export function ApprovedPaymentRow({ t, payment }: { t: T; payment: ApprovedPayment }) {
  const messageId = payment.message.id;
  const field = (name: string) => `${name}-${messageId}`;
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-card/70 p-4 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <LocaleLink href={`/admin/telegram/${payment.message.chat.id}`} className="font-semibold hover:underline">
              {payment.message.chat.name}
            </LocaleLink>
            {payment.item ? <span className="text-muted-foreground">· {payment.item}</span> : null}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(payment.paidAt)} · {t("Approved by {name}", { name: payment.decidedByName })}
            {payment.note ? ` · ${payment.note}` : ""}
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="font-semibold">{formatPrice(t, payment.amountEtb)}</span>
          <span className="text-xs text-[#7bc862]">
            {t("Profit")}: {formatPrice(t, payment.profitEtb)}
          </span>
        </div>
      </div>
      <details>
        <summary className="cursor-pointer text-xs font-medium text-primary">{t("Edit")}</summary>
        <div className="flex flex-col gap-3 pt-3">
          <a href={`/api/telegram/media/${messageId}?full=1`} target="_blank" rel="noreferrer" className="flex w-fit items-center gap-1 text-xs text-primary hover:underline">
            <ExternalLinkIcon className="size-3.5" />
            {t("Open receipt")}
          </a>
          <ActionForm action={updateTelegramPaymentAction} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <input type="hidden" name="id" value={messageId} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("amount")}>{t("Money that came in (birr)")}</Label>
              <Input id={field("amount")} name="amountEtb" type="number" min={1} required defaultValue={payment.amountEtb} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("profit")}>{t("Our profit from it (birr)")}</Label>
              <Input id={field("profit")} name="profitEtb" type="number" min={0} defaultValue={payment.profitEtb} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("item")}>{t("What was sold")}</Label>
              <Input id={field("item")} name="item" maxLength={300} defaultValue={payment.item} />
            </div>
            <input type="hidden" name="note" value={payment.note} />
            <SubmitButton size="sm" className="w-fit">
              {t("Save")}
            </SubmitButton>
          </ActionForm>
          <ActionButton action={undoTelegramPaymentAction} id={messageId} variant="ghost" size="sm" className="w-fit text-destructive">
            <Undo2Icon data-icon="inline-start" />
            {t("Undo approval")}
          </ActionButton>
        </div>
      </details>
    </li>
  );
}

/** "አልገባም" የተባለ ደረሰኝ፦ በስህተት ከሆነ ይቀለበሳል። */
export function RejectedPaymentRow({ t, payment }: { t: T; payment: ApprovedPayment }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card/70 p-4 text-sm ring-1 ring-foreground/10">
      <span className="flex min-w-0 flex-col gap-0.5">
        <LocaleLink href={`/admin/telegram/${payment.message.chat.id}`} className="font-medium hover:underline">
          {payment.message.chat.name}
        </LocaleLink>
        <span className="text-xs text-muted-foreground">
          {formatDateTime(payment.paidAt)} · {payment.decidedByName}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <a href={`/api/telegram/media/${payment.message.id}?full=1`} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">
          {t("Open receipt")}
        </a>
        <ActionButton action={undoTelegramPaymentAction} id={payment.message.id} variant="outline" size="sm">
          <Undo2Icon data-icon="inline-start" />
          {t("Undo")}
        </ActionButton>
      </span>
    </li>
  );
}
