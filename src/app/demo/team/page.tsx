import type { Metadata } from "next";
import { DemoTeam } from "../demo-pages";

export const metadata: Metadata = { title: "Team" };

export default function DemoTeamPage() {
  return <DemoTeam />;
}
