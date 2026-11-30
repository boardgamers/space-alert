import test from "node:test";
import assert from "node:assert/strict";
import { forecastMovement, checkpointAppearance } from "../preview/threat-track.js";
import { THREATS, TRACKS } from "../src/game/catalog.js";
import { beginResolution, stepResolution } from "../src/game/resolution.js";
import { createTacticalView } from "../preview/tactical.js";
import { loadLocale, translate } from "../preview/i18n.js";

function scenario(id) {
  return beginResolution({ crewSize: 4, seed: "track-forecast", programs: Array.from({ length: 4 }, () => Array(12).fill(null)),
    threats: [{ cardId: id, turn: 2, zone: "white" }],
    tracks: Object.fromEntries(["red", "white", "blue", "internal"].map(zone => [zone, TRACKS[6]])) });
}

test("distance groups match actual constant speed, checkpoint acceleration, and per-turn acceleration", () => {
  for (const id of ["E1-07", "E1-10", "E2-01", "SE2-04", "SE3-107", "E3-109"]) {
    let r = scenario(id);
    const original = structuredClone(r);
    const groups = forecastMovement(r.threats[0], TRACKS[6]);
    assert.deepEqual(r, original, "forecast leaves game state untouched");
    for (const group of groups) {
      while (!r.outcome && !(r.turn === group.turn && r.step === "threats")) r = stepResolution(r);
      if (r.outcome) break;
      const start = r.threats[0].positionOnTrack;
      r = stepResolution(r);
      assert.equal(group.positions[0], start - 1, id);
      assert.equal(group.positions.at(-1), r.threats[0].positionOnTrack, `${id} at turn ${group.turn}`);
    }
  }
});

test("natural slowdown applies on the next turn, even when multiple checkpoints are crossed", () => {
  let r = scenario("E1-07");
  r.threats[0].effects.X = [{ type: "change", stat: "speed", amount: -2 }];
  const groups = forecastMovement(r.threats[0], TRACKS[6]);
  assert.deepEqual(groups.slice(0, 4).map(g => g.positions), [[15,14,13], [12,11,10], [9], [8]]);
  for (const group of groups.slice(0, 5)) {
    while (!(r.turn === group.turn && r.step === "threats")) r = stepResolution(r);
    r = stepResolution(r);
    assert.equal(group.positions.at(-1), r.threats[0].positionOnTrack);
  }
});

test("forecast rebases on the displayed resolution frame without replaying the current movement", () => {
  let r = scenario("E2-01");
  while (!(r.turn === 3 && r.step === "threats")) r = stepResolution(r);
  assert.equal(forecastMovement(r.threats[0], TRACKS[6], r)[0].turn, 3);
  r = stepResolution(r);
  const group = forecastMovement(r.threats[0], TRACKS[6], r)[0];
  assert.equal(group.turn, 4);
  assert.equal(group.positions[0], r.threats[0].positionOnTrack - 1);
  assert.equal(forecastMovement({ ...r.threats[0], status: "destroyed" }, TRACKS[6], r).length, 0);
});

test("crew-dependent slowdown is not assumed and uncertain trajectory changes stop the forecast", () => {
  const snake = { ...structuredClone(THREATS.find(t => t.id === "E3-109")), turn: 1 };
  assert.equal(forecastMovement(snake, TRACKS[6])[0].positions.length, 4);
  snake.effects.X = [{ type: "jump", direction: "left" }];
  const groups = forecastMovement(snake, TRACKS[6]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].positions.at(-1), 12);
  const other = { instance: 8, effects: { X: [{ type: "advance-others" }] } };
  assert.deepEqual(forecastMovement(snake, TRACKS[6], { threats: [other] }), []);
});

test("meteoroid empty checkpoints have no symbols and impact follows remaining health", () => {
  const meteor = structuredClone(THREATS.find(t => t.id === "E1-10"));
  assert.equal(checkpointAppearance(meteor, meteor.effects.X), null);
  assert.equal(checkpointAppearance(meteor, meteor.effects.Y), null);
  assert.deepEqual(checkpointAppearance(meteor, meteor.effects.Z), { icon: "impact", value: 5 });
  meteor.damage = 3;
  assert.deepEqual(checkpointAppearance(meteor, meteor.effects.Z), { icon: "impact", value: 2 });
});

test("a seven-turn mission includes the final threat movement, reports impact, and forecasts no later turns", async () => {
  let r = beginResolution({
    crewSize: 1, seed: "final-movement", turns: 7,
    programs: [Array(7).fill(null)],
    threats: [{ cardId: "E1-10", turn: 6, zone: "white" }],
    tracks: Object.fromEntries(["red", "white", "blue", "internal"].map(zone => [zone, TRACKS[6]])),
  });
  assert.deepEqual(forecastMovement(r.threats[0], TRACKS[6], r).map(g => g.turn), [6, 7, 8]);
  const lateFighter = { ...THREATS.find(t => t.id === "E1-07"), turn: 8 };
  assert.deepEqual(forecastMovement(lateFighter, TRACKS[6], r).map(g => g.turn), [8]);
  while (!r.outcome) r = stepResolution(r);
  const hit = r.log.find(e => e.type === "attack");
  assert.equal(hit.turn, 8);
  assert.equal(hit.absorbed, 1);
  assert.equal(hit.damage, 4);
  assert.deepEqual(forecastMovement(r.threats[0], TRACKS[6], r), []);
  await loadLocale("en");
  const { threatPortrait } = createTacticalView({
    t: (key) => translate("en", key), esc: String, symbol: () => "", zoneName: String,
  });
  const portrait = threatPortrait(r.threats[0]);
  assert.match(portrait, /data-outcome="impact"/);
  assert.match(portrait, />Impact<\/span>/);
  assert.doesNotMatch(portrait, /Escaped/);
});

test("internal threat attack effects show direct damage and impact icon unless explicitly shielded", async () => {
  const { effectDescription } = await import("../preview/text.js");
  await loadLocale("en");
  await loadLocale("fr");
  const hacked = THREATS.find(t => t.id === "I1-05");
  const shortCircuit = THREATS.find(t => t.id === "I3-102");
  const gunship = THREATS.find(t => t.id === "E1-05");
  assert.deepEqual(checkpointAppearance(hacked, hacked.effects.Z), { icon: "impact", value: 2 });
  assert.match(effectDescription(hacked.effects.Z[0], "en", hacked), /Direct damage 2/i);
  assert.match(effectDescription(hacked.effects.Z[0], "fr", hacked), /Dégâts directs 2/i);
  // Pulse Cannon Short Circuit is the one internal threat explicitly absorbed by shields.
  assert.deepEqual(checkpointAppearance(shortCircuit, shortCircuit.effects.Z), { icon: "laser", value: 1 });
  assert.match(effectDescription(shortCircuit.effects.Z[0], "en", shortCircuit), /Attack 1.*shields apply/i);
  // External normal attacks remain shielded attacks.
  assert.deepEqual(checkpointAppearance(gunship, gunship.effects.Z), { icon: "laser", value: 3 });
  assert.match(effectDescription(gunship.effects.Z[0], "en", gunship), /^Attack 3 hits its zone\.$/);
});
