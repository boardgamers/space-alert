import { tutorialTextPlain } from "../preview/tutorial-text.js";
import { translate, loadLocale } from "../preview/i18n.js";
import { createTutorial } from "@boardgamers/protocol/tutorial";
import { LESSONS, createLesson } from "./tutorials.js";
import { advanceClock, submit } from "./session.js";

export function completedTurns(state) {
  const r = state.game.resolution;
  return r?.step === "damage" ? r.turn : Math.max(0, (r?.turn ?? 0) - 1);
}
export function energyObjective(state) {
  const log = state.game.resolution?.log ?? [];
  const shots = new Set(log.filter(e => e.type === 'fire' &&
    e.station === 'white-upper' && e.turn >= 1 && e.turn <= 4).map(e => e.turn)).size;
  const refilled = log.some(e => e.type === 'energy' &&
    e.station === 'white-lower' && e.amount > 0 && e.turn <= 4);
  return { shots, refilled, complete: shots === 4 && refilled };
}
export function repairsObjective(state) {
  const log = state.game.resolution?.log ?? [];
  const repairs = log
    .filter((e) => e.type === "repair")
    .reduce((n, e) => n + (e.amount ?? 1), 0);
  const destroyed = !!state.game.resolution?.threats?.some(
    (threat) => threat.id === "I1-05" && threat.status === "destroyed",
  );
  return { repairs, destroyed, complete: destroyed };
}
export function lowerWeaponsObjective(state) {
  const log = state.game.resolution?.log ?? [];
  const pulse = log.some((e) => e.type === "fire" && e.station === "white-lower");
  const light = log.some(
    (e) =>
      e.type === "fire" &&
      (e.station === "blue-lower" || e.station === "red-lower"),
  );
  const rocketHit = log.some(
    (e) => e.type === "threat-hit" && e.weapons?.includes("rocket"),
  );
  return { pulse, light, rocketHit, complete: pulse && light && rocketHit };
}
export function computerObjective(state) {
  const ship = state.game.resolution?.ship;
  const phase1 = !!ship?.computer?.[0];
  const phase2 = !!ship?.computer?.[1];
  const visual = (ship?.visual ?? []).some((v) => v > 0);
  return { phase1, phase2, visual, complete: phase1 && phase2 && visual };
}
export function heroicObjective(state) {
  const res = state.game.resolution;
  const destroyed = !!res?.threats?.some(
    (t) => t.id === "I1-01" && t.status === "destroyed",
  );
  const usedHeroic = (state.game.programs ?? []).some((slots) =>
    slots.some((slot) =>
      slot?.cards?.some((c) => state.game.cards[c.id]?.kind === "heroic"),
    ),
  );
  return { destroyed, usedHeroic, complete: destroyed && usedHeroic };
}
export function hullDamageObjective(state) {
  const res = state.game.resolution;
  const survived = !!res?.outcome?.survived;
  const destroyed = !!res?.threats?.some(
    (t) => t.id === "SE1-01" && t.status === "destroyed",
  );
  return { survived, destroyed, complete: survived && destroyed };
}
export function doubleActionsObjective(state) {
  const log = state.game.resolution?.log ?? [];
  const usedDoubleMoveFire = (state.game.programs?.[0] ?? []).some((slot, i) => {
    const turn = i + 1;
    const hasDouble = slot?.cards?.some((c) => {
      const side = state.game.cards[c.id]?.sides?.[c.side];
      return side?.length === 2;
    });
    if (!hasDouble) return false;
    const movedRight = log.some(
      (e) => e.type === "move" && e.crew === 0 && e.turn === turn && e.to === "blue-upper",
    );
    const firedRight = log.some(
      (e) => e.type === "fire" && e.crew === 0 && e.turn === turn && e.station === "blue-upper",
    );
    return movedRight && firedRight;
  });
  return { complete: usedDoubleMoveFire };
}

