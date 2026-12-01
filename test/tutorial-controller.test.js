import test from "node:test";
import assert from "node:assert/strict";
import { snapshot } from "../src/view.js";
import { basicsView } from "../preview/basics.js";
import {
  createLessonTutorial,
  completedTurns,
} from "../src/tutorial-controller.js";

async function place(tutorial, turn, direction, crew = 0) {
  const s = tutorial.snapshot.state;
  const id = s.game.hands[0].find((id) =>
    s.game.cards[id].sides.some(
      (side) => side.length === 1 && side[0] === direction,
    ),
  );
  const side = s.game.cards[id].sides.findIndex(
    (side) => side.length === 1 && side[0] === direction,
  );
  assert.equal(
    await tutorial.play({
      type: "program",
      crew,
      turn,
      slotVersion: s.game.slotVersions[crew][turn - 1],
      cards: [{ id, side }],
    }),
    true,
    tutorial.snapshot.error,
  );
}

test("BGS tutorial validates moves, saves progress, and restores native checkpoints", async () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
  };
  const t = await createLessonTutorial("basics", { storage });
  assert.equal(t.snapshot.step, 0);
  await t.continue();
  await place(t, 1, "blue");
  await place(t, 2, "red");
  assert.equal(
    snapshot(t.snapshot.state, 0).game.ship.crew[0].station,
    "white-upper",
  );
  assert.equal(t.snapshot.step, 1);
  await t.play({ type: "practice-phase" });
  await t.play({ type: "practice-phase" });
  assert.equal(t.snapshot.step, 2);
  assert.equal(completedTurns(t.snapshot.state), 0);
  for (let i = 0; i < 10 && completedTurns(t.snapshot.state) < 1; i++)
    assert.equal(await t.play({ type: "resolve" }), true);
  assert.equal(
    t.snapshot.state.game.resolution.ship.crew[0].station,
    "blue-upper",
  );
  const restored = await createLessonTutorial("basics", { storage });
  assert.deepEqual(restored.snapshot.state, t.snapshot.state);
  await restored.restartStep();
  assert.equal(restored.snapshot.step, 2);
  assert.equal(completedTurns(restored.snapshot.state), 0);
  assert.ok(restored.snapshot.state.game.programs[0][0].cards.length);
  await restored.previousStep();
  assert.equal(restored.snapshot.step, 1);
  assert.equal(restored.snapshot.state.stage, "programming");
  assert.equal(restored.snapshot.state.game.programs[0][0], null);
  await place(restored, 1, "red");
  restored.destroy();
  t.destroy();
});

test("practice clock advances planning only; resolution remains untimed", async () => {
  const t = await createLessonTutorial("basics");
  await t.continue();
  await t.play({ type: "practice-clock", running: true });
  await t.play({ type: "practice-tick", ms: 600000 });
  assert.equal(t.snapshot.step, 2);
  assert.equal(completedTurns(t.snapshot.state), 0);
  await t.play({ type: "practice-tick", ms: 600000 });
  assert.equal(completedTurns(t.snapshot.state), 0);
  t.destroy();
});

test("every execution frame renders the stopped clock without waiting for a timer", async () => {
  const tutorial = await createLessonTutorial("basics");
  try {
    await tutorial.continue();
    await tutorial.play({ type: "practice-clock", running: true });
    await tutorial.play({ type: "practice-tick", ms: 338000 });
    await place(tutorial, 1, "blue");
    await place(tutorial, 2, "lift");
    await tutorial.play({ type: "practice-run" });
    let frames = 0;
    do {
      const view = snapshot(tutorial.snapshot.state, 0);
      view.tutorial = { ...tutorial.snapshot.state.tutorial, nativeStep: 2 };
      const markup = basicsView(view, "en", {});
      assert.equal(
        markup.match(/data-practice-time>([^<]*)<\/strong>/)?.[1],
        "04:22",
      );
      frames++;
      if (completedTurns(tutorial.snapshot.state) >= 3) break;
      assert.equal(await tutorial.play({ type: "resolve" }), true);
    } while (frames < 50);
    assert.equal(completedTurns(tutorial.snapshot.state), 3);
    assert.ok(frames > 3);
  } finally {
    tutorial.destroy();
  }
});

