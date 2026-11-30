# Space Alert for Boardgamers Space

An open-source web adaptation of **Space Alert** and **The New Frontier** built for [Boardgamers Space](https://boardgamers.space/boardgame/space-alert).

**[Play on Boardgamers Space](https://boardgamers.space/boardgame/space-alert)** · **[Interactive Tutorials](https://boardgamers.space/boardgame/space-alert/learn)**

## Highlights

- **Base game + The New Frontier:** Play solo (controlling 4 androids) or cooperatively with 2–5 players, in classic real-time or untimed planning mode.
- **Interactive tutorials:** 12 bite-sized chapters split into **Flight school** (base game) and **The New Frontier** (double actions, expansion threats, and all 10 specializations).
- **Complete content:** 34 missions (including 18 double-action missions), 103 base & expansion threats, exact 90-card base & double-action decks, heroic cards, 3/5-mission campaigns, and explorer careers.
- **Animated resolution & replay:** Watch every crew action, weapon volley, rocket, interceptor flight, and threat effect resolve step by step, scrub any frame, or inspect the visual turn-by-turn log.
- **Multilingual:** Viewer and tutorials are available in all 20 BGS UI languages (including English and French), powered by a deterministic JavaScript rules engine and a Svelte 5 + TypeScript viewer. New translations need native-speaker review before public release; printed threat names remain the English component names.

## Local development

Requires **Node.js 24+**:

```sh
npm install
npm run check   # svelte-check + full engine/viewer test suite
npm run dev     # local playtest server at http://127.0.0.1:5250
```

- **Local missions:** <http://127.0.0.1:5250> (open `?seat=1`, `?seat=2`, … in extra tabs for multiplayer testing; listens only on `127.0.0.1` with no auth).
- **Interactive tutorials:** <http://127.0.0.1:5250/learn?chapter=basics&locale=en>
- Session state and local careers are saved to `.local/session.json` (gitignored).

## Build for BGS

Builds the single-file IIFE viewer (`dist/viewer.js`, global `SpaceAlert`) and content-hashed locale chunks (`dist/locales/*.json`), plus the engine package (`bgs/engine.js`):

```sh
npm run check
npm run build
npm pack
```

Platform integration notes, metadata templates (`bgs/gameinfo.json`), and clock/table contracts live in [docs/realtime-host.md](docs/realtime-host.md).

## Documentation & License

- [Component audit & rules provenance](docs/components.md)
- [Architecture & design notes](docs/design.md)
- [BGS integration & realtime host](docs/realtime-host.md)
- [Third-party notices](THIRD_PARTY.md)

This is an unofficial fan/open-source adaptation. No publisher artwork, scanned cards, rulebook files, or official voice recordings are bundled; all icons, ship visuals, and audio cues are original. Code is licensed under **AGPL-3.0-only**.
