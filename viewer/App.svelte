<script lang="ts">
  import { onMount } from "svelte";
  import { basicsView } from "../preview/basics.js";
  import { lessonCopy } from "../preview/i18n.js";
  import { pictogram } from "../preview/icons.js";
  import { tutorialTextHtml } from "../preview/tutorial-text.js";
  import type { ConsoleStore } from "./store.svelte.ts";
  import AlertToast from "./components/AlertToast.svelte";
  import Dialogs from "./components/Dialogs.svelte";
  import FlightProgram from "./components/FlightProgram.svelte";
  import Header from "./components/Header.svelte";
  import PrepPanel from "./components/PrepPanel.svelte";
  import ShipCutaway from "./components/ShipCutaway.svelte";
  import ThreatRadar from "./components/ThreatRadar.svelte";

  let { store }: { store: ConsoleStore } = $props();

  let rootEl: HTMLDivElement | undefined = $state();

  onMount(() => {
    if (!rootEl) return;
    return store.attach(rootEl);
  });

  const hosted = $derived(!!store.host && !store.host.tutorial);
  const clock = $derived(store.clockDisplay);
  const basicsMarkup = $derived.by(() => {
    if (!store.isBasic || !store.view) return "";
    return basicsView(store.view, store.locale, {
      started:
        store.basicsStarted || (store.view.tutorial?.nativeStep ?? 0) > 0,
      picked: store.basicsPicked,
      shipMarkup: "",
    });
  });

  $effect(() => {
    const text = clock.practiceText;
    if (!rootEl || !text) return;
    const el = rootEl.querySelector("[data-practice-time]");
    if (el && el.textContent !== text) el.textContent = text;
  });

  $effect(() => {
    const hostEl = rootEl?.parentElement;
    if (!hostEl) return;
    hostEl.classList.toggle("bgs-hosted", hosted);
    hostEl.classList.toggle("preparing", store.isPreparing);
    hostEl.classList.toggle("learning-basics", store.isSimpleShip);
  });

  function basicsEvents(node: HTMLElement) {
    node.addEventListener("click", handleBasicsClick);
    return {
      destroy() {
        node.removeEventListener("click", handleBasicsClick);
      },
    };
  }

  function handleBasicsClick(event: MouseEvent) {
    const btn = (event.target as HTMLElement | null)?.closest("button");
    if (!btn || btn.disabled || !store.view) return;
    if (btn.id === "lesson-clock" || btn.id === "basics-clock") {
      void store.perform(() =>
        store.localPost("/api/lesson-clock", {
          running: !store.view?.tutorial?.clockRunning,
        }),
      );
    } else if (btn.id === "lesson-deadline" || btn.id === "basics-deadline") {
      void store.perform(() => store.localPost("/api/lesson-deadline", {}));
    } else if (btn.id === "basics-run" || btn.id === "basics-execute") {
      if (store.view.stage === "resolution") return;
      void store.perform(async () => {
        await store.localPost("/api/lesson-next", {});
        store.cue("start");
      });
    } else if (btn.id === "basics-plan") {
      if (store.view.stage === "resolution") {
        void store.perform(async () => {
          store.basicsStarted = true;
          store.basicsPicked = false;
          await store.localPost("/api/lesson-back", {});
        });
      }
    }
  }
</script>

<div
  class="console-root"
  class:bgs-hosted={hosted}
  class:preparing={store.isPreparing}
  class:learning-basics={store.isSimpleShip}
  lang={store.locale}
  dir={store.locale === "fa" ? "rtl" : "ltr"}
  bind:this={rootEl}
>
  <Header {store} />

  <main>
    {#if !hosted}
      <div class="mission-line">
        <div>
          <span id="connection">{store.connection}</span>
          <h1 id="status">{store.statusTitle}</h1>
        </div>
        <div class="timer">
          <strong id="clock" hidden={clock.hidden}>{clock.text}</strong>
          <small id="clock-caption" hidden={clock.hidden}>{clock.caption}</small>
        </div>
      </div>
    {/if}

    <AlertToast {store} />
    <PrepPanel {store} />

    <div id="error" role="alert">{store.error}</div>

    {#if !store.host?.tutorial}
      <section id="basics-guide" hidden={!store.isBasic} use:basicsEvents>
        {@html basicsMarkup}
      </section>
    {/if}

    {#if store.view?.tutorial && !store.isBasic && !store.host?.tutorial}
      <section id="lesson-guide">
        <ol>
          {#each lessonCopy(store.view.tutorial.id, store.locale).instructions as step, i (i)}
            <li>{@html tutorialTextHtml(step, store.locale)}</li>
          {/each}
        </ol>
        <div class="lesson-actions">
          {#if store.isPlanning}
            <button
              id="lesson-clock"
              type="button"
              class="icon-label"
              onclick={() =>
                void store.perform(() =>
                  store.localPost("/api/lesson-clock", {
                    running: !store.view?.tutorial?.clockRunning,
                  }),
                )}
            >
              {@html pictogram(store.view.tutorial.clockRunning ? "pause" : "clock")}
              <span>
                {store.t(
                  store.view.tutorial.clockRunning
                    ? "app.pause_clock"
                    : "app.start_practice_clock",
                )}
              </span>
            </button>
            <button
              id="lesson-next"
              type="button"
              class="icon-label"
              onclick={() =>
                void store.perform(() => store.localPost("/api/lesson-next", {}))}
            >
              {@html pictogram(store.view.phase === 1 ? "step" : "lock")}
              <span>
                {store.t(
                  store.view.phase === 1
                    ? "app.phase_2"
                    : "app.finish_programming",
                )}
              </span>
            </button>
          {/if}
          <button
            type="button"
            class="quiet icon-button"
            title={store.t("app.restart")}
            aria-label={store.t("app.restart")}
            onclick={() =>
              void store.perform(() =>
                store.localPost("/api/lesson", { id: store.view?.tutorial?.id }),
              )}
          >
            {@html pictogram("restart")}
          </button>
        </div>
      </section>
    {/if}

    <div class="flight-layout">
      <section class="tactical">
        {#if !store.isFirstShot}
          <ThreatRadar {store} />
        {/if}
        <ShipCutaway {store} />
        <div id="resources" class="resources"></div>
      </section>

      <div class="planning-column">
        <FlightProgram {store} />
        {#if store.host?.tutorial && store.isBasic}
          <section id="basics-guide" use:basicsEvents>
            {@html basicsMarkup}
          </section>
        {/if}
        {#if store.isFirstShot}
          <section class="lesson-target">
            <ThreatRadar {store} />
          </section>
        {/if}
      </div>
    </div>

    <Dialogs {store} />
  </main>
</div>
