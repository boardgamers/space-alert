// Pre-generated ship-computer voice announcements (English, Pocket TTS "alba")
// processed live through a lightweight Web Audio ship-intercom chain.
// Audio follows resolved/announced server events and never controls game timing.

export const VOICE_CLIPS = [
  "phase-1",
  "phase-2",
  "phase-3",
  "warn-1-60",
  "warn-1-20",
  "warn-1-5",
  "warn-2-60",
  "warn-2-20",
  "warn-2-5",
  "warn-3-60",
  "warn-3-20",
  "warn-3-5",
  "incoming-data",
  "data-transfer",
  "comms-down",
  "comms-restored",
  "mission-complete",
  "threat-normal",
  "threat-serious",
  "threat-unconfirmed-normal",
  "threat-unconfirmed-serious",
  "time-1",
  "time-2",
  "time-3",
  "time-4",
  "time-5",
  "time-6",
  "time-7",
  "time-8",
  "zone-red",
  "zone-white",
  "zone-blue",
  "zone-internal",
];

const sourceManifest = Object.fromEntries(
  VOICE_CLIPS.map((id) => [id, `voices/en/${id}.mp3`]),
);
const defaultManifest =
  typeof BGS_VOICES === "undefined" ? sourceManifest : BGS_VOICES;
const defaultBase =
  typeof import.meta?.url === "string" ? new URL(".", import.meta.url) : null;

export function announcementClips(event) {
  if (!event || typeof event !== "object") return null;
  if (event.type === "phase-start") {
    const id = `phase-${event.phase}`;
    return VOICE_CLIPS.includes(id) ? { chime: "info", clips: [id] } : null;
  }
  if (event.type === "phase-warning") {
    const id = `warn-${event.phase}-${event.seconds}`;
    return VOICE_CLIPS.includes(id) ? { chime: "warn", clips: [id] } : null;
  }
  if (event.type === "incoming-data")
    return { chime: "info", clips: ["incoming-data"] };
  if (event.type === "data-transfer")
    return { chime: "info", clips: ["data-transfer"] };
  if (event.type === "communications-down")
    return { chime: "warn", clips: ["comms-down"] };
  if (event.type === "communications-restored")
    return { chime: "info", clips: ["comms-restored"] };
  if (event.type === "mission-complete")
    return { chime: "end", clips: ["mission-complete"] };
  if (event.type === "threat") {
    const serious = event.severity === "serious";
    const unconfirmed = event.confirmed === false;
    const prefix = unconfirmed
      ? serious
        ? "threat-unconfirmed-serious"
        : "threat-unconfirmed-normal"
      : serious
        ? "threat-serious"
        : "threat-normal";
    const timeId =
      Number.isInteger(event.turn) && event.turn >= 1 && event.turn <= 8
        ? `time-${event.turn}`
        : null;
    const zoneId =
      event.position === "internal"
        ? "zone-internal"
        : ["red", "white", "blue"].includes(event.zone)
          ? `zone-${event.zone}`
          : "zone-white";
    return {
      chime: "alert",
      clips: [prefix, timeId, zoneId].filter(Boolean),
    };
  }
  return null;
}

const CHIME_TONES = {
  alert: [
    [880, 0, 0.09],
    [1174, 0.11, 0.11],
    [880, 0.24, 0.09],
  ],
  warn: [
    [740, 0, 0.1],
    [988, 0.12, 0.14],
  ],
  end: [
    [659, 0, 0.12],
    [523, 0.14, 0.18],
  ],
  info: [
    [660, 0, 0.08],
    [990, 0.09, 0.1],
  ],
};

