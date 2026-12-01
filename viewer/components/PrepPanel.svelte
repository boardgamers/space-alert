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

  type TierId = "test" | "sim" | "adv" | "standard" | "double-easy" | "double";

  interface TierDef {
    id: TierId;
    nameKey: string;
    badgeKey: string;
    descKey: string;
    fullMission: boolean;
    expansion: boolean;
    match: (id: string) => boolean;
  }

  const TIERS: TierDef[] = [
    {
      id: "test",
      nameKey: "briefing.tier.test.name",
      badgeKey: "briefing.tier.test.badge",
      descKey: "briefing.tier.test.desc",
      fullMission: false,
      expansion: false,
      match: (id) => /TestRun$/.test(id),
    },
    {
      id: "sim",
      nameKey: "briefing.tier.sim.name",
      badgeKey: "briefing.tier.sim.badge",
      descKey: "briefing.tier.sim.desc",
      fullMission: false,
      expansion: false,
      match: (id) => /^simulation\d+$/.test(id),
    },
    {
      id: "adv",
      nameKey: "briefing.tier.adv.name",
      badgeKey: "briefing.tier.adv.badge",
      descKey: "briefing.tier.adv.desc",
      fullMission: false,
      expansion: false,
      match: (id) => /^advancedsimulation\d+$/.test(id),
    },
    {
      id: "standard",
      nameKey: "briefing.tier.standard.name",
      badgeKey: "briefing.tier.standard.badge",
      descKey: "briefing.tier.standard.desc",
      fullMission: true,
      expansion: false,
      match: (id) => /^realmission\d+$/.test(id),
    },
    {
      id: "double-easy",
      nameKey: "briefing.tier.double_easy.name",
      badgeKey: "briefing.tier.double_easy.badge",
      descKey: "briefing.tier.double_easy.desc",
      fullMission: true,
      expansion: true,
      match: (id) => /^doubleActionEasierMission\d+$/.test(id),
    },
    {
      id: "double",
      nameKey: "briefing.tier.double.name",
      badgeKey: "briefing.tier.double.badge",
      descKey: "briefing.tier.double.desc",
      fullMission: true,
      expansion: true,
      match: (id) => /^doubleActionMission\d+$/.test(id),
    },
  ];

  const DIFFICULTY_CHOICES: { value: string; labelKey: string; expansion?: boolean }[] = [
    { value: "1", labelKey: "app.level_1" },
    { value: "1,2", labelKey: "app.levels_1_2" },
    { value: "2", labelKey: "app.level_2" },
    { value: "2,3", labelKey: "app.levels_2_3", expansion: true },
    { value: "3", labelKey: "app.level_3", expansion: true },
    { value: "1,2,3", labelKey: "app.all_levels", expansion: true },
  ];

  const currentTier = $derived(
    TIERS.find((tier) => tier.match(view?.mission?.id ?? "")) ?? TIERS[3],
  );
  const tierMissions = $derived(
    store.missions.filter((m) => currentTier.match(m.id)),
  );
  const turnsCount = $derived(
    (view?.mission?.phaseEndsMs?.length ?? 3) === 2 ? 7 : 12,
  );
  const inCampaign = $derived(!!view?.game?.campaign);
  const hasExpansion = $derived(
    view?.game?.catalogue === "base-and-new-frontier",
  );
  const currentDifficulty = $derived.by(() => {
    const raw = view?.game?.difficulty ?? view?.bgs?.settings?.difficulty ?? [1, 2];
    return Array.isArray(raw) ? raw.join(",") : String(raw);
  });
  const difficultyLabel = $derived(
    DIFFICULTY_CHOICES.find((d) => d.value === currentDifficulty)?.labelKey ??
      "app.levels_1_2",
  );
  const canConfigure = $derived(
    !!view &&
      view.stage === "presence" &&
      store.seat === 0 &&
      !view.tutorial &&
      (view.bgs?.missionNumber ?? 1) === 1 &&
      store.missions.length > 0,
  );

  function configure(patch: {
    mission?: string;
    difficulty?: string;
    untimed?: boolean;
  }) {
    if (store.pending) return;
    void store.perform(() => store.command("configure", patch));
  }

  function pickTier(tier: TierDef) {
    if (inCampaign && !tier.fullMission) return;
    const first = store.missions.find((m) => tier.match(m.id));
    if (first && first.id !== view?.mission?.id) {
      configure({ mission: first.id });
    }
  }

  function pickRandomInTier() {
    if (tierMissions.length < 2) return;
    const current = view?.mission?.id;
    const candidates = tierMissions.filter((m) => m.id !== current);
    const idx = Math.floor(Math.random() * candidates.length);
    configure({ mission: candidates[idx].id });
  }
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
    <section id="preparation" class="prep-briefing">
      <div class="prep-summary-row">
        <div id="ready-help">
          <div class="prep-mission-meta">
            <strong class="prep-mission-title">{missionTitle(view.mission.title, store.locale)}</strong>
            <span class="prep-tier-badge" class:expansion={currentTier.expansion}>
              {store.t(currentTier.badgeKey)}
            </span>
            <span class="prep-pill">
              {store.t("briefing.turns_count", { count: turnsCount })}
            </span>
            <span class="prep-pill">
              {@html pictogram("clock")}
              {view.untimed
                ? store.t("app.untimed_badge")
                : duration(view.mission.phaseEndsMs.at(-1) ?? 0)}
            </span>
            <span class="prep-pill">
              {store.t(difficultyLabel)}
            </span>
          </div>
          <p class="prep-tier-desc">{store.t(currentTier.descKey)}</p>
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
      </div>

      {#if canConfigure}
        <div class="briefing-picker">
          <div class="briefing-section">
            <span class="briefing-label">{store.t("briefing.choose_tier")}</span>
            <div class="briefing-tiers" role="group" aria-label={store.t("briefing.choose_tier")}>
              {#each TIERS as tier (tier.id)}
                {@const active = tier.id === currentTier.id}
                {@const locked = inCampaign && !tier.fullMission}
                <button
                  type="button"
                  class="briefing-tier"
                  class:active
                  class:expansion={tier.expansion}
                  disabled={locked || store.pending}
                  aria-pressed={active}
                  onclick={() => pickTier(tier)}
                >
                  <strong>{store.t(tier.nameKey)}</strong>
                  <small>{store.t(tier.badgeKey)}</small>
                </button>
              {/each}
            </div>
          </div>

          {#if tierMissions.length > 1}
            <div class="briefing-section briefing-numbers-row">
              <span class="briefing-label">{store.t("app.mission")}</span>
              <div class="briefing-pills" role="group" aria-label={store.t("app.mission")}>
                {#each tierMissions as m, idx (m.id)}
                  {@const active = m.id === view.mission.id}
                  <button
                    type="button"
                    class="briefing-num"
                    class:active
                    disabled={store.pending}
                    aria-pressed={active}
                    title={missionTitle(m.title, store.locale)}
                    onclick={() => configure({ mission: m.id })}
                  >
                    {idx + 1}
                  </button>
                {/each}
                <button
                  type="button"
                  class="briefing-num briefing-random"
                  disabled={store.pending}
                  onclick={pickRandomInTier}
                >
                  {store.t("briefing.random")}
                </button>
              </div>
            </div>
          {/if}

          <div class="briefing-options-row">
            <div class="briefing-section">
              <span class="briefing-label">{store.t("app.threats")}</span>
              <div class="briefing-pills" role="group" aria-label={store.t("app.threats")}>
                {#each DIFFICULTY_CHOICES.filter((d) => !d.expansion || hasExpansion) as opt (opt.value)}
                  {@const active = opt.value === currentDifficulty}
                  <button
                    type="button"
                    class="briefing-pill"
                    class:active
                    disabled={store.pending}
                    aria-pressed={active}
                    onclick={() => configure({ difficulty: opt.value })}
                  >
                    {store.t(opt.labelKey)}
                  </button>
                {/each}
              </div>
            </div>

            <div class="briefing-section">
              <span class="briefing-label">{store.t("briefing.clock_mode")}</span>
              <div class="briefing-pills" role="group" aria-label={store.t("briefing.clock_mode")}>
                <button
                  type="button"
                  class="briefing-pill"
                  class:active={!view.untimed}
                  disabled={store.pending}
                  aria-pressed={!view.untimed}
                  onclick={() => configure({ untimed: false })}
                >
                  {store.t("briefing.real_time")}
                </button>
                <button
                  type="button"
                  class="briefing-pill"
                  class:active={!!view.untimed}
                  disabled={store.pending}
                  aria-pressed={!!view.untimed}
                  onclick={() => configure({ untimed: true })}
                >
                  {store.t("app.untimed_badge")}
                </button>
              </div>
              <small class="briefing-tip">{store.t("briefing.untimed_tip")}</small>
            </div>
          </div>
        </div>
      {:else if view.stage === "presence" && !view.tutorial && store.seat !== 0}
        <p class="briefing-captain-note">{store.t("briefing.captain_chooses")}</p>
      {/if}
    </section>
  {/if}
{/if}
