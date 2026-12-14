"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { ChevronsLeft, ChevronsRight, Menu, X, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV, type NavItem } from "./nav";
import { hasRoleAtLeast, ROLE_LABEL, type Role } from "@/modules/access/roles";
import { Mascot } from "@/components/ui/Mascot";

const SIDEBAR_KEY = "ev-sidebar";
const sidebarListeners = new Set<() => void>();

function subscribeSidebar(cb: () => void) {
  sidebarListeners.add(cb);
  return () => sidebarListeners.delete(cb);
}
function readSidebar() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    return false;
  }
}
function writeSidebar(v: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, v ? "1" : "0");
  } catch {}
  sidebarListeners.forEach((l) => l());
}

function NavLinks({
  items,
  isActive,
  showLabels,
  onNavigate,
}: {
  items: NavItem[];
  isActive: (href: string) => boolean;
  showLabels: boolean;
  onNavigate?: () => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              title={item.label}
              onClick={onNavigate}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "ev-press flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold min-h-11",
                isActive(item.href) ? "bg-accent text-white" : "text-plum hover:bg-pink",
                !showLabels && "justify-center",
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              {showLabels && <span className="truncate">{item.label}</span>}
              {showLabels && item.wave > 1 && !item.ready && (
                <span className="ml-auto rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold text-plum-soft">
                  Đợt {item.wave}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

type Props = {
  user: { fullName: string; email: string; role: Role };
  signOutAction: () => Promise<void>;
  children: React.ReactNode;
};

export function AppShell({ user, signOutAction, children }: Props) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const [menuOpen, setMenuOpen] = useState(false);

  function toggle() {
    writeSidebar(!collapsed);
  }

  const items = NAV.filter((i) => !i.minRole || hasRoleAtLeast(user.role, i.minRole));
  const mobilePrimary = items.filter((i) => i.primaryOnMobile);
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");

  const initials = user.fullName
    .split(" ")
    .slice(-2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen">
      {/* Sidebar desktop */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r-2 border-blush/70 bg-white p-3 transition-[width] duration-200 lg:flex",
          collapsed ? "w-[76px]" : "w-64",
        )}
        aria-label="Điều hướng chính"
      >
        <Link href="/dashboard" className="mb-4 flex items-center gap-2 px-2 pt-2">
          <Mascot size={40} />
          {!collapsed && <span className="text-lg font-extrabold tracking-tight">EDUVERSE</span>}
        </Link>
        <nav className="flex-1 overflow-y-auto">
          <NavLinks items={items} isActive={active} showLabels={!collapsed} />
        </nav>
        <button
          onClick={toggle}
          className="ev-press mt-2 flex min-h-11 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-plum-soft hover:bg-pink"
          aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
        >
          {collapsed ? <ChevronsRight className="size-5" /> : <><ChevronsLeft className="size-5" /> Thu gọn</>}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Thanh trên */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b-2 border-blush/70 bg-cream/90 px-4 py-3 backdrop-blur sm:px-6">
          <button
            onClick={() => setMenuOpen(true)}
            className="ev-press -ml-1 rounded-xl p-2 hover:bg-pink lg:hidden"
            aria-label="Mở menu"
          >
            <Menu className="size-6" />
          </button>
          <Link href="/dashboard" className="flex items-center gap-2 lg:hidden">
            <Mascot size={32} />
            <span className="font-extrabold">EDUVERSE</span>
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/profile" className="flex items-center gap-2 rounded-2xl px-2 py-1 hover:bg-pink">
              <span className="grid size-9 place-items-center rounded-full bg-mauve text-sm font-extrabold">
                {initials || "U"}
              </span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-bold">{user.fullName}</span>
                <span className="block text-xs text-plum-soft">{ROLE_LABEL[user.role]}</span>
              </span>
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="ev-press rounded-xl p-2 text-plum-soft hover:bg-pink"
                aria-label="Đăng xuất"
                title="Đăng xuất"
              >
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </header>

        <main id="main" className="flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>

        {/* Điều hướng dưới (mobile) */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t-2 border-blush/70 bg-white px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
          aria-label="Điều hướng nhanh"
        >
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active(item.href) ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold",
                  active(item.href) ? "text-accent-dark" : "text-plum-soft",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {item.label}
              </Link>
            );
          })}
          <button
            onClick={() => setMenuOpen(true)}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-plum-soft"
          >
            <Menu className="size-5" aria-hidden />
            Thêm
          </button>
        </nav>
      </div>

      {/* Menu di động */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-plum/40" onClick={() => setMenuOpen(false)} aria-label="Đóng menu" />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="flex items-center gap-2 text-lg font-extrabold">
                <Mascot size={36} /> EDUVERSE
              </span>
              <button onClick={() => setMenuOpen(false)} className="rounded-xl p-2 hover:bg-pink" aria-label="Đóng">
                <X className="size-5" />
              </button>
            </div>
            <NavLinks items={items} isActive={active} showLabels onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
