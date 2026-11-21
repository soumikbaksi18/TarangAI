"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMerchant } from "@/lib/useMerchant";

/** Entry point: onboarding for a new merchant, the inventory for everyone else. */
export default function ShopHome() {
  const { merchant, error, refresh } = useMerchant();
  const router = useRouter();
  useEffect(() => {
    if (merchant) router.replace(merchant.onboarded ? "/shop/inventory" : "/shop/onboarding");
  }, [merchant, router]);

  return (
    <div className="grid flex-1 place-items-center p-8 text-center">
      {error ? (
        <div>
          <p className="text-[15px] font-semibold text-ink">Can&apos;t reach the shop server</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <button onClick={() => void refresh()} className="mt-4 text-sm font-semibold text-accent">
            Try again
          </button>
        </div>
      ) : (
        <Loader2 className="size-6 animate-spin text-muted" aria-label="Loading" />
      )}
    </div>
  );
}
