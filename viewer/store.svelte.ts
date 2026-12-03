import { tick } from "svelte";
import {
  createLocaleSelection,
  lessonCopy,
  translate,
} from "../preview/i18n.js";
import { duration, practiceClockText } from "../preview/clock.js";
import { createProgramCursor } from "../preview/program-cursor.js";
import { plannedRoute } from "../preview/program-route.js";
import { createReplay } from "../preview/replay.js";
import { createVoiceAnnouncer } from "../preview/announcer.js";
import { createResolutionEffects } from "../preview/resolution-effects.js";
import { createSoundDesign } from "../preview/sound.js";
import { eventDescription, missionTitle } from "../preview/text.js";
import { checkpointAppearance } from "../preview/threat-track.js";
import {
  announcementText,
  avatarUrl,
  cardHelpText,
  groupHandCards,
  phaseForTurn,
  specialName,
} from "./helpers.ts";
import type {
  AnnouncementLogEntry,
  BgsAppearance,
  CardSelection,
  CardView,
  ConsoleHost,
  MissionSummary,
  Preferences,
  ResolutionFrame,
  Station,
  ThreatView,
  ToastState,
  ViewSnapshot,
} from "./types.ts";

const LESSON_FOCUS: Record<string, string[]> = {
  "first-shot": ["white-upper-A"],
  energy: ["white-lower-B", "white-upper-A"],
  repairs: ["blue-upper-B"],
  battlebots: ["blue-upper-C", "red-upper-C"],
  "lower-weapons": ["white-lower-A", "blue-lower-C", "blue-lower-A"],
  "computer-delays": ["white-upper-C", "white-lower-C"],
  "heroic-actions": ["blue-upper-C"],
  "hull-damage": ["white-upper-A", "white-upper-B"],
  "double-actions": ["white-upper-A", "blue-upper-A"],
  phasing: ["white-upper-A"],
  specializations: ["blue-lower-C"],
};

export type InspectTarget =
  | { kind: "threat"; instance: number }
  | { kind: "station"; station: Station; action: "A" | "B" | "C" }
  | { kind: "lift"; zone: "red" | "white" | "blue" }
  | { kind: "door"; deck: "upper" | "lower"; index: number };

export class ConsoleStore {
  view = $state.raw<ViewSnapshot | null>(null);
  seat = $state(0);
  crew = $state(0);
  locale = $state("en");
  sound = $state(true);
  isAnalysis = $state(false);
  platformChat = $state(false);
  avatars = $state.raw<string[]>([]);
  appearance = $state.raw<BgsAppearance>({});
  missions = $state.raw<MissionSummary[]>([]);
  lessons = $state.raw<{ id: string; title: string }[]>([]);

  selected = $state.raw<CardSelection[]>([]);
  handFilter = $state("all");
  combine = $state(false);
  previewTurn = $state<number | null>(null);
  replayFrame = $state<number | null>(null);
  autoMode = $state<"turn" | "all" | null>(null);
  pending = $state(false);
  error = $state("");
  connection = $state("");

  activeToast = $state.raw<ToastState | null>(null);
  recentThreats = $state.raw<Set<string>>(new Set());
  activePanel = $state<string | null>(null);
  inspectTarget = $state<InspectTarget | null>(null);
  dialogTitle = $state("");

  basicsStarted = $state(false);
  basicsPicked = $state(false);
  nowTick = $state(performance.now());
  receivedAt = $state(performance.now());
  replayPlaying = $state(false);
  cursorTick = $state(0);

  readonly host: ConsoleHost | null;
  readonly cursor = createProgramCursor();
  private audio: ReturnType<typeof createSoundDesign> | null;
  private announcer: ReturnType<typeof createVoiceAnnouncer> | null;
  private effects: ReturnType<typeof createResolutionEffects> | null = null;
  private replay: ReturnType<typeof createReplay>;
  private language: ReturnType<typeof createLocaleSelection>;
  private intervals: ReturnType<typeof setInterval>[] = [];
  private alertSession: string | null = null;
  private knownStage: string | null = null;
  private knownThreats = 0;
  private knownPhase = 0;
  private knownAnnouncements = 0;
  private lastCountdownSecond: number | null = null;
  private renderedFrameKey: string | null = null;
  private recentThreatTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private nextAutoAt = 0;
  private rootEl: HTMLElement | null = null;
  private doc: Document | null = null;

  constructor(host: ConsoleHost | null) {
    this.host = host;
    this.locale = host?.locale ?? "en";
    this.missions = host?.missions ?? [];
    this.audio = host?.cue ? null : createSoundDesign();
    this.announcer = host?.cue ? null : createVoiceAnnouncer();
    this.language = createLocaleSelection((next: string) => {
      this.locale = next;
    });
    this.replay = createReplay({
      index: () => this.replayFrame,
      count: () => this.view?.game?.resolution?.frames.length ?? 0,
      show: (index: number) => {
        void this.setReplayFrame(index);
      },
      busy: () =>
        (this.effects?.busy() ?? false) || (this.doc?.hidden ?? false),
    });
  }

