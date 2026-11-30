// Only filenames are bundled. Capture the entry URL while the classic BGS
// script is executing; neither the host page nor its <base> owns our assets.
// Keep in sync with BGS's packages/models/locale.ts. The bundled manifest
// replaces these source paths with content-hashed assets at build time.
export const supportedLocales = [
  "en", "de", "fr", "pl", "ro", "el", "hi", "ru", "da", "pt-BR",
  "ko", "zh-TW", "zh-CN", "vi", "it", "nl", "fa", "es", "ms", "hu",
];
const sourceFiles = Object.fromEntries(
  supportedLocales.map((locale) => [locale, `locales/${locale}.json`]),
);
const files = typeof BGS_LOCALES === "undefined" ? sourceFiles : BGS_LOCALES;
const assetBase = new URL(".", import.meta.url);

export function normalizeLocale(value = "en", available = Object.keys(files)) {
  const tag = String(value).replaceAll("_", "-").toLowerCase();
  const exact = available.find((locale) => locale.toLowerCase() === tag);
  if (exact) return exact;
  const [language, region] = tag.split("-");
  if (language === "zh") {
    const variant = ["tw", "hk", "mo", "hant"].includes(region)
      ? "zh-TW"
      : "zh-CN";
    return available.find((locale) => locale.toLowerCase() === variant.toLowerCase()) ?? "en";
  }
  if (language === "pt")
    return available.find((locale) => locale.toLowerCase() === "pt-br") ?? "en";
  return available.find((locale) => locale.toLowerCase() === language) ?? "en";
}

async function readCatalog(url) {
  // The same catalogs are used by Node's deterministic tutorial tests.
  if (url.protocol === "file:")
    return (await import(url.href, { with: { type: "json" } })).default;
  const response = await fetch(url);
  if (!response.ok) throw Error(`Language file: HTTP ${response.status}`);
  return response.json();
}

export function createLocaleLoader(manifest, base, read = readCatalog) {
  const catalogs = new Map(),
    pending = new Map();
  const normalize = (value) => normalizeLocale(value, Object.keys(manifest));
  async function load(value) {
    const locale = normalize(value);
    if (catalogs.has(locale)) return locale;
    if (!pending.has(locale)) {
      pending.set(
        locale,
        Promise.resolve()
          .then(() => read(new URL(manifest[locale], base)))
          .then((catalog) => {
            if (
              !catalog ||
              typeof catalog !== "object" ||
              Array.isArray(catalog) ||
              Object.values(catalog).some((text) => typeof text !== "string")
            )
              throw Error("Invalid language file");
            catalogs.set(locale, catalog);
            return locale;
          })
          .finally(() => pending.delete(locale)),
      );
    }
    try {
      return await pending.get(locale);
    } catch (error) {
      // A failed request is not cached: selecting that language again retries.
      if (locale !== "en") return load("en");
      throw error;
    }
  }
  function translate(locale, key, params = {}) {
    const text =
      catalogs.get(normalize(locale))?.[key] ?? catalogs.get("en")?.[key];
    if (text === undefined) throw Error(`Missing loaded translation: ${key}`);
    return text.replace(/\{(\w+)\}/g, (match, name) =>
      params[name] === undefined ? match : String(params[name]),
    );
  }
  return {
    load,
    translate,
    has: (locale, key) =>
      Object.hasOwn(catalogs.get(normalize(locale)) ?? {}, key),
  };
}

const loader = createLocaleLoader(files, assetBase);
export const loadLocale = loader.load;
export const translate = loader.translate;

// Plural categories are language-specific (e.g. Slavic languages need few and
// many, not merely singular/plural). Keep the whole count phrase in each catalog.
export function translateCount(locale, key, count) {
  const selected = normalizeLocale(locale);
  const category = new Intl.PluralRules(selected).select(count);
  return translate(selected, `${key}_${category}`, { count });
}

// Live BGS preference updates may race network requests. Only the last request
// is allowed to change the visible language; destruction also invalidates it.
export function createLocaleSelection(apply, load = loadLocale) {
  let revision = 0;
  return {
    async set(value) {
      const attempt = ++revision;
      const locale = await load(value);
      if (attempt !== revision) return false;
      apply(locale);
      return true;
    },
    destroy() {
      revision++;
    },
  };
}

export function lessonCopy(id, locale) {
  const prefix = `lesson.${id}`;
  const instructions = [];
  for (let i = 0; loader.has(locale, `${prefix}.instruction.${i}`); i++)
    instructions.push(translate(locale, `${prefix}.instruction.${i}`));
  return { title: translate(locale, `${prefix}.title`), instructions };
}
