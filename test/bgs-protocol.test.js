import test from "node:test";
import assert from "node:assert/strict";
import { createViewer } from "@boardgamers/protocol/viewer";
import {
  init,
  move,
  advanceTime,
  isLiveUpdate,
  stripSecret,
} from "../bgs/engine.js";

test("viewer protocol wiring covers core and recommended handlers", () => {
  const viewer = createViewer({
    onState() {},
    onPlayer() {},
    onAvatars() {},
    onPreferences() {},
    onMoveResult() {},
  });
  const report = viewer.diagnostics();
  assert.equal(report.compatible, true);
  assert.deepEqual(
    report.required.map((g) => ({
      capability: g.capability,
      percent: g.percent,
      missing: g.missing,
    })),
    [{ capability: "core", percent: 100, missing: [] }],
  );
  assert.equal(report.recommended.percent, 100);
  assert.deepEqual(report.recommended.missing, []);
  viewer.destroy();
});

test("repeated tentative edits keep engine snapshots bounded and live updates enabled", () => {
  assert.equal(isLiveUpdate(), true);
  let now = 1000;
  let state = init(
    2,
    [],
    { mission: "firstTestRun", untimed: true },
    "bounded-seed",
    "alice",
    { now, gameId: "g-bounded", playerIds: ["a", "b"], present: [0, 1] },
  );
  const seq = [0, 0];
  const send = (seat, cmd) => {
    seq[seat]++;
    state = move(state, { ...cmd, sequence: seq[seat] }, seat, {
      now,
      present: [0, 1],
    });
  };
  for (let i = 0; i < 15; i++) {
    send(0, { type: "ready" });
    send(0, { type: "unready" });
    send(0, {
      type: "configure",
      mission: i % 2 === 0 ? "simulation1" : "firstTestRun",
      difficulty: "1",
      untimed: true,
    });
  }
  const beforeLaunchBytes = JSON.stringify(stripSecret(state, 0, { now })).length;
  send(0, { type: "ready" });
  send(1, { type: "ready" });
  now = state.missionStartAt;
  state = advanceTime(state, { now, present: [0, 1] });
  const snap0 = stripSecret(state, 0, { now });
  const hand = snap0.game.hand;
  assert.ok(hand.length >= 2);
  const firstSnapBytes = JSON.stringify(snap0).length;
  for (let i = 0; i < 20; i++) {
    const slotVersion = stripSecret(state, 0, { now }).game.programs[0][0].revision;
    send(0, {
      type: "program",
      crew: 0,
      turn: 1,
      cards: [{ id: hand[0].id, side: 0 }],
      slotVersion,
    });
    const nextVersion = stripSecret(state, 0, { now }).game.programs[0][0].revision;
    send(0, {
      type: "remove",
      crew: 0,
      turn: 1,
      slotVersion: nextVersion,
    });
  }
  const afterEditsBytes = JSON.stringify(stripSecret(state, 0, { now })).length;
  assert.ok(beforeLaunchBytes < 100_000);
  assert.ok(
    Math.abs(afterEditsBytes - firstSnapBytes) < 128,
    `expected bounded snapshot size (${firstSnapBytes} vs ${afterEditsBytes})`,
  );
});
