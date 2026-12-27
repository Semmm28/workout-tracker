import { ACTION_WIDTH, icon } from '../constants.js';
import { renderNumericField } from './forms.js';
import { renderWeightWheels } from './wheels.js';
import { state } from '../state.js';
import { displayWeight, escapeAttr as attr, nowIso, safeText as text, toInputDate, toInputTime } from '../utils.js';

export function renderHeader({ title, showBack = false, onBack = '', leading = '', extraButtons = '' }) {
  const back = showBack ? `<button data-action="${onBack}" aria-label="Terug">${icon.back}</button>` : '';
  return `<header class="header">
    <div class="bar-buttons">${back}${leading}</div>
    <h1 class="screen-title">${text(title)}</h1>
    <div class="bar-buttons">${extraButtons}</div>
  </header>`;
}

export function renderSegment(plans) {
  return `<div class="training-segment" role="group" aria-label="Workouts">
    <button data-action="show-devices" aria-pressed="${!plans}">Apparaten</button>
    <button data-action="training-plans" aria-pressed="${plans}">Schema’s</button>
  </div>`;
}

export function renderSearch(id, prompt, value = '') {
  return `<label class="search-wrap">${icon.search}
    <input id="${id}" aria-label="${prompt}" type="search" inputmode="search" enterkeyhint="search"
      autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${prompt}" value="${attr(value)}" />
  </label>`;
}

export function emptyState(title, message, action = '', label = '') {
  return `<section class="list-wrap"><div class="empty-state"><h2>${text(title)}</h2><p>${text(message)}</p></div>
    ${action ? `<button class="action-row" data-action="${action}">${text(label)}</button>` : ''}
  </section>`;
}

export function previousSet(machineId) {
  const entry = state.lastSets.get(machineId);
  return `<span class="meta-text">${entry ? `Vorige set: ${displayWeight(entry.weight)} kg × ${text(entry.reps)}` : 'Nog geen set opgeslagen'}</span>`;
}

export function activeTab(route) {
  if (route.fromRecent || route.screen === 'recentActivity') return 'recent';
  if (['bodyweight', 'settings'].includes(route.screen)) return route.screen;
  return 'workouts';
}

export function renderBottomNavigation() {
  const active = activeTab(state.route);
  const tab = (name, action, label) => `<button class="tab-button" data-action="${action}" ${active === name ? 'aria-current="page"' : ''}>
    ${icon[name]}<span class="tab-label">${label}</span>
  </button>`;
  return `<div class="bottom-nav-shell">
    <nav class="bottom-nav" aria-label="Hoofdnavigatie">
      ${tab('workouts', 'nav-workouts', 'Workouts')}
      ${tab('recent', 'nav-recent-activity', 'Recent')}
      <button class="tab-button log-set-tab" data-action="quick-log-set" aria-label="Set loggen">
        <span class="log-set-icon">${icon.plus}</span><span class="tab-label">Log set</span>
      </button>
      ${tab('bodyweight', 'nav-bodyweight', 'Gewicht')}
      ${tab('settings', 'nav-settings', 'Instellingen')}
    </nav>
  </div>`;
}

const dayFormatter = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function buildChartSvg(series, label = 'Voortgang') {
  if (!series.length) return '<div class="chart-empty">Je grafiek verschijnt zodra er gegevens voor deze selectie zijn.</div>';
  const values = series.map(point => point.value);
  const low = Math.min(...values), high = Math.max(...values);
  const pad = high > low ? (high - low) * 0.1 : Math.max(Math.abs(low) * 0.05, 1);
  const min = low >= 0 ? Math.max(0, low - pad) : low - pad;
  const max = high + pad;
  // Calendar days use UTC here so daylight saving never shifts a grid line.
  const days = series.map(point => Date.parse(point.day) / 86400000);
  const single = days[0] === days.at(-1);
  const start = days[0] - Number(single), end = days.at(-1) + Number(single);
  const x = day => 8 + (day - start) / (end - start) * 264;
  const y = value => 174 - (value - min) / (max - min) * 164;
  const date = day => dayFormatter.format(day * 86400000);
  const grid = [];
  const step = (max - min) / 4;
  const power = 10 ** Math.floor(Math.log10(step));
  const tick = [1, 2, 2.5, 5, 10].find(n => n * power >= step) * power;
  for (let i = 0; i <= 5; i++) {
    const value = (Math.ceil(min / tick) + i) * tick;
    if (value > max) break;
    grid.push(`<line x1="8" x2="272" y1="${y(value)}" y2="${y(value)}"/>
      <text x="278" y="${y(value)+4}">${displayWeight(value)}</text>`);
  }
  for (let day = start; day <= end; day += Math.ceil((end - start) / 4)) {
    grid.push(`<line x1="${x(day)}" x2="${x(day)}" y1="10" y2="174" stroke-dasharray="2 3"/>
      <text x="${x(day)}" y="194" text-anchor="${day === start ? 'start' : 'middle'}">${date(day)}</text>`);
  }
  const points = series.map((p, i) => `${x(days[i])},${y(p.value)}`);
  return `<svg class="chart-svg" viewBox="0 0 320 200" role="img" aria-label="${attr(label)}">
    ${grid.join('')}
    <polyline points="${points.join(' ')}"/>
    ${series.map((p,i) => `<circle cx="${x(days[i])}" cy="${y(p.value)}" r="3.7"><title>${date(days[i])} · ${displayWeight(p.value)} kg</title></circle>`).join('')}
  </svg>`;
}

