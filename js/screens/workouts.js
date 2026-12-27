import { CHART_SERIES_OPTIONS, icon } from '../constants.js';
import {
  chartSeries, chartSeriesModeMetric, currentBrand, currentMachine, e1rmPrSetIds,
  getVisibleBrands, getVisibleMachines, groupedSets, machineCountByBrand, setCountByMachine,
} from '../selectors.js';
import { state } from '../state.js';
import { displayWeight, escapeAttr as attr, estimateE1rm, formatTime, safeText as text } from '../utils.js';
import {
  buildChartSvg, emptyState, previousSet, renderHeader, renderSearch, renderSegment, renderSwipeContainer,
} from '../ui/components.js';

function listRow(item, index, total, brand) {
  const type = brand ? 'brand' : 'machine';
  const id = attr(item.id);
  const editing = state.reorder[brand ? 'brands' : 'machines'];
  const count = brand ? machineCountByBrand(item.id) : setCountByMachine(item.id);
  const unit = brand ? (count === 1 ? 'apparaat' : 'apparaten') : (count === 1 ? 'set' : 'sets');
  const content = `<div class="list-item">
    <button class="item-body" data-action="${editing ? 'edit' : 'open'}-${type}" data-id="${id}">
      <strong>${text(item.name)}</strong><span class="meta-text">${count} ${unit}</span>
      ${brand ? '' : previousSet(item.id)}
      ${!brand && item.note ? `<span class="note">${text(item.note)}</span>` : ''}
    </button>
    ${editing ? `<div class="reorder-controls">
      <button class="danger" data-action="delete-${type}" data-id="${id}" aria-label="Verwijder ${attr(item.name)}">${icon.trash}</button>
      <button data-action="move-${type}-up" data-id="${id}" ${index === 0 ? 'disabled' : ''} aria-label="Omhoog">${icon.up}</button>
      <button data-action="move-${type}-down" data-id="${id}" ${index === total-1 ? 'disabled' : ''} aria-label="Omlaag">${icon.down}</button>
    </div>` : `<span class="chevron">${icon.chevron}</span>`}
  </div>`;
  return renderSwipeContainer(type, item.id, content, editing);
}

export function renderEquipmentList(brand = state.route.screen === 'brands') {
  const items = brand ? getVisibleBrands() : getVisibleMachines(state.route.brandId);
  if (items.length) return `<div class="list-wrap equipment-list">${items.map((item, index) => listRow(item, index, items.length, brand)).join('')}</div>`;
  if (state.search[brand ? 'brands' : 'machines'].trim()) {
    return emptyState(brand ? 'Geen passende merken' : 'Geen passende apparaten', 'Probeer een andere zoekterm.');
  }
  return brand
    ? emptyState('Je eerste workout begint hier', 'Voeg een merk toe en daarna de apparaten waarop je traint.', 'open-brand-create', 'Merk toevoegen')
    : emptyState('Nog geen apparaten', 'Voeg een apparaat toe om je sets bij te houden.', 'open-machine-create', 'Apparaat toevoegen');
}

function equipmentScreen(brand) {
  const type = brand ? 'brand' : 'machine';
  const key = brand ? 'brands' : 'machines';
  const search = state.search[key];
  const open = state.searchOpen[key] || Boolean(search);
  const prompt = brand ? 'Zoek een merk' : 'Zoek een apparaat';
  const edit = `<button data-action="toggle-${type}-reorder" ${search ? 'disabled' : ''}>${state.reorder[key] ? 'Gereed' : 'Wijzig'}</button>`;
  return `<section class="screen-shell">
    <div class="screen-top">
      ${renderHeader({
        title: brand ? 'Workouts' : currentBrand().name,
        showBack: !brand, onBack:'go-brands', leading: brand ? edit : '',
        extraButtons: `${brand ? '' : edit}
          <button data-action="open-${type}-create" aria-label="${brand ? 'Merk' : 'Apparaat'} toevoegen">${icon.plus}</button>
          <button data-action="toggle-search" aria-expanded="${open}" aria-controls="${type}-search" aria-label="${open ? 'Sluit zoeken' : prompt}">${open ? icon.close : icon.search}</button>`,
      })}
      ${brand ? renderSegment(false) : ''}
      <div class="search-drawer" ${open ? '' : 'inert'}>${renderSearch(type+'-search',prompt,search)}</div>
    </div>
    <div class="screen-scroll" id="equipment-list">${renderEquipmentList(brand)}</div>
  </section>`;
}

