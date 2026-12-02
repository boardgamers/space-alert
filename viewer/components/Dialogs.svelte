<script lang="ts">
  import { illustration } from "../../preview/art.js";
  import { lessonCopy } from "../../preview/i18n.js";
  import { equipmentPicture, pictogram } from "../../preview/icons.js";
  import { energyCells, fuelRack } from "../../preview/resource-cells.js";
  import {
    traitDescriptions,
    threatCounterHint,
    zoneLabel,
    missionTitle,
  } from "../../preview/text.js";
  import {
    actionLabel,
    richActionTextHtml,
    stationLabel,
    threatEffectRows,
  } from "../helpers.ts";
  import type { ConsoleStore } from "../store.svelte.ts";
  import type { Deck, Station, ThreatView, Zone } from "../types.ts";
  import ThreatCard from "./ThreatCard.svelte";

  let { store }: { store: ConsoleStore } = $props();

  let dialogEl: HTMLDialogElement | undefined = $state();

  // Setup form state (for local preview server only)
  let setupPlayers = $state("4");
  let setupMission = $state("realmission1");
  let setupUntimed = $state("0");
  let setupDifficulty = $state("1,2");
  let setupSerious = $state("1,2");
  let setupExpansion = $state("0");
  let newExplorerName = $state("");

  $effect(() => {
    if (!dialogEl) return;
    if (store.activePanel) {
      if (!dialogEl.open) dialogEl.showModal();
    } else if (dialogEl.open) {
      dialogEl.close();
    }
  });

  const inspectedThreat = $derived.by(() => {
    const target = store.inspectTarget;
    if (!target || target.kind !== "threat") return null;
    return (
      store.rawThreats.find((th) => th.instance === target.instance) ?? null
    );
  });

  const inspectedStation = $derived.by(() => {
    const target = store.inspectTarget;
    const ship = store.displayedShip;
    if (!target || target.kind !== "station" || !ship) return null;
    const station: Station = target.station;
    const [zone, deck] = station.split("-") as [Zone, Deck];
    const s = ship.zones[zone];
    const system = deck === "upper" ? "shield" : "reactor";
    const capacity =
      (system === "shield"
        ? zone === "white"
          ? 3
          : 2
        : zone === "white"
          ? 5
          : 3) - Number(s.damage.includes(system));
    const pulse = station === "white-lower";
    const light = deck === "lower" && !pulse;
    const power =
      (deck === "upper" ? (zone === "white" ? 5 : 4) : pulse ? 1 : 2) -
      Number(s.damage.includes(`${deck}-weapon`) && !pulse);
    const art =
      target.action === "A"
        ? pulse
          ? "pulse"
          : deck === "upper"
            ? "laser"
            : "light-laser"
        : target.action === "B"
          ? system
          : (
              {
                "red-upper": "interceptor",
                "white-upper": "computer",
                "blue-upper": "bots",
                "red-lower": "bots",
                "white-lower": "observation",
                "blue-lower": "rocket",
              } as const
            )[station];
    const weaponDamaged = s.damage.includes(`${deck}-weapon`);
    const energyDamaged = s.damage.includes(system);
    const pulseDamaged = pulse && weaponDamaged;
    const damageBanner =
      target.action === "A" && weaponDamaged
        ? store.t(pulse ? "tactical.damaged_pulse_note" : "tactical.damaged_weapon_note")
        : target.action === "B" && energyDamaged
          ? store.t("tactical.damaged_energy_note")
          : "";
    const doubleActions = !!store.view?.mission?.doubleActions;
    const weaponRangeLabel = pulse
      ? pulseDamaged
        ? store.t("tactical.range_one_label")
        : store.t("tactical.range_label", { range: 2 })
      : store.t("app.range_band", { range: "1–3" });
    const specialRangeLabel =
      station === "blue-lower"
        ? store.t("tactical.range_label", { range: 2 })
        : station === "red-upper"
          ? doubleActions
            ? store.t("tactical.range_label", { range: 3 })
            : store.t("tactical.range_one_label")
          : "";
    const text =
      target.action === "A"
        ? pulse
          ? pulseDamaged
            ? store.t("tactical.pulse_cannon_damaged_description")
            : store.t("tactical.pulse_cannon_description", { range: 2 })
          : light
            ? store.t("tactical.the_light_laser_has_its_own_battery_it")
            : store.t("tactical.firing_uses_1_energy_from_this_zone_s")
        : target.action === "B"
          ? zone === "white" && deck === "lower"
            ? store.t("tactical.one_fuel_capsule_fills_the_central_reactor_to")
            : system === "shield"
              ? store.t("tactical.b_transfers_energy_from_this_zone_s_reactor")
              : store.t("tactical.b_transfers_energy_from_the_central_reactor_into")
          : (
              {
                "white-upper": store.t("tactical.perform_c_here_on_turns_1_2_4"),
                "blue-upper": store.t(
                  "tactical.c_takes_this_room_s_battlebots_or_reactivates",
                ),
                "red-lower": store.t(
                  "tactical.c_takes_this_room_s_battlebots_or_reactivates",
                ),
                "red-upper": store.t(
                  "tactical.with_active_battlebots_c_launches_you_in_an",
                ),
                "white-lower": store.t(
                  "tactical.c_performs_visual_confirmation_which_can_earn_points",
                ),
                "blue-lower": store.t(
                  "tactical.c_launches_a_rocket_it_attacks_on_the",
                ),
              } as const
            )[station];
    const centralRefuel = zone === "white" && deck === "lower";
    const sourceZone: Zone = system === "shield" ? zone : "white";
    const sourceCapacity =
      (sourceZone === "white" ? 5 : 3) -
      Number(ship.zones[sourceZone].damage.includes("reactor"));
    const sourceValue = centralRefuel
      ? ship.fuel
      : ship.zones[sourceZone].reactor;
    return {
      station,
      zone,
      deck,
      action: target.action,
      art,
      text,
      pulse,
      weaponRangeLabel,
      specialRangeLabel,
      rockets: ship.rockets ?? 0,
      light,
      power,
      system,
      value: s[system],
      capacity,
      centralRefuel,
      sourceIcon: centralRefuel ? "fuel" : "reactor",
      sourceName: centralRefuel
        ? store.t("app.fuel")
        : store.t("app.reactor"),
      sourceValue,
      sourceCapacity,
      energyName:
        system === "shield" ? store.t("app.shield") : store.t("app.reactor"),
      damageBanner,
    };
  });

  function renderCalledThreat(data: ThreatView["calledCard"]): ThreatView[] {
    const out: ThreatView[] = [];
    let cur = data;
    while (cur?.card) {
      out.push(cur.card);
      cur = cur.calledCard as ThreatView["calledCard"];
    }
    return out;
  }

  function pickFilter(action: string) {
    store.handFilter = action;
    store.closeDialog();
    store.cue("select");
  }
