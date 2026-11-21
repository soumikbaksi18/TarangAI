"use client";

import { ChevronLeft, Package, Plus, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/shop/inventory", label: "Inventory", icon: Package },
  { href: "/shop/add", label: "Add", icon: Plus, primary: true },
  { href: "/shop/profile", label: "Shop", icon: Store },
];

/** One phone screen: a header, a scrolling body, an optional sticky footer, and the tab bar. */
export function ShopScreen({
  title,
  subtitle,
  back,
  right,
  footer,
  nav = true,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  back?: string;
  right?: React.ReactNode;
  footer?: React.ReactNode;
  nav?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="flex shrink-0 items-center gap-2 px-4 pb-3 pt-[max(env(safe-area-inset-top),14px)] sm:pt-7">
        {back && (
          <Link href={back} aria-label="Back" className="press -ml-1 grid size-10 place-items-center rounded-full text-ink active:bg-surface-2">
            <ChevronLeft className="size-6" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
          {subtitle && <p className="line-clamp-2 text-[13px] text-muted">{subtitle}</p>}
        </div>
        {right}
      </header>
      <main className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-6">{children}</main>
      {footer && <div className="shrink-0 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">{footer}</div>}
      {nav && <TabBar />}
    </>
  );
}

function TabBar() {
  const pathname = usePathname();
  return (
    <nav className="grid shrink-0 grid-cols-3 border-t border-line bg-surface px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 sm:pb-5">
      {TABS.map(({ href, label, icon: Icon, primary }) => {
        const on = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${on ? "text-ink" : "text-subtle"}`}
          >
            {primary ? (
              <span className={`grid size-11 place-items-center rounded-full ${on ? "bg-accent" : "bg-ink"} text-white shadow-[0_8px_18px_-8px_rgba(20,21,26,.6)]`}>
                <Icon className="size-6" strokeWidth={2.4} />
              </span>
            ) : (
              <span className="grid h-11 place-items-center">
                <Icon className="size-6" strokeWidth={on ? 2.3 : 1.8} />
              </span>
            )}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
