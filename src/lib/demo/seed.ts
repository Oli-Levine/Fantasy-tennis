/**
 * Fake data for the public demo at /demo. Everything here lives in the
 * browser: the demo never reads or writes Supabase.
 *
 * 12 players across the 1s–6s, 3 managers and 3 published gameweeks of
 * results, scored by the real scoring engine (src/lib/scoring.ts).
 */
import type { Chip, Player, ScoringRule } from "@/lib/database.types";
import type { EntryPick, PlayerResult } from "@/lib/scoring";
import type { SavedPick } from "@/lib/squad";
import { nextDeadline } from "@/lib/time";

export const DEMO_USER_ID = "you";

export const DEMO_SETTINGS = { budget: 35, freeTransfers: 1, hitPoints: 5, maxPerClubTeam: 2 };

const stamp = "2026-09-01T12:00:00Z";
const base = { created_at: stamp, updated_at: stamp, photo_path: null, is_test_data: true };

// [name, club team, price, available]
const PLAYER_ROWS: [string, number, number, boolean][] = [
  ["Ava Thornton", 1, 10.5, true],
  ["Ben Achebe", 1, 9.5, true],
  ["Chloe Marsh", 2, 9.0, true],
  ["Harry Lindqvist", 2, 8.0, true],
  ["Isla Mensah", 3, 7.5, true],
  ["Kiran Patel", 3, 7.0, true],
  ["Oscar Bright", 1, 6.5, true],
  ["Poppy Adeyemi", 4, 6.0, false],
  ["Will Carver", 5, 5.5, true],
  ["Vera Blackwood", 5, 5.0, true],
  ["Daisy Nkemelu", 6, 4.5, true],
  ["Milo Tran", 6, 4.0, true],
];

export const DEMO_PLAYERS: Player[] = PLAYER_ROWS.map(([name, club_team, price, is_active], i) => ({
  ...base,
  id: `p${i + 1}`,
  name,
  club_team,
  price,
  is_active,
}));

// [name, points, type, category]
const RULE_ROWS: [string, number, ScoringRule["type"], ScoringRule["category"]][] = [
  ["Played a match", 1, "tick", "match"],
  ["Won match", 5, "tick", "match"],
  ["Sets won", 1, "count", "match"],
  ["Bagel (won a set 6–0)", 2, "count", "match"],
  ["Got bagelled", -1, "count", "match"],
  ["Attended social", 2, "tick", "other"],
  ["No-show", -5, "tick", "other"],
];

export const DEMO_RULES: ScoringRule[] = RULE_ROWS.map(([name, points, type, category], i) => ({
  created_at: stamp,
  updated_at: stamp,
  is_test_data: true,
  id: `r${i + 1}`,
  name,
  points,
  type,
  category,
  sort_order: (i + 1) * 10,
  archived_at: null,
}));

export const DEMO_MANAGERS = [
  { userId: DEMO_USER_ID, teamName: "Baseline Bandits", displayName: "You (demo)" },
  { userId: "priya", teamName: "Net Gains", displayName: "Priya Shah" },
  { userId: "tom", teamName: "Love Means Nothing", displayName: "Tom Hale" },
];

/** One match (or a "did not play") as raw rule counts. */
function result(
  outcome: "won" | "lost" | "dnp",
  sets = 0,
  extra: { bagels?: number; bagelled?: number; social?: boolean } = {},
): PlayerResult {
  const counts: Record<string, number> = {};
  if (outcome !== "dnp") {
    counts.r1 = 1;
    if (outcome === "won") counts.r2 = 1;
    if (sets) counts.r3 = sets;
    if (extra.bagels) counts.r4 = extra.bagels;
    if (extra.bagelled) counts.r5 = extra.bagelled;
  }
  if (extra.social) counts.r6 = 1;
  return { didNotPlay: outcome === "dnp", counts };
}

