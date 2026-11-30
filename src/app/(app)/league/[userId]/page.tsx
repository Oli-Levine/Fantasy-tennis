import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueTeamView, type EntryView, type TeamView } from "@/components/views/league-team-view";
import { requireMember } from "@/lib/auth";
import { DEMO_PLAYERS, DEMO_SQUAD_PICKS } from "@/lib/dev-fixtures";
import { devAuthBypass } from "@/lib/env";
import { scoreEntry, type EntryPick, type PlayerScore } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Team · League" };

export default async function LeagueTeamPage({ params, searchParams }: PageProps<"/league/[userId]">) {
  await requireMember();
  const { userId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(userId) && !devAuthBypass()) notFound();
  const { gw } = await searchParams;
  const requested = Number(Array.isArray(gw) ? gw[0] : gw);
  const view = devAuthBypass() ? demoTeam() : await loadTeam(userId, Number.isInteger(requested) ? requested : null);
  if (!view) notFound();

  return <LeagueTeamView basePath="" userId={userId} view={view} />;
}

async function loadTeam(userId: string, requestedGameweek: number | null): Promise<TeamView | null> {
  const supabase = await createClient();
  const [profile, entries] = await Promise.all([
    supabase.from("profiles").select("team_name, display_name").eq("id", userId).not("joined_at", "is", null).maybeSingle(),
    // RLS only returns gameweeks whose deadline has passed.
    supabase.from("gameweek_entries").select("gameweek_id, chip, transfers_made, transfer_hit").eq("user_id", userId),
  ]);
  if (profile.error || entries.error) throw new Error(`Couldn't load that team: ${(profile.error ?? entries.error)!.message}`);
  if (!profile.data) return null;

  const ids = entries.data!.map((e) => e.gameweek_id);
  const { data: gameweeks, error: gwError } = ids.length
    ? await supabase.from("gameweeks").select("id, number, status").in("id", ids).neq("status", "open").order("deadline", { ascending: false })
    : { data: [], error: null };
  if (gwError) throw new Error(`Couldn't load that team: ${gwError.message}`);

  const views: EntryView[] = gameweeks!.map((g) => {
    const e = entries.data!.find((x) => x.gameweek_id === g.id)!;
    return { gameweekId: g.id, number: g.number, status: g.status, chip: e.chip, transfersMade: e.transfers_made, transferHit: e.transfer_hit };
  });
  const selected = views.find((v) => v.gameweekId === requestedGameweek) ?? views[0] ?? null;
  const base = { teamName: profile.data.team_name ?? "Unnamed team", displayName: profile.data.display_name, entries: views, selected };
  if (!selected) return { ...base, picks: [], players: new Map(), score: null };

  const published = selected.status === "published";
  const [picks, players, appearances] = await Promise.all([
    supabase
      .from("gameweek_picks")
      .select("position, player_id, is_captain, is_vice_captain")
      .eq("user_id", userId)
      .eq("gameweek_id", selected.gameweekId)
      .order("position"),
    supabase.from("players").select("*"),
    published
      ? supabase.from("player_gameweeks").select("player_id, did_not_play, points").eq("gameweek_id", selected.gameweekId)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const failed = [picks, players, appearances].find((r) => r.error);
  if (failed?.error) throw new Error(`Couldn't load that team: ${failed.error.message}`);

  const entryPicks: EntryPick[] = picks.data!.map((p) => ({
    position: p.position,
    playerId: p.player_id,
    isCaptain: p.is_captain,
    isViceCaptain: p.is_vice_captain,
  }));
  const scores: Record<string, PlayerScore> = {};
  for (const a of appearances.data!) scores[a.player_id] = { points: a.points ?? 0, didNotPlay: a.did_not_play };

  return {
    ...base,
    picks: entryPicks,
    players: new Map(players.data!.map((p) => [p.id, p])),
    score: published ? scoreEntry({ picks: entryPicks, chip: selected.chip, transferHit: selected.transferHit }, scores) : null,
  };
}

function demoTeam(): TeamView {
  const picks = DEMO_SQUAD_PICKS.map((p) => ({ position: p.position, playerId: p.player_id, isCaptain: p.is_captain, isViceCaptain: p.is_vice_captain }));
  const entries: EntryView[] = [
    { gameweekId: 2, number: 2, status: "published", chip: null, transfersMade: 2, transferHit: 5 },
    { gameweekId: 1, number: 1, status: "published", chip: null, transfersMade: 0, transferHit: 0 },
  ];
  const scores: Record<string, PlayerScore> = {
    p1: { points: 9, didNotPlay: false },
    p3: { points: 6, didNotPlay: false },
    p4: { points: 2, didNotPlay: true },
    p12: { points: 11, didNotPlay: false },
    p7: { points: 4, didNotPlay: false },
  };
  return {
    teamName: "Net Gains",
    displayName: "Priya Shah",
    entries,
    selected: entries[0],
    picks,
    players: new Map(DEMO_PLAYERS.map((p) => [p.id, p])),
    score: scoreEntry({ picks, chip: null, transferHit: 5 }, scores),
  };
}
