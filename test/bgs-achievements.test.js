import test from "node:test";
import assert from "node:assert/strict";
import {
  achievementManifestSchema,
  achievementResultsSchema,
} from "@boardgamers/protocol/achievements";
import * as engine from "../bgs/engine.js";

function finishedState(overrides = {}) {
  const base = {
    stage: "resolution",
    untimed: false,
    mission: { id: "realmission1", doubleActions: false },
    players: [{ seat: 0 }, { seat: 1 }, { seat: 2 }, { seat: 3 }],
    game: {
      difficulty: [1, 2],
      seriousDifficulty: [1, 2],
      campaign: null,
      resolution: {
        ship: {
          destroyed: false,
          zones: {
            red: { damage: [] },
            white: { damage: [] },
            blue: { damage: [] },
          },
        },
        threats: [
          { id: "E1-01", severity: "normal", status: "destroyed" },
          { id: "SE1-01", severity: "serious", status: "destroyed" },
          { id: "SE2-01", severity: "serious", status: "destroyed" },
        ],
        outcome: {
          survived: true,
          score: 34,
          threatPoints: 26,
          visual: 8,
          bonus: 0,
          penalties: 0,
        },
      },
    },
  };
  return { ...base, ...overrides };
}

test("achievementDefinitions matches BGS protocol schema and returns clones", () => {
  const manifest = engine.achievementDefinitions();
  achievementManifestSchema.parse(manifest);
  assert.equal(manifest.revision, 1);
  assert.equal(manifest.achievements.length, 16);
  manifest.achievements[0].name = "mutated";
  assert.notEqual(engine.achievementDefinitions().achievements[0].name, "mutated");
});

test("unfinished, tutorial, and cancelled games return no achievement results", () => {
  const running = engine.init(
    2,
    [],
    { mission: "realmission1" },
    "ach-seed",
    "a",
    { now: 1000, gameId: "g1", playerIds: ["a", "b"], present: [0, 1] },
  );
  assert.deepEqual(engine.achievements(running), []);
  assert.deepEqual(engine.achievements(engine.dropPlayer(running)), []);
  assert.deepEqual(
    engine.achievements(finishedState({ tutorial: { id: "first-shot" } })),
    [],
  );
});

test("survived and lost games award accurate schema-valid feats per seat", () => {
  const manifest = engine.achievementDefinitions();
  const won = finishedState();
  const winResults = achievementResultsSchema(manifest, 4).parse(
    engine.achievements(won),
  );
  assert.equal(winResults.length, 4);
  for (let i = 0; i < 4; i++) {
    assert.equal(winResults[i].seat, i);
    assert.equal(winResults[i].outcome, "win");
    assert.deepEqual(winResults[i].earned, [
      "safe-jump",
      "standard-mission",
      "real-time-nerve",
      "flawless-hull",
      "no-penalties",
      "clean-sweep",
      "serious-hunter",
      "sharp-eyes",
      "score-30",
      "yellow-alert",
      "full-bridge",
    ]);
  }

  // Surviving by a thread (6 hull damage in Red)
  const narrow = finishedState();
  narrow.game.resolution.ship.zones.red.damage = ["a", "b", "c", "d", "e", "f"];
  narrow.game.resolution.outcome.penalties = 12;
  narrow.game.resolution.outcome.score = 18;
  narrow.game.resolution.outcome.visual = 2;
  const narrowRes = achievementResultsSchema(manifest, 4).parse(
    engine.achievements(narrow),
  );
  assert.ok(narrowRes[0].earned.includes("by-a-thread"));
  assert.ok(!narrowRes[0].earned.includes("flawless-hull"));
  assert.ok(!narrowRes[0].earned.includes("no-penalties"));
  assert.ok(!narrowRes[0].earned.includes("score-30"));

  // Expansion: red threats, double actions, 5-mission campaign
  const exp = finishedState({
    mission: { id: "doubleActionMission1", doubleActions: true },
    players: [{ seat: 0 }, { seat: 1 }],
  });
  exp.game.difficulty = [2, 3];
  exp.game.campaign = {
    limit: 5,
    missions: [{}, {}, {}, {}, {}],
    outcome: { survived: true, score: 85, threatPoints: 80, visual: 5, bonus: 0, penalties: 0 },
  };
  const expRes = achievementResultsSchema(manifest, 2).parse(
    engine.achievements(exp),
  );
  assert.ok(expRes[0].earned.includes("red-alert"));
  assert.ok(expRes[0].earned.includes("double-time"));
  assert.ok(expRes[0].earned.includes("three-mission-campaign"));
  assert.ok(expRes[0].earned.includes("five-mission-campaign"));
  assert.ok(!expRes[0].earned.includes("score-30"));
  assert.ok(!expRes[0].earned.includes("full-bridge"));

  // Lost mission awards no feats and reports explicit loss outcome
  const lost = finishedState();
  lost.game.resolution.ship.destroyed = true;
  lost.game.resolution.outcome = {
    survived: false,
    score: 0,
    threatPoints: 10,
    visual: 0,
    bonus: 0,
    penalties: 14,
  };
  const lossRes = achievementResultsSchema(manifest, 4).parse(
    engine.achievements(lost),
  );
  assert.equal(lossRes.length, 4);
  for (const r of lossRes) {
    assert.equal(r.outcome, "loss");
    assert.deepEqual(r.earned, []);
  }
});
