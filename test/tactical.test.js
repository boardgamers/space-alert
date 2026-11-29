import test from "node:test";
import assert from "node:assert/strict";
import { pictogram } from "../preview/icons.js";
import { createTacticalView } from "../preview/tactical.js";
import { createLesson } from "../src/tutorials.js";
import { loadLocale, translate } from "../preview/i18n.js";
import { tutorialTextHtml } from "../preview/tutorial-text.js";

test("shared action glyphs have distinct accents without changing their silhouettes", () => {
  for (const [action, accent, shape] of [["A", "fire", "laser"], ["B", "energy", "reactor"], ["C", "systems", "systems"]]) {
    assert.match(pictogram(action), new RegExp(`action-${accent}`));
    assert.equal(pictogram(action).match(/<path.*$/)[0], pictogram(shape).match(/<path.*$/)[0]);
    assert.match(pictogram(action), /aria-hidden="true" focusable="false"/);
  }
  // Keep one long horizontal beam, a side-on barrel and a small two-stroke
  // muzzle flash rather than the former lock-like silhouette and three rays.
  assert.match(pictogram("laser"), /M2 9h8v6H2z/);
  assert.match(pictogram("laser"), /M10 12h12/);
  assert.match(pictogram("laser"), /M12 8l2 2m-2 6 2-2/);
  assert.doesNotMatch(pictogram("laser"), /M9 9l8-6/);
  assert.notEqual(pictogram("impact"), pictogram("laser"));
  assert.doesNotMatch(pictogram("impact"), /action-icon/);
});

for (const locale of ["en", "fr"]) {
  test(`${locale}: weapon power is localized, numbered and separate from Fire`, async () => {
    await loadLocale(locale);
    const t = (key, vars) => translate(locale, key, vars);
    const ship = structuredClone(createLesson("energy", 0).game.initialShip);
    ship.zones.red.damage.push("upper-weapon");
    const labels = [];
    const tactical = createTacticalView({ t, esc: String, zoneName: z => z,
      symbol: (icon, label, value) => { labels.push({ icon, label, value }); return `<span role="img" aria-label="${label}">${pictogram(icon)}${value}</span>`; },
    });
    const html = tactical.shipCutaway({ ship, selectedCrew: 0, canPlan: true, crewLabel: id => `Crew ${id + 1}` });
    const powers = labels.filter(s => s.icon === "impact");
    assert.deepEqual(powers.map(s => s.value), [3, 3, 5, 5, 4, 4, 2, 2, 1, 1, 2, 2]);
    for (const { label, value } of powers) {
      assert.equal(label, t("tactical.weapon_power", { power: value }));
      assert.ok(label.includes(String(value)));
      assert.ok(html.includes(`aria-label="${label}"`));
    }
    assert.match(html, /class="ship-zones" aria-hidden="true"/);
    assert.equal((html.match(/data-station=/g) ?? []).length, 6);
    assert.ok(tutorialTextHtml("[[action:weapons]] [[action:energy]] [[action:systems]]", locale).includes(pictogram("A")));
  });
}

// Use genuine engine frames, including reverse playback, rather than a UI counter.
test("fuel rack follows actual resolution/replay fuel and retains empty slots", async () => {
  const { beginResolution, stepResolution } = await import("../src/game/resolution.js");
  const { TRACKS } = await import("../src/game/catalog.js");
  await loadLocale("en");
  await loadLocale("fr");
  let r = beginResolution({
    crewSize: 4, seed: "fuel-rack", threats: [],
    tracks: Object.fromEntries(["red", "white", "blue", "internal"].map(z => [z, TRACKS[0]])),
    programs: Array.from({ length: 4 }, (_, p) => Array.from({ length: 12 }, (_, turn) =>
      p === 0 && turn < 4 ? { actions: [turn === 0 ? "lift" : "B"] } : null)),
  });
  while (!r.outcome && r.turn < 6) r = stepResolution(r);
  assert.deepEqual([...new Set(r.frames.map(f => f.ship.fuel))], [3, 2, 1, 0]);
  for (const locale of ["en", "fr"]) {
    const t = (key, vars) => translate(locale, key, vars);
    const view = createTacticalView({ t, esc: String, zoneName: String, symbol: () => "" });
    const render = ship => view.shipCutaway({ ship, crewLabel: String }).replace(/<template>[\s\S]*?<\/template>/g, "");
    for (const frame of [...r.frames, ...r.frames.toReversed()]) {
      const html = render(frame.ship);
      assert.equal((html.match(/class="fuel-slot filled"/g) ?? []).length, frame.ship.fuel);
      assert.equal((html.match(/class="fuel-slot empty"/g) ?? []).length, 3 - frame.ship.fuel);
      assert.ok(html.includes(`aria-label="${t("tactical.fuel_capsules", { count: frame.ship.fuel })}"`));
      const stern = html.split('<div class="ship-stern">')[1].split('<div class="ship-key">')[0];
      assert.equal((stern.match(/<i>/g) ?? []).length, 6, "side jump thrusters remain");
      if (frame.ship.fuel) assert.ok(stern.includes(pictogram("fuel")));
    }
    assert.equal((render({ ...r.ship, fuel: 4 }).match(/class="fuel-slot filled"/g) ?? []).length, 4);
  }
});

