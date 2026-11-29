import { SPECIALIZATIONS } from '../src/game/cards.js';
import { translate } from './i18n.js';
import { pictogram, specializationIcons } from './icons.js';
import { tutorialTextHtml } from './tutorial-text.js';

// The rules text is shared with the in-game specialization cards. This
// discovery only explains the actions; the Rocketeer is the playable exercise.
const descriptions = {
  rocketeer: ['text.launch_a_rocket_from_any_station_a_remote', 'text.lower_right_launch_two_rockets_as_a_strength'],
  'data-analyst': ['text.maintain_the_computer_remotely_and_gain_1_point', 'text.visual_confirmation_counts_as_three_crew_members_elsewhere'],
  'energy-technician': ['text.refuel_the_central_reactor_with_one_capsule_from', 'text.upper_deck_temporary_shields_of_2_in_your'],
  'pulse-gunner': ['text.fire_the_local_laser_and_pulse_cannon_if', 'text.pulse_strength_2_in_normal_range_strength_1'],
  medic: ['text.before_the_captain_enhance_the_first_a_b', 'text.before_the_captain_nobody_with_you_can_be'],
  teleporter: ['text.teleport_the_departure_token_crew_member_to_the', 'text.from_a_side_zone_teleport_to_the_opposite'],
  hypernavigator: ['text.lower_deck_all_threats_move_one_fewer_space', 'text.lower_center_on_turn_10_or_11_finish'],
  'special-ops': ['text.prepare_your_next_a_b_or_battlebot_action', 'text.combine_with_another_card_protect_its_execution_from'],
  'squad-leader': ['text.active_battlebots_repair_one_damage_in_your_zone', 'text.with_active_battlebots_except_in_lower_right_reach'],
  mechanic: ['text.prepare_the_local_weapon_1_strength_on_its', 'text.repair_a_local_a_b_or_c_malfunction'],
};
export const SPECIALIZATION_DEMOS = ['rocket', 'remote', ...SPECIALIZATIONS];

export function specializationDiscovery(index, locale) {
  const t = (key) => tutorialTextHtml(translate(locale, key), locale);
  const id = SPECIALIZATION_DEMOS[index];
  const name = id === 'rocket' || id === 'remote' ? 'rocketeer' : id;
  const icon = pictogram(specializationIcons[name]);
  let body;
  if (id === 'rocket' || id === 'remote') {
    body = `<h2 tabindex="-1">${icon}${t(`specialization.demo.${id}.title`)}</h2>
      <p>${t(`specialization.demo.${id}.text`)}</p>
      <div class="energy-demo-diagram"><div>${pictogram('rocket')}<span>${t(`specialization.demo.${id}.label`)}</span><strong>${t(`specialization.demo.${id}.result`)}</strong></div></div>`;
  } else {
    const [basic, advanced] = descriptions[id];
    body = `<h2 tabindex="-1">${icon}${t(`app.${id.replaceAll('-', '_')}`)}</h2>
      <div class="specialization-demo-abilities"><div><b>${t('specialization.demo.basic')}</b><p>${t(basic)}</p></div>
      <div><b>${t('specialization.demo.advanced')}</b><p>${t(advanced)}</p></div></div>`;
  }
  const nav = (key) => t(`energy.demo.${key}`);
  return `<section class="energy-discovery specialization-discovery" aria-label="${t('lesson.specializations.title')}">
    <div class="energy-demo-content" aria-live="polite" aria-atomic="true">${body}</div>
    <div class="specialization-picker" role="group" aria-label="${t('lesson.specializations.title')}">${SPECIALIZATIONS.map((specialist, i) => `<button class="quiet ${id === specialist ? 'active' : ''}" data-specialization-demo="${i + 2}" aria-pressed="${id === specialist}">${pictogram(specializationIcons[specialist])}${t(`app.${specialist.replaceAll('-', '_')}`)}</button>`).join('')}</div>
    <nav class="energy-demo-navigation" aria-label="${t('lesson.specializations.title')}">
      <button class="quiet icon-button" data-specialization-demo="${index - 1}" aria-label="${nav('back')}" ${index === 0 ? 'disabled' : ''}>${pictogram('left')}</button>
      <span class="specialization-demo-progress">${index + 1} / ${SPECIALIZATION_DEMOS.length}</span>
      ${index < SPECIALIZATION_DEMOS.length - 1 ? `<button class="primary icon-label" data-specialization-demo="${index + 1}"><span>${nav('next')}</span>${pictogram('right')}</button>` : ''}
    </nav>
  </section>`;
}
