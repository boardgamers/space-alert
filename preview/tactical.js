import { energyCells, fuelRack } from "./resource-cells.js";
import { illustration, threatIllustration } from "./art.js";
import { pictogram, shipLocator, equipmentPicture } from "./icons.js";

export function createTacticalView({
  t,
  esc,
  symbol,
  zoneName,
  playerColor = () => "",
}) {
  const actionName = (key) =>
    ({
      A: t("app.weapons"),
      B: t("app.energy"),
      C: t("app.systems"),
    })[key];
  const actionTokens = {
    weapons: ["A", "app.weapons"],
    energy: ["B", "app.energy"],
    systems: ["C", "app.systems"],
    bots: ["battlebots", "app.battlebots"],
  };
  const richActionText = (text) =>
    String(text)
      .split(/(\[\[action:(?:weapons|energy|systems|bots)\]\])/g)
      .filter(Boolean)
      .map((part) => {
        const m = /^\[\[action:(weapons|energy|systems|bots)\]\]$/.exec(part);
        if (!m) return esc(part.replace(/\b[ABC]\b/g, actionName));
        const [icon, key] = actionTokens[m[1]];
        const label = t(key);
        return `<span class="tutorial-action" role="img" aria-label="${esc(label)}" title="${esc(label)}">${pictogram(icon)}</span>`;
      })
      .join("");

  function stationControls({
    station,
    zone,
    deck,
    ship,
    power,
    capacity,
    system,
    cIcon,
    c,
    canPlan,
  }) {
    const s = ship.zones[zone];
    const pulse = station === "white-lower";
    const light = deck === "lower" && !pulse;
    const energyName = system === "shield" ? t("app.shield") : t("app.reactor");
    const charge =
      system === "shield"
        ? t("tactical.charge_the_shield")
        : t("tactical.refill_the_reactor");
    const centralRefuel = station === "white-lower";
    const sourceValue = centralRefuel
      ? ship.fuel
      : system === "shield"
        ? s.reactor
        : ship.zones.white.reactor;
    const sourceName = centralRefuel
      ? t("app.fuel")
      : `${t("app.reactor")} ${zoneName(system === "shield" ? zone : "white")}`;
    const sourceIcon = centralRefuel ? "fuel" : "reactor";
    const weapon = pulse
      ? t("tactical.pulse_cannon")
      : light
        ? t("tactical.light_laser")
        : t("tactical.heavy_laser");
    const powerLabel = t("tactical.weapon_power", { power });
    const pulseRange = pulse ? 2 - Number(s.damage.includes("lower-weapon")) : 3;
    const pulseRangeShort =
      pulseRange === 1
        ? t("tactical.range_one_short")
        : t("tactical.range_short", { range: pulseRange });
    const pulseRangeLabel =
      pulseRange === 1
        ? t("tactical.range_one_label")
        : t("tactical.range_label", { range: pulseRange });
    const weaponArt = pulse ? "pulse" : light ? "light-laser" : "laser";
    const fireText = pulse
      ? pulseRange === 1
        ? t("tactical.pulse_cannon_damaged_description")
        : t("tactical.pulse_cannon_description", { range: pulseRange })
      : light
        ? t("tactical.the_light_laser_has_its_own_battery_it")
        : t("tactical.firing_uses_1_energy_from_this_zone_s");
    const chargeText = centralRefuel
      ? t("tactical.one_fuel_capsule_fills_the_central_reactor_to")
      : system === "shield"
        ? t("tactical.b_transfers_energy_from_this_zone_s_reactor")
        : t("tactical.b_transfers_energy_from_the_central_reactor_into");
    const cText = {
      "white-upper": t("tactical.perform_c_here_on_turns_1_2_4"),
      "blue-upper": t("tactical.c_takes_this_room_s_battlebots_or_reactivates"),
      "red-lower": t("tactical.c_takes_this_room_s_battlebots_or_reactivates"),
      "red-upper": t("tactical.with_active_battlebots_c_launches_you_in_an"),
      "white-lower": t(
        "tactical.c_performs_visual_confirmation_which_can_earn_points",
      ),
      "blue-lower": t("tactical.c_launches_a_rocket_it_attacks_on_the"),
    }[station];
    const sourceZone = system === "shield" ? zone : "white";
    const sourceCapacity = (sourceZone === "white" ? 5 : 3) - Number(ship.zones[sourceZone].damage.includes("reactor"));
    const flow = `<div class="energy-flow"><span>${illustration(sourceIcon)}${centralRefuel ? fuelRack(sourceValue, t) : energyCells(sourceValue, sourceCapacity, t)}<small>${esc(sourceName)}</small></span>${pictogram("right")}<span>${illustration(system)}${energyCells(s[system], capacity, t)}<small>${esc(energyName)}</small></span></div>`;
    const details = (key, art, text, extra = "") =>
      `<template>${key === "B" ? "" : `<div class="system-detail-art">${illustration(art)}</div>`}<p class="room-location">${esc(zoneName(zone))} · ${deck === "upper" ? t("tactical.upper_deck") : t("tactical.lower_deck")}</p>${extra}<p>${richActionText(text)}</p><p class="planning-note">${t("tactical.program_on_a_turn_when_your_crew_member", { value1: actionName(key) })}</p>${canPlan ? `<button class="primary icon-label" data-pick-action="${key}"><span class="action-key">${pictogram(key)}</span>${t("tactical.show_my_cards", { value1: actionName(key) })}</button>` : ""}</template>`;
    return `<div class="systems illustrated-systems">
      <div class="system-card weapon-system"><button title="${esc(pulse ? `${weapon} · ${pulseRangeLabel}` : weapon)}" data-inspect="system-${station}-A" data-inspect-title="${esc(weapon)}" aria-haspopup="dialog" aria-label="${esc(pulse ? `${weapon} · ${powerLabel} · ${pulseRangeLabel}` : `${weapon} · ${powerLabel}`)}"><span class="action-key">${pictogram("A")}</span>${illustration(weaponArt)}<span class="system-caption"><strong>${t("tactical.fire")}</strong><span class="power-value">${symbol("impact", powerLabel, power)}${pulse ? `<span class="weapon-range" title="${esc(pulseRangeLabel)}">${esc(pulseRangeShort)}</span>` : ""}</span></span></button>${details("A", weaponArt, fireText, `<div class="weapon-facts">${symbol("impact", powerLabel, power)}${pulse ? symbol("pulse", pulseRangeLabel, pulseRangeLabel) : ""}${symbol(light ? "check" : "reactor", light ? t("tactical.own_battery") : t("tactical.cost_1_energy"), light ? t("tactical.own_battery_defc21") : "−1")}</div>`)}</div>
      <div class="system-card energy-system ${s[system] === 0 ? "depleted" : ""}"><button title="${esc(t("tactical.energy_cells", { value: s[system], capacity }))}" data-inspect="system-${station}-B" data-inspect-title="${esc(charge)}" aria-haspopup="dialog" aria-label="${esc(`${charge} · ${s[system]}/${capacity}`)}"><span class="action-key">${pictogram("B")}</span>${illustration(system)}<span class="system-caption"><strong>${t("tactical.charge")}</strong>${energyCells(s[system], capacity, t)}</span></button>${details("B", system, chargeText, flow)}</div>
      ${(() => {
        let bayClass = "";
        let bayStatus = "";
        let bayLabel = c;
        if (station === "blue-lower") {
          const total = Math.max(3, ship.rockets ?? 0);
          bayStatus = `<span class="rocket-pips" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="rocket-pip ${i < (ship.rockets ?? 0) ? "filled" : "empty"}"></i>`).join("")}</span>`;
          bayLabel = `${c} · ${t("tactical.rockets_remaining", { count: ship.rockets ?? 0 })}`;
        } else if (station === "white-upper") {
          const phases = ship.computer ?? [false, false, false];
          bayStatus = `<span class="computer-pips" aria-hidden="true">${phases.map((ok, i) => `<i class="computer-pip ${ok ? "maintained" : ""}">${i + 1}</i>`).join("")}</span>`;
          bayLabel = `${c} · ${phases.map((ok, i) => `${t("app.phase_number", { phase: i + 1 })} : ${ok ? t("app.maintained") : t("app.not_maintained")}`).join(" · ")}`;
        } else if (station === "blue-upper" || station === "red-lower") {
          const bayBot = (ship.bots ?? []).find(
            (b) => b.station === station && b.owner === null,
          );
          const state = !bayBot ? "deployed" : bayBot.disabled ? "disabled" : "ready";
          bayClass = ` bot-bay bot-${state}`;
          bayStatus = `<span class="bay-status-pip ${state}" aria-hidden="true"></span>`;
          bayLabel = `${c} · ${t(`tactical.squad_${state}`)}`;
        } else if (station === "red-upper") {
          const inSpace = (ship.crew ?? []).some((p) => p.space > 0);
          if (inSpace) bayClass = " bay-deployed";
          bayLabel = inSpace ? `${c} · ${t("tactical.interceptor_in_space")}` : c;
        }
        return `<div class="system-card special-system${bayClass}"><button title="${esc(bayLabel)}" data-inspect="system-${station}-C" data-inspect-title="${esc(c)}" aria-haspopup="dialog" aria-label="${esc(bayLabel)}"><span class="action-key">${pictogram("C")}</span>${illustration(cIcon)}<span class="system-caption"><strong>${esc(c)}</strong>${bayStatus}</span></button>${details("C", cIcon, cText)}</div>`;
      })()}
    </div>`;
  }

  function shipCutaway({
    ship,
    selectedCrew,
    canPlan,
    crewLabel,
    isAndroid = () => false,
    crewAvatar = () => "",
    threats = [],
  }) {
    const internalThreats = threats.filter(
      (th) =>
        th.position === "internal" &&
        !["destroyed", "survived", "discarded"].includes(th.status),
    );
    const zones = ["red", "white", "blue"];
    const movementHelp = (lift) =>
      `<template><div class="passage-explanation">${pictogram(lift ? "lift" : "move")}</div><p>${lift ? t("tactical.program_an_card_to_change_deck_in_this") : t("tactical.program_a_left_or_right_arrow_to_enter")}</p>${canPlan ? `<button class="primary icon-label" data-pick-action="move">${pictogram("move")}${t("tactical.show_my_movement_cards")}</button>` : ""}</template>`;
    const deck = (level) =>
      `<div class="ship-deck deck-${level}">${zones
        .map((zone) => {
          const station = `${zone}-${level}`,
            s = ship.zones[zone];
          const system = level === "upper" ? "shield" : "reactor";
          const capacity =
            (system === "shield"
              ? zone === "white"
                ? 3
                : 2
              : zone === "white"
                ? 5
                : 3) - Number(s.damage.includes(system));
          const [cIcon, c] = {
            "red-upper": ["interceptor", t("app.interceptors")],
            "white-upper": ["computer", t("app.computer")],
            "blue-upper": ["bots", t("app.battlebots")],
            "red-lower": ["bots", t("app.battlebots")],
            "white-lower": ["observation", t("app.visual_confirmation")],
            "blue-lower": ["rocket", t("app.rocket")],
          }[station];
          const pulse = station === "white-lower";
          const power =
            (level === "upper" ? (zone === "white" ? 5 : 4) : pulse ? 1 : 2) -
            Number(s.damage.includes(`${level}-weapon`) && !pulse);
          const occupants = ship.crew.filter(
            (p) => p.station === station && !p.space,
          );
          const roomThreats = internalThreats.filter((th) =>
            th.stations?.includes(station),
          );
          const roomThreatTokens = roomThreats
            .map((th) => {
              const pending = ["pending", "announced", "waiting"].includes(
                th.status,
              );
              const hp = Math.max(0, th.hp - (th.damage ?? 0));
              const intruder =
                th.repair === "bots" || th.repair === "space-bots";
              const repairIcon = intruder ? "bots" : th.repair;
              const tip = `${th.name} · ${pending ? `T${th.turn}` : `${hp}/${th.hp}`}`;
              return `<button type="button" class="ship-threat-token ${pending ? "pending" : ""} ${intruder ? "intruder" : "malfunction"}" data-inspect="${esc(th.instance)}" data-inspect-title="${esc(th.name)} · ${t("app.turn_number", { turn: th.turn })}" aria-haspopup="dialog" title="${esc(tip)}" aria-label="${esc(tip)}">${threatIllustration(th)}${repairIcon ? `<span class="ship-threat-repair">${pictogram(repairIcon)}</span>` : ""}<b>${pending ? `T${th.turn}` : hp}</b></button>`;
            })
            .join("");
          const deckName =
            level === "upper"
              ? t("tactical.upper_deck")
              : t("tactical.lower_deck");
          return `<section class="station ${occupants.some((p) => p.id === selectedCrew) ? "selected-station" : ""} ${roomThreats.length ? "has-threat" : ""}" data-station="${station}" style="--zone:var(--${zone})" aria-label="${esc(zoneName(zone))} · ${deckName}"><div class="station-title">${level === "upper" && s.damage.length ? `<span class="damage">${symbol("warning", `${t("tactical.zone_damage")} : ${s.damage.length}/6`, `${s.damage.length}/6`)}</span>` : ""}</div>${stationControls({ station, zone, deck: level, ship, power, capacity, system, cIcon, c, canPlan })}<div class="occupants">${occupants.map((p) => `<span style="${playerColor(p.id) ? `--player-color:${playerColor(p.id)};--player-stroke:#c4d4e0` : ""}" data-crew="${p.id}" class="crew-pawn ${p.id === selectedCrew ? "selected" : ""} ${p.knockedOut ? "out" : ""}" role="img" title="${esc(crewLabel(p.id))}${p.knockedOut ? " · " + t("tactical.knocked_out") : ""}${p.bots !== null ? " · " + t("app.battlebots") : ""}" aria-label="${esc(crewLabel(p.id))}${p.knockedOut ? " · " + t("tactical.knocked_out") : ""}${p.bots !== null ? " · " + t("app.battlebots") : ""}">${isAndroid(p.id) ? equipmentPicture("android") : crewAvatar(p.id) ? `<img class="pawn-avatar" src="${esc(crewAvatar(p.id))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : pictogram("crew")}<b>${p.id + 1}</b>${p.bots !== null ? `<i class="bot-carry ${ship.bots?.[p.bots]?.disabled ? "disabled" : ""}">${pictogram("bots")}</i>` : ""}</span>`).join("")}${roomThreatTokens}</div></section>`;
        })
        .join(
          "",
        )}${[1, 2].map((i) => `<div class="ship-passage passage-${i}"><button data-inspect="door-${level}-${i}" data-inspect-title="${t("tactical.doors_same_deck")}" aria-label="${t("tactical.passage")} ${esc(zoneName(zones[i - 1]))} ↔ ${esc(zoneName(zones[i]))} · ${level === "upper" ? t("tactical.upper_deck") : t("tactical.lower_deck")}" aria-haspopup="dialog">${pictogram("move")}</button>${movementHelp(false)}</div>`).join("")}</div>`;
    const pilotsInSpace = (ship.crew ?? []).filter((p) => p.space > 0);
    const spaceFlight = pilotsInSpace.length
      ? `<div class="interceptor-space">${pilotsInSpace
          .map((p) => {
            const labelText = `${t("app.interceptors")} · ${crewLabel(p.id)} · ${t("tactical.range_label", { range: p.space })}${p.knockedOut ? " · " + t("tactical.knocked_out") : ""}`;
            return `<div class="space-pilot ${p.knockedOut ? "out" : ""}" role="img" title="${esc(labelText)}" aria-label="${esc(labelText)}"><span class="space-ship">${equipmentPicture("interceptor")}</span><span class="space-pilot-crew" style="${playerColor(p.id) ? `--player-color:${playerColor(p.id)}` : ""}">${isAndroid(p.id) ? equipmentPicture("android") : crewAvatar(p.id) ? `<img class="pawn-avatar" src="${esc(crewAvatar(p.id))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : pictogram("crew")}<b>${p.id + 1}</b></span><span class="space-range" aria-hidden="true">${[1, 2, 3].map((r) => `<i class="${r <= p.space ? "reached" : ""} ${r === p.space ? "active" : ""}">${r}</i>`).join("")}</span></div>`;
          })
          .join("")}</div>`
      : "";
    return `<div class="ship-vessel">${spaceFlight}<div class="ship-hull"><div class="ship-zones" aria-hidden="true">${zones.map(z => `<span style="--zone:var(--${z})"></span>`).join("")}</div><div class="ship-bow" aria-hidden="true"><svg viewBox="0 0 600 46" preserveAspectRatio="none"><path class="hull-shell" d="M2 46V32L40 20 200 10 240 3h120l40 7 160 10 38 12v14"/><path class="bridge-window" d="m237 16 11-6h104l11 6-13 12H250Z"/><path d="M275 11v16m50-16v16M32 39h135m266 0h135"/></svg></div>${deck("upper")}<div class="between-decks"><svg class="energy-conduits" viewBox="0 0 600 44" preserveAspectRatio="none" aria-hidden="true"><path class="conduit-back" d="M300 44V28H120V44m180-16h180v16M100 44V0M300 28V0M500 44V0"/><path d="M300 44V28H120V44m180-16h180v16M100 44V0M300 28V0M500 44V0"/><path d="m96 6 4-4 4 4m192 0 4-4 4 4m192 0 4-4 4 4M116 38l4 4 4-4m352 0 4 4 4-4M193 24l-5 4 5 4m214-8 5 4-5 4"/></svg>${zones.map((z) => `<div class="lift-bay"><button class="lift-control ${ship.zones[z].damage.includes("lift") ? "damaged-lift" : ""}" data-inspect="lift-${z}" data-inspect-title="${t("tactical.gravolift")} · ${esc(zoneName(z))}" aria-label="${t("tactical.gravolift")} · ${esc(zoneName(z))}${ship.zones[z].damage.includes("lift") ? " · " + t("tactical.damaged") : ""}" aria-haspopup="dialog">${pictogram("lift")}</button>${movementHelp(true)}</div>`).join("")}</div>${deck("lower")}</div><div class="ship-stern">${zones.map(z => z === "white" ? fuelRack(ship.fuel, t) : `<span aria-hidden="true"><i></i><i></i><i></i></span>`).join("")}</div></div><div class="ship-key"><span>${pictogram("A")}${t("tactical.fire")}</span><span>${pictogram("B")}${t("app.energy")}</span><span>${pictogram("C")}${t("app.systems")}</span></div>`;
  }

  function threatPortrait(th) {
    const hp = Math.max(0, th.hp - (th.damage ?? 0));
    const pending = ["pending", "announced", "waiting"].includes(th.status);
    const gone = ["destroyed", "survived", "discarded"].includes(th.status);
    const impacted = th.positionOnTrack === 1 && th.effects?.Z?.some(
      (effect) => effect.type === "attack" &&
        ["hp", "double-hp", "triple-hp"].includes(effect.amount),
    );
    const outcome =
      th.status === "destroyed"
        ? "destroyed"
        : th.status === "survived"
          ? impacted ? "impact" : "escaped"
          : th.status === "discarded"
            ? "discarded"
            : null;
    const status = outcome ? t(`tactical.${outcome}`) : null;
    const outcomeIcon = { destroyed: "check", impact: "impact", escaped: "escape", discarded: "close" }[outcome];
    const phased = !gone && !!th.phasedOut;
    const hiddenStealth = !gone && !!th.stealth && !th.flags?.includes("revealed");
    const phaseStateBadge = phased
      ? `<span class="threat-state-badge phased">${esc(t("app.phased_out"))}</span>`
      : hiddenStealth
        ? `<span class="threat-state-badge stealth">${esc(t("app.stealth_badge"))}</span>`
        : "";
    const visual = threatIllustration(th);
    const internal = th.position === "internal";
    const stations = internal
      ? (th.stations ?? [])
      : [`${th.zone}-upper`, `${th.zone}-lower`];
    const targetName = internal
      ? `${t("tactical.affected_rooms")} : ${stations
          .map((s) => {
            const [z, d] = s.split("-");
            return `${zoneName(z)} ${d === "upper" ? "↑" : "↓"}`;
          })
          .join(", ")}`
      : `${t("tactical.trajectory")} : ${zoneName(th.zone)}`;
    const target = `<span class="threat-target" style="--zone:var(--${["red", "white", "blue"].includes(th.zone) ? th.zone : "cyan"})" role="img" aria-label="${esc(targetName)}" title="${esc(targetName)}">${shipLocator(stations, internal ? null : th.zone)}</span>`;
    return `<span class="threat-portrait ${pending ? "pending-threat" : ""} ${gone ? "resolved-threat" : ""} ${phased ? "phased-threat" : ""} ${hiddenStealth ? "stealth-threat" : ""}" ${outcome ? `data-outcome="${outcome}"` : ""}>${target}${visual}${phaseStateBadge}<span class="threat-hud"><span class="hull-gauge"><span>${symbol("hull", `${t("app.hit_points")} : ${hp}/${th.hp}`, `<b>${hp}<small>/${th.hp}</small></b>`)}</span><span class="hull-bar"><i style="width:${Math.max(0, Math.min(100, (hp / Math.max(1, th.hp)) * 100))}%"></i></span></span>${!internal || th.shield ? `<span class="shield-badge armor-badge">${symbol("armor", t("tactical.enemy_shield_tooltip", { count: th.shield }), `<b>${th.shield}</b>`)}</span>` : ""}</span>${status ? `<span class="threat-outcome"><span class="outcome-symbol">${pictogram(outcomeIcon)}</span><span>${esc(status)}</span></span>` : ""}</span>`;
  }
  return { shipCutaway, threatPortrait };
}
