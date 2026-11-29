// Display-only forecast from public threat state. No planned crew actions are read.
// Preserve the real distance spaces: each group is one upcoming movement step.
export function forecastMovement(threat, track, context = {}) {
  if (context.outcome) return [];
  const pending = !threat.status || ["pending", "announced", "waiting"].includes(threat.status);
  if (!pending && threat.status !== "active") return [];
  if (!Number.isFinite(threat.speed) || threat.speed <= 0) return [];
  // Another threat can move this token outside its own movement step.
  if (context.threats?.some(other => other.instance !== threat.instance &&
    !["destroyed", "survived", "discarded"].includes(other.status) &&
    Object.values(other.effects ?? {}).flat().some(effect =>
      (effect.type === "advance-others" && (effect.position ?? "external") === threat.position) ||
      (effect.type === "advance-zone" && effect.zone === threat.zone)))) return [];

  const nextTurn = (context.turn ?? 0) + (['crew', 'damage', 'threats'].includes(context.step) ? 0 : 1);
  let turn = Math.max(threat.turn ?? 1, nextTurn);
  const t = structuredClone(threat);
  t.flags ??= [];
  t.damage ??= 0;
  let position = pending ? track.length : t.positionOnTrack;
  const groups = [];
  for (; position > 1 && groups.length < 24 && turn <= (context.finalTurn ?? Infinity); turn++) {
    // Changes crossed this turn affect the NEXT movement, just as in the resolver.
    const speed = Math.max(0, t.speed);
    if (!speed) break;
    const end = Math.max(1, position - speed);
    const group = {
      turn,
      speed,
      phasedOut: !!t.phasedOut,
      stealthed: Boolean(t.stealth && !t.flags.includes("revealed")),
      /** @type {number[]} */
      positions: [],
    };
    let stop = false;
    for (let at = position - 1; at >= end; at--) {
      group.positions.push(at);
      const mark = track.marks.find(([n]) => n === at)?.[1];
      for (const effect of t.effects?.[mark] ?? []) {
        if ((effect.onlyPhasedIn && t.phasedOut) ||
          (effect.ifDamaged && !t.damage) || (effect.ifUndamaged && t.damage) ||
          (effect.belowDamage !== undefined && t.damage >= effect.belowDamage) ||
          (effect.unlessFlag && t.flags.includes(effect.unlessFlag))) continue;
        if (effect.ifCrew || ["jump", "absorb-reactor"].includes(effect.type)) stop = true;
        else if (effect.type === "change") t[effect.stat] = (t[effect.stat] ?? 0) + effect.amount;
        else if (effect.type === "set") t[effect.stat] = effect.amount;
        else if (effect.type === "flag") t.flags.push(effect.name);
        else if (effect.type === "heal") t.damage = Math.max(0, t.damage - (effect.amount === "half" ? Math.floor(t.damage / 2) : effect.amount));
        else if (effect.type === "self-damage") {
          t.damage += effect.amount;
          if (t.damage >= t.hp) stop = true;
        } else if (effect.type === "destroy-ship") stop = true;
      }
      if (mark === "Z") stop = true;
      // A jump or conditional effect makes the remainder uncertain. Do not
      // label spaces beyond that checkpoint with a promised arrival turn.
      if (stop) break;
    }
    groups.push(group);
    if (stop) break;
    position = end;
    if (t.phasing) t.phasedOut = !t.phasedOut;
    t.speed += t.accelerates ?? 0;
  }
  return groups;
}

