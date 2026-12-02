import { illustration } from "../preview/art.js";
import { translate } from "../preview/i18n.js";
import { pictogram, shipLocator, specializationIcons } from "../preview/icons.js";
import {
  zoneLabel,
  specialDescription,
  effectDescription,
} from "../preview/text.js";
import { checkpointAppearance } from "../preview/threat-track.js";
import type {
  AnnouncementLogEntry,
  CardView,
  ThreatView,
} from "./types.ts";

export const SPECIAL_NAME_KEYS: Record<string, string> = {
  rocketeer: "app.rocketeer",
  "data-analyst": "app.data_analyst",
  "energy-technician": "app.energy_technician",
  "pulse-gunner": "app.pulse_gunner",
  medic: "app.medic",
  teleporter: "app.teleporter",
  hypernavigator: "app.hypernavigator",
  "special-ops": "app.special_ops",
  "squad-leader": "app.squad_leader",
  mechanic: "app.mechanic",
};

export function esc(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c] ?? c,
  );
}

export function avatarUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|\/(?!\/)|\.\/|data:image\/)/i.test(trimmed))
    return trimmed;
  return "";
}

export function specialName(name: string, locale: string): string {
  const key = SPECIAL_NAME_KEYS[name];
  return key ? translate(locale, key) : name;
}

export function stationLabel(station: string, locale: string): string {
  const [z, d] = station.split("-");
  return `${zoneLabel(z, locale)} ${d === "upper" ? "↑" : "↓"}`;
}

export function actionLabel(action: string, locale: string): string {
  const t = (key: string) => translate(locale, key);
  if (action.startsWith("hero:")) {
    const inner = action.slice(5);
    const bonusKey = (
      {
        A: "systems.demo.heroic.weapons_val",
        B: "systems.demo.heroic.energy_val",
        bots: "systems.demo.heroic.bots_val",
      } as Record<string, string>
    )[inner];
    const base = `${t("app.heroic").replace(/\s*·\s*$/, "")} · ${actionLabel(inner, locale)}`;
    return bonusKey ? `${base} (${t(bonusKey)})` : base;
  }
  if (action.startsWith("teleport:"))
    return `${t("app.heroic_move").replace(/\s*·\s*$/, "")} · ${stationLabel(action.slice(9), locale)}`;
  if (action.startsWith("special:")) {
    const [, name, tier] = action.split(":");
    return `${specialName(name, locale)} · ${tier === "advanced" ? t("app.advanced") : t("app.basic")}`;
  }
  const map: Record<string, string> = {
    A: t("app.weapons_fire_or_repair"),
    B: t("app.energy_transfer_or_repair"),
    C: t("app.systems_operate_or_repair"),
    bots: t("app.battlebot_attack"),
    "space-bots": t("app.interceptor_attack"),
    red: t("app.move_left"),
    blue: t("app.move_right"),
    lift: t("app.change_deck"),
  };
  return map[action] ?? action;
}

export function actionIconHtml(action: string): string {
  if (action === "bots")
    return `<span class="card-art">${illustration("battlebots")}</span>`;
  if (action.startsWith("hero:"))
    return `<span class="hero-action">${pictogram("star")}${actionIconHtml(action.slice(5))}</span>`;
  if (action.startsWith("teleport:")) {
    const station = action.slice(9);
    const zone = station.split("-")[0];
    return `<span class="teleport-action" style="--zone:var(--${esc(zone)})">${pictogram("teleport")}${shipLocator([station])}</span>`;
  }
  if (action.startsWith("special:")) {
    const [, name, tier] = action.split(":");
    const iconName = (specializationIcons as Record<string, string>)[name] ?? "star";
    return `<span class="special-action">${pictogram(iconName)}<small>${tier === "advanced" ? "Ⅱ" : "Ⅰ"}</small></span>`;
  }
  const iconName =
    { red: "left", blue: "right", lift: "lift", A: "A", B: "B", C: "C", bots: "bots" }[
      action
    ] ?? "star";
  return pictogram(iconName);
}

export function richActionTextHtml(text: string, locale: string): string {
  const t = (key: string) => translate(locale, key);
  const tokens: Record<string, [string, string]> = {
    weapons: ["A", "app.weapons"],
    energy: ["B", "app.energy"],
    systems: ["C", "app.systems"],
    bots: ["battlebots", "app.battlebots"],
  };
  const actionWords = (s: string) =>
    s.replace(/\b([ABC])\b/g, (_, k: string) =>
      t(({ A: "app.weapons", B: "app.energy", C: "app.systems" } as Record<string, string>)[k] ?? k),
    );
  return String(text)
    .split(/(\[\[action:(?:weapons|energy|systems|bots)\]\])/g)
    .filter(Boolean)
    .map((part) => {
      const m = /^\[\[action:(weapons|energy|systems|bots)\]\]$/.exec(part);
      if (!m) return esc(actionWords(part));
      const [icon, key] = tokens[m[1]];
      const label = t(key);
      return `<span class="tutorial-action" role="img" aria-label="${esc(label)}" title="${esc(label)}">${pictogram(icon)}</span>`;
    })
    .join("");
}

