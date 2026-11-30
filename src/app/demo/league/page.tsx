import type { Metadata } from "next";
import { DemoLeague } from "../demo-pages";

export const metadata: Metadata = { title: "League" };

export default function DemoLeaguePage() {
  return <DemoLeague />;
}
