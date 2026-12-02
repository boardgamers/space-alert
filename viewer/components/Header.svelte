<script lang="ts">
  import { pictogram } from "../../preview/icons.js";
  import type { ConsoleStore } from "../store.svelte.ts";

  let { store }: { store: ConsoleStore } = $props();

  const hosted = $derived(!!store.host && !store.host.tutorial);
  const hasCareers = $derived(
    (store.view?.explorers?.length ?? 0) > 0 || !!store.view?.game?.campaign,
  );
  const navItems = $derived(
    (
      [
        ["journal", "journal", "navigation.log"],
        ["lessons", "training", "navigation.training"],
        ["setup", "ship", "navigation.missions"],
        ["careers", "crew", "app.crew_49685c"],
        ["help", "guide", "navigation.guide"],
      ] as const
    ).filter(
      ([id]) =>
        !hosted ||
        (!["setup", "lessons"].includes(id) && (id !== "careers" || hasCareers)),
    ),
  );
  const clock = $derived(store.clockDisplay);
</script>

<header class:compact-console-header={hosted}>
  <div class="brand">
    <span class="logo" aria-hidden="true">✦</span>
    <div>
      <strong>SPACE ALERT</strong>
      <small>SITTING DUCK</small>
    </div>
  </div>

  {#if hosted}
    <div class="header-mission">
      <span id="connection">{store.connection}</span>
      <h1 id="status">{store.statusTitle}</h1>
    </div>
    <nav id="console-nav" class="console-nav" aria-label="Space Alert">
      {#each navItems as [id, icon, labelKey] (id)}
        <button
          type="button"
          data-panel={id}
          aria-haspopup="dialog"
          aria-expanded={store.activePanel === id}
          onclick={() => store.openPanel(id, store.t(labelKey))}
        >
          {@html pictogram(icon)}
          <span>{store.t(labelKey)}</span>
        </button>
      {/each}
      {#if !store.isAnalysis && store.platformChat && store.host?.openChat}
        <button
          type="button"
          data-action="open-chat"
          aria-haspopup="dialog"
          onclick={() => store.openPlatformChat()}
        >
          {@html pictogram("chat")}
          <span>{store.t("navigation.chat")}</span>
        </button>
      {/if}
    </nav>
  {/if}

  <div class="header-tools">
    {#if hosted}
      <div class="timer">
        <strong id="clock" hidden={clock.hidden}>{clock.text}</strong>
        <small id="clock-caption" hidden={clock.hidden}>{clock.caption}</small>
      </div>
    {:else if store.view && store.view.players.length > 1}
      <select
        id="seat"
        aria-label={store.t("app.viewpoint")}
        value={String(store.seat)}
        onchange={(e) => store.setPlayer(Number((e.currentTarget as HTMLSelectElement).value))}
      >
        {#each store.view.players as p (p.seat)}
          <option value={String(p.seat)}>{store.playerName(p.seat)}</option>
        {/each}
      </select>
    {/if}

    {#if !hosted && store.view?.stage === "presence"}
      <button
        id="ready-all"
        class="quiet"
        onclick={() =>
          void store.perform(async () => {
            for (const p of store.view?.players ?? []) {
              if (!p.ready) await store.command("ready", {}, p.seat);
            }
          })}
      >
        {store.t("app.ready_all_crew")}
      </button>
    {/if}

    {#if !hosted && !store.view?.tutorial && store.view && ["programming", "countdown"].includes(store.view.stage)}
      <button
        id="next-event"
        class="quiet"
        onclick={() => void store.perform(() => store.localPost("/api/advance", {}))}
      >
        {store.t("app.next_announcement")}
      </button>
    {/if}

    <button
      id="sound-toggle"
      type="button"
      class="quiet icon-button"
      title={store.t(store.sound ? "tutorial.mute_sounds" : "tutorial.enable_sounds")}
      aria-label={store.t(store.sound ? "tutorial.mute_sounds" : "tutorial.enable_sounds")}
      aria-pressed={store.sound}
      onclick={() => store.toggleSound()}
    >
      {@html pictogram(store.sound ? "speaker" : "muted")}
    </button>
  </div>
</header>

{#if !hosted && !store.host?.tutorial}
  <nav id="console-nav" class="console-nav" aria-label="Space Alert">
    {#each navItems as [id, icon, labelKey] (id)}
      <button
        type="button"
        data-panel={id}
        aria-haspopup="dialog"
        aria-expanded={store.activePanel === id}
        onclick={() => store.openPanel(id, store.t(labelKey))}
      >
        {@html pictogram(icon)}
        <span>{store.t(labelKey)}</span>
      </button>
    {/each}
  </nav>
{/if}