  attach(root: HTMLElement) {
    this.rootEl = root;
    this.doc = root.ownerDocument;
    this.effects = createResolutionEffects(root, (kind: string, pan?: number) =>
      this.cue(kind, pan),
    );
    const unlock = () => {
      this.audio?.enable(this.sound);
      this.announcer?.enable(this.sound);
    };
    this.doc.addEventListener("pointerdown", unlock, true);
    this.doc.addEventListener("keydown", unlock, true);
    this.doc.addEventListener("keydown", this.handlePlanningKey);
    this.intervals.push(
      setInterval(() => {
        this.nowTick = performance.now();
        this.tickCountdownAudio();
        const wasPlaying = this.replay.playing;
        this.replay.tick();
        this.replayPlaying = this.replay.playing;
        if (wasPlaying && !this.replay.playing) {
          const latest = (this.view?.game?.resolution?.frames.length ?? 0) - 1;
          if (latest >= 0 && this.replayFrame === latest) {
            this.replayFrame = null;
          }
        }
      }, 100),
    );
    this.intervals.push(
      setInterval(() => {
        if (
          !this.autoMode ||
          this.pending ||
          performance.now() < this.nextAutoAt ||
          this.effects?.busy() ||
          this.doc?.hidden
        )
          return;
        const res = this.view?.game?.resolution;
        if (
          this.seat !== 0 ||
          this.view?.stage !== "resolution" ||
          res?.outcome ||
          this.replayFrame !== null
        ) {
          this.autoMode = null;
          return;
        }
        if (this.autoMode === "turn" && res?.step === "appear") {
          this.autoMode = null;
          return;
        }
        void this.perform(async () => {
          try {
            await this.command("resolve");
            const nextRes = this.view?.game?.resolution;
            this.nextAutoAt =
              performance.now() + (nextRes?.step === "damage" ? 160 : 380);
            if (
              this.autoMode === "turn" &&
              (nextRes?.step === "appear" || nextRes?.outcome)
            ) {
              this.autoMode = null;
            }
          } catch (err) {
            this.autoMode = null;
            throw err;
          }
        });
      }, 100),
    );
    if (!this.host) {
      this.intervals.push(setInterval(() => void this.refresh(), 1000));
      void (async () => {
        try {
          this.lessons = await fetch("/api/lessons").then((r) => r.json());
          this.missions = await fetch("/api/missions").then((r) => r.json());
          await this.refresh();
        } catch {}
      })();
    }
    return () => {
      this.doc?.removeEventListener("pointerdown", unlock, true);
      this.doc?.removeEventListener("keydown", unlock, true);
      this.doc?.removeEventListener("keydown", this.handlePlanningKey);
    };
  }

  t = (key: string, params?: Record<string, unknown>): string =>
    translate(this.locale, key, params);

  cue(kind: string, pan = 0) {
    if (this.host?.cue) this.host.cue(kind, pan);
    else this.audio?.cue(kind, pan);
  }

  toggleSound() {
    this.sound = !this.sound;
    this.audio?.enable(this.sound);
    this.announcer?.enable(this.sound);
    this.host?.updatePreference?.("sound", this.sound);
    this.cue("select");
  }

  playerColor(i: number): string {
    const color = this.appearance.playerColors?.[i];
    return typeof color === "string" && /^#[a-f0-9]{6}$/i.test(color)
      ? color
      : "";
  }

  playerBadge(i: number): { url: string; label: string } | null {
    const badge =
      this.appearance.players?.[i]?.pro && this.appearance.supporterBadge;
    return badge ? badge : null;
  }

  playerAvatarUrl(i: number): string {
    return avatarUrl(this.avatars[i]);
  }

  playerName(i: number): string {
    return this.view?.players[i]?.name ?? this.t("app.player_number", { number: i + 1 });
  }

  get isBasic(): boolean {
    return !!this.view?.tutorial?.basics;
  }

  get isPhaseLesson(): boolean {
    return !!this.view?.tutorial?.phaseLesson;
  }

  get isSimpleShip(): boolean {
    return this.isBasic || this.isPhaseLesson;
  }

  get isFirstShot(): boolean {
    return !!this.host?.tutorial && this.view?.tutorial?.id === "first-shot";
  }

  get isEnergyLesson(): boolean {
    return !!this.host?.tutorial && this.view?.tutorial?.id === "energy";
  }

  get teachingActions(): string[] | null {
    return this.isSimpleShip
      ? ["red", "blue", "lift"]
      : this.isFirstShot
        ? ["A"]
        : null;
  }

  get isPreparing(): boolean {
    return (
      !!this.view && ["presence", "countdown"].includes(this.view.stage)
    );
  }

  get isPlanning(): boolean {
    return this.view?.stage === "programming";
  }

  get inResolution(): boolean {
    return this.view?.stage === "resolution" && !!this.view.game?.resolution;
  }

  get ownPlayer() {
    return (
      this.view?.players[this.seat] ?? {
        seat: this.seat,
        ready: true,
        finishedPlanning: true,
        planningPhase: 0,
        present: true,
      }
    );
  }

  get canOwn(): boolean {
    const g = this.view?.game;
    if (!this.view || !g) return false;
    return (
      this.seat >= 0 &&
      (g.solo || this.crew === this.seat || this.crew >= this.view.players.length)
    );
  }

  get ownPhase(): number {
    const g = this.view?.game;
    if (!this.view || !g) return 0;
    return g.solo || this.crew >= this.view.players.length
      ? this.view.phase
      : this.ownPlayer.planningPhase;
  }

  get currentFrameIndex(): number {
    const res = this.view?.game?.resolution;
    if (!this.inResolution || !res) return -1;
    return this.replayFrame ?? res.frames.length - 1;
  }

