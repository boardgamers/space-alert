<script lang="ts">
  import { illustration, threatIllustration } from "../../preview/art.js";
  import { equipmentPicture, pictogram } from "../../preview/icons.js";
  import { energyCells, fuelRack } from "../../preview/resource-cells.js";
  import { zoneLabel } from "../../preview/text.js";
  import { stationLabel } from "../helpers.ts";
  import type { ConsoleStore } from "../store.svelte.ts";
  import type { Deck, Station, Zone } from "../types.ts";

  let { store }: { store: ConsoleStore } = $props();

  const zones: Zone[] = ["red", "white", "blue"];
  const decks: Deck[] = ["upper", "lower"];

  const ship = $derived(store.displayedShip);
  const g = $derived(store.view?.game);
  const focus = $derived(store.focusSystems);
  const internalThreats = $derived(
    store.isSimpleShip
      ? []
      : store.visibleThreats.filter(
          (th) =>
            th.position === "internal" &&
            !["destroyed", "survived", "discarded"].includes(th.status),
        ),
  );
  const pilotsInSpace = $derived(
    (ship?.crew ?? []).filter((p) => p.space > 0),
  );
  const plannedStation = $derived(
    store.previewTurn !== null
      ? (store.plannedStations[store.previewTurn - 1] ?? null)
      : null,
  );
  const targetStation = $derived(
    store.isSimpleShip ? (store.view?.tutorial?.targetStation ?? null) : null,
  );

  function isAndroid(id: number): boolean {
    if (!store.view || !g) return true;
    return g.solo || id >= store.view.players.length;
  }

  function crewLabel(id: number): string {
    return store.view?.players[id]?.name ?? store.t("app.android_number", { number: id + 1 });
  }

  function crewAvatar(id: number): string {
    if (isAndroid(id)) return "";
    return store.playerAvatarUrl(id);
  }

  function stationMeta(zone: Zone, deck: Deck) {
    const station: Station = `${zone}-${deck}`;
    const s = ship!.zones[zone];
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
    const weapon = pulse
      ? store.t("tactical.pulse_cannon")
      : deck === "upper"
        ? store.t("tactical.heavy_laser")
        : store.t("tactical.light_laser");
    const weaponArt = pulse
      ? "pulse"
      : deck === "upper"
        ? "laser"
        : "light-laser";
    const charge =
      system === "shield"
        ? store.t("tactical.charge_the_shield")
        : store.t("tactical.refill_the_reactor");
    const weaponDamaged = s.damage.includes(`${deck}-weapon`);
    const energyDamaged = s.damage.includes(system);
    const pulseDamaged = pulse && weaponDamaged;
    const weaponDmgNote = weaponDamaged
      ? store.t(pulse ? "tactical.damaged_pulse_note" : "tactical.damaged_weapon_note")
      : "";
    const energyDmgNote = energyDamaged
      ? store.t("tactical.damaged_energy_note")
      : "";
    const weaponRangeLabel = pulse
      ? pulseDamaged
        ? store.t("tactical.range_one_label")
        : store.t("tactical.range_label", { range: 2 })
      : store.t("app.range_band", { range: "1–3" });
    const weaponRangeShort = pulse
      ? pulseDamaged
        ? store.t("tactical.range_one_short")
        : store.t("tactical.range_short", { range: 2 })
      : store.t("tactical.range_short", { range: 3 });
    const doubleActions = !!store.view?.mission?.doubleActions;
    const specialRangeShort =
      station === "blue-lower"
        ? store.t("tactical.range_short", { range: 2 })
        : station === "red-upper"
          ? doubleActions
            ? store.t("tactical.range_short", { range: 3 })
            : store.t("tactical.range_one_short")
          : "";
    const specialRangeLabel =
      station === "blue-lower"
        ? store.t("tactical.range_label", { range: 2 })
        : station === "red-upper"
          ? doubleActions
            ? store.t("tactical.range_label", { range: 3 })
            : store.t("tactical.range_one_label")
          : "";
    const [cIcon, cName] = (
      {
        "red-upper": ["interceptor", store.t("app.interceptors")],
        "white-upper": ["computer", store.t("app.computer")],
        "blue-upper": ["bots", store.t("app.battlebots")],
        "red-lower": ["bots", store.t("app.battlebots")],
        "white-lower": ["observation", store.t("app.visual_confirmation")],
        "blue-lower": ["rocket", store.t("app.rocket")],
      } as const
    )[station];
    const value = s[system];
    return {
      station,
      s,
      system,
      capacity,
      value,
      pulse,
      light,
      power,
      weapon,
      weaponArt,
      charge,
      cIcon,
      cName,
      weaponDamaged,
      energyDamaged,
      weaponDmgNote,
      energyDmgNote,
      weaponRangeLabel,
      weaponRangeShort,
      specialRangeShort,
      specialRangeLabel,
    };
  }