/** Raw results per published gameweek (index 0 = GW1), keyed by player id. */
const RESULTS: Record<string, PlayerResult>[] = [
  {
    p1: result("won", 2, { bagels: 1, social: true }),
    p2: result("lost", 1),
    p3: result("won", 2),
    p4: result("won", 2, { social: true }),
    p5: result("lost", 0, { bagelled: 1 }),
    p6: result("won", 2),
    p7: result("lost", 1),
    p8: result("dnp"),
    p9: result("won", 2),
    p10: result("lost", 1),
    p11: result("won", 2, { bagels: 2 }),
    p12: result("lost", 0),
  },
  {
    // Ava (a popular captain) misses the week but goes to the social.
    p1: result("dnp", 0, { social: true }),
    p2: result("won", 2, { bagels: 1 }),
    p3: result("lost", 1),
    p4: result("won", 2),
    p5: result("won", 2),
    p6: result("lost", 1, { social: true }),
    p7: result("won", 2),
    p8: result("dnp"),
    p9: result("lost", 0, { bagelled: 2 }),
    p10: result("won", 2),
    p11: result("lost", 1),
    p12: result("won", 2),
  },
  {
    p1: result("won", 2),
    p2: result("won", 2, { social: true }),
    p3: result("won", 2, { bagels: 1 }),
    p4: result("lost", 1),
    p5: result("lost", 1),
    p6: result("won", 2, { social: true }),
    p7: result("won", 2),
    p8: result("dnp"),
    p9: result("won", 2),
    p10: result("lost", 0),
    p11: result("won", 2),
    p12: result("lost", 1),
  },
];

export type DemoEntry = { picks: EntryPick[]; chip: Chip | null; transfersMade: number; transferHit: number };

/** "p1C p4V p6 p10 | p12": starters then bench, C = captain, V = vice-captain. */
function team(spec: string): EntryPick[] {
  return spec
    .replace("|", "")
    .trim()
    .split(/\s+/)
    .map((token, i) => ({
      position: i + 1,
      playerId: token.replace(/[CV]$/, ""),
      isCaptain: token.endsWith("C"),
      isViceCaptain: token.endsWith("V"),
    }));
}

/** Each manager's locked team per published gameweek (index 0 = GW1). */
const ENTRIES: Record<string, DemoEntry[]> = {
  [DEMO_USER_ID]: [
    { picks: team("p1C p4V p6 p9 | p12"), chip: null, transfersMade: 0, transferHit: 0 },
    { picks: team("p1C p4V p6 p10 | p12"), chip: null, transfersMade: 1, transferHit: 0 },
    { picks: team("p1C p4V p6 p10 | p12"), chip: null, transfersMade: 0, transferHit: 0 },
  ],
  priya: [
    { picks: team("p2C p3V p5 p12 | p10"), chip: null, transfersMade: 0, transferHit: 0 },
    { picks: team("p2C p3V p5 p12 | p10"), chip: "triple_captain", transfersMade: 0, transferHit: 0 },
    { picks: team("p2C p3V p7 p11 | p10"), chip: null, transfersMade: 2, transferHit: 5 },
  ],
  tom: [
    { picks: team("p3C p1V p7 p12 | p10"), chip: null, transfersMade: 0, transferHit: 0 },
    { picks: team("p3C p1V p7 p12 | p10"), chip: null, transfersMade: 0, transferHit: 0 },
    { picks: team("p2C p4V p5 p11 | p9"), chip: "wildcard", transfersMade: 4, transferHit: 0 },
  ],
};

export type DemoGameweek = {
  id: number;
  number: number;
  deadline: string;
  status: "published" | "open";
  results: Record<string, PlayerResult>;
  entries: Record<string, DemoEntry>;
};

export type DemoSeed = { gameweeks: DemoGameweek[] };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Three published gameweeks before the coming Tuesday 21:00 deadline, which is
 * gameweek 4 (open). Built from `now` so the countdown is always live.
 */
export function createDemoSeed(now: Date): DemoSeed {
  const next = nextDeadline(now).getTime();
  const published: DemoGameweek[] = RESULTS.map((results, i) => ({
    id: i + 1,
    number: i + 1,
    deadline: new Date(next - (RESULTS.length - i) * WEEK_MS).toISOString(),
    status: "published",
    results,
    entries: Object.fromEntries(Object.entries(ENTRIES).map(([userId, entries]) => [userId, entries[i]])),
  }));
  return {
    gameweeks: [
      ...published,
      {
        id: published.length + 1,
        number: published.length + 1,
        deadline: new Date(next).toISOString(),
        status: "open",
        results: {},
        entries: {},
      },
    ],
  };
}

/** The viewer's squad at the start of the demo: their last locked team. */
export function initialDemoPicks(seed: DemoSeed): SavedPick[] {
  const last = seed.gameweeks.filter((g) => g.status === "published").at(-1)!;
  return last.entries[DEMO_USER_ID].picks.map((p) => ({
    position: p.position,
    player_id: p.playerId,
    is_captain: p.isCaptain,
    is_vice_captain: p.isViceCaptain,
  }));
}
