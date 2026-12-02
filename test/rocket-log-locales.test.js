import assert from "node:assert/strict";
import test from "node:test";
import { loadLocale, translateCount } from "../preview/i18n.js";
import { eventDescription } from "../preview/text.js";
import { beginResolution, resolveAll } from "../src/game/resolution.js";
import { TRACKS, threatById } from "../src/game/catalog.js";
import { resolutionEffects } from "../preview/resolution-effects.js";

const examples = {
  en: ["1 rocket launched", "2 rockets launched", "5 rockets launched"],
  fr: ["1 roquette lancée", "2 roquettes lancées", "5 roquettes lancées"],
  pl: ["Wystrzelono 1 rakietę", "Wystrzelono 2 rakiety", "Wystrzelono 5 rakiet"],
  ru: ["Запущена 1 ракета", "Запущены 2 ракеты", "Запущено 5 ракет"],
};

test("rocket launch logs use whole-event plural forms in English, French, Polish and Russian", async () => {
  for (const [locale, phrases] of Object.entries(examples)) {
    await loadLocale(locale);
    for (const [index, count] of [1, 2, 5].entries()) {
      assert.equal(translateCount(locale, "text.rockets_launched", count), phrases[index]);
      assert.equal(eventDescription({ type: "rocket-launched", count }, locale, []), phrases[index]);
    }
  }
});

test("rocket launch event descriptions retain crew and threat context", async () => {
  await loadLocale("en");
  assert.equal(
    eventDescription(
      { type: "rocket-launched", count: 2, crew: 0, threat: "r1" },
      "en",
      [{ instance: "r1", card: { name: "Scout" } }],
    ),
    "Crew 1 · 2 rockets launched · Scout",
  );
});

test("missed rockets emit rocket-missed events with reasons and visual miss effects", async () => {
  await loadLocale("en");
  const tracks = Object.fromEntries(["red", "white", "blue", "internal"].map((z) => [z, TRACKS[1]]));
  // Launch a rocket when only Jellyfish (noRockets: true) is in range 1-2.
  const r = resolveAll(beginResolution({
    crewSize: 4,
    seed: "rocket-miss-test",
    turns: 7,
    programs: [["blue", "lift", "C"].map((a) => ({ actions: [a] })), [], [], []],
    threats: [{ cardId: "E2-05", instance: 0, turn: 1, zone: "red" }],
    tracks,
  }));
  const missed = r.log.find((e) => e.type === "rocket-missed");
  assert.ok(missed, "rocket-missed logged when target ignores rockets");
  assert.equal(missed.reason, "no-rockets");
  assert.match(eventDescription(missed, "en", r.threats), /ignore rockets/i);
  const idx = r.frames.findIndex((f) => f.turn === missed.turn && f.step === "threats");
  assert.ok(idx > 0);
  const fx = resolutionEffects(r, r.frames[idx - 1], r.frames[idx]);
  assert.ok(fx.some((e) => e.kind === "rocket-miss"), "rocket-miss visual effect emitted");
});

test("threat-hit shows weapon damage breakdown and threat-action describes actual effects", async () => {
  await Promise.all([loadLocale("en"), loadLocale("fr")]);
  const jelly = { ...threatById("E2-05"), instance: 0 };
  const crab = { ...threatById("SE2-04"), instance: 1 };
  assert.equal(
    eventDescription(
      { type: "threat-hit", threat: 1, damage: 3, shield: 2, hits: [{ kind: "heavy", strength: 5 }] },
      "en",
      [jelly, crab],
    ),
    "Heavy laser 5 − 2 armor = 3 damage · Nebula Crab",
  );
  assert.equal(
    eventDescription(
      { type: "threat-hit", threat: 0, damage: 6, shield: -2, hits: [{ kind: "heavy", strength: 4 }] },
      "en",
      [jelly, crab],
    ),
    "Heavy laser 4 + 2 (armor -2) = 6 damage · Jellyfish",
  );
  const actionLine = eventDescription(
    { type: "threat-action", threat: 0, mark: "X" },
    "en",
    [jelly, crab],
  );
  assert.doesNotMatch(actionLine, /^Action X/);
  assert.match(actionLine, /Attack 1 hits all zones.*Heal half/i);
  assert.match(actionLine, /Jellyfish/);
});
