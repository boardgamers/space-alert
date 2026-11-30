<script lang="ts">
  import {
    equipmentPicture,
    pictogram,
    shipLocator,
    specializationIcons,
  } from "../../preview/icons.js";
  import {
    actionIconHtml,
    actionLabel,
    phaseForTurn,
    specialName,
    stationLabel,
  } from "../helpers.ts";
  import type { ConsoleStore } from "../store.svelte.ts";

  let { store }: { store: ConsoleStore } = $props();

  const view = $derived(store.view);
  const g = $derived(view?.game);
  const res = $derived(g?.resolution ?? null);
  const own = $derived(store.ownPlayer);
  const planning = $derived(store.isPlanning);
  const canOwn = $derived(store.canOwn);
  const editableTurns = $derived(store.editableTurns);
  const insertionTurn = $derived(store.insertionTurn);
  const eraseTurn = $derived(store.eraseTurn);

  const crewIndices = $derived.by(() => {
    if (!view) return [];
    return Array.from({ length: view.crewSize }, (_, i) => i).filter(
      (i) => !(store.isEnergyLesson && ![0, 2].includes(i)),
    );
  });

  const canCombine = $derived(
    planning &&
      canOwn &&
      !!g?.specializations.some(
        (s) => s && ["medic", "special-ops"].includes(s.name),
      ),
  );
  const isTeleporter = $derived(
    planning && canOwn && g?.specializations[store.crew]?.name === "teleporter",
  );
  const showHandFilter = $derived(
    planning &&
      canOwn &&
      (store.fullGroupedHandCount > 12 || store.handFilter !== "all"),
  );
  const lastTurn = $derived(
    res?.lastTurn ?? (view?.mission.phaseEndsMs.length === 2 ? 7 : 12),
  );
  const showJump = $derived(
    !store.isBasic && !store.isFirstShot && !store.isEnergyLesson,
  );
</script>

