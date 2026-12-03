import test from "node:test";
import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import {
  VOICE_CLIPS,
  announcementClips,
  createVoiceAnnouncer,
} from "../preview/announcer.js";
import { missionSummaries, getMission, compileTimeline } from "../src/missions.js";

test("all 33 ship-computer voice MP3 clips exist and are non-empty", async () => {
  assert.equal(VOICE_CLIPS.length, 33);
  for (const id of VOICE_CLIPS) {
    const info = await stat(new URL(`../preview/voices/en/${id}.mp3`, import.meta.url));
    assert.ok(info.size > 1000, `${id}.mp3 too small (${info.size} B)`);
  }
});

test("every announcement across all 34 missions maps to valid voice clips", () => {
  const valid = new Set(VOICE_CLIPS);
  let checked = 0;
  for (const m of missionSummaries) {
    for (const ev of compileTimeline(getMission(m.id), 5)) {
      if (ev.type === "data-transfer-end") continue;
      const spec = announcementClips(ev);
      assert.ok(spec, `missing clips for ${JSON.stringify(ev)}`);
      assert.ok(spec.clips.length >= 1);
      for (const id of spec.clips) {
        assert.ok(valid.has(id), `unknown clip id ${id}`);
      }
      checked++;
    }
  }
  assert.ok(checked > 500);
  // Check exact composition for a serious unconfirmed external threat & internal threat
  assert.deepEqual(
    announcementClips({
      type: "threat",
      turn: 4,
      severity: "serious",
      confirmed: false,
      position: "external",
      zone: "red",
    }),
    {
      chime: "alert",
      clips: ["threat-unconfirmed-serious", "time-4", "zone-red"],
    },
  );
  assert.deepEqual(
    announcementClips({
      type: "threat",
      turn: 6,
      severity: "normal",
      confirmed: true,
      position: "internal",
    }),
    {
      chime: "alert",
      clips: ["threat-normal", "time-6", "zone-internal"],
    },
  );
  assert.equal(announcementClips({ type: "unknown-event" }), null);
});

test("voice announcer queues safely, bounds bursts, and cancels cleanly on mute", () => {
  const announcer = createVoiceAnnouncer({
    createContext: () => ({
      state: "suspended",
      currentTime: 0,
      destination: {},
      resume: () => Promise.resolve(),
      suspend: () => Promise.resolve(),
      close: () => Promise.resolve(),
      createBiquadFilter: () => ({ type: "", frequency: { value: 0 }, Q: { value: 0 }, gain: { value: 0 }, connect(n) { return n; } }),
      createDynamicsCompressor: () => ({ threshold: { value: 0 }, ratio: { value: 0 }, connect(n) { return n; } }),
      createGain: () => ({ gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(n) { return n; }, disconnect() {} }),
      createDelay: () => ({ delayTime: { value: 0 }, connect(n) { return n; } }),
      createOscillator: () => ({ type: "", frequency: { setValueAtTime() {} }, connect(n) { return n; }, start() {}, stop() {}, disconnect() {} }),
      createBufferSource: () => ({ buffer: null, playbackRate: { value: 1 }, connect(n) { return n; }, start() {}, stop() {}, disconnect() {} }),
      decodeAudioData: async () => ({ duration: 1.0 }),
    }),
  });
  // Disabled by default: announcements ignored
  assert.equal(announcer.announce({ type: "incoming-data" }), false);
  announcer.enable(true);
  for (let i = 0; i < 8; i++) {
    assert.equal(announcer.announce({ type: "incoming-data" }), true);
  }
  assert.ok(announcer.queued <= 4, `expected bounded queue, got ${announcer.queued}`);
  announcer.enable(false);
  assert.equal(announcer.queued, 0);
  announcer.destroy();
});
