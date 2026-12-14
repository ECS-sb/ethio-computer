"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BadgeCheckIcon,
  BadgeDollarSignIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  CreditCardIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlagIcon,
  GraduationCapIcon,
  HandshakeIcon,
  KeyRoundIcon,
  LockIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  MegaphoneIcon,
  MenuIcon,
  MessageCircleIcon,
  PieChartIcon,
  ReceiptIcon,
  SearchIcon,
  SendIcon,
  SmartphoneIcon,
  StoreIcon,
  UserCogIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import { LocaleLink, useT } from "@/components/i18n-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { stripLocale } from "@/lib/i18n";
import type { MessageKey } from "@/lib/messages";
import { PERSONAL_INBOX, SCHOOL_ANALYTICS, SCHOOL_INBOX, SCHOOL_MARKETING } from "@/lib/telegram/permissions";
import { cn } from "@/lib/utils";

export const SIDEBAR_COOKIE = "admin_nav";

/** staffOnly፦ ለሰራተኞች ብቻ (አድሚኑ በGoogle ስለሚገባ ፓስዎርድ የለውም)። */
type Item = { href: string; label: MessageKey; icon: LucideIcon; staffOnly?: boolean };
type Section = { title: MessageKey; icon: LucideIcon; items: Item[] };

const home: Item = { href: "/admin", label: "Overview", icon: LayoutDashboardIcon };

const sections: Section[] = [
  {
    title: "Marketplace",
    icon: StoreIcon,
    items: [
      { href: "/admin/listings", label: "Listing review", icon: ListChecksIcon },
      { href: "/admin/orders", label: "Orders", icon: ReceiptIcon },
      { href: "/admin/reports", label: "Reports", icon: FlagIcon },
      { href: "/admin/talent", label: "Talent", icon: BriefcaseIcon },
      { href: "/admin/electronics", label: "Electronics", icon: SmartphoneIcon },
      { href: "/admin/subscriptions", label: "Subscriptions", icon: CreditCardIcon },
      { href: "/admin/banners", label: "Banners", icon: MegaphoneIcon },
    ],
  },
  { title: "Money", icon: WalletIcon, items: [{ href: "/admin/wallet", label: "Deposits & withdrawals", icon: WalletIcon }] },
  {
    title: "People",
    icon: UsersIcon,
    items: [
      { href: "/admin/users", label: "Users", icon: UsersIcon },
      { href: "/admin/verifications", label: "Seller verification", icon: BadgeCheckIcon },
      { href: "/admin/telegram/staff", label: "Staff", icon: UserCogIcon },
    ],
  },
  {
    title: "Sales Telegram",
    icon: SendIcon,
    items: [
      { href: "/admin/telegram", label: "Chats", icon: MessageCircleIcon },
      { href: "/admin/telegram/sales", label: "Telegram sales", icon: BadgeDollarSignIcon },
      { href: "/admin/telegram/handovers", label: "Channel handovers", icon: HandshakeIcon },
    ],
  },
  {
    title: "School",
    icon: GraduationCapIcon,
    items: [
      { href: SCHOOL_INBOX, label: "School Telegram", icon: MessageCircleIcon },
      { href: SCHOOL_ANALYTICS, label: "School analytics", icon: PieChartIcon },
      { href: SCHOOL_MARKETING, label: "Telegram marketing", icon: MegaphoneIcon },
    ],
  },
  // የአድሚኑ የግል ቴሌግራም አካውንቶች፦ በሰራተኞች ገጾች (staffPages) ውስጥ ስለሌለ ሰራተኞች አያዩትም።
  { title: "Personal", icon: LockIcon, items: [{ href: PERSONAL_INBOX, label: "Personal Telegram", icon: MessageCircleIcon }] },
  { title: "Account", icon: UserIcon, items: [{ href: "/admin/password", label: "Change password", icon: KeyRoundIcon, staffOnly: true }] },
];

const allItems = [home, ...sections.flatMap((section) => section.items)];

// ንዑስ ገጾቻቸው (ለምሳሌ /admin/telegram/{id}) ሲከፈቱም የሚበሩ።
const withSubpages = new Set(["/admin/telegram", SCHOOL_INBOX, PERSONAL_INBOX, "/admin/talent", "/admin/electronics", SCHOOL_ANALYTICS]);

