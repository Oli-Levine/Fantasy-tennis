import Link from "next/link";
import { ChevronDown, ChevronRight, ChevronUp, Minus, Trophy } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import type { Movement, StandingRow } from "@/lib/league";
import type { LeagueData } from "@/lib/league-data";
import { cn } from "@/lib/utils";

/** The League screen. Pure rendering, shared by the real app and /demo ("basePath" prefixes links). */
export function LeagueView({
  basePath,
  userId,
  standings,
  latest,
}: LeagueData & { basePath: string; userId: string }) {

  return (
    <>
      <PageHeader
        title="League"
        subtitle={latest ? `Standings after gameweek ${latest.number}.` : "Club standings, updated when each gameweek is published."}
      />
      {standings.length === 0 ? (
        <EmptyState icon={Trophy} title="No teams yet" description="Teams appear here once managers have joined and picked a name." />
      ) : (
        <>
          {!latest && (
            <p className="mb-3 rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
              No points yet: the table fills in when the first gameweek is published.
            </p>
          )}
          <section className="overflow-hidden rounded-panel bg-card shadow-soft" aria-label="Standings">
            <div className="grid grid-cols-[2rem_1fr_2rem_2.5rem] items-center gap-1.5 min-[360px]:grid-cols-[2.75rem_1fr_3rem_3.5rem_1.25rem] min-[360px]:gap-2 border-b border-border px-3 py-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <span className="text-center">Rank</span>
              <span>Team</span>
              <span className="text-right">GW</span>
              <span className="text-right">Total</span>
              <span className="max-[359px]:hidden" />
            </div>
            <ol>
              {standings.map((row) => (
                <li key={row.userId} className="border-b border-border last:border-0">
                  <StandingLink basePath={basePath} row={row} isYou={row.userId === userId} />
                </li>
              ))}
            </ol>
          </section>
          <p className="mt-3 px-1 text-xs text-muted-foreground">
            Teams on equal points share a rank. Tap a team to see their locked squads.
          </p>
        </>
      )}
    </>
  );
}

function StandingLink({ basePath, row, isYou }: { basePath: string; row: StandingRow; isYou: boolean }) {
  const top3 = row.rank <= 3 && row.total > 0;
  return (
    <Link
      href={`${basePath}/league/${row.userId}`}
      className={cn(
        "grid grid-cols-[2rem_1fr_2rem_2.5rem] items-center gap-1.5 min-[360px]:grid-cols-[2.75rem_1fr_3rem_3.5rem_1.25rem] min-[360px]:gap-2 px-3 py-3 transition-colors hover:bg-muted/60",
        isYou && "bg-primary-soft/40",
      )}
    >
      <span className="flex flex-col items-center gap-0.5">
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-full font-heading text-sm font-bold tabular-nums",
            top3 ? "bg-gold text-ink" : "bg-muted text-foreground",
          )}
        >
          {row.rank}
        </span>
        <MovementIcon movement={row.movement} />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium max-[359px]:text-sm">
          {row.teamName}
          {isYou && <span className="ml-1.5 text-xs font-semibold text-primary">You</span>}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{row.displayName}</span>
      </span>
      <span className="text-right text-sm text-muted-foreground tabular-nums">{row.gameweekPoints ?? "–"}</span>
      <span className="text-right font-heading font-semibold tabular-nums">{row.total}</span>
      <ChevronRight className="size-4 text-muted-foreground max-[359px]:hidden" />
    </Link>
  );
}

function MovementIcon({ movement }: { movement: Movement }) {
  if (movement === "up") return <ChevronUp className="size-4 text-success" strokeWidth={3} aria-label="Up" />;
  if (movement === "down") return <ChevronDown className="size-4 text-primary" strokeWidth={3} aria-label="Down" />;
  if (movement === "new") return <span className="text-[9px] font-bold text-gold-ink uppercase">New</span>;
  return <Minus className="size-3 text-muted-foreground" aria-label="No change" />;
}
