<script lang="ts">
  import { pictogram } from "../../preview/icons.js";
  import type { ConsoleStore } from "../store.svelte.ts";

  let { store }: { store: ConsoleStore } = $props();

  const alertData = $derived.by(() => {
    const v = store.view;
    if (!v || v.tutorial) return null;
    if (v.stage === "cancelled") {
      return {
        tone: "warning",
        icon: "warning",
        text: store.t("app.launch_cancelled_not_everyone_confirmed_within_two_minutes"),
        zone: null,
        sticky: true,
        seq: 0,
      };
    }
    if (v.stage === "programming" && !v.communicationsAvailable) {
      return {
        tone: "comms-down",
        icon: "muted",
        text: store.t("app.communications_down_stay_silent"),
        zone: null,
        sticky: true,
        seq: 0,
      };
    }
    if (v.stage === "programming" && store.activeToast) {
      return {
        tone: store.activeToast.tone,
        icon: store.activeToast.iconName,
        text: store.activeToast.text,
        zone: store.activeToast.zone,
        sticky: store.activeToast.sticky,
        seq: store.activeToast.seq,
      };
    }
    return null;
  });
</script>

{#if alertData}
  {#key alertData.seq}
    {#if alertData.sticky}
      <div
        id="latest"
        class="latest alert-pop"
        role="status"
        aria-live="polite"
        data-tone={alertData.tone}
        style={alertData.zone ? `--alert-zone:var(--${alertData.zone})` : undefined}
      >
        <span class="alert-toast-icon">{@html pictogram(alertData.icon)}</span>
        <span class="alert-toast-text">{alertData.text}</span>
      </div>
    {:else}
      <button
        id="latest"
        type="button"
        class="latest alert-pop"
        aria-live="polite"
        data-tone={alertData.tone}
        style={alertData.zone ? `--alert-zone:var(--${alertData.zone})` : undefined}
        onclick={() => store.dismissToast()}
      >
        <span class="alert-toast-icon">{@html pictogram(alertData.icon)}</span>
        <span class="alert-toast-text">{alertData.text}</span>
        <span class="alert-toast-close" aria-hidden="true">×</span>
      </button>
    {/if}
  {/key}
{:else}
  <div id="latest" class="latest" aria-live="polite"></div>
{/if}