</script>

<dialog
  id="console-menu"
  class="console-dialog"
  aria-labelledby="menu-title"
  bind:this={dialogEl}
  onclose={() => store.closeDialog()}
  onclick={(e) => {
    if (e.target === dialogEl) store.closeDialog();
  }}
>
  <div class="dialog-header">
    <h2 id="menu-title">{store.dialogTitle}</h2>
    <button
      type="button"
      data-close-dialog
      aria-label={store.t("navigation.close")}
      onclick={() => store.closeDialog()}
    >
      ×
    </button>
  </div>

  <div class="dialog-body">
    <!-- Log / Journal -->
    {#if store.activePanel === "journal"}
      {@const timeline = store.journalTimeline}
      <section id="journal" class="log-timeline">
        {#if !timeline.groups.length}
          <p class="log-empty">{store.t("app.awaiting_the_first_detections")}</p>
        {:else}
          <div id="announcements" class="log-groups">
            {#each timeline.groups as group (group.key)}
              <div class="log-turn-group">
                {#if timeline.mode === "resolution" && group.turn !== null}
                  <button
                    type="button"
                    class="log-turn-head"
                    class:is-jump={group.isJump}
                    onclick={() => store.jumpToTurn(group.turn!)}
                  >
                    {#if group.isJump}
                      {@html pictogram("ship")}
                    {/if}
                    <span>{group.label}</span>
                  </button>
                {/if}
                <ul class="log-entries">
                  {#each group.items as item (item.id)}
                    <li class="log-entry tone-{item.tone}">
                      <span class="log-icon" class:has-badge={!!item.badge}>
                        {@html pictogram(item.icon)}
                        {#if item.badge}<b>{item.badge}</b>{/if}
                      </span>
                      {#if item.time}
                        <span class="log-time">{item.time}</span>
                      {/if}
                      {#if item.crew !== null}
                        {@const g = store.view?.game}
                        {@const isBot = !g || g.solo || item.crew >= (store.view?.players.length ?? 0)}
                        {@const av = !isBot ? store.playerAvatarUrl(item.crew) : ""}
                        {@const color = !isBot ? store.playerColor(item.crew) : ""}
                        <span
                          class="log-crew-pill"
                          style={color ? `--player-color:${color}` : undefined}
                        >
                          {#if isBot}
                            {@html equipmentPicture("android")}
                            <b>{item.crew + 1}</b>
                          {:else if av}
                            <img class="log-crew-avatar" src={av} alt="" referrerpolicy="no-referrer" />
                            <b>{store.playerName(item.crew)}</b>
                          {:else}
                            {@html pictogram("crew")}
                            <b>{store.playerName(item.crew)}</b>
                          {/if}
                        </span>
                      {/if}
                      <span class="log-text">{item.text}</span>
                    </li>
                  {/each}
                </ul>
              </div>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    <!-- Local Lessons -->
    {#if store.activePanel === "lessons"}
      <section id="lessons">
        <div id="lesson-list">
          {#each store.lessons as l (l.id)}
            <button
              type="button"
              data-lesson={l.id}
              onclick={() => {
                store.closeDialog();
                if (store.host?.openLesson) store.host.openLesson(l.id);
                else void store.perform(() => store.localPost("/api/lesson", { id: l.id }));
              }}
            >
              {lessonCopy(l.id, store.locale).title}
            </button>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Local Setup -->
    {#if store.activePanel === "setup"}
      <section id="setup">
        <form
          id="new-session"
          onsubmit={(e) => {
            e.preventDefault();
            store.closeDialog();
            void store.perform(() =>
              store.localPost("/api/new", {
                players: Number(setupPlayers),
                mission: setupMission,
                untimed: setupUntimed === "1",
                difficulty: setupDifficulty.split(",").map(Number),
                seriousDifficulty: setupSerious.split(",").map(Number),
                threatExpansion: setupExpansion === "1",
              }),
            );
          }}
        >
          <label>
            {store.t("app.players")}
            <select id="players" bind:value={setupPlayers}>
              {#each ["1", "2", "3", "4", "5"] as n (n)}
                <option value={n}>{n}</option>
              {/each}
            </select>
          </label>
          <label>
            {store.t("app.mission")}
            <select id="mission" bind:value={setupMission}>
              {#each store.missions as m (m.id)}
                <option value={m.id}>{missionTitle(m.title, store.locale)}</option>
              {/each}
            </select>
          </label>
          <label>
            {store.t("app.untimed_planning")}
            <select id="untimed-planning" bind:value={setupUntimed}>
              <option value="0">{store.t("app.standard")}</option>
              <option value="1">{store.t("app.untimed_badge")}</option>
            </select>
          </label>
          <label>
            {store.t("app.common_threats")}
            <select id="difficulty" bind:value={setupDifficulty}>
              <option value="1">{store.t("app.level_1")}</option>
              <option value="1,2">{store.t("app.levels_1_2")}</option>
              <option value="1,2,3">{store.t("app.all_levels")}</option>
            </select>
          </label>
          <label>
            {store.t("app.serious_threats")}
            <select id="serious-difficulty" bind:value={setupSerious}>
              <option value="1">{store.t("app.level_1")}</option>
              <option value="1,2">{store.t("app.levels_1_2")}</option>
              <option value="1,2,3">{store.t("app.all_levels")}</option>
            </select>
          </label>
          <label>
            {store.t("app.threats")}
            <select id="threat-expansion" bind:value={setupExpansion}>
              <option value="0">{store.t("app.base_game")}</option>
              <option value="1">{store.t("app.the_new_frontier")}</option>
            </select>
          </label>
          <button type="submit" class="primary">{store.t("app.new_session")}</button>
        </form>
      </section>
    {/if}

    <!-- Careers -->
    {#if store.activePanel === "careers"}
      <section id="careers">
        {#if !store.host}
          <form
            id="create-explorer"
            onsubmit={(e) => {
              e.preventDefault();
              void store.perform(async () => {
                await store.localPost("/api/career", {
                  type: "create",
                  name: newExplorerName,
                  cloning: false,
                });
                newExplorerName = "";
              });
            }}
          >
            <input
              id="explorer-name"
              bind:value={newExplorerName}
              placeholder={store.t("app.name")}
            />
            <button type="submit">{store.t("app.create_explorer")}</button>
          </form>
        {/if}
        <div id="explorers">
          {#each store.view?.explorers ?? [] as ex (ex.id)}
            <article class="explorer">
              <strong>{ex.name}</strong>
              <span> · Lv {ex.level} · {ex.xp} XP</span>
            </article>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Rules / Guide -->
    {#if store.activePanel === "help"}
      <section id="help" class="quick-guide">
        <div class="pictogram-legend">
          {#each [
            ["A", store.t("app.weapons_fire_or_repair")],
            ["B", store.t("app.energy_transfer_or_repair")],
            ["C", store.t("app.systems_operate_or_repair")],
            ["bots", store.t("app.battlebot_attack")],
            ["move", store.t("app.movement")],
            ["lift", store.t("app.change_deck")],
            ["wait", store.t("basics.wait")],
          ] as [iconName, text] (iconName)}
            <span>{@html pictogram(iconName)}<span>{text}</span></span>
          {/each}
        </div>
        <ul class="guide-principles">
          <li>{@html store.t("guide.principle_order")}</li>
          <li>{@html store.t("guide.principle_threats")}</li>
          <li>{@html store.t("guide.principle_computer")}</li>
          <li>{@html store.t("guide.principle_damage")}</li>
          <li>{@html store.t("guide.principle_hull")}</li>
          <li>{@html store.t("guide.principle_heroic")}</li>
          <li>{@html store.t("guide.principle_special_threats")}</li>
          <li>{@html store.t("guide.principle_untimed")}</li>
          <li>{@html store.t("guide.principle_controls")}</li>
        </ul>
        <div class="guide-footer">
          <a
            class="primary icon-label guide-tutorial-link"
            href={store.host ? "/boardgame/space-alert/learn" : "/learn"}
            target="_blank"
            rel="noopener"
          >
            {@html pictogram("training")}
            <span>{store.t("guide.open_tutorials")}</span>
          </a>
        </div>
      </section>
    {/if}

    <!-- Inspection Modal (Threat / Station / Lift / Door) -->
    {#if store.activePanel === "inspection"}
      <section id="inspection">
        {#if inspectedThreat}
          <div class="threat-facts">
            <span class="symbol-stat">
              {@html pictogram("speed")}<span>{inspectedThreat.speed}</span>
            </span>
            {#if inspectedThreat.positionOnTrack}
              <span class="threat-distance">
                {store.t("app.space_number", { space: inspectedThreat.positionOnTrack })}
              </span>
            {/if}
          </div>
          <p>
            {inspectedThreat.position === "internal"
              ? `${(inspectedThreat.stations ?? []).map((s) => stationLabel(s, store.locale)).join(", ")} · ${actionLabel(inspectedThreat.repair ?? "", store.locale)}`
              : zoneLabel(inspectedThreat.zone ?? "white", store.locale)}
          </p>
          {@const counterText = threatCounterHint(inspectedThreat, store.locale)}
          {#if counterText}
            <div class="threat-counter-box">
              <strong>{store.t("threat.how_to_handle")}</strong>
              <p>{@html richActionTextHtml(counterText, store.locale)}</p>
            </div>
          {/if}
          {#each traitDescriptions(inspectedThreat, store.locale) as trait (trait)}
            <p class="trait">{trait}</p>
          {/each}
          {#each threatEffectRows(inspectedThreat, store.locale) as row (row.mark)}
            <p class="threat-effect-row">
              {#if row.icon}
                <span
                  class="detail-mark-badge"
                  title={row.mark}
                  aria-label={row.mark}
                >
                  {@html pictogram(row.icon)}
                  {#if row.value}
                    <b>{row.value}</b>
                  {/if}
                </span>
              {:else}
                <b>{row.mark}</b>
              {/if}
              <span>{row.text}</span>
            </p>
          {/each}
          {#each renderCalledThreat(inspectedThreat.calledCard) as called (called.name)}
            <div class="called-threat">
              <h4>{store.t("app.reinforcement")} · {called.name}</h4>
              <p>
                {called.hp} ♥ · {called.shield} ⛨ · {store.t("app.speed_value", { speed: called.speed })}
              </p>
              {#each traitDescriptions(called, store.locale) as ct (ct)}
                <p>{ct}</p>
              {/each}
              {#each threatEffectRows(called, store.locale) as crow (crow.mark)}
                <p class="threat-effect-row">
                  {#if crow.icon}
                    <span class="detail-mark-badge" title={crow.mark}>
                      {@html pictogram(crow.icon)}
                      {#if crow.value}<b>{crow.value}</b>{/if}
                    </span>
                  {:else}
                    <b>{crow.mark}</b>
                  {/if}
                  <span>{crow.text}</span>
                </p>
              {/each}
            </div>
          {/each}
          <ThreatCard {store} threat={inspectedThreat} />
        {:else if inspectedStation}
          {#if inspectedStation.action !== "B"}
            <div class="system-detail-art">
              {@html illustration(inspectedStation.art)}
            </div>
          {/if}
          <p class="room-location">
            {zoneLabel(inspectedStation.zone, store.locale)} ·
            {inspectedStation.deck === "upper"
              ? store.t("tactical.upper_deck")
              : store.t("tactical.lower_deck")}
          </p>
          {#if inspectedStation.damageBanner}
            <p class="system-damage-banner" role="status">
              {@html pictogram("warning")}
              <span>{inspectedStation.damageBanner}</span>
            </p>
          {/if}
          {#if inspectedStation.action === "A"}
            <div class="weapon-facts">
              <span class="symbol-stat">
                {@html pictogram("impact")}<span>{inspectedStation.power}</span>
              </span>
              <span class="symbol-stat">
                {@html pictogram(inspectedStation.pulse ? "pulse" : "laser")}
                <span>{inspectedStation.weaponRangeLabel}</span>
              </span>
              <span class="symbol-stat">
                {@html pictogram(inspectedStation.light ? "check" : "reactor")}
                <span>
                  {inspectedStation.light
                    ? store.t("tactical.own_battery_defc21")
                    : "−1"}
                </span>
              </span>
            </div>
          {:else if inspectedStation.action === "C" && inspectedStation.station === "blue-lower"}
            <div class="weapon-facts">
              <span class="symbol-stat">
                {@html pictogram("impact")}<span>3</span>
              </span>
              <span class="symbol-stat">
                {@html pictogram("rocket")}
                <span>{inspectedStation.specialRangeLabel}</span>
              </span>
              <span class="symbol-stat">
                {@html pictogram("clock")}
                <span>{store.t("tactical.rockets_remaining", { count: inspectedStation.rockets })}</span>
              </span>
            </div>
          {:else if inspectedStation.action === "C" && inspectedStation.station === "red-upper"}
            <div class="weapon-facts">
              <span class="symbol-stat">
                {@html pictogram("impact")}<span>3 / 1</span>
              </span>
              <span class="symbol-stat">
                {@html pictogram("interceptor")}
                <span>{inspectedStation.specialRangeLabel}</span>
              </span>
              <span class="symbol-stat">
                {@html pictogram("bots")}
                <span>{store.t("app.battlebots")}</span>
              </span>
            </div>
          {:else if inspectedStation.action === "B"}
            <div class="energy-flow">
              <span>
                {@html illustration(inspectedStation.sourceIcon)}
                {@html inspectedStation.centralRefuel
                  ? fuelRack(inspectedStation.sourceValue, store.t)
                  : energyCells(
                      inspectedStation.sourceValue,
                      inspectedStation.sourceCapacity,
                      store.t,
                    )}
                <small>{inspectedStation.sourceName}</small>
              </span>
              {@html pictogram("right")}
              <span>
                {@html illustration(inspectedStation.system)}
                {@html energyCells(
                  inspectedStation.value,
                  inspectedStation.capacity,
                  store.t,
                )}
                <small>{inspectedStation.energyName}</small>
              </span>
            </div>
          {/if}
          <p>{@html richActionTextHtml(inspectedStation.text, store.locale)}</p>
          <p class="planning-note">
            {store.t("tactical.program_on_a_turn_when_your_crew_member", {
              value1: store.t(
                ({ A: "app.weapons", B: "app.energy", C: "app.systems" } as const)[
                  inspectedStation.action
                ],
              ),
            })}
          </p>
          {#if store.isPlanning && store.canOwn}
            <button
              type="button"
              class="primary icon-label"
              onclick={() => pickFilter(inspectedStation.action)}
            >
              <span class="action-key">
                {@html pictogram(inspectedStation.action)}
              </span>
              {store.t("tactical.show_my_cards", {
                value1: store.t(
                  ({ A: "app.weapons", B: "app.energy", C: "app.systems" } as const)[
                    inspectedStation.action
                  ],
                ),
              })}
            </button>
          {/if}
        {:else if store.inspectTarget?.kind === "lift" || store.inspectTarget?.kind === "door"}
          {@const isLift = store.inspectTarget.kind === "lift"}
          <div class="passage-explanation">
            {@html pictogram(isLift ? "lift" : "move")}
          </div>
          <p>
            {store.t(
              isLift
                ? "tactical.program_an_card_to_change_deck_in_this"
                : "tactical.program_a_left_or_right_arrow_to_enter",
            )}
          </p>
          {#if store.isPlanning && store.canOwn}
            <button
              type="button"
              class="primary icon-label"
              onclick={() => pickFilter("move")}
            >
              {@html pictogram("move")}
              {store.t("tactical.show_my_movement_cards")}
            </button>
          {/if}
        {/if}
      </section>
    {/if}
  </div>
</dialog>
