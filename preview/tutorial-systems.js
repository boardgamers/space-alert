import { translate } from './i18n.js';
import { pictogram, equipmentPicture } from './icons.js';
import { tutorialTextHtml } from './tutorial-text.js';

// Presentation only: concise visual discovery slides for lower-deck weapons,
// computer/visual/delays, and heroic actions.
export const SYSTEMS_DEMOS = {
  'lower-weapons': [
    {
      id: 'pulse-light',
      rows: (t) => [
        {
          icon: equipmentPicture('pulse'),
          label: t('pulse_light.pulse'),
          visual: `<strong>${t('pulse_light.pulse_val')}</strong>`,
        },
        {
          icon: equipmentPicture('light-laser'),
          label: t('pulse_light.light'),
          visual: `<strong>${t('pulse_light.light_val')}</strong>`,
        },
      ],
    },
    {
      id: 'rockets',
      rows: (t) => [
        {
          icon: equipmentPicture('rocket'),
          label: t('rockets.launch'),
          visual: `<span class="demo-pill">${pictogram('C')}</span><span aria-hidden="true">→</span><strong>${t('rockets.hit')}</strong>`,
        },
      ],
    },
    {
      id: 'combined',
      rows: (t) => [
        {
          icon: pictogram('armor'),
          label: t('combined.volley'),
          visual: `<span class="demo-pill">${pictogram('A')}2 + ${pictogram('rocket')}3 − ${pictogram('armor')}1</span><span aria-hidden="true">→</span><strong>${t('combined.dmg')}</strong>`,
        },
      ],
    },
  ],
  'computer-delays': [
    {
      id: 'computer',
      rows: (t) => [
        {
          icon: equipmentPicture('computer'),
          label: t('computer.windows'),
          visual: `<span class="demo-pill">${pictogram('C')}</span><strong>${t('computer.turns')}</strong>`,
        },
      ],
    },
    {
      id: 'delays',
      rows: (t) => [
        {
          icon: pictogram('lift'),
          label: t('delays.lift'),
          visual: `<strong>${t('delays.shift')}</strong>`,
        },
      ],
    },
    {
      id: 'visual',
      rows: (t) => [
        {
          icon: equipmentPicture('observation'),
          label: t('visual.window'),
          visual: `<span class="demo-pill">${pictogram('C')}</span><strong>${t('visual.points')}</strong>`,
        },
      ],
    },
  ],
  'heroic-actions': [
    {
      id: 'heroic',
      rows: (t) => [
        {
          icon: pictogram('A'),
          label: t('heroic.weapons'),
          visual: `<strong>${t('heroic.weapons_val')}</strong>`,
        },
        {
          icon: pictogram('B'),
          label: t('heroic.energy'),
          visual: `<strong>${t('heroic.energy_val')}</strong>`,
        },
        {
          icon: pictogram('bots'),
          label: t('heroic.bots'),
          visual: `<strong>${t('heroic.bots_val')}</strong>`,
        },
      ],
    },
    {
      id: 'teleport',
      rows: (t) => [
        {
          icon: pictogram('teleport'),
          label: t('teleport.move'),
          visual: `<strong>${t('teleport.direct')}</strong>`,
        },
      ],
    },
  ],
  'hull-damage': [
    {
      id: 'hull-limit',
      rows: (t) => [
        {
          icon: pictogram('warning'),
          label: t('hull_limit.zone'),
          visual: `<strong>${t('hull_limit.zone_val')}</strong>`,
        },
      ],
    },
    {
      id: 'hull-systems',
      rows: (t) => [
        {
          icon: equipmentPicture('laser'),
          label: t('hull_systems.weapons'),
          visual: `<strong>${t('hull_systems.weapons_val')}</strong>`,
        },
        {
          icon: equipmentPicture('reactor'),
          label: t('hull_systems.energy'),
          visual: `<strong>${t('hull_systems.energy_val')}</strong>`,
        },
        {
          icon: pictogram('lift'),
          label: t('hull_systems.lift'),
          visual: `<strong>${t('hull_systems.lift_val')}</strong>`,
        },
      ],
    },
    {
      id: 'hull-structure',
      rows: (t) => [
        {
          icon: pictogram('shield'),
          label: t('hull_structure.shield'),
          visual: `<strong>${t('hull_structure.shield_val')}</strong>`,
        },
      ],
    },
  ],
  'double-actions': [
    {
      id: 'double',
      rows: (t) => [
        {
          icon: `<span class="demo-pill">${pictogram('right')}<span class="double-sep" aria-hidden="true">›</span>${pictogram('A')}</span>`,
          label: t('double.move_fire'),
          visual: `<strong>${t('double.move_fire_val')}</strong>`,
        },
        {
          icon: `<span class="demo-pill">${pictogram('A')}<span class="double-sep" aria-hidden="true">›</span>${pictogram('right')}</span>`,
          label: t('double.fire_move'),
          visual: `<strong>${t('double.fire_move_val')}</strong>`,
        },
      ],
    },
  ],
};

export function systemsDiscovery(chapter, index, locale) {
  const demos = SYSTEMS_DEMOS[chapter];
  const demo = demos[index];
  const t = (key) =>
    tutorialTextHtml(translate(locale, `systems.demo.${key}`), locale);
  const nav = (key) =>
    tutorialTextHtml(translate(locale, `energy.demo.${key}`), locale);
  const title = tutorialTextHtml(
    translate(locale, `lesson.${chapter}.title`),
    locale,
  );
  return `<section class="energy-discovery systems-discovery" aria-label="${title}">
    <div class="energy-demo-content" aria-live="polite" aria-atomic="true">
      <h2 tabindex="-1">${t(`${demo.id}.title`)}</h2>
      <p>${t(`${demo.id}.text`)}</p>
      <div class="energy-demo-diagram">${demo
        .rows(t)
        .map(
          (row) =>
            `<div>${row.icon}<span>${row.label}</span><span class="resource-transition">${row.visual}</span></div>`,
        )
        .join('')}</div>
    </div>
    <nav class="energy-demo-navigation" aria-label="${title}">
      <button class="quiet icon-button" data-systems-demo="${index - 1}" aria-label="${nav('back')}" ${index === 0 ? 'disabled' : ''}>${pictogram('left')}</button>
      <span class="energy-demo-dots">${demos.map((_, i) => `<span class="${i === index ? 'active' : ''}" aria-hidden="true"></span>`).join('')}</span>
      <span>${index + 1} / ${demos.length}</span>
      ${index < demos.length - 1 ? `<button class="primary icon-label" data-systems-demo="${index + 1}"><span>${nav('next')}</span>${pictogram('right')}</button>` : ''}
    </nav>
  </section>`;
}