  get displayedFrame(): ResolutionFrame | null {
    const res = this.view?.game?.resolution;
    if (!res || this.currentFrameIndex < 0) return null;
    return res.frames[this.currentFrameIndex] ?? null;
  }

  get displayedShip() {
    const ship = this.displayedFrame?.ship ?? this.view?.game?.ship ?? null;
    if (!ship) return null;
    return this.isSimpleShip ? { ...ship, crew: [ship.crew[0]] } : ship;
  }

  get activeTurn(): number {
    return (
      this.displayedFrame?.turn ?? this.view?.game?.resolution?.turn ?? 0
    );
  }

  get rawThreats(): ThreatView[] {
    const g = this.view?.game;
    return (
      this.displayedFrame?.threats ??
      g?.resolution?.frames.at(-1)?.threats ??
      g?.threats.map((x) => ({ ...x, ...(x.card ?? {}), status: "announced" })) ??
      []
    );
  }

  get justResolvedIds(): Set<number> {
    const res = this.view?.game?.resolution;
    if (!this.inResolution || !res || this.currentFrameIndex < 0)
      return new Set();
    const cur = res.frames[this.currentFrameIndex];
    const prev =
      this.currentFrameIndex > 0
        ? res.frames[this.currentFrameIndex - 1]
        : null;
    if (!cur) return new Set();
    return new Set(
      res.log
        .slice(prev?.logEnd ?? 0, cur.logEnd)
        .filter(
          (e) =>
            (e.type === "threat-destroyed" || e.type === "threat-survived") &&
            e.threat !== undefined,
        )
        .map((e) => e.threat as number),
    );
  }

  get visibleThreats(): ThreatView[] {
    if (!this.inResolution) return this.rawThreats;
    const just = this.justResolvedIds;
    return this.rawThreats.filter(
      (th) =>
        !["pending", "waiting"].includes(th.status) &&
        (!["destroyed", "survived", "discarded"].includes(th.status) ||
          just.has(th.instance)),
    );
  }

  get radarMode(): boolean {
    return !this.view?.tutorial && !!this.view?.game?.tracks;
  }

  get hideEmptyTutorialThreats(): boolean {
    return (
      !!this.view?.tutorial &&
      !this.visibleThreats.length &&
      !this.view.tutorial.phaseLesson
    );
  }

  get visibleSlots() {
    const g = this.view?.game;
    if (!this.view || !g) return [];
    const limit =
      this.isBasic || this.isFirstShot
        ? 3
        : this.isEnergyLesson
          ? 4
          : this.view.mission.phaseEndsMs.length === 2
            ? 7
            : 12;
    return (g.programs[this.crew] ?? []).slice(0, limit);
  }

  slotEditable(slot: { turn: number; cards: CardView[] }): boolean {
    const v = this.view;
    const g = v?.game;
    if (!v || !g) return false;
    return (
      (!v.tutorial?.timing ||
        v.tutorial.scenario === "deadline" ||
        !!v.tutorial.clockStarted) &&
      (!this.isFirstShot || slot.turn === 2 || slot.turn === 3) &&
      (!this.host?.tutorial || v.tutorial?.nativeStep === 1) &&
      this.isPlanning &&
      this.canOwn &&
      (g.solo || this.crew < v.players.length || !slot.cards.length) &&
      !this.ownPlayer.finishedPlanning &&
      phaseForTurn(slot.turn) >= this.ownPhase
    );
  }

  get editableTurns(): number[] {
    return this.visibleSlots
      .filter((s) => this.slotEditable(s))
      .map((s) => s.turn);
  }

  get insertionTurn(): number | null {
    void this.cursorTick;
    const turns = this.editableTurns;
    if (!turns.length) return null;
    return this.cursor.sync(`${this.crew}/${this.ownPhase}`, turns);
  }

  get eraseTurn(): number | null {
    void this.cursorTick;
    const g = this.view?.game;
    if (!g) return null;
    return this.cursor.eraseTurn(g.programs[this.crew]);
  }

  get plannedStations(): (Station | null)[] {
    const g = this.view?.game;
    if (!this.isPlanning || !g) return [];
    return plannedRoute(
      g.programs[this.crew] ?? [],
      g.ship.crew[this.crew]?.station,
    );
  }

  get handCards(): CardView[] {
    const g = this.view?.game;
    if (!g) return [];
    return [
      ...(g.hand ?? []),
      ...(g.androidCards ?? []).filter((c) => c.owner === this.crew),
    ];
  }

  get groupedHand(): CardView[] {
    return groupHandCards(this.handCards, {
      energyLesson: this.isEnergyLesson,
      teachingActions: this.teachingActions,
      handFilter: this.handFilter,
    });
  }

  get fullGroupedHandCount(): number {
    return groupHandCards(this.handCards, {
      energyLesson: this.isEnergyLesson,
      teachingActions: this.teachingActions,
      handFilter: "all",
    }).length;
  }

  get cardHelp(): string {
    return cardHelpText(this.selected, this.handCards, this.locale);
  }

  get statusTitle(): string {
    const v = this.view;
    if (!v) return "Space Alert";
    const res = v.game?.resolution;
    return (
      {
        presence: this.t("app.crew_report_in"),
        countdown: this.t("app.stand_by_for_launch"),
        programming: v.tutorial
          ? lessonCopy(v.tutorial.id, this.locale).title
          : missionTitle(v.mission.title, this.locale),
        resolution: res?.outcome
          ? res.outcome.survived
            ? this.t("app.back_to_base")
            : this.t("app.ship_lost")
          : this.t("app.mission_resolution"),
        cancelled: this.t("app.launch_cancelled"),
      }[v.stage] ?? "Space Alert"
    );
  }

