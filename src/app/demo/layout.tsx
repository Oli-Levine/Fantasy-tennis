import type { Metadata } from "next";
import { BottomNav } from "@/components/app/bottom-nav";
import { DemoHeader } from "./demo-header";
import { DemoProvider } from "./demo-store";

export const metadata: Metadata = {
  title: { default: "Demo", template: "%s · Demo · UOB Tennis Fantasy" },
  description: "Try UOB Tennis Fantasy with a frozen copy of the real league. No sign-in needed.",
};

/**
 * Public demo: a frozen snapshot of the league (src/lib/demo/snapshot.json), no sign-in, no Supabase. The proxy lets /demo through without a
 * session and next.config.ts allows it to be embedded in an iframe.
 */
export default function DemoLayout({ children }: LayoutProps<"/demo">) {
  return (
    <DemoProvider>
      <div className="flex min-h-dvh flex-col">
        <DemoHeader />
        <main
          className="on-dark mx-auto w-full max-w-content flex-1 px-gutter pt-4"
          style={{ paddingBottom: "calc(var(--nav-height) + env(safe-area-inset-bottom) + 1.5rem)" }}
        >
          {children}
        </main>
        <BottomNav basePath="/demo" />
      </div>
    </DemoProvider>
  );
}