export function renderSwipeContainer(type, id, content, disabled = false, options = {}) {
  if (disabled) return content;
  const key = attr(id);
  const measurement = type === 'bodyweight';
  const actionWidth = measurement ? ACTION_WIDTH / 2 : ACTION_WIDTH;
  const action = verb => type === 'plan' ? `training-${verb}` : `${verb}-${type}`;
  const toggle = measurement ? `data-swipe-toggle="set" role="button" tabindex="0" aria-expanded="false" aria-label="${attr(options.label)}. Toon verwijderknop"` : '';
  return `<div class="swipe-row" data-swipe-type="${type}" data-id="${key}" data-action-width="${actionWidth}" style="--actions:${actionWidth}px">
    <div class="swipe-actions" role="group" aria-label="Acties" aria-hidden="true" inert>
      ${measurement ? '' : `<button class="edit" data-action="${action('edit')}" data-id="${key}" tabindex="-1">Wijzig</button>`}
      <button class="delete" data-action="${action('delete')}" data-id="${key}" tabindex="-1">Verwijder</button>
    </div>
    <div class="swipe-track" ${toggle}>${content}
      ${measurement ? '' : '<button type="button" class="row-actions-toggle" data-swipe-menu aria-label="Wijzig of verwijder">⋯</button>'}
    </div>
  </div>`;
}

function quickLog() {
  const brands = new Map(state.brands.map(brand => [brand.id, brand.name]));
  return `<div class="modal-header">
    <button data-action="close-modal">Sluit</button><h2>Set loggen</h2>
  </div>
  ${renderSearch('quick-search', 'Apparaat of merk')}
  <div class="modal-body">
    ${state.machines.length ? `<div class="list-wrap quick-log-list">
      ${state.machines.map(machine => `<button class="quick-log-machine item-body" data-action="quick-log-machine" data-id="${attr(machine.id)}">
        <strong>${text(machine.name)}</strong>
        <span class="meta-text">${text(brands.get(machine.brandId) || 'Onbekend merk')}</span>
        ${previousSet(machine.id)}
      </button>`).join('')}
    </div><div id="no-matches" hidden>${emptyState('Geen passende apparaten', 'Probeer een andere zoekterm.')}</div>`
    : emptyState('Voeg eerst een apparaat toe', 'Open Workouts en voeg een merk en apparaat toe.')}
  </div>`;
}

function entityFields(machine, entry) {
  const name = machine ? 'Apparaatnaam' : 'Merknaam';
  return `<section>
    <div class="list-wrap">
      <label for="entity-name" class="sr-only">${name}</label>
      <input id="entity-name" name="name" maxlength="80" required placeholder="${name}" value="${attr(entry.name)}" />
      ${machine ? `<textarea id="machine-note" name="note" rows="3" maxlength="180" aria-label="Apparaatnotitie" placeholder="Apparaatnotitie">${text(entry.note)}</textarea>` : ''}
    </div>
    <p class="footnote">${machine ? 'De notitie blijft zichtbaar bij je trainingshistorie. Gebruik maximaal 80 tekens voor de naam en 180 voor de notitie.' : 'Gebruik de naam van het merk van je apparaten. Maximaal 80 tekens.'}</p>
  </section>`;
}

