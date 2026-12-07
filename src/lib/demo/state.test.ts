import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { SavedPick } from "@/lib/squad";
import {
  createDemoSeed,
  DEMO_MANAGERS,
  DEMO_PLAYERS,
  DEMO_RULES,
  DEMO_SETTINGS,
  DEMO_SNAPSHOT,
  DEMO_USER_ID,
  initialDemoPicks,
} from "./seed";
import {
  cancelDemoChip,
  demoLastScore,
  demoLeague,
  demoLeagueTeam,
  demoTeamData,
  parseDemoState,
  playDemoChip,
  saveDemoSquad,
  scoreDemo,
  type DemoState,
} from "./state";

// A Monday afternoon after the snapshot (GMT): the next deadline is Tue 8 Dec 21:00.
const seed = createDemoSeed(new Date("2026-12-07T15:00:00Z"));
const start: DemoState = { picks: initialDemoPicks(seed), activeChip: null };
const players = new Map(DEMO_PLAYERS.map((p) => [p.id, p]));
const startIds = start.picks.map((p) => p.player_id);
const benchId = start.picks.find((p) => p.position === 5)!.player_id;

/** The starting squad with some players swapped (bench stays at position 5). */
function swap(replacements: Record<string, string>): SavedPick[] {
  return start.picks.map((p) => ({ ...p, player_id: replacements[p.player_id] ?? p.player_id }));
}

/** Like-for-like swaps for the bench player that keep the squad legal. */
function legalSwapsForBench(): string[] {
  const out = players.get(benchId)!;
  const cost = startIds.reduce((sum, id) => sum + players.get(id)!.price, 0) - out.price;
  return DEMO_PLAYERS.filter(
    (p) =>
      p.is_active &&
      !startIds.includes(p.id) &&
      cost + p.price <= DEMO_SETTINGS.budget + 1e-9 &&
      startIds.filter((id) => id !== benchId && players.get(id)!.club_team === p.club_team).length <
        DEMO_SETTINGS.maxPerClubTeam,
  ).map((p) => p.id);
}

describe("demo snapshot", () => {
  it("has the real players, rules and managers", () => {
    expect(DEMO_PLAYERS.length).toBeGreaterThan(0);
    expect(DEMO_RULES.length).toBeGreaterThan(0);
    expect(DEMO_MANAGERS.length).toBeGreaterThan(0);
    for (const p of DEMO_PLAYERS) {
      expect(p.photo_path === null || /^\/demo\/players\/p\d+\.jpg$/.test(p.photo_path), p.name).toBe(true);
    }
  });

  it("bundles every photo it points at", () => {
    for (const p of DEMO_PLAYERS.filter((p) => p.photo_path)) {
      expect(existsSync(join("public", p.photo_path!)), p.photo_path!).toBe(true);
    }
  });

  it("keeps the snapshot's gameweeks, then the coming deadline as an open gameweek", () => {
    const past = DEMO_SNAPSHOT.gameweeks;
    expect(seed.gameweeks.map((g) => g.number)).toEqual([...past.map((g) => g.number), past.at(-1)!.number + 1]);
    expect(seed.gameweeks.at(-1)).toMatchObject({ status: "open", deadline: "2026-12-08T21:00:00.000Z" });
  });

  it("scores every locked team exactly as the live app stored it", () => {
    for (const { gameweek, entries } of scoreDemo(seed)) {
      const stored = DEMO_SNAPSHOT.gameweeks.find((g) => g.number === gameweek.number)!.entries;
      for (const [userId, entry] of Object.entries(entries)) {
        expect(entry.total, `GW${gameweek.number} ${userId}`).toBe(stored[userId].points);
      }
    }
  });
});

describe("demo league and scores", () => {
  it("lets the visitor play as the league leader", () => {
    const league = demoLeague(seed);
    expect(league.latest?.number).toBe(seed.gameweeks.filter((g) => g.status === "published").at(-1)!.number);
    expect(league.standings[0]).toMatchObject({ userId: DEMO_USER_ID, rank: 1 });
    expect(league.standings.map((r) => r.userId).sort()).toEqual(
      DEMO_MANAGERS.filter((m) => league.standings.some((r) => r.userId === m.userId))
        .map((m) => m.userId)
        .sort(),
    );
  });

  it("lists a team's locked and published gameweeks, newest first", () => {
    const team = demoLeagueTeam(seed, DEMO_USER_ID, null)!;
    const numbers = team.entries.map((e) => e.number);
    expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
    const lockedWeek = seed.gameweeks.find((g) => g.status === "locked" && g.entries[DEMO_USER_ID]);
    if (lockedWeek) {
      expect(team.selected).toMatchObject({ number: lockedWeek.number, status: "locked" });
      expect(team.score).toBeNull();
      expect(team.picks).toHaveLength(5);
    }
    const publishedWeek = demoLeagueTeam(seed, DEMO_USER_ID, 1)!;
    expect(publishedWeek.selected?.status).toBe("published");
    expect(publishedWeek.score).not.toBeNull();
    expect(demoLeagueTeam(seed, "nobody", null)).toBeNull();
  });

  it("shows the visitor's last published gameweek on Home", () => {
    const last = demoLastScore(seed)!;
    const league = demoLeague(seed);
    expect(last.number).toBe(league.latest!.number);
    expect(league.standings.find((r) => r.userId === DEMO_USER_ID)!.gameweekPoints).toBe(last.score.total);
  });
});

