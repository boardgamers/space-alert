import { translate, loadLocale } from "../preview/i18n.js";
import {
  createLessonTutorial,
  completedTurns,
} from "../src/tutorial-controller.js";
import { LESSONS } from "../src/tutorials.js";
import { snapshot } from "../src/view.js";
import { mountConsole } from "../viewer/mount.ts";
import { pictogram } from "../preview/icons.js";
import { tutorialTextHtml } from "../preview/tutorial-text.js";
import { tutorialMissionHeader, updateTutorialMissionProgress } from "../preview/tutorial-header.js";
import { energyDiscovery, ENERGY_DEMOS } from "../preview/tutorial-energy.js";
import { battlebotsDiscovery, BATTLEBOTS_DEMOS } from "../preview/tutorial-battlebots.js";
import { specializationDiscovery, SPECIALIZATION_DEMOS } from "../preview/tutorial-specializations.js";
import { systemsDiscovery, SYSTEMS_DEMOS } from "../preview/tutorial-systems.js";
import { duration } from "../preview/clock.js";
import { createSoundDesign } from "../preview/sound.js";
import css from "../preview/style.css";

export async function mountLesson(
  target,
  {
    chapter = "basics",
    locale = "en",
    onProgress,
    nextChapter,
    standalone = false,
  } = {},
) {
  locale = await loadLocale(locale);
  const t = (key, params) => translate(locale, key, params);
  const index = LESSONS.findIndex((l) => l.id === chapter);
  if (index < 0) throw Error("Unknown tutorial chapter");
  const sound = createSoundDesign();
  let soundOn = true,
    disposed = false,
    lastStep = -1,
    lastTurn = 0,
    lastTick = performance.now();
  let energyDemo = 0; // Local presentation only; never a controller checkpoint.
  let battlebotsDemo = 0;
  let specializationDemo = 0;
  let systemsDemo = 0;
  let playing = false,
    previousStage,
    previousPhase,
    previousThreats,
    playbackBusy = false;
  const shotExerciseEnded = (s) =>
    ["first-shot", "specializations"].includes(chapter) &&
    s.state.tutorial.stopAtTarget &&
    s.state.game.resolution?.turn >= 3 &&
    ["threats", "computer", "appear"].includes(s.state.game.resolution.step);
  const canPlay = (s) =>
    !shotExerciseEnded(s) &&
    !(chapter === 'energy' && completedTurns(s.state) >= 4) &&
    s.state.stage === "resolution" &&
    !s.completed &&
    !s.state.game.resolution?.outcome &&
    !(chapter === "basics" && completedTurns(s.state) >= 3);
  let storage;
  try {
    storage = window.localStorage;
    soundOn = storage.getItem("space-alert:tutorial-sound") !== "off";
  } catch {}
  // Unlock audio on the first real interaction, respecting browser autoplay rules.
  const unlockSound = () => sound.enable(soundOn);
  target.ownerDocument.addEventListener("pointerdown", unlockSound, true);
  target.ownerDocument.addEventListener("keydown", unlockSound, true);
  const tutorial = await createLessonTutorial(chapter, {
    locale,
    storage,
    onProgress,
    // Keep the closed action tokens until the native guide renders them safely.
    formatText: (text) => text,
  });
  const style = document.createElement("style");
  style.textContent = css;
  target.replaceChildren(style);
  target.classList.add("native-tutorial");
  target.dataset.chapter = chapter;
  const guide = document.createElement("section");
  guide.className = "native-guide";
  const programControls = document.createElement("div");
  programControls.className = "lesson-program-controls";
  const goChapter = (id) => {
    if (standalone)
      location.assign(
        `/learn?chapter=${encodeURIComponent(id)}&locale=${encodeURIComponent(locale)}`,
      );
  };
  const play = async (move) => {
    if (!(await tutorial.play(move)))
      throw Error(tutorial.snapshot.error || t("tutorial.action_unavailable"));
  };
  async function tick() {
    const now = performance.now();
    const ms = Math.floor(now - lastTick);
    lastTick = now;
    if (
      tutorial.snapshot.state.tutorial.clockRunning &&
      tutorial.snapshot.state.stage === "programming"
    )
      await play({ type: "practice-tick", ms });
  }
  let displayedFrames = [], displayedLastTurn = 12;
  const ui = mountConsole(target, {
    onDisplayedResolutionFrames(frames) {
      displayedLastTurn = tutorial.snapshot.state.game.resolution?.lastTurn ?? 12;
      displayedFrames = frames;
      updateTutorialMissionProgress(guide, frames, locale, displayedLastTurn);
    },
    tutorial: true,
    missions: [],
    locale,
    command: play,
    openLesson: goChapter,
    async tutorialPost(path, body) {
      if (path === "/api/lesson-clock") {
        await tick();
        await play({ type: "practice-clock", running: body.running });
        lastTick = performance.now();
      } else if (path === "/api/lesson-deadline") {
        await play({ type: "practice-deadline" });
        lastTick = performance.now();
      } else if (path === "/api/lesson-next")
        await play({
          type: chapter === "basics" ? "practice-run" : "practice-phase",
        });
      else throw Error("Unsupported tutorial action");
    },
    cue: (kind, pan) => sound.cue(kind, pan),
  });
  const mountGuide = () => {
    const main = target.querySelector("main");
    if (main) main.prepend(guide);
    else target.querySelector("#basics-guide")?.before(guide);
  };
  mountGuide();
  ui.setPreferences({ locale });
  ui.setPlayer(0);
  const escape = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const stageFor = (s) =>
    chapter === "planning-phases"
      ? s.step === 2
        ? 1
        : s.step === 3
          ? 2
          : s.step
      : chapter === "basics" && s.step >= 4
        ? Math.min(s.step - 3, 2)
        : Math.min(s.step, 2);
  const basicsNavStage = (s) =>
    s.step <= 1 ? s.step : s.step <= 3 ? 2 : s.step === 4 ? 3 : 4;
  const basicsNavSteps = [0, 1, 2, 4, 5];
  const label =
    chapter === "planning-phases"
      ? [
          t("tutorial.discover"),
          t("phases.first"),
          t("phases.second"),
          t("tutorial.execute"),
        ]
      : chapter === "basics"
        ? [
            t("tutorial.discover"),
            t("basics.step_plan_route"),
            t("basics.step_watch_turns"),
            t("basics.step_deadline"),
            t("basics.step_empty_turns"),
          ]
        : [t("tutorial.discover"), t("basics.plan"), t("tutorial.execute")];
  const transport = (action, icon, title, disabled = false) =>
    `<button data-guide="${action}" class="quiet icon-button" title="${title}" aria-label="${title}" ${disabled ? "disabled" : ""}>${pictogram(icon)}</button>`;
  function renderGuide(s) {
    // Keep tutorial action controls in the unified toolbar beside edit tools.
    const toolbar = target.querySelector(".program-toolbar");
    if (toolbar) toolbar.append(programControls);
    else target.querySelector("#hand")?.after(programControls);
    if (!guide.isConnected) mountGuide();
    if (standalone) document.title = `Space Alert · ${s.title}`;
    const planned = s.state.game.programs[0].some(
      (slot) => slot?.cards?.length,
    );
    const readyToFire =
      chapter === "first-shot" &&
      [1, 2].every((i) => s.state.game.programs[0][i]?.cards?.length);
    const stage =
      chapter === "planning-phases"
        ? Math.min(s.step, 3)
        : chapter === "basics"
          ? basicsNavStage(s)
          : stageFor(s);
    const phaseLesson = chapter === "planning-phases";
    const missed =
      LESSONS[index].basics &&
      s.step === 2 &&
      completedTurns(s.state) >= 3 &&
      !s.completed;
    programControls.innerHTML = `${canPlay(s) ? transport("playback", playing ? "pause" : "right", playing ? t("basics.pause") : t("tutorial.play_program")) : ""}${!LESSONS[index].basics && s.step === 1 ? `<button data-guide="run" class="primary icon-label lesson-run" aria-keyshortcuts="Enter" title="${t("basics.run_program")} · ↵" ${(chapter === "first-shot" ? !readyToFire : !planned) || s.busy ? "disabled" : ""}>${pictogram("check")}<span>${t("basics.run_program")}</span><kbd aria-hidden="true">↵</kbd></button>` : ""}`;
    if (phaseLesson && s.state.stage === "programming" && s.step > 0) {
      const ready =
        s.state.game.programs[0][(s.state.phase === 1 ? 1 : 4) - 1]?.cards
          ?.length;
      const remainingMs =
        s.state.missionStartAt +
        s.state.mission.phaseEndsMs[s.state.phase - 1] -
        s.state.observedAt;
      const phaseTime = duration(remainingMs);
      const ending = s.state.phase === 1 && remainingMs <= 5000;
      const canSkip =
        s.state.phase === 1 &&
        !!ready &&
        !!s.state.game.threats.length &&
        !ending &&
        !s.busy;
      const clockNotStarted = !s.state.tutorial.clockStarted;
      const clockBtn = clockNotStarted
        ? `<button data-guide="phase-clock" type="button" class="primary lesson-focus icon-label" title="${t("basics.start_clock")}" aria-label="${t("basics.start_clock")}">${pictogram("clock")}<span>${t("basics.start_clock")}</span></button>`
        : transport(
            "phase-clock",
            s.state.tutorial.clockRunning ? "pause" : "clock",
            t(s.state.tutorial.clockRunning ? "basics.pause" : "basics.start_clock"),
          );
      const skipBtn = `<button data-guide="phase-deadline" type="button" class="${canSkip ? "primary lesson-focus" : "quiet"}${ending ? " phase-skipped" : ""} icon-label" title="${t("phases.skip")}" aria-label="${t("phases.skip")}" aria-pressed="${ending}" ${canSkip ? "" : "disabled"}>${pictogram(ending ? "check" : "forward")}<span>${t(ending ? "timing.last_seconds" : "phases.skip_short")}</span></button>`;
      programControls.innerHTML = `<div class="phase-lesson-controls">${s.state.phase === 1 ? skipBtn : `<button data-guide="run" class="primary icon-label lesson-run" aria-keyshortcuts="Enter" title="${t("phases.execute")} · ↵" ${!ready || s.busy ? "disabled" : ""}>${pictogram("check")}<span>${t("phases.execute")}</span><kbd aria-hidden="true">↵</kbd></button>`}<div class="practice-clock${ending ? " countdown-ending" : ""}${clockNotStarted ? " needs-start" : ""}"><div><strong data-practice-phase>${t("phases.deadline", { phase: s.state.phase, time: phaseTime })}</strong>${ending ? `<small>${t("timing.last_seconds")}</small>` : ""}</div>${clockBtn}</div></div>`;
    }
    const showContinue =
      s.canContinue &&
      (chapter !== "energy" || s.step !== 0 || energyDemo === ENERGY_DEMOS.length - 1) &&
      (chapter !== "battlebots" || s.step !== 0 || battlebotsDemo === BATTLEBOTS_DEMOS.length - 1) &&
      (!SYSTEMS_DEMOS[chapter] || s.step !== 0 || systemsDemo === SYSTEMS_DEMOS[chapter].length - 1) &&
      (chapter !== "specializations" || s.step !== 0 || specializationDemo >= 1);
    const continueButton = showContinue
      ? chapter === "basics"
        ? `<button data-guide="continue" class="primary icon-label" title="${t("basics.start_exercise")}" aria-label="${t("basics.start_exercise")}"><span>${t("basics.start_exercise")}</span>${pictogram("right")}</button>`
        : `<button data-guide="continue" class="primary icon-button" title="${t("tutorial.start")}" aria-label="${t("tutorial.start")}">${pictogram("right")}</button>`
      : "";
    const missedAction = missed
      ? `<button data-guide="previous" class="primary icon-label" ${s.busy ? "disabled" : ""}>${pictogram("left")}<span>${t("basics.edit_route")}</span></button>`
      : "";
    const timeoutAction =
      chapter === "basics" && s.step === 3
        ? `<button data-guide="timeout" class="primary icon-label" aria-keyshortcuts="Enter" title="${t("timing.next_scenario")} · ↵" ${s.busy ? "disabled" : ""}>${pictogram("clock")}<span>${t("timing.next_scenario")}</span><kbd aria-hidden="true">↵</kbd></button>`
        : "";
    guide.innerHTML = `<div class="native-guide-row"><nav class="basics-stages" aria-label="${t("tutorial.steps")}">${label.map((name, i) => `<button data-guide-step="${chapter === "basics" ? basicsNavSteps[i] : i}" class="quiet ${stage === i ? "active" : ""}" ${i > stage || s.busy ? "disabled" : ""} ${stage === i ? 'aria-current="step"' : ""}><span class="step-number">${i + 1}</span><span>${name}</span></button>`).join("")}</nav><div class="native-guide-tools">${standalone ? `<a href="/">${t("tutorial.local_game")}</a>` : ""}${transport("sound", soundOn ? "speaker" : "muted", soundOn ? t("tutorial.mute_sounds") : t("tutorial.enable_sounds"))}</div></div>
      <h1>${escape(s.title)}</h1>${tutorialMissionHeader(chapter, s.step, locale)}${chapter === "energy" && s.step === 0 ? energyDiscovery(energyDemo, locale) : chapter === "battlebots" && s.step === 0 ? battlebotsDiscovery(battlebotsDemo, locale) : SYSTEMS_DEMOS[chapter] && s.step === 0 ? systemsDiscovery(chapter, systemsDemo, locale) : chapter === "specializations" && s.step === 0 ? specializationDiscovery(specializationDemo, locale) : (() => { const copy = missed ? t("tutorial.destination_missed_go_back_and_plan_another_route") : s.text; const lines = String(copy).split(/\n+/).map((l) => l.trim()).filter(Boolean); return lines.length > 1 ? `<ul class="native-guide-list">${lines.map((line) => `<li>${tutorialTextHtml(line, locale)}</li>`).join("")}</ul>` : `<p class="native-guide-text">${tutorialTextHtml(copy, locale)}</p>`; })()}${chapter === "first-shot" && s.step < 2 ? `<p class="lesson-shield-note">${pictogram("shield")}<span>${t("lesson.first-shot.shield")}</span></p>` : ""}
      <div class="native-guide-controls">${transport("restart", "rewind", t("tutorial.restart_exercise"), s.busy)}${missed ? missedAction : transport("previous", "left", t("tutorial.previous_step"), s.step === 0 || s.busy)}${transport("replay", "restart", t("tutorial.replay_step"), s.busy || s.step === 0)}${continueButton}${timeoutAction}${s.completed && (nextChapter || (standalone && LESSONS[index + 1])) ? `<button data-guide="next" class="primary icon-label"><span>${t("tutorial.next_exercise")}</span>${pictogram("right")}</button>` : ""}</div>
      ${s.error ? `<p role="alert">${escape(s.error)}</p>` : ""}`;
    updateTutorialMissionProgress(guide, displayedFrames, locale, displayedLastTurn);
  }
  const unsubscribe = tutorial.subscribe((s) => {
    if (disposed) return;
    if (s.state.stage === "resolution" && previousStage === "programming") {
      playing = true;
      sound.cue("start");
    }
    if (s.state.stage === "programming") {
      if (previousPhase !== undefined && s.state.phase > previousPhase)
        sound.cue("lock");
      else if (
        previousThreats !== undefined &&
        s.state.game.threats.length > previousThreats
      )
        sound.cue("alert");
    }
    previousPhase = s.state.phase;
    previousThreats = s.state.game.threats.length;
    previousStage = s.state.stage;
    if (!canPlay(s)) playing = false;
    if (s.step !== lastStep) {
      // Completing the forward run is guide-only: resetting here discards the
      // penultimate frame (or cancels the final frame's pending jump). Rewinds,
      // restarts and actual chapter-step changes still establish a silent board.
      if (!(s.completed && lastStep >= 0 && s.step > lastStep))
        ui.resetTutorial();

      if (s.completed && lastStep >= 0 && s.step > lastStep &&
          !s.state.game.resolution?.outcome?.survived)
        sound.cue("complete");
      lastStep = s.step;
    }
    const turn = completedTurns(s.state);
    if (turn > lastTurn && lastTurn >= 0 && !s.completed) {
      const action = s.state.game.programs[0][turn - 1]?.cards?.[0];
      const actions = action
        ? s.state.game.cards[action.id]?.sides[action.side]
        : [];
      if (!actions?.length) sound.cue("wait");
    }
    lastTurn = turn;
    const view = snapshot(s.state, 0);
    view.tutorial = {
      ...s.state.tutorial,
      nativeStep: s.completed ? 3 : stageFor(s),
      nativeCheckpoint: s.step,
    };
    view.explorers = [];
    view.careerIds = [];
    target.dataset.tutorialStep = String(
      s.completed || (chapter === "basics" && s.step === 3) ? 3 : stageFor(s),
    );
    target.dataset.tutorialStage = s.state.stage;
    ui.render(view);
    renderGuide(s);
  });
  const onClick = async (event) => {
    const button = event.target.closest("button");
    if (!button || tutorial.snapshot.busy) return;
    if (button.dataset.energyDemo !== undefined) {
      if (chapter !== "energy" || tutorial.snapshot.step !== 0) return;
      const next = Number(button.dataset.energyDemo);
      if (!Number.isInteger(next) || next < 0 || next >= ENERGY_DEMOS.length) return;
      energyDemo = next;
      renderGuide(tutorial.snapshot);
      guide.querySelector(".energy-discovery h2")?.focus();
      return;
    }
    if (button.dataset.battlebotsDemo !== undefined) {
      if (chapter !== "battlebots" || tutorial.snapshot.step !== 0) return;
      const next = Number(button.dataset.battlebotsDemo);
      if (!Number.isInteger(next) || next < 0 || next >= BATTLEBOTS_DEMOS.length) return;
      battlebotsDemo = next;
      renderGuide(tutorial.snapshot);
      guide.querySelector(".battlebots-discovery h2")?.focus();
      return;
    }
    if (button.dataset.systemsDemo !== undefined) {
      const demos = SYSTEMS_DEMOS[chapter];
      if (!demos || tutorial.snapshot.step !== 0) return;
      const next = Number(button.dataset.systemsDemo);
      if (!Number.isInteger(next) || next < 0 || next >= demos.length) return;
      systemsDemo = next;
      renderGuide(tutorial.snapshot);
      guide.querySelector(".systems-discovery h2")?.focus();
      return;
    }
    if (button.dataset.specializationDemo !== undefined) {
      if (chapter !== "specializations" || tutorial.snapshot.step !== 0) return;
      const next = Number(button.dataset.specializationDemo);
      if (!Number.isInteger(next) || next < 0 || next >= SPECIALIZATION_DEMOS.length) return;
      specializationDemo = next;
      renderGuide(tutorial.snapshot);
      guide.querySelector(".specialization-discovery h2")?.focus();
      return;
    }
    const action = button.dataset.guide;
    if (action === "restart") {
      energyDemo = 0;
      battlebotsDemo = 0;
      specializationDemo = 0;
      systemsDemo = 0;
    }
    if (action === "sound") {
      soundOn = !soundOn;
      try {
        storage?.setItem("space-alert:tutorial-sound", soundOn ? "on" : "off");
      } catch {}
      sound.enable(soundOn);
      sound.cue("select");
      renderGuide(tutorial.snapshot);
      return;
    }
    if (action === "phase-deadline") {
      sound.cue("select");
      await play({ type: "practice-phase-deadline" });
      lastTick = performance.now();
      return;
    }
    if (action === "phase-clock") {
      await tick();
      await play({
        type: "practice-clock",
        running: !tutorial.snapshot.state.tutorial.clockRunning,
      });
      lastTick = performance.now();
      return;
    }
    if (action === "timeout") {
      await play({ type: "practice-timeout" });
      lastTick = performance.now();
      return;
    }
    if (action === "phase") {
      await play({ type: "practice-phase" });
      return;
    }
    if (action === "run") {
      await play({ type: "practice-run" });
      return;
    }
    if (action === "playback") {
      playing = !playing;
      renderGuide(tutorial.snapshot);
      return;
    }
    if (!action && button.dataset.guideStep === undefined) return;
    playing = false;
    ui.resetTutorial();
    lastTurn = -1;
    sound.cue("back");
    const goingBackToPlan =
      tutorial.snapshot.state.stage === "resolution" &&
      (action === "previous" || button.dataset.guideStep !== undefined);
    const savedPrograms = goingBackToPlan
      ? tutorial.snapshot.state.game.programs.flatMap((slots, crew) =>
          slots
            .map((slot, i) =>
              slot?.cards?.length
                ? { crew, turn: i + 1, cards: structuredClone(slot.cards) }
                : null,
            )
            .filter(Boolean),
        )
      : [];
    if (button.dataset.guideStep !== undefined) {
      const step = Number(button.dataset.guideStep);
      while (tutorial.snapshot.step > step) await tutorial.previousStep();
    } else if (action === "continue") await tutorial.continue();
    else if (action === "previous") await tutorial.previousStep();
    else if (action === "replay") {
      if (tutorial.snapshot.completed) await tutorial.previousStep();
      else await tutorial.restartStep();
      playing = canPlay(tutorial.snapshot);
      renderGuide(tutorial.snapshot);
    } else if (action === "restart") await tutorial.restart();
    else if (action === "next") {
      if (nextChapter) nextChapter.open();
      else goChapter(LESSONS[index + 1].id);
    }
    if (savedPrograms.length && tutorial.snapshot.state.stage === "programming") {
      const phaseMinTurn = [1, 4, 8][tutorial.snapshot.state.phase - 1] ?? 1;
      for (const entry of savedPrograms) {
        const cur = tutorial.snapshot.state;
        if (entry.turn < phaseMinTurn) continue;
        if (cur.game.programs[entry.crew]?.[entry.turn - 1]?.cards?.length) continue;
        const available = new Set([
          ...(cur.game.hands?.[0] ?? []),
          ...(cur.game.androidCards ?? []),
        ]);
        if (!entry.cards.every((c) => available.has(c.id))) continue;
        const slotVersion = cur.game.slotVersions?.[entry.crew]?.[entry.turn - 1] ?? 0;
        await tutorial.play({
          type: "program",
          crew: entry.crew,
          turn: entry.turn,
          slotVersion,
          cards: entry.cards,
        });
      }
    }

    lastTick = performance.now();
  };
  guide.addEventListener("click", onClick);
  programControls.addEventListener("click", onClick);
  // Playback pacing only: each tick executes the next deterministic engine step.
  let nextPlayAt = 0;
  const playback = setInterval(async () => {
    if (
      !playing ||
      disposed ||
      playbackBusy ||
      performance.now() < nextPlayAt ||
      ui.isAnimating() ||
      target.ownerDocument.hidden ||
      tutorial.snapshot.busy ||
      !canPlay(tutorial.snapshot)
    )
      return;
    playbackBusy = true;
    try {
      await play({ type: "resolve" });
      const nextStep = tutorial.snapshot.state.game.resolution?.step;
      // Fire damage beams right after weapon charge without an awkward pause.
      nextPlayAt = performance.now() + (nextStep === "damage" ? 160 : 380);
    } catch {
      playing = false;
      renderGuide(tutorial.snapshot);
    } finally {
      playbackBusy = false;
    }
  }, 100);
  const ticker = setInterval(() => {
    if (!tutorial.snapshot.busy) void tick().catch(() => {});
  }, 1000);
  return () => {
    disposed = true;
    clearInterval(playback);
    clearInterval(ticker);
    unsubscribe();
    tutorial.destroy();
    ui.destroy();
    sound.destroy();
    guide.removeEventListener("click", onClick);
    programControls.removeEventListener("click", onClick);
    target.ownerDocument.removeEventListener("pointerdown", unlockSound, true);
    target.ownerDocument.removeEventListener("keydown", unlockSound, true);
    target.classList.remove("native-tutorial");
  };
}
