import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { SavedPick } from "@/lib/squad";
import { createDemoSeed, DEMO_MANAGERS, DEMO_PLAYERS, DEMO_USER_ID, initialDemoPicks } from "./seed";
import {
  cancelDemoChip,
  demoLastScore,
  demoLeague,
  demoLeagueTeam,
  demoTeamData,
  parseDemoState,
  playDemoChip,
  saveDemoSquad,
  type DemoState,
} from "./state";

// A Monday afternoon in November (GMT): the next deadline is Tue 1 Dec 21:00.
const seed = createDemoSeed(new Date("2026-11-30T15:00:00Z"));
const start: DemoState = { picks: initialDemoPicks(seed), activeChip: null };

/** The starting squad with some players swapped (bench stays at position 5). */
function swap(replacements: Record<string, string>): SavedPick[] {
  return start.picks.map((p) => ({ ...p, player_id: replacements[p.player_id] ?? p.player_id }));
}

describe("demo seed", () => {
  it("has 12 players, 3 teams and 3 published gameweeks before the coming deadline", () => {
    expect(DEMO_PLAYERS).toHaveLength(12);
    expect(DEMO_MANAGERS).toHaveLength(3);
    expect(seed.gameweeks.map((g) => g.status)).toEqual(["published", "published", "published", "open"]);
    expect(seed.gameweeks[3].deadline).toBe("2026-12-01T21:00:00.000Z");
  });

  it("every locked team is within budget and the club limit", () => {
    const price = new Map(DEMO_PLAYERS.map((p) => [p.id, p.price]));
    const club = new Map(DEMO_PLAYERS.map((p) => [p.id, p.club_team]));
    for (const gw of seed.gameweeks) {
      for (const entry of Object.values(gw.entries)) {
        const ids = entry.picks.map((p) => p.playerId);
        expect(new Set(ids).size).toBe(5);
        expect(ids.reduce((sum, id) => sum + price.get(id)!, 0)).toBeLessThanOrEqual(35);
        const perClub = ids.map((id) => ids.filter((o) => club.get(o) === club.get(id)).length);
        expect(Math.max(...perClub)).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe("demo league and scores", () => {
  it("ranks all three teams after gameweek 3", () => {
    const league = demoLeague(seed);
    expect(league.latest).toEqual({ id: 3, number: 3 });
    expect(league.standings.map((r) => r.userId).sort()).toEqual(DEMO_MANAGERS.map((m) => m.userId).sort());
    expect(league.standings[0].rank).toBe(1);
  });

  it("scores the captain-didn't-play week with the vice-captain and the bench", () => {
    const team = demoLeagueTeam(seed, DEMO_USER_ID, 2)!;
    expect(team.selected?.number).toBe(2);
    const byId = new Map(team.score!.picks.map((p) => [p.playerId, p]));
    expect(byId.get("p1")!.didNotPlay).toBe(true);
    expect(team.score!.multiplierPlayerId).toBe("p4");
    expect(byId.get("p12")!.autoSubbedIn).toBe(true);
  });

  it("takes the transfer hit off and lists gameweeks newest first", () => {
    const team = demoLeagueTeam(seed, "priya", null)!;
    expect(team.entries.map((e) => e.number)).toEqual([3, 2, 1]);
    expect(team.score!.hit).toBe(5);
    expect(team.score!.total).toBe(team.score!.gross - 5);
    expect(demoLeagueTeam(seed, "nobody", null)).toBeNull();
  });

  it("shows the visitor's last gameweek on Home", () => {
    const last = demoLastScore(seed)!;
    expect(last.number).toBe(3);
    const league = demoLeague(seed);
    expect(league.standings.find((r) => r.userId === DEMO_USER_ID)!.gameweekPoints).toBe(last.score.total);
  });
});

describe("demo saves (local only)", () => {
  it("starts from the last locked team with 1 free transfer", () => {
    const team = demoTeamData(seed, start);
    expect(team.baselineIds).toHaveLength(5);
    expect(team.freeTransfers).toBe(1);
    expect(team.chipsUsed).toEqual([]);
  });

  it("one transfer is free, a second costs 5 points", () => {
    const one = saveDemoSquad(seed, start, swap({ p6: "p5" }));
    expect(one.result).toMatchObject({ ok: true, data: { transfersMade: 1, transferHit: 0 } });
    expect(one.state.picks.map((p) => p.player_id)).toContain("p5");

    const two = saveDemoSquad(seed, start, swap({ p6: "p5", p10: "p11" }));
    expect(two.result).toMatchObject({ ok: true, data: { transfersMade: 2, transferHit: 5 } });
  });

  it("transfers are free with a Wildcard", () => {
    const wildcard = playDemoChip(seed, start, "wildcard").state;
    const saved = saveDemoSquad(seed, wildcard, swap({ p6: "p5", p10: "p11" }));
    expect(saved.result).toMatchObject({ ok: true, data: { transferHit: 0 } });
  });

  it("refuses squads that break the rules and keeps the old state", () => {
    const cases: [SavedPick[], RegExp][] = [
      [swap({ p6: "p2" }), /over budget/], // 1s player for a 3s one: £37.5m
      [swap({ p6: "p8" }), /unavailable/],
      [swap({ p4: "p2", p6: "p7", p10: "p11" }), /Max 2 players from the 1s/], // £35.0m, but three 1s
      [start.picks.slice(0, 4), /Pick 5/],
      [swap({ p6: "p4" }), /Pick 5 different/],
    ];
    for (const [picks, error] of cases) {
      const { result, state } = saveDemoSquad(seed, start, picks);
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toMatch(error);
      expect(state).toBe(start);
    }
  });

  it("plays and cancels chips, one per gameweek", () => {
    const played = playDemoChip(seed, start, "triple_captain");
    expect(played.state.activeChip).toBe("triple_captain");
    expect(demoTeamData(seed, played.state).chipsUsed).toEqual([{ chip: "triple_captain", gameweekNumber: 4 }]);
    expect(playDemoChip(seed, played.state, "wildcard").result.ok).toBe(false);
    expect(cancelDemoChip(played.state, "triple_captain").state.activeChip).toBeNull();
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
