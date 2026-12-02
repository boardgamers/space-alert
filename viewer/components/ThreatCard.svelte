<script lang="ts">
  import { threatIllustration } from "../../preview/art.js";
  import { translateCount } from "../../preview/i18n.js";
  import { pictogram, shipLocator } from "../../preview/icons.js";
  import { effectDescription, zoneLabel } from "../../preview/text.js";
  import {
    checkpointAppearance,
    forecastMovement,
  } from "../../preview/threat-track.js";
  import { stationLabel } from "../helpers.ts";
  import type { ConsoleStore } from "../store.svelte.ts";
  import type { ThreatView } from "../types.ts";

  let { store, threat }: { store: ConsoleStore; threat: ThreatView } = $props();

  const g = $derived(store.view?.game);
  const track = $derived(
    threat.track ?? g?.tracks?.[threat.zone ?? "internal"] ?? null,
  );
  const pending = $derived(
    ["pending", "announced", "waiting"].includes(threat.status),
  );
  const gone = $derived(
    ["destroyed", "survived", "discarded"].includes(threat.status),
  );
  const internal = $derived(threat.position === "internal");
  const space = $derived(pending ? track?.length : threat.positionOnTrack);
  const range = $derived(
    !internal && typeof space === "number" && Number.isFinite(space)
      ? Math.min(3, Math.ceil(space / 5))
      : null,
  );
  const distanceText = $derived(
    !gone && typeof space === "number" && Number.isFinite(space)
      ? range !== null
        ? store.t("app.distance_range", { space, range })
        : store.t("app.space_number", { space })
      : "",
  );
  const alignZone = $derived.by(() => {
    if (!internal) return threat.zone ?? null;
    const zones = [
      ...new Set((threat.stations ?? []).map((s) => s.split("-")[0])),
    ];
    return zones.length === 1 ? zones[0] : null;
  });
  const hp = $derived(Math.max(0, threat.hp - (threat.damage ?? 0)));
  const hpPct = $derived(
    Math.max(0, Math.min(100, (hp / Math.max(1, threat.hp)) * 100)),
  );
  const impacted = $derived(
    threat.positionOnTrack === 1 &&
      (threat.effects?.Z ?? []).some(
        (ef) =>
          ef.type === "attack" &&
          ["hp", "double-hp", "triple-hp"].includes(String(ef.amount)),
      ),
  );
  const outcome = $derived(
    threat.status === "destroyed"
      ? "destroyed"
      : threat.status === "survived"
        ? impacted
          ? "impact"
          : "escaped"
        : threat.status === "discarded"
          ? "discarded"
          : null,
  );
  const outcomeIcon = $derived(
    outcome
      ? ({ destroyed: "check", impact: "impact", escaped: "escape", discarded: "close" } as const)[outcome]
      : null,
  );
  const phased = $derived(!gone && !!threat.phasedOut);
  const hiddenStealth = $derived(
    !gone && !!threat.stealth && !threat.flags?.includes("revealed"),
  );
  const isNew = $derived(store.recentThreats.has(String(threat.instance)));

  // Forecast & track cells
  const finalTurn = $derived(
    g?.resolution?.finalTurn ??
      (store.view?.mission.phaseEndsMs.length === 2 ? 8 : 13),
  );
  const forecastGroups = $derived.by(() => {
    if (!track || !g) return [];
    const ctx = store.displayedFrame ?? g.resolution?.frames.at(-1) ?? null;
    return forecastMovement(threat, track, {
      turn: ctx?.turn ?? 0,
      step: ctx?.step ?? "appear",
      finalTurn,
      outcome: g.resolution?.outcome,
      threats: ctx?.threats ?? g.threats.map((x) => ({ ...x, ...(x.card ?? {}) })),
    });
  });

  const cells = $derived.by(() => {
    if (!track) return [];
    const turnLabel = (turn: number) =>
      turn === finalTurn ? store.t("app.jump") : store.t("app.turn_number", { turn });
    return Array.from({ length: track.length }, (_, i) => {
      const n = track.length - i;
      const mark = track.marks.find(([pos]) => pos === n)?.[1];
      const effects = mark ? (threat.effects?.[mark] ?? []) : [];
      const appearance = checkpointAppearance(threat, effects);
      const groupIndex = forecastGroups.findIndex((gr) =>
        gr.positions.includes(n),
      );
      const group = groupIndex >= 0 ? forecastGroups[groupIndex] : null;
      const rangeNum = !internal ? Math.min(3, Math.ceil(n / 5)) : null;
      const spaceInfo =
        rangeNum !== null
          ? store.t("app.distance_range", { space: n, range: rangeNum })
          : store.t("app.space_number", { space: n });
      const markInfo =
        mark && effects.length
          ? `${mark}: ${effects.map((ef) => effectDescription(ef, store.locale, threat)).join(" · ")}`
          : "";
      const phaseNote = group?.phasedOut
        ? ` · ${store.t("app.phased_out")}`
        : group?.stealthed
          ? ` · ${store.t("app.stealth_badge")}`
          : "";
      const description = `${spaceInfo}${markInfo ? ` · ${markInfo}` : ""}${group ? ` · ${turnLabel(group.turn)}${phaseNote}` : ""}`;
      const current = !pending && threat.positionOnTrack === n;
      const rangeDivider = !internal && (n === 11 || n === 6);
      const showNum = n === track.length || n === 10 || n === 5 || n === 1;
      return {
        n,
        description,
        current,
        entry: pending && n === track.length,
        appearance,
        rangeDivider,
        showNum,
        group,
        groupIndex,
      };
    });
  });

  const rangeBands = $derived.by(() => {
    if (!track || internal) return [];
    const r3 = Math.max(0, track.length - 10);
    const r2 = Math.max(0, Math.min(track.length, 10) - 5);
    const r1 = Math.min(track.length, 5);
    const rangePrefix = store.locale.startsWith("fr") ? "P" : "R";
    const bandLabel = (r: number, count: number) =>
      count <= 3 ? `${rangePrefix}${r}` : store.t("app.range_band", { range: r });
    return [
      ...(r3
        ? [
            {
              cls: "range-band range-3",
              col: `1 / span ${r3}`,
              label: bandLabel(3, r3),
              title: store.t("app.range_band", { range: 3 }),
            },
          ]
        : []),
      ...(r2
        ? [
            {
              cls: "range-band range-2",
              col: `${r3 + 1} / span ${r2}`,
              label: bandLabel(2, r2),
              title: store.t("app.range_band", { range: 2 }),
            },
          ]
        : []),
      {
        cls: "range-band range-1",
        col: `${r3 + r2 + 1} / span ${r1}`,
        label: bandLabel(1, r1),
        title: store.t("app.range_band", { range: 1 }),
      },
    ];
  });

  const targetName = $derived(
    internal
      ? `${store.t("tactical.affected_rooms")} : ${(threat.stations ?? []).map((s) => stationLabel(s, store.locale)).join(", ")}`
      : `${store.t("tactical.trajectory")} : ${zoneLabel(threat.zone ?? "white", store.locale)}`,
  );
