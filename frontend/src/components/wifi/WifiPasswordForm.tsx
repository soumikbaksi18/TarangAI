"use client";

import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { useState } from "react";
import { OnScreenKeyboard } from "@/components/wifi/OnScreenKeyboard";
import { btnPrimary, iconBtn } from "@/components/ui";

interface WifiPasswordFormProps {
  ssid: string;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: (password: string) => void;
}

const MIN_PASSWORD = 8;

export function WifiPasswordForm({ ssid, busy, error, onBack, onSubmit }: WifiPasswordFormProps) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const tooShort = password.length < MIN_PASSWORD;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!tooShort && !busy) onSubmit(password);
      }}
    >
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className={iconBtn} aria-label="Back to networks">
          <ArrowLeft className="size-5" />
        </button>
        <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">
          Password for <span className="font-semibold">{ssid}</span>
        </p>
      </div>

      <div className="flex items-center gap-2">
        <input
          // readOnly keeps the system keyboard away; the on-screen keys below type into it.
          readOnly
          value={password}
          type={visible ? "text" : "password"}
          aria-label={`Password for ${ssid}`}
          placeholder="Tap the keys below"
          className="h-12 min-w-0 flex-1 rounded-2xl bg-surface-2 px-4 font-mono text-[17px] text-ink outline-none"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className={iconBtn}
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
        <button type="submit" disabled={tooShort || busy} className={`${btnPrimary} h-12 px-5`}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : "Connect"}
        </button>
      </div>

      {error && <p className="text-sm text-bad">{error}</p>}

      <OnScreenKeyboard
        onKey={(c) => setPassword((p) => (p.length < 63 ? p + c : p))}
        onBackspace={() => setPassword((p) => p.slice(0, -1))}
      />
    </form>
  );
}