  get focusSystems(): Set<string> {
    if (!this.host?.tutorial || !this.view?.tutorial) return new Set();
    return new Set(LESSON_FOCUS[this.view.tutorial.id] ?? []);
  }

  get clockDisplay(): {
    hidden: boolean;
    text: string;
    caption: string;
    practiceText: string;
  } {
    const v = this.view;
    if (!v)
      return { hidden: false, text: "02:00", caption: "", practiceText: "" };
    const paused = !!v.tutorial && !v.tutorial.clockRunning;
    const elapsed = Math.max(0, this.nowTick - this.receivedAt);
    const now = v.serverNow + (paused ? 0 : elapsed);
    const phaseCount = v.mission?.phaseEndsMs?.length ?? 0;
    const phaseEnd =
      v.stage === "programming" && phaseCount
        ? v.missionStartAt +
          (v.mission.phaseEndsMs[Math.min(v.phase - 1, phaseCount - 1)] ??
            v.mission.phaseEndsMs.at(-1) ??
            0)
        : null;
    const missionEnd =
      v.stage === "programming" && phaseCount
        ? v.missionStartAt + (v.mission.phaseEndsMs.at(-1) ?? 0)
        : null;
    const end =
      v.stage === "presence"
        ? v.players[this.seat]?.readyUntil
        : v.stage === "countdown"
          ? v.missionStartAt
          : v.stage === "programming"
            ? phaseEnd
            : now;
    const untimedPlanning = v.stage === "programming" && !!v.untimed;
    const hidden = ["resolution", "cancelled"].includes(v.stage);
    const text = hidden
      ? ""
      : untimedPlanning
        ? this.t("app.untimed_badge")
        : paused
          ? this.t("app.paused_afa0b8")
          : v.stage === "presence" && !v.players[this.seat]?.ready
            ? this.t("app.waiting_bade46")
            : duration((end ?? now) - now);
    const caption = v.tutorial
      ? ""
      : untimedPlanning
        ? this.t("app.phase_progress", { phase: v.phase, total: phaseCount })
        : v.stage === "programming"
          ? v.phase < phaseCount
            ? this.t("app.phase_locks_total", {
                phase: v.phase,
                total: duration((missionEnd ?? now) - now),
              })
            : this.t("app.until_jump")
          : v.stage === "presence" && v.players[this.seat]?.ready
            ? this.t("app.ready_for")
            : "";
    const practiceText = v.tutorial
      ? practiceClockText(v, this.locale, elapsed)
      : "";
    return { hidden, text, caption, practiceText };
  }

