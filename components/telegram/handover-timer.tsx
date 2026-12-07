"use client";

import { useEffect, useState } from "react";
import { TimerIcon } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import type { T } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2 ቀን 5 ሰዓት"፣ "3 ሰዓት 12 ደቂቃ"፣ "8 ደቂቃ"። */
export function formatDuration(t: T, ms: number): string {
  const safe = Math.max(0, ms);
  const days = Math.floor(safe / DAY);
  const hours = Math.floor((safe % DAY) / HOUR);
  const minutes = Math.floor((safe % HOUR) / MINUTE);
  if (days > 0) return t("{days}d {hours}h", { days, hours });
  if (hours > 0) return t("{hours}h {minutes}m", { hours, minutes });
  return t("{minutes}m", { minutes });
}

/**
 * ገዢው ከከፈለበት ሰዓት ጀምሮ የሚቆጥር ሰዓት። `to` ሲኖር (ተረክቦ ሲጨርስ) ይቆማል፤ ካልሆነ በየደቂቃው ይጨምራል።
 * ከ6 ሰዓት በላይ ወርቃማ፣ ከአንድ ቀን በላይ ቀይ ይሆናል። `now` ከሰርቨሩ ይመጣል (ገጹ ሲከፈት እንዳይዘል)።
 */
export function HandoverTimer({ from, to, now, className }: { from: string; to?: string | null; now: number; className?: string }) {
  const t = useT();
  const [current, setCurrent] = useState(now);
  useEffect(() => {
    if (to) return;
    const timer = setInterval(() => setCurrent(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [to]);
  const end = to ? new Date(to).getTime() : current;
  const elapsed = end - new Date(from).getTime();
  const tone = to ? "text-[#7bc862]" : elapsed >= DAY ? "text-destructive" : elapsed >= 6 * HOUR ? "text-primary" : "text-[#7bc862]";
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-semibold tabular-nums", tone, className)}>
      <TimerIcon className="size-4 shrink-0" />
      {formatDuration(t, elapsed)}
    </span>
  );
}
