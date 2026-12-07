/**
 * The demo's game logic as pure functions over the frozen league snapshot plus the
 * visitor's local state (their squad and chip). These mirror what the
 * database functions do for real managers (save_squad, play_chip,
 * cancel_chip), so the demo behaves like the real app.
 */
import type { EntryView, TeamView } from "@/components/views/league-team-view";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { chipInfo, isUnlimitedTransferChip } from "@/lib/chips";
import type { Chip } from "@/lib/database.types";
import type { LastScore } from "@/lib/last-score";
import { computeStandings } from "@/lib/league";
import type { LeagueData } from "@/lib/league-data";
import { scoreGameweek } from "@/lib/scoring";
import {
  BENCH_INDEX,
  fromPicks,
  isFull,
  playerIds,
  squadCost,
  squadProblems,
  transferSummary,
  type SavedPick,
} from "@/lib/squad";
import type { PlayerStats, TeamData } from "@/lib/team-data";
import {
  DEMO_MANAGERS,
  DEMO_PLAYERS,
  DEMO_RULES,
  DEMO_SETTINGS,
  DEMO_USER_ID,
  demoBaseline,
  type DemoSeed,
} from "./seed";

/** What the visitor can change. Kept in the browser only. */
export type DemoState = { picks: SavedPick[]; activeChip: Chip | null };

const playersById = new Map(DEMO_PLAYERS.map((p) => [p.id, p]));
const published = (seed: DemoSeed) => seed.gameweeks.filter((g) => g.status === "published");
const locked = (seed: DemoSeed) => seed.gameweeks.filter((g) => g.status !== "open");
const nextGameweek = (seed: DemoSeed) => seed.gameweeks.find((g) => g.status === "open")!;

/** Every published gameweek scored by the real scoring engine. */
export function scoreDemo(seed: DemoSeed) {
  return published(seed).map((gw) => ({
    gameweek: gw,
    ...scoreGameweek({
      rules: DEMO_RULES,
      results: gw.results,
      entries: Object.fromEntries(
        Object.entries(gw.entries).map(([userId, e]) => [userId, { picks: e.picks, chip: e.chip, transferHit: e.transferHit }]),
      ),
    }),
  }));
}

function playerStats(seed: DemoSeed): Record<string, PlayerStats> {
  const scored = scoreDemo(seed);
  const stats: Record<string, PlayerStats> = {};
  for (const p of DEMO_PLAYERS) stats[p.id] = { total: 0, last: scored.length ? 0 : null };
  scored.forEach(({ players }, i) => {
    for (const [id, s] of Object.entries(players)) {
      stats[id].total += s.points;
      if (i === scored.length - 1) stats[id].last = s.points;
    }
  });
  return stats;
}

/** Chips the visitor's demo team played in past gameweeks. */
function pastChips(seed: DemoSeed) {
  return locked(seed).flatMap((g) => {
    const chip = g.entries[DEMO_USER_ID]?.chip;
    return chip ? [{ chip, gameweekNumber: g.number }] : [];
  });
}

export function demoTeamData(seed: DemoSeed, state: DemoState): TeamData {
  const next = nextGameweek(seed);
  const baseline = demoBaseline(seed);
  return {
    players: DEMO_PLAYERS,
    picks: state.picks,
    budget: DEMO_SETTINGS.budget,
    maxPerClubTeam: DEMO_SETTINGS.maxPerClubTeam,
    nextGameweek: { id: next.id, number: next.number, deadline: next.deadline },
    baselineIds: baseline ? baseline.picks.map((p) => p.playerId) : null,
    freeTransfers: DEMO_SETTINGS.freeTransfers,
    hitPoints: DEMO_SETTINGS.hitPoints,
    activeChip: state.activeChip,
    chipsUsed: [
      ...pastChips(seed),
      ...(state.activeChip ? [{ chip: state.activeChip, gameweekNumber: next.number }] : []),
    ],
    stats: playerStats(seed),
  };
}

export function demoLeague(seed: DemoSeed): LeagueData {
  const scored = scoreDemo(seed);
  const points = scored.flatMap(({ gameweek, entries }) =>
    Object.entries(entries).map(([userId, e]) => ({ userId, gameweekId: gameweek.id, points: e.total })),
  );
  const last = scored.at(-1)?.gameweek;
  return {
    standings: computeStandings(DEMO_MANAGERS, points, scored.map((s) => s.gameweek.id)),
    latest: last ? { id: last.id, number: last.number } : null,
  };
}

/** The visitor's scored team in the latest published gameweek. */
export function demoLastScore(seed: DemoSeed): LastScore | null {
  const last = scoreDemo(seed).at(-1);
  const entry = last?.gameweek.entries[DEMO_USER_ID];
  if (!last || !entry) return null;
  return {
    gameweekId: last.gameweek.id,
    number: last.gameweek.number,
    chip: entry.chip,
    picks: entry.picks,
    score: last.entries[DEMO_USER_ID],
  };
}