  get journalTimeline(): {
    mode: "resolution" | "planning";
    groups: {
      key: string;
      label: string;
      turn: number | null;
      isJump: boolean;
      items: {
        id: string;
        icon: string;
        badge: string;
        tone: string;
        crew: number | null;
        time: string;
        text: string;
      }[];
    }[];
  } {
    const v = this.view;
    if (!v) return { mode: "planning", groups: [] };
    const res = v.game?.resolution;
    if (res) {
      const f = this.displayedFrame;
      const threats = res.frames.at(-1)?.threats ?? v.game?.threats ?? [];
      const iconAndTone = (e: (typeof res.log)[number]): [string, string] => {
        switch (e.type) {
          case "move":
            return [e.from && e.to && e.from.split("-")[0] === e.to.split("-")[0] ? "lift" : "move", "move"];
          case "fire":
            return [e.station === "white-lower" ? "pulse" : "A", "fire"];
          case "energy":
            return [e.system === "shield" ? "shield" : "B", "energy"];
          case "computer":
            return ["computer", "system"];
          case "rocket-launched":
            return ["rocket", "fire"];
          case "rocket-missed":
            return ["rocket", "fail"];
          case "launch-interceptors":
            return ["interceptor", "system"];
          case "bots-activated":
          case "bots-reactivated":
          case "battlebots-hit":
            return ["bots", "system"];
          case "repair":
          case "hull-repaired":
            return ["wrench", "good"];
          case "specialization":
            return ["star", "special"];
          case "threat-appears":
          case "threat-called":
            return ["warning", "threat"];
          case "threat-hit":
          case "cryoshield-broken":
            return ["impact", "hit"];
          case "threat-destroyed":
            return ["check", "good"];
          case "threat-survived":
            return ["escape", "warn"];
          case "threat-action":
            return ["speed", "threat"];
          case "attack":
          case "ship-damage":
          case "ship-destroyed":
            return ["impact", "danger"];
          case "delay":
            return ["clock", "fail"];
          case "ineffective":
          case "computer-missed":
          case "knocked-out":
            return ["warning", "fail"];
          default:
            return ["journal", "neutral"];
        }
      };
      const byTurn = new Map<
        number,
        {
          key: string;
          label: string;
          turn: number;
          isJump: boolean;
          items: {
            id: string;
            icon: string;
            badge: string;
            tone: string;
            crew: number | null;
            time: string;
            text: string;
          }[];
        }
      >();
      const visible = res.log.filter((_, i) => !f || i < f.logEnd);
      for (let i = 0; i < visible.length; i++) {
        const e = visible[i];
        const isJump = e.turn > res.lastTurn;
        let group = byTurn.get(e.turn);
        if (!group) {
          group = {
            key: `t-${e.turn}`,
            label: isJump
              ? this.t("app.jump")
              : this.t("app.turn_number", { turn: e.turn }),
            turn: e.turn,
            isJump,
            items: [],
          };
          byTurn.set(e.turn, group);
        }
        let [icon, tone] = iconAndTone(e);
        let badge = "";
        if (e.type === "threat-action") {
          const found = threats.find((th) => th.instance === e.threat);
          const effects =
            found?.effects?.[e.mark ?? ""] ??
            found?.card?.effects?.[e.mark ?? ""] ??
            [];
          const appearance = checkpointAppearance(found, effects);
          if (appearance?.icon) icon = appearance.icon;
          if (appearance?.value !== undefined && appearance.value !== "") {
            badge = String(appearance.value);
          }
        }
        // Strip the redundant "Crew N · " prefix when rendering a structured crew badge.
        const raw = eventDescription(e, this.locale, threats);
        const crewPrefixes =
          e.crew !== undefined
            ? [
                `${this.t("app.crew_number", { number: e.crew + 1 })} · `,
                `${this.t("app.crew_49685c")} ${e.crew + 1} · `,
              ]
            : [];
        const prefix = crewPrefixes.find((candidate) => raw.startsWith(candidate));
        const text = prefix ? raw.slice(prefix.length) : raw;
        group.items.push({
          id: `${e.id ?? i}`,
          icon,
          badge,
          tone,
          crew: e.crew ?? null,
          time: "",
          text,
        });
      }
      return { mode: "resolution", groups: [...byTurn.values()] };
    }
    const items = v.log
      .filter((x) => x.type === "announcement" && x.event)
      .map((entry, i) => {
        const ev = entry.event!;
        const icon =
          ev.type === "threat"
            ? "warning"
            : ev.type === "communications-down"
              ? "muted"
              : ev.type === "communications-restored"
                ? "comms"
                : ev.type === "incoming-data"
                  ? "cards"
                  : ev.type === "data-transfer"
                    ? "combine"
                    : ev.type === "phase-warning"
                      ? "clock"
                      : "lock";
        const tone =
          ev.type === "threat"
            ? "threat"
            : ev.type === "communications-down"
              ? "danger"
              : ev.type === "phase-warning"
                ? "warn"
                : ev.type === "incoming-data" || ev.type === "data-transfer"
                  ? "system"
                  : "neutral";
        return {
          id: `ann-${i}`,
          icon,
          badge: "",
          tone,
          crew: null,
          time: duration(entry.at - v.missionStartAt),
          text: announcementText(ev, this.locale),
        };
      });
    return {
      mode: "planning",
      groups: items.length
        ? [{ key: "plan", label: missionTitle(v.mission.title, this.locale), turn: null, isJump: false, items }]
        : [],
    };
  }

  jumpToTurn(turn: number) {
    const res = this.view?.game?.resolution;
    if (!res) return;
    const idx = res.frames.findIndex((f) => f.turn === turn);
    if (idx >= 0) {
      this.closeDialog();
      this.scrubReplay(idx);
    }
  }

  private async triggerFrameTransition(
    next: ViewSnapshot,
    nextReplayFrame: number | null,
  ) {
    const res = next.game?.resolution;
    const nextIdx =
      next.stage === "resolution" && res
        ? (nextReplayFrame ?? res.frames.length - 1)
        : -1;
    const nextFrameKey =
      nextIdx >= 0
        ? `${next.mission?.id ?? ""}/${next.missionStartAt ?? ""}/${nextIdx}`
        : null;
    const changed = nextFrameKey !== this.renderedFrameKey;
    if (changed) this.effects?.beforeRender();
    this.view = next;
    this.replayFrame = nextReplayFrame;
    await tick();
    if (changed) {
      this.renderedFrameKey = nextFrameKey;
      if (res && nextIdx >= 0) {
        this.effects?.afterRender(res, nextIdx, next.game?.programs ?? null);
      }
    }
    if (this.host?.onDisplayedResolutionFrames) {
      const count =
        res && nextIdx >= 0 ? Math.min(res.frames.length, nextIdx + 1) : 0;
      this.host.onDisplayedResolutionFrames(
        res ? res.frames.slice(0, count) : [],
      );
    }
  }

  async setReplayFrame(index: number | null) {
    if (!this.view) return;
    await this.triggerFrameTransition(this.view, index);
  }