for (const route of [
  ["blue", "lift"],
  ["lift", "blue"],
  ["blue", "red"],
  ["red", "lift"],
]) {
  test(`navigation lesson checks the resolved destination: ${route.join(", ")}`, async () => {
    const t = await createLessonTutorial("basics");
    await t.continue();
    await place(t, 1, route[0]);
    await place(t, 2, route[1]);
    assert.equal(t.snapshot.completed, false);
    await t.play({ type: "practice-phase" });
    await t.play({ type: "practice-phase" });
    for (let i = 0; i < 30 && completedTurns(t.snapshot.state) < 3; i++)
      assert.equal(await t.play({ type: "resolve" }), true, t.snapshot.error);
    const succeeds = route.includes("blue") && route.includes("lift");
    assert.equal(t.snapshot.step === 3, succeeds);
    assert.equal(t.snapshot.completed, false);
    assert.equal(
      t.snapshot.state.game.resolution.ship.crew[0].station === "blue-lower",
      succeeds,
    );
    if (!succeeds) {
      await t.previousStep();
      assert.equal(t.snapshot.state.stage, "programming");
      assert.equal(t.snapshot.step, 1);
    }
    t.destroy();
  });
}

test("BGS chapter metadata accepts the progress version emitted by every tutorial", async () => {
  const { readFile } = await import("node:fs/promises");
  const info = JSON.parse(
    await readFile(new URL("../bgs/gameinfo.json", import.meta.url)),
  );
  const sectionIds = new Set(info.version.tutorial.sections.map(section => section.id));
  assert.deepEqual([...sectionIds], ['flight-school', 'new-frontier']);
  for (const id of sectionIds) {
    assert.ok(
      info.version.tutorial.chapters.filter((c) => c.section === id).length >= 2,
      `section ${id} must contain multiple chapters`,
    );
  }
  for (const chapter of info.version.tutorial.chapters) {
    assert.ok(sectionIds.has(chapter.section), `missing section for ${chapter.id}`);
    let progress;
    const tutorial = await createLessonTutorial(chapter.id, {
      onProgress: (value) => {
        progress = value;
      },
    });
    await tutorial.continue();
    assert.equal(progress.id, chapter.id);
    assert.equal(progress.version, chapter.version);
    tutorial.destroy();
  }
});

