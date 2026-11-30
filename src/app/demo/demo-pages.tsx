"use client";

import { TeamBuilder } from "@/app/(app)/team/team-builder";
import { HomeView } from "@/components/views/home-view";
import { LeagueTeamView } from "@/components/views/league-team-view";
import { LeagueView } from "@/components/views/league-view";
import { DEMO_USER_ID, DEMO_MANAGERS } from "@/lib/demo/seed";
import { demoLastScore, demoLeague, demoLeagueTeam, demoTeamData } from "@/lib/demo/state";
import { useDemo } from "./demo-store";

const BASE = "/demo";
const teamName = DEMO_MANAGERS.find((m) => m.userId === DEMO_USER_ID)!.teamName;

export function DemoHome() {
  const { seed, state } = useDemo();
  const team = demoTeamData(seed, state);
  return (
    <HomeView
      basePath={BASE}
      userId={DEMO_USER_ID}
      teamName={teamName}
      isPlaying
      players={team.players}
      picks={team.picks}
      budget={team.budget}
      nextGameweek={team.nextGameweek}
      stats={team.stats}
      activeChip={team.activeChip}
      league={demoLeague(seed)}
      last={demoLastScore(seed)}
    />
  );
}

export function DemoTeam() {
  const { seed, state, actions } = useDemo();
  const data = demoTeamData(seed, state);
  // Remount when the saved squad changes (e.g. after Reset demo), like the real Team page.
  const savedKey = data.picks.map((p) => `${p.position}:${p.player_id}:${+p.is_captain}${+p.is_vice_captain}`).join("|");
  return <TeamBuilder key={savedKey} teamName={teamName} actions={actions} {...data} />;
}

export function DemoLeague() {
  const { seed } = useDemo();
  return <LeagueView basePath={BASE} userId={DEMO_USER_ID} {...demoLeague(seed)} />;
}

export function DemoLeagueTeam({ userId, gameweek }: { userId: string; gameweek: number | null }) {
  const { seed } = useDemo();
  const view = demoLeagueTeam(seed, userId, gameweek);
  return view && <LeagueTeamView basePath={BASE} userId={userId} view={view} />;
}