/** የሽያጩና የትምህርት ቤቱ ቴሌግራም አንድ ገጽ ናቸው (በ?category= ይለያሉ)፤ የራሱ ሊንክ ያለው ንዑስ ገጽ የወላጁን አያበራም። */
function isActive(item: Item, pathname: string, category: string): boolean {
  const [itemPath, itemQuery] = item.href.split("?");
  const itemCategory = new URLSearchParams(itemQuery).get("category") ?? "sales";
  const ownedByChild = allItems.some(
    (other) => other !== item && other.href.startsWith(`${itemPath}/`) && (pathname === other.href || pathname.startsWith(`${other.href}/`))
  );
  const samePage = pathname === itemPath || (withSubpages.has(item.href) && pathname.startsWith(`${itemPath}/`) && !ownedByChild);
  return samePage && (itemPath !== "/admin/telegram" || itemCategory === category);
}

type User = { name: string; email: string; image: string | null };

function useNavState(only?: string[]) {
  const pathname = stripLocale(usePathname());
  const category = useSearchParams().get("category") ?? "sales";
  const allowed = (item: Item) => (only ? only.includes(item.href) : !item.staffOnly);
  const visible = sections.map((section) => ({ ...section, items: section.items.filter(allowed) })).filter((section) => section.items.length > 0);
  const active = allItems.find((item) => allowed(item) && isActive(item, pathname, category)) ?? null;
  return { visible, active, showHome: allowed(home), isOn: (item: Item) => item === active };
}

function NavLink({ item, on, compact, onNavigate }: { item: Item; on: boolean; compact: boolean; onNavigate?: () => void }) {
  const t = useT();
  return (
    <LocaleLink
      href={item.href}
      onClick={onNavigate}
      aria-current={on ? "page" : undefined}
      title={compact ? t(item.label) : undefined}
      className={cn(
        "group/nav relative flex items-center gap-3 text-sm transition-all duration-200",
        compact
          ? "mx-auto size-11 justify-center rounded-full ring-1"
          : "rounded-2xl px-4 py-2.5 ring-1",
        on
          ? "bg-linear-to-r from-primary to-gold-2 font-semibold text-primary-foreground shadow-lg shadow-primary/30 ring-primary/60"
          : "bg-foreground/[0.04] text-foreground/80 ring-foreground/10 hover:bg-foreground/10 hover:text-foreground hover:ring-foreground/20",
        compact && on && "scale-110"
      )}
    >
      {compact && on ? <span aria-hidden className="absolute -start-3 size-1.5 rounded-full bg-primary shadow-[0_0_8px] shadow-primary" /> : null}
      <item.icon className="size-4 shrink-0" />
      <span className={cn("truncate", compact && "sr-only")}>{t(item.label)}</span>
    </LocaleLink>
  );
}

/**
 * ምድቦቹ ይታጠፋሉ፤ የአሁኑ ገጽ ያለበት ምድብ ተከፍቶ ይጀምራል። ሲፈለግ የሚመሳሰሉት ገጾች ብቻ ይታያሉ።
 * ሲጠብ አዶዎቹ ብቻ ክብ ሆነው በምድብ ተለያይተው ይታያሉ።
 */