test("every chapter can plan, execute, complete, and replay through native controls", async () => {
  const { LESSONS } = await import("../src/tutorials.js");
  for (const lesson of LESSONS) {
    const tutorial = await createLessonTutorial(lesson.id);
    await tutorial.continue();
    if (lesson.basics) {
      await place(tutorial, 1, "blue");
      await place(tutorial, 2, "lift");
    } else if (lesson.id === "first-shot") {
      await place(tutorial, 2, "A");
      await place(tutorial, 3, "A");
    } else if (lesson.id === 'energy') {
      for (const turn of [1, 2, 3]) await place(tutorial, turn, 'A');
      await place(tutorial, 1, 'lift', 2);
      await place(tutorial, 2, 'B', 2);
      await tutorial.play({ type: 'practice-phase' });
      await place(tutorial, 4, 'A');
    } else if (lesson.id === 'repairs') {
      await place(tutorial, 1, 'blue');
      await place(tutorial, 2, 'B');
      await place(tutorial, 3, 'B');
      await place(tutorial, 4, 'B');
    } else if (lesson.id === 'lower-weapons') {
      await place(tutorial, 1, 'lift');
      await place(tutorial, 2, 'A');
      await place(tutorial, 3, 'blue');
      await place(tutorial, 4, 'C');
      await place(tutorial, 5, 'A');
    } else if (lesson.id === 'computer-delays') {
      await place(tutorial, 1, 'C', 0);
      await place(tutorial, 4, 'C', 0);
      await place(tutorial, 1, 'lift', 2);
      await place(tutorial, 2, 'C', 2);
    } else if (lesson.id === 'heroic-actions') {
      await place(tutorial, 1, 'blue');
      await place(tutorial, 2, 'C');
      const s1 = tutorial.snapshot.state;
      assert.equal(await tutorial.play({
        type: 'program', crew: 0, turn: 3,
        slotVersion: s1.game.slotVersions[0][2],
        cards: [{ id: 'hero-lesson-tp', side: 1 }],
      }), true);
      const s2 = tutorial.snapshot.state;
      assert.equal(await tutorial.play({
        type: 'program', crew: 0, turn: 4,
        slotVersion: s2.game.slotVersions[0][3],
        cards: [{ id: 'hero-lesson-bots', side: 0 }],
      }), true);
    } else if (lesson.id === 'hull-damage') {
      await place(tutorial, 1, 'A');
      await place(tutorial, 2, 'A');
      await place(tutorial, 3, 'A');
    } else if (lesson.id === 'double-actions') {
      const s = tutorial.snapshot.state;
      const card = s.game.hands[0].find((id) =>
        s.game.cards[id].sides.some((sd) => sd.join(',') === 'blue,A'),
      );
      assert.ok(card, 'double blue+A card in hand');
      const side = s.game.cards[card].sides.findIndex((sd) => sd.join(',') === 'blue,A');
      assert.equal(await tutorial.play({
        type: 'program', crew: 0, turn: 1,
        slotVersion: s.game.slotVersions[0][0],
        cards: [{ id: card, side }],
      }), true);
    } else if (lesson.id === 'specializations') {
      const s = tutorial.snapshot.state;
      const card = s.game.androidCards.find(id => s.game.cards[id].sides[0]?.[0] === 'special:rocketeer:basic');
      assert.ok(card, 'basic Rocketeer card in the hand');
      assert.equal(await tutorial.play({ type: 'program', crew: 0, turn: 1,
        slotVersion: s.game.slotVersions[0][0], cards: [{ id: card, side: 0 }] }), true);
    }
    while (tutorial.snapshot.state.stage === "programming")
      assert.equal(
        await tutorial.play({ type: "practice-phase" }),
        true,
        lesson.id,
      );
    for (let i = 0; i < 200 && !tutorial.snapshot.completed; i++) {
      if (lesson.basics && tutorial.snapshot.step === 3) {
        assert.equal(await tutorial.play({ type: "practice-timeout" }), true);
        await place(tutorial, 1, "blue");
        await tutorial.play({ type: "practice-clock", running: true });
        await tutorial.play({ type: "practice-tick", ms: 5000 });
      } else
        assert.equal(await tutorial.play({ type: "resolve" }), true, lesson.id);
    }
    assert.equal(tutorial.snapshot.completed, true, lesson.id);
    await tutorial.previousStep();
    assert.equal(tutorial.snapshot.completed, false, lesson.id);
    assert.equal(completedTurns(tutorial.snapshot.state), 0, lesson.id);
    tutorial.destroy();
  }
});

