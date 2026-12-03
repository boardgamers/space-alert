// BGS platform achievements for Space Alert (account-wide feats, separate from
// table-local New Frontier explorer careers in src/game/career.js).

const ZONES = ["red", "white", "blue"];

const isFullMission = (state) =>
  /^(realmission|double)/.test(state.mission?.id ?? "");

const hasDifficulty = (state, level) => {
  const d = state.game?.difficulty;
  const s = state.game?.seriousDifficulty;
  const has = (pool) =>
    Array.isArray(pool) ? pool.includes(level) : pool === level;
  return has(d) || has(s);
};

const finalResolution = (state) => state.game?.resolution ?? null;

const totalHullDamage = (r) =>
  r?.ship?.zones
    ? ZONES.reduce((sum, z) => sum + (r.ship.zones[z]?.damage?.length ?? 0), 0)
    : 0;

const maxZoneDamage = (r) =>
  r?.ship?.zones
    ? Math.max(...ZONES.map((z) => r.ship.zones[z]?.damage?.length ?? 0))
    : 0;

const appearedThreats = (r) =>
  (r?.threats ?? []).filter((t) =>
    ["destroyed", "survived"].includes(t.status),
  );

const FEATS = [
  {
    id: "safe-jump",
    name: "Safe jump",
    description: "Survive a mission and jump to hyperspace.",
    qualifies: () => true,
  },
  {
    id: "standard-mission",
    name: "Deep-space crew",
    description: "Survive a full 12-turn standard or double-action mission.",
    qualifies: (s) => isFullMission(s),
  },
  {
    id: "real-time-nerve",
    name: "Under the clock",
    description: "Survive a full 12-turn mission in timed real-time mode.",
    qualifies: (s) => isFullMission(s) && !s.untimed,
  },
  {
    id: "flawless-hull",
    name: "Without a scratch",
    description:
      "Survive a full mission with zero hull damage across all three zones.",
    qualifies: (s, r) => isFullMission(s) && totalHullDamage(r) === 0,
  },
  {
    id: "no-penalties",
    name: "Clean return",
    description:
      "Survive a full mission with zero penalties (no hull damage, knocked-out crew, or disabled battlebots).",
    qualifies: (s, _r, outcome) => isFullMission(s) && outcome.penalties === 0,
  },
  {
    id: "by-a-thread",
    name: "Holding together",
    description:
      "Survive a mission with at least one zone at 6 hull damage (one hit from destruction).",
    qualifies: (_s, r) => maxZoneDamage(r) === 6,
  },
  {
    id: "clean-sweep",
    name: "Sector cleared",
    description:
      "Survive a full mission having destroyed every threat that appeared.",
    qualifies: (s, r) => {
      if (!isFullMission(s)) return false;
      const appeared = appearedThreats(r);
      return (
        appeared.length > 0 && appeared.every((t) => t.status === "destroyed")
      );
    },
  },
  {
    id: "serious-hunter",
    name: "Heavy ordnance",
    description: "Destroy at least two serious threats in a survived mission.",
    qualifies: (_s, r) =>
      appearedThreats(r).filter(
        (t) => t.status === "destroyed" && t.severity === "serious",
      ).length >= 2,
  },
  {
    id: "sharp-eyes",
    name: "Picture perfect",
    description:
      "Survive a mission with at least 6 visual confirmation points.",
    qualifies: (_s, _r, outcome) => (outcome.visual ?? 0) >= 6,
  },
  {
    id: "score-30",
    name: "Top marks",
    description:
      "Survive a single mission with a final score of at least 30 points.",
    qualifies: (s, _r, outcome) => !s.game?.campaign && outcome.score >= 30,
  },
  {
    id: "yellow-alert",
    name: "Yellow alert",
    description: "Survive a full mission with yellow threats enabled.",
    qualifies: (s) => isFullMission(s) && hasDifficulty(s, 2),
  },
  {
    id: "red-alert",
    name: "Red alert",
    description:
      "Survive a full mission with red threats enabled (The New Frontier).",
    qualifies: (s) => isFullMission(s) && hasDifficulty(s, 3),
  },
  {
    id: "double-time",
    name: "Double time",
    description: "Survive a double-action mission (The New Frontier).",
    qualifies: (s) => s.mission?.doubleActions === true,
  },
  {
    id: "three-mission-campaign",
    name: "Tour of duty",
    description: "Survive all 3 missions of a three-mission campaign.",
    qualifies: (s) =>
      Boolean(s.game?.campaign) &&
      s.game.campaign.limit >= 3 &&
      (s.game.campaign.missions?.length ?? 0) >= 3,
  },
  {
    id: "five-mission-campaign",
    name: "Deep frontier",
    description: "Survive all 5 missions of a five-mission campaign.",
    qualifies: (s) =>
      Boolean(s.game?.campaign) &&
      s.game.campaign.limit >= 5 &&
      (s.game.campaign.missions?.length ?? 0) >= 5,
  },
  {
    id: "full-bridge",
    name: "Full bridge",
    description: "Survive a full mission with 4 or 5 human players.",
    qualifies: (s) => isFullMission(s) && (s.players?.length ?? 0) >= 4,
  },
];

const manifest = {
  revision: 1,
  achievements: FEATS.map(({ id, name, description }) => ({
    id,
    name,
    description,
  })),
};

export function achievementDefinitions() {
  return structuredClone(manifest);
}

export function achievements(state) {
  if (
    !state ||
    state.stage === "cancelled" ||
    state.tutorial ||
    !Array.isArray(state.players) ||
    state.players.length < 1
  )
    return [];
  const outcome =
    state.game?.campaign?.outcome ??
    (!state.game?.campaign ? state.game?.resolution?.outcome : null);
  if (!outcome || typeof outcome.survived !== "boolean") return [];
  const survived = outcome.survived === true;
  const r = finalResolution(state);
  const earned = survived
    ? FEATS.filter((feat) => feat.qualifies(state, r, outcome)).map(
        (feat) => feat.id,
      )
    : [];
  return state.players.map((_, seat) => ({
    seat,
    earned: [...earned],
    outcome: survived ? "win" : "loss",
  }));
}