describe("demo saves (local only)", () => {
  it("starts from the visitor's last locked team", () => {
    const team = demoTeamData(seed, start);
    expect(start.picks).toHaveLength(5);
    expect(team.baselineIds?.slice().sort()).toEqual([...startIds].sort());
    expect(team.freeTransfers).toBe(DEMO_SETTINGS.freeTransfers);
  });

  it("one transfer is free, more cost points", () => {
    const [first] = legalSwapsForBench();
    expect(first).toBeDefined();
    const one = saveDemoSquad(seed, start, swap({ [benchId]: first }));
    expect(one.result).toMatchObject({ ok: true, data: { transfersMade: 1, transferHit: 0 } });
    expect(one.state.picks.map((p) => p.player_id)).toContain(first);
  });

  it("refuses squads that break the rules and keeps the old state", () => {
    const cases: [SavedPick[], RegExp][] = [
      [start.picks.slice(0, 4), /Pick 5/],
      [swap({ [benchId]: startIds[0] }), /Pick 5 different/],
    ];
    const pricey = DEMO_PLAYERS.filter((p) => p.is_active && !startIds.includes(p.id)).sort((a, b) => b.price - a.price);
    const cost = startIds.reduce((sum, id) => sum + players.get(id)!.price, 0);
    const cheapest = [...startIds].sort((a, b) => players.get(a)!.price - players.get(b)!.price)[0];
    if (pricey[0] && cost - players.get(cheapest)!.price + pricey[0].price > DEMO_SETTINGS.budget) {
      cases.push([swap({ [cheapest]: pricey[0].id }), /over budget|Max \d players/]);
    }
    const unavailable = DEMO_PLAYERS.find((p) => !p.is_active && !startIds.includes(p.id));
    if (unavailable) cases.push([swap({ [benchId]: unavailable.id }), /unavailable/]);
    for (const [picks, error] of cases) {
      const { result, state } = saveDemoSquad(seed, start, picks);
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toMatch(error);
      expect(state).toBe(start);
    }
  });

  it("plays and cancels chips, one per gameweek and each once a season", () => {
    const used = demoTeamData(seed, start).chipsUsed.map((c) => c.chip);
    const left = (["triple_captain", "wildcard", "free_hit"] as const).filter((c) => !used.includes(c));
    for (const chip of used) expect(playDemoChip(seed, start, chip).result.ok).toBe(false);
    if (left.length) {
      const played = playDemoChip(seed, start, left[0]);
      expect(played.state.activeChip).toBe(left[0]);
      const next = seed.gameweeks.at(-1)!.number;
      expect(demoTeamData(seed, played.state).chipsUsed).toContainEqual({ chip: left[0], gameweekNumber: next });
      if (left[1]) expect(playDemoChip(seed, played.state, left[1]).result.ok).toBe(false);
      expect(cancelDemoChip(played.state, left[0]).state.activeChip).toBeNull();
    }
    expect(cancelDemoChip(start, "wildcard").result.ok).toBe(false);
  });

  it("only restores stored state that fits the demo", () => {
    expect(parseDemoState(start)).toEqual(start);
    expect(parseDemoState(null)).toBeNull();
    expect(parseDemoState({ picks: [{ position: 1, player_id: "real-uuid", is_captain: true, is_vice_captain: false }] })).toBeNull();
    expect(parseDemoState({ picks: [], activeChip: "bench_boost" })).toBeNull();
  });
});

describe("demo isolation", () => {
  it("demo code never imports Supabase or the sign-in helpers", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const path = join(dir, f);
        return statSync(path).isDirectory() ? files(path) : [path];
      });
    const sources = [...files("src/lib/demo"), ...files("src/app/demo"), ...files("src/components/views")];
    for (const file of sources) {
      const text = readFileSync(file, "utf8");
      // Type-only imports are fine: they vanish when compiled.
      expect(text, file).not.toMatch(/^import (?!type )[^;]*from "@\/lib\/(supabase|auth|team-data|league-data|last-score)/m);
    }
  });
});