test("energy cells preserve exact capacity, empty and heroic excess in live/replay markup", async () => {
  const { energyCells } = await import('../preview/resource-cells.js');
  for (const locale of ['en', 'fr']) {
    await loadLocale(locale);
    const t = (k, p) => translate(locale, k, p);
    for (const [value, capacity] of [[0, 5], [3, 5], [2, 2], [6, 5], [4, 2]]) {
      const html = energyCells(value, capacity, t);
      assert.equal((html.match(/class="energy-cell /g) || []).length, Math.max(value, capacity));
      assert.equal((html.match(/energy-cell filled/g) || []).length, value);
      assert.equal((html.match(/ excess"/g) || []).length, Math.max(0, value - capacity));
      assert.ok(html.includes(t('tactical.energy_cells', { value, capacity })));
      assert.doesNotMatch(html, />\d/);
    }
    const ship = structuredClone(createLesson('energy', 0).game.initialShip);
    ship.zones.white.reactor = 6;
    ship.zones.red.damage.push('shield');
    const view = createTacticalView({ t, esc: String, zoneName: String, symbol: () => '' });
    const html = view.shipCutaway({ ship, crewLabel: String });
    assert.ok(html.includes(energyCells(6, 5, t)));
    assert.ok(html.includes(energyCells(ship.zones.red.shield, 1, t)));
    assert.match(html, /class="system-caption"><strong>[^<]*<\/strong><span class="energy-value energy-cells"/);
    assert.doesNotMatch(html, /charge-pips/);
  }
});

test("pulse cannon displays explicit range 1-2 (and range 1 when damaged) across all external zones", async () => {
  for (const locale of ["en", "fr"]) {
    await loadLocale(locale);
    const t = (k, p) => translate(locale, k, p);
    const view = createTacticalView({ t, esc: String, zoneName: String, symbol: (_, __, v) => String(v ?? "") });
    const ship = structuredClone(createLesson("energy", 0).game.initialShip);
    const normal = view.shipCutaway({ ship, crewLabel: String });
    assert.ok(normal.includes(t("tactical.range_short", { range: 2 })));
    assert.ok(normal.includes(t("tactical.pulse_cannon_description", { range: 2 })));
    ship.zones.white.damage.push("lower-weapon");
    const damaged = view.shipCutaway({ ship, crewLabel: String });
    assert.ok(damaged.includes(t("tactical.range_one_short")));
    assert.ok(damaged.includes(t("tactical.pulse_cannon_damaged_description")));
  }
});

test("ship cutaway renders rockets, computer phases, battlebot bay states, and active space interceptors on-ship", async () => {
  const { battlebotsDiscovery, BATTLEBOTS_DEMOS } = await import("../preview/tutorial-battlebots.js");
  for (const locale of ["en", "fr"]) {
    await loadLocale(locale);
    const t = (k, p) => translate(locale, k, p);
    const view = createTacticalView({ t, esc: String, zoneName: String, symbol: (_, __, v) => String(v ?? "") });
    const ship = structuredClone(createLesson("battlebots", 0).game.initialShip);
    ship.rockets = 2;
    ship.computer = [true, false, false];
    ship.bots[0].owner = 0; // blue-upper deployed
    ship.bots[1].disabled = true; // red-lower disabled
    ship.crew[0].bots = 0;
    ship.crew[0].space = 2;
    const html = view.shipCutaway({
      ship,
      selectedCrew: 0,
      canPlan: false,
      isAndroid: () => true,
      crewLabel: (id) => `Android ${id + 1}`,
      threats: [{ instance: 7, id: "I1-01", name: "Skirmishers", position: "internal", stations: ["red-upper"], repair: "bots", hp: 1, damage: 0, turn: 2, status: "active" }],
    });
    assert.match(html, /class="ship-threat-token  intruder"/);
    assert.match(html, /data-inspect="7"/);
    assert.equal((html.match(/class="rocket-pip filled"/g) ?? []).length, 2);
    assert.equal((html.match(/class="rocket-pip empty"/g) ?? []).length, 1);
    assert.equal((html.match(/class="computer-pip maintained"/g) ?? []).length, 1);
    assert.match(html, /bot-bay bot-deployed/);
    assert.match(html, /bot-bay bot-disabled/);
    assert.match(html, /bay-deployed/);
    assert.match(html, /class="interceptor-space"/);
    assert.match(html, /class="reached active">2<\/i>/);
    // Every specialist has a localized basic/advanced discovery card.
    const { SPECIALIZATION_DEMOS, specializationDiscovery } = await import('../preview/tutorial-specializations.js');
    assert.equal(SPECIALIZATION_DEMOS.length, 12);
    for (let i = 0; i < SPECIALIZATION_DEMOS.length; i++) {
      const slide = specializationDiscovery(i, locale);
      assert.match(slide, new RegExp(`${i + 1} / 12`));
      assert.doesNotMatch(slide, /\[\[action:/);
    }
    // New Flight school systems discovery slides render cleanly in EN & FR
    const { SYSTEMS_DEMOS, systemsDiscovery } = await import('../preview/tutorial-systems.js');
    for (const [chapter, demos] of Object.entries(SYSTEMS_DEMOS)) {
      for (let i = 0; i < demos.length; i++) {
        const slide = systemsDiscovery(chapter, i, locale);
        assert.ok(slide.includes(`${i + 1} / ${demos.length}`));
        assert.doesNotMatch(slide, /\[\[action:/);
      }
    }
    // Battlebots discovery has 3 localized visual steps
    assert.equal(BATTLEBOTS_DEMOS.length, 3);
    for (let i = 0; i < 3; i++) {
      const card = battlebotsDiscovery(i, locale);
      assert.ok(card.includes(`${i + 1} / 3`));
      assert.doesNotMatch(card, /\[\[action:/);
    }
  }
});