export function createVoiceAnnouncer({
  manifest = defaultManifest,
  base = defaultBase,
  rate = 1.05,
  fetchBytes,
  createContext,
} = {}) {
  let context = null;
  let fxInput = null;
  let enabled = false;
  let playing = false;
  let generation = 0;
  const buffers = new Map();
  const loading = new Map();
  const queue = [];
  const activeNodes = new Set();

  function ensureContext() {
    if (context) return context;
    const AudioCtor =
      createContext ??
      (typeof window !== "undefined" &&
        (window.AudioContext || window.webkitAudioContext));
    if (!AudioCtor) return null;
    context = typeof createContext === "function" ? createContext() : new AudioCtor();
    // Build reusable Ship Intercom FX chain once per AudioContext
    const hp = context.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 280;
    const lp = context.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 4200;
    const peak = context.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.value = 1800;
    peak.Q.value = 1.6;
    peak.gain.value = 4;
    const comp = context.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 4;
    const master = context.createGain();
    master.gain.value = 0.85;
    const comb = context.createDelay(0.05);
    comb.delayTime.value = 0.011;
    const combGain = context.createGain();
    combGain.gain.value = 0.2;

    hp.connect(lp).connect(peak).connect(comp);
    comp.connect(master);
    comp.connect(comb).connect(combGain).connect(master);
    master.connect(context.destination);
    fxInput = hp;
    return context;
  }

  function clipUrl(id) {
    const rel = manifest?.[id];
    if (!rel) return null;
    if (!base) return rel;
    return new URL(rel, base).href;
  }

  async function loadClip(id) {
    if (buffers.has(id)) return buffers.get(id);
    if (loading.has(id)) return loading.get(id);
    const ac = ensureContext();
    const url = clipUrl(id);
    if (!ac || !url) return null;
    const p = (async () => {
      const arr = fetchBytes
        ? await fetchBytes(url, id)
        : await fetch(url).then((r) => {
            if (!r.ok) throw Error(`Voice clip ${id}: HTTP ${r.status}`);
            return r.arrayBuffer();
          });
      const buf = await ac.decodeAudioData(arr.slice(0));
      buffers.set(id, buf);
      return buf;
    })()
      .catch(() => null)
      .finally(() => loading.delete(id));
    loading.set(id, p);
    return p;
  }

  function stop() {
    generation++;
    queue.length = 0;
    playing = false;
    for (const node of activeNodes) {
      try {
        node.stop();
      } catch {}
      try {
        node.disconnect();
      } catch {}
    }
    activeNodes.clear();
  }

  function enable(value) {
    enabled = Boolean(value);
    if (enabled) {
      const ac = ensureContext();
      if (ac && ac.state === "suspended") void ac.resume().catch(() => {});
    } else {
      stop();
      if (context && context.state === "running")
        void context.suspend().catch(() => {});
    }
  }

  function playChime(ac, kind) {
    const tones = CHIME_TONES[kind] ?? CHIME_TONES.info;
    const now = ac.currentTime;
    let end = 0;
    for (const [freq, off, dur] of tones) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + off);
      gain.gain.setValueAtTime(0.0001, now + off);
      gain.gain.exponentialRampToValueAtTime(0.075, now + off + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + off + dur);
      osc.connect(gain).connect(ac.destination);
      activeNodes.add(osc);
      osc.onended = () => {
        activeNodes.delete(osc);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };
      osc.start(now + off);
      osc.stop(now + off + dur + 0.02);
      end = Math.max(end, off + dur);
    }
    return end + 0.07;
  }

  async function drain() {
    if (playing || !enabled || !queue.length) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === "suspended") {
      try {
        await ac.resume();
      } catch {}
    }
    if (!enabled || ac.state !== "running") return;
    playing = true;
    const myGen = generation;
    while (enabled && myGen === generation && queue.length) {
      const item = queue.shift();
      const decoded = (
        await Promise.all(item.clips.map((id) => loadClip(id)))
      ).filter(Boolean);
      if (!enabled || myGen !== generation || !decoded.length) continue;
      const chimeLead = playChime(ac, item.chime);
      let cursor = ac.currentTime + chimeLead;
      const gap = 0.085;
      let lastSrc = null;
      for (const buf of decoded) {
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        src.connect(fxInput);
        activeNodes.add(src);
        src.onended = () => {
          activeNodes.delete(src);
          try {
            src.disconnect();
          } catch {}
        };
        src.start(cursor);
        cursor += buf.duration / rate + gap;
        lastSrc = src;
      }
      if (lastSrc) {
        await new Promise((resolve) => {
          const prevEnd = lastSrc.onended;
          lastSrc.onended = () => {
            prevEnd?.();
            resolve();
          };
        });
      }
      // Small breathing pause before next queued announcement
      if (enabled && myGen === generation && queue.length) {
        await new Promise((r) => setTimeout(r, 180));
      }
    }
    if (myGen === generation) playing = false;
  }

  function announce(event) {
    if (!enabled) return false;
    const spec = announcementClips(event);
    if (!spec) return false;
    // Keep queue bounded if a backgrounded tab wakes up to a burst of old events
    if (queue.length >= 4) queue.shift();
    queue.push(spec);
    void drain();
    return true;
  }

  function preload(ids = ["threat-normal", "threat-serious", "zone-red", "zone-white", "zone-blue", "zone-internal", "incoming-data", "data-transfer"]) {
    if (!enabled) return;
    for (const id of ids) void loadClip(id);
  }

  function destroy() {
    stop();
    buffers.clear();
    loading.clear();
    if (context) {
      void context.close?.().catch(() => {});
      context = null;
      fxInput = null;
    }
  }

  return {
    enable,
    announce,
    preload,
    stop,
    destroy,
    get queued() {
      return queue.length;
    },
  };
}
