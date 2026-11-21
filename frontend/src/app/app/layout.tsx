import { DeviceFrame } from "@/components/DeviceFrame";

/** Counter-device screens: full screen, no page scroll, each page brings its own TopBar. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <DeviceFrame>{children}</DeviceFrame>;
}