  async applyView(next: ViewSnapshot) {
    let nextReplay = this.replayFrame;
    if (
      !next.game?.resolution ||
      (nextReplay !== null &&
        nextReplay >= next.game.resolution.frames.length)
    ) {
      this.replay.pause();
      this.replayPlaying = false;
      this.effects?.reset();
      this.renderedFrameKey = null;
      nextReplay = null;
    }
    if (!this.host && !next.players[this.seat]) this.seat = 0;
    if (this.crew >= next.crewSize) this.crew = this.seat;
    this.receivedAt = performance.now();

    // Alerts & live transitions
    const announcements = next.log.filter((x) => x.type === "announcement");
    const sessionKey = `${next.mission?.id ?? ""}/${next.missionStartAt ?? ""}/${next.tutorial?.id ?? ""}`;
    const currentThreatCount = next.game?.threats?.length ?? 0;
    if (this.alertSession !== sessionKey) {
      this.alertSession = sessionKey;
      this.knownStage = next.stage;
      this.knownThreats = currentThreatCount;
      this.knownPhase = next.phase ?? 0;
      this.knownAnnouncements = announcements.length;
      this.recentThreats = new Set();
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.activeToast = null;
      this.announcer?.stop();
      if (!this.host?.tutorial && next.stage === "programming") {
        this.announcer?.preload();
      }
    } else if (!this.host?.tutorial && next.stage === "programming") {
      const enteringProgramming = this.knownStage !== "programming";
      if (enteringProgramming) {
        this.announcer?.preload();
      }
      const newAnnouncements =
        announcements.length > this.knownAnnouncements
          ? announcements
              .slice(Math.max(this.knownAnnouncements, announcements.length - 2))
              .map((a) => a.event)
              .filter((e): e is NonNullable<typeof e> => Boolean(e))
          : [];
      let spoken = false;
      for (const ev of newAnnouncements) {
        if (this.announcer?.announce(ev)) spoken = true;
      }
      if (currentThreatCount > this.knownThreats) {
        if (!spoken) this.cue("alert");
        const added = new Set(this.recentThreats);
        for (let i = this.knownThreats; i < currentThreatCount; i++) {
          const inst = next.game?.threats[i]?.instance;
          if (inst !== undefined) added.add(String(inst));
        }
        this.recentThreats = added;
        if (this.recentThreatTimer) clearTimeout(this.recentThreatTimer);
        this.recentThreatTimer = setTimeout(() => {
          this.recentThreats = new Set();
        }, 4000);
      }
      if ((next.phase ?? 0) > this.knownPhase && !spoken) this.cue("lock");
      if (announcements.length > this.knownAnnouncements) {
        const latestEvent = announcements.at(-1)?.event;
        if (
          latestEvent &&
          !(latestEvent.type === "phase-start" && latestEvent.phase === 1)
        ) {
          if (!spoken) {
            if (latestEvent.type === "phase-warning") this.cue("alert");
            else if (
              latestEvent.type === "incoming-data" ||
              latestEvent.type === "data-transfer"
            )
              this.cue("place");
            else if (latestEvent.type === "communications-down")
              this.cue("fail");
            else if (latestEvent.type === "communications-restored")
              this.cue("system-ok");
          }
          this.showToast(latestEvent);
        }
      }
      this.knownThreats = currentThreatCount;
      this.knownPhase = next.phase ?? 0;
      this.knownAnnouncements = announcements.length;
    } else {
      if (
        !this.host?.tutorial &&
        this.knownStage === "programming" &&
        next.stage === "resolution"
      ) {
        const spokenEnd = this.announcer?.announce({ type: "mission-complete" });
        if (
          this.seat === 0 &&
          !next.game?.resolution?.outcome &&
          nextReplay === null
        ) {
          this.autoMode = "all";
          this.nextAutoAt = performance.now() + 420;
          if (!spokenEnd) this.cue("start");
        }
      } else if (next.stage !== "programming" && next.stage !== "resolution") {
        this.announcer?.stop();
      }
      this.knownThreats = currentThreatCount;
      this.knownPhase = next.phase ?? 0;
      this.knownAnnouncements = announcements.length;
      if (next.stage !== "programming") {
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.activeToast = null;
      }
    }
    this.knownStage = next.stage;
    this.tickCountdownAudio();

    await this.triggerFrameTransition(next, nextReplay);
  }

  private tickCountdownAudio() {
    const v = this.view;
    if (!v || v.stage !== "countdown" || !v.missionStartAt) {
      this.lastCountdownSecond = null;
      return;
    }
    const now = v.serverNow + Math.max(0, this.nowTick - this.receivedAt);
    const remaining = Math.ceil((v.missionStartAt - now) / 1000);
    if (remaining <= 0) return;
    if (remaining !== this.lastCountdownSecond) {
      this.lastCountdownSecond = remaining;
      if (!this.doc?.hidden) {
        this.cue(remaining <= 3 ? "countdown-final" : "countdown");
      }
    }
  }

  private showToast(ev: NonNullable<AnnouncementLogEntry["event"]>) {
    const type = ev.type;
    const iconName =
      type === "threat"
        ? "warning"
        : type === "communications-down"
          ? "muted"
          : type === "communications-restored"
            ? "comms"
            : type === "incoming-data"
              ? "cards"
              : type === "data-transfer"
                ? "combine"
                : type === "phase-warning"
                  ? "clock"
                  : "lock";
    const tone =
      type === "threat"
        ? "threat"
        : type === "communications-down"
          ? "comms-down"
          : type === "communications-restored"
            ? "comms-up"
            : type === "incoming-data" || type === "data-transfer"
              ? "data"
              : type === "phase-warning"
                ? "warning"
                : "phase";
    const zone =
      type === "threat"
        ? ev.position === "internal"
          ? "gold"
          : (ev.zone ?? "red")
        : null;
    const sticky = type === "communications-down";
    this.activeToast = {
      iconName,
      tone,
      zone,
      text: announcementText(ev, this.locale),
      sticky,
      seq: Date.now(),
    };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (!sticky) {
      this.toastTimer = setTimeout(() => {
        this.activeToast = null;
      }, type === "threat" ? 5500 : 4500);
    }
  }

  dismissToast() {
    if (this.activeToast && !this.activeToast.sticky) {
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.activeToast = null;
    }
  }

