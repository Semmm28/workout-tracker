import { icon } from '../constants.js';
import { state } from '../state.js';
import { safeText as s, escapeAttr as a, displayWeight, formatDate } from '../utils.js';
import { emptyState, previousSet, renderHeader, renderSearch, renderSegment, renderSwipeContainer } from '../ui/components.js';
import { trainingTarget, trainingMachineGroups } from '../training-model.js';
import { renderNumericField } from '../ui/forms.js';

const ui = state.trainingUI;
const setCount = n => `${n} ${n === 1 ? 'set' : 'sets'}`;
const button = (action, label, id = '', symbol = '') =>
  `<button type="button" class="action-row" data-action="training-${action}" data-id="${a(id)}">${symbol}${s(label)}</button>`;

function heading(item) {
  const machine = state.machines.find(m => m.id === item.machineId);
  const brand = state.brands.find(b => b.id === machine?.brandId);
  return `<span class="training-brand">${s(brand?.name || item.brandName)}</span><strong>${s(machine?.name || item.machineName)}</strong>`;
}

function itemRow(item) {
  return `<button type="button" class="list-item" data-action="training-item-edit" data-id="${a(item.id)}" aria-label="${a(item.machineName)} wijzigen">
    <span class="item-body">${heading(item)}
      <span class="meta-text">${item.setCount} × ${s(trainingTarget(item))} herhalingen${state.preferences.restTimerEnabled && item.restSeconds > 0 ? ` · ${item.restSeconds} sec. rust` : ''}</span>
      ${previousSet(item.machineId)}
      ${state.machines.some(m => m.id === item.machineId) ? '' : '<span>Apparaat verwijderd. Kies een vervanger.</span>'}
    </span><span class="chevron">${icon.chevron}</span>
  </button>`;
}

function reorder(id, index, length, plan = false) {
  const move = plan ? 'plan-' : '';
  return `<div class="reorder-controls">
    <button type="button" class="danger" data-action="training-${plan ? 'delete' : 'remove'}" data-id="${a(id)}" aria-label="Verwijder">${icon.trash}</button>
    <button type="button" data-action="training-${move}up" data-id="${a(id)}" aria-label="Omhoog" ${index ? '' : 'disabled'}>${icon.up}</button>
    <button type="button" data-action="training-${move}down" data-id="${a(id)}" aria-label="Omlaag" ${index+1 < length ? '' : 'disabled'}>${icon.down}</button>
  </div>`;
}

function plans() {
  const active = state.sessions.filter(x => x.status === 'active');
  return active.map(x => `<section><h2 class="section-title">Training bezig</h2>
      <div class="list-wrap">${button('resume','Hervat '+x.name,x.id,icon.play)}</div>
    </section>`).join('') + (state.plans.length ? `<div class="list-wrap">
    ${state.plans.map((p,index) => {
      const row = `<div class="list-item">
        <button class="item-body" data-action="training-${ui.managing ? 'edit' : 'plan'}" data-id="${a(p.id)}">
          <strong>${s(p.name)}</strong>
          <span class="meta-text">${p.items.length} ${p.items.length === 1 ? 'apparaat' : 'apparaten'} · ${setCount(p.items.reduce((n,i)=>n+i.setCount,0))}</span>
          <small class="training-brand">${s([...new Set(p.items.map(i=>i.brandName))].sort().join(' / '))}</small>
          ${ui.managing ? `<small>${icon.edit} Schema wijzigen</small>` : ''}
        </button>
        ${ui.managing ? reorder(p.id,index,state.plans.length,true) : `<span class="chevron">${icon.chevron}</span>`}
      </div>`;
      return renderSwipeContainer('plan',p.id,row,ui.managing);
    }).join('')}
  </div>` : emptyState('Je eigen trainingsschema','Kies apparaten van je merken en stel sets, herhalingen en rust in.'));
}

function plan(p) {
  if (!p) return emptyState('Schema verwijderd', 'Je uitgevoerde sets blijven in je geschiedenis staan.');
  return `<div class="list-wrap">${p.items.map(itemRow).join('')}</div>`;
}

function planStart(p) {
  const label = state.sessions.some(x => x.status === 'active') ? 'Hervat actieve training' : 'Start training';
  return `<div class="list-wrap start-training">${button('start', label, p.id, icon.play)}</div>`;
}

function editor() {
  const p = ui.draft;
  if (!p) return '<p>Open een schema om het te bewerken.</p>';
  return `<form id="training-plan-form" class="grouped">
    <section><label class="section-title" for="plan-name">Naam</label>
      <div class="list-wrap"><input id="plan-name" name="name" maxlength="120" required value="${a(p.name)}" placeholder="Bijvoorbeeld Bovenlichaam A"></div>
    </section>
    <section><h2 class="section-title">Apparaten in volgorde</h2>
      <div class="list-wrap">
        ${p.items.map((item,index)=>`<div>${itemRow(item)}${reorder(item.id,index,p.items.length)}</div>`).join('')}
        ${button('add','Apparaat toevoegen','',icon.plusCircle)}
      </div>
    </section>
  </form>`;
}

