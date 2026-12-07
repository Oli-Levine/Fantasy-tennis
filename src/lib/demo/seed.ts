/**
 * Data for the public demo at /demo: a frozen copy of the real league.
 *
 * `snapshot.json` and the photos in `public/demo/players/` are exported from
 * the live database by .github/workflows/demo-snapshot.yml (re-run it to
 * refresh). The demo itself never reads or writes Supabase: everything here
 * is static, and the visitor's changes live in their browser tab.
 *
 * The visitor plays as the team that led the league in the latest published
 * gameweek, starting from that team's last locked squad.
 */
import type { Chip, Player, RuleCategory, RuleType, ScoringRule } from "@/lib/database.types";
import { computeStandings } from "@/lib/league";
import { scoreGameweek, type EntryPick, type PlayerResult } from "@/lib/scoring";
import type { SavedPick } from "@/lib/squad";
import { nextDeadline } from "@/lib/time";
import snapshotJson from "./snapshot.json";

/** The shape written by scripts/demo-snapshot/export.sql. */
export type DemoSnapshot = {
  takenAt: string;
  settings: { budget: number; freeTransfers: number; hitPoints: number; maxPerClubTeam: number };
  players: { key: string; name: string; clubTeam: number; price: number; isActive: boolean; photoPath: string | null }[];
  rules: { key: string; name: string; points: number; type: string; category: string; sortOrder: number; archived: boolean }[];
  managers: { key: string; teamName: string; displayName: string }[];
  gameweeks: {
    number: number;
    deadline: string;
    status: string;
    entries: Record<
      string,
      {
        chip: string | null;
        transfersMade: number;
        transferHit: number;
        points: number | null;
        picks: { position: number; player: string; captain: boolean; vice: boolean }[];
      }
    >;
    results: Record<string, { didNotPlay: boolean; counts: Record<string, number> }>;
  }[];
};

export const DEMO_SNAPSHOT = snapshotJson as unknown as DemoSnapshot;

/** When the snapshot was taken (ISO). */
export const DEMO_TAKEN_AT = DEMO_SNAPSHOT.takenAt;

export const DEMO_SETTINGS = {
  budget: Number(DEMO_SNAPSHOT.settings.budget),
  freeTransfers: DEMO_SNAPSHOT.settings.freeTransfers,
  hitPoints: DEMO_SNAPSHOT.settings.hitPoints,
  maxPerClubTeam: DEMO_SNAPSHOT.settings.maxPerClubTeam,
};

const stamp = DEMO_SNAPSHOT.takenAt;

export const DEMO_PLAYERS: Player[] = DEMO_SNAPSHOT.players.map((p) => ({
  id: p.key,
  name: p.name,
  club_team: p.clubTeam,
  price: Number(p.price),
  // A site path (/demo/players/p1.jpg): playerPhotoUrl() passes these through.
  photo_path: p.photoPath,
  is_active: p.isActive,
  is_test_data: false,
  created_at: stamp,
  updated_at: stamp,
}));

export const DEMO_RULES: ScoringRule[] = DEMO_SNAPSHOT.rules.map((r) => ({
  id: r.key,
  name: r.name,
  points: r.points,
  type: r.type as RuleType,
  category: r.category as RuleCategory,
  sort_order: r.sortOrder,
  archived_at: r.archived ? stamp : null,
  is_test_data: false,
  created_at: stamp,
  updated_at: stamp,
}));

export type DemoManager = { userId: string; teamName: string; displayName: string };

export const DEMO_MANAGERS: DemoManager[] = DEMO_SNAPSHOT.managers.map((m) => ({
  userId: m.key,
  teamName: m.teamName,
  displayName: m.displayName,
}));

export type DemoEntry = { picks: EntryPick[]; chip: Chip | null; transfersMade: number; transferHit: number };

export type DemoGameweek = {
  id: number;
  number: number;
  deadline: string;
  status: "published" | "locked" | "open";
  results: Record<string, PlayerResult>;
  entries: Record<string, DemoEntry>;
};

export type DemoSeed = { gameweeks: DemoGameweek[] };

/** The locked and published gameweeks from the snapshot (gameweek id = number). */
const PAST_GAMEWEEKS: DemoGameweek[] = DEMO_SNAPSHOT.gameweeks.map((g) => ({
  id: g.number,
  number: g.number,
  deadline: g.deadline,
  status: g.status === "published" ? "published" : "locked",
  results: g.status === "published" ? g.results : {},
  entries: Object.fromEntries(
    Object.entries(g.entries).map(([userId, e]) => [
      userId,
      {
        chip: e.chip as Chip | null,
        transfersMade: e.transfersMade,
        transferHit: e.transferHit,
        picks: e.picks.map((p) => ({
          position: p.position,
          playerId: p.player,
          isCaptain: p.captain,
          isViceCaptain: p.vice,
        })),
      },
    ]),
  ),
}));

/** Who led the league after the latest published gameweek: the visitor plays as them. */
function leader(): string {
  const published = PAST_GAMEWEEKS.filter((g) => g.status === "published");
  const points = published.flatMap((gw) => {
    const { entries } = scoreGameweek({ rules: DEMO_RULES, results: gw.results, entries: gw.entries });
    return Object.entries(entries).map(([userId, e]) => ({ userId, gameweekId: gw.id, points: e.total }));
  });
  const standings = computeStandings(DEMO_MANAGERS, points, published.map((g) => g.id));
  // Someone with a locked team to start from (the leader always has one).
  const withTeam = new Set(PAST_GAMEWEEKS.flatMap((g) => Object.keys(g.entries)));
  return standings.find((r) => withTeam.has(r.userId))?.userId ?? DEMO_MANAGERS[0]?.userId ?? "";
}

export const DEMO_USER_ID = leader();

/**
 * The snapshot's locked/published gameweeks, then the coming one (open), whose
 * deadline is the next Tuesday 21:00 after `now` so the countdown is always live.
 */
export function createDemoSeed(now: Date): DemoSeed {
  const last = PAST_GAMEWEEKS.at(-1);
  const deadline = nextDeadline(now);
  const number = (last?.number ?? 0) + 1;
  return {
    gameweeks: [
      ...PAST_GAMEWEEKS,
      {
        id: number,
        number,
        deadline: (last && deadline <= new Date(last.deadline) ? new Date(last.deadline) : deadline).toISOString(),
        status: "open",
        results: {},
        entries: {},
      },
    ],
  };
}

/**
 * The visitor's locked team the coming gameweek's transfers count against:
 * their latest one that wasn't a Free Hit (a Free Hit squad reverts afterwards).
 */
export function demoBaseline(seed: DemoSeed): DemoEntry | null {
  const past = seed.gameweeks.filter((g) => g.status !== "open" && g.entries[DEMO_USER_ID]);
  for (let i = past.length - 1; i >= 0; i--) {
    const entry = past[i].entries[DEMO_USER_ID];
    if (entry.chip !== "free_hit") return entry;
  }
  return null;
}

/** The visitor's squad at the start of the demo: their last locked team. */
export function initialDemoPicks(seed: DemoSeed): SavedPick[] {
  return (demoBaseline(seed)?.picks ?? []).map((p) => ({
    position: p.position,
    player_id: p.playerId,
    is_captain: p.isCaptain,
    is_vice_captain: p.isViceCaptain,
  }));
}
