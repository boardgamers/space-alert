import { pictogram } from "./icons.js";

// Presentation only: consume resolved events, never predict damage or change game state.
export function resolutionEffects(resolution, before, after, programs = null) {
  if (!before || !after || before === after || after.logEnd < before.logEnd) return [];
  const events = resolution.log.slice(before.logEnd, after.logEnd);
  const fires = resolution.log.filter(e => e.turn === after.turn && e.type === "fire");
  const effects = [];
  const computerDone = [...(before.ship?.computer ?? [false, false, false])];
  for (const e of events) {
    if (e.type === "move" && e.from !== e.to) effects.push({ ...e, kind: "move" });
    if (e.type === "fire") effects.push({ ...e, kind: "charge" });
    if (e.type === "computer") {
      const idx = (e.phase ?? 1) - 1;
      const inWindow = [1, 2, 4, 5, 8, 9].includes(e.turn ?? after.turn);
      const duplicate = !inWindow || !!computerDone[idx];
      if (inWindow && idx >= 0 && idx < 3) computerDone[idx] = true;
      effects.push({ ...e, kind: "computer", duplicate });
    }
    if (e.type === "computer-missed") effects.push({ ...e, kind: "computer-missed" });
    if (e.type === "energy") effects.push({ ...e, kind: "energy", failed: !(e.amount > 0) });
    if (e.type === "rocket-launched") effects.push({ ...e, kind: "rocket-launch" });
    if (e.type === "rocket-missed") effects.push({ ...e, kind: "rocket-miss" });
    if (e.type === "bots-activated" || e.type === "bots-reactivated") effects.push({ ...e, kind: "bots-pickup" });
    if (e.type === "launch-interceptors") effects.push({ ...e, kind: "interceptor-launch" });
    if (e.type === "repair" || e.type === "hull-repaired") effects.push({ ...e, kind: "repair" });
    if (e.type === "battlebots-hit") effects.push({ ...e, kind: "bots-hit" });
    if (e.type === "ineffective" || e.type === "delay" || e.type === "knocked-out")
      effects.push({ ...e, kind: "fail" });
    if (e.type === "threat-hit" || e.type === "cryoshield-broken") {
      const target = after.threats.find(t => t.instance === e.threat);
      // A zone has one heavy and one light laser; the log supplies the weapons
      // that actually hit. No guessed target or beam through an immune enemy.
      const sources = fires.filter(f => {
        const weapon = f.station === "white-lower" ? "pulse" : f.station.endsWith("upper") ? "heavy" : "light";
        return (!e.weapons || e.weapons.includes(weapon)) &&
          (weapon === "pulse" || f.station.split("-")[0] === target?.zone);
      }).map(f => ({ station: f.station, weapon: f.station === "white-lower" ? "pulse" : "laser" }));
      if (e.weapons?.includes("rocket")) sources.push({ station: "blue-lower", weapon: "rocket" });
      if (e.weapons?.includes("interceptors")) sources.push({ station: "red-upper", weapon: "laser" });
      effects.push({ kind: "hit", threat: e.threat, damage: e.damage ?? 0, shield: e.shield ?? 1, sources });
    }
    if (e.type === "attack") effects.push({ ...e, kind: "attack" });
    if (e.type === "ship-damage" && !events.some(a => a.type === "attack" && a.zone === e.zone && a.threat === e.source)) {
      if (!effects.some(a => a.kind === "direct-damage" && a.zone === e.zone && a.threat === e.source))
        effects.push({ kind: "direct-damage", zone: e.zone, threat: e.source,
          damage: events.filter(a => a.type === "ship-damage" && a.zone === e.zone && a.source === e.source).length });
    }
    if (e.type === "threat-appears") effects.push({ kind: "threat-appear", threat: e.threat });
    if (e.type === "threat-survived") effects.push({ kind: "threat-escape", threat: e.threat });
    if (e.type === "threat-destroyed" && !e.prevented) effects.push({ kind: "destroy", threat: e.threat });
    if (e.type === "ship-destroyed") effects.push({ kind: "ship-destroy", zone: e.zone });
  }
  // Teleports, forced movement, repairs and non-weapon damage also change the
  // displayed board, without necessarily producing move/threat-hit log entries.
  for (const crew of after.ship.crew) {
    const old = before.ship.crew.find(p => p.id === crew.id);
    if (old && old.station !== crew.station && !effects.some(e => e.kind === "move" && e.crew === crew.id))
      effects.push({ kind: "move", crew: crew.id, from: old.station, to: crew.station });
  }
  for (const target of after.threats) {
    const old = before.threats.find(t => t.instance === target.instance);
    const damage = (target.damage ?? 0) - (old?.damage ?? 0);
    if (old && damage > 0 && !effects.some(e => e.kind === "hit" && e.threat === target.instance))
      effects.push({ kind: "hit", threat: target.instance, damage, shield: 0, sources: [] });
  }
  // Detect visual confirmation in lower center (white-lower) during crew actions or scoring.
  if (before.step === "crew" && after.step === "damage" && Array.isArray(programs)) {
    for (const p of after.ship?.crew ?? []) {
      if (p.space || p.knockedOut || p.station !== "white-lower") continue;
      const slot = programs[p.id]?.[(after.turn ?? 1) - 1];
      const didVisual = slot?.cards?.some((c) =>
        c.sides?.[c.side]?.some(
          (a) => a === "C" || a === "special:data-analyst:advanced",
        ),
      );
      const blocked = events.some(
        (e) =>
          e.crew === p.id &&
          ["repair", "ineffective", "delay", "knocked-out"].includes(e.type),
      );
      if (didVisual && !blocked) effects.push({ kind: "visual", crew: p.id });
    }
  }
  const beforeVisual = (before.ship?.visual ?? []).reduce((a, b) => a + b, 0);
  const afterVisual = (after.ship?.visual ?? []).reduce((a, b) => a + b, 0);
  if (afterVisual > beforeVisual)
    effects.push({ kind: "visual-score", gain: afterVisual - beforeVisual });
  // Firing into empty space still fires, but must never look like a hit.
  if (before.step === "damage" && after.step === "threats") {
    for (const f of fires)
      if (!effects.some(e => e.kind === "hit" && e.sources.some(s => s.station === f.station)))
        effects.push({ kind: "miss", station: f.station });
  }
  // Survival is only confirmed after the final threat movement. A completed
  // three-turn exercise, an old replay frame or a destroyed ship is not a jump.
  if (resolution.outcome?.survived && after === resolution.frames.at(-1) &&
      before.step === "computer" && after.step === "appear")
    effects.push({ kind: "jump" });
  return effects;
}

