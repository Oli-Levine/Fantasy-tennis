import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEMO_MANAGERS } from "@/lib/demo/seed";
import { DemoLeagueTeam } from "../../demo-pages";

export const metadata: Metadata = { title: "Team · League" };

export default async function DemoLeagueTeamPage({ params, searchParams }: PageProps<"/demo/league/[userId]">) {
  const { userId } = await params;
  if (!DEMO_MANAGERS.some((m) => m.userId === userId)) notFound();
  const { gw } = await searchParams;
  const requested = Number(Array.isArray(gw) ? gw[0] : gw);
  return <DemoLeagueTeam userId={userId} gameweek={Number.isInteger(requested) ? requested : null} />;
}