function setFields(modal, entry) {
  const machine = state.machines.find(m => m.id === (modal.machineId || entry.machineId || state.route.machineId));
  const brand = state.brands.find(b => b.id === machine?.brandId);
  const date = entry.loggedAt || nowIso();
  return `${machine ? `<div class="list-wrap context-list">
      <strong>${text(machine.name)}</strong><span>${text(brand?.name)}</span>
      ${machine.note ? `<span class="meta-text">${text(machine.note)}</span>` : ''}
    </div>` : ''}
    <div class="list-wrap">
      ${renderWeightWheels(entry.weight)}
      ${renderNumericField({id:'set-reps', name:'reps', label:'Herhalingen', value:entry.reps ?? '', max:Infinity, integer:true, scroll:true})}
      <div class="value-row" id="estimate" hidden>Geschatte 1RM <output></output></div>
    </div>
    <section>
      <details class="list-wrap" ${modal.mode === 'edit' ? 'open' : ''}>
        <summary>Extra ${icon.chevron}</summary>
        <div class="date-fields">
          <label>Datum<input id="set-date" name="date" type="date" value="${attr(toInputDate(date))}" /></label>
          <label>Tijd<input id="set-time" name="time" type="time" value="${attr(toInputTime(date))}" /></label>
        </div>
        ${renderNumericField({id:'set-rpe',name:'rpe',label:'RPE (1–10)',value:entry.rpe ?? '',min:1,max:10,step:0.5,quantum:0.5,optional:true,scroll:true})}
        <textarea id="set-notes" name="notes" rows="3" aria-label="Notities" placeholder="Notities">${text(entry.notes)}</textarea>
      </details>
      <p class="footnote">Gewicht en herhalingen zijn verplicht. RPE is optioneel, in stappen van 0,5.</p>
    </section>`;
}

function measurementFields() {
  return `<div class="list-wrap">
    ${renderNumericField({id:'bodyweight-value',name:'weight',label:'Gewicht (kg)',min:0.1,max:Infinity,step:0.1})}
    <label class="value-row">Datum<input id="bodyweight-date" name="date" type="date" value="${toInputDate(nowIso())}" /></label>
  </div>`;
}

export function renderModal() {
  const modal = state.modal;
  if (!modal) return '';
  const picker = modal.type === 'set-picker';
  const set = modal.type === 'set';
  const measurement = modal.type === 'bodyweight';
  const noun = { brand:'Merk', machine:'Apparaat', set:'Set', bodyweight:'Meting' }[modal.type];
  const title = picker ? 'Set loggen' : `${noun} ${modal.mode === 'edit' ? 'wijzigen' : 'toevoegen'}`;
  const formId = set ? 'set-form' : measurement ? 'bodyweight-form' : 'entity-form';
  const entry = modal.data || {};
  return `<div class="modal-backdrop" data-action="backdrop-close">
    <section class="modal ${picker ? 'quick-log-modal' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="grabber"></div>
      ${picker ? quickLog() : `<div class="modal-header">
        <button data-action="close-modal">Annuleer</button>
        <h2>${title}</h2>
        <button type="submit" form="${formId}" disabled>Bewaar</button>
      </div>
      <form class="modal-body" id="${formId}">
        ${set ? setFields(modal, entry) : measurement ? measurementFields() : entityFields(modal.type === 'machine', entry)}
        <div class="list-wrap save-row"><button type="submit" class="${set ? 'save-set' : 'action-row'}" disabled>${set ? 'Bewaar set' : 'Bewaar'}</button></div>
      </form>`}
    </section>
  </div>`;
}

export function renderConfirmSheet() {
  const sheet = state.confirmSheet;
  if (!sheet) return '';
  return `<div class="sheet-backdrop" data-action="backdrop-close">
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${attr(sheet.title)}">
      <div class="grabber"></div>
      ${sheet.hold ? icon.trash : ''}
      <h2>${text(sheet.title)}</h2><p class="meta-text">${text(sheet.message)}</p>
      <button class="sheet-action ${sheet.destructive === false ? '' : 'danger'}" data-action="${sheet.hold ? 'hold-delete' : 'confirm-sheet'}">
        ${sheet.hold ? 'Houd ingedrukt om te verwijderen' : text(sheet.confirmLabel || 'Verwijder')}
      </button>
      <button data-action="close-sheet">Annuleer</button>
    </section>
  </div>`;
}

export function renderToast() {
  if (!state.toast) return '';
  return `<div class="toast-layer"><div class="toast">
    <span>${text(state.toast.message)}</span>
    ${state.toast.undo ? '<button data-action="undo-toast">Herstel</button>' : ''}
    <button data-action="dismiss-toast" aria-label="Melding sluiten">${icon.close}</button>
  </div></div>`;
}
