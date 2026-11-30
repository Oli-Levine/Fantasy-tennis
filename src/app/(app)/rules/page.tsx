import type { Metadata } from "next";
import { RulesView, type RulesSettings } from "@/components/views/rules-view";
import { requireMember } from "@/lib/auth";
import type { ScoringRule } from "@/lib/database.types";
import { DEMO_RULES } from "@/lib/dev-fixtures";
import { devAuthBypass } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rules" };

export default async function RulesPage() {
  await requireMember();
  const { rules, settings } = devAuthBypass()
    ? { rules: DEMO_RULES.filter((r) => !r.archived_at), settings: { budget: 35, freeTransfers: 1, hitPoints: 5, maxPerClubTeam: 2 } }
    : await loadRules();
  return <RulesView rules={rules} settings={settings} />;
}

async function loadRules(): Promise<{ rules: ScoringRule[]; settings: RulesSettings }> {
  const supabase = await createClient();
  const [rules, settings] = await Promise.all([
    supabase.from("scoring_rules").select("*").is("archived_at", null).order("sort_order").order("name"),
    supabase.from("club_settings").select("budget, free_transfers_per_gameweek, transfer_hit_points, max_per_club_team").single(),
  ]);
  if (rules.error) throw new Error(`Couldn't load the scoring rules: ${rules.error.message}`);
  if (settings.error) throw new Error(`Couldn't load the club settings: ${settings.error.message}`);
  return {
    rules: rules.data,
    settings: {
      budget: Number(settings.data.budget),
      freeTransfers: settings.data.free_transfers_per_gameweek,
      hitPoints: settings.data.transfer_hit_points,
      maxPerClubTeam: settings.data.max_per_club_team ?? 2,
    },
  };
}
