"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { merchantApi } from "./api";
import type { MerchantState } from "./types";

/** The merchant's profile, fetched once and shared by every screen of the phone app. */
let state: MerchantState | null = null;
let error: string | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load(force = false) {
  if (inflight && !force) return inflight;
  inflight = merchantApi
    .profile()
    .then((s) => {
      state = s;
      error = null;
    })
    .catch((e: Error) => {
      error = e.message || "Backend not reachable";
    })
    .finally(() => {
      inflight = null;
      emit();
    });
  return inflight;
}

export function setMerchantState(next: MerchantState) {
  state = next;
  error = null;
  emit();
}

export function useMerchant() {
  const snapshot = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => null,
  );
  const err = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => error,
    () => null,
  );
  useEffect(() => {
    if (!state) void load();
  }, []);
  const refresh = useCallback(() => load(true), []);
  return { merchant: snapshot, error: err, refresh };
}

/** Screens past onboarding send a merchant who hasn't onboarded to the onboarding flow. */
export function useRequireOnboarded() {
  const result = useMerchant();
  const router = useRouter();
  useEffect(() => {
    if (result.merchant && !result.merchant.onboarded) router.replace("/shop/onboarding");
  }, [result.merchant, router]);
  return result;
}