// BGS owns checkpoints and saved action history. All moves still use our engine.
export async function createLessonTutorial(
  id,
  { locale = "en", storage, onProgress, formatText = tutorialTextPlain } = {},
) {
  locale = await loadLocale(locale);
  const lesson = LESSONS.find((l) => l.id === id);
  if (!lesson) throw Error("Unknown lesson");
  const t = (key, params) => formatText(translate(locale, key, params), locale);
  const settleClock = (state) => {
    if (lesson.basics && state.stage === "resolution") {
      state.game.resolution.lastTurn = 3;
      state.game.resolution.finalTurn = 4;
    }
    if (state.stage === "resolution" && state.tutorial.clockRunning) {
      state.tutorial.remainingMs = Math.max(
        0,
        state.missionStartAt +
          state.mission.phaseEndsMs.at(-1) -
          state.observedAt,
      );
      state.tutorial.clockRunning = false;
    }
    return state;
  };
  return createTutorial({
    game: "space-alert",
    id,
    version: lesson.basics
      ? 4
      : ["energy", "repairs", "double-actions", "specializations"].includes(id)
        ? 3
        : ["computer-delays", "heroic-actions", "hull-damage"].includes(id)
          ? 1
          : 2,
    storage,
    onProgress,
    initialState: () => createLesson(id, 1000, { timing: lesson.basics }),
    move(state, move) {
      if (move.type === "practice-phase-deadline") {
        if (
          !lesson.phaseLesson ||
          state.stage !== "programming" ||
          state.phase !== 1
        )
          throw Error("First planning phase has ended");
        state.tutorial.clockRunning = true;
        return advanceClock(
          state,
          Math.max(
            state.observedAt,
            state.missionStartAt + state.mission.phaseEndsMs[0] - 5000,
          ),
        );
      }
      if (move.type === "practice-timeout") {
        if (
          !lesson.basics ||
          state.tutorial.scenario !== "early" ||
          completedTurns(state) < 3
        )
          throw Error("Finish the first exercise first");
        let next = createLesson(id, 1000, { timing: true });
        next = advanceClock(next, next.missionStartAt + 595000);
        next.tutorial.scenario = "deadline";
        next.tutorial.targetStation = undefined;
        // One physical card makes the unfilled turns unambiguous.
        const card = next.game.hands[0].find((id) =>
          next.game.cards[id].sides.some(
            (side) => side.length === 1 && side[0] === "blue",
          ),
        );
        next.game.hands[0] = [card];
        next.revision = state.revision + 1;
        return next;
      }
      if (move.type === "practice-deadline") {
        if (state.stage !== "programming") throw Error("Planning has ended");
        state.tutorial.clockRunning = true;
        return settleClock(
          advanceClock(
            state,
            Math.max(
              state.observedAt,
              state.missionStartAt + state.mission.phaseEndsMs.at(-1) - 5000,
            ),
          ),
        );
      }
      if (move.type === "practice-run") {
        if (state.stage !== "programming") throw Error("Planning has ended");
        // Record the objective-based ending in new histories. Older saved
        // full-mission runs remain replayable without losing completed progress.
        state.tutorial.stopAtTarget = id === "first-shot" || id === "specializations";
        if (lesson.basics || lesson.phaseLesson) {
          const result = submit(
            state,
            0,
            {
              type: "finish-planning",
              sequence: state.players[0].lastSequence + 1,
            },
            state.observedAt,
          );
          if (!result.accepted) throw Error(result.error);
          return settleClock(result.state);
        }
        while (state.stage === "programming")
          state = advanceClock(
            state,
            state.missionStartAt + state.mission.phaseEndsMs[state.phase - 1],
          );
        return settleClock(state);
      }
      if (move.type === "practice-phase") {
        if (state.stage !== "programming") throw Error("Planning has ended");
        return settleClock(
          advanceClock(
            state,
            state.missionStartAt + state.mission.phaseEndsMs[state.phase - 1],
          ),
        );
      }
      if (move.type === "practice-clock") {
        if (state.stage !== "programming") throw Error("Planning has ended");
        state.tutorial.clockRunning = !!move.running;
        if (move.running) state.tutorial.clockStarted = true;
        state.revision++;
        return state;
      }
      if (move.type === "practice-tick") {
        if (!state.tutorial.clockRunning || state.stage !== "programming")
          return state;
        if (!Number.isSafeInteger(move.ms) || move.ms < 0)
          throw Error("Invalid practice time");
        return settleClock(advanceClock(state, state.observedAt + move.ms));
      }
      const result = submit(
        state,
        0,
        { ...move, sequence: state.players[0].lastSequence + 1 },
        state.observedAt,
      );
      if (!result.accepted) throw Error(result.error);
      return result.state;
    },
    steps: lesson.phaseLesson
      ? [
          {
            id: "discover",
            title: t(lesson.title),
            text: t("lesson.planning-phases.instruction.0"),
          },
          {
            id: "first-phase",
            title: t("phases.first"),
            text: (state) => {
              if (!state.tutorial.clockStarted) return t("phases.start");
              if (!state.game.threats.length) return t("phases.listen");
              const remaining =
                state.missionStartAt +
                state.mission.phaseEndsMs[0] -
                state.observedAt;
              return t(remaining <= 5000 ? "phases.ending" : "phases.revealed");
            },
            complete: (state) => state.phase === 2,
          },
          {
            id: "second-phase",
            title: t("phases.second"),
            text: t("phases.locked"),
            complete: (state) => state.stage === "resolution",
          },
          {
            id: "whole-mission",
            title: t("phases.execute"),
            text: t("phases.all_turns"),
            complete: (state) => !!state.game.resolution?.outcome,
          },
        ]
      : [
          {
            id: "discover",
            title: t(lesson.title),
            text: lesson.basics
              ? t(
                  "tutorial_controller.the_clock_limits_planning_time_your_turns_execute",
                )
              : lesson.instructions[0]
                ? t(lesson.instructions[0])
                : "",
          },
          {
            id: "plan",
            title: t("tutorial_controller.plan_the_program"),
            text: (state) =>
              id === "first-shot"
                ? t(
                    "tutorial_controller.place_a_shot_in_each_highlighted_slot_then",
                  )
                : lesson.basics
                  ? (() => {
                      if (!state.tutorial.clockStarted)
                        return t("timing.start_clock");
                      const placed = state.game.programs[0]
                        .slice(0, 3)
                        .filter((slot) => slot?.cards?.length).length;
                      if (placed === 0) return t("timing.plan_early");
                      if (placed === 1) return t("timing.plan_second");
                      return t("timing.plan_ready");
                    })()
                  : t(lesson.instructions[1] ?? lesson.instructions[0]),
            complete: (state) => state.stage === "resolution",
          },
          {
            id: "execute",
            title: t("basics.run_the_turns"),
            text: (state) =>
              id === "specializations" && completedTurns(state) >= 2 && !state.game.resolution?.log?.some(e => e.type === "threat-hit" && e.weapons?.includes("rocket"))
                ? t("lesson.specializations.retry")
                : id === "energy" && completedTurns(state) >= 4 && !energyObjective(state).complete
                  ? t("lesson.energy.retry", { count: energyObjective(state).shots })
                  : id === "repairs" && !!state.game.resolution?.outcome && !repairsObjective(state).complete
                    ? t("lesson.repairs.retry", { count: repairsObjective(state).repairs })
                    : id === "lower-weapons" && !!state.game.resolution?.outcome && !lowerWeaponsObjective(state).complete
                      ? t("lesson.lower-weapons.retry")
                      : id === "computer-delays" && !!state.game.resolution?.outcome && !computerObjective(state).complete
                        ? t("lesson.computer-delays.retry")
                        : id === "heroic-actions" && !!state.game.resolution?.outcome && !heroicObjective(state).complete
                          ? t("lesson.heroic-actions.retry")
                          : id === "hull-damage" && !!state.game.resolution?.outcome && !hullDamageObjective(state).complete
                            ? t("lesson.hull-damage.retry")
                            : id === "double-actions" && !!state.game.resolution?.outcome && !doubleActionsObjective(state).complete
                            ? t("lesson.double-actions.retry")
                            : lesson.basics
                            ? t("timing.executing")
                            : t(
                                "tutorial_controller.program_locked_crew_act_together_then_threats",
                              ),
            complete: (state) =>
              lesson.basics
                ? completedTurns(state) >= 3 &&
                  state.game.resolution.ship.crew[0].station ===
                    state.tutorial.targetStation
                : id === "energy"
                  ? completedTurns(state) >= 4 && energyObjective(state).complete
                  : id === "repairs"
                    ? repairsObjective(state).complete
                    : id === "lower-weapons"
                      ? lowerWeaponsObjective(state).complete
                      : id === "computer-delays"
                        ? !!state.game.resolution?.outcome && computerObjective(state).complete
                        : id === "heroic-actions"
                          ? heroicObjective(state).complete
                          : id === "hull-damage"
                            ? !!state.game.resolution?.outcome && hullDamageObjective(state).complete
                            : id === "double-actions"
                            ? doubleActionsObjective(state).complete
                            : id === "specializations"
                            ? !!state.game.resolution?.log?.some(e => e.type === "threat-hit" && e.weapons?.includes("rocket"))
                            : id === "first-shot" && state.tutorial.stopAtTarget
                              ? state.game.resolution.threats.some(
                                  (threat) =>
                                    threat.id === lesson.threat &&
                                    threat.status === "destroyed",
                                )
                              : !!state.game.resolution?.outcome,
          },
          ...(lesson.basics
            ? [
                {
                  id: "deadline-intro",
                  title: t("timing.destination_reached"),
                  text: t("timing.early_done"),
                  complete: (state) => state.tutorial.scenario === "deadline",
                },
                {
                  id: "deadline-plan",
                  title: t("timing.let_time_run_out"),
                  text: (state) =>
                    t(
                      state.tutorial.clockRunning
                        ? "timing.deadline_running"
                        : state.game.programs[0].some((slot) => slot?.cards?.length)
                          ? "timing.deadline_ready"
                          : "timing.deadline_plan",
                    ),
                  complete: (state) => state.stage === "resolution",
                },
                {
                  id: "deadline-execute",
                  title: t("basics.run_the_turns"),
                  text: t("timing.empty_waits"),
                  complete: (state) => completedTurns(state) >= 3,
                },
              ]
            : []),
        ],
    completion: {
      title: t("tutorial_controller.exercise_complete"),
      text: lesson.basics
        ? t("timing.complete")
        : lesson.phaseLesson
          ? t("phases.complete")
          : id === "first-shot"
            ? t("tutorial_controller.target_destroyed")
            : t(
                "tutorial_controller.replay_to_compare_another_program_or_move_on",
              ),
    },
  });
}
