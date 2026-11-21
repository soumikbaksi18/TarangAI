"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

/** A phone bottom sheet. Fixed-positioned, so inside the phone frame it stays in the frame. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true">
      <button aria-label="Close" onClick={onClose} className="sheet-backdrop absolute inset-0 cursor-default bg-[#14151a]/35" />
      <div className="sheet-up relative flex max-h-[88%] flex-col rounded-t-[28px] bg-surface shadow-[0_-20px_50px_-20px_rgba(20,21,26,.35)]">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-strong" aria-hidden />
        <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-3">
          <div className="min-w-0 text-lg font-bold text-ink">{title}</div>
          <button onClick={onClose} aria-label="Close" className="press grid size-9 place-items-center rounded-full bg-surface-2 text-ink">
            <X className="size-4.5" />
          </button>
        </header>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="shrink-0 border-t border-line px-5 pb-[max(env(safe-area-inset-bottom),14px)] pt-3">{footer}</div>}
      </div>
    </div>
  );
}
