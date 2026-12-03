import { LocaleLink } from "@/components/i18n-provider";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { localePath, type Locale, type T } from "@/lib/i18n";
import { presetLabels, RANGE_PRESETS, type DateRange } from "@/lib/telegram/school-range";
import { cn } from "@/lib/utils";

/** የቀን ማጣሪያ (ዛሬ፣ ሳምንት፣ ወር…) እና ከ…እስከ፤ ምርጫው በአድራሻው (?range= ወይም ?from=&to=) ይቀመጣል። */
export function RangePicker({ t, locale, range, path }: { t: T; locale: Locale; range: DateRange; path: string }) {
  return (
    <section aria-label={t("Date range")} className="flex flex-wrap items-end justify-between gap-4 rounded-xl bg-card/70 p-4 ring-1 ring-foreground/10">
      <div className="flex flex-wrap gap-2">
        {RANGE_PRESETS.map((preset) => (
          <LocaleLink
            key={preset}
            href={`${path}?range=${preset}`}
            aria-current={range.preset === preset ? "true" : undefined}
            className={cn(
              "rounded-xl px-3 py-1.5 text-sm ring-1 transition-colors",
              range.preset === preset ? "bg-primary text-primary-foreground ring-primary" : "text-muted-foreground ring-foreground/15 hover:text-foreground"
            )}
          >
            {t(presetLabels[preset])}
          </LocaleLink>
        ))}
      </div>
      <form action={localePath(locale, path)} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="range-from">{t("From")}</Label>
          <Input id="range-from" name="from" type="date" defaultValue={range.fromKey} required className="w-40" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="range-to">{t("To")}</Label>
          <Input id="range-to" name="to" type="date" defaultValue={range.toKey} required className="w-40" />
        </div>
        <button type="submit" className={buttonVariants({ variant: "outline" })}>
          {t("Show")}
        </button>
      </form>
    </section>
  );
}