/** A manager's locked squads for the League → team page (null = no such manager). */
export function demoLeagueTeam(seed: DemoSeed, userId: string, requestedGameweek: number | null): TeamView | null {
  const manager = DEMO_MANAGERS.find((m) => m.userId === userId);
  if (!manager) return null;
  const scored = scoreDemo(seed);
  const entries: EntryView[] = locked(seed)
    .filter((g) => g.entries[userId])
    .map((g): EntryView => {
      const e = g.entries[userId];
      return {
        gameweekId: g.id,
        number: g.number,
        status: g.status === "published" ? "published" : "locked",
        chip: e.chip,
        transfersMade: e.transfersMade,
        transferHit: e.transferHit,
      };
    })
    .reverse();
  const selected = entries.find((e) => e.gameweekId === requestedGameweek) ?? entries[0] ?? null;
  const week = seed.gameweeks.find((g) => g.id === selected?.gameweekId);
  const score = scored.find((s) => s.gameweek.id === selected?.gameweekId)?.entries[userId] ?? null;
  return {
    teamName: manager.teamName,
    displayName: manager.displayName,
    entries,
    selected,
    picks: week?.entries[userId]?.picks ?? [],
    players: playersById,
    score,
  };
}

type SaveResult = { transfersMade: number; transferHit: number };

/** Mirrors public.save_squad: full squad, armbands, available players, budget and club limit. */
export function saveDemoSquad(
  seed: DemoSeed,
  state: DemoState,
  picks: SavedPick[],
): { result: ActionResult<SaveResult>; state: DemoState } {
  const refuse = (error: string) => ({ result: fail(error), state });
  const squad = fromPicks(picks);
  const ids = playerIds(squad);
  if (picks.length !== BENCH_INDEX + 1 || !isFull(squad) || new Set(ids).size !== ids.length) {
    return refuse("Pick 5 different players: 4 starters and 1 bench.");
  }
  if (ids.some((id) => !playersById.has(id))) return refuse("That player isn't in the demo.");
  const team = demoTeamData(seed, state);
  const newcomers = ids.filter((id) => !team.baselineIds?.includes(id));
  const unavailable = newcomers.find((id) => !playersById.get(id)!.is_active);
  if (unavailable) return refuse(`${playersById.get(unavailable)!.name} is unavailable.`);
  const cost = squadCost(squad, (id) => playersById.get(id)!.price);
  const problems = squadProblems(squad, cost, DEMO_SETTINGS.budget, {
    max: DEMO_SETTINGS.maxPerClubTeam,
    clubOf: (id) => playersById.get(id)?.club_team,
  });
  if (problems.length) return refuse(problems[0]);
  if (squad[BENCH_INDEX]!.isCaptain || squad[BENCH_INDEX]!.isViceCaptain) {
    return refuse("The captain and vice-captain must be starters.");
  }

  const transfers = transferSummary(squad, {
    baselineIds: team.baselineIds,
    freeTransfers: DEMO_SETTINGS.freeTransfers,
    hitPoints: DEMO_SETTINGS.hitPoints,
    unlimited: isUnlimitedTransferChip(state.activeChip),
  });
  return {
    result: ok({ transfersMade: transfers.made, transferHit: transfers.hit }, "Team saved"),
    state: { ...state, picks: picks.map((p) => ({ ...p })) },
  };
}

/** Mirrors public.play_chip: one chip per gameweek, each once a season. */
export function playDemoChip(seed: DemoSeed, state: DemoState, chip: Chip): { result: ActionResult; state: DemoState } {
  if (state.activeChip) {
    return { result: fail(`You've already played ${chipInfo(state.activeChip).name} this gameweek.`), state };
  }
  const used = pastChips(seed).find((c) => c.chip === chip);
  if (used) return { result: fail(`You used ${chipInfo(chip).name} in GW${used.gameweekNumber}.`), state };
  return { result: ok(undefined, `${chipInfo(chip).name} played`), state: { ...state, activeChip: chip } };
}

export function cancelDemoChip(state: DemoState, chip: Chip): { result: ActionResult; state: DemoState } {
  if (state.activeChip !== chip) return { result: fail(`${chipInfo(chip).name} isn't active.`), state };
  return { result: ok(undefined, `${chipInfo(chip).name} cancelled`), state: { ...state, activeChip: null } };
}

/** Accepts a stored state only if it still fits the demo (otherwise the demo starts fresh). */
export function parseDemoState(raw: unknown): DemoState | null {
  if (!raw || typeof raw !== "object") return null;
  const { picks, activeChip } = raw as Partial<DemoState>;
  if (!Array.isArray(picks) || picks.length > BENCH_INDEX + 1) return null;
  const validPick = (p: SavedPick) =>
    p &&
    Number.isInteger(p.position) &&
    playersById.has(p.player_id) &&
    typeof p.is_captain === "boolean" &&
    typeof p.is_vice_captain === "boolean";
  if (!picks.every(validPick)) return null;
  if (activeChip != null && !["triple_captain", "free_hit", "wildcard"].includes(activeChip)) return null;
  return { picks, activeChip: activeChip ?? null };
}