  async command(type: string, extra: Record<string, unknown> = {}, target = this.seat) {
    if (this.replayFrame !== null || !this.view) return;
    if (this.host) {
      if (target !== this.seat || this.seat < 0)
        throw Error("Only your own seat can send commands");
      const result = await this.host.command({
        type,
        sequence: this.view.nextSequence,
        ...extra,
      });
      if (type === "program") this.cue("place");
      if (type === "remove") this.cue("remove");
      return result;
    }
    const s =
      target === this.seat
        ? this.view
        : await fetch(`/api/state?seat=${target}`).then((r) => r.json());
    const result = await fetch(`/api/command?seat=${target}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, sequence: s.nextSequence, ...extra }),
    }).then((r) => r.json());
    if (target === this.seat && result.view) await this.applyView(result.view);
    if (!result.accepted) throw Error(result.error);
    if (type === "program") this.cue("place");
    if (type === "remove") this.cue("remove");
  }

  async perform(fn: () => Promise<unknown>) {
    this.pending = true;
    this.error = "";
    try {
      await fn();
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.pending = false;
    }
  }

  async localPost(path: string, body: Record<string, unknown> = {}) {
    if (this.host?.tutorialPost) return this.host.tutorialPost(path, body);
    const res = await fetch(`${path}?seat=${this.seat}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || `HTTP ${res.status}`);
    await this.applyView(data);
  }

  async refresh() {
    if (this.host || this.pending) return;
    try {
      const next = await fetch(`/api/state?seat=${this.seat}`).then((r) =>
        r.json(),
      );
      await this.applyView(next);
      this.connection = "";
    } catch {
      this.connection = this.t("app.reconnecting");
    }
  }

  async placeCard(turn: number, cards: CardSelection[]) {
    if (!this.view?.game) return;
    const owner = this.crew;
    const phase = this.ownPhase;
    const editable = this.editableTurns;
    const slot = this.view.game.programs[owner][turn - 1];
    this.cursor.sync(`${owner}/${phase}`, editable);
    this.cursor.select(turn);
    this.cursorTick++;
    await this.perform(() =>
      this.command("program", {
        crew: owner,
        turn,
        slotVersion: slot.revision,
        cards,
      }),
    );
    this.selected = [];
    this.combine = false;
    this.cursor.sync(`${owner}/${phase}`, editable);
    this.cursor.advance(turn);
    this.cursorTick++;
  }

  selectCrew(index: number) {
    this.crew = index;
    this.selected = [];
    this.combine = false;
    this.previewTurn = null;
    this.cue("select");
  }

  clickSlot(turn: number) {
    const g = this.view?.game;
    if (!g) return;
    const slot = g.programs[this.crew]?.[turn - 1];
    if (!slot || !this.slotEditable(slot)) return;
    if (this.selected.length) {
      void this.placeCard(turn, this.selected);
      return;
    }
    this.cursor.sync(`${this.crew}/${this.ownPhase}`, this.editableTurns);
    this.cursor.select(turn);
    this.cursorTick++;
    this.cue("select");
  }

  clickCardSide(cardId: string, side: number) {
    if (!this.isPlanning || !this.canOwn) return;
    if (this.combine) {
      const existing = this.selected.findIndex((s) => s.id === cardId);
      if (existing >= 0) {
        this.selected = this.selected.filter((_, i) => i !== existing);
      } else if (this.selected.length < 2) {
        this.selected = [...this.selected, { id: cardId, side }];
      }
      if (this.selected.length === 2 && this.insertionTurn !== null) {
        void this.placeCard(this.insertionTurn, this.selected);
      }
      return;
    }
    if (this.insertionTurn !== null) {
      void this.placeCard(this.insertionTurn, [{ id: cardId, side }]);
    } else {
      this.selected = [{ id: cardId, side }];
    }
  }

  waitCurrentTurn() {
    const turn = this.insertionTurn;
    if (turn === null || !this.view?.game) return;
    const slot = this.view.game.programs[this.crew]?.[turn - 1];
    const editable = this.editableTurns;
    if (slot?.cards.length) {
      void this.perform(async () => {
        await this.command("remove", {
          crew: this.crew,
          turn,
          slotVersion: slot.revision,
        });
        this.cursor.sync(`${this.crew}/${this.ownPhase}`, editable);
        this.cursor.advance(turn);
        this.cursorTick++;
      });
    } else {
      this.cursor.sync(`${this.crew}/${this.ownPhase}`, editable);
      this.cursor.advance(turn);
      this.cursorTick++;
      this.cue("wait");
    }
  }

  eraseCurrentTurn() {
    const turn = this.eraseTurn;
    if (turn === null || !this.view?.game) return;
    const slot = this.view.game.programs[this.crew]?.[turn - 1];
    if (!slot?.cards.length) return;
    const editable = this.editableTurns;
    void this.perform(async () => {
      await this.command("remove", {
        crew: this.crew,
        turn,
        slotVersion: slot.revision,
      });
      this.cursor.sync(`${this.crew}/${this.ownPhase}`, editable);
      this.cursor.select(turn);
      this.cursorTick++;
    });
  }

  runResolutionControl(cmd: "resolve" | "resolve-turn" | "resolve-all") {
    if (cmd === "resolve") {
      this.autoMode = null;
      void this.perform(() => this.command("resolve"));
    } else if (cmd === "resolve-turn") {
      if (this.autoMode === "turn") {
        this.autoMode = null;
      } else {
        this.autoMode = "turn";
        this.nextAutoAt = 0;
        void this.perform(() => this.command("resolve"));
      }
    } else if (cmd === "resolve-all") {
      if (this.autoMode === "all") {
        this.autoMode = null;
      } else {
        this.autoMode = "all";
        this.nextAutoAt = 0;
      }
    }
  }

