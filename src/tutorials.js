// Small, original teaching scenarios. They use the same planning and resolution
// code as missions; only their clock is advanced explicitly by the local host.
import { createSession, submit, advanceClock } from "./session.js";
import { TRACKS } from "./game/catalog.js";
const lesson = (id, title, instructions, options = {}) => ({
  id,
  title,
  instructions,
  ...options,
});
export const LESSONS = [
  lesson("basics", "lesson.basics.title", [], { basics: true }),
  lesson(
    "planning-phases",
    "lesson.planning-phases.title",
    ["lesson.planning-phases.instruction.0"],
    { phaseLesson: true, threat: "E1-10", turn: 6 },
  ),
  lesson(
    "first-shot",
    "lesson.first-shot.title",
    ["lesson.first-shot.instruction.0"],
    { threat: "E1-07", turn: 2 },
  ),
  lesson("energy", "lesson.energy.title", [
    "lesson.energy.instruction.0",
    "lesson.energy.instruction.1",
  ]),
  lesson(
    "repairs",
    "lesson.repairs.title",
    ["lesson.repairs.instruction.0", "lesson.repairs.instruction.1"],
    { threat: "I1-05", turn: 2 },
  ),
  lesson("battlebots", "lesson.battlebots.title", [
    "lesson.battlebots.instruction.0",
    "lesson.battlebots.instruction.1",
  ]),
  lesson(
    "lower-weapons",
    "lesson.lower-weapons.title",
    ["lesson.lower-weapons.instruction.0", "lesson.lower-weapons.instruction.1"],
    {
      threats: [
        { id: "E2-04", turn: 1, zone: "red" },
        { id: "E2-02", turn: 1, zone: "blue" },
      ],
    },
  ),
  lesson(
    "computer-delays",
    "lesson.computer-delays.title",
    ["lesson.computer-delays.instruction.0", "lesson.computer-delays.instruction.1"],
    { noAutoComputer: true },
  ),
  lesson(
    "heroic-actions",
    "lesson.heroic-actions.title",
    ["lesson.heroic-actions.instruction.0", "lesson.heroic-actions.instruction.1"],
    { threat: "I1-01", turn: 2 },
  ),
  lesson(
    "hull-damage",
    "lesson.hull-damage.title",
    ["lesson.hull-damage.instruction.0", "lesson.hull-damage.instruction.1"],
    { threat: "SE1-01", turn: 1 },
  ),
  lesson(
    "double-actions",
    "lesson.double-actions.title",
    [
      "lesson.double-actions.instruction.0",
      "lesson.double-actions.instruction.1",
    ],
    { doubleActions: true },
  ),
  lesson(
    "phasing",
    "lesson.phasing.title",
    ["lesson.phasing.instruction.0", "lesson.phasing.instruction.1"],
    { threat: "E2-102", turn: 1 },
  ),
  lesson(
    "specializations",
    "lesson.specializations.title",
    [
      "lesson.specializations.instruction.0",
      "lesson.specializations.instruction.1",
    ],
    {
      threat: "E1-07", turn: 1,
      specializations: [
        { name: "rocketeer", level: 3 },
        { name: "data-analyst", level: 1 },
        { name: "medic", level: 1 },
        { name: "teleporter", level: 1 },
      ],
    },
  ),
];
export function createLesson(id, now, { timing = false } = {}) {
  const l = LESSONS.find((l) => l.id === id);
  if (!l) throw Error("Unknown lesson");
  const lessonThreats = l.threats
    ? l.threats
    : l.threat
      ? [
          {
            id: l.threat,
            turn: l.turn,
            zone: l.threat.startsWith("I") ? undefined : "white",
          },
        ]
      : [];
  const mission = {
    id: `lesson-${id}`,
    title: l.title,
    doubleActions: !!l.doubleActions,
    phaseEndsMs: [300000, 600000],
    events: lessonThreats.map((th) => ({
      atMs: l.phaseLesson ? 2000 : 0,
      type: "threat",
      confirmed: true,
      turn: th.turn,
      position: /^S?I/.test(th.id) ? "internal" : "external",
      severity: th.id.startsWith("S") ? "serious" : "normal",
      zone: /^S?I/.test(th.id) ? undefined : (th.zone ?? "white"),
    })),
  };
  let s = createSession(
    {
      players: 1,
      mission,
      gameOptions: {
        seed: `lesson/${id}`,
        threatExpansion: true,
        difficulty: [1, 2, 3],
        threatAssignments: lessonThreats.map((th) => th.id),
        specializations: l.specializations ?? [],
      },
    },
    now,
  );
  if (timing && l.basics) {
    // A deliberately shortened tutorial fixture: one planning phase, three
    // executed turns. Normal mission validation still requires two or three phases.
    s.mission.phaseEndsMs = [600000];
    s.timeline = [
      { atMs: 0, type: "phase-start", phase: 1 },
      { atMs: 595000, type: "phase-warning", phase: 1, seconds: 5 },
      { atMs: 600000, type: "mission-complete", phase: 2 },
    ];
  }
  s = submit(s, 0, { type: "ready", sequence: 1 }, now).state;
  s = advanceClock(s, now + 3000);
  s.tutorial = {
    id,
    title: l.title,
    instructions: l.instructions,
    basics: !!l.basics,
    phaseLesson: !!l.phaseLesson,
    targetStation: l.basics ? "blue-lower" : undefined,
    clockRunning: false,
    ...(timing && l.basics
      ? { timing: true, scenario: "early", clockStarted: false }
      : {}),
    ...(l.phaseLesson
      ? { timing: true, clockStarted: false, targetStation: "blue-lower" }
      : {}),
  };
  s.game.tracks = Object.fromEntries(
    ["red", "white", "blue", "internal"].map((z) => [
      z,
      structuredClone(
        TRACKS[id === "specializations" || id === "lower-weapons" ? 2 : 6],
      ),
    ]),
  );
  // Teach ordinary refueling before introducing heroic overflow bonuses.
  if (id === "energy")
    s.game.androidCards = s.game.androidCards.filter(
      id => s.game.cards[id].kind !== "heroic",
    );
  // Give Android 1 deterministic heroic teleport + heroic battlebots cards.
  if (id === "heroic-actions") {
    s.game.androidCards = s.game.androidCards.filter(
      (cid) => s.game.cards[cid].owner !== 0,
    );
    for (const card of [
      {
        id: "hero-lesson-tp",
        kind: "heroic",
        owner: 0,
        sides: [["hero:B"], ["teleport:red-upper"]],
      },
      {
        id: "hero-lesson-bots",
        kind: "heroic",
        owner: 0,
        sides: [["hero:bots"], ["teleport:white-lower"]],
      },
    ]) {
      s.game.cards[card.id] = card;
      s.game.androidCards.push(card.id);
    }
  }
// Put move+fire double-action cards first so players see grouped cards immediately.
if (id === "double-actions") {
  const score = (cid) => {
    const sides = s.game.cards[cid].sides;
    if (sides.some((sd) => sd.join(",") === "blue,A")) return 0;
    if (sides.some((sd) => sd.join(",") === "A,blue")) return 1;
    return sides.some((sd) => sd.length === 2) ? 2 : 3;
  };
  s.game.hands[0].sort((a, b) => score(a) - score(b));
}
// Public, editable teammate example, using physical cards from the shared solo deck.
  if (!l.noAutoComputer) {
    for (const turn of [1, 4]) {
      const cardId = s.game.hands[0].find((cid) =>
        s.game.cards[cid].sides.some(
          (side) => side.length === 1 && side[0] === "C",
        ),
      );
      const side = s.game.cards[cardId].sides.findIndex(
        (side) => side.length === 1 && side[0] === "C",
      );
      s.game.hands[0] = s.game.hands[0].filter((c) => c !== cardId);
      s.game.programs[1][turn - 1] = { cards: [{ id: cardId, side }] };
      s.game.slotVersions[1][turn - 1]++;
    }
  }
  if (l.basics || l.phaseLesson) {
    // A small physical hand makes spending and reusing actions visible.
    const remaining = { red: 2, blue: 2, lift: 2 };
    s.game.hands[0] = s.game.hands[0].filter((id) => {
      const action = s.game.cards[id].sides.find(
        (side) => side.length === 1 && remaining[side[0]] > 0,
      )?.[0];
      if (!action) return false;
      remaining[action]--;
      return true;
    });
  }
  return s;
}