test('new Flight school chapters enforce real objectives instead of passive playback', async () => {
  for (const id of ['lower-weapons', 'computer-delays', 'heroic-actions', 'hull-damage', 'double-actions']) {
    const empty = await createLessonTutorial(id);
    await empty.continue();
    await empty.play({ type: 'practice-run' });
    for (let i = 0; i < 100 && !empty.snapshot.state.game.resolution.outcome; i++)
      await empty.play({ type: 'resolve' });
    assert.equal(empty.snapshot.completed, false, `${id} must not complete without doing its objective`);
    empty.destroy();
  }
  // Separate single-action turns must NOT satisfy double-actions.
  const separate = await createLessonTutorial('double-actions');
  await separate.continue();
  const s = separate.snapshot.state;
  const moveCard = s.game.hands[0].find((id) => s.game.cards[id].sides.some((sd) => sd.length === 1 && sd[0] === 'blue'));
  const fireCard = s.game.hands[0].find((id) => id !== moveCard && s.game.cards[id].sides.some((sd) => sd.length === 1 && sd[0] === 'A'));
  if (moveCard && fireCard) {
    await separate.play({ type: 'program', crew: 0, turn: 1, slotVersion: s.game.slotVersions[0][0], cards: [{ id: moveCard, side: s.game.cards[moveCard].sides.findIndex((sd) => sd.length === 1 && sd[0] === 'blue') }] });
    await separate.play({ type: 'program', crew: 0, turn: 2, slotVersion: separate.snapshot.state.game.slotVersions[0][1], cards: [{ id: fireCard, side: s.game.cards[fireCard].sides.findIndex((sd) => sd.length === 1 && sd[0] === 'A') }] });
  }
  await separate.play({ type: 'practice-run' });
  for (let i = 0; i < 100 && !separate.snapshot.state.game.resolution.outcome; i++)
    await separate.play({ type: 'resolve' });
  assert.equal(separate.snapshot.completed, false, 'two separate single-action turns must not complete double-actions');
  assert.match(separate.snapshot.text, /double-action card/);
  separate.destroy();
});

test('Rocketeer lesson requires a rocket hit on the next turn, not merely running out the clock', async () => {
  const noRocket = await createLessonTutorial('specializations');
  await noRocket.continue();
  await noRocket.play({ type: 'practice-run' });
  for (let i = 0; i < 70 && !noRocket.snapshot.state.game.resolution.outcome; i++)
    await noRocket.play({ type: 'resolve' });
  assert.equal(noRocket.snapshot.completed, false);
  assert.match(noRocket.snapshot.text, /rocket missed/);
  noRocket.destroy();

  const success = await createLessonTutorial('specializations');
  await success.continue();
  const s = success.snapshot.state;
  const id = s.game.androidCards.find(id => s.game.cards[id].sides[0]?.[0] === 'special:rocketeer:basic');
  await success.play({ type: 'program', crew: 0, turn: 1, slotVersion: s.game.slotVersions[0][0], cards: [{ id, side: 0 }] });
  await success.play({ type: 'practice-run' });
  for (let i = 0; i < 15 && !success.snapshot.completed; i++)
    await success.play({ type: 'resolve' });
  assert.equal(success.snapshot.completed, true);
  const log = success.snapshot.state.game.resolution.log;
  assert.ok(log.some(e => e.turn === 1 && e.type === 'rocket-launched'));
  assert.ok(log.some(e => e.turn === 2 && e.type === 'threat-hit' && e.weapons.includes('rocket') && e.damage > 0));
  assert.equal(success.snapshot.state.game.resolution.ship.crew[0].station, 'white-upper');
  success.destroy();
});

test('repairs tutorial requires eliminating Hacked Shields, not wrong actions', async () => {
  const wrong = await createLessonTutorial('repairs');
  await wrong.continue();
  await place(wrong, 1, 'blue');
  await place(wrong, 2, 'B');
  await place(wrong, 3, 'bots');
  await place(wrong, 4, 'B');
  await wrong.play({ type: 'practice-run' });
  for (let i = 0; i < 100 && !wrong.snapshot.state.game.resolution.outcome; i++)
    await wrong.play({ type: 'resolve' });
  assert.equal(wrong.snapshot.completed, false, '2/3 repairs must not complete chapter 5');
  assert.match(wrong.snapshot.text, /2\/3 repairs/);
  wrong.destroy();

  const right = await createLessonTutorial('repairs');
  await right.continue();
  await place(right, 1, 'blue');
  await place(right, 2, 'B');
  await place(right, 3, 'B');
  await place(right, 4, 'B');
  await right.play({ type: 'practice-run' });
  for (let i = 0; i < 100 && !right.snapshot.completed; i++)
    await right.play({ type: 'resolve' });
  assert.equal(right.snapshot.completed, true, '3/3 repairs eliminates Hacked Shields and completes chapter 5');
  right.destroy();
});

