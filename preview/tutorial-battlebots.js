import { translate } from './i18n.js';
import { pictogram, equipmentPicture } from './icons.js';
import { tutorialTextHtml } from './tutorial-text.js';

// Presentation only: step-by-step discovery cards for battlebots and interceptors.
export const BATTLEBOTS_DEMOS = [
  {
    id: 'pickup',
    rows: (t) => [
      {
        icon: equipmentPicture('battlebots'),
        label: t('pickup.bay'),
        visual: `<span class="demo-pill ready">${pictogram('C')}</span><span aria-hidden="true">→</span><span class="demo-crew-carry">${equipmentPicture('android')}<i class="bot-carry">${pictogram('bots')}</i></span>`,
      },
    ],
  },
  {
    id: 'roles',
    rows: (t) => [
      {
        icon: pictogram('bots'),
        label: t('roles.internal'),
        visual: `<strong>${t('roles.internal_val')}</strong>`,
      },
      {
        icon: equipmentPicture('interceptor'),
        label: t('roles.launch'),
        visual: `<span class="demo-pill">${pictogram('bots')} + ${pictogram('C')}</span><strong>${t('roles.launch_val')}</strong>`,
      },
    ],
  },
  {
    id: 'flight',
    rows: (t) => [
      {
        icon: pictogram('bots'),
        label: t('flight.stay'),
        visual: `<strong>${t('flight.stay_val')}</strong>`,
      },
      {
        icon: pictogram('wait'),
        label: t('flight.return'),
        visual: `<strong>${t('flight.return_val')}</strong>`,
      },
    ],
  },
];

export function battlebotsDiscovery(index, locale) {
  const demo = BATTLEBOTS_DEMOS[index];
  const t = (key, params) =>
    tutorialTextHtml(translate(locale, `battlebots.demo.${key}`, params), locale);
  const nav = (key) =>
    tutorialTextHtml(translate(locale, `energy.demo.${key}`), locale);
  return `<section class="energy-discovery battlebots-discovery" aria-label="${t('label')}">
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
    <nav class="energy-demo-navigation" aria-label="${t('label')}">
      <button class="quiet icon-button" data-battlebots-demo="${index - 1}" aria-label="${nav('back')}" ${index === 0 ? 'disabled' : ''}>${pictogram('left')}</button>
      <span class="energy-demo-dots">${BATTLEBOTS_DEMOS.map((_, i) => `<span class="${i === index ? 'active' : ''}" aria-hidden="true"></span>`).join('')}</span>
      <span>${index + 1} / ${BATTLEBOTS_DEMOS.length}</span>
      ${index < BATTLEBOTS_DEMOS.length - 1 ? `<button class="primary icon-label" data-battlebots-demo="${index + 1}"><span>${nav('next')}</span>${pictogram('right')}</button>` : ''}
    </nav>
  </section>`;
}
