import type { Metadata } from "next";
import { PhoneShell } from "@/components/shop/PhoneShell";

export const metadata: Metadata = {
  title: "TarangAI Shop",
  description: "Set up your shop and manage your inventory by scanning, speaking or typing.",
};

/** The merchant's phone app: onboarding and inventory. */
export default function ShopLayout({ children }: LayoutProps<"/shop">) {
  return <PhoneShell>{children}</PhoneShell>;
}