{#if view && g}
  <section id="planning">
    <div class="section-heading">
      <h2 id="program-title">{store.t("app.flight_program")}</h2>
    </div>

    <!-- Keep hidden select for compatibility + crisp Svelte crew tabs -->
    <select
      id="program-crew"
      hidden
      tabindex="-1"
      aria-label={store.t("app.crew_49685c")}
      value={String(store.crew)}
      onchange={(e) =>
        store.selectCrew(Number((e.currentTarget as HTMLSelectElement).value))}
    >
      {#each crewIndices as i (i)}
        {@const isBot = g.solo || i >= view.players.length}
        <option value={String(i)}>
          {isBot ? store.t("app.android_number", { number: i + 1 }) : store.playerName(i)}
        </option>
      {/each}
    </select>

    <div
      class="choice-control crew-tabs segmented"
      role="group"
      aria-label={store.t("app.crew_49685c")}
    >
      {#each crewIndices as i (i)}
        {@const isBot = g.solo || i >= view.players.length}
        {@const spec = g.specializations[i]?.name ?? ""}
        {@const av = !isBot ? store.playerAvatarUrl(i) : ""}
        {@const color = !isBot ? store.playerColor(i) : ""}
        {@const shortLabel = isBot ? String(i + 1) : store.playerName(i)}
        {@const fullLabel = `${isBot ? store.t("app.android_number", { number: i + 1 }) : store.playerName(i)}${spec ? " · " + specialName(spec, store.locale) : ""}`}
        <button
          type="button"
          data-choice-value={i}
          data-choice-for="program-crew"
          aria-pressed={store.crew === i}
          title={fullLabel}
          aria-label={fullLabel}
          onclick={() => store.selectCrew(i)}
        >
          {#if isBot}
            {@html equipmentPicture("android")}
          {:else if av}
            <span
              class="player-avatar-wrap avatar-sm"
              style={color ? `--player-color:${color}` : undefined}
            >
              <img
                class="player-avatar"
                src={av}
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
              />
            </span>
          {:else}
            {@html pictogram("crew")}
          {/if}
          <span>{shortLabel}</span>
          {#if spec}
            <span class="crew-specialization">
              {@html pictogram(
                (specializationIcons as Record<string, string>)[spec] ?? "star",
              )}
            </span>
          {/if}
        </button>
      {/each}
    </div>

    <!-- Keyed Program Turn Slots -->
    <div
      id="program"
      class="program"
      aria-keyshortcuts="ArrowLeft ArrowRight Backspace W"
    >
      {#each store.visibleSlots as slot (slot.turn)}
        {@const editable = store.slotEditable(slot)}
        {@const dest = store.plannedStations[slot.turn - 1] ?? null}
        {@const routeDesc = dest ? stationLabel(dest, store.locale) : ""}
        {@const cardDesc =
          slot.cards
            .map((c) =>
              c.sides && c.side !== undefined
                ? c.sides[c.side].map((a) => actionLabel(a, store.locale)).join(" → ")
                : c.category === "movement"
                  ? store.t("app.movement")
                  : store.t("app.action"),
            )
            .join(" + ") || store.t("app.empty")}
        {@const fullTip = `${store.t("app.turn_number", { turn: slot.turn })} · ${cardDesc}${routeDesc ? " · " + routeDesc : ""}`}
        {@const isInsertion = editable && slot.turn === insertionTurn}
        {@const isLocked = phaseForTurn(slot.turn) < store.ownPhase}
        {@const isFuture = phaseForTurn(slot.turn) > store.ownPhase}
        <button
          type="button"
          class="slot"
          class:filled={slot.cards.length > 0}
          class:empty={slot.cards.length === 0}
          class:current={slot.turn === store.activeTurn}
          class:locked={isLocked}
          class:future={isFuture}
          class:insertion={isInsertion}
          class:previewed-turn={store.previewTurn === slot.turn}
          data-turn={slot.turn}
          aria-current={slot.turn === store.activeTurn ? "step" : undefined}
          aria-pressed={editable ? isInsertion : undefined}
          disabled={!editable}
          title={fullTip}
          aria-label={fullTip}
          onclick={() => store.clickSlot(slot.turn)}
          onpointerenter={() => {
            if (planning) store.previewTurn = slot.turn;
          }}
          onpointerleave={() => {
            if (store.previewTurn === slot.turn) store.previewTurn = null;
          }}
          onfocus={() => {
            if (planning) store.previewTurn = slot.turn;
          }}
          onblur={() => {
            if (store.previewTurn === slot.turn) store.previewTurn = null;
          }}
        >
          {#if store.isFirstShot && slot.turn === 2}
            <span
              class="slot-arrival"
              title={store.t("app.target_arrives_before_this_shot")}
            >
              {@html pictogram("down")}{store.t("app.arrival")}
            </span>
          {/if}
          <span class="turn">
            {slot.turn}
            {#if isLocked}
              {@html pictogram("lock")}
            {/if}
          </span>
          <span class="action">
            {#if slot.cards.length}
              {@html slot.cards
                .map((c) =>
                  c.sides && c.side !== undefined
                    ? c.sides[c.side]
                        .map(actionIconHtml)
                        .join('<span class="double-sep" aria-hidden="true">›</span>')
                    : pictogram(c.category === "movement" ? "move" : "cards"),
                )
                .join(" + ")}
            {:else}
              {@html pictogram("wait")}
            {/if}
          </span>
          {#if slot.cards.length && dest}
            <span class="planned-location" aria-hidden="true">
              {@html shipLocator([dest])}
            </span>
          {/if}
        </button>
      {/each}

      {#if showJump}
        <div
          class="program-jump"
          class:current={store.activeTurn > lastTurn}
          aria-current={store.activeTurn > lastTurn ? "step" : undefined}
          title={store.t("app.jump_after_turn", { turn: lastTurn })}
        >
          {@html pictogram("ship")}
          <span>{store.t("app.jump")}</span>
          {#if res?.outcome?.survived}
            {@html pictogram("check")}
          {/if}
        </div>
      {/if}
    </div>

    <p id="player-help">
      {planning && store.selected.length
        ? store.t("app.choose_a_turn_for_this_card")
        : ""}
    </p>

    <!-- Program Toolbar: edit tools + contextual controls (+ native tutorial controls mount here!) -->
    <div class="program-toolbar">
      <div id="selection-tools">
        {#if editableTurns.length}
          <div class="program-edit-tools">
            <button
              id="program-wait"
              type="button"
              class="quiet icon-label"
              aria-keyshortcuts="W"
              title={store.t("program.wait")}
              aria-label={store.t("program.wait")}
              disabled={insertionTurn === null}
              onclick={() => store.waitCurrentTurn()}
            >
              {@html pictogram("wait")}<kbd>W</kbd>
            </button>
            <button
              id="program-clear"
              type="button"
              class="quiet icon-label"
              aria-keyshortcuts="Backspace"
              title={store.t("program.clear")}
              aria-label={store.t("program.clear")}
              disabled={eraseTurn === null}
              onclick={() => store.eraseCurrentTurn()}
            >
              {@html pictogram("erase")}<kbd>⌫</kbd>
            </button>
            <small>
              {insertionTurn === null
                ? store.t("program.choose_turn")
                : store.t("program.selected_turn", { turn: insertionTurn })}
            </small>
          </div>
        {/if}
        {#if canCombine}
          <button
            id="combine"
            type="button"
            class="quiet icon-button"
            title={store.t("app.combine_two_cards")}
            aria-label={store.t("app.combine_two_cards")}
            aria-pressed={store.combine}
            onclick={() => {
              store.combine = !store.combine;
              store.selected = [];
            }}
          >
            {@html pictogram("combine")}
          </button>
        {/if}
      </div>

      <div id="controls" class="controls">
        {#if planning}
          {#if (!g.solo || view.untimed) && own.planningPhase < view.mission.phaseEndsMs.length}
            <button
              type="button"
              data-command="advance-phase"
              class:primary={!!view.untimed}
              class="icon-label"
              disabled={own.finishedPlanning || store.pending}
              onclick={() => {
                if (
                  !view.untimed &&
                  !window.confirm(
                    store.t("app.this_permanently_locks_the_current_phase_continue"),
                  )
                )
                  return;
                void store.perform(() => store.command("advance-phase"));
              }}
            >
              {@html pictogram("forward")}
              <span>{store.t("app.next_phase")}</span>
            </button>
          {/if}
          {#if view.untimed && view.phase >= view.mission.phaseEndsMs.length}
            <button
              type="button"
              data-command="finish-planning"
              class:primary={!own.finishedPlanning}
              class="icon-label"
              disabled={own.finishedPlanning || store.pending}
              onclick={() =>
                void store.perform(() => store.command("finish-planning"))}
            >
              {@html pictogram("lock")}
              <span>{store.t("app.lock_my_program")}</span>
            </button>
          {/if}
          {#if g.dataCredits}
            <button
              type="button"
              data-command="draw"
              class="icon-label"
              disabled={store.pending}
              onclick={() => void store.perform(() => store.command("draw"))}
            >
              {@html pictogram("cards")}
              <span>{store.t("app.draw")} +{g.dataCredits}</span>
            </button>
          {/if}
          {#if g.androidDataCredits}
            <button
              type="button"
              data-command="draw-android"
              class="icon-label"
              disabled={!g.canDrawAndroid || store.pending}
              onclick={() =>
                void store.perform(() => store.command("draw-android"))}
            >
              {@html pictogram("android")}
              <span>{store.t("app.android_card")} +{g.androidDataCredits}</span>
            </button>
          {/if}
        {:else if store.inResolution && res && !res.outcome}
          <button
            type="button"
            data-command="resolve-turn"
            class="icon-label"
            class:primary={store.autoMode !== "all"}
            class:quiet={store.autoMode === "all"}
            title={store.t("app.next_turn")}
            disabled={store.seat !== 0}
            onclick={() => store.runResolutionControl("resolve-turn")}
          >
            {@html pictogram(store.autoMode === "turn" ? "pause" : "right")}
            <span>
              {store.t(store.autoMode === "turn" ? "basics.pause" : "app.next_turn")}
            </span>
          </button>
          <button
            type="button"
            data-command="resolve"
            class="quiet icon-label"
            title={store.t("app.next_resolution_step")}
            disabled={store.seat !== 0}
            onclick={() => store.runResolutionControl("resolve")}
          >
            {@html pictogram("step")}
            <span>{store.t("app.next_step")}</span>
          </button>
          <button
            type="button"
            data-command="resolve-all"
            class="icon-label"
            class:primary={store.autoMode === "all"}
            class:quiet={store.autoMode !== "all"}
            title={store.t(store.autoMode === "all" ? "basics.pause" : "app.auto_play")}
            disabled={store.seat !== 0}
            onclick={() => store.runResolutionControl("resolve-all")}
          >
            {@html pictogram(store.autoMode === "all" ? "pause" : "forward")}
            <span>
              {store.t(store.autoMode === "all" ? "basics.pause" : "app.auto_play")}
            </span>
          </button>
          {#if store.seat !== 0}
            <small class="control-note">
              {store.t("app.captain_only_resolution")}
            </small>
          {/if}
        {:else if view.stage === "cancelled"}
          <button
            id="open-setup"
            type="button"
            onclick={() => store.openPanel("setup", store.t("navigation.missions"))}
          >
            {store.t("app.new_session")}
          </button>
        {/if}
      </div>
    </div>

    <p id="card-help" aria-live="polite">{store.cardHelp}</p>

    <!-- Hand Filter -->
    <div id="hand-filter">
      {#if showHandFilter}
        {#each [
          ["all", "cards", store.t("app.all_cards")],
          ["A", "A", actionLabel("A", store.locale)],
          ["B", "B", actionLabel("B", store.locale)],
          ["C", "C", actionLabel("C", store.locale)],
          ["bots", "bots", actionLabel("bots", store.locale)],
          ["move", "move", store.t("app.movement")],
        ] as [id, iconName, tip] (id)}
          <button
            type="button"
            data-filter={id}
            class="quiet icon-button"
            aria-pressed={store.handFilter === id}
            title={tip}
            aria-label={tip}
            onclick={() => {
              store.handFilter = id;
              store.cue("select");
            }}
          >
            {@html pictogram(iconName)}
          </button>
        {/each}
      {/if}
    </div>

    <!-- Hand Cards -->
    <div id="hand" class="hand">
      {#if planning && canOwn}
        {#each store.groupedHand as card (card.id)}
          <div class="card {card.kind}">
            {#if (card.count ?? 1) > 1}
              <span class="copies">×{card.count}</span>
            {/if}
            {#each card.sides ?? [] as side, index (index)}
              {#if !store.teachingActions || (side.length === 1 && store.teachingActions.includes(side[0]))}
                {@const isSelected = store.selected.some(
                  (s) => s.id === card.id && s.side === index,
                )}
                {@const tip = side
                  .map((a) => actionLabel(a, store.locale))
                  .join(" → ")}
                <button
                  type="button"
                  disabled={!!view.tutorial?.timing &&
                    !view.tutorial.clockStarted &&
                    view.tutorial.scenario !== "deadline"}
                  data-card={card.id}
                  data-side={index}
                  data-actions={side.join(",")}
                  class:double-side={side.length > 1}
                  class:selected={isSelected}
                  aria-pressed={isSelected}
                  title={tip}
                  aria-label={tip}
                  onclick={() => store.clickCardSide(card.id, index)}
                >
                  {@html side
                    .map(actionIconHtml)
                    .join('<span class="double-sep" aria-hidden="true">›</span>')}
                </button>
              {/if}
            {/each}
          </div>
        {/each}
      {/if}
    </div>

    <!-- Teleporter Token Controls -->
    <div id="tokens">
      {#if isTeleporter && g.teleportTokens[store.crew]}
        <div class="token-controls">
          <label>
            {store.t("app.teleport")}
            <select
              id="teleport-from"
              value={String(g.teleportTokens[store.crew][0])}
              onchange={(e) =>
                void store.perform(() =>
                  store.command("teleport", {
                    crew: store.crew,
                    from: Number((e.currentTarget as HTMLSelectElement).value),
                    to: g.teleportTokens[store.crew][1],
                  }),
                )}
            >
              {#each Array.from({ length: view.crewSize }, (_, id) => id) as id (id)}
                <option value={String(id)}>
                  {store.t("app.crew_number", { number: id + 1 })}
                </option>
              {/each}
            </select>
          </label>
          <label>
            {store.t("app.to")}
            <select
              id="teleport-to"
              value={String(g.teleportTokens[store.crew][1])}
              onchange={(e) =>
                void store.perform(() =>
                  store.command("teleport", {
                    crew: store.crew,
                    from: g.teleportTokens[store.crew][0],
                    to: Number((e.currentTarget as HTMLSelectElement).value),
                  }),
                )}
            >
              {#each Array.from({ length: view.crewSize }, (_, id) => id) as id (id)}
                <option value={String(id)}>
                  {store.t("app.crew_number", { number: id + 1 })}
                </option>
              {/each}
            </select>
          </label>
        </div>
      {/if}
    </div>

    <!-- Data Transfer -->
    <div id="transfer" class="controls">
      {#if planning && view.transferClosesAt && !g.transferUsed}
        {#each view.players.filter((p) => p.seat !== store.seat) as p (p.seat)}
          <button
            type="button"
            data-transfer={p.seat}
            disabled={store.selected.length !== 1 || store.pending}
            onclick={() =>
              void store.perform(async () => {
                await store.command("transfer", {
                  to: p.seat,
                  card: store.selected[0].id,
                });
                store.selected = [];
              })}
          >
            {store.t("app.send_to_seat", { seat: p.seat + 1 })}
          </button>
        {/each}
      {/if}
    </div>

    <!-- Replay Bar & Score Summary -->
    <div id="replay" class="replay">
      {#if res}
        {#if res.outcome && !view.tutorial}
          <div
            class="score-summary"
            class:survived={res.outcome.survived}
            class:lost={!res.outcome.survived}
            aria-label={store.t("app.score_summary", {
              score: res.outcome.score,
              threatPoints: res.outcome.threatPoints,
              visual: res.outcome.visual,
              penalties: res.outcome.penalties,
            })}
          >
            <span class="score-total" title={store.t("app.score")}>
              {@html pictogram(res.outcome.survived ? "check" : "close")}
              <b>{res.outcome.score}</b>
            </span>
            <span
              class="symbol-stat"
              role="img"
              title={store.t("app.score_threat_points", { threatPoints: res.outcome.threatPoints })}
            >
              {@html pictogram("impact")}<span>+{res.outcome.threatPoints}</span>
            </span>
            <span
              class="symbol-stat"
              role="img"
              title={store.t("app.score_visual_points", { visual: res.outcome.visual })}
            >
              {@html pictogram("observation")}<span>+{res.outcome.visual}</span>
            </span>
            <span
              class="symbol-stat"
              role="img"
              title={store.t("app.score_penalty_points", { penalties: res.outcome.penalties })}
            >
              {@html pictogram("warning")}<span>−{res.outcome.penalties}</span>
            </span>
          </div>
        {/if}

        {#if !res.outcome}
          <p class="resolution-step-label">
            {res.turn > res.lastTurn
              ? store.t("app.final_threat_movement")
              : `${store.t("app.turn_number", { turn: res.turn })} · ${
                  ({
                    appear: store.t("app.appearances"),
                    crew: store.t("app.crew_actions"),
                    damage: store.t("app.damage"),
                    threats: store.t("app.threat_actions"),
                    computer: store.t("app.computer"),
                  })[res.step]
                }`}
          </p>
        {/if}

        <div class="replay-toolbar">
          <label class="replay-review">
            <span>{store.t("app.review_a_step")}</span>
            <input
              id="replay-slider"
              type="range"
              min="0"
              max={Math.max(0, res.frames.length - 1)}
              value={store.replayFrame ?? res.frames.length - 1}
              oninput={(e) =>
                store.scrubReplay(
                  Number((e.currentTarget as HTMLInputElement).value),
                )}
            />
          </label>
          <div class="replay-actions">
            <button
              id="replay-play"
              type="button"
              class="primary"
              disabled={res.frames.length < 2}
              onclick={() => store.toggleReplayPlay()}
            >
              {store.t(store.replayPlaying ? "app.pause_replay" : "app.play_replay")}
            </button>
            {#if store.replayFrame !== null}
              <button
                id="live"
                type="button"
                class="quiet"
                onclick={() => store.backToLive()}
              >
                {store.t("app.back_to_live")}
              </button>
            {/if}
          </div>
        </div>
      {/if}
    </div>
  </section>
{/if}
