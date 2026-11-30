import { InstallPrompt } from "@/components/app/install-prompt";
import { HomeView } from "@/components/views/home-view";
import { requireMember } from "@/lib/auth";
import { loadLastScore } from "@/lib/last-score";
import { loadLeague } from "@/lib/league-data";
import { loadTeamData } from "@/lib/team-data";

export default async function HomePage() {
  const { user, profile } = await requireMember();
  const [team, league] = await Promise.all([loadTeamData(user.id), loadLeague()]);
  const last = await loadLastScore(user.id, league.latest);

  return (
    <HomeView
      basePath=""
      userId={user.id}
      teamName={profile.team_name}
      isPlaying={profile.is_playing !== false}
      players={team.players}
      picks={team.picks}
      budget={team.budget}
      nextGameweek={team.nextGameweek}
      stats={team.stats}
      activeChip={team.activeChip}
      league={league}
      last={last}
      footer={<InstallPrompt />}
    />
  );
}