</script>

{#if ship}
  <div class="section-heading ship-section-heading">
    <h2 id="ship-title">{store.t("app.the_ship")}</h2>
    <span
      id="comms"
      class:offline={!store.view?.communicationsAvailable}
    >
      <span
        class="symbol-stat"
        role="img"
        title={store.t(
          store.view?.communicationsAvailable
            ? "app.communications_online"
            : "app.communications_down_stay_silent",
        )}
        aria-label={store.t(
          store.view?.communicationsAvailable
            ? "app.communications_online"
            : "app.communications_down_stay_silent",
        )}
      >
        {@html pictogram(store.view?.communicationsAvailable ? "comms" : "muted")}
        {#if !store.view?.communicationsAvailable}
          <span>{store.t("app.silence")}</span>
        {/if}
      </span>
    </span>
  </div>

  <div id="ship" class:training-ship={store.isSimpleShip}>
    <div class="ship-vessel">
      {#if pilotsInSpace.length}
        <div class="interceptor-space">
          {#each pilotsInSpace as p (p.id)}
            {@const labelText = `${store.t("app.interceptors")} · ${crewLabel(p.id)} · ${store.t("app.range_band", { range: p.space })}${p.knockedOut ? " · " + store.t("tactical.knocked_out") : ""}`}
            {@const av = crewAvatar(p.id)}
            {@const color = store.playerColor(p.id)}
            <div
              class="space-pilot"
              class:out={p.knockedOut}
              role="img"
              title={labelText}
              aria-label={labelText}
            >
              <span class="space-ship">{@html equipmentPicture("interceptor")}</span>
              <span
                class="space-pilot-crew"
                style={color ? `--player-color:${color}` : undefined}
              >
                {#if isAndroid(p.id)}
                  {@html equipmentPicture("android")}
                {:else if av}
                  <img
                    class="pawn-avatar"
                    src={av}
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                  />
                {:else}
                  {@html pictogram("crew")}
                {/if}
                <b>{p.id + 1}</b>
              </span>
              <span class="space-range" aria-hidden="true">
                {#each [1, 2, 3] as r (r)}
                  <i class:reached={r <= p.space} class:active={r === p.space}>{r}</i>
                {/each}
              </span>
            </div>
          {/each}
        </div>
      {/if}

      <div class="ship-hull">
        <div class="ship-zones" aria-hidden="true">
          {#each zones as z (z)}
            <span style="--zone:var(--{z})"></span>
          {/each}
        </div>
        <div class="ship-bow" aria-hidden="true">
          <svg viewBox="0 0 600 46" preserveAspectRatio="none">
            <path
              class="hull-shell"
              d="M2 46V32L40 20 200 10 240 3h120l40 7 160 10 38 12v14"
            />
            <path
              class="bridge-window"
              d="m237 16 11-6h104l11 6-13 12H250Z"
            />
            <path d="M275 11v16m50-16v16M32 39h135m266 0h135" />
          </svg>
        </div>

        {#each decks as deckLevel (deckLevel)}
          {#if deckLevel === "lower"}
            <div class="between-decks">
              <svg
                class="energy-conduits"
                viewBox="0 0 600 44"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  class="conduit-back"
                  d="M300 44V28H120V44m180-16h180v16M100 44V0M300 28V0M500 44V0"
                />
                <path d="M300 44V28H120V44m180-16h180v16M100 44V0M300 28V0M500 44V0" />
                <path
                  d="m96 6 4-4 4 4m192 0 4-4 4 4m192 0 4-4 4 4M116 38l4 4 4-4m352 0 4 4 4-4M193 24l-5 4 5 4m214-8 5 4-5 4"
                />
              </svg>
              {#each zones as z (z)}
                {@const damaged = ship.zones[z].damage.includes("lift")}
                <div class="lift-bay">
                  <button
                    type="button"
                    class="lift-control"
                    class:damaged-lift={damaged}
                    data-inspect={`lift-${z}`}
                    data-inspect-title={`${store.t("tactical.gravolift")} · ${zoneLabel(z, store.locale)}`}
                    aria-label={`${store.t("tactical.gravolift")} · ${zoneLabel(z, store.locale)}${damaged ? " · " + store.t("tactical.damaged") : ""}`}
                    aria-haspopup="dialog"
                    onclick={() =>
                      store.openInspect(
                        { kind: "lift", zone: z },
                        `${store.t("tactical.gravolift")} · ${zoneLabel(z, store.locale)}`,
                      )}
                  >
                    {@html pictogram("lift")}
                  </button>
                </div>
              {/each}
            </div>
          {/if}

          <div class="ship-deck deck-{deckLevel}">
            {#each zones as zone (zone)}
              {@const m = stationMeta(zone, deckLevel)}
              {@const occupants = ship.crew.filter(
                (p) => p.station === m.station && !p.space,
              )}
              {@const roomThreats = internalThreats.filter((th) =>
                th.stations?.includes(m.station),
              )}
              {@const isGoal = targetStation === m.station}
              {@const goalReached =
                isGoal && ship.crew[0]?.station === m.station}
              {@const firstShotLane =
                store.isFirstShot &&
                (m.station === "white-upper" || m.station === "white-lower")}
              {@const bayBot =
                m.station === "blue-upper" || m.station === "red-lower"
                  ? (ship.bots ?? []).find(
                      (b) => b.station === m.station && b.owner === null,
                    )
                  : undefined}
              {@const botState =
                m.station === "blue-upper" || m.station === "red-lower"
                  ? !bayBot
                    ? "deployed"
                    : bayBot.disabled
                      ? "disabled"
                      : "ready"
                  : null}
              {@const interceptorInSpace =
                m.station === "red-upper" &&
                (ship.crew ?? []).some((p) => p.space > 0)}

              <section
                class="station"
                class:selected-station={occupants.some(
                  (p) => p.id === store.crew,
                )}
                class:has-threat={roomThreats.length > 0}
                class:planned-room={plannedStation === m.station}
                class:tutorial-destination={isGoal}
                class:destination-reached={goalReached}
                class:lesson-lane={firstShotLane}
                data-station={m.station}
                style="--zone:var(--{zone})"
                aria-label={`${zoneLabel(zone, store.locale)} · ${deckLevel === "upper" ? store.t("tactical.upper_deck") : store.t("tactical.lower_deck")}`}
              >
                <div class="station-title">
                  {#if deckLevel === "upper" && m.s.damage.length}
                    <span class="damage">
                      <span
                        class="symbol-stat"
                        role="img"
                        title={`${store.t("tactical.zone_damage")} : ${m.s.damage.length}/6`}
                        aria-label={`${store.t("tactical.zone_damage")} : ${m.s.damage.length}/6`}
                      >
                        {@html pictogram("warning")}
                        <span>{m.s.damage.length}/6</span>
                      </span>
                    </span>
                  {/if}
                </div>

                <div class="systems illustrated-systems">
                  <!-- Weapon (A) -->
                  <div class="system-card weapon-system" class:damaged-system={m.weaponDamaged}>
                    <button
                      type="button"
                      class:lesson-focus={focus.has(`${m.station}-A`)}
                      title={`${m.weapon} · ${m.weaponRangeLabel}${m.weaponDmgNote ? " · " + m.weaponDmgNote : ""}`}
                      data-inspect={`system-${m.station}-A`}
                      data-inspect-title={m.weapon}
                      aria-haspopup="dialog"
                      aria-label={`${m.weapon} · ${store.t("tactical.weapon_power", { power: m.power })} · ${m.weaponRangeLabel}${m.weaponDmgNote ? " · " + m.weaponDmgNote : ""}`}
                      onclick={() =>
                        store.openInspect(
                          { kind: "station", station: m.station, action: "A" },
                          m.weapon,
                        )}
                    >
                      <span class="action-key">{@html pictogram("A")}</span>
                      {#if m.weaponDamaged}
                        <span class="system-damage-badge" aria-hidden="true">{@html pictogram("warning")}</span>
                      {/if}
                      {@html illustration(m.weaponArt)}
                      <span class="system-caption">
                        <strong>{store.t("tactical.fire")}</strong>
                        <span class="power-value">
                          <span
                            class="symbol-stat"
                            role="img"
                            title={store.t("tactical.weapon_power", { power: m.power })}
                            aria-label={store.t("tactical.weapon_power", { power: m.power })}
                          >
                            {@html pictogram("impact")}<span>{m.power}</span>
                          </span>
                          <span
                            class="weapon-range"
                            title={m.weaponRangeLabel}
                          >
                            {m.weaponRangeShort}
                          </span>
                        </span>
                      </span>
                    </button>
                  </div>

                  <!-- Energy (B) -->
                  <div
                    class="system-card energy-system"
                    class:depleted={m.value === 0}
                    class:damaged-system={m.energyDamaged}
                  >
                    <button
                      type="button"
                      class:lesson-focus={focus.has(`${m.station}-B`)}
                      class:lesson-shield-focus={store.isFirstShot &&
                        m.station === "white-upper"}
                      title={`${store.t("tactical.energy_cells", {
                        value: m.value,
                        capacity: m.capacity,
                      })}${m.energyDmgNote ? " · " + m.energyDmgNote : ""}`}
                      data-inspect={`system-${m.station}-B`}
                      data-inspect-title={m.charge}
                      aria-haspopup="dialog"
                      aria-label={`${m.charge} · ${m.value}/${m.capacity}${m.energyDmgNote ? " · " + m.energyDmgNote : ""}`}
                      onclick={() =>
                        store.openInspect(
                          { kind: "station", station: m.station, action: "B" },
                          m.charge,
                        )}
                    >
                      <span class="action-key">{@html pictogram("B")}</span>
                      {#if m.energyDamaged}
                        <span class="system-damage-badge" aria-hidden="true">{@html pictogram("warning")}</span>
                      {/if}
                      {@html illustration(m.system)}
                      <span class="system-caption">
                        <strong>{store.t("tactical.charge")}</strong>
                        {@html energyCells(m.value, m.capacity, store.t)}
                      </span>
                    </button>
                  </div>

                  <!-- Special System (C) -->
                  <div
                    class="system-card special-system"
                    class:bot-bay={botState !== null}
                    class:bot-ready={botState === "ready"}
                    class:bot-disabled={botState === "disabled"}
                    class:bot-deployed={botState === "deployed"}
                    class:bay-deployed={interceptorInSpace}
                  >
                    <button
                      type="button"
                      class:lesson-focus={focus.has(`${m.station}-C`)}
                      title={m.station === "blue-lower"
                        ? `${m.cName} · ${store.t("tactical.rockets_remaining", { count: ship.rockets ?? 0 })}`
                        : m.station === "white-upper"
                          ? `${m.cName} · ${(ship.computer ?? [false, false, false]).map((ok, i) => `${store.t("app.phase_number", { phase: i + 1 })} : ${ok ? store.t("app.maintained") : store.t("app.not_maintained")}`).join(" · ")}`
                          : botState
                            ? `${m.cName} · ${store.t(`tactical.squad_${botState}`)}`
                            : interceptorInSpace
                              ? `${m.cName} · ${store.t("tactical.interceptor_in_space")}`
                              : m.cName}
                      data-inspect={`system-${m.station}-C`}
                      data-inspect-title={m.cName}
                      aria-haspopup="dialog"
                      onclick={() =>
                        store.openInspect(
                          { kind: "station", station: m.station, action: "C" },
                          m.cName,
                        )}
                    >
                      <span class="action-key">{@html pictogram("C")}</span>
                      {@html illustration(m.cIcon)}
                      <span class="system-caption">
                        <strong>{m.cName}</strong>
                        {#if m.station === "blue-lower"}
                          <span class="special-status-row">
                            <span class="rocket-pips" aria-hidden="true">
                              {#each Array.from({ length: Math.max(3, ship.rockets ?? 0) }, (_, i) => i) as i (i)}
                                <i
                                  class="rocket-pip"
                                  class:filled={i < (ship.rockets ?? 0)}
                                  class:empty={i >= (ship.rockets ?? 0)}
                                ></i>
                              {/each}
                            </span>
                            <span class="weapon-range" title={m.specialRangeLabel}>
                              {m.specialRangeShort}
                            </span>
                          </span>
                        {:else if m.station === "red-upper"}
                          <span class="weapon-range" title={m.specialRangeLabel}>
                            {m.specialRangeShort}
                          </span>
                        {:else if m.station === "white-upper"}
                          <span class="computer-pips" aria-hidden="true">
                            {#each ship.computer ?? [false, false, false] as ok, i (i)}
                              <i class="computer-pip" class:maintained={ok}>{i + 1}</i>
                            {/each}
                          </span>
                        {:else if botState}
                          <span
                            class="bay-status-pip {botState}"
                            aria-hidden="true"
                          ></span>
                        {/if}
                      </span>
                    </button>
                  </div>
                </div>

                <!-- Occupants & On-ship Internal Threat Tokens -->
                <div class="occupants">
                  {#each occupants as p (p.id)}
                    {@const color = store.playerColor(p.id)}
                    {@const av = crewAvatar(p.id)}
                    {@const tip = `${crewLabel(p.id)}${p.knockedOut ? " · " + store.t("tactical.knocked_out") : ""}${p.bots !== null ? " · " + store.t("app.battlebots") : ""}`}
                    <span
                      style={color
                        ? `--player-color:${color};--player-stroke:#c4d4e0`
                        : undefined}
                      data-crew={p.id}
                      class="crew-pawn"
                      class:selected={p.id === store.crew}
                      class:out={p.knockedOut}
                      role="img"
                      title={tip}
                      aria-label={tip}
                    >
                      {#if isAndroid(p.id)}
                        {@html equipmentPicture("android")}
                      {:else if av}
                        <img
                          class="pawn-avatar"
                          src={av}
                          alt=""
                          loading="lazy"
                          referrerpolicy="no-referrer"
                        />
                      {:else}
                        {@html pictogram("crew")}
                      {/if}
                      <b>{p.id + 1}</b>
                      {#if p.bots !== null}
                        <i
                          class="bot-carry"
                          class:disabled={ship.bots?.[p.bots]?.disabled}
                        >
                          {@html pictogram("bots")}
                        </i>
                      {/if}
                    </span>
                  {/each}

                  {#each roomThreats as th (th.instance)}
                    {@const pending = ["pending", "announced", "waiting"].includes(
                      th.status,
                    )}
                    {@const hp = Math.max(0, th.hp - (th.damage ?? 0))}
                    {@const intruder =
                      th.repair === "bots" || th.repair === "space-bots"}
                    {@const repairIcon = intruder ? "bots" : th.repair}
                    {@const tip = `${th.name} · ${pending ? `T${th.turn}` : `${hp}/${th.hp}`}`}
                    <button
                      type="button"
                      class="ship-threat-token"
                      class:pending
                      class:intruder
                      class:malfunction={!intruder}
                      data-inspect={th.instance}
                      data-inspect-title={`${th.name} · ${store.t("app.turn_number", { turn: th.turn })}`}
                      aria-haspopup="dialog"
                      title={tip}
                      aria-label={tip}
                      onclick={() =>
                        store.openInspect(
                          { kind: "threat", instance: th.instance },
                          `${th.name} · ${store.t("app.turn_number", { turn: th.turn })}`,
                        )}
                    >
                      {@html threatIllustration(th)}
                      {#if repairIcon}
                        <span class="ship-threat-repair">
                          {@html pictogram(repairIcon)}
                        </span>
                      {/if}
                      <b>{pending ? `T${th.turn}` : hp}</b>
                    </button>
                  {/each}
                </div>

                {#if plannedStation === m.station && store.previewTurn !== null}
                  {@const planTip = `${store.t("route.planned", { turn: store.previewTurn, room: stationLabel(m.station, store.locale) })}.`}
                  <span
                    class="planned-pawn"
                    role="img"
                    title={planTip}
                    aria-label={planTip}
                  >
                    {@html isAndroid(store.crew)
                      ? equipmentPicture("android")
                      : pictogram("crew")}
                    <b>{store.crew + 1}</b>
                    <small>{store.t("app.turn_number", { turn: store.previewTurn })}</small>
                  </span>
                {/if}

                {#if isGoal}
                  <span
                    class="destination-marker"
                    role="img"
                    aria-label={store.t(goalReached ? "basics.reached" : "app.destination")}
                    title={store.t(goalReached ? "basics.reached" : "app.destination")}
                  >
                    {@html pictogram(goalReached ? "check" : "destination")}
                    <small>{store.t(goalReached ? "basics.reached" : "basics.target_room")}</small>
                  </span>
                {/if}
              </section>
            {/each}

            {#each [1, 2] as idx (idx)}
              <div class="ship-passage passage-{idx}">
                <button
                  type="button"
                  data-inspect={`door-${deckLevel}-${idx}`}
                  data-inspect-title={store.t("tactical.doors_same_deck")}
                  aria-label={`${store.t("tactical.passage")} ${zoneLabel(zones[idx - 1], store.locale)} ↔ ${zoneLabel(zones[idx], store.locale)} · ${deckLevel === "upper" ? store.t("tactical.upper_deck") : store.t("tactical.lower_deck")}`}
                  aria-haspopup="dialog"
                  onclick={() =>
                    store.openInspect(
                      { kind: "door", deck: deckLevel, index: idx },
                      store.t("tactical.doors_same_deck"),
                    )}
                >
                  {@html pictogram("move")}
                </button>
              </div>
            {/each}
          </div>
        {/each}
      </div>

      <div class="ship-stern">
        {#each zones as z (z)}
          {#if z === "white"}
            {@html fuelRack(ship.fuel, store.t)}
          {:else}
            <span aria-hidden="true"><i></i><i></i><i></i></span>
          {/if}
        {/each}
      </div>
    </div>

    <div class="ship-key">
      <span>{@html pictogram("A")}{store.t("tactical.fire")}</span>
      <span>{@html pictogram("B")}{store.t("app.energy")}</span>
      <span>{@html pictogram("C")}{store.t("app.systems")}</span>
    </div>
  </div>
{/if}
