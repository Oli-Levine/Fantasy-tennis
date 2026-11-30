import type { Metadata } from "next";
import { LeagueView } from "@/components/views/league-view";
import { requireMember } from "@/lib/auth";
import { loadLeague } from "@/lib/league-data";

export const metadata: Metadata = { title: "League" };

export default async function LeaguePage() {
  const { user } = await requireMember();
  const league = await loadLeague();
  return <LeagueView basePath="" userId={user.id} {...league} />;
}