</script>

<article
  class="threat illustrated-threat"
  class:threat-new={isNew}
  data-threat={threat.instance}
  data-align-zone={alignZone ?? undefined}
  style="--zone:var(--{threat.zone ?? 'gold'})"
>
  <button
    type="button"
    class="threat-card"
    data-inspect={threat.instance}
    data-inspect-title={`${threat.name} · ${store.t("app.turn_number", { turn: threat.turn })}`}
    aria-haspopup="dialog"
    aria-label={`${threat.name} · ${store.t("app.turn_number", { turn: threat.turn })} · ${internal ? (threat.stations ?? []).map((s) => stationLabel(s, store.locale)).join(", ") : zoneLabel(threat.zone ?? "white", store.locale)} · ${store.t("app.details")}`}
    onclick={() =>
      store.openInspect(
        { kind: "threat", instance: threat.instance },
        `${threat.name} · ${store.t("app.turn_number", { turn: threat.turn })}`,
      )}
  >
    <span class="threat-heading">
      <span class="threat-name-row">
        <strong>{threat.name}</strong>
        <span
          class="threat-timing"
          title={`${store.t("app.arrival_on_turn_number", { turn: threat.turn })}`}
        >
          T{threat.turn}
        </span>
      </span>
      <span class="threat-meta">
        {#if distanceText}
          <span class="threat-distance" title={distanceText}>{distanceText}</span>
        {/if}
        {#if threat.phasing}
          <span
            class="threat-trait-pill phasing"
            title={store.t("text.alternates_visible_phased_out_while_phased_out_cannot")}
          >
            {store.t("app.phasing_badge")}
          </span>
        {:else if hiddenStealth}
          <span
            class="threat-trait-pill stealth"
            title={store.t("text.untargetable_until_x_weapons_ignore_it")}
          >
            {store.t("app.stealth_badge")}
          </span>
        {/if}
        {#if !gone && (threat.noRockets || threat.rocketImmune)}
          {@const tip = store.t(
            threat.noRockets
              ? "text.rockets_ignore_this_threat"
              : "text.rockets_can_target_it_but_deal_no_damage",
          )}
          <span class="threat-trait-pill trait-icon-pill no-rockets" title={tip} aria-label={tip}>
            {@html pictogram("no-rocket")}
          </span>
        {/if}
        {#if !gone && threat.noHeavy}
          {@const tip = store.t("text.heavy_lasers_ignore_this_threat")}
          <span class="threat-trait-pill trait-icon-pill no-heavy" title={tip} aria-label={tip}>
            {@html pictogram("no-heavy")}
          </span>
        {/if}
        {#if !gone && threat.repair === "space-bots"}
          {@const tip = store.t("app.interceptor_attack")}
          <span class="threat-trait-pill trait-icon-pill interceptor-only" title={tip} aria-label={tip}>
            {@html pictogram("interceptor")}<span>{store.t("app.interceptors")}</span>
          </span>
        {/if}
        {#if !gone && threat.behemoth}
          {@const tip = store.t("text.lone_interceptor_target_strength_9_but_the_pilot")}
          <span class="threat-trait-pill trait-icon-pill interceptor-only" title={tip} aria-label={tip}>
            {@html pictogram("interceptor")}<span>9</span>
          </span>
        {/if}
        {#if !gone && threat.rocketMagnet}
          {@const tip = store.t("text.all_rockets_target_it_even_outside_range_1")}
          <span class="threat-trait-pill trait-icon-pill rocket-magnet" title={tip} aria-label={tip}>
            {@html pictogram("rocket")}
          </span>
        {/if}
        {#if !gone && threat.cryo && !threat.flags?.includes("cryo-broken")}
          {@const tip = store.t("text.cryoshield_absorbs_the_first_volley_regardless_of_strength")}
          <span class="threat-trait-pill trait-icon-pill cryo-shield" title={tip} aria-label={tip}>
            {@html pictogram("shield")}
          </span>
        {/if}
        {#if !gone && threat.maxTargetRange}
          {@const tip = store.t("text.targetable_only_at_range_or_less", { maxTargetRange: threat.maxTargetRange })}
          <span class="threat-trait-pill max-range" title={tip} aria-label={tip}>
            R≤{threat.maxTargetRange}
          </span>
        {/if}
        <span
          class="symbol-stat"
          role="img"
          title={store.t("app.speed_spaces_per_turn", { speed: threat.speed })}
          aria-label={store.t("app.speed_spaces_per_turn", { speed: threat.speed })}
        >
          {@html pictogram("speed")}<span>{threat.speed}</span>
        </span>
      </span>
    </span>

    <span
      class="threat-portrait"
      class:pending-threat={pending}
      class:resolved-threat={gone}
      class:phased-threat={phased}
      class:stealth-threat={hiddenStealth}
      data-outcome={outcome ?? undefined}
    >
      <span
        class="threat-target"
        style="--zone:var(--{threat.zone && ['red', 'white', 'blue'].includes(threat.zone) ? threat.zone : 'cyan'})"
        role="img"
        aria-label={targetName}
        title={targetName}
      >
        {@html shipLocator(
          internal ? (threat.stations ?? []) : [],
          internal ? null : threat.zone,
        )}
        {#if store.isFirstShot}
          <span class="lesson-lane-label">{store.t("lesson.first-shot.lane")}</span>
        {/if}
      </span>
      {@html threatIllustration(threat)}
      {#if phased}
        <span class="threat-state-badge phased">{store.t("app.phased_out")}</span>
      {:else if hiddenStealth}
        <span class="threat-state-badge stealth">{store.t("app.stealth_badge")}</span>
      {/if}
      <span class="threat-hud">
        <span class="hull-gauge">
          <span>
            <span
              class="symbol-stat"
              role="img"
              title={`${store.t("app.hit_points")} : ${hp}/${threat.hp}`}
              aria-label={`${store.t("app.hit_points")} : ${hp}/${threat.hp}`}
            >
              {@html pictogram("hull")}<span><b>{hp}<small>/{threat.hp}</small></b></span>
            </span>
          </span>
          <span class="hull-bar"><i style="width:{hpPct}%"></i></span>
        </span>
        {#if !internal || threat.shield}
          <span class="shield-badge armor-badge">
            <span
              class="symbol-stat"
              role="img"
              title={store.t("tactical.enemy_shield_tooltip", { count: threat.shield })}
              aria-label={store.t("tactical.enemy_shield_tooltip", { count: threat.shield })}
            >
              {@html pictogram("armor")}<span><b>{threat.shield}</b></span>
            </span>
          </span>
        {/if}
      </span>
      {#if outcome && outcomeIcon}
        <span class="threat-outcome">
          <span class="outcome-symbol">{@html pictogram(outcomeIcon)}</span>
          <span>{store.t(`tactical.${outcome}`)}</span>
        </span>
      {/if}
    </span>
  </button>

  {#if track}
    <div
      class="approach-track"
      role="group"
      aria-label={`${store.t("tactical.trajectory")} ${track.id} · ${translateCount(store.locale, "app.spaces_count", track.length)}`}
    >
      <div class="track-distance" style="--track-length:{track.length}">
        {#if rangeBands.length}
          <div class="track-ranges" aria-hidden="true">
            {#each rangeBands as b (b.cls)}
              <span class={b.cls} style="grid-column:{b.col}" title={b.title}>{b.label}</span>
            {/each}
          </div>
        {/if}
        <div class="track" aria-label={store.t("app.approach_track")}>
          {#each cells as cell (cell.n)}
            <span
              title={cell.description}
              aria-label={cell.description}
              aria-current={cell.current ? "step" : undefined}
              data-forecast-turn={cell.group?.turn}
              class:current={cell.current}
              class:entry={cell.entry}
              class:mark={!!cell.appearance}
              class:effect-mark={!!cell.appearance}
              class:range-divider={cell.rangeDivider}
              class:phased-out={!!cell.group?.phasedOut}
              class:stealthed={!!cell.group?.stealthed}
              class:forecast-cell={!!cell.group}
              class:forecast-tone-0={cell.group && cell.groupIndex % 2 === 0}
              class:forecast-tone-1={cell.group && cell.groupIndex % 2 === 1}
              class:forecast-start={cell.group && cell.n === cell.group.positions[0]}
              class:forecast-end={cell.group && cell.n === cell.group.positions.at(-1)}
            >
              {#if cell.appearance}
                <span
                  class="mark-effect"
                  class:icon-only={!cell.appearance.value}
                >
                  {@html pictogram(cell.appearance.icon)}
                  {#if cell.appearance.value}
                    <b>{cell.appearance.value}</b>
                  {/if}
                </span>
              {:else if cell.showNum}
                <i class="space-num" aria-hidden="true">{cell.n}</i>
              {/if}
              {#if cell.current}
                <i class="threat-token" aria-hidden="true"></i>
              {/if}
            </span>
          {/each}
        </div>
        {#if forecastGroups.length}
          <div class="track-turns" aria-label={store.t("app.forecast_without_crew_intervention_includes_the_threat_s")}>
            <small title={store.t("app.forecast_without_crew_intervention_includes_the_threat_s")}>{store.t("app.turn")}</small>
            {#each forecastGroups as group, i (group.turn)}
              {@const stateNote = group.phasedOut
                ? ` · ${store.t("app.phased_out")}`
                : group.stealthed
                  ? ` · ${store.t("app.stealth_badge")}`
                  : ""}
              {@const tip = `${group.turn === finalTurn ? store.t("app.jump") : store.t("app.turn_number", { turn: group.turn })} · ${translateCount(store.locale, "app.spaces_count", group.positions.length)}${stateNote}`}
              <span
                class:forecast-tone-0={i % 2 === 0}
                class:forecast-tone-1={i % 2 === 1}
                class:phased-out={!!group.phasedOut}
                class:stealthed={!!group.stealthed}
                style="grid-column:{track.length - group.positions[0] + 1} / span {group.positions.length}"
                title={tip}
                aria-label={tip}
              >
                {#if group.turn === finalTurn}
                  {@html pictogram("ship")}
                {:else}
                  {group.turn}
                {/if}
              </span>
            {/each}
          </div>
        {/if}
      </div>
      {@html pictogram("ship")}
    </div>
  {/if}
</article>
