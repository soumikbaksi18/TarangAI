"use client";

import { Mic, Package, PanelLeft, Smartphone, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Status } from "@/lib/types";

const NAV = [
  { href: "/app", label: "Counter", icon: Mic },
  { href: "/app/merchant", label: "Shopkeeper", icon: Store },
  { href: "/app/inventory", label: "Inventory", icon: Package },
  { href: "/shop", label: "Merchant app", icon: Smartphone },
];

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-primary-2 to-primary shadow-[0_0_20px_rgba(47,107,255,.5)]">
        <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0" />
        </svg>
      </span>
      <span className="text-[17px] font-semibold tracking-tight">TarangAI</span>
    </div>
  );
}

function Dot({ on, label, off }: { on: boolean; label: string; off: string }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted">{label}</span>
      <span className={`flex items-center gap-1.5 ${on ? "text-good" : "text-foreground/50"}`}>
        <span className={`size-1.5 rounded-full ${on ? "bg-good" : "bg-foreground/30"}`} />
        {on ? "Live" : off}
      </span>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [status, setStatus] = useState<Status | null>(null);
  const [offline, setOffline] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    api.status().then(setStatus).catch(() => setOffline(true));
  }, []);

  return (
    <>
      {/* mobile top bar */}
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 lg:hidden">
        <Logo />
        <nav className="flex gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${pathname === href ? "bg-primary text-white" : "text-muted"}`}
            >
              <Icon className="size-4" aria-hidden />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          ))}
        </nav>
      </header>

      <aside
        className={`sticky top-4 m-4 mr-0 hidden h-[calc(100dvh-2rem)] shrink-0 flex-col rounded-3xl border border-line bg-panel/80 p-4 backdrop-blur lg:flex ${collapsed ? "w-[76px]" : "w-[240px]"}`}
      >
        <div className="flex items-center justify-between">
          {!collapsed && <Logo />}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-foreground"
            aria-label="Toggle sidebar"
          >
            <PanelLeft className="size-[18px]" />
          </button>
        </div>

        <nav className="mt-8 flex flex-col gap-1.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                title={label}
                className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] transition ${
                  active
                    ? "bg-primary text-white shadow-[0_8px_30px_-8px_rgba(47,107,255,.8)]"
                    : "text-foreground/75 hover:bg-white/5 hover:text-foreground"
                }`}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                {!collapsed && label}
              </Link>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="mt-auto space-y-3">
            <div className="space-y-2 rounded-2xl border border-line bg-panel-2/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted">Powered by</p>
              {offline ? (
                <p className="text-xs text-bad">Backend not reachable on :8000</p>
              ) : (
                <>
                  <Dot on={!!status?.integrations.sarvam} label="Sarvam voice" off="Off" />
                  <Dot on={!!status?.integrations.deepseek} label="AI brain" off="Rules" />
                  <Dot
                    on={!!status?.integrations.cashfree}
                    label={`Cashfree${status?.integrations.cashfree ? ` · ${status.integrations.cashfree_env}` : ""}`}
                    off="Demo"
                  />
                </>
              )}
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-panel-2/70 p-3">
              <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-lg">🏪</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{status?.shop.name ?? "Kirana Store"}</p>
                <p className="truncate text-xs text-muted">{status?.shop.city ?? "India"}</p>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
