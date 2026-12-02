import assert from "node:assert/strict";
import test from "node:test";
import { loadLocale } from "../preview/i18n.js";
import { effectDescription, threatCounterHint } from "../preview/text.js";
import { THREATS } from "../src/game/catalog.js";

await Promise.all([loadLocale("en"), loadLocale("fr")]);
const describe = (effect, locale = "en", threat) =>
  effectDescription(effect, locale, threat);

test("attacks use full translatable clauses for scopes, direct damage and modes", () => {
  assert.equal(describe({ type: "attack", amount: 2, zones: "own" }), "Attack 2 hits its zone.");
  assert.equal(describe({ type: "attack", amount: 3, zones: "all", mode: "double" }), "Attack 3 hits all zones. Double the damage after shields.");
  assert.equal(describe({ type: "attack", amount: 1, zones: "other" }, "fr"), "Attaque de force 1 dans les autres zones.");
  assert.equal(describe({ type: "attack", amount: 2, zones: "stations" }, "fr"), "Attaque de force 2 dans les zones de ses stations.");
  assert.equal(describe({ type: "attack", amount: "reactor+1", zones: "all", mode: "direct" }, "fr"), "Dégâts directs énergie du réacteur + 1 : l’attaque ignore les boucliers dans toutes les zones.");
  assert.equal(describe({ type: "attack", amount: 4, mode: "shielded" }, "fr", { position: "internal" }), "Attaque de force 4 dans sa zone. Les boucliers s’appliquent à cette attaque.");
  assert.equal(describe({ type: "attack", amount: 4 }, "en", { position: "internal" }), "Direct damage 4 is dealt in its zone, bypassing shields.");
});

test("heal, drain, leak, movement and crew effects are grammatical across locales", () => {
  assert.equal(describe({ type: "heal", amount: 2 }, "fr"), "Répare 2 dégât(s).");
  assert.equal(describe({ type: "heal", amount: "half" }, "fr"), "Répare la moitié des dégâts, arrondie à l’entier inférieur.");
  assert.equal(describe({ type: "drain", system: "shield" }, "fr"), "Vide toute l’énergie du bouclier dans sa zone.");
  assert.equal(describe({ type: "drain", system: "reactor", amount: 2, zones: "white" }, "fr"), "Retire 2 point(s) d’énergie du réacteur dans la zone centre.");
  assert.equal(describe({ type: "drain", system: "shield", amount: 1, zones: "all" }), "Drain 1 energy from the shield in all zones.");
  assert.equal(describe({ type: "leak", system: "reactor", zones: "all" }, "fr"), "Vide le réacteur dans toutes les zones et inflige autant de dégâts.");
  assert.equal(describe({ type: "move", direction: "red" }, "fr"), "Se déplace d’une station vers la gauche.");
  assert.equal(describe({ type: "move", direction: "lift" }, "fr"), "Change de pont (ascenseur)");
  assert.equal(describe({ type: "knockout", scope: "without-bots" }, "fr"), "Assomme les équipiers dans ses stations sans robots actifs.");
  assert.equal(describe({ type: "delay", scope: "all" }, "fr"), "Retarde tous les équipiers.");
  assert.equal(describe({ type: "delay", scope: "group" }), "Delay crew sharing their station with another crew member.");
  assert.equal(describe({ type: "change", stat: "speed", amount: -2 }), "Decrease speed by 2.");
  assert.equal(describe({ type: "set", stat: "shield", amount: 1 }), "Set armor to 1.");
});

test("reinforcements have complete zone/position variants and a spaced speed condition", () => {
  assert.equal(describe({ type: "call", position: "internal", zone: "internal", undamagedSpeed: true }, "fr"), "Fait apparaître le renfort interne prévu. Moins de 2 dégâts : vitesse du renfort +1.");
  assert.equal(describe({ type: "call", position: "external", zone: "own" }, "fr"), "Fait apparaître le renfort externe prévu dans la même zone.");
  assert.equal(describe({ type: "call", position: "external", zone: "red", undamagedSpeed: true }), "Spawn the assigned external reinforcement in the left zone. If fewer than 2 damage: reinforcement speed +1.");
  assert.equal(describe({ type: "call", position: "external", zone: "blue" }, "fr"), "Fait apparaître le renfort externe prévu dans la zone droite.");
});

test("every catalog threat has a localized counter hint including Fissure (space-bots)", () => {
  for (const locale of ["en", "fr"]) {
    for (const threat of THREATS) {
      const hint = threatCounterHint(threat, locale);
      assert.ok(hint.length > 10, `${threat.id} (${locale}) should explain how to counter`);
      assert.doesNotMatch(hint, /\{\w+\}|space-bots/, `${threat.id} (${locale}) unresolved token`);
    }
    const fissure = THREATS.find((t) => t.id === "SI1-04");
    assert.match(threatCounterHint(fissure, locale), /interceptor|intercepteur/i);
    const jelly = THREATS.find((t) => t.id === "E2-05");
    assert.doesNotMatch(threatCounterHint(jelly, locale), /rocket|roquette/i, "noRockets threat must not recommend rockets");
    assert.match(threatCounterHint(jelly, locale), /\+2/, "negative armor bonus is explained");
    const scout = THREATS.find((t) => t.id === "E2-02");
    assert.doesNotMatch(threatCounterHint(scout, locale), /heavy laser|laser lourd/i, "noHeavy threat must not recommend heavy lasers");
  }
});
