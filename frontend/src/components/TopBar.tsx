"use client";

import { Menu, MonitorSmartphone, Mic, Monitor, Package, Smartphone, Store, TabletSmartphone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useDevicePreview } from "@/components/DeviceFrame";
import { Sheet } from "@/components/Sheet";
import { eyebrow, iconBtn } from "@/components/ui";
import { WifiMenuItem } from "@/components/wifi/WifiMenuItem";
import { WifiSheet } from "@/components/wifi/WifiSheet";
import { api } from "@/lib/api";
import type { Status } from "@/lib/types";
import { usePersistent } from "@/lib/usePersistent";

const NAV = [
  { href: "/app", label: "Counter", hint: "Customer screen", icon: Mic },
  { href: "/app/merchant", label: "Shopkeeper", hint: "Pack and collect", icon: Store },
  { href: "/app/inventory", label: "Inventory", hint: "Items and prices", icon: Package },
  { href: "/shop", label: "Merchant app", hint: "Onboarding and stock, on your phone", icon: Smartphone },
];

/** Brand mark, same as the landing page: two waves (tarang) in a periwinkle disc, then the wordmark. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-[9px] text-ink" aria-label="TarangAI" role="img">
      <svg viewBox="0 0 22 22" className="size-[24px] shrink-0" aria-hidden>
        <circle cx="11" cy="11" r="11" fill="#5b7cf0" />
        <path d="M5 10.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M5 14.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="text-[19px] font-medium leading-none tracking-[-0.025em]" aria-hidden>
          TarangAI
        </span>
      )}
    </div>
  );
}

/**
 * The one bar every screen shares (replaces the old sidebar, which ate a quarter of a 1024px screen).
 * Pages put their own stage indicator in `center` and quick actions in `actions`.
 */
export function TopBar({ center, actions }: { center?: React.ReactNode; actions?: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [wifi, setWifi] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api
      .status()
      .then((s) => {
        setStatus(s);
        setOffline(false);
      })
      .catch(() => setOffline(true));
  }, []);

  return (
    <>
      <header className="relative z-20 mx-4 mt-3 flex h-[56px] shrink-0 items-center gap-3 rounded-full bg-white/30 pl-5 pr-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,.55),0_8px_24px_-20px_rgba(11,29,58,.25)] backdrop-blur-md">
        <Link href="/" aria-label="TarangAI home">
          <Logo />
        </Link>
        <div className="flex min-w-0 flex-1 items-center justify-center">{center}</div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <button onClick={() => setMenu(true)} className={iconBtn} aria-label="Menu">
            <Menu className="size-5" />
            {offline && <span className="absolute right-2 top-2 size-2 rounded-full bg-bad ring-2 ring-surface" />}
          </button>
        </div>
      </header>
      <MenuSheet
        open={menu}
        onClose={() => setMenu(false)}
        onOpenWifi={() => {
          setMenu(false);
          setWifi(true);
        }}
        status={status}
        offline={offline}
      />
      <WifiSheet open={wifi} onClose={() => setWifi(false)} />
    </>
  );
}

function MenuSheet({
  open,
  onClose,
  onOpenWifi,
  status,
  offline,
}: {
  open: boolean;
  onClose: () => void;
  onOpenWifi: () => void;
  status: Status | null;
  offline: boolean;
}) {
  const pathname = usePathname();
  const [separate, setSeparate] = usePersistent("tp.separateMerchant", false);
  const [preview, setPreview] = useDevicePreview();

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="right"
      width={380}
      title={
        <span className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-lav via-peri to-cyan text-lg">🏪</span>
          <span className="min-w-0">
            <span className="block truncate text-base font-medium leading-tight">{status?.shop.name ?? "Kirana Store"}</span>
            <span className="block text-xs font-normal text-muted">{status?.shop.city ?? "India"}</span>
          </span>
        </span>
      }
    >
      <nav className="mt-2 space-y-1.5">
        {NAV.map(({ href, label, hint, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onClose}
              className={`press flex min-h-14 items-center gap-3 rounded-2xl px-4 ${
                active ? "bg-ink text-white" : "bg-surface-2 text-foreground active:bg-surface-3"
              }`}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              <span className="flex-1">
                <span className="block text-[15px] font-medium leading-tight">{label}</span>
                <span className={`block text-xs ${active ? "text-white/65" : "text-muted"}`}>{hint}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <p className={`${eyebrow} mb-2 mt-6`}>Shopkeeper uses</p>
      <div className="grid grid-cols-2 gap-2">
        <Choice active={!separate} onClick={() => setSeparate(false)} icon={Monitor} label="This screen" />
        <Choice active={separate} onClick={() => setSeparate(true)} icon={TabletSmartphone} label="Own device" />
      </div>

      <p className={`${eyebrow} mb-2 mt-6`}>Display</p>
      <button
        onClick={() => setPreview(!preview)}
        className="press flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 text-left active:bg-surface-3"
      >
        <MonitorSmartphone className="size-5 text-accent" aria-hidden />
        <span className="flex-1">
          <span className="block text-[15px] font-medium leading-tight">7-inch device frame</span>
          <span className="block text-xs text-muted">Desktop mockup at 1024 × 600 (default on)</span>
        </span>
        <span className={`h-7 w-12 shrink-0 rounded-full p-1 transition ${preview ? "bg-ink" : "bg-surface-3"}`}>
          <span className={`block size-5 rounded-full bg-white shadow transition ${preview ? "translate-x-5" : ""}`} />
        </span>
      </button>

      <WifiMenuItem onOpen={onOpenWifi} />

      <p className={`${eyebrow} mb-2 mt-6`}>Services</p>
      <div className="space-y-2.5 rounded-2xl bg-surface-2 p-4">
        {offline ? (
          <p className="text-sm text-bad">Backend not reachable on :8000</p>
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
    </Sheet>
  );
}

function Choice({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Monitor;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`press flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-sm ${
        active ? "bg-ink text-white" : "bg-surface-2 text-muted active:bg-surface-3"
      }`}
    >
      <Icon className="size-5" aria-hidden />
      {label}
    </button>
  );
}

function Dot({ on, label, off }: { on: boolean; label: string; off: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-foreground">{label}</span>
      <span className={`flex items-center gap-1.5 ${on ? "text-good" : "text-muted"}`}>
        <span className={`size-2 rounded-full ${on ? "bg-good" : "bg-subtle"}`} />
        {on ? "Live" : off}
      </span>
    </div>
  );
}
