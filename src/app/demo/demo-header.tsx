"use client";

import Link from "next/link";
import { FlaskConical, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { LogoMark } from "@/components/app/logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DEMO_MANAGERS, DEMO_TAKEN_AT, DEMO_USER_ID } from "@/lib/demo/seed";
import { formatLondonDateTime } from "@/lib/time";
import { useDemo } from "./demo-store";

const takenOn = formatLondonDateTime(new Date(DEMO_TAKEN_AT)).split(",")[0];
const playingAs = DEMO_MANAGERS.find((m) => m.userId === DEMO_USER_ID)?.teamName;

/** The app's top bar, with a "Demo mode" badge in place of the account menu. */
export function DemoHeader() {
  const { reset } = useDemo();

  return (
    <header
      className="on-dark sticky top-0 z-40 border-b border-white/10 bg-navy-glass"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-topbar max-w-content items-center justify-between gap-2 px-gutter">
        <Link href="/demo" className="flex min-w-0 items-center gap-2">
          <LogoMark className="h-8 shrink-0" />
          <span className="truncate font-heading text-[17px] font-bold tracking-tight">
            UOB Tennis <span className="text-line-yellow max-[359px]:hidden">Fantasy</span>
          </span>
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-line-yellow px-2.5 text-[11px] font-bold tracking-wide whitespace-nowrap text-navy uppercase outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
            <FlaskConical className="size-3.5" aria-hidden="true" />
            Demo mode
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="space-y-1">
              <div className="font-heading font-semibold">You&apos;re in demo mode</div>
              <div className="text-xs leading-snug font-normal text-muted-foreground">
                A frozen copy of the real league on {takenOn}
                {playingAs ? <>, played as the leaders, {playingAs}</> : null}. Your changes stay in this browser tab
                and are never sent anywhere.
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                reset();
                toast.success("Demo reset");
              }}
            >
              <RotateCcw />
              Reset demo
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
