"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { iconBtn } from "@/components/ui";

/**
 * A touch-friendly overlay panel. `side="right"` slides in a drawer, `side="center"` pops a card.
 * Positioned `fixed`, so inside the 7" preview frame (which has a transform) it stays inside the frame.
 */
export function Sheet({
  open,
  onClose,
  title,
  side = "center",
  width = 560,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  side?: "center" | "right";
  width?: number;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <button
        aria-label="Close"
        onClick={onClose}
        className="sheet-backdrop absolute inset-0 cursor-default bg-[#0b1d3a]/25"
      />
      <div
        className={`relative flex max-h-full flex-col bg-surface shadow-pop ${
          side === "right"
            ? "sheet-left ml-auto h-full shadow-[-24px_0_60px_-30px_rgba(11,29,58,.35)]"
            : "sheet-up m-auto max-h-[calc(100%-32px)] rounded-3xl"
        }`}
        style={{ width: `min(${width}px, calc(100% - ${side === "right" ? 0 : 32}px))` }}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 px-6 pb-2 pt-5">
          <div className="min-w-0 text-xl font-semibold tracking-[-0.01em] text-ink">{title}</div>
          <button onClick={onClose} className={iconBtn} aria-label="Close">
            <X className="size-5" />
          </button>
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
      </div>
    </div>
  );
}
