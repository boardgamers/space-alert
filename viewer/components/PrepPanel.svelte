<script lang="ts">
  import { duration } from "../../preview/clock.js";
  import { missionTitle } from "../../preview/text.js";
  import { pictogram } from "../../preview/icons.js";
  import type { ConsoleStore } from "../store.svelte.ts";

  let { store }: { store: ConsoleStore } = $props();

  const view = $derived(store.view);
  const preparing = $derived(store.isPreparing);
  const own = $derived(store.ownPlayer);
  const showCrew = $derived(
    !!view && (view.players.length > 1 || preparing),
  );
</script>

{#if view}
  <div id="crew" class="crew" hidden={!showCrew}>
    {#each view.players as p (p.seat)}
      {@const color = store.playerColor(p.seat)}
      {@const av = store.playerAvatarUrl(p.seat)}
      {@const badge = store.playerBadge(p.seat)}
      {@const name = store.playerName(p.seat)}
      {@const initial = name.trim().charAt(0).toUpperCase() || String(p.seat + 1)}
      {@const statusText = p.planningPhase
        ? `${p.finishedPlanning ? "🔒 " : ""}${store.t("app.phase_number", { phase: p.planningPhase })}`
        : p.ready
          ? store.t("app.ready")
          : store.t("app.waiting")}

      {#if preparing}
        <div
          class="crew-card"
          class:ready={p.ready}
          class:own={p.seat === store.seat}
          style={color ? `--player-color:${color}` : undefined}
        >
          <span
            class="player-avatar-wrap avatar-lg"
            class:player-avatar-fallback={!av}
            style={color ? `--player-color:${color}` : undefined}
          >
            {#if av}
              <img
                class="player-avatar"
                src={av}
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
              />
            {:else}
              {initial}
            {/if}
          </span>
          <div class="crew-card-meta">
            <span class="crew-card-name">
              <strong>{name}</strong>
              {#if badge}
                <img
                  class="supporter-badge"
                  src={badge.url}
                  alt={badge.label}
                  title={badge.label}
                  width="14"
                  height="14"
                />
              {/if}
            </span>
            <span class="crew-card-state">
              {@html pictogram(p.ready ? "check" : "clock")}
              <span>{statusText}</span>
            </span>
          </div>
        </div>
      {:else}
        <span
          class="crew-member"
          class:ready={p.ready}
          class:own={p.seat === store.seat}
          style={color ? `--player-color:${color}` : undefined}
        >
          <span
            class="player-avatar-wrap avatar-sm"
            class:player-avatar-fallback={!av}
            style={color ? `--player-color:${color}` : undefined}
          >
            {#if av}
              <img
                class="player-avatar"
                src={av}
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
              />
            {:else}
              {initial}
            {/if}
          </span>
          <span class="crew-member-name">
            {name}
            {#if badge}
              <img
                class="supporter-badge"
                src={badge.url}
                alt={badge.label}
                title={badge.label}
                width="14"
                height="14"
              />
            {/if}
          </span>
          <small>{statusText}</small>
        </span>
      {/if}
    {/each}
  </div>

  {#if preparing}
    <section id="preparation">
      <div id="ready-help">
        <div class="prep-mission-meta">
          <strong class="prep-mission-title">{missionTitle(view.mission.title, store.locale)}</strong>
          <span class="prep-pill">
            {@html pictogram("clock")}
            {view.untimed
              ? store.t("app.untimed_badge")
              : duration(view.mission.phaseEndsMs.at(-1) ?? 0)}
          </span>
        </div>
        <p class="prep-hint">
          {view.stage === "presence"
            ? store.t("app.ready_lasts_two_minutes_we_wait_until_everyone")
            : store.t("app.stand_by_for_launch")}
        </p>
      </div>
      <div id="ready-controls" class="controls">
        <button
          type="button"
          class="primary icon-label"
          data-command={own.ready ? "unready" : "ready"}
          disabled={!view.players[store.seat] || !own.present || store.pending}
          onclick={() =>
            void store.perform(() =>
              store.command(own.ready ? "unready" : "ready"),
            )}
        >
          {@html pictogram(own.ready ? "close" : "check")}
          <span>
            {own.ready
              ? store.t("app.not_ready_yet")
              : !own.present
                ? store.t("app.connecting")
                : store.t("app.i_m_ready")}
          </span>
        </button>
      </div>
    </section>
  {/if}
{/if}
