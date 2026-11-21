import { Suspense } from "react";
import { PayView } from "./PayView";

export default function PayPage({ params }: PageProps<"/pay/[sessionId]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted">Loading payment…</p>}>
      <PayView params={params} />
    </Suspense>
  );
}