export function createResolutionEffects(root, cue) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");
  const layer = doc.createElement("div");
  layer.className = "resolution-effects";
  layer.setAttribute("aria-hidden", "true");
  root.querySelector(".flight-layout").append(layer);
  let previous = null, previousIndex = -1, busyUntil = 0, pendingFrame = null;
  let oldPawns = new Map();
  let oldShip = null;
  const movingPawns = new Map();
  const animations = new Set(), timers = new Set(), restores = [];
  const q = selector => root.querySelector(selector);
  const threat = id => q(`[data-threat="${id}"] .threat-portrait`);
  const room = station => q(`[data-station="${station}"]`);
  const weapon = station => q(`[data-inspect="system-${station}-A"] > .equipment-art`) ?? room(station);
  const stationControl = (station, key) => q(`[data-inspect="system-${station}-${key}"]`) ?? room(station);
  const launcher = () => q('[data-inspect="system-blue-lower-C"] > .equipment-art') ?? room('blue-lower');
  const crewPawn = id => q(`[data-crew="${id}"]`) ?? q(`.space-pilot`);
  const art = element => element?.querySelector(":scope > .equipment-art") ?? element;
  function point(element) {
    if (!element?.getClientRects().length) return null;
    const r = element.getBoundingClientRect(), base = layer.getBoundingClientRect();
    return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top, width: r.width, height: r.height };
  }
  function muzzle(station) {
    const element = weapon(station);
    if (!element?.getClientRects().length) return null;
    const r = element.getBoundingClientRect(), base = layer.getBoundingClientRect();
    return { x: r.left + r.width / 2 - base.left, y: r.top + 3 - base.top, width: r.width, height: r.height };
  }
  function later(callback, ms) {
    const id = win.setTimeout(() => { timers.delete(id); callback(); }, ms);
    timers.add(id);
  }
  function animate(element, frames, duration, delay = 0, easing = "ease-out", finish = () => {}) {
    if (!element?.animate) { finish(); return; }
    const animation = element.animate(frames, { duration, delay, easing, fill: "both" });
    animations.add(animation);
    animation.finished.then(() => {
      // clear() may have cancelled this animation after its promise resolved.
      if (!animations.delete(animation)) return;
      // Remove transient art / reveal the real pawn BEFORE releasing fill. A
      // separate removal timer can otherwise paint the underlying source pose.
      finish();
      animation.cancel();
    }, () => {});
    busyUntil = Math.max(busyUntil, performance.now() + duration + delay);
  }
  function animateTransient(element, frames, duration) {
    animate(element, frames, duration, 0, "ease-out", () => element.remove());
  }
  function clear() {
    if (pendingFrame !== null) win.cancelAnimationFrame(pendingFrame);
    pendingFrame = null;
    for (const id of timers) win.clearTimeout(id);
    timers.clear();
    for (const animation of animations) animation.cancel();
    animations.clear();
    for (const restore of restores.splice(0)) restore();
    movingPawns.clear();
    layer.replaceChildren();
    busyUntil = 0;
  }
  function node(name, p, color, parent = layer) {
    const element = doc.createElement("span");
    element.className = name;
    element.style.cssText = `left:${p.x}px;top:${p.y}px;--fx-color:${color}`;
    parent.append(element);
    return element;
  }
  function burst(p, color, large = false) {
    if (!p) return;
    const ring = node("fx-ring", p, color);
    animateTransient(ring, [{ transform: `translate(-50%,-50%) scale(${reduced.matches ? 1 : .2})`, opacity: .9 },
      { transform: `translate(-50%,-50%) scale(${reduced.matches ? 1 : large ? 3 : 1.5})`, opacity: 0 }], large ? 650 : 380);
    later(() => ring.remove(), 700);
    if (reduced.matches) return;
    for (let i = 0; i < (large ? 18 : 7); i++) {
      const spark = node("fx-spark", p, color);
      const angle = i * 2.39996, distance = (large ? 65 : 26) + (i % 4) * 9;
      animateTransient(spark, [{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px) scale(.1)`, opacity: 0 }], large ? 700 : 400);
      later(() => spark.remove(), 750);
    }
  }
  function flash(element, color, duration = 380) {
    animate(element, [{ boxShadow: `inset 0 0 24px ${color}`, filter: "brightness(1.35)" },
      { boxShadow: "inset 0 0 0 transparent", filter: "brightness(1)" }], duration);
  }
  function fly(from, to, color, kind = "laser") {
    if (!from || !to || reduced.matches) return;
    const dx = to.x - from.x, dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const duration = kind === "rocket" ? 420 : kind === "pulse" ? 340 : 280;
    const beam = node(`fx-beam fx-${kind}`, from, color);
    beam.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    const bolt = doc.createElement("i");
    beam.append(bolt);
    const travel = Math.max(0, distance - (kind === "laser" ? 32 : kind === "rocket" ? 24 : 18));
    animateTransient(bolt, [{ transform: "translateX(0) scaleX(.45)", opacity: 1 },
      { transform: `translateX(${travel}px) scaleX(1)`, opacity: 1 }], duration);
    later(() => beam.remove(), duration + 15);
  }
  function delta(p, value, color, icon = "", sign = "−") {
    if (!p || !value) return;
    const n = node("fx-delta", p, color);
    n.textContent = `${icon}${sign}${value}`;
    animateTransient(n, [{ transform: "translate(-50%,-20%)", opacity: 1 },
      { transform: `translate(-50%,${reduced.matches ? "-20%" : "-140%"})`, opacity: 0 }], 750);
    later(() => n.remove(), 760);
  }
  function crewAct(crewId, iconName, color, failed = false, text = "") {
    const pawn = crewId !== undefined ? q(`[data-crew="${crewId}"]`) : null;
    if (!pawn) return null;
    const p = point(pawn);
    if (!reduced.matches) {
      if (failed) {
        animate(pawn, [
          { transform: "translateX(0)", boxShadow: `0 0 0 2px ${color}` },
          { transform: "translateX(-5px)", boxShadow: `0 0 10px ${color}` },
          { transform: "translateX(5px)", boxShadow: `0 0 10px ${color}` },
          { transform: "translateX(-3px)", boxShadow: `0 0 6px ${color}` },
          { transform: "translateX(0)", boxShadow: "none" },
        ], 380);
      } else {
        animate(pawn, [
          { transform: "translateY(0) scale(1)", boxShadow: `0 0 0 0 ${color}` },
          { transform: "translateY(-6px) scale(1.16)", boxShadow: `0 0 12px ${color}`, offset: .35 },
          { transform: "translateY(0) scale(1)", boxShadow: "none" },
        ], 420);
      }
    } else {
      flash(pawn, color, 340);
    }
    if (p && iconName) {
      const badge = node(`fx-action-badge ${failed ? "fx-fail" : ""}`, { x: p.x, y: p.y - 14 }, color);
      badge.innerHTML = `${pictogram(iconName)}${text ? `<b>${text}</b>` : ""}`;
      animateTransient(badge, [
        { transform: "translate(-50%,-40%) scale(.75)", opacity: 0 },
        { transform: "translate(-50%,-90%) scale(1)", opacity: 1, offset: .22 },
        { transform: `translate(-50%,${reduced.matches ? "-90%" : "-165%"}) scale(1)`, opacity: 0 },
      ], 720);
      later(() => badge.remove(), 740);
    }
    return p;
  }
  function deferMarkup(element, oldMarkup, delay) {
    if (!element || oldMarkup === undefined || delay <= 0 || !element.parentNode) return;
    // Never replace element.innerHTML: Svelte 5 holds live references to child
    // nodes inside reactive elements. Show a temporary clone until impact instead.
    const ghost = element.cloneNode(false);
    ghost.innerHTML = oldMarkup;
    ghost.setAttribute("aria-hidden", "true");
    ghost.dataset.fxGhost = "1";
    const previousDisplay = element.style.display;
    element.parentNode.insertBefore(ghost, element);
    element.style.display = "none";
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      ghost.remove();
      element.style.display = previousDisplay;
    };
    restores.push(restore);
    later(restore, delay);
  }
  function jump(sound) {
    const vessel = q(".ship-vessel"), position = point(vessel);
    if (!position) return;
    // Keep the jump attached to the ship even if completion text changes the
    // page's scroll position.
    const stage = doc.createElement("div");
    stage.className = "ship-jump-effects";
    stage.setAttribute("aria-hidden", "true");
    vessel.parentElement.append(stage);
    restores.push(() => stage.remove());
    const bounds = vessel.getBoundingClientRect(), base = stage.getBoundingClientRect();
    const p = { x: bounds.left - base.left + bounds.width / 2,
      y: bounds.top - base.top + bounds.height / 2, width: bounds.width, height: bounds.height };
    const jumpSound = kind => sound(kind, position);
    const duration = reduced.matches ? 1500 : 2800;
    const departure = reduced.matches ? 0 : 1100;
    const arrival = reduced.matches ? 0 : 1500;
    if (!reduced.matches) {
      jumpSound("thruster");
      for (const nozzle of vessel.querySelectorAll(".ship-stern i")) {
        animate(nozzle, [
          { background: "#526773", boxShadow: "none", transform: "translateY(12px) scaleY(1)", filter: "brightness(1)" },
          { background: "#95dfe7", boxShadow: "0 3px 7px #82eff04a", transform: "translateY(12px) scaleY(2.5)", filter: "brightness(1.6)", offset: .5 },
          { background: "#95dfe7", boxShadow: "0 3px 7px #82eff04a", transform: "translateY(12px) scaleY(5)", filter: "brightness(2.3)", offset: .76 },
          { background: "#95dfe7", boxShadow: "0 3px 7px #82eff04a", transform: "translateY(12px) scaleY(5)", filter: "brightness(2.3)" },
        ], 1450, 0, "linear");
      }
      animate(vessel, [
        { transform: "translateY(0) scale(1)", opacity: 1 },
        { transform: "translateY(-5px) scale(1)", opacity: 1, offset: departure / duration },
        { transform: `translateY(${-p.height * .3}px) scale(.08,.6)`, opacity: 0, offset: .52 },
        { transform: "translateY(0) scale(1)", opacity: 0, offset: .78 },
        { transform: "translateY(0) scale(1)", opacity: 1 },
      ], duration, 0, "linear");
      later(() => {
        jumpSound("jump");
        // Streaks stay around the ship instead of flashing the whole screen.
        for (let i = 0; i < 22; i++) {
          const star = node("fx-jump-star", {
            x: p.x + ((i * .618034) % 1 - .5) * p.width,
            y: p.y + ((i * .381966) % 1 - .5) * p.height,
          }, "#a1f4ef", stage);
          animateTransient(star, [
            { transform: "scaleY(.2)", opacity: 0 },
            { transform: "translateY(20px) scaleY(1)", opacity: .8, offset: .3 },
            { transform: "translateY(90px) scaleY(2)", opacity: 0 },
          ], 550);
          later(() => star.remove(), 560);
        }
      }, departure);
    }
    later(() => {
      jumpSound("victory");
      const seal = node("fx-jump-success", p, "#76e5c6", stage);
      seal.innerHTML = pictogram("check");
      // Reduced motion gets a steady check, not a departing/fading ship.
      if (reduced.matches) seal.style.transform = "translate(-50%,-50%)";
      else animateTransient(seal, [
        { transform: `translate(-50%,-50%) scale(${reduced.matches ? 1 : .85})`, opacity: 0 },
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .2 },
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .7 },
        { transform: "translate(-50%,-50%) scale(1)", opacity: 0 },
      ], duration - arrival);
      later(() => stage.remove(), duration - arrival);
    }, arrival);
    busyUntil = Math.max(busyUntil, performance.now() + duration);
  }
  function play(events, before, after, oldMeters) {
    const delay = reduced.matches ? 0 : 310;
    // Play crew actions in exact resolution order (seat by seat) so each
    // player/android's move, station action, or delay is easy to follow.
    const crewBeatMs = reduced.matches ? 0 : 440;
    const crewOrder = [];
    for (const e of events)
      if (e.crew !== undefined && !crewOrder.includes(e.crew)) crewOrder.push(e.crew);
    const crewOffset = (crewId) => {
      if (!crewBeatMs || crewId === undefined || crewOrder.length <= 1) return 0;
      const idx = crewOrder.indexOf(crewId);
      return idx > 0 ? idx * crewBeatMs : 0;
    };
    const maxCrewOffset = crewOrder.length > 1 ? (crewOrder.length - 1) * crewBeatMs : 0;
    const schedule = (ms, fn) => (ms > 0 ? later(fn, ms) : fn());
    const spoken = new Set();
    const sound = (kind, p, beat = 0) => {
      const key = `${kind}:${beat}`;
      if (spoken.has(key)) return;
      spoken.add(key);
      cue(kind, p ? Math.max(-.7, Math.min(.7,
        (p.x + layer.getBoundingClientRect().left) / Math.max(1, win.innerWidth) * 2 - 1)) : 0);
    };
    const moved = new Set();
    for (const e of events) {
      const offset = crewOffset(e.crew);
      if (e.kind === "jump") jump(sound);
      if (e.kind === "move" && !moved.has(e.crew)) {
        moved.add(e.crew);
        const pawn = q(`[data-crew="${e.crew}"]`), from = oldPawns.get(String(e.crew)), to = point(pawn);
        const moving = movingPawns.get(String(e.crew));
        if (!pawn || !from || !to) { moving?.finish(); continue; }
        schedule(offset, () => sound("move", to, offset));
        if (reduced.matches) { moving?.finish(); flash(room(e.to), "#76e5c660"); continue; }
        if (!moving) continue;
        const { clone, finish } = moving;
        // Rebase after layout/scroll anchoring has settled, not before it.
        clone.style.left = `${from.x}px`;
        clone.style.top = `${from.y}px`;
        const path = events.filter(x => x.kind === "move" && x.crew === e.crew);
        const points = [from, ...path.slice(0, -1).map(x => point(room(x.to))).filter(Boolean), to];
        animate(clone, points.map(p => ({ transform: `translate(calc(-50% + ${p.x - from.x}px),calc(-50% + ${p.y - from.y}px))` })), 460, offset, "ease-out", finish);
      }
      if (e.kind === "charge") {
        schedule(offset, () => {
          flash(weapon(e.station), "#8eeaff90", 180);
          crewAct(e.crew, e.station === "white-lower" ? "pulse" : "A", "#ffbe76");
          sound("charge", muzzle(e.station), offset);
        });
      }
      if (e.kind === "computer") {
        schedule(offset, () => {
          const ctrl = stationControl("white-upper", "C"), p = point(ctrl);
          if (e.duplicate) {
            flash(ctrl, "#ff996680", 360);
            crewAct(e.crew, "warning", "#ff8a70", true);
            sound("fail", p, offset);
          } else {
            flash(ctrl, "#6ee0d090", 420);
            if (p) burst(p, "#6ee0d0", false);
            crewAct(e.crew, "computer", "#6ee0d0");
            sound("system-ok", p, offset);
          }
        });
      }
      if (e.kind === "computer-missed") {
        const ctrl = stationControl("white-upper", "C"), p = point(ctrl);
        flash(ctrl, "#ff6f5c99", 500);
        if (p) burst(p, "#ff6f5c", false);
        sound("fail", p);
      }
      if (e.kind === "visual") {
        schedule(offset, () => {
          const ctrl = stationControl("white-lower", "C"), p = point(ctrl);
          flash(ctrl, "#ffe08a90", 420);
          if (p) burst(p, "#ffe08a", false);
          crewAct(e.crew, "observation", "#ffe08a");
          sound("visual", p, offset);
        });
      }
      if (e.kind === "visual-score") {
        const ctrl = stationControl("white-lower", "C"), p = point(ctrl);
        if (p) delta(p, e.gain, "#ffe08a", "★", "+");
      }
      if (e.kind === "energy") {
        schedule(offset, () => {
          const ctrl = stationControl(e.station, "B"), p = point(ctrl);
          if (e.failed) {
            flash(ctrl, "#ff996680", 360);
            crewAct(e.crew, "warning", "#ff8a70", true);
            sound("fail", p, offset);
          } else {
            flash(ctrl, "#78e6ff90", 420);
            crewAct(e.crew, e.system === "shield" ? "shield" : "B", "#78e6ff", false, `+${e.amount}`);
            sound("energy", p, offset);
          }
        });
      }
      if (e.kind === "rocket-launch") {
        schedule(offset, () => {
          const ctrl = stationControl("blue-lower", "C"), p = point(ctrl);
          flash(ctrl, "#ff9e4299", 460);
          if (p) burst(p, "#ff9e42", false);
          crewAct(e.crew, "rocket", "#ff9e42");
          sound("rocket-launch", p, offset);
        });
      }
      if (e.kind === "bots-pickup") {
        schedule(offset, () => {
          const crewObj = after.ship?.crew?.find((c) => c.id === e.crew);
          const ctrl = crewObj ? stationControl(crewObj.station, "C") : null;
          if (ctrl) flash(ctrl, "#6ee0d090", 420);
          const p = crewAct(e.crew, "bots", "#6ee0d0") ?? point(ctrl);
          sound("system-ok", p, offset);
        });
      }
      if (e.kind === "interceptor-launch") {
        schedule(offset, () => {
          const ctrl = stationControl("red-upper", "C"), p = point(q(".space-pilot")) ?? point(ctrl);
          flash(ctrl, "#6ee0d090", 420);
          if (p) burst(p, "#6ee0d0", false);
          sound("rocket-launch", p, offset);
        });
      }
      if (e.kind === "repair") {
        schedule(offset, () => {
          const crewObj = after.ship?.crew?.find((c) => c.id === e.crew);
          if (crewObj) flash(room(crewObj.station), "#76e5c680", 420);
          const p = crewAct(e.crew, "wrench", "#76e5c6", false, e.amount ? `-${e.amount}` : "");
          sound("system-ok", p, offset);
        });
      }
      if (e.kind === "bots-hit") {
        schedule(offset, () => {
          const p = crewAct(e.crew, "bots", "#ffca86");
          const targetEl = e.threat !== undefined ? art(threat(e.threat)) : null;
          if (targetEl) { flash(targetEl, "#ffca8690", 360); burst(point(targetEl), "#ffca86", false); }
          sound("hull-hit", p ?? point(targetEl), offset);
        });
      }
      if (e.kind === "fail") {
        schedule(offset, () => {
          const iconName = e.type === "delay" ? "clock" : "warning";
          const p = crewAct(e.crew, iconName, "#ff7d66", true);
          const crewObj = after.ship?.crew?.find((c) => c.id === e.crew);
          if (crewObj) flash(room(crewObj.station), "#ff7d6666", 360);
          sound("fail", p ?? (crewObj ? point(room(crewObj.station)) : null), offset);
        });
      }
      if (e.kind === "miss") {
        const from = muzzle(e.station);
        flash(weapon(e.station), "#ffca8690", 200);
        if (from) fly(from, { x: from.x, y: from.y - 100 }, "#8eeaff");
        sound("laser-fire", from);
      }
      if (e.kind === "rocket-miss") {
        const from = point(launcher());
        flash(launcher(), "#ff9e4299", 260);
        if (from) {
          fly(from, { x: from.x, y: from.y - 120 }, "#ff9e42", "rocket");
          later(() => {
            burst({ x: from.x, y: from.y - 120 }, "#ff8a70", false);
            sound("fail", from);
          }, reduced.matches ? 0 : 420);
        }
        sound("rocket-launch", from);
      }
      if (e.kind === "hit") {
        const portrait = threat(e.threat), targetArt = art(portrait), to = point(targetArt);
        const hasRocket = e.sources.some((s) => s.weapon === "rocket");
        const hitDelay = reduced.matches ? 0 : hasRocket ? 420 : delay;
        for (const source of e.sources) {
          const isRocket = source.weapon === "rocket";
          const isPulse = source.weapon === "pulse";
          const firingArt = isRocket ? launcher() : weapon(source.station);
          const origin = isRocket ? point(firingArt) : muzzle(source.station);
          const color = isRocket ? "#ff9e42" : isPulse ? "#c694ff" : "#8eeaff";
          flash(firingArt, isRocket ? "#ff9e4290" : isPulse ? "#c694ff90" : "#ffca8690", 220);
          if (isPulse && origin) burst(origin, "#c694ff", false);
          fly(origin, to, color, source.weapon);
        }
        if (e.sources.length) sound("laser-fire", to);
        deferMarkup(portrait?.querySelector(".threat-hud"), oldMeters.get(`threat-${e.threat}`), hitDelay);
        later(() => {
          if (e.shield) { burst(to, "#c4d6e6"); flash(portrait?.querySelector(".shield-badge"), "#dce8f290"); sound("shield-hit", to); }
          if (e.damage) {
            flash(portrait?.querySelector(".hull-gauge"), "#ffb78090");
            burst(to, hasRocket ? "#ff9e42" : "#ffca86", hasRocket);
            delta(point(portrait?.querySelector(".hull-gauge")), e.damage, "#ffca86");
            sound("hull-hit", to);
          }
        }, hitDelay);
      }
      if (e.kind === "attack" || e.kind === "direct-damage") {
        const portrait = threat(e.threat), from = point(art(portrait));
        const station = room(`${e.zone}-upper`), to = point(station);
        const impact = after.threats.find(t => t.instance === e.threat)?.positionOnTrack === 1;
        fly(from, to, "#ffab7d", impact ? "impact" : "laser");
        const meter = station?.querySelector(".energy-system .system-caption");
        deferMarkup(meter, oldMeters.get(`shield-${e.zone}`), delay);
        deferMarkup(station?.querySelector(".station-title"), oldMeters.get(`damage-${e.zone}`), delay);
        later(() => {
          if (e.absorbed) { burst(to, "#8eeaff"); flash(station, "#8eeaff60"); delta(point(meter), e.absorbed, "#8eeaff", "⛨"); sound("shield-hit", to); }
          if (e.damage) { burst(to, "#ffb780", impact); flash(station, "#ffb78080"); delta(to, e.damage, "#ffb780"); sound(impact ? "explosion" : "hull-hit", to); }
        }, delay);
      }
      if (e.kind === "threat-appear") {
        const card = q(`[data-threat="${e.threat}"]`), p = point(card);
        if (card) {
          animate(card, [
            { opacity: 0, transform: reduced.matches ? "none" : "translateY(-12px) scale(.94)", boxShadow: "0 0 0 2px #ffe19a, 0 0 24px #ffe19a88" },
            { opacity: 1, transform: "none", boxShadow: "0 0 0 2px #ffe19a, 0 0 18px #ffe19a66", offset: .45 },
            { opacity: 1, transform: "none", boxShadow: "none" },
          ], 520);
        }
        if (p) burst(p, "#ffe19a", false);
        sound("alert", p);
      }
      if (e.kind === "threat-escape") {
        const card = q(`[data-threat="${e.threat}"]`);
        const portrait = threat(e.threat), element = art(portrait);
        const outcome = portrait?.querySelector(".threat-outcome");
        const hasAttack = events.some(
          (x) => (x.kind === "attack" || x.kind === "direct-damage") && x.threat === e.threat,
        );
        const escapeAt = reduced.matches ? 0 : hasAttack ? delay + 460 : 140;
        if (outcome && escapeAt > 0) {
          outcome.style.visibility = "hidden";
          restores.push(() => { outcome.style.visibility = ""; });
        }
        if (card) {
          restores.push(() => { card.style.opacity = ""; });
        }
        if (element) {
          restores.push(() => { element.style.opacity = ""; element.style.transform = ""; });
        }
        later(() => {
          if (outcome) outcome.style.visibility = "";
          const p = point(element) ?? point(card);
          if (p) burst(p, "#f0b86c", false);
          sound("escape", p);
          if (element) {
            animate(element, [
              { opacity: 1, filter: "brightness(1)", transform: "none" },
              { opacity: 1, filter: "brightness(1.8)", transform: reduced.matches ? "none" : "translate(8px,-5px) scale(1.08,.9)", offset: .25 },
              { opacity: 0, filter: "brightness(2.2)", transform: reduced.matches ? "none" : "translate(46px,-30px) scale(.35,1.35)" },
            ], 520, 0, "ease-in", () => { element.style.opacity = "0"; });
          }
          if (card) {
            animate(card, [
              { opacity: 1, transform: "none" },
              { opacity: .28, transform: reduced.matches ? "none" : "translateX(12px) scale(.97)" },
            ], 540, 40, "ease-out", () => { card.style.opacity = ".28"; });
          }
        }, escapeAt);
        busyUntil = Math.max(busyUntil, performance.now() + escapeAt + 600);
      }
      if (e.kind === "destroy") {
        const card = q(`[data-threat="${e.threat}"]`);
        const portrait = threat(e.threat), element = art(portrait);
        const p = point(element) ?? point(card);
        const outcome = portrait?.querySelector(".threat-outcome");
        const rocketDestroy = !reduced.matches && events.some((x) => x.kind === "hit" && x.threat === e.threat && x.sources?.some((s) => s.weapon === "rocket"));
        const explodeAt = rocketDestroy ? 420 : delay;
        if (outcome) { outcome.style.visibility = "hidden"; restores.push(() => { outcome.style.visibility = ""; }); }
        if (element) {
          restores.push(() => { element.style.opacity = ""; element.style.filter = ""; element.style.transform = ""; });
        }
        // Keep the intact silhouette until the shot lands, then shatter it.
        animate(element, [{ opacity: 1, filter: "brightness(1)" }, { opacity: 1, filter: "brightness(1)" }], explodeAt);
        later(() => {
          if (outcome) outcome.style.visibility = "";
          burst(p, "#ff9c42", true);
          later(() => burst(p, "#ffe29a", true), 90);
          sound("explosion", p);
          if (card) flash(card, "#ff9c4288", 480);
          animate(element, [
            { opacity: 1, filter: "brightness(2.6)", transform: "scale(1.12)" },
            { opacity: .55, filter: "brightness(1.6)", transform: reduced.matches ? "scale(1)" : "scale(1.22) rotate(6deg)", offset: .28 },
            { opacity: .12, filter: "brightness(.45) saturate(.2)", transform: reduced.matches ? "scale(1)" : "scale(.65) rotate(-8deg)" },
          ], 720, 0, "ease-out", () => {
            if (element) {
              element.style.opacity = ".12";
              element.style.filter = "brightness(.45) saturate(.2)";
            }
          });
        }, explodeAt);
      }
      if (e.kind === "ship-destroy") {
        const hull = q(".ship-hull"), vessel = q(".ship-vessel");
        const zoneUpper = e.zone ? room(`${e.zone}-upper`) : null;
        const zoneLower = e.zone ? room(`${e.zone}-lower`) : null;
        const pCenter = point(hull), pUpper = point(zoneUpper) ?? pCenter, pLower = point(zoneLower) ?? pCenter;
        later(() => {
          sound("ship-lost", pUpper);
          if (hull) flash(hull, "#ff5c47b8", 950);
          if (zoneUpper) flash(zoneUpper, "#ff7852cc", 900);
          if (zoneLower) flash(zoneLower, "#ff7852cc", 900);
          burst(pUpper, "#ff6b4a", true);
          later(() => burst(pLower, "#ffbe6b", true), 160);
          later(() => burst(pCenter, "#ff5c47", true), 340);
          if (vessel && !reduced.matches) {
            animate(vessel, [
              { transform: "translate(0,0)", filter: "brightness(1)" },
              { transform: "translate(-9px,4px) rotate(-.8deg)", filter: "brightness(1.45)", offset: .14 },
              { transform: "translate(10px,-4px) rotate(.8deg)", filter: "brightness(1.3)", offset: .28 },
              { transform: "translate(-7px,3px) rotate(-.5deg)", filter: "brightness(1.15)", offset: .44 },
              { transform: "translate(5px,-2px)", filter: "brightness(.85)", offset: .62 },
              { transform: "translate(0,0)", filter: "brightness(.62) saturate(.55)" },
            ], 1150);
          } else if (hull) {
            animate(hull, [{ opacity: 1 }, { opacity: .65 }], 900);
          }
          if (pCenter) {
            const seal = node("fx-ship-lost", pCenter, "#ff6e5c");
            seal.innerHTML = pictogram("warning");
            animateTransient(seal, [
              { transform: "translate(-50%,-50%) scale(.7)", opacity: 0 },
              { transform: "translate(-50%,-50%) scale(1.06)", opacity: 1, offset: .2 },
              { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .78 },
              { transform: "translate(-50%,-50%) scale(.96)", opacity: 0 },
            ], 1600);
            later(() => seal.remove(), 1620);
          }
        }, delay);
        busyUntil = Math.max(busyUntil, performance.now() + delay + 1700);
      }
    }
    if (events.length) {
      const chargeOnly = events.every(e => e.kind === "charge");
      busyUntil = Math.max(busyUntil, performance.now() + maxCrewOffset +
        (events.some(e => ["hit", "attack", "direct-damage", "destroy", "ship-destroy"].includes(e.kind))
          ? delay + 780
          : chargeOnly ? 180 : 480));
    }
  }
  let oldMeters = new Map();
  function beforeRender() {
    clear();
    oldShip = point(q(".ship-vessel"));
    oldPawns = new Map([...root.querySelectorAll("[data-crew]")].map(p => [p.dataset.crew, point(p)]));
    oldMeters = new Map([...root.querySelectorAll("[data-threat]")].map(p => [`threat-${p.dataset.threat}`, p.querySelector(".threat-hud")?.innerHTML]));
    for (const zone of ["red", "white", "blue"]) {
      oldMeters.set(`shield-${zone}`, room(`${zone}-upper`)?.querySelector(".energy-system .system-caption")?.innerHTML);
      oldMeters.set(`damage-${zone}`, room(`${zone}-upper`)?.querySelector(".station-title")?.innerHTML);
    }
  }
  function prepareMovement(events) {
    if (reduced.matches) return;
    for (const e of events) {
      const id = String(e.crew);
      if (e.kind !== "move" || movingPawns.has(id)) continue;
      const pawn = q(`[data-crew="${e.crew}"]`), from = oldPawns.get(id);
      if (!pawn || !from || !point(pawn)) continue;
      const clone = pawn.cloneNode(true);
      clone.removeAttribute("data-crew");
      clone.classList.add("fx-pawn");
      clone.style.cssText += `;left:${from.x}px;top:${from.y}px;width:${from.width}px;height:${from.height}px;transform:translate(-50%,-50%)`;
      layer.append(clone);
      const visibility = pawn.style.visibility;
      pawn.style.visibility = "hidden";
      const finish = () => { pawn.style.visibility = visibility; clone.remove(); };
      restores.push(finish);
      movingPawns.set(id, { clone, finish });
    }
  }
  /** @param {any} resolution @param {number} index @param {any} [programs] */
  function afterRender(resolution, index, programs = null) {
    const current = resolution?.frames[index];
    if (current && previous && index > previousIndex && index - previousIndex <= 3 && !doc.hidden) {
      const events = resolutionEffects(resolution, previous, current, programs), before = previous;
      if (events.length) {
        // afterRender runs in the render task: replace destination pawns before
        // the first paint, while retaining the two-frame layout settling below.
        prepareMovement(events);
        // Tutorial completion also updates the guide and removes controls. Let
        // layout and scroll anchoring settle before locating beams and targets.
        busyUntil = performance.now() + 1000;
        pendingFrame = win.requestAnimationFrame(() => {
          pendingFrame = win.requestAnimationFrame(() => {
            pendingFrame = null;
            const ship = point(q(".ship-vessel"));
            if (oldShip && ship)
              oldPawns = new Map([...oldPawns].map(([id, p]) => [id, p && {
                ...p, x: p.x + ship.x - oldShip.x, y: p.y + ship.y - oldShip.y,
              }]));
            busyUntil = 0;
            play(events, before, current, oldMeters);
          });
        });
      }
    }
    previous = current;
    previousIndex = index;
  }
  // Effects are attached to the board, so scrolling and BGS changing the
  // iframe's height on completion cannot cancel a killing shot. A width
  // change can reflow the ship/target columns and invalidate their positions.
  let viewportWidth = win.innerWidth;
  const resize = () => {
    if (win.innerWidth !== viewportWidth) clear();
    viewportWidth = win.innerWidth;
  };
  win.addEventListener("resize", resize);
  const visibility = () => { if (doc.hidden) clear(); };
  doc.addEventListener("visibilitychange", visibility);
  return {
    beforeRender, afterRender,
    busy: () => performance.now() < busyUntil,
    reset() { clear(); previous = null; previousIndex = -1; },
    destroy() {
      clear(); layer.remove();
      win.removeEventListener("resize", resize);
      doc.removeEventListener("visibilitychange", visibility);
    },
  };
}