export function announcementText(
  event: NonNullable<AnnouncementLogEntry["event"]>,
  locale: string,
): string {
  const t = (key: string, params?: Record<string, unknown>) =>
    translate(locale, key, params);
  if (event.type === "threat") {
    const kind =
      event.severity === "serious"
        ? t("app.serious_threat")
        : t("app.threat");
    const where =
      event.position === "internal"
        ? t("app.internal")
        : zoneLabel(event.zone ?? "white", locale);
    return `${t("app.turn_number", { turn: event.turn })} · ${kind} · ${where}`;
  }
  if (event.type === "phase-start")
    return t("app.phase_begins", { phase: event.phase });
  if (event.type === "phase-warning")
    return t("app.phase_ends_in_seconds", {
      phase: event.phase,
      seconds: event.seconds,
    });
  if (event.type === "incoming-data")
    return t("app.incoming_data_draw_a_card");
  if (event.type === "data-transfer") return t("app.data_transfer_opens");
  if (event.type === "communications-down")
    return t("app.communications_down_stay_silent");
  if (event.type === "communications-restored")
    return t("app.communications_restored");
  if (event.type === "mission-complete")
    return t("app.programming_complete_resolving_actions");
  return event.type;
}

export function phaseForTurn(turn: number): number {
  return turn <= 3 ? 1 : turn <= 7 ? 2 : 3;
}

export function cardHelpText(
  selected: { id: string; side: number }[],
  hand: CardView[],
  locale: string,
): string {
  return selected
    .map((choice) => {
      const card = hand.find((c) => c.id === choice.id);
      return card?.sides?.[choice.side]
        ?.map((action) =>
          action.startsWith("special:")
            ? specialDescription(action, locale)
            : actionLabel(action, locale),
        )
        .join(" → ");
    })
    .filter(Boolean)
    .join(" + ");
}

export function groupHandCards(
  hand: CardView[],
  options: {
    energyLesson: boolean;
    teachingActions: string[] | null;
    handFilter: string;
  },
): CardView[] {
  const { energyLesson, teachingActions, handFilter } = options;
  const grouped: CardView[] = [];
  for (const card of hand) {
    const sides = card.sides ?? [];
    if (
      energyLesson &&
      !sides.every(
        (side) => side.length === 1 && ["A", "B", "lift"].includes(side[0]),
      )
    )
      continue;
    if (
      teachingActions &&
      !sides.some((side) => side.length === 1 && teachingActions.includes(side[0]))
    )
      continue;
    const same = grouped.find(
      (c) =>
        c.kind === "normal" &&
        card.kind === "normal" &&
        JSON.stringify(
          teachingActions
            ? (c.sides ?? []).filter(
                (side) => side.length === 1 && teachingActions.includes(side[0]),
              )
            : c.sides,
        ) ===
          JSON.stringify(
            teachingActions
              ? sides.filter(
                  (side) =>
                    side.length === 1 && teachingActions.includes(side[0]),
                )
              : sides,
          ),
    );
    if (same) same.count = (same.count ?? 1) + 1;
    else grouped.push({ ...card, count: 1 });
  }
  if (energyLesson) {
    grouped.sort((a, b) =>
      JSON.stringify(a.sides).localeCompare(JSON.stringify(b.sides)),
    );
  }
  return grouped.filter(
    (c) =>
      handFilter === "all" ||
      c.kind !== "normal" ||
      (c.sides ?? []).some((side) =>
        side.some((a) =>
          handFilter === "move"
            ? ["red", "blue", "lift"].includes(a)
            : a === handFilter,
        ),
      ),
  );
}

export function threatEffectRows(
  th: ThreatView,
  locale: string,
): {
  mark: string;
  icon: string | null;
  value: string;
  text: string;
}[] {
  return Object.entries(th.effects ?? {})
    .filter(([, es]) => es.length > 0)
    .map(([mark, es]) => {
      const appearance = checkpointAppearance(th, es);
      return {
        mark,
        icon: appearance?.icon ?? null,
        value: appearance?.value !== undefined ? String(appearance.value) : "",
        text: es.map((e) => effectDescription(e, locale, th)).join(" · "),
      };
    });
}