  toggleReplayPlay() {
    if (this.replay.playing) {
      this.replay.pause();
      this.replayPlaying = false;
    } else {
      const max = (this.view?.game?.resolution?.frames.length ?? 1) - 1;
      if (this.replayFrame === null || this.replayFrame >= max) {
        void this.setReplayFrame(0).then(() => {
          this.replay.play();
          this.replayPlaying = this.replay.playing;
        });
      } else {
        this.replay.play();
        this.replayPlaying = this.replay.playing;
      }
    }
  }

  scrubReplay(frameIndex: number) {
    this.replay.pause();
    this.replayPlaying = false;
    const max = (this.view?.game?.resolution?.frames.length ?? 1) - 1;
    void this.setReplayFrame(frameIndex >= max ? null : frameIndex);
  }

  backToLive() {
    this.replay.pause();
    this.replayPlaying = false;
    void this.setReplayFrame(null);
  }

  openPanel(panel: string, title: string) {
    this.inspectTarget = null;
    this.activePanel = panel;
    this.dialogTitle = title;
  }

  openInspect(target: InspectTarget, title: string) {
    this.inspectTarget = target;
    this.activePanel = "inspection";
    this.dialogTitle = title;
  }

  closeDialog() {
    this.activePanel = null;
    this.inspectTarget = null;
  }

  setPlayer(index: number | null | undefined) {
    const nextSeat = index ?? -1;
    if (this.seat === nextSeat) return;
    this.seat = nextSeat;
    this.crew = Math.max(0, this.seat);
    this.cursor.reset();
    this.cursorTick++;
    this.previewTurn = null;
    this.selected = [];
  }

  setAvatars(next: string[]) {
    this.avatars = Array.isArray(next) ? next : [];
  }

  openPlatformChat() {
    this.host?.openChat?.();
  }

  setPreferences(prefs: Preferences) {
    this.appearance = prefs.bgs ?? {};
    if (prefs.analysis !== undefined) {
      this.isAnalysis = prefs.analysis === true;
    }
    if (prefs.platformChat !== undefined) {
      this.platformChat = !!prefs.platformChat;
    }
    if (prefs.sound !== undefined) {
      this.sound = !!prefs.sound;
      this.audio?.enable(this.sound);
      this.announcer?.enable(this.sound);
    }
    if (prefs.locale) return this.language.set(prefs.locale);
  }

  resetTutorial() {
    this.previewTurn = null;
    this.cursor.reset();
    this.cursorTick++;
    this.error = "";
    this.basicsPicked = false;
    this.basicsStarted = false;
    this.selected = [];
    this.autoMode = null;
    this.replay.pause();
    this.replayPlaying = false;
    this.effects?.reset();
    this.renderedFrameKey = null;
    this.replayFrame = null;
  }

  isAnimating(): boolean {
    return (this.effects?.busy() ?? false) || this.replayFrame !== null;
  }

  private handlePlanningKey = (event: KeyboardEvent) => {
    if (
      this.activePanel ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (event.shiftKey && event.key !== "W")
    )
      return;
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        "input, textarea, select, [contenteditable]:not([contenteditable=false]), dialog",
      )
    )
      return;
    if (this.rootEl?.querySelector("dialog[open]")) return;
    if (event.key === "Enter") {
      const scope = this.rootEl?.parentElement ?? this.rootEl;
      const run =
        scope?.querySelector<HTMLButtonElement>("#basics-run") ??
        scope?.querySelector<HTMLButtonElement>('[data-guide="run"]') ??
        scope?.querySelector<HTMLButtonElement>('[data-guide="timeout"]');
      if (!run || !run.getClientRects().length) return;
      event.preventDefault();
      if (!run.disabled && !this.pending && !event.repeat) run.click();
      return;
    }
    if (!this.isPlanning || !this.canOwn) return;
    const turns = this.editableTurns;
    if (!turns.length) return;
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Backspace",
        "Delete",
        "w",
        "W",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    if (this.pending || event.repeat) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      const idx = turns.indexOf(this.insertionTurn ?? turns[0]);
      if (idx > 0) {
        this.cursor.sync(`${this.crew}/${this.ownPhase}`, turns);
        this.cursor.select(turns[idx - 1]);
        this.cursorTick++;
        this.cue("select");
      }
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      const idx = turns.indexOf(this.insertionTurn ?? turns[0]);
      if (idx >= 0 && idx < turns.length - 1) {
        this.cursor.sync(`${this.crew}/${this.ownPhase}`, turns);
        this.cursor.select(turns[idx + 1]);
        this.cursorTick++;
        this.cue("select");
      }
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      this.eraseCurrentTurn();
      return;
    }
    if (event.key === "w" || event.key === "W") {
      this.waitCurrentTurn();
      return;
    }
  };

  destroy() {
    this.autoMode = null;
    if (this.recentThreatTimer) clearTimeout(this.recentThreatTimer);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.replay.pause();
    this.effects?.destroy();
    this.audio?.destroy();
    this.announcer?.destroy();
    this.language.destroy();
    for (const id of this.intervals) clearInterval(id);
    this.intervals = [];
  }
}

export function createConsoleStore(host: ConsoleHost | null): ConsoleStore {
  return new ConsoleStore(host);
}

export { specialName };
