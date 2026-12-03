"use client";

import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";

/** የደንበኛው ዝርዝር ቦታ እንዳይዝ ተደብቆ ይቆያል፤ ከስሙ ጎን ያለውን የአይን ምልክት ሲነኩ ይታያል። */
export function DetailsReveal({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-center gap-1">
        {header}
        <Button
          type="button"
          variant={open ? "secondary" : "ghost"}
          size="icon-sm"
          aria-expanded={open}
          aria-label={open ? t("Hide customer details") : t("Customer details")}
          title={open ? t("Hide customer details") : t("Customer details")}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <EyeOffIcon /> : <EyeIcon />}
        </Button>
      </div>
      {open ? <div className="rounded-xl bg-muted/50 p-3">{children}</div> : null}
    </div>
  );
}
