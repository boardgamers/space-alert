<script lang="ts">
  import { pictogram } from "../../preview/icons.js";
  import { zoneLabel } from "../../preview/text.js";
  import type { ConsoleStore } from "../store.svelte.ts";
  import type { Zone } from "../types.ts";
  import ThreatCard from "./ThreatCard.svelte";

  let { store }: { store: ConsoleStore } = $props();

  const zones: Zone[] = ["red", "white", "blue"];
  const g = $derived(store.view?.game);
  const internalThreats = $derived(
    store.visibleThreats.filter((th) => th.position === "internal"),
  );
</script>

<div class="section-heading threat-section-heading" hidden={store.hideEmptyTutorialThreats}>
  <h2 id="threat-title">{store.t("app.detected_threats")}</h2>
  <span id="phase">
    {store.view?.phase ? store.t("app.phase_number", { phase: store.view.phase }) : ""}
  </span>
</div>

<div
  id="threats"
  class:threat-radar={store.radarMode}
  hidden={store.hideEmptyTutorialThreats}
>
  {#if store.radarMode && g}
    <div class="radar-lanes">
      {#each zones as zone (zone)}
        {@const laneTrack = g.tracks[zone]}
        {@const laneThreats = store.visibleThreats.filter(
          (th) => th.position !== "internal" && th.zone === zone,
        )}
        {@const pendingTurns = store.inResolution
          ? store.rawThreats
              .filter(
                (th) =>
                  th.position !== "internal" &&
                  th.zone === zone &&
                  ["pending", "waiting"].includes(th.status),
              )
              .map((th) => `T${th.turn}`)
          : []}
        <div class="radar-lane" data-zone={zone} style="--zone:var(--{zone})">
          <div class="radar-lane-head">
            <strong>{zoneLabel(zone, store.locale)}</strong>
            {#if laneTrack}
              <small>T{laneTrack.id} · {laneTrack.length}</small>
            {/if}
          </div>
          <div class="radar-lane-list">
            {#each laneThreats as th (th.instance)}
              <ThreatCard {store} threat={th} />
            {/each}
            {#if pendingTurns.length}
              <p class="radar-clear">{pendingTurns.join(" · ")}</p>
            {:else if !laneThreats.length}
              <p class="radar-clear">{store.t("app.no_zone_threats")}</p>
            {/if}
          </div>
        </div>
      {/each}
    </div>

    {#if internalThreats.length}
      <div class="radar-internal">
        <div class="radar-lane-head">
          <strong>{store.t("app.internal_threats")}</strong>
          {#if g.tracks.internal}
            <small>T{g.tracks.internal.id} · {g.tracks.internal.length}</small>
          {/if}
        </div>
        <div class="radar-internal-list">
          {#each internalThreats as th (th.instance)}
            <ThreatCard {store} threat={th} />
          {/each}
        </div>
      </div>
    {/if}
  {:else if !store.hideEmptyTutorialThreats}
    {#if store.visibleThreats.length}
      {#each store.visibleThreats as th (th.instance)}
        <ThreatCard {store} threat={th} />
      {/each}
    {:else}
      <div class="radar-standby">
        {@html pictogram("pulse")}
        <span>{store.t("app.awaiting_the_first_detections")}</span>
      </div>
    {/if}
  {/if}
</div>