test('energy tutorial requires four actual center shots and a refill, not just playback', async () => {
  for (const shots of [0, 1, 4]) {
    for (const refill of [false, true]) {
      const tutorial = await createLessonTutorial('energy');
      await tutorial.continue();
      assert.ok(tutorial.snapshot.state.game.androidCards.every(id =>
        tutorial.snapshot.state.game.cards[id].kind !== 'heroic'));
      for (let turn = 1; turn <= Math.min(shots, 3); turn++)
        await place(tutorial, turn, 'A');
      if (refill) {
        await place(tutorial, 1, 'lift', 2);
        await place(tutorial, 2, 'B', 2);
      }
      await tutorial.play({type: 'practice-phase'});
      if (shots === 4) await place(tutorial, 4, 'A');
      await tutorial.play({type: 'practice-run'});
      while (completedTurns(tutorial.snapshot.state) < 4)
        assert.equal(await tutorial.play({type: 'resolve'}), true);
      assert.equal(tutorial.snapshot.completed, shots === 4 && refill, `${shots} shots/refill ${refill}`);
      assert.ok(tutorial.snapshot.state.game.resolution.frames.every(frame =>
        frame.ship.zones.white.reactor <= 5));
      if (!tutorial.snapshot.completed) assert.match(tutorial.snapshot.text, /\/4 shots fired/);
      tutorial.destroy();
    }
  }
});

test("first shot stops on target destruction at turn 3, and preserves new and legacy saves", async () => {
  for (const objective of [true, false]) {
    const data = new Map();
    const storage = {
      getItem: (key) => data.get(key),
      setItem: (key, value) => data.set(key, value),
    };
    const tutorial = await createLessonTutorial("first-shot", { storage });
    await tutorial.continue();
    await place(tutorial, 2, "A");
    await place(tutorial, 3, "A");
    if (objective) await tutorial.play({ type: "practice-run" });
    else
      while (tutorial.snapshot.state.stage === "programming")
        await tutorial.play({ type: "practice-phase" });
    for (let i = 0; i < 100 && !tutorial.snapshot.completed; i++)
      assert.equal(await tutorial.play({ type: "resolve" }), true);
    assert.equal(tutorial.snapshot.completed, true);
    const resolution = tutorial.snapshot.state.game.resolution;
    if (objective) {
      assert.equal(resolution.turn, 3);
      assert.equal(resolution.step, "threats");
      assert.equal(resolution.outcome, null);
      assert.equal(resolution.threats[0].status, "destroyed");
    } else assert.ok(resolution.outcome);
    const restored = await createLessonTutorial("first-shot", { storage });
    assert.equal(restored.snapshot.completed, true);
    assert.deepEqual(restored.snapshot.state, tutorial.snapshot.state);
    restored.destroy();
    tutorial.destroy();
  }
});

test("the clock demonstration waits until the actual planning deadline before resolution", async () => {
  const tutorial = await createLessonTutorial("basics");
  await tutorial.continue();
  await place(tutorial, 1, "blue");
  await place(tutorial, 2, "lift");
  await tutorial.play({ type: "practice-deadline" });
  assert.equal(tutorial.snapshot.state.stage, "programming");
  assert.equal(
    snapshot(tutorial.snapshot.state, 0).game.ship.crew[0].station,
    "white-upper",
  );
  assert.equal(completedTurns(tutorial.snapshot.state), 0);
  await tutorial.play({ type: "practice-tick", ms: 4999 });
  assert.equal(tutorial.snapshot.state.stage, "programming");
  await tutorial.play({ type: "practice-tick", ms: 1 });
  assert.equal(tutorial.snapshot.state.stage, "resolution");
  assert.equal(completedTurns(tutorial.snapshot.state), 0);
  tutorial.destroy();
});

