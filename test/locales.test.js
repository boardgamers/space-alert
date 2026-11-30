import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  createLocaleLoader,
  createLocaleSelection,
  loadLocale,
  translate,
  normalizeLocale,
  supportedLocales,
  translateCount,
} from "../preview/i18n.js";

test("catalogs have matching messages/placeholders; chapter metadata is localized without duplicate subtitles", async () => {
  const read = (name) =>
    readFile(
      new URL(`../preview/locales/${name}.json`, import.meta.url),
      "utf8",
    ).then(JSON.parse);
  const en = await read("en"),
    fr = await read("fr");
  assert.deepEqual(
    (await readdir(new URL("../preview/locales", import.meta.url))).sort(),
    supportedLocales.map((locale) => `${locale}.json`).sort(),
    "Every BGS UI locale must have a catalog",
  );
  const params = (text) =>
    [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
  for (const file of await readdir(
    new URL("../preview/locales", import.meta.url),
  )) {
    const catalog = await read(file.slice(0, -5));
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(en).sort());
    for (const [key, value] of Object.entries(catalog)) {
      assert.ok(value.trim(), key);
      assert.equal((value.match(/\n/g) ?? []).length, (en[key].match(/\n/g) ?? []).length, `${file}: ${key} paragraph breaks`);
      assert.deepEqual(params(value), params(en[key]), key);
      assert.doesNotMatch(value, /—| – /, `${file}: ${key} must not use em dashes`);
      const markup = (text) => [...text.matchAll(/\[\[(?:action|crew):[^\]]+\]\]/g)].map((match) => match[0]).sort();
      assert.deepEqual(markup(value), markup(en[key]), `${file}: ${key}`);
    }
  }
  const info = JSON.parse(
    await readFile(new URL("../bgs/gameinfo.json", import.meta.url)),
  );
  // Every literal translation key in viewer/controller sources must exist in EN & FR.
  const literalSources = [
    "../viewer/helpers.ts",
    "../viewer/store.svelte.ts",
    "../viewer/App.svelte",
    "../viewer/components/Header.svelte",
    "../viewer/components/AlertToast.svelte",
    "../viewer/components/PrepPanel.svelte",
    "../viewer/components/ThreatCard.svelte",
    "../viewer/components/ThreatRadar.svelte",
    "../viewer/components/ShipCutaway.svelte",
    "../viewer/components/FlightProgram.svelte",
    "../viewer/components/Dialogs.svelte",
    "../preview/app.js",
    "../preview/text.js",
    "../preview/tutorial-text.js",
    "../preview/tactical.js",
    "../preview/basics.js",
    "../bgs/tutorial.js",
    "../src/tutorial-controller.js",
  ];
  for (const rel of literalSources) {
    const source = await readFile(new URL(rel, import.meta.url), "utf8");
    for (const match of source.matchAll(
      /\b(?:t|translate)\(\s*(?:locale\s*,\s*)?["']([a-z0-9_.-]+\.[a-z0-9_.-]+)["']/g,
    )) {
      assert.ok(
        Object.hasOwn(en, match[1]),
        `Missing EN translation key referenced in ${rel}: ${match[1]}`,
      );
      assert.ok(
        Object.hasOwn(fr, match[1]),
        `Missing FR translation key referenced in ${rel}: ${match[1]}`,
      );
    }
  }
  for (const chapter of info.version.tutorial.chapters) {
    assert.equal(chapter.title, en[`lesson.${chapter.id}.title`]);
    assert.equal(chapter.description, "");
    const metadata =
      info.metadata.optionTranslations.fr[
        `tutorial.chapters.${chapter.id}.title`
      ];
    assert.equal(metadata.label, fr[`lesson.${chapter.id}.title`]);
    assert.equal(
      metadata.translatedFrom.hash,
      createHash("sha256").update(chapter.title).digest("hex").slice(0, 16),
    );
  }
});

test("space forecasts use language-specific whole-count plural forms", async () => {
  for (const locale of ["en", "fr", "pl", "ru", "zh-CN"]) {
    await loadLocale(locale);
    for (const count of [1, 2, 5]) {
      const category = new Intl.PluralRules(locale).select(count);
      assert.equal(translateCount(locale, "app.spaces_count", count),
        translate(locale, `app.spaces_count_${category}`, { count }));
    }
  }
  assert.equal(translateCount("ru", "app.spaces_count", 5), "5 клеток");
  assert.equal(translateCount("pl", "app.spaces_count", 2), "2 pola");
});

test("numbered mission titles localize without changing stored mission names", async () => {
  const { missionTitle } = await import("../preview/text.js");
  const { missions } = JSON.parse(await readFile(new URL("../mission-data/catalog.json", import.meta.url)));
  await Promise.all([loadLocale("en"), loadLocale("fr")]);
  for (const mission of missions) {
    assert.match(missionTitle(mission.title, "fr"), /\d+$/);
    assert.equal(missionTitle(mission.title, "en"), mission.title);
  }
  assert.equal(missionTitle("Custom mission", "fr"), "Custom mission");
});

test("loads only the selected catalog, caches it, resolves regional tags, and falls back/retries on failure", async () => {
  const calls = [];
  let failFrench = false;
  const loader = createLocaleLoader(
    { en: "locales/en.hash.json", fr: "locales/fr.hash.json" },
    "https://assets.example/bundle/viewer.js",
    async (url) => {
      calls.push(url.href);
      if (failFrench && url.pathname.includes("/fr.")) throw Error("offline");
      return {
        hello: url.pathname.includes("/fr.")
          ? "Bonjour {name}"
          : "Hello {name}",
      };
    },
  );
  assert.equal(await loader.load("fr_CA"), "fr");
  assert.deepEqual(calls, [
    "https://assets.example/bundle/locales/fr.hash.json",
  ]);
  await Promise.all([loader.load("fr"), loader.load("fr-FR")]);
  assert.equal(calls.length, 1);
  assert.equal(loader.translate("fr", "hello", { name: "Ada" }), "Bonjour Ada");
  assert.equal(await loader.load("de"), "en"); // absent from this test manifest
  assert.equal(calls.length, 2);
  const retry = createLocaleLoader(
    { en: "en", fr: "fr.json" },
    "https://assets.example/",
    async (url) => {
      if (failFrench && url.pathname.startsWith("/fr")) throw Error("offline");
      return { hello: "ok" };
    },
  );
  failFrench = true;
  assert.equal(await retry.load("fr"), "en");
  failFrench = false;
  assert.equal(await retry.load("fr"), "fr");
  assert.equal(normalizeLocale("FR-ca"), "fr");
  assert.equal(normalizeLocale("pt-BR"), "pt-BR");
  assert.equal(normalizeLocale("pt_PT"), "pt-BR");
  assert.equal(normalizeLocale("pt_BR", ["en", "pt-BR"]), "pt-BR");
  assert.equal(normalizeLocale("zh-Hant-HK"), "zh-TW");
  assert.equal(normalizeLocale("zh-HK"), "zh-TW");
  assert.equal(normalizeLocale("zh-SG"), "zh-CN");
  assert.equal(normalizeLocale("zh"), "zh-CN");
  assert.equal(normalizeLocale("de-AT"), "de");
  assert.equal(normalizeLocale("xx"), "en");
});

test("late language requests and destroyed viewers cannot override newer preferences", async () => {
  const pending = {},
    applied = [];
  const selector = createLocaleSelection(
    (locale) => applied.push(locale),
    (locale) => new Promise((resolve) => (pending[locale] = resolve)),
  );
  const french = selector.set("fr"),
    english = selector.set("en");
  pending.en("en");
  assert.equal(await english, true);
  pending.fr("fr");
  assert.equal(await french, false);
  const late = selector.set("fr");
  selector.destroy();
  pending.fr("fr");
  assert.equal(await late, false);
  assert.deepEqual(applied, ["en"]);
});

test("all tutorial copies load in every BGS language and unsupported locales use English", async () => {
  const { createLessonTutorial } = await import(
    "../src/tutorial-controller.js"
  );
  const { LESSONS } = await import("../src/tutorials.js");
  for (const language of [...supportedLocales, "fr-CA", "en-GB", "xx"]) {
    const locale = await loadLocale(language);
    for (const lesson of LESSONS) {
      const tutorial = await createLessonTutorial(lesson.id, {
        locale: language,
      });
      assert.equal(tutorial.snapshot.title, translate(locale, lesson.title));
      assert.ok(tutorial.snapshot.text.length);
      await tutorial.continue();
      assert.ok(tutorial.snapshot.text.length);
      tutorial.destroy();
    }
  }
});