export function renderBrandsScreen() {
  return equipmentScreen(true);
}

export function renderMachinesScreen() {
  if (currentBrand()) return equipmentScreen(false);
  return `<section class="screen-shell">${renderHeader({ title:'Apparaten', showBack:true, onBack:'go-brands' })}
    <div class="screen-scroll">${emptyState('Merk verwijderd', 'Ga terug om een ander merk te kiezen.')}</div></section>`;
}

function chart(machineId) {
  const mode = state.preferences.chartSeriesMode;
  const series = chartSeries(machineId, chartSeriesModeMetric(mode));
  return `<section><h2 class="section-title">Voortgang</h2>
    <div class="list-wrap">
      <label class="value-row">Grafiek
        <select data-action="set-chart-series-mode">
          ${Object.entries(CHART_SERIES_OPTIONS).map(([id,label]) => `<option value="${id}" ${id === mode ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
      </label>
      <div class="chart-shell">${buildChartSvg(series, CHART_SERIES_OPTIONS[mode])}</div>
    </div>
  </section>`;
}

function setRow(entry, number, record) {
  const weight = Number(entry.weight), reps = Number(entry.reps);
  const volume = state.preferences.chartSeriesMode === 'volumeMax';
  const metric = volume ? weight * reps : estimateE1rm(weight, reps);
  const content = `<button class="set-card" data-action="edit-set" data-id="${attr(entry.id)}">
    <span class="set-line meta-text">Set ${number}<small>${text(formatTime(entry.loggedAt))}</small></span>
    <span class="set-line">
      <strong>${displayWeight(weight)} kg × ${text(entry.reps)}</strong>
      <small>${displayWeight(metric)} kg ${volume ? 'volume' : 'e1RM'}</small>
    </span>
    ${record ? `<small class="record">${icon.trophy}Persoonlijk record · e1RM</small>` : ''}
    ${String(entry.rpe ?? '').trim() ? `<small>RPE ${displayWeight(entry.rpe)}</small>` : ''}
    ${entry.notes ? `<span class="meta-text">${text(entry.notes)}</span>` : ''}
  </button>`;
  return renderSwipeContainer('set', entry.id, content);
}

export function renderMachineDetailScreen() {
  const machine = currentMachine();
  const valid = machine && currentBrand();
  const groups = valid ? groupedSets(machine.id) : [];
  const records = valid ? e1rmPrSetIds(machine.id) : new Set();
  return `<section class="screen-shell">
    ${renderHeader({ title: machine?.name || 'Trainingshistorie', showBack:true, onBack:'go-machines',
      extraButtons: valid ? '<button data-action="open-set-create">Log set</button>' : '' })}
    <div class="screen-scroll grouped">
      ${!valid ? emptyState('Apparaat verwijderd', 'Ga terug om een ander apparaat te kiezen.') : `
        ${machine.note ? `<section><h2 class="section-title">Apparaatnotitie</h2><p class="list-wrap text-row">${text(machine.note)}</p></section>` : ''}
        ${chart(machine.id)}
        ${groups.length ? groups.map(group => `<section>
          <h2 class="section-title">${text(group.displayDate)}</h2>
          <div class="list-wrap">${group.items.map((entry,i) => setRow(entry, i+1, records.has(entry.id))).join('')}</div>
        </section>`).join('') : emptyState('Nog geen sets', 'Log gewicht en herhalingen om je voortgang te volgen.')}
        <div class="list-wrap"><button class="action-row" data-action="open-set-create">Log set</button></div>`}
    </div>
  </section>`;
}