function SidebarNav({ only, compact, query, onNavigate }: { only?: string[]; compact: boolean; query: string; onNavigate?: () => void }) {
  const t = useT();
  const { visible, active, showHome, isOn } = useNavState(only);
  // እጅ ያልነካው ምድብ የአሁኑ ገጽ በውስጡ ሲኖር ይከፈታል።
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isOpen = (section: Section) => toggled[section.title] ?? (active !== null && section.items.includes(active));
  const toggle = (section: Section) => setToggled((current) => ({ ...current, [section.title]: !isOpen(section) }));
  const needle = compact ? "" : query.trim().toLowerCase();
  const matches = (item: Item) => !needle || t(item.label).toLowerCase().includes(needle) || item.label.toLowerCase().includes(needle);
  const sectionsShown = visible.map((section) => ({ ...section, items: section.items.filter(matches) })).filter((section) => section.items.length > 0);
  const homeShown = showHome && matches(home);

  if (needle && !homeShown && sectionsShown.length === 0) {
    return <p className="px-2 py-6 text-center text-xs text-muted-foreground">{t("No pages match.")}</p>;
  }

  return (
    <nav aria-label={t("Dashboard")} className={cn("flex flex-col", compact ? "gap-2" : "gap-1.5")}>
      {homeShown ? <NavLink item={home} on={isOn(home)} compact={compact} onNavigate={onNavigate} /> : null}
      {sectionsShown.map((section) =>
        compact ? (
          <div key={section.title} className="flex flex-col gap-2 pt-2">
            <span aria-hidden className="mx-auto h-px w-6 bg-foreground/15" />
            {section.items.map((item) => (
              <NavLink key={item.href} item={item} on={isOn(item)} compact onNavigate={onNavigate} />
            ))}
          </div>
        ) : (
          <div key={section.title} className="flex flex-col gap-1.5 pt-3">
            <button
              type="button"
              onClick={() => toggle(section)}
              aria-expanded={needle ? true : isOpen(section)}
              className="flex items-center gap-2 px-2 py-1 text-[0.65rem] font-bold tracking-widest text-muted-foreground uppercase transition-colors hover:text-foreground"
            >
              <section.icon className="size-3.5 shrink-0" />
              <span className="flex-1 truncate text-start">{t(section.title)}</span>
              <span className="grid size-5 place-items-center rounded-full bg-foreground/5 ring-1 ring-foreground/10">
                {isOpen(section) || needle ? <ChevronDownIcon className="size-3" /> : <ChevronRightIcon className="size-3 rtl:rotate-180" />}
              </span>
            </button>
            {isOpen(section) || needle
              ? section.items.map((item) => <NavLink key={item.href} item={item} on={isOn(item)} compact={false} onNavigate={onNavigate} />)
              : null}
          </div>
        )
      )}
    </nav>
  );
}

function SidebarBrand({ compact }: { compact: boolean }) {
  const t = useT();
  return (
    <LocaleLink href="/" aria-label="Ethio Computer" className={cn("flex min-w-0 items-center gap-3", compact && "justify-center")}>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-linear-to-b from-foreground/20 to-foreground/5 shadow-inner ring-1 ring-foreground/20">
        <Image src="/brand/logo-mark.svg" alt="" width={32} height={32} className="size-8" />
      </span>
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-heading text-sm font-extrabold tracking-wide">ETHIO COMPUTER</span>
          <span className="truncate text-xs text-muted-foreground">{t("Admin portal")}</span>
        </span>
      )}
    </LocaleLink>
  );
}

function SidebarUser({ user, compact }: { user: User; compact: boolean }) {
  return (
    <div
      className={cn("flex items-center gap-3", compact ? "justify-center" : "rounded-2xl bg-foreground/[0.04] p-3 ring-1 ring-foreground/10")}
      title={compact ? user.name : undefined}
    >
      <span className="relative shrink-0">
        <Avatar className="size-10 ring-2 ring-primary/40">
          {user.image ? <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" /> : null}
          <AvatarFallback className="bg-linear-to-br from-primary to-gold-2 font-semibold text-primary-foreground">{user.name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <span aria-hidden className="absolute -end-0.5 -bottom-0.5 size-3 rounded-full bg-[#7bc862] ring-2 ring-sidebar" />
      </span>
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-sm font-semibold">{user.name}</span>
          <span className="truncate text-xs text-muted-foreground">{user.email}</span>
        </span>
      )}
    </div>
  );
}