function itemEditor() {
  const item = ui.itemDraft;
  if (!item) return '<p>Open een oefening vanuit je schema.</p>';
  const number = (name,label,min,max,step=1) => renderNumericField({id:`plan-item-${name}`,name,label,min,max,step,value:item[name],integer:true,scroll:true});
  return `<form id="training-item-form" class="grouped">
    <div class="list-wrap">
      <div class="item-body">${heading(item)}${previousSet(item.machineId)}</div>
      ${button('item-replace','Ander apparaat',item.id)}
    </div>
    <div class="list-wrap">
      ${number('setCount','Sets',1,50)}
      ${number('repMin','Herhalingen vanaf',1,1000)}
      ${number('repMax','Herhalingen tot',1,1000)}
      ${state.preferences.restTimerEnabled ? number('restSeconds','Rust (seconden)',0,3600,15) : ''}
    </div>
  </form>`;
}

function picker() {
  const query = ui.pickerSearch || '';
  const groups = trainingMachineGroups(state.brands,state.machines,query);
  return groups.map(({brand,machines}) => `<details class="list-wrap training-brand-group" data-training-brand="${a(brand.id)}" ${query.trim() || ui.pickerExpanded.includes(brand.id) ? 'open' : ''}>
    <summary><strong>${s(brand.name)}</strong><span class="meta-text">${machines.length} ${machines.length===1 ? 'apparaat' : 'apparaten'}</span>${icon.chevron}</summary>
    ${machines.map(m=>`<button class="item-body" data-action="training-choose" data-id="${a(m.id)}">
      <strong>${s(m.name)}</strong><small>${s(brand.name)}</small>${previousSet(m.id)}
    </button>`).join('')}
  </details>`).join('') || (state.machines.length ? emptyState('Geen apparaten gevonden','Zoek op apparaat of merk.')
    : emptyState('Nog geen apparaten','Voeg eerst een merk en apparaat toe via Workouts → Apparaten.'));
}

function trainingSet(item, set, number, done, available) {
  const draft = ui.setDrafts[set.id] || {};
  const latest = state.lastSets.get(item.machineId);
  const weight = draft.weight ?? latest?.weight ?? (set.previousWeight == null && set.weight === 0 ? '' : set.weight);
  const previous = !done && latest ? latest : {weight:set.previousWeight, reps:set.previousReps};
  return `<form class="training-set-form" aria-label="Set ${number}" data-set="${a(set.id)}" data-item="${a(item.id)}">
    <div class="set-line"><strong>Set ${number}</strong>
      ${previous.weight != null ? `<small>Vorige: ${displayWeight(previous.weight)} kg × ${s(previous.reps)}</small>` : ''}
    </div>
    ${done ? `<div class="set-line">${displayWeight(done.weight)} kg × ${s(done.reps)}
      <button type="button" data-action="training-undo" data-id="${a(set.id)}" aria-label="Set ${number} ongedaan maken">${icon.check}</button></div>` : `
      ${renderNumericField({id:`${set.id}-weight`,name:'weight',label:'Gewicht',value:weight,min:0,max:2000,step:0.05})}
      ${renderNumericField({id:`${set.id}-reps`,name:'reps',label:'Herhalingen',value:draft.reps ?? set.reps,min:1,max:1000,integer:true,scroll:true})}
      <button type="submit" class="save-set" ${available ? '' : 'disabled'}>Set ${number} opslaan</button>`}
  </form>`;
}

