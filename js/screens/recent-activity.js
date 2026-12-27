import { renderTrainingHistory } from './training.js';
import { icon } from '../constants.js';
import { groupedRecentActivity } from '../selectors.js';
import { escapeAttr, displayWeight, formatTime, safeText } from '../utils.js';
import { emptyState } from '../ui/components.js';

function renderRecentActivityRow({ entry, machine, brand }) {
  return `<button class="list-item" data-action="open-recent-machine" data-id="${escapeAttr(entry.machineId)}"
    data-brand-id="${escapeAttr(machine?.brandId)}" ${machine ? '' : 'disabled'}>
    <span class="item-body">
      <strong>${safeText(machine?.name || 'Apparaat verwijderd')}</strong>
      <small>${safeText(brand?.name)}</small>
      <span>${displayWeight(entry.weight)} kg × ${safeText(entry.reps)}</span>
      <small>${safeText(formatTime(entry.loggedAt))}</small>
    </span>
    <span class="chevron">${icon.chevron}</span>
  </button>`;
}

function renderRecentActivityGroup(group) {
  const count = group.items.length;
  return `<section class="recent-day">
    <button class="list-item" data-action="toggle-recent-group" data-id="${escapeAttr(group.key)}" aria-expanded="${group.expanded}">
      <span class="item-body"><strong>${safeText(group.displayDate)}</strong>
        <span class="meta-text">${count} ${count === 1 ? 'set' : 'sets'}</span>
      </span>
      <span class="chevron">${icon.chevron}</span>
    </button>
    <div class="day-sets" ${group.expanded ? '' : 'hidden'}>${group.expanded ? group.items.map(renderRecentActivityRow).join('') : ''}</div>
  </section>`;
}

export function toggleRecentDay(button, expanded) {
  const rows = button.nextElementSibling;
  button.setAttribute('aria-expanded', expanded);
  if (expanded && !rows.childElementCount) {
    const group = groupedRecentActivity().find(day => day.key === button.dataset.id);
    rows.innerHTML = group.items.map(renderRecentActivityRow).join('');
  }
  rows.hidden = false;
  rows.getAnimations?.().forEach(animation => animation.cancel());
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !rows.animate) {
    rows.hidden = !expanded;
    return;
  }
  const animation = rows.animate({ height:['0px', rows.scrollHeight + 'px'], opacity:[0,1] },
    { duration:260, easing:'cubic-bezier(.25,.78,.28,1)', direction:expanded ? 'normal' : 'reverse' });
  animation.onfinish = () => { rows.hidden = !expanded; };
}

export function renderRecentActivityScreen() {
  const groups = groupedRecentActivity();
  return `<section class="screen-shell">
    <div class="screen-scroll large-title">
      <h1>Recent</h1>
      ${renderTrainingHistory()}
      ${groups.length ? `<div class="list-wrap">${groups.map(renderRecentActivityGroup).join('')}</div>`
        : emptyState('Nog geen workouts', 'Je gelogde sets verschijnen hier per dag.')}
    </div>
  </section>`;
}
