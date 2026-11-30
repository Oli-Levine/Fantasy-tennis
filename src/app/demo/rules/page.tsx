import type { Metadata } from "next";
import { RulesView } from "@/components/views/rules-view";
import { DEMO_RULES, DEMO_SETTINGS } from "@/lib/demo/seed";

export const metadata: Metadata = { title: "Rules" };

export default function DemoRulesPage() {
  return <RulesView rules={DEMO_RULES} settings={DEMO_SETTINGS} />;
}
