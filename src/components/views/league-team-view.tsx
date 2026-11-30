import Link from "next/link";
import { ChevronLeft, Lock } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { BenchCard, PlayerCard, type PlayerCardData } from "@/components/app/player-card";
import { StatsHeader } from "@/components/app/stats-header";
import { chipInfo } from "@/lib/chips";
import type { Chip, GameweekStatus, Player } from "@/lib/database.types";
import { clubTeamLabel, playerPhotoUrl } from "@/lib/players";
import { BENCH_POSITION, type EntryPick, type EntryScore } from "@/lib/scoring";
import { cn } from "@/lib/utils";

export type EntryView = {
  gameweekId: number;
  number: number;
  status: GameweekStatus;
  chip: Chip | null;
  transfersMade: number;
  transferHit: number;
};

export type TeamView = {
  teamName: string;
  displayName: string;
  /** Locked/published gameweeks this manager has a team in (newest first). */
  entries: EntryView[];
  selected: EntryView | null;
  picks: EntryPick[];
  players: Map<string, Player>;
  /** Only for published gameweeks. */
  score: EntryScore | null;
};

/** A manager's locked/published squads. Pure rendering, shared by the real app and /demo. */
export function LeagueTeamView({ basePath, userId, view }: { basePath: string; userId: string; view: TeamView }) {
  const { selected, score } = view;
  const breakdown = new Map(score?.picks.map((p) => [p.playerId, p]));
  const card = (pick: EntryPick): PlayerCardData | null => {
    const player = view.players.get(pick.playerId);
    if (!player) return null;
    const b = breakdown.get(pick.playerId);
    const tripled = selected?.chip === "triple_captain";
    const gotArmband = score?.multiplierPlayerId === pick.playerId;
    return {
      name: player.name,
      clubTeam: clubTeamLabel(player.club_team),
      price: player.price,
      photoUrl: playerPhotoUrl(player.photo_path),
      lastPoints: b ? (pick.position === BENCH_POSITION ? b.basePoints : b.points) : null,
      badge: pick.isCaptain ? (tripled ? "TC" : "C") : pick.isViceCaptain ? "VC" : null,
      tag: b?.autoSubbedIn
        ? "Subbed on"
        : b?.didNotPlay
          ? "Didn't play"
          : gotArmband && pick.isViceCaptain
            ? `Got ${tripled ? 3 : 2}×`
            : null,
    };
  };
  const starters = view.picks.filter((p) => p.position !== BENCH_POSITION);
  const captainPick = view.picks.find((p) => p.isCaptain);
  const vicePick = view.picks.find((p) => p.isViceCaptain);
  const nameOf = (pick?: EntryPick) => (pick ? (view.players.get(pick.playerId)?.name ?? "The player") : "");
  const armbandNote = !score
    ? null
    : score.multiplierPlayerId == null
      ? "Neither the captain nor the vice-captain played, so nobody's points were doubled."
      : captainPick && score.multiplierPlayerId !== captainPick.playerId
        ? `${nameOf(captainPick)} (captain) didn't play, so ${nameOf(vicePick)} (vice-captain) got the ${selected?.chip === "triple_captain" ? "3" : "2"}× instead.`
        : null;
  const bench = view.picks.find((p) => p.position === BENCH_POSITION);
  const benchCard = bench ? card(bench) : null;

  return (
    <div className="space-y-4">
      <Link
        href={`${basePath}/league`}
        className="-ml-1 inline-flex items-center gap-0.5 rounded-lg py-1 pr-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        League
      </Link>

      {!selected ? (
        <EmptyState
          icon={Lock}
          title={view.teamName}
          description="Squads appear here once a gameweek's deadline has passed and teams are locked in."
        />
      ) : (
        <section className="rounded-panel bg-card p-4 shadow-soft sm:p-5">
          <StatsHeader
            eyebrow={<span className="text-xs font-semibold tracking-wide text-muted-foreground">{view.displayName}</span>}
            title={view.teamName}
            stats={[
              {
                label: `GW${selected.number} points`,
                value: score ? score.total : <span className="text-muted-foreground">–</span>,
              },
              {
                label: "Transfers",
                value: (
                  <>
                    {selected.transfersMade}
                    {score && score.hit > 0 && <span className="text-primary"> (−{score.hit})</span>}
                  </>
                ),
              },
              {
                label: "Chip",
                value: selected.chip ? <span className="text-gold-ink">{chipInfo(selected.chip).name}</span> : "–",
              },
            ]}
          />

          <nav className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5" aria-label="Gameweek">
            {view.entries.map((e) => (
              <Link
                key={e.gameweekId}
                href={`${basePath}/league/${userId}?gw=${e.gameweekId}`}
                aria-current={e.gameweekId === selected.gameweekId ? "page" : undefined}
                className={cn(
                  "h-9 shrink-0 rounded-full px-4 text-sm leading-9 font-medium transition-colors",
                  e.gameweekId === selected.gameweekId ? "bg-ink text-white" : "bg-muted text-muted-foreground",
                )}
              >
                GW{e.number}
              </Link>
            ))}
          </nav>

          {!score && (
            <p className="mt-3 rounded-xl bg-muted/70 px-3 py-2.5 text-sm text-muted-foreground">
              Locked in. Points appear when gameweek {selected.number} is published.
            </p>
          )}

          <h2 className="mt-4 mb-3 text-sm font-semibold text-muted-foreground">Starters</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {starters.map((p) => {
              const data = card(p);
              return data && <PlayerCard key={p.playerId} player={data} />;
            })}
          </div>
          {benchCard && (
            <>
              <h2 className="mt-6 mb-3 text-sm font-semibold text-muted-foreground">Bench</h2>
              <BenchCard player={benchCard} />
            </>
          )}

          {score && armbandNote && (
            <p className="mt-5 rounded-xl bg-gold-soft px-3 py-2.5 text-sm text-gold-ink">{armbandNote}</p>
          )}

          {score && (
            <dl className="mt-5 space-y-1 rounded-xl bg-muted/60 p-3 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Players</dt>
                <dd>{score.gross}</dd>
              </div>
              {score.hit > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Transfer hit</dt>
                  <dd className="text-primary">−{score.hit}</dd>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <dt>Gameweek total</dt>
                <dd>{score.total}</dd>
              </div>
            </dl>
          )}
        </section>
      )}
    </div>
  );
}

