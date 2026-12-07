// የርክክብ ጊዜ ጽሑፍ (ሰርቨሩም ብራውዘሩም ይጠቀሙበታል)። ምንም database አይጠቀምም።
import type { T } from "@/lib/i18n";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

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
