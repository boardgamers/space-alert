import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { supportedLocales } from "../preview/i18n.js";

const readJson = async (url) => JSON.parse(await readFile(url, "utf8"));

test("BGS tutorial chapter metadata matches every non-English locale catalog and source hash", async () => {
  const info = await readJson(new URL("../bgs/gameinfo.json", import.meta.url));
  const { chapters } = info.version.tutorial;
  const translations = info.metadata.optionTranslations;
  const en = await readJson(new URL("../preview/locales/en.json", import.meta.url));
  const locales = supportedLocales.filter((locale) => locale !== "en");
  const chapterKeys = chapters.map(({ id }) => `tutorial.chapters.${id}.title`);

  assert.equal(supportedLocales.length, 20);
  assert.equal(chapters.length, 13);
  assert.deepEqual(Object.keys(translations).sort(), [...locales].sort());
  assert.equal(translations.en, undefined, "English chapter titles are the source, not translations");

  for (const chapter of chapters) {
    assert.equal(chapter.title, en[`lesson.${chapter.id}.title`], `English ${chapter.id}`);
  }

  for (const locale of locales) {
    const catalog = await readJson(new URL(`../preview/locales/${locale}.json`, import.meta.url));
    const labels = translations[locale];
    assert.deepEqual(Object.keys(labels).sort(), [...chapterKeys].sort(), `${locale}: chapter title keys only`);
    for (const chapter of chapters) {
      const key = `tutorial.chapters.${chapter.id}.title`;
      assert.deepEqual(labels[key], {
        label: catalog[`lesson.${chapter.id}.title`],
        translatedFrom: {
          hash: createHash("sha256").update(chapter.title).digest("hex").slice(0, 16),
        },
      }, `${locale}: ${chapter.id}`);
      assert.ok(labels[key].label.trim(), `${locale}: ${chapter.id} has a label`);
    }
  }
});