/** የመስታወት መሰሉ ምናሌ (በኮምፒውተርም በስልክም አንድ ነው)፦ ሎጎ፣ ፍለጋ (⌘K)፣ ገጾቹ፣ ተጠቃሚው። */
function SidebarPanel({
  only,
  user,
  compact,
  onToggle,
  onNavigate,
  hotkey = false,
}: {
  only?: string[];
  user: User;
  compact: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  hotkey?: boolean;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  // ጠብቦ ሳለ ፍለጋ ሲጠየቅ ምናሌው ሰፍቶ ሳጥኑ እስኪመጣ ይጠብቃል።
  const wantsFocus = useRef(false);
  const toggleLabel = compact ? t("Expand menu") : t("Collapse menu");

  const openSearch = useCallback(() => {
    if (compact) {
      wantsFocus.current = true;
      onToggle?.();
    } else searchRef.current?.focus();
  }, [compact, onToggle]);

  useEffect(() => {
    if (!compact && wantsFocus.current) {
      wantsFocus.current = false;
      searchRef.current?.focus();
    }
  }, [compact]);

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkey, openSearch]);

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-linear-to-b from-primary/25 via-sidebar/95 to-sidebar shadow-2xl shadow-black/40 ring-1 ring-foreground/10 backdrop-blur-xl">
      <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px bg-linear-to-r from-transparent via-primary/70 to-transparent" />

      <div className={cn("flex items-center gap-2 pt-5", compact ? "flex-col px-3" : "px-4")}>
        <div className="min-w-0 flex-1">
          <SidebarBrand compact={compact} />
        </div>
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            title={toggleLabel}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-foreground/10 text-muted-foreground ring-1 ring-foreground/15 transition-colors hover:text-foreground"
          >
            {compact ? <ChevronRightIcon className="size-4 rtl:rotate-180" /> : <ChevronLeftIcon className="size-4 rtl:rotate-180" />}
          </button>
        ) : null}
      </div>

      <div className={cn("pt-4", compact ? "px-3" : "px-4")}>
        {compact ? (
          <button
            type="button"
            onClick={openSearch}
            aria-label={t("Search menu")}
            title={t("Search menu")}
            className="mx-auto grid size-11 place-items-center rounded-full bg-foreground/[0.04] text-foreground/80 ring-1 ring-foreground/10 transition-colors hover:bg-foreground/10"
          >
            <SearchIcon className="size-4" />
          </button>
        ) : (
          <label className="flex items-center gap-2 rounded-2xl bg-foreground/[0.04] px-3 py-2 ring-1 ring-foreground/10 focus-within:ring-primary/60">
            <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setQuery("")}
              placeholder={t("Search menu")}
              aria-label={t("Search menu")}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            {hotkey ? <kbd className="rounded-md bg-foreground/10 px-1.5 py-0.5 font-sans text-[0.65rem] text-muted-foreground">⌘K</kbd> : null}
          </label>
        )}
      </div>

      <div className={cn("flex-1 overflow-y-auto py-4 [scrollbar-width:thin]", compact ? "px-3" : "px-4")}>
        <SidebarNav only={only} compact={compact} query={query} onNavigate={onNavigate} />
      </div>

      <div className={cn("pb-4", compact ? "px-3" : "px-4")}>
        <SidebarUser user={user} compact={compact} />
      </div>
    </div>
  );
}

/**
 * የአድሚን ገጾች፦ በግራ በኩል የሚንሳፈፍ የመስታወት መሰል ምናሌ (ሊጠብ ይችላል፤ ምርጫው በcookie ይታወሳል)፣ ከላይ የገጹ ስምና መንገዱ።
 * በስልክ ምናሌው ከላይ ባለው አዝራር ይከፈታል።
 */
export function AdminShell({
  initialCompact,
  only,
  user,
  actions,
  children,
}: {
  initialCompact: boolean;
  only?: string[];
  user: User;
  actions: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useT();
  const [compact, setCompact] = useState(initialCompact);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { active } = useNavState(only);
  const title = t(active?.label ?? "Admin");
  const toggle = () => {
    const next = !compact;
    setCompact(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "compact" : "full"}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <div className="flex min-h-dvh flex-1 bg-background bg-[radial-gradient(60rem_30rem_at_0%_0%,color-mix(in_oklab,var(--primary)_10%,transparent),transparent)]">
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 p-3 transition-[width] duration-200 lg:block", compact ? "w-[6.5rem]" : "w-[19rem]")}>
        <SidebarPanel only={only} user={user} compact={compact} onToggle={toggle} hotkey />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-3 z-40 mx-3 mt-3 flex h-16 items-center gap-4 rounded-3xl bg-card/70 px-4 shadow-lg shadow-black/20 ring-1 ring-foreground/10 backdrop-blur-xl sm:px-6 lg:ms-0">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger render={<Button variant="ghost" size="icon" aria-label={t("Open menu")} className="rounded-full lg:hidden" />}>
              <MenuIcon />
            </SheetTrigger>
            <SheetContent side="left" className="w-80 gap-0 border-0 bg-transparent p-3 shadow-none">
              <SheetTitle className="sr-only">{t("Menu")}</SheetTitle>
              <SidebarPanel only={only} user={user} compact={false} onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate font-heading text-lg font-bold">{title}</p>
            <p className="hidden truncate text-xs text-primary sm:block">
              {t("Admin")} / {title}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col gap-6 p-4 text-sm sm:p-6 lg:ps-3 [&_h1]:text-2xl [&_h2]:text-lg">{children}</main>
      </div>
    </div>
  );
}
