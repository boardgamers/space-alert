import assert from "node:assert/strict";
import test from "node:test";
import { loadLocale, translateCount } from "../preview/i18n.js";
import { eventDescription } from "../preview/text.js";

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
