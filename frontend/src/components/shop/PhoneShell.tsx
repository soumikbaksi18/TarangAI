/**
 * The merchant app is a phone app. On a phone it fills the screen; on a laptop it sits in a
 * 390 × 844 phone frame so the layout you see is the layout the merchant gets.
 * `translateZ(0)` makes `fixed` sheets and toasts position inside the frame.
 */
export function PhoneShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#e6e8f0] sm:py-6">
      <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-canvas [transform:translateZ(0)] sm:h-[844px] sm:max-h-[calc(100dvh-48px)] sm:w-[390px] sm:rounded-[46px] sm:shadow-[0_0_0_10px_#14151a,0_40px_80px_-20px_rgba(20,21,26,.45)]">
        {children}
      </div>
    </div>
  );
}
