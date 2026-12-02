import { createReplay } from "./replay.js";
import { createResolutionEffects } from "./resolution-effects.js";
import { createSoundDesign } from "./sound.js";
import { plannedRoute } from "./program-route.js";
import { createProgramCursor } from "./program-cursor.js";
import { translate, translateCount, createLocaleSelection, lessonCopy } from "./i18n.js";
import { basicsView } from "./basics.js";
import { tutorialTextHtml } from "./tutorial-text.js";
import { duration, practiceClockText } from "./clock.js";
import { mountNavigation } from "./navigation.js";
import {
  pictogram,
  shipLocator,
  equipmentPicture,
  specializationIcons,
} from "./icons.js";
import { createTacticalView } from "./tactical.js";
import { forecastMovement, checkpointAppearance } from "./threat-track.js";
import { illustration } from "./art.js";
import {
  specialDescription,
  traitDescriptions,
  effectDescription,
  eventDescription,
  zoneLabel,
  stationLabel,
  missionTitle,
} from "./text.js";
export function mountConsole(root, host = null) {
  const $ = (s) => root.querySelector(s);
  const intervals = [];
  const rootListeners = [];
  const listenRoot = (type, fn) => {
    root.addEventListener(type, fn);
    rootListeners.push([type, fn]);
  };
  const esc = (s) =>
    String(s ?? "").replace(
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
  let locale = host?.locale ?? root.lang ?? "en",
    seat = Number(new URL(location.href).searchParams.get("seat") ?? 0),
    view,
    pending = false,
    received = 0,
    key = "",
    selected = [],
    handFilter = "all",
    lessons = [],
    careerKey = "",
    crew = seat,
    replayFrame = null,
    sound = true,
    combine = false,
    basicsStarted = false,
    basicsPicked = false,
    basicsMarkup,
    lastCountdownSecond = null;
  let route = [],
    previewTurn = null;
  const cursor = createProgramCursor();
  const audio = host?.cue ? null : createSoundDesign();
  const cue = (kind, pan) => host?.cue ? host.cue(kind, pan) : audio.cue(kind, pan);
  const unlockSound = () => audio?.enable(sound);
  root.ownerDocument.addEventListener("pointerdown", unlockSound, true);
  root.ownerDocument.addEventListener("keydown", unlockSound, true);
  const effects = createResolutionEffects(root, cue);
  let autoMode = null; // null | "turn" | "all"
  let alertSession = null,
    knownStage = null,
    knownThreats = 0,
    knownPhase = 0,
    knownAnnouncements = 0,
    renderedFrameKey = null,
    recentThreats = new Set(),
    recentThreatTimer = null,
    toastTimer = null,
    activeToast = null;
  const replay = createReplay({
    index: () => replayFrame,
    count: () => view?.game?.resolution?.frames.length ?? 0,
    show: (index) => { replayFrame = index; rerender(); },
    busy: () => effects.busy() || root.ownerDocument.hidden,
  });
  intervals.push(setInterval(() => {
    const wasPlaying = replay.playing;
    replay.tick();
    if (wasPlaying && !replay.playing) {
      const latest = (view?.game?.resolution?.frames.length ?? 0) - 1;
      if (latest >= 0 && replayFrame === latest) replayFrame = null;
      rerender();
    }
  }, 100));
  const t = (key, params) => translate(locale, key, params);
  const navigation = mountNavigation(root, {
    locale: () => locale,
    hosted: !!host,
  });
  if (host && !host.tutorial) {
    const header = $("header");
    header.classList.add("compact-console-header");
    const tools = header.querySelector(".header-tools");
    const titleWrap = document.createElement("div");
    titleWrap.className = "header-mission";
    titleWrap.append($("#connection"), $("#status"));
    header.querySelector(".brand")?.after(titleWrap);
    header.insertBefore($("#console-nav"), tools);
    tools.prepend($(".timer"));
    $(".mission-line")?.remove();
  }
  let appearance = {};
  let avatars = [];
  const avatarUrl = (value) => {
    if (typeof value !== "string") return "";
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (/^(https?:\/\/|\/(?!\/)|\.\/|data:image\/)/i.test(trimmed))
      return trimmed;
    return "";
  };
  const avatarHtml = (i, sizeClass = "") => {
    const src = avatarUrl(avatars[i]);
    const color = playerColor(i);
    const style = color ? ` style="--player-color:${color}"` : "";
    if (src)
      return `<span class="player-avatar-wrap ${sizeClass}"${style}><img class="player-avatar" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
    const initial = (view?.players[i]?.name ?? `${i + 1}`).trim().charAt(0).toUpperCase() || String(i + 1);
    return `<span class="player-avatar-wrap player-avatar-fallback ${sizeClass}"${style} aria-hidden="true">${esc(initial)}</span>`;
  };
  const language = createLocaleSelection((next) => {
    locale = next;
    rerender();
  });
  const playerColor = (i) => {
    const color = appearance.playerColors?.[i];
    return typeof color === "string" && /^#[a-f0-9]{6}$/i.test(color)
      ? color
      : "";
  };
  const playerBadge = (i) => {
    const badge = appearance.players?.[i]?.pro && appearance.supporterBadge;
    return badge
      ? `<img class="supporter-badge" src="${esc(badge.url)}" alt="${esc(badge.label)}" title="${esc(badge.label)}" width="14" height="14">`
      : "";
  };
  const playerName = (i) =>
    esc(view?.players[i]?.name ?? t("app.player_number", { number: i + 1 }));
  const zoneName = (z) => zoneLabel(z, locale);
  const names = {
    rocketeer: "app.rocketeer",
    "data-analyst": "app.data_analyst",
    "energy-technician": "app.energy_technician",
    "pulse-gunner": "app.pulse_gunner",
    medic: "app.medic",
    teleporter: "app.teleporter",
    hypernavigator: "app.hypernavigator",
    "special-ops": "app.special_ops",
    "squad-leader": "app.squad_leader",
    mechanic: "app.mechanic",
  };
  const specialName = (n) => (names[n] ? t(names[n]) : n);
  const label = (a) =>
    ({
      A: t("app.weapons_fire_or_repair"),
      B: t("app.energy_transfer_or_repair"),
      C: t("app.systems_operate_or_repair"),
      bots: t("app.battlebot_attack"),
      "space-bots": t("app.interceptor_attack"),
      red: t("app.move_left"),
      blue: t("app.move_right"),
      lift: t("app.change_deck"),
    })[a] ??
    (a.startsWith("special:")
      ? `${specialName(a.split(":")[1])} · ${a.endsWith("advanced") ? t("app.advanced") : t("app.basic")}`
      : a.startsWith("teleport:")
        ? t("app.heroic_move") + stationLabel(a.slice(9), locale)
        : a.startsWith("hero:")
          ? (() => {
              const inner = a.slice(5);
              const bonusKey = {
                A: "systems.demo.heroic.weapons_val",
                B: "systems.demo.heroic.energy_val",
                bots: "systems.demo.heroic.bots_val",
              }[inner];
              const base = t("app.heroic") + label(inner);
              return bonusKey ? `${base} (${t(bonusKey)})` : base;
            })()
          : a);
  function icon(a) {
    if (a === "bots")
      return `<span class="card-art">${illustration("battlebots")}</span>`;
    if (a.startsWith("special:"))
      return `<span class="special-action">${pictogram(specializationIcons[a.split(":")[1]])}<small>${a.endsWith("advanced") ? "Ⅱ" : "Ⅰ"}</small></span>`;
    if (a.startsWith("hero:"))
      return `<span class="hero-action">${pictogram("star")}${icon(a.slice(5))}</span>`;
    if (a.startsWith("teleport:"))
      return `<span class="teleport-action" style="--zone:var(--${esc(a.slice(9).split("-")[0])})">${pictogram("teleport")}${shipLocator([a.slice(9)])}</span>`;
    const actionIcon = {
      A: "A",
      B: "B",
      C: "C",
      bots: "bots",
      red: "left",
      blue: "right",
      lift: "lift",
    }[a];
    return actionIcon ? pictogram(actionIcon) : esc(a);
  }
  const symbol = (name, description, content = "") =>
    `<span class="symbol-stat" role="img" title="${esc(description)}" aria-label="${esc(description)}">${pictogram(name)}${content}</span>`;
  const { shipCutaway, threatPortrait } = createTacticalView({
    t,
    esc,
    symbol,
    zoneName,
    playerColor,
  });
  function updateSound() {
    const button = $("#sound");
    const description = sound
      ? t("app.mute_sounds")
      : t("app.enable_sounds");
    button.title = description;
    button.setAttribute("aria-label", description);
    button.setAttribute("aria-pressed", String(sound));
    button.innerHTML = pictogram(sound ? "speaker" : "muted");
  }
  function announcement(e) {
    if (e.type === "threat")
      return `${t("app.turn_number", { turn: e.turn })} · ${e.severity === "serious" ? t("app.serious_threat") : t("app.threat")} · ${e.position === "internal" ? t("app.internal") : zoneName(e.zone)}`;
    return (
      {
        "phase-start": t("app.phase_begins", { phase: e.phase }),
        "phase-warning": t("app.phase_ends_in_seconds", {
          phase: e.phase,
          seconds: e.seconds,
        }),
        "incoming-data": t("app.incoming_data_draw_a_card"),
        "data-transfer": t("app.data_transfer_opens"),
        "data-transfer-end": t("app.data_transfer_complete"),
        "communications-down": t("app.communications_down_silence"),
        "communications-restored": t("app.communications_restored"),
      }[e.type] ?? e.type
    );
  }
  function button(command, text, disabled = false, extra = "") {
    const name = {
      ready: "check",
      unready: "close",
      "advance-phase": "step",
      "finish-planning": "lock",
      draw: "cards",
      "draw-android": "android",
      resolve: "step",
      "resolve-all": "forward",
    }[command];
    return `<button data-command="${command}" ${disabled ? "disabled" : ""} ${extra}>${name ? pictogram(name) : ""}<span>${text}</span></button>`;
  }
  function phaseFor(turn) {
    return turn <= 3 ? 1 : turn <= 7 ? 2 : 3;
  }
  function localizeSetup() {
    updateSound();
    $("#seat").setAttribute("aria-label", t("app.viewpoint"));
    $("#program-crew").setAttribute("aria-label", t("app.crew_to_program"));
    const fields = {
      players: "app.players",
      "crew-size": "app.crew",
      mission: "app.mission",
      specialization: "lesson.specializations.title",
      "threat-expansion": "app.threats",
      difficulty: "app.common_threats",
      "serious-difficulty": "app.serious_threats",
      "campaign-limit": "app.format",
      "untimed-mode": "app.untimed_planning",
      "careers-enabled": "app.experience",
      "explorer-name": "app.name",
      "explorer-cloning": "app.cloning",
    };
    for (const [id, words] of Object.entries(fields))
      $("#" + id).parentElement.firstChild.textContent = t(words) + " ";
    const options = {
      players: [
        "app.solo_4_androids",
        "app.2_2_androids",
        "app.3_1_android",
        "app.4",
        "app.5",
      ],
      "crew-size": [
        "app.standard",
        "app.5_crew_extra_android",
        "app.3_players_without_android",
      ],
      specialization: ["app.none", "app.level_1", "app.level_2", "app.level_3"],
      "threat-expansion": ["app.base_game", "app.the_new_frontier"],
      "campaign-limit": [
        "app.single_mission",
        "app.campaign_3_missions",
        "app.campaign_5_missions",
      ],
      "untimed-mode": ["app.standard", "app.untimed_badge"],
      "careers-enabled": ["app.free_play", "app.saved_careers"],
      "explorer-cloning": ["app.allowed", "app.hardcore_permanent_death"],
    };
    options.difficulty = options["serious-difficulty"] = [
      "app.level_1",
      "app.levels_1_2",
      "app.level_2",
      "app.all_levels",
      "app.levels_2_3",
      "app.level_3",
    ];
    for (const [id, values] of Object.entries(options))
      [...$("#" + id).options].forEach(
        (o, i) => (o.textContent = t(values[i])),
      );
    for (const [id, words] of Object.entries({
      "new-button": "app.prepare_mission",
      "ready-all": "app.ready_all_crew",
      "next-event": "app.next_announcement",
      "create-explorer-button": "app.create_explorer",
    }))
      $("#" + id).textContent = t(words);
  }
  function showPlannedPosition(turn) {
    previewTurn = turn;
    for (const node of root.querySelectorAll(".planned-pawn")) node.remove();
    for (const node of root.querySelectorAll(".planned-room, .previewed-turn"))
      node.classList.remove("planned-room", "previewed-turn");
    if (view?.stage !== "programming" || !turn || !route[turn - 1]) return;
    const room = $("#ship").querySelector(
      `[data-station="${route[turn - 1]}"]`,
    );
    const slot = $("#program").querySelector(`[data-turn="${turn}"]`);
    if (!room || !slot) return;
    room.classList.add("planned-room");
    slot.classList.add("previewed-turn");
    const description = t("route.planned", {
      turn,
      room: stationLabel(route[turn - 1], locale),
    });
    room.insertAdjacentHTML(
      "beforeend",
      `<span class="planned-pawn" role="img" aria-label="${esc(description)}" title="${esc(description)}">${view.game.solo || crew >= view.players.length ? equipmentPicture("android") : pictogram("crew")}<b>${crew + 1}</b><small>${t("app.turn_number", { turn })}</small></span>`,
    );
  }
  for (const type of ["pointerover", "focusin"])
    listenRoot(type, (event) => {
      const slot = event.target.closest?.("#program [data-turn]");
      if (slot) showPlannedPosition(Number(slot.dataset.turn));
    });
  for (const type of ["pointerout", "focusout"])
    listenRoot(type, (event) => {
      const slot = event.target.closest?.("#program [data-turn]");
      if (!slot || slot.contains(event.relatedTarget)) return;
      const next = event.relatedTarget?.closest?.("#program [data-turn]");
      showPlannedPosition(next ? Number(next.dataset.turn) : null);
    });
  function render(next, force = false) {
    if (!next.game?.resolution || (replayFrame !== null &&
        replayFrame >= next.game.resolution.frames.length)) {
      replay.pause();
      effects.reset();
      renderedFrameKey = null;
      replayFrame = null;
    }
    view = next;
    if (!force) received = performance.now();
    const newKey = `${view.revision}/${seat}/${locale}`;
    renderCareers(next);
    if (!force && key === newKey) return;
    key = newKey;
    const nextRes = view.game?.resolution;
    const nextFrameIndex =
      view.stage === "resolution" && nextRes
        ? (replayFrame ?? nextRes.frames.length - 1)
        : -1;
    const nextFrameKey =
      nextFrameIndex >= 0
        ? `${view.mission?.id ?? ""}/${view.missionStartAt ?? ""}/${nextFrameIndex}`
        : null;
    // Never clear active resolution animations when rerendering UI controls
    // (Pause, tab switches, autoMode stop, onAvatars) on the same frame.
    const sameResolutionFrame =
      nextFrameKey !== null && nextFrameKey === renderedFrameKey;
    const preserveAnimatingBoard = sameResolutionFrame && effects.busy();
    if (!sameResolutionFrame) effects.beforeRender();
    if (!host && !view.players[seat]) seat = 0;
    if (crew >= view.crewSize) crew = seat;
    root.lang = locale;
    root.dir = locale === "fa" ? "rtl" : "ltr";
    localizeSetup();
    const basic = !!view.tutorial?.basics;
    const phaseLesson = !!view.tutorial?.phaseLesson;
    const simpleShip = basic || phaseLesson;
    const firstShot = host?.tutorial && view.tutorial?.id === "first-shot";
    const energyLesson = host?.tutorial && view.tutorial?.id === "energy";
    const teachingActions = simpleShip
      ? ["red", "blue", "lift"]
      : firstShot
        ? ["A"]
        : null;
    root.classList.toggle("learning-basics", simpleShip);
    $("#basics-guide").hidden = !basic;
    if (basic) {
      const markup = basicsView(view, locale, {
        started: basicsStarted || view.tutorial.nativeStep > 0,
        picked: basicsPicked,
        shipMarkup: shipCutaway({
          ship: { ...view.game.ship, crew: [view.game.ship.crew[0]] },
          selectedCrew: 0,
          canPlan: false,
          isAndroid: () => true,
          crewLabel: () => t("app.android_1"),
        }),
      });
      if (markup !== basicsMarkup) {
        $("#basics-guide").innerHTML = markup;
        basicsMarkup = markup;
      }
    }
    const g = view.game,
      own = view.players[seat] ?? {
        ready: true,
        finishedPlanning: true,
        planningPhase: 0,
      },
      resolution = g?.resolution,
      frame = replayFrame !== null ? resolution?.frames[replayFrame] : null,
      ship = frame?.ship ?? g?.ship,
      activeTurn = frame?.turn ?? resolution?.turn ?? 0;
    $("#seat").innerHTML = view.players
      .map(
        (p) =>
          `<option value="${p.seat}" ${p.seat === seat ? "selected" : ""}>${playerName(p.seat)}</option>`,
      )
      .join("");
    $("#status").textContent = {
      presence: t("app.crew_report_in"),
      countdown: t("app.stand_by_for_launch"),
      programming: view.tutorial
        ? lessonCopy(view.tutorial.id, locale).title
        : missionTitle(view.mission.title, locale),
      resolution: resolution?.outcome
        ? resolution.outcome.survived
          ? t("app.back_to_base")
          : t("app.ship_lost")
        : t("app.mission_resolution"),
      cancelled: t("app.launch_cancelled"),
    }[view.stage];
    const isPreparing = ["presence", "countdown"].includes(view.stage);
    $("#crew").innerHTML = view.players
      .map((p) => {
        const statusText = p.planningPhase
          ? p.finishedPlanning ? `🔒 ${t("app.phase_number", { phase: p.planningPhase })}` : t("app.phase_number", { phase: p.planningPhase })
          : p.ready
            ? t("app.ready")
            : t("app.waiting");
        const colorStyle = playerColor(p.seat)
          ? `--player-color:${playerColor(p.seat)}`
          : "";
        if (isPreparing) {
          return `<div style="${colorStyle}" class="crew-card ${p.ready ? "ready" : ""} ${p.seat === seat ? "own" : ""}">${avatarHtml(p.seat, "avatar-lg")}<div class="crew-card-meta"><span class="crew-card-name"><strong>${playerName(p.seat)}</strong>${playerBadge(p.seat)}</span><span class="crew-card-state">${p.ready ? pictogram("check") : pictogram("clock")}<span>${statusText}</span></span></div></div>`;
        }
        return `<span style="${colorStyle}" class="crew-member ${p.ready ? "ready" : ""} ${p.seat === seat ? "own" : ""}">${avatarHtml(p.seat, "avatar-sm")}<span class="crew-member-name">${playerName(p.seat)}${playerBadge(p.seat)}</span><small>${statusText}</small></span>`;
      })
      .join("");
    $("#ship-title").textContent = t("app.the_ship");
    $("#threat-title").textContent = t("app.detected_threats");
    $("#program-title").textContent = t("app.flight_program");
    $("#lesson-list").innerHTML = lessons
      .map(
        (l) =>
          `<button data-lesson="${l.id}">${esc(lessonCopy(l.id, locale).title)}</button>`,
      )
      .join(" ");
    $("#lesson-guide").hidden = !view.tutorial;
    $("#lesson-guide").innerHTML =
      view.tutorial && !basic
        ? `<ol>${lessonCopy(view.tutorial.id, locale)
            .instructions.map((p) => `<li>${tutorialTextHtml(p, locale)}</li>`)
            .join(
              "",
            )}</ol><div class="lesson-actions">${view.stage === "programming" ? `<button id="lesson-clock" class="icon-label">${pictogram(view.tutorial.clockRunning ? "pause" : "clock")}<span>${view.tutorial.clockRunning ? t("app.pause_clock") : t("app.start_practice_clock")}</span></button><button id="lesson-next" class="icon-label">${pictogram(view.phase === 1 ? "step" : "lock")}<span>${view.phase === 1 ? t("app.phase_2") : t("app.finish_programming")}</span></button>` : ""} <button data-lesson="${view.tutorial.id}" class="quiet icon-button" title="${t("app.restart")}" aria-label="${t("app.restart")}">${pictogram("restart")}</button></div>`
        : "";
    $("#comms").innerHTML = symbol(
      view.communicationsAvailable ? "comms" : "muted",
      view.communicationsAvailable
        ? t("app.communications_online")
        : t("app.communications_down_stay_silent"),
      view.communicationsAvailable ? "" : `<span>${t("app.silence")}</span>`,
    );
    $("#comms").classList.toggle("offline", !view.communicationsAvailable);
    $("#phase").textContent = view.phase
      ? t("app.phase_number", { phase: view.phase })
      : "";
    const rawThreats =
      frame?.threats ??
      resolution?.frames.at(-1)?.threats ??
      g?.threats.map((x) => ({ ...x, ...x.card, status: "announced" })) ??
      [];
    const inResolution = view.stage === "resolution" && !!resolution;
    const currentFrameIndex = inResolution
      ? (replayFrame ?? resolution.frames.length - 1)
      : -1;
    const currentFrame = inResolution ? resolution.frames[currentFrameIndex] : null;
    const prevFrame = inResolution && currentFrameIndex > 0 ? resolution.frames[currentFrameIndex - 1] : null;
    const frameLogSlice = currentFrame
      ? resolution.log.slice(prevFrame?.logEnd ?? 0, currentFrame.logEnd)
      : [];
    const justResolvedIds = new Set(
      frameLogSlice
        .filter((e) => e.type === "threat-destroyed" || e.type === "threat-survived")
        .map((e) => e.threat),
    );
    // During resolution playback, show threats only once they arrive, keep
    // just-destroyed / just-escaped cards for their exit animation, and hide
    // them cleanly afterward so the radar stays uncluttered.
    const threats = inResolution
      ? rawThreats.filter(
          (th) =>
            !["pending", "waiting"].includes(th.status) &&
            (!["destroyed", "survived", "discarded"].includes(th.status) ||
              justResolvedIds.has(th.instance)),
        )
      : rawThreats;
    const isCollapsedResolved = () => false;
    if (ship && !preserveAnimatingBoard) {
      $("#ship").innerHTML = shipCutaway({
        ship: simpleShip ? { ...ship, crew: [ship.crew[0]] } : ship,
        selectedCrew: crew,
        canPlan:
          !simpleShip &&
          (!host?.tutorial || view.tutorial.nativeStep === 1) &&
          view.stage === "programming" &&
          seat >= 0 &&
          (g?.solo || crew === seat || crew >= view.players.length) &&
          !own.finishedPlanning,
        isAndroid: (id) => g.solo || id >= view.players.length,
        crewLabel: (id) =>
          view.players[id]?.name ?? t("app.android_number", { number: id + 1 }),
        crewAvatar: (id) =>
          !g?.solo && id < view.players.length ? avatarUrl(avatars[id]) : "",
        threats: simpleShip ? [] : threats,
      });
      if (simpleShip && view.tutorial.targetStation) {
        const goal = $("#ship").querySelector(
          `[data-station="${view.tutorial.targetStation}"]`,
        );
        if (goal) {
          const reached =
            view.stage === "resolution" &&
            ship.crew[0].station === view.tutorial.targetStation;
          goal.classList.add("tutorial-destination");
          goal.classList.toggle("destination-reached", reached);
          goal.insertAdjacentHTML(
            "beforeend",
            `<span class="destination-marker" role="img" aria-label="${t("app.destination")}" title="${t("app.destination")}">${pictogram(reached ? "check" : "destination")}</span>`,
          );
        }
      }
      // Live rockets, computer phases, battlebot bays and active interceptors
      // now render directly on their ship stations instead of a detached footer.
      $("#resources").innerHTML = "";
    }
    const announcements = view.log.filter((x) => x.type === "announcement");
    const sessionKey = `${view.mission?.id ?? ""}/${view.missionStartAt ?? ""}/${view.tutorial?.id ?? ""}`;
    const currentThreatCount = g?.threats?.length ?? 0;
    const hideToast = () => {
      activeToast = null;
      const el = $("#latest");
      if (el) {
        el.innerHTML = "";
        el.removeAttribute("data-tone");
        el.style.removeProperty("--alert-zone");
      }
    };
    const showToast = (ev, text) => {
      const type = ev?.type ?? "";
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
      activeToast = { iconName, tone, zone, text, sticky, seq: Date.now() };
      clearTimeout(toastTimer);
      if (!sticky)
        toastTimer = setTimeout(hideToast, type === "threat" ? 5500 : 4500);
    };
    if (alertSession !== sessionKey) {
      alertSession = sessionKey;
      knownStage = view.stage;
      knownThreats = currentThreatCount;
      knownPhase = view.phase ?? 0;
      knownAnnouncements = announcements.length;
      recentThreats = new Set();
      clearTimeout(toastTimer);
      activeToast = null;
    } else if (!host?.tutorial && view.stage === "programming") {
      if (currentThreatCount > knownThreats) {
        cue("alert");
        for (let i = knownThreats; i < currentThreatCount; i++)
          recentThreats.add(String(g.threats[i].instance));
        clearTimeout(recentThreatTimer);
        recentThreatTimer = setTimeout(() => {
          recentThreats.clear();
          for (const node of root.querySelectorAll(".threat-new"))
            node.classList.remove("threat-new");
        }, 4000);
      }
      if ((view.phase ?? 0) > knownPhase) cue("lock");
      if (announcements.length > knownAnnouncements) {
        const latestEvent = announcements.at(-1).event;
        if (!(latestEvent.type === "phase-start" && latestEvent.phase === 1)) {
          if (latestEvent.type === "phase-warning") cue("alert");
          else if (latestEvent.type === "incoming-data" || latestEvent.type === "data-transfer")
            cue("place");
          else if (latestEvent.type === "communications-down") cue("fail");
          else if (latestEvent.type === "communications-restored") cue("system-ok");
          showToast(latestEvent, announcement(latestEvent));
        }
      }
      knownThreats = currentThreatCount;
      knownPhase = view.phase ?? 0;
      knownAnnouncements = announcements.length;
    } else {
      if (
        !host?.tutorial &&
        knownStage === "programming" &&
        view.stage === "resolution" &&
        seat === 0 &&
        !resolution?.outcome &&
        replayFrame === null
      ) {
        autoMode = "all";
        nextAutoAt = performance.now() + 420;
        cue("start");
      }
      knownThreats = currentThreatCount;
      knownPhase = view.phase ?? 0;
      knownAnnouncements = announcements.length;
      if (view.stage !== "programming") {
        clearTimeout(toastTimer);
        activeToast = null;
      }
    }
    knownStage = view.stage;
    const renderThreatCard = (th) => {
      const track = th.track ?? g?.tracks?.[th.zone ?? "internal"];
      const pending = ["pending", "announced", "waiting"].includes(th.status);
      const gone = ["destroyed", "survived", "discarded"].includes(th.status);
      const space = pending ? track?.length : th.positionOnTrack;
      const range =
        th.position !== "internal" && Number.isFinite(space)
          ? Math.min(3, Math.ceil(space / 5))
          : null;
      const distanceTag =
        !gone && Number.isFinite(space)
          ? range !== null
            ? `<span class="threat-distance" title="${esc(t("app.distance_range", { space, range }))}">${esc(t("app.distance_range", { space, range }))}</span>`
            : `<span class="threat-distance">${t("app.space_number", { space })}</span>`
          : "";
      const isNew = recentThreats.has(String(th.instance));
      const internalZones =
        th.position === "internal" && th.stations?.length
          ? [...new Set(th.stations.map((s) => s.split("-")[0]))]
          : [];
      const alignZone =
        th.position !== "internal"
          ? th.zone
          : internalZones.length === 1
            ? internalZones[0]
            : null;
      const traitTag = th.phasing
        ? `<span class="threat-trait-pill phasing" title="${esc(t("text.alternates_visible_phased_out_while_phased_out_cannot"))}">${esc(t("app.phasing_badge"))}</span>`
        : th.stealth && !th.flags?.includes("revealed")
          ? `<span class="threat-trait-pill stealth" title="${esc(t("text.untargetable_until_x_weapons_ignore_it"))}">${esc(t("app.stealth_badge"))}</span>`
          : "";
      const detailTemplate = `<template>${threatPortrait(th)}<div class="threat-facts">${symbol("speed", t("app.speed_spaces_per_turn", { speed: th.speed }), th.speed)}${distanceTag}</div><p>${th.position === "internal" ? esc(th.stations.map((s) => stationLabel(s, locale)).join(", ")) + " · " + esc(label(th.repair)) : esc(zoneName(th.zone))}</p>${traitDescriptions(
        th,
        locale,
      )
        .map((text) => `<p class="trait">${esc(text)}</p>`)
        .join("")}${threatEffectRows(th)}${calledHtml(th.calledCard)}${track ? trackHtml(th, g) : ""}</template>`;
      if (isCollapsedResolved(th)) {
        const iconName = th.status === "destroyed" ? "check" : th.status === "survived" ? "escape" : "close";
        const statusWord = t(`tactical.${th.status === "survived" ? "escaped" : th.status}`);
        return `<article class="threat threat-resolved-chip ${th.status}" data-threat="${esc(th.instance)}" ${alignZone ? `data-align-zone="${esc(alignZone)}"` : ""} style="--zone:var(--${th.zone ?? "gold"})"><button class="threat-chip-btn" data-inspect="${th.instance}" data-inspect-title="${esc(th.name)} · ${t("app.turn_number", { turn: th.turn })}" aria-haspopup="dialog" title="${esc(`${th.name} · ${statusWord}`)}">${pictogram(iconName)}<strong>${esc(th.name)}</strong><span>${esc(statusWord)}</span></button>${detailTemplate}</article>`;
      }
      return `<article class="threat illustrated-threat ${isNew ? "threat-new" : ""}" data-threat="${esc(th.instance)}" ${alignZone ? `data-align-zone="${esc(alignZone)}"` : ""} style="--zone:var(--${th.zone ?? "gold"})"><button class="threat-card" data-inspect="${th.instance}" data-inspect-title="${esc(th.name)} · ${t("app.turn_number", { turn: th.turn })}" aria-haspopup="dialog" aria-label="${esc(th.name)} · ${t("app.turn_number", { turn: th.turn })} · ${esc(th.position === "internal" ? th.stations.map((s) => stationLabel(s, locale)).join(", ") : zoneName(th.zone))} · ${t("app.details")}"><span class="threat-heading"><span class="threat-name-row"><strong>${esc(th.name)}</strong><span class="threat-timing" title="${t("app.arrival_on_turn_number", { turn: th.turn })}">T${th.turn}</span></span><span class="threat-meta">${distanceTag}${traitTag}${symbol("speed", t("app.speed_spaces_per_turn", { speed: th.speed }), th.speed)}</span></span>${threatPortrait(th)}</button>${track ? trackHtml(th, g) : ""}${detailTemplate}</article>`;
    };
    const radarMode = !view.tutorial && !!g?.tracks;
    const hideEmptyTutorialThreats =
      !!view.tutorial && !threats.length && !view.tutorial.phaseLesson;
    $(".threat-section-heading").hidden = hideEmptyTutorialThreats;
    $("#threats").hidden = hideEmptyTutorialThreats;
    $("#threats").classList.toggle("threat-radar", radarMode);
    if (preserveAnimatingBoard) {
      // Keep the active board DOM intact until the current frame's effects finish.
    } else if (radarMode) {
      const zones = ["red", "white", "blue"];
      const internalThreats = threats.filter((th) => th.position === "internal");
      $("#threats").innerHTML = `<div class="radar-lanes">${zones
        .map((zone) => {
          const laneTrack = g.tracks[zone];
          const laneThreats = threats.filter(
            (th) => th.position !== "internal" && th.zone === zone,
          );
          const pendingTurns = inResolution
            ? rawThreats
                .filter(
                  (th) =>
                    th.position !== "internal" &&
                    th.zone === zone &&
                    ["pending", "waiting"].includes(th.status),
                )
                .map((th) => `T${th.turn}`)
            : [];
          const pendingNote = pendingTurns.length
            ? `<p class="radar-clear">${esc(pendingTurns.join(" · "))}</p>`
            : "";
          return `<div class="radar-lane" data-zone="${zone}" style="--zone:var(--${zone})"><div class="radar-lane-head"><strong>${esc(zoneName(zone))}</strong>${laneTrack ? `<small>T${laneTrack.id} · ${laneTrack.length}</small>` : ""}</div><div class="radar-lane-list">${laneThreats.map(renderThreatCard).join("") || pendingNote || `<p class="radar-clear">${t("app.no_zone_threats")}</p>`}${laneThreats.length ? pendingNote : ""}</div></div>`;
        })
        .join("")}</div>${internalThreats.length ? `<div class="radar-internal"><div class="radar-lane-head"><strong>${t("app.internal_threats")}</strong>${g.tracks.internal ? `<small>T${g.tracks.internal.id} · ${g.tracks.internal.length}</small>` : ""}</div><div class="radar-internal-list">${internalThreats.map(renderThreatCard).join("")}</div></div>` : ""}`;
    } else if (!hideEmptyTutorialThreats) {
      $("#threats").innerHTML =
        threats.map(renderThreatCard).join("") ||
        `<div class="radar-standby">${pictogram("pulse")}<span>${t("app.awaiting_the_first_detections")}</span></div>`;
    } else {
      $("#threats").innerHTML = "";
    }
    if (host?.tutorial) {
      const focus = {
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
      }[view.tutorial?.id] ?? [];
      for (const system of focus)
        $(`[data-inspect="system-${system}"]`)?.classList.add("lesson-focus");
    }
    if (firstShot) {
      for (const station of ["white-upper", "white-lower"])
        $(`[data-station="${station}"]`)?.classList.add("lesson-lane");
      $('[data-inspect="system-white-upper-B"]')?.classList.add("lesson-shield-focus");
      $("#threats .threat-target")?.insertAdjacentHTML(
        "beforeend", `<span class="lesson-lane-label">${t("lesson.first-shot.lane")}</span>`,
      );
    }
    const latestEl = $("#latest");
    if (view.tutorial) {
      latestEl.innerHTML = "";
      latestEl.removeAttribute("data-tone");
    } else if (view.stage === "cancelled") {
      latestEl.dataset.tone = "warning";
      latestEl.style.removeProperty("--alert-zone");
      latestEl.innerHTML = `<span class="alert-toast-icon">${pictogram("warning")}</span><span>${esc(t("app.launch_cancelled_not_everyone_confirmed_within_two_minutes"))}</span>`;
    } else if (view.stage === "programming" && !view.communicationsAvailable) {
      latestEl.dataset.tone = "comms-down";
      latestEl.style.removeProperty("--alert-zone");
      latestEl.innerHTML = `<span class="alert-toast-icon">${pictogram("muted")}</span><span>${esc(t("app.communications_down_stay_silent"))}</span>`;
    } else if (view.stage === "programming" && activeToast) {
      const sameToast = latestEl.dataset.toastSeq === String(activeToast.seq);
      latestEl.dataset.tone = activeToast.tone;
      if (activeToast.zone)
        latestEl.style.setProperty("--alert-zone", `var(--${activeToast.zone})`);
      else latestEl.style.removeProperty("--alert-zone");
      if (!sameToast) {
        latestEl.dataset.toastSeq = String(activeToast.seq);
        latestEl.innerHTML = `<span class="alert-toast-icon">${pictogram(activeToast.iconName)}</span><span class="alert-toast-text">${esc(activeToast.text)}</span><span class="alert-toast-close" aria-hidden="true">×</span>`;
        latestEl.classList.remove("alert-pop");
        void latestEl.offsetWidth;
        latestEl.classList.add("alert-pop");
      }
    } else {
      latestEl.innerHTML = "";
      latestEl.removeAttribute("data-tone");
      latestEl.removeAttribute("data-toast-seq");
      latestEl.style.removeProperty("--alert-zone");
    }
    $("#program-crew").innerHTML = Array.from(
      { length: view.crewSize },
      (_, i) => {
        if (host?.tutorial && view.tutorial?.id === 'energy' && ![0, 2].includes(i)) return '';
        const isBot = g?.solo || i >= view.players.length;
        const av = !isBot ? avatarUrl(avatars[i]) : "";
        return `<option value="${i}" data-kind="${isBot ? "android" : "crew"}" data-avatar="${esc(av)}" data-color="${esc(!isBot ? playerColor(i) : "")}" data-short-label="${isBot ? i + 1 : playerName(i)}" data-specialization="${g?.specializations[i]?.name ?? ""}" ${crew === i ? "selected" : ""}>${isBot ? t("app.android_number", { number: i + 1 }) : playerName(i)}${g?.specializations[i] ? " · " + esc(specialName(g.specializations[i].name)) : ""}</option>`;
      },
    ).join("");
    const planning = view.stage === "programming",
      canOwn =
        seat >= 0 && (g?.solo || crew === seat || crew >= view.players.length),
      ownPhase =
        g?.solo || crew >= view.players.length ? view.phase : own.planningPhase;
    route = planning
      ? plannedRoute(g?.programs[crew] ?? [], g?.ship.crew[crew]?.station)
      : [];
    $("#program").innerHTML = (g?.programs[crew] ?? [])
      .slice(
        0,
        basic || firstShot ? 3 : energyLesson ? 4 : view.mission.phaseEndsMs.length === 2 ? 7 : 12,
      )
      .map((slot) => {
        const editable =
          (!phaseLesson || (ownPhase === 1 ? slot.turn === 1 : slot.turn === 4)) &&
          (!basic ||
            slot.turn < (view.tutorial.scenario === "deadline" ? 2 : 3)) &&
          (!view.tutorial?.timing ||
            view.tutorial.scenario === "deadline" ||
            view.tutorial.clockStarted) &&
          (!firstShot || slot.turn === 2 || slot.turn === 3) &&
          (!host?.tutorial || view.tutorial.nativeStep === 1) &&
          planning &&
          canOwn &&
          (g.solo || crew < view.players.length || !slot.cards.length) &&
          !own.finishedPlanning &&
          phaseFor(slot.turn) >= ownPhase;
        const destination = route[slot.turn - 1];
        const routeDescription = destination
          ? stationLabel(destination, locale)
          : "";
        const description = `${t("app.turn_number", { turn: slot.turn })} · ${slot.cards.map((c) => (c.sides ? c.sides[c.side].map(label).join(" → ") : c.category === "movement" ? t("app.movement") : t("app.action"))).join(" + ") || t("app.empty")}`;
        return `<button class="slot ${slot.cards.length ? "filled" : "empty"} ${slot.turn === activeTurn ? "current" : ""} ${phaseFor(slot.turn) < ownPhase ? "locked" : ""} ${phaseFor(slot.turn) > ownPhase ? "future" : ""}" data-turn="${slot.turn}" ${slot.turn === activeTurn ? 'aria-current="step"' : ""} ${editable ? "" : "disabled"} title="${esc(description + (routeDescription ? " · " + routeDescription : ""))}" aria-label="${esc(description + (routeDescription ? " · " + routeDescription : ""))}">${firstShot && slot.turn === 2 ? `<span class="slot-arrival" title="${t("app.target_arrives_before_this_shot")}">${pictogram("down")}${t("app.arrival")}</span>` : ""}<span class="turn">${slot.turn} ${phaseFor(slot.turn) < ownPhase ? pictogram("lock") : ""}</span><span class="action">${slot.cards.map((c) => (c.sides ? c.sides[c.side].map(icon).join('<span class="double-sep" aria-hidden="true">›</span>') : pictogram(c.category === "movement" ? "move" : "cards"))).join(" + ") || pictogram("wait")}</span>${slot.cards.length && destination ? `<span class="planned-location" aria-hidden="true">${shipLocator([destination])}</span>` : ""}</button>`;
      })
      .join("");
    const editable = [...root.querySelectorAll('#program [data-turn]:not(:disabled)')]
      .map(button => Number(button.dataset.turn));
    // Do not erase a saved phase cursor just because its controls are hidden
    // during an introduction or while reviewing resolution.
    const insertionTurn = editable.length
      ? cursor.sync(`${crew}/${ownPhase}`, editable)
      : null;
    for (const button of root.querySelectorAll('#program [data-turn]:not(:disabled)')) {
      const active = Number(button.dataset.turn) === insertionTurn;
      button.classList.toggle('insertion', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (!basic && !firstShot && !energyLesson) {
      const lastTurn = resolution?.lastTurn ?? (view.mission.phaseEndsMs.length === 2 ? 7 : 12);
      const jumping = activeTurn > lastTurn;
      $("#program").insertAdjacentHTML("beforeend",
        `<div class="program-jump ${jumping ? "current" : ""}" ${jumping ? 'aria-current="step"' : ""} title="${t("app.jump_after_turn", { turn: lastTurn })}">${pictogram("ship")}<span>${t("app.jump")}</span>${resolution?.outcome?.survived ? pictogram("check") : ""}</div>`);
    }
    showPlannedPosition(previewTurn);
    $("#program").setAttribute(
      "aria-keyshortcuts",
      "ArrowLeft ArrowRight Backspace W",
    );
    $("#player-help").textContent = planning
      ? selected.length
        ? t("app.choose_a_turn_for_this_card")
        : ""
      : view.stage === "presence"
        ? t("app.ready_lasts_two_minutes_we_wait_until_everyone")
        : "";
    $("#controls").innerHTML = ["presence", "countdown"].includes(view.stage)
      ? button(
          own.ready ? "unready" : "ready",
          own.ready
            ? t("app.not_ready_yet")
            : !own.present
              ? t("app.connecting")
              : t("app.i_m_ready"),
          !view.players[seat] || !own.present,
          'class="primary"',
        )
      : planning
        ? `${(!g?.solo || view.untimed) && own.planningPhase < view.mission.phaseEndsMs.length ? button("advance-phase", t("app.next_phase"), own.finishedPlanning, view.untimed ? 'class="primary"' : "") : ""}${view.untimed && view.phase >= view.mission.phaseEndsMs.length ? button("finish-planning", t("app.lock_my_program"), own.finishedPlanning, !own.finishedPlanning ? 'class="primary"' : "") : ""}${g.dataCredits ? button("draw", `${t("app.draw")} +${g.dataCredits}`) : ""}${g.androidDataCredits ? button("draw-android", t("app.android_card") + ` +${g.androidDataCredits}`, !g.canDrawAndroid) : ""}`
        : view.stage === "resolution"
          ? `${!resolution?.outcome ? `<button data-command="resolve-turn" class="${autoMode === "all" ? "quiet" : "primary"} icon-label" title="${t("app.next_turn")}" ${seat !== 0 ? "disabled" : ""}>${pictogram(autoMode === "turn" ? "pause" : "right")}<span>${t(autoMode === "turn" ? "basics.pause" : "app.next_turn")}</span></button><button data-command="resolve" class="quiet icon-label" title="${t("app.next_resolution_step")}" ${seat !== 0 ? "disabled" : ""}>${pictogram("step")}<span>${t("app.next_step")}</span></button><button data-command="resolve-all" class="${autoMode === "all" ? "primary" : "quiet"} icon-label" title="${t(autoMode === "all" ? "basics.pause" : "app.auto_play")}" ${seat !== 0 ? "disabled" : ""}>${pictogram(autoMode === "all" ? "pause" : "forward")}<span>${t(autoMode === "all" ? "basics.pause" : "app.auto_play")}</span></button>${seat !== 0 ? `<small class="control-note">${t("app.captain_only_resolution")}</small>` : ""}` : ""}`
          : view.stage === "cancelled"
            ? '<button id="open-setup">' + t("app.new_session") + "</button>"
            : "";
    const preparing = ["presence", "countdown"].includes(view.stage);
    root.classList.toggle("preparing", preparing);
    $("#preparation").hidden = !preparing;
    $("#ready-help").textContent = preparing
      ? $("#player-help").textContent
      : "";
    $("#ready-controls").replaceChildren(
      ...(preparing ? [...$("#controls").childNodes] : []),
    );
    if (preparing) {
      const clockTag = view.untimed
        ? `<span class="prep-pill">${pictogram("clock")}${esc(t("app.untimed_badge"))}</span>`
        : `<span class="prep-pill">${pictogram("clock")}${duration(view.mission.phaseEndsMs.at(-1))}</span>`;
      $("#ready-help").innerHTML =
        `<div class="prep-mission-meta"><strong class="prep-mission-title">${esc(missionTitle(view.mission.title, locale))}</strong>${clockTag}</div><p class="prep-hint">${esc($("#player-help").textContent)}</p>`;
    }
    $("#crew").hidden = view.players.length === 1 && !preparing;
    const hand = [
      ...(g?.hand ?? []),
      ...(g?.androidCards ?? []).filter((c) => c.owner === crew),
    ];
    const grouped = [];
    for (const card of hand) {
      if (energyLesson && !card.sides.every(side =>
        side.length === 1 && ["A", "B", "lift"].includes(side[0]))) continue;
      if (
        teachingActions &&
        !card.sides.some(
          (side) => side.length === 1 && teachingActions.includes(side[0]),
        )
      )
        continue;
      const same = grouped.find(
        (c) =>
          c.kind === "normal" &&
          card.kind === "normal" &&
          JSON.stringify(
            teachingActions
              ? c.sides.filter(
                  (side) =>
                    side.length === 1 && teachingActions.includes(side[0]),
                )
              : c.sides,
          ) ===
            JSON.stringify(
              teachingActions
                ? card.sides.filter(
                    (side) =>
                      side.length === 1 && teachingActions.includes(side[0]),
                  )
                : card.sides,
            ),
      );
      if (same) same.count++;
      else grouped.push({ ...card, count: 1 });
    }
    if (energyLesson) grouped.sort((a, b) => JSON.stringify(a.sides).localeCompare(JSON.stringify(b.sides)));
    $("#selection-tools").innerHTML = (editable.length
      ? `<div class="program-edit-tools"><button id="program-wait" class="quiet icon-label" aria-keyshortcuts="W" title="${t('program.wait')}" aria-label="${t('program.wait')}" ${insertionTurn === null ? 'disabled' : ''}>${pictogram('wait')}<kbd>W</kbd></button><button id="program-clear" class="quiet icon-label" aria-keyshortcuts="Backspace" title="${t('program.clear')}" aria-label="${t('program.clear')}" ${cursor.eraseTurn(g.programs[crew]) === null ? 'disabled' : ''}>${pictogram('erase')}<kbd>⌫</kbd></button><small>${insertionTurn === null ? t('program.choose_turn') : t('program.selected_turn', {turn: insertionTurn})}</small></div>`
      : '') + (planning &&
      canOwn &&
      g.specializations.some(
        (s) => s && ["medic", "special-ops"].includes(s.name),
      )
        ? `<button id="combine" class="quiet icon-button" title="${t("app.combine_two_cards")}" aria-label="${t("app.combine_two_cards")}" aria-pressed="${combine}">${pictogram("combine")}</button>`
        : "");
    $("#card-help").textContent = selected
      .map((choice) => {
        const card = hand.find((c) => c.id === choice.id);
        return card?.sides[choice.side]
          .map((action) =>
            action.startsWith("special:")
              ? specialDescription(action, locale)
              : label(action),
          )
          .join(" → ");
      })
      .filter(Boolean)
      .join(" + ");
    $("#hand").innerHTML =
      planning && canOwn
        ? grouped
            .filter(
              (c) =>
                handFilter === "all" ||
                c.kind !== "normal" ||
                c.sides.some((side) =>
                  side.some((a) =>
                    handFilter === "move"
                      ? ["red", "blue", "lift"].includes(a)
                      : a === handFilter,
                  ),
                ),
            )
            .map(
              (c) =>
                `<div class="card ${c.kind}">${c.count > 1 ? `<span class="copies">×${c.count}</span>` : ""}${c.sides.map((side, index) => (teachingActions && !(side.length === 1 && teachingActions.includes(side[0])) ? "" : `<button ${view.tutorial?.timing && !view.tutorial.clockStarted && view.tutorial.scenario !== "deadline" ? "disabled" : ""} data-card="${esc(c.id)}" data-side="${index}" class="${side.length > 1 ? "double-side " : ""}${selected.some((s) => s.id === c.id && s.side === index) ? "selected" : ""}" aria-pressed="${selected.some((s) => s.id === c.id && s.side === index)}" title="${esc(side.map(label).join(" → "))}" aria-label="${esc(side.map(label).join(" → "))}">${side.map(icon).join('<span class="double-sep" aria-hidden="true">›</span>')}</button>`)).join("")}</div>`,
            )
            .join("")
        : "";
    $("#hand-filter").innerHTML =
      planning && canOwn && (grouped.length > 12 || handFilter !== "all")
        ? ["all", "A", "B", "C", "bots", "move"]
            .map(
              (f) =>
                `<button data-filter="${f}" class="quiet icon-button" aria-pressed="${handFilter === f}" title="${esc(f === "all" ? t("app.all_cards") : f === "move" ? t("app.movement_d9fd7b") : label(f))}" aria-label="${esc(f === "all" ? t("app.all_cards") : f === "move" ? t("app.movement_d9fd7b") : label(f))}">${f === "all" ? pictogram("cards") : f === "bots" ? pictogram("bots") : f === "move" ? pictogram("move") : pictogram(f)}</button>`,
            )
            .join("")
        : "";
    const teleporter = g.specializations[crew]?.name === "teleporter";
    $("#teleport").innerHTML =
      planning && canOwn && teleporter
        ? `<div class="token-controls"><label>${t("app.teleport")}<select id="teleport-from">${Array.from({ length: view.crewSize }, (_, id) => `<option value="${id}" ${g.teleportTokens[crew][0] === id ? "selected" : ""}>${t("app.crew_number", { number: id + 1 })}</option>`).join("")}</select></label><label>${t("app.to")}<select id="teleport-to">${Array.from({ length: view.crewSize }, (_, id) => `<option value="${id}" ${g.teleportTokens[crew][1] === id ? "selected" : ""}>${t("app.crew_number", { number: id + 1 })}</option>`).join("")}</select></label><button id="place-tokens" ${g.solo || view.transferClosesAt ? "" : "disabled"}>${t("app.set_tokens")}</button></div><small>${t("app.move_tokens_during_data_transfer_their_final_positions")}</small>`
        : "";
    $("#transfer").innerHTML =
      planning && view.transferClosesAt && !g.transferUsed
        ? view.players
            .filter((p) => p.seat !== seat)
            .map(
              (p) =>
                `<button data-transfer="${p.seat}" ${selected.length === 1 ? "" : "disabled"}>${t("app.send_to_seat", { seat: p.seat + 1 })}</button>`,
            )
            .join("")
        : "";
    const scoreBar = resolution?.outcome && !view.tutorial
      ? `<div class="score-summary ${resolution.outcome.survived ? "survived" : "lost"}" aria-label="${esc(t("app.score_summary", { score: resolution.outcome.score, threatPoints: resolution.outcome.threatPoints, visual: resolution.outcome.visual, penalties: resolution.outcome.penalties }))}"><span class="score-total" title="${esc(t("app.score"))}">${pictogram(resolution.outcome.survived ? "check" : "close")}<b>${resolution.outcome.score}</b></span>${symbol("impact", t("app.score_threat_points", { threatPoints: resolution.outcome.threatPoints }), `+${resolution.outcome.threatPoints}`)}${symbol("observation", t("app.score_visual_points", { visual: resolution.outcome.visual }), `+${resolution.outcome.visual}`)}${symbol("warning", t("app.score_penalty_points", { penalties: resolution.outcome.penalties }), `−${resolution.outcome.penalties}`)}</div>`
      : "";
    const stepStatus = resolution && !resolution.outcome
      ? `<p class="resolution-step-label">${resolution.turn > resolution.lastTurn ? t("app.final_threat_movement") : `${t("app.turn_number", { turn: resolution.turn })} · ${esc({ appear: t("app.appearances"), crew: t("app.crew_actions"), damage: t("app.damage"), threats: t("app.threat_actions"), computer: t("app.computer") }[resolution.step])}`}</p>`
      : "";
    $("#replay").innerHTML = resolution
      ? `${scoreBar}${stepStatus}<div class="replay-toolbar"><label class="replay-review"><span>${t("app.review_a_step")}</span><input id="replay-slider" type="range" min="0" max="${resolution.frames.length - 1}" value="${replayFrame ?? resolution.frames.length - 1}"></label><div class="replay-actions"><button id="replay-play" class="primary" ${resolution.frames.length < 2 ? "disabled" : ""}>${t(replay.playing ? "app.pause_replay" : "app.play_replay")}</button>${replayFrame !== null ? '<button id="live" class="quiet">' + t("app.back_to_live") + "</button>" : ""}</div></div>`
      : "";
    renderCampaign(g?.campaign);
    $("#announcements").innerHTML = resolution
      ? resolution.log
          .filter((_, i) => !frame || i < frame.logEnd)
          .map((e) => `<li>${e.turn > resolution.lastTurn ? t("app.jump") : `${t("app.turn_number", { turn: e.turn })}`} · ${esc(logText(e))}</li>`)
          .join("")
      : announcements
          .map(
            (e) =>
              `<li>${duration(e.at - view.missionStartAt)} · ${esc(announcement(e.event))}</li>`,
          )
          .join("");
    $("#ready-all").disabled = view.stage !== "presence";
    $("#next-event").disabled =
      !!view.tutorial || !["programming", "countdown"].includes(view.stage);
    $("#ready-all").hidden = $("#ready-all").disabled;
    $("#next-event").hidden = $("#next-event").disabled;
    $("#help").innerHTML =
      `<div class="pictogram-legend">${[
        ["laser", t("app.laser")],
        ["pulse", t("app.pulse")],
        ["shield", t("app.shield")],
        ["reactor", t("app.reactor")],
        ["fuel", t("app.fuel")],
        ["computer", t("app.computer")],
        ["bots", t("app.battlebots")],
        ["android", t("app.android")],
        ["interceptor", t("app.interceptors")],
        ["observation", t("app.visual_confirmation")],
        ["rocket", t("app.rocket")],
        ["hull", t("app.hit_points")],
      ]
        .map(([name, text]) => `<span>${pictogram(name)}${esc(text)}</span>`)
        .join("")}</div>` +
      `<p>${t("app.left_center_and_right_correspond_to_red_white")}</p>` +
      t("app.plan_choose_a_card_then_a_turn_click");
    navigation.sync();
    // The guide follows the same frame as the ship, including scrubbing/reset.
    host?.onDisplayedResolutionFrames?.(resolution?.frames.slice(0, (replayFrame ?? resolution.frames.length - 1) + 1) ?? []);
    if (!sameResolutionFrame) {
      renderedFrameKey = nextFrameKey;
      effects.afterRender(resolution, replayFrame ?? (resolution?.frames.length ?? 0) - 1, g?.programs ?? null);
    }
  }
  function threatEffectRows(th) {
    return Object.entries(th.effects ?? {})
      .filter(([, es]) => es.length)
      .map(([mark, es]) => {
        const appearance = checkpointAppearance(th, es);
        const badge = appearance
          ? `<span class="detail-mark-badge" title="${esc(mark)}" aria-label="${esc(mark)}">${pictogram(appearance.icon)}${appearance.value ? `<b>${esc(appearance.value)}</b>` : ""}</span>`
          : `<b>${esc(mark)}</b>`;
        return `<p class="threat-effect-row">${badge}<span>${es.map((e) => esc(effectDescription(e, locale, th))).join(" · ")}</span></p>`;
      })
      .join("");
  }
  function calledHtml(data) {
    if (!data) return "";
    const c = data.card;
    return `<div class="called-threat"><h4>${t("app.reinforcement")} · ${esc(c.name)}</h4><p>${c.hp} ♥ · ${c.shield} ⛨ · ${t("app.speed_value", { speed: c.speed })}${c.stations ? " · " + esc(c.stations.map((s) => stationLabel(s, locale)).join(", ")) + " · " + esc(label(c.repair)) : ""}</p>${traitDescriptions(
      c,
      locale,
    )
      .map((text) => `<p>${esc(text)}</p>`)
      .join("")}${threatEffectRows(c)}${calledHtml(data.calledCard)}</div>`;
  }
  function trackHtml(th, g) {
    const track = th.track ?? g.tracks[th.zone ?? "internal"];
    const pending = ["pending", "announced", "waiting"].includes(th.status);
    const external = th.position !== "internal";
    const context =
      (replayFrame !== null
        ? g.resolution?.frames[replayFrame]
        : g.resolution) ?? {};
    const finalTurn = g.resolution?.finalTurn ?? (view.mission.phaseEndsMs.length === 2 ? 8 : 13);
    const turnLabel = (turn) => turn === finalTurn
      ? t("app.final_threat_movement")
      : t("app.turn_number", { turn });
    const groups = forecastMovement(th, track, {
      ...context,
      finalTurn,
      outcome: replayFrame === null ? g.resolution?.outcome : null,
      threats:
        context.threats ?? g.threats.map((item) => ({ ...item, ...item.card })),
    });
    const projection = t(
      "app.forecast_without_crew_intervention_includes_the_threat_s",
    );
    const r3Count = Math.max(0, track.length - 10);
    const r2Count = Math.min(5, Math.max(0, track.length - 5));
    const r1Count = Math.min(5, track.length);
    const rangePrefix = locale.startsWith("fr") ? "P" : "R";
    const bandLabel = (r, count) =>
      count <= 3 ? `${rangePrefix}${r}` : t("app.range_band", { range: r });
    const rangeBands = external
      ? `<div class="track-ranges">${r3Count ? `<span class="range-band range-3" style="grid-column:1 / span ${r3Count}" title="${esc(t("app.range_band", { range: 3 }))}">${esc(bandLabel(3, r3Count))}</span>` : ""}${r2Count ? `<span class="range-band range-2" style="grid-column:${r3Count + 1} / span ${r2Count}" title="${esc(t("app.range_band", { range: 2 }))}">${esc(bandLabel(2, r2Count))}</span>` : ""}${r1Count ? `<span class="range-band range-1" style="grid-column:${r3Count + r2Count + 1} / span ${r1Count}" title="${esc(t("app.range_band", { range: 1 }))}">${esc(bandLabel(1, r1Count))}</span>` : ""}</div>`
      : "";
    return `<div class="approach-track"><div class="track-distance" style="--track-length:${track.length}">${rangeBands}<div class="track" aria-label="${t("app.approach_track")}">${Array.from(
      { length: track.length },
      (_, i) => track.length - i,
    )
      .map((n) => {
        const mark = track.marks.find(([position]) => position === n)?.[1];
        const effects = th.effects?.[mark] ?? [];
        const appearance = checkpointAppearance(th, effects);
        const groupIndex = groups.findIndex((group) =>
          group.positions.includes(n),
        );
        const group = groups[groupIndex];
        const range = Math.min(3, Math.ceil(n / 5));
        const spaceInfo = external
          ? t("app.distance_range", { space: n, range })
          : t("app.space_number", { space: n });
        const markInfo =
          mark && effects.length
            ? `${mark}: ${effects.map((effect) => effectDescription(effect, locale, th)).join(" · ")}`
            : "";
        const phaseNote = group?.phasedOut
          ? ` · ${t("app.phased_out")}`
          : group?.stealthed
            ? ` · ${t("app.stealth_badge")}`
            : "";
        const description = `${spaceInfo}${markInfo ? ` · ${markInfo}` : ""}${group ? ` · ${turnLabel(group.turn)}${phaseNote}` : ""}`;
        const current = !pending && th.positionOnTrack === n;
        const rangeDivider = external && (n === 11 || n === 6);
        const showNum = n === track.length || n === 10 || n === 5 || n === 1;
        return `<span title="${esc(description)}" aria-label="${esc(description)}" ${current ? 'aria-current="step"' : ""} ${group ? `data-forecast-turn="${group.turn}"` : ""} class="${current ? "current" : ""} ${pending && n === track.length ? "entry" : ""} ${appearance ? "mark effect-mark" : ""} ${rangeDivider ? "range-divider" : ""} ${group?.phasedOut ? "phased-out" : ""} ${group?.stealthed ? "stealthed" : ""} ${group ? `forecast-cell forecast-tone-${groupIndex % 2} ${n === group.positions[0] ? "forecast-start" : ""} ${n === group.positions.at(-1) ? "forecast-end" : ""}` : ""}">${appearance ? `<span class="mark-effect ${appearance.value ? "" : "icon-only"}">${pictogram(appearance.icon)}${appearance.value ? `<b>${esc(appearance.value)}</b>` : ""}</span>` : showNum ? `<i class="space-num" aria-hidden="true">${n}</i>` : ""}${current ? '<i class="threat-token" aria-hidden="true"></i>' : ""}</span>`;
      })
      .join(
        "",
      )}</div>${groups.length ? `<div class="track-turns" aria-label="${esc(projection)}"><small title="${esc(projection)}">${t("app.turn")}</small>${groups.map((group, i) => { const stateNote = group.phasedOut ? ` · ${t("app.phased_out")}` : group.stealthed ? ` · ${t("app.stealth_badge")}` : ""; const tip = `${turnLabel(group.turn)} · ${translateCount(locale, "app.spaces_count", group.positions.length)}${stateNote}`; return `<span class="forecast-tone-${i % 2} ${group.phasedOut ? "phased-out" : ""} ${group.stealthed ? "stealthed" : ""}" style="grid-column:${track.length - group.positions[0] + 1} / span ${group.positions.length}" title="${esc(tip)}" aria-label="${esc(tip)}">${group.turn === finalTurn ? pictogram("ship") : group.turn}</span>`; }).join("")}</div>` : ""}</div>${pictogram("ship")}</div>`;
  }
  function logText(e) {
    return eventDescription(
      e,
      locale,
      view.game.resolution?.frames.at(-1)?.threats ?? view.game.threats,
    );
  }
  function setupCrewSize() {
    return (
      Number($("#crew-size").value) || Math.max(4, Number($("#players").value))
    );
  }
  function setupSpecialists() {
    const previous = [...root.querySelectorAll("#specialists select")].map(
      (s) => s.value,
    );
    const careers = $("#careers-enabled").value === "1";
    const seats = [...root.querySelectorAll("#career-seats select")].map(
      (s) => s.value,
    );
    $("#career-seats").innerHTML = careers
      ? Array.from(
          { length: Number($("#players").value) },
          (_, id) =>
            `<label>${t("app.player_number", { number: id + 1 })}<select id="career-seat-${id}" data-career-seat="${id}"><option value="">${t("app.choose_explorer")}</option>${(
              view?.explorers ?? []
            )
              .filter((e) => !e.dead && !e.activeRun)
              .map(
                (e) =>
                  `<option value="${e.id}" ${seats[id] === e.id ? "selected" : ""}>${esc(e.name)} · ${e.level}</option>`,
              )
              .join("")}</select></label>`,
        ).join("")
      : "";
    const assigned = [...root.querySelectorAll("#career-seats select")].map(
      (s) => view?.explorers.find((e) => e.id === s.value),
    );
    $("#specialization").disabled = careers;
    $("#specialists").innerHTML =
      careers || Number($("#specialization").value)
        ? Array.from({ length: setupCrewSize() }, (_, id) => {
            let choices = Object.keys(names).map((name) => ({
              name,
              level: Number($("#specialization").value),
            }));
            if (careers) {
              const owners =
                id < assigned.length && assigned.length > 1
                  ? [assigned[id]]
                  : assigned;
              choices = Object.keys(names)
                .map((name) => ({
                  name,
                  level: Math.max(
                    0,
                    ...owners.map((e) => e?.specializations[name] ?? 0),
                  ),
                }))
                .filter((s) => s.level);
            }
            const selected = previous[id] ?? (careers ? "" : choices[id]?.name);
            return `<label>${t("app.crew_number", { number: id + 1 })}<select id="specialist-${id}">${careers ? `<option value="">${t("app.no_specialization")}</option>` : ""}${choices.map((s) => `<option value="${s.name}" data-level="${s.level}" ${selected === s.name ? "selected" : ""}>${esc(specialName(s.name))} ${careers ? s.level : ""}</option>`).join("")}</select></label>`;
          }).join("")
        : "";
    navigation.syncChoices();
  }
  for (const id of [
    "players",
    "specialization",
    "crew-size",
    "careers-enabled",
  ])
    $("#" + id).addEventListener("change", setupSpecialists);
  $("#career-seats").addEventListener("change", setupSpecialists);
  async function localPost(path, body) {
    if (host) {
      if (host.tutorialPost) return host.tutorialPost(path, body);
      if (path === "/api/campaign-next") return command("campaign-next", body);
      if (path === "/api/career") {
        if (body.id && body.id !== view.careerIds[seat])
          throw Error("Choose your own explorer");
        const { type, id, ...rest } = body;
        return command("career", { action: type, ...rest });
      }
      throw Error("Use the BGS table to start another game");
    }
    const response = await fetch(`${path}?seat=${seat}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const next = await response.json();
    if (!response.ok) throw Error(next.error);
    render(next, true);
    return next;
  }
  function renderCampaign(c) {
    if (!c) {
      $("#campaign").innerHTML = "";
      return;
    }
    let content = `<h3>${t("app.campaign")} · ${c.missions.length}/${c.limit}</h3>`;
    if (c.stage === "decision")
      content += `<p>${t("app.continuing_requires_everyone_s_agreement_returning_ends_the")}</p><button id="campaign-continue" ${c.votes.includes(seat) ? "disabled" : ""}>${t("app.continue")}</button> <button id="campaign-return">${t("app.return_to_base")}</button>`;
    if (c.stage === "repairs") {
      const may =
        view.game.solo ||
        c.repairCursor === seat ||
        c.repairCursor >= view.players.length;
      content += `<p>${t("app.repair_for_crew")} ${c.repairCursor + 1}</p>`;
      for (const [zone, tiles] of Object.entries(c.carried.zones))
        for (const tile of tiles)
          content += `<button data-repair-zone="${zone}" data-repair-tile="${tile}" ${!may || c.repairedZones[zone] >= 2 ? "disabled" : ""}>${esc(zoneName(zone))} · ${esc(tile)}</button> `;
      c.carried.disabledBots.forEach((disabled, bot) => {
        if (disabled)
          content += `<button data-repair-bot="${bot}" ${may ? "" : "disabled"}>♟ ${bot + 1}</button>`;
      });
      content += `<button id="repair-skip" ${may ? "" : "disabled"}>${t("app.skip_repair")}</button>`;
    }
    if (c.stage === "ready" && host)
      content += `<label>${t("app.next_mission")}<select id="campaign-mission">${host.missions
        .filter((m) => /^(realmission|double)/.test(m.id))
        .map(
          (m) =>
            `<option value="${m.id}" ${m.id === view.mission.id ? "selected" : ""}>${esc(missionTitle(m.title, locale))}</option>`,
        )
        .join("")}</select></label>`;
    if (c.stage === "ready")
      content += `<p>${t("app.next_mission_the_one_selected_in_setup")}</p><label>${t("app.if_one_battlebot_squad_remains")}<select id="campaign-bots"><option value="red-lower">${stationLabel("red-lower", locale)}</option><option value="blue-upper">${stationLabel("blue-upper", locale)}</option></select></label><button id="campaign-next" ${seat === 0 ? "" : "disabled"}>${t("app.next_mission_bda8db")}</button>`;
    if (c.outcome)
      content += `<p>${t("app.campaign_score")} : <strong>${c.outcome.score}</strong></p>`;
    $("#campaign").innerHTML = content;
  }
  function renderCareers(next) {
    const k = JSON.stringify([locale, next.explorers]);
    if (k === careerKey) return;
    careerKey = k;
    $("#explorers").innerHTML = (next.explorers ?? [])
      .map((e) => {
        const spent = Object.values(e.specializations).reduce(
            (n, v) => n + v,
            0,
          ),
          unspent = e.level - spent;
        const learn =
          unspent && !e.activeRun && !e.dead && (!host || e.editable)
            ? `<p>${unspent} ${t("app.level_s_to_assign")}</p>${Object.keys(
                names,
              )
                .map(
                  (name) =>
                    `<button data-learn="${name}" data-explorer="${e.id}" ${(e.specializations[name] ?? 0) >= 3 || ((e.specializations[name] ?? 0) >= 1 && spent + 1 < 3) || ((e.specializations[name] ?? 0) >= 2 && spent + 1 < 6) ? "disabled" : ""}>${esc(specialName(name))} ${(e.specializations[name] ?? 0) + 1}</button>`,
                )
                .join(" ")}`
            : "";
        const claims =
          !e.activeRun && !e.dead && e.eligible.length && (!host || e.editable)
            ? `<p><a target="_blank" rel="noopener" href="https://filemanager.czechgames.com/storage/files/space-alert-the-new-frontier/other-downloads/achievements/space-alert-2-achievements-${locale === "fr" ? "fr" : "en"}.pdf">${t("app.official_achievement_requirements")}</a></p><label><input type="checkbox" data-agrees="${e.id}">${t("app.requirements_checked_crew_agrees_where_required")}</label><select id="claim-${e.id}" aria-label="${t("app.achievement")}" data-claim-choice="${e.id}">${e.eligible.map((a) => `<option value="${a.id}">${esc(a.name)} · +${a.xp}</option>`).join("")}</select><button data-claim="${e.id}">${t("app.record_achievement")}</button>`
            : "";
        return `<article class="explorer-card" data-explorer="${e.id}"><h3>${esc(e.name)} · ${t("app.level")} ${e.level} · ${e.xp} XP ${e.dead ? "†" : e.activeRun ? "· " + t("app.on_mission") : ""}</h3><p>${e.cloning ? t("app.cloning_enabled") : t("app.hardcore")} · ${e.clones} ${t("app.clone_s")}</p><p>${Object.entries(
          e.specializations,
        )
          .map(([n, l]) => `${esc(specialName(n))} ${l}`)
          .join(
            " · ",
          )}</p>${!e.cloning && !e.activeRun && !e.dead && (!host || e.editable) ? `<button data-consent="${e.id}">${t("app.consent_to_cloning")}</button>` : ""}${learn}${claims}${
          host &&
          e.editable &&
          view.stage === "presence" &&
          !view.players[seat]?.ready
            ? e.dead
              ? `<button data-new-explorer="${e.id}">${t("app.new_explorer")}</button>`
              : Object.keys(e.specializations)
                  .map(
                    (n) =>
                      `<button data-equip="${n}">${t("app.choose")} ${esc(specialName(n))}</button>`,
                  )
                  .join(" ")
            : ""
        }<ol>${e.runs
          .slice(-5)
          .map(
            (r) =>
              `<li>${r.survived ? "✓" : "✕"} ${r.score} · +${r.xp} XP</li>`,
          )
          .join("")}</ol></article>`;
      })
      .join("");
    setupSpecialists();
  }
  $("#create-explorer").addEventListener("submit", (e) => {
    e.preventDefault();
    perform(async () => {
      await localPost("/api/career", {
        type: "create",
        name: $("#explorer-name").value,
        cloning: $("#explorer-cloning").value === "1",
      });
      $("#explorer-name").value = "";
    });
  });
  async function command(type, extra = {}, target = seat) {
    if (replayFrame !== null) return; // Reviewing never sends engine commands.
    if (host) {
      if (target !== seat || seat < 0)
        throw Error("Only your own seat can send commands");
      const result = await host.command({
        type,
        sequence: view.nextSequence,
        ...extra,
      });
      if (type === "program") cue("place");
      if (type === "remove") cue("remove");
      return result;
    }
    const s =
      target === seat
        ? view
        : await fetch(`/api/state?seat=${target}`).then((r) => r.json());
    const result = await fetch(`/api/command?seat=${target}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, sequence: s.nextSequence, ...extra }),
    }).then((r) => r.json());
    if (target === seat) render(result.view);
    if (!result.accepted) throw Error(result.error);
    if (type === "program") cue("place");
    if (type === "remove") cue("remove");
  }
  async function perform(fn) {
    pending = true;
    $("#error").textContent = "";
    try {
      await fn();
    } catch (e) {
      const error = $("#error");
      if (error) error.textContent = e.message;
    } finally {
      pending = false;
    }
  }
  async function refresh() {
    if (host) return;
    if (pending) return;
    try {
      const next = await fetch(`/api/state?seat=${seat}`).then((r) => r.json());
      render(next);
      $("#connection").textContent = "";
    } catch {
      $("#connection").textContent = t("app.reconnecting");
    }
  }
  let nextAutoAt = 0;
  intervals.push(setInterval(() => {
    if (!autoMode || pending || performance.now() < nextAutoAt || effects.busy() || root.ownerDocument.hidden) return;
    const res = view?.game?.resolution;
    if (seat !== 0 || view?.stage !== "resolution" || res?.outcome || replayFrame !== null) {
      autoMode = null;
      rerender();
      return;
    }
    if (autoMode === "turn" && res?.step === "appear") {
      autoMode = null;
      rerender();
      return;
    }
    void perform(async () => {
      try {
        await command("resolve");
        const nextRes = view?.game?.resolution;
        nextAutoAt = performance.now() + (nextRes?.step === "damage" ? 160 : 380);
        if (autoMode === "turn" && (nextRes?.step === "appear" || nextRes?.outcome)) {
          autoMode = null;
          rerender();
        }
      } catch (error) {
        autoMode = null;
        rerender();
        throw error;
      }
    });
  }, 100));
  function rerender() {
    if (view) render(view, true);
  }
  const editableTurns = () =>
    [...root.querySelectorAll("#program [data-turn]:not(:disabled)")]
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => Number(button.dataset.turn));
  async function placeCard(turn, cards) {
    const owner = crew;
    await command("program", {
      crew: owner,
      turn,
      slotVersion: view.game.programs[owner][turn - 1].revision,
      cards,
    });
    cursor.advance(turn);
    selected = [];
    previewTurn = turn;
    rerender();
  }
  async function clearTurn(turn) {
    if (turn === null) return;
    const slot = view.game.programs[crew][turn - 1];
    if (slot.cards.length)
      await command('remove', { crew, turn, slotVersion: slot.revision });
    cursor.select(turn);
    selected = [];
  }
  async function waitTurn() {
    const turn = cursor.turn;
    if (turn === null) return;
    await clearTurn(turn);
    cursor.advance(turn);
    rerender();
  }
  async function eraseTurn() {
    await clearTurn(cursor.eraseTurn(view.game.programs[crew]));
    rerender();
  }
  const handlePlanningKey = (event) => {
    if (
      ![
        "Enter",
        "Backspace",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "w",
        "W",
      ].includes(event.key) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (event.shiftKey && event.key !== "W")
    )
      return;
    if (
      event.target.closest?.(
        "input, textarea, select, [contenteditable]:not([contenteditable=false]), dialog",
      )
    )
      return;
    if (root.querySelector("dialog[open]")) return;
    if (event.key === "Enter") {
      const run =
        $("#basics-run") ??
        $('[data-guide="run"]') ??
        $('[data-guide="timeout"]');
      if (!run || !run.getClientRects().length) return;
      event.preventDefault();
      if (!run.disabled && !pending && !event.repeat) run.click();
      return;
    }
    const editable = editableTurns();
    if (!editable.length) return;
    event.preventDefault();
    if (pending || event.repeat) return;
    if (event.key.toLowerCase() === "w") {
      perform(waitTurn);
      return;
    }
    if (event.key !== "Backspace") {
      const idx = editable.indexOf(cursor.turn ?? editable[0]);
      const nextIdx =
        event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? idx - 1
          : idx + 1;
      if (nextIdx >= 0 && nextIdx < editable.length) {
        cursor.select(editable[nextIdx]);
        cue("select");
        rerender();
      }
      return;
    }
    perform(eraseTurn);
  };
  root.ownerDocument.addEventListener("keydown", handlePlanningKey);
  listenRoot("click", (e) => {
    if (e.target.closest("#latest")) {
      if (activeToast && !activeToast.sticky) {
        clearTimeout(toastTimer);
        activeToast = null;
        rerender();
      }
      return;
    }
    const el = e.target.closest("button");
    if (host && ["ready-all", "next-event", "open-setup"].includes(el?.id))
      return;
    if (!el || pending) return;
    if (el.id === 'program-wait' || el.id === 'program-clear') {
      perform(el.id === 'program-wait' ? waitTurn : eraseTurn);
      return;
    }
    if (el.id === "open-setup") {
      navigation.openPanel("setup");
      return;
    }
    if (el.id === "basics-start" || el.dataset.basicsPick) {
      cue("select");
      if (el.id === "basics-start") basicsStarted = true;
      else
        basicsPicked =
          basicsPicked === el.dataset.basicsPick
            ? false
            : el.dataset.basicsPick;
      rerender();
      return;
    }
    if (el.dataset.basicsTurn) {
      const turn = Number(el.dataset.basicsTurn);
      if (turn > 2) return;
      perform(async () => {
        if (!basicsPicked) {
          await command("remove", {
            crew: 0,
            turn,
            slotVersion: view.game.programs[0][turn - 1].revision,
          });
          return;
        }
        const action = basicsPicked;
        const card = view.game.hand.find((c) =>
          c.sides.some((s) => s.length === 1 && s[0] === action),
        );
        if (!card) throw Error(t("app.card_unavailable"));
        basicsPicked = false;
        await command("program", {
          crew: 0,
          turn,
          slotVersion: view.game.programs[0][turn - 1].revision,
          cards: [
            {
              id: card.id,
              side: card.sides.findIndex(
                (s) => s.length === 1 && s[0] === action,
              ),
            },
          ],
        });
      });
      return;
    }
    if (el.id === "lesson-deadline" && host?.tutorial) {
      perform(() => localPost("/api/lesson-deadline", {}));
      return;
    }
    if (el.id === "lesson-clock") {
      perform(() =>
        localPost("/api/lesson-clock", {
          running: !view.tutorial.clockRunning,
        }),
      );
      return;
    }
    if (el.id === "basics-plan") {
      if (view.stage === "resolution")
        perform(async () => {
          basicsStarted = true;
          basicsPicked = false;
          await localPost("/api/lesson-back", {});
        });
      return;
    }
    if (el.id === "basics-run" || el.id === "basics-execute") {
      if (view.stage === "resolution") return;
      perform(async () => {
        while (view.stage === "programming")
          await localPost("/api/lesson-next", {});
        cue("start");
        rerender();
      });
      return;
    }
    if (el.dataset.lesson) {
      if (host?.tutorial) {
        host.openLesson(el.dataset.lesson);
        return;
      }
      if (!host) {
        location.assign(
          `/learn?chapter=${encodeURIComponent(el.dataset.lesson)}&locale=${locale}`,
        );
        return;
      }
      perform(async () => {
        seat = 0;
        crew = 0;
        selected = [];
        replay.pause();
        effects.reset();
        replayFrame = null;
        basicsStarted = false;
        basicsPicked = false;
        await localPost("/api/lesson", { lesson: el.dataset.lesson });
        navigation.closePanel();
        $(
          view.tutorial?.basics ? "#basics-guide" : "#lesson-guide",
        ).scrollIntoView({ block: "start" });
      });
      return;
    }
    if (el.id === "lesson-next") {
      perform(() => localPost("/api/lesson-next", {}));
      return;
    }
    if (el.dataset.filter) {
      handFilter = el.dataset.filter;
      rerender();
      return;
    }
    if (el.dataset.pickAction) {
      handFilter = el.dataset.pickAction;
      selected = [];
      navigation.closePanel();
      rerender();
      $("#hand-filter").scrollIntoView({ block: "center" });
      return;
    }
    if (el.id === "campaign-continue" || el.id === "campaign-return") {
      perform(() =>
        command("campaign-vote", { continue: el.id === "campaign-continue" }),
      );
      return;
    }
    if (
      el.dataset.repairZone ||
      el.dataset.repairBot !== undefined ||
      el.id === "repair-skip"
    ) {
      perform(() =>
        command("campaign-repair", {
          crew: view.game.campaign.repairCursor,
          ...(el.id === "repair-skip"
            ? { skip: true }
            : el.dataset.repairBot !== undefined
              ? { bot: Number(el.dataset.repairBot) }
              : { zone: el.dataset.repairZone, tile: el.dataset.repairTile }),
        }),
      );
      return;
    }
    if (el.id === "campaign-next") {
      perform(async () => {
        replay.pause();
        effects.reset();
        replayFrame = null;
        selected = [];
        await localPost("/api/campaign-next", {
          mission: (host ? $("#campaign-mission") : $("#mission")).value,
          difficulty: $("#difficulty").value.split(",").map(Number),
          seriousDifficulty: $("#serious-difficulty")
            .value.split(",")
            .map(Number),
          botStation: $("#campaign-bots").value,
        });
      });
      return;
    }
    if (el.dataset.equip) {
      perform(() =>
        command("career", {
          action: "specialization",
          specialization: el.dataset.equip,
          crew: seat,
        }),
      );
      return;
    }
    if (el.dataset.newExplorer) {
      perform(() => command("career", { action: "new" }));
      return;
    }
    if (el.dataset.learn) {
      perform(() =>
        localPost("/api/career", {
          type: "learn",
          id: el.dataset.explorer,
          specialization: el.dataset.learn,
        }),
      );
      return;
    }
    if (el.dataset.consent) {
      perform(() =>
        localPost("/api/career", { type: "consent", id: el.dataset.consent }),
      );
      return;
    }
    if (el.dataset.claim) {
      perform(() => {
        const id = el.dataset.claim;
        const agrees = root.querySelector(`[data-agrees="${id}"]`).checked;
        if (!agrees)
          throw Error(
            t("app.check_the_achievement_requirements_before_recording_it"),
          );
        return localPost("/api/career", {
          type: "claim",
          id,
          runId: view.explorers.find((e) => e.id === id).runs.at(-1).id,
          achievement: root.querySelector(`[data-claim-choice="${id}"]`).value,
          crewAgrees: agrees,
        });
      });
      return;
    }
    if (el.id === "combine") {
      combine = !combine;
      selected = [];
      rerender();
      return;
    }
    if (el.id === "place-tokens") {
      perform(() =>
        command("teleport", {
          crew,
          from: Number($("#teleport-from").value),
          to: Number($("#teleport-to").value),
        }),
      );
      return;
    }
    if (el.dataset.card) {
      cue("select");
      const choice = { id: el.dataset.card, side: Number(el.dataset.side) };
      if (e.shiftKey || combine)
        selected = [
          ...selected.filter((c) => c.id !== choice.id),
          choice,
        ].slice(-2);
      else {
        const turn = cursor.turn;
        if (turn !== null && editableTurns().includes(turn)) {
          perform(() => placeCard(turn, [choice]));
          return;
        }
        selected = selected.some(
          (c) => c.id === choice.id && c.side === choice.side,
        )
          ? []
          : [choice];
      }
      rerender();
      return;
    }
    if (el.dataset.turn) {
      const turn = Number(el.dataset.turn);
      cursor.select(turn);
      if (selected.length) perform(() => placeCard(turn, selected));
      else { cue('select'); rerender(); }
      return;
    }
    if (el.dataset.command) {
      const type = el.dataset.command;
      const isResolutionCommand = ["resolve", "resolve-turn", "resolve-all"].includes(type);
      if (replayFrame !== null) {
        if (!isResolutionCommand) return;
        replay.pause();
        effects.reset();
        replayFrame = null;
      }
      if (type === "resolve-all") {
        autoMode = autoMode === "all" ? null : "all";
        rerender();
        return;
      }
      if (type === "resolve-turn") {
        if (autoMode === "turn") {
          autoMode = null;
          rerender();
          return;
        }
        autoMode = "turn";
        rerender();
        perform(async () => {
          try {
            await command("resolve");
            const nextRes = view?.game?.resolution;
            if (nextRes?.step === "appear" || nextRes?.outcome) {
              autoMode = null;
              rerender();
            }
          } catch (error) {
            autoMode = null;
            rerender();
            throw error;
          }
        });
        return;
      }
      if (type === "resolve") autoMode = null;
      perform(async () => {
        if (
          type === "advance-phase" &&
          !confirm(t("app.this_permanently_locks_the_current_phase_continue"))
        )
          return;
        await command(
          type === "draw-android" ? "draw" : type,
          type === "draw-android" ? { android: true } : {},
        );
      });
      return;
    }
    if (el.dataset.transfer) {
      perform(async () => {
        await command("transfer", {
          card: selected[0]?.id,
          to: Number(el.dataset.transfer),
        });
        selected = [];
        rerender();
      });
      return;
    }
    if (el.id === "sound") {
      sound = !sound;
      updateSound();
      audio?.enable(sound);
      if (sound) cue("select");
    }
    if (el.id === "ready-all")
      perform(async () => {
        for (const p of view.players)
          if (!p.ready) await command("ready", {}, p.seat);
        await refresh();
      });
    if (el.id === "next-event")
      perform(async () => {
        const result = await fetch(`/api/advance?seat=${seat}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }).then((r) => r.json());
        render(result);
      });
    if (el.id === "replay-play") {
      autoMode = null;
      if (replay.playing) replay.pause();
      else {
        effects.reset(); // Establish a silent starting frame, then animate adjacent frames.
        replay.play();
      }
      rerender();
    }
    if (el.id === "live") {
      replay.pause();
      effects.reset();
      replayFrame = null;
      rerender();
    }
  });
  $("#seat").addEventListener("change", (e) => {
    seat = Number(e.target.value);
    crew = seat;
    selected = [];
    key = "";
    history.replaceState(null, "", `?seat=${seat}&locale=${locale}`);
    refresh();
  });
  $("#program-crew").addEventListener("change", (e) => {
    crew = Number(e.target.value);
    selected = [];
    rerender();
  });
  // Stop immediately while dragging; commit the selected frame on change so
  // rendering does not replace the range input underneath the pointer.
  listenRoot("input", (e) => {
    if (e.target.id === "replay-slider") {
      replay.pause();
      autoMode = null;
      effects.reset();
    }
  });
  listenRoot("change", (e) => {
    if (e.target.id === "replay-slider") {
      replay.pause();
      autoMode = null;
      effects.reset();
      const val = Number(e.target.value);
      const latest = (view?.game?.resolution?.frames.length ?? 0) - 1;
      replayFrame = latest >= 0 && val >= latest ? null : val;
      rerender();
    }
  });
  $("#new-session").addEventListener("submit", (e) => {
    e.preventDefault();
    perform(async () => {
      const players = Number($("#players").value),
        level = Number($("#specialization").value),
        specializations =
          level || $("#careers-enabled").value === "1"
            ? [...root.querySelectorAll("#specialists select")].map((select) =>
                select.value
                  ? {
                      name: select.value,
                      level:
                        $("#careers-enabled").value === "1"
                          ? Number(select.selectedOptions[0].dataset.level)
                          : level,
                    }
                  : null,
              )
            : [];
      const res = await fetch(`/api/new?seat=${seat}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          players,
          mission: $("#mission").value,
          crewSize: setupCrewSize(),
          untimed: $("#untimed-mode").value === "1",
          careerIds:
            $("#careers-enabled").value === "1"
              ? [...root.querySelectorAll("#career-seats select")].map(
                  (s) => s.value,
                )
              : [],
          gameOptions: {
            specializations,
            threatExpansion: $("#threat-expansion").value === "1",
            difficulty: $("#difficulty").value.split(",").map(Number),
            seriousDifficulty: $("#serious-difficulty")
              .value.split(",")
              .map(Number),
            campaignLimit: Number($("#campaign-limit").value),
          },
        }),
      });
      const next = await res.json();
      if (!res.ok) throw Error(next.error);
      replay.pause();
      effects.reset();
      replayFrame = null;
      selected = [];
      crew = seat;
      render(next);
      navigation.closePanel();
    });
  });
  if (!host) intervals.push(setInterval(refresh, 650));
  intervals.push(
    setInterval(() => {
      if (!view) return;
      const paused = view.tutorial && !view.tutorial.clockRunning;
      const elapsed = performance.now() - received;
      const now = view.serverNow + (paused ? 0 : elapsed);
      const phaseCount = view.mission?.phaseEndsMs?.length ?? 0;
      const phaseEnd =
        view.stage === "programming" && phaseCount
          ? view.missionStartAt +
            (view.mission.phaseEndsMs[Math.min(view.phase - 1, phaseCount - 1)] ??
              view.mission.phaseEndsMs.at(-1))
          : null;
      const missionEnd =
        view.stage === "programming" && phaseCount
          ? view.missionStartAt + view.mission.phaseEndsMs.at(-1)
          : null;
      const end =
        view.stage === "presence"
          ? view.players[seat]?.readyUntil
          : view.stage === "countdown"
            ? view.missionStartAt
            : view.stage === "programming"
              ? phaseEnd
              : now;
      const practiceTime = $("[data-practice-time]");
      if (practiceTime) {
        const text = practiceClockText(view, locale, elapsed);
        if (practiceTime.textContent !== text) practiceTime.textContent = text;
      }
      const phaseTime = $("[data-practice-phase]");
      if (phaseTime && view.stage === "programming") {
        const text = t("phases.deadline", {
          phase: view.phase,
          time: duration(
            view.missionStartAt + view.mission.phaseEndsMs[view.phase - 1] - now,
          ),
        });
        if (phaseTime.textContent !== text) phaseTime.textContent = text;
      }
      if (view.stage === "countdown" && view.missionStartAt) {
        const remaining = Math.ceil((view.missionStartAt - now) / 1000);
        if (remaining > 0 && remaining !== lastCountdownSecond) {
          lastCountdownSecond = remaining;
          if (!root.ownerDocument.hidden)
            cue(remaining <= 3 ? "countdown-final" : "countdown");
        }
      } else {
        lastCountdownSecond = null;
      }
      const untimedPlanning = view.stage === "programming" && !!view.untimed;
      const hideClock = ["resolution", "cancelled"].includes(view.stage);
      $("#clock").hidden = hideClock;
      $("#clock-caption").hidden = hideClock;
      $("#clock").textContent = hideClock
        ? ""
        : untimedPlanning
          ? t("app.untimed_badge")
          : paused
            ? t("app.paused_afa0b8")
            : view.stage === "presence" && !view.players[seat]?.ready
              ? t("app.waiting_bade46")
              : duration((end ?? now) - now);
      $("#clock-caption").textContent = view.tutorial
        ? ""
        : untimedPlanning
          ? `${t("app.phase_progress", { phase: view.phase, total: phaseCount })}`
          : view.stage === "programming"
            ? view.phase < phaseCount
              ? t("app.phase_locks_total", {
                  phase: view.phase,
                  total: duration((missionEnd ?? now) - now),
                })
              : t("app.until_jump")
            : view.stage === "presence"
              ? view.players[seat]?.ready
                ? t("app.ready_for")
                : ""
              : "";
    }, 100),
  );
  function fillMissions(missions) {
    $("#mission").innerHTML = missions
      .map(
        (m) =>
          `<option value="${m.id}" ${m.id === "realmission1" ? "selected" : ""}>${esc(missionTitle(m.title, locale))}</option>`,
      )
      .join("");
  }
  setupSpecialists();
  if (host) {
    root.classList.add("bgs-hosted");
    fillMissions(host.missions);
    $("#connection").textContent = "";
    $(".brand").removeAttribute("href");
  } else {
    void (async () => {
      lessons = await fetch("/api/lessons").then((r) => r.json());
      fillMissions(await fetch("/api/missions").then((r) => r.json()));
      await refresh();
    })();
  }
  return {
    isAnimating: () => effects.busy() || replayFrame !== null,
    resetTutorial() {
      previewTurn = null;
      cursor.reset();
      $("#error").textContent = "";
      basicsPicked = false;
      basicsStarted = false;
      selected = [];
      autoMode = null;
      replay.pause();
      effects.reset();
      renderedFrameKey = null;
      replayFrame = null;
      key = "";
    },
    render(next) {
      if (host && next.bgs?.settings) {
        $("#mission").value = next.bgs.settings.mission ?? next.mission.id;
        $("#difficulty").value = next.bgs.settings.difficulty ?? "1,2";
        $("#serious-difficulty").value =
          next.bgs.settings.seriousDifficulty ??
          next.bgs.settings.difficulty ??
          "1,2";
      }
      render(next);
      if (host) $("#connection").textContent = "";
    },
    setPlayer(index) {
      const nextSeat = index ?? -1;
      // BGS repeats player information during state/presence updates. Only an
      // actual seat change should discard the locally selected android/cards.
      if (seat === nextSeat) return;
      seat = nextSeat;
      crew = Math.max(0, seat);
      cursor.reset();
      previewTurn = null;
      selected = [];
      rerender();
    },
    setAvatars(next) {
      avatars = Array.isArray(next) ? next : [];
      rerender();
    },
    setPreferences(prefs) {
      appearance = prefs.bgs ?? {};

      if (prefs.sound !== undefined) { sound = !!prefs.sound; audio?.enable(sound); }
      if (prefs.locale) return language.set(prefs.locale);
      rerender();
    },
    destroy() {
      autoMode = null;
      clearTimeout(recentThreatTimer);
      clearTimeout(toastTimer);
      replay.pause();
      effects.destroy();
      audio?.destroy();
      root.ownerDocument.removeEventListener("pointerdown", unlockSound, true);
      root.ownerDocument.removeEventListener("keydown", unlockSound, true);
      language.destroy();
      root.ownerDocument.removeEventListener("keydown", handlePlanningKey);
      navigation.destroy();
      for (const id of intervals) clearInterval(id);
      for (const [type, fn] of rootListeners)
        root.removeEventListener(type, fn);
    },
  };
}