function singleEffectAppearance(threat, effect) {
  if (effect.type === "attack") {
    const hpMultiplier = { hp: 1, "double-hp": 2, "triple-hp": 3 }[effect.amount];
    if (hpMultiplier) return { icon: "impact", value: hpMultiplier * Math.max(0, threat.hp - (threat.damage ?? 0)) };
    const direct = (threat.position === "internal" && effect.mode !== "shielded") || effect.mode === "direct";
    return { icon: direct ? "impact" : "laser", value: typeof effect.amount === "number" ? effect.amount : "?" };
  }
  if (effect.type === "heal" || effect.type === "heal-others")
    return { icon: "medic", value: typeof effect.amount === "number" ? `+${effect.amount}` : "½" };
  if (["change", "set"].includes(effect.type)) {
    if (effect.stat === "shield" || effect.stat === "inaccessibility")
      return { icon: "armor", value: `${effect.type === "change" && effect.amount > 0 ? "+" : ""}${effect.amount}` };
    if (effect.stat === "speed")
      return { icon: "speed", value: `${effect.type === "change" && effect.amount > 0 ? "+" : ""}${effect.amount}` };
    if (effect.stat === "fragments")
      return { icon: "impact", value: `${effect.amount > 0 ? "+" : ""}${effect.amount}` };
  }
  if (effect.type === "move")
    return { icon: { lift: "lift", red: "left", blue: "right" }[effect.direction] ?? "move", value: "" };
  if (effect.type === "flag") {
    if (effect.name === "revealed") return { icon: "observation", value: "" };
    if (effect.name === "shield-aura") return { icon: "armor", value: "+1" };
    if (effect.name === "attack-aura") return { icon: "laser", value: "+1" };
    if (effect.name === "double-red" || effect.name === "double-all") return { icon: "laser", value: "×2" };
    if (effect.name === "ignore-shields" || effect.name === "reverse-shields") return { icon: "shield", value: "!" };
    if (effect.name === "sealed-red" || effect.name === "sealed-blue") return { icon: "lock", value: "" };
    if (effect.name === "lethal-entry") return { icon: "knockout", value: "" };
    if (effect.name === "poison-entry") return { icon: "biohazard", value: "" };
    if (effect.name === "grown") return { icon: "bots", value: "!" };
  }
  if (effect.type === "drain" || effect.type === "leak") {
    const icon = effect.system === "shield" ? "shield" : "reactor";
    return { icon, value: effect.amount ? `-${effect.amount}` : "0" };
  }
  if (effect.type === "fill-shield") return { icon: "shield", value: "+" };
  if (effect.type === "absorb-reactor" || effect.type === "drain-or-damage" || effect.type === "parasite-drain")
    return { icon: "reactor", value: effect.amount ? `-${effect.amount}` : "-1" };
  if (effect.type === "knockout" || effect.type === "knockout-delay" || effect.type === "parasite-knockout")
    return { icon: "knockout", value: "" };
  if (effect.type === "delay") return { icon: "clock", value: "+1" };
  if (effect.type === "jump" || effect.type === "swap-zones") return { icon: "teleport", value: "" };
  if (effect.type === "call" || effect.type === "vortex-draw") return { icon: "comms", value: "+" };
  if (effect.type === "destroy-ship") return { icon: "warning", value: "✕" };
  if (effect.type === "remove-rocket") return { icon: "rocket", value: "-1" };
  if (effect.type === "fuel-lost") return { icon: "fuel", value: "-1" };
  if (effect.type === "disable-stored-bots") return { icon: "bots", value: "✕" };
  if (effect.type === "mine" || effect.type === "detonate-mines") return { icon: "mine", value: "" };
  if (effect.type === "blind") return { icon: "muted", value: "" };
  if (["slime-spread", "infect", "infection-detonate", "poison-detonate"].includes(effect.type))
    return { icon: "biohazard", value: "" };
  if (["advance-others", "advance-zone", "seek", "drill-move", "shambler"].includes(effect.type))
    return { icon: "speed", value: "+1" };
  if (["self-damage", "opposite-damage", "parasite-attack"].includes(effect.type))
    return { icon: "impact", value: effect.amount ?? "" };
  if (effect.type === "repeat-action") return { icon: "restart", value: "" };
  return { icon: "warning", value: "" };
}

export function checkpointAppearance(threat, effects) {
  if (!effects.length) return null;
  if (effects.length === 1) return singleEffectAppearance(threat, effects[0]);
  const primary =
    effects.find((e) => e.type === "attack" || e.type === "destroy-ship") ??
    effects[0];
  const base = singleEffectAppearance(threat, primary);
  return { icon: base.icon, value: base.value ? `${base.value}+` : "+" };
}
