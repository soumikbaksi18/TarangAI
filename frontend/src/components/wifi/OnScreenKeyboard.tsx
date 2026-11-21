"use client";

import { ArrowBigUp, Delete } from "lucide-react";
import { useState } from "react";

/** The kiosk has a touch screen and no keyboard, so password entry brings its own keys. */
interface OnScreenKeyboardProps {
  onKey: (char: string) => void;
  onBackspace: () => void;
}

type Layout = "letters" | "symbols";

const LETTERS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["1234567890", "!@#$%^&*()", "-_=+[]{};:", "'\",.<>/?\\|`~"];

const key =
  "press grid h-11 min-w-0 flex-1 place-items-center rounded-xl bg-surface text-[17px] font-medium text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] active:bg-surface-3";
const wideKey = `${key} max-w-[96px] flex-[1.6] text-sm`;

export function OnScreenKeyboard({ onKey, onBackspace }: OnScreenKeyboardProps) {
  const [layout, setLayout] = useState<Layout>("letters");
  const [shift, setShift] = useState(false);
  const rows = layout === "letters" ? LETTERS : SYMBOLS;

  const press = (char: string) => {
    onKey(shift && layout === "letters" ? char.toUpperCase() : char);
    setShift(false);
  };

  return (
    <div className="space-y-1.5 rounded-2xl bg-surface-2 p-2" aria-label="On-screen keyboard">
      {rows.map((row, i) => (
        <div key={row} className="flex gap-1.5">
          {i === rows.length - 1 && layout === "letters" && (
            <button
              type="button"
              onClick={() => setShift((s) => !s)}
              className={`${wideKey} ${shift ? "bg-ink text-white" : ""}`}
              aria-label="Shift"
              aria-pressed={shift}
            >
              <ArrowBigUp className="size-5" />
            </button>
          )}
          {[...row].map((char) => (
            <button key={char} type="button" onClick={() => press(char)} className={key}>
              {shift && layout === "letters" ? char.toUpperCase() : char}
            </button>
          ))}
          {i === rows.length - 1 && (
            <button type="button" onClick={onBackspace} className={wideKey} aria-label="Backspace">
              <Delete className="size-5" />
            </button>
          )}
        </div>
      ))}
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setLayout((l) => (l === "letters" ? "symbols" : "letters"))}
          className={wideKey}
        >
          {layout === "letters" ? "#+=" : "abc"}
        </button>
        <button type="button" onClick={() => onKey(" ")} className={`${key} flex-[5] text-sm text-muted`}>
          space
        </button>
      </div>
    </div>
  );
}