function session(x) {
  if (!x) return emptyState('Training niet beschikbaar', 'Je sets staan nog bij de apparaten.');
  const saved = state.sets.filter(set => set.sessionId === x.id);
  if (x.status === 'completed' || ui.finishing) {
    return `<section><h2 class="section-title">${x.status === 'completed' ? 'Training afgerond' : 'Training afronden?'}</h2>
      <div class="list-wrap">
        <strong class="text-row">${setCount(saved.length)} · ${displayWeight(saved.reduce((n,set)=>n+Number(set.weight)*Number(set.reps),0))} kg volume</strong>
        ${saved.map(set=> {
          const item = x.items.find(i=>i.machineId===set.machineId);
          return `<div class="item-body">${item ? heading(item) : ''}<span>${displayWeight(set.weight)} kg × ${s(set.reps)}</span></div>`;
        }).join('')}
      </div></section>
      ${x.status === 'active' ? `<section><div class="list-wrap">${button('finish-save','Training bewaren',x.id)}${button('continue','Verder trainen')}</div>
        <p class="footnote">Alleen afgevinkte sets tellen mee. Je schema blijft hetzelfde.</p></section>` : ''}`;
  }
  const index = Math.min(ui.current,x.items.length-1), item = x.items[index];
  const existing = new Map(state.sets.map(set=>[set.id,set]));
  const available = state.machines.some(m=>m.id===item.machineId);
  const total = x.items.reduce((n,i)=>n+i.sets.length,0);
  return `<div class="list-wrap">
      <p class="text-row muted">${saved.length} / ${total} sets voltooid</p>
      <label class="value-row">Apparaat<select id="training-item-picker">
        ${x.items.map((e,i)=>`<option value="${i}" ${i===index?'selected':''}>${s(e.brandName)} · ${s(e.machineName)}</option>`).join('')}
      </select></label>
    </div>
    <div class="list-wrap">
      <div class="item-body">${heading(item)}</div>
      <p class="text-row meta-text">Doel: ${s(trainingTarget(item))} herhalingen per set</p>
      ${item.sets.map((set,i)=>trainingSet(item,set,i+1,existing.get(set.id),available)).join('')}
      ${item.sets.length<50 ? button('extra','Set toevoegen',item.id,icon.plus) : ''}
      ${available ? '' : '<p class="text-row">Apparaat verwijderd. Kies een ander apparaat.</p>'}
    </div>
    ${state.preferences.restTimerEnabled && x.restUntil ? `<div class="list-wrap"><p class="value-row" role="timer" data-rest-until="${a(x.restUntil)}">Rust</p>${button('skip-rest','Rust overslaan')}</div>` : ''}
    <section><div class="list-wrap">${button('swap','Ander apparaat',item.id)}
      ${index+1<x.items.length ? button('next','Volgend apparaat') : ''}${button('finish','Training afronden',x.id)}
    </div><p class="footnote">Elke afgevinkte set wordt direct bewaard. Je kunt deze training later hervatten.</p></section>`;
}

export function renderTrainingScreen() {
  const {screen,id} = state.route;
  const p = state.plans.find(p=>p.id===id);
  const x = state.sessions.find(x=>x.id===id);
  const titles = { plans:'Workouts', plan:p?.name || 'Schema', training:x?.name || 'Training',
    planEdit:ui.editing ? 'Schema wijzigen' : 'Nieuw schema', planItemEdit:'Oefening wijzigen', trainingPicker:'Kies een apparaat' };
  const views = { plans, plan:()=>plan(p), planEdit:editor, planItemEdit:itemEditor, trainingPicker:picker, training:()=>session(x) };
  const form = {planEdit:'training-plan-form', planItemEdit:'training-item-form'}[screen];
  const cancel = form || screen === 'trainingPicker';
  let leading = cancel ? '<button data-action="training-back">Annuleer</button>' : '';
  let extraButtons = form ? `<button type="submit" form="${form}">Bewaar</button>` : '';
  if (screen === 'plans') {
    leading = `<button data-action="training-manage" aria-pressed="${Boolean(ui.managing)}" ${state.plans.length ? '' : 'disabled'}>${ui.managing ? 'Gereed' : 'Wijzig'}</button>`;
    extraButtons = `<button data-action="training-new" aria-label="Nieuw schema">${icon.plus}</button>`;
  }
  if (screen === 'plan' && p) extraButtons = `<button data-action="training-edit" data-id="${a(p.id)}">Wijzig</button>`;
  return `<section class="screen-shell training-screen">
    <div class="screen-top">
      ${renderHeader({title:titles[screen],showBack:!cancel && screen!=='plans',onBack:'training-back',leading,extraButtons})}
      ${screen === 'plan' && p ? planStart(p) : ''}
      ${screen === 'plans' ? renderSegment(true) : ''}
      ${screen === 'trainingPicker' ? renderSearch('training-machine-search','Apparaat of merk',ui.pickerSearch) : ''}
    </div>
    <div class="screen-scroll grouped">${views[screen]()}${ui.error ? `<p class="danger" role="alert">${s(ui.error)}</p>` : ''}</div>
  </section>`;
}

export function renderTrainingHistory() {
  if (!state.sessions.length) return '';
  return `<section class="training-history"><h2 class="section-title">Trainingen</h2>
    <div class="list-wrap">${state.sessions.map(x => `<button class="list-item" data-action="training-resume" data-id="${a(x.id)}">
      <span class="item-body"><strong>${s(x.name)}</strong>
        <span class="meta-text">${setCount(state.sets.filter(set=>set.sessionId===x.id).length)} · ${x.status==='active'?'Hervatten':'Afgerond'}</span>
        <small>${s(formatDate(x.loggedAt))}</small>
      </span><span class="chevron">${icon.chevron}</span></button>`).join('')}
    </div></section>`;
}
