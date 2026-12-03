"use client";

import { useState } from "react";
import { ExternalLinkIcon, FileTextIcon, MinimizeIcon, RotateCcwIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const STEPS = [1, 1.5, 2, 3, 4];

/**
 * የደረሰኙ ፎቶ፦ ሲነካ በዚያው ገጽ ላይ ትልቅ ሆኖ ይከፈታል፤ ማጉላት/ማሳነስ እና መዝጋት (ሚኒማይዝ) ይቻላል።
 * ፎቶው ፎቶ ካልሆነ (PDF) በአዲስ ትር ይከፈታል።
 */
export function ReceiptZoom({ messageId, isImage, className }: { messageId: string; isImage: boolean; className?: string }) {
  const t = useT();
  const [step, setStep] = useState(0);
  const src = `/api/telegram/media/${messageId}`;

  if (!isImage) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className={cn("flex h-40 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-muted/50 text-sm text-primary ring-1 ring-foreground/10 sm:w-40", className)}
      >
        <FileTextIcon className="size-5" />
        {t("Open receipt")}
      </a>
    );
  }

  const scale = STEPS[step];
  return (
    <Dialog onOpenChange={(open) => (open ? null : setStep(0))}>
      <DialogTrigger
        render={
          <button
            type="button"
            title={t("Open full size")}
            className={cn("block w-full shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/10 transition hover:ring-primary/60 sm:w-40", className)}
          />
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ፎቶው ፈቃድ በሚጠይቅ API ይመጣል */}
        <img src={src} alt={t("Payment receipt")} loading="lazy" className="h-48 w-full object-contain" />
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="flex h-[92dvh] w-[96vw] max-w-[96vw] flex-col gap-3 p-3 sm:max-w-[96vw] lg:max-w-5xl">
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="truncate text-sm">{t("Payment receipt")}</DialogTitle>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={t("Zoom out")} title={t("Zoom out")} disabled={step === 0} onClick={() => setStep((value) => Math.max(0, value - 1))}>
              <ZoomOutIcon />
            </Button>
            <span className="w-12 text-center text-xs text-muted-foreground tabular-nums">{Math.round(scale * 100)}%</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("Zoom in")}
              title={t("Zoom in")}
              disabled={step === STEPS.length - 1}
              onClick={() => setStep((value) => Math.min(STEPS.length - 1, value + 1))}
            >
              <ZoomInIcon />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={t("Reset zoom")} title={t("Reset zoom")} disabled={step === 0} onClick={() => setStep(0)}>
              <RotateCcwIcon />
            </Button>
            <a href={`${src}?full=1`} target="_blank" rel="noreferrer" aria-label={t("Open original")} title={t("Open original")} className="p-1.5 text-muted-foreground hover:text-foreground">
              <ExternalLinkIcon className="size-4" />
            </a>
            <DialogClose render={<Button variant="outline" size="sm" />}>
              <MinimizeIcon data-icon="inline-start" />
              {t("Minimize")}
            </DialogClose>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-muted/40">
          {/* ሲነካ ይጎላል፣ እንደገና ሲነካ ወደ መጀመሪያው ይመለሳል */}
          <button type="button" onClick={() => setStep((value) => (value === 0 ? 2 : 0))} className={cn("block", step === 0 ? "size-full cursor-zoom-in" : "cursor-zoom-out")} style={step === 0 ? undefined : { width: `${scale * 100}%` }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ፎቶው ፈቃድ በሚጠይቅ API ይመጣል */}
            <img src={`${src}?full=1`} alt={t("Payment receipt")} className={cn(step === 0 ? "size-full object-contain" : "h-auto w-full")} />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