test("first lesson freezes the early-finish clock, then executes an incomplete plan at the deadline", async () => {
  const tutorial = await createLessonTutorial("basics");
  await tutorial.continue();
  assert.equal(tutorial.snapshot.state.tutorial.clockRunning, false);
  assert.match(tutorial.snapshot.text, /Start clock/i);
  await tutorial.play({ type: "practice-clock", running: true });
  assert.match(tutorial.snapshot.text, /two moves/i);
  await tutorial.play({ type: "practice-tick", ms: 2000 });
  await place(tutorial, 1, "blue");
  assert.match(tutorial.snapshot.text, /second move/i);
  await place(tutorial, 2, "lift");
  assert.match(tutorial.snapshot.text, /Run program/i);
  const time = tutorial.snapshot.state.observedAt;
  await tutorial.play({ type: "practice-run" });
  assert.equal(tutorial.snapshot.state.observedAt, time);
  assert.equal(tutorial.snapshot.state.tutorial.clockRunning, false);
  assert.equal(tutorial.snapshot.state.tutorial.remainingMs, 598000);
  assert.equal(tutorial.snapshot.state.log.at(-1).early, true);
  while (tutorial.snapshot.step === 2) await tutorial.play({ type: "resolve" });
  assert.equal(tutorial.snapshot.completed, false);
  await tutorial.play({ type: "practice-timeout" });
  await place(tutorial, 1, "blue");
  await tutorial.play({ type: "practice-clock", running: true });
  await tutorial.play({ type: "practice-tick", ms: 4999 });
  assert.equal(tutorial.snapshot.state.stage, "programming");
  assert.equal(
    snapshot(tutorial.snapshot.state, 0).game.ship.crew[0].station,
    "white-upper",
  );
  await tutorial.play({ type: "practice-tick", ms: 1 });
  assert.equal(tutorial.snapshot.state.stage, "resolution");
  assert.equal(tutorial.snapshot.state.tutorial.clockRunning, false);
  assert.equal(tutorial.snapshot.state.tutorial.remainingMs, 0);
  while (!tutorial.snapshot.completed) await tutorial.play({ type: "resolve" });
  assert.equal(
    tutorial.snapshot.state.game.resolution.ship.crew[0].station,
    "blue-upper",
  );
  assert.equal(completedTurns(tutorial.snapshot.state), 3);
  tutorial.destroy();
});

test("phase lesson reveals a threat before execution and locks only earlier slots at the phase deadline", async () => {
  const tutorial = await createLessonTutorial("planning-phases");
  await tutorial.continue();
  assert.equal(tutorial.snapshot.state.game.threats.length, 0);
  await tutorial.play({ type: "practice-clock", running: true });
  await place(tutorial, 1, "blue");
  await tutorial.play({ type: "practice-tick", ms: 2000 });
  assert.equal(tutorial.snapshot.state.game.threats[0].turn, 6);
  assert.equal(
    snapshot(tutorial.snapshot.state, 0).game.ship.crew[0].station,
    "white-upper",
  );
  await tutorial.play({ type: "practice-phase-deadline" });
  await tutorial.play({ type: "practice-tick", ms: 4999 });
  assert.equal(tutorial.snapshot.state.phase, 1);
  await tutorial.play({ type: "practice-tick", ms: 1 });
  assert.equal(tutorial.snapshot.state.phase, 2);
  assert.equal(tutorial.snapshot.state.stage, "programming");
  assert.equal(
    snapshot(tutorial.snapshot.state, 0).game.ship.crew[0].station,
    "white-upper",
  );
  assert.equal(
    await tutorial.play({
      type: "remove",
      crew: 0,
      turn: 1,
      slotVersion: tutorial.snapshot.state.game.slotVersions[0][0],
    }),
    false,
  );
  await place(tutorial, 4, "lift");
  await tutorial.play({ type: "practice-run" });
  assert.equal(tutorial.snapshot.state.log.at(-1).early, true);
  assert.equal(tutorial.snapshot.state.tutorial.clockRunning, false);
  for (let i = 0; i < 150 && !tutorial.snapshot.completed; i++)
    await tutorial.play({ type: "resolve" });
  assert.equal(tutorial.snapshot.completed, true);
  assert.equal(
    tutorial.snapshot.state.game.resolution.ship.crew[0].station,
    "blue-lower",
  );
  assert.equal(tutorial.snapshot.state.game.resolution.lastTurn, 7);
  tutorial.destroy();
});
