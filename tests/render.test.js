import assert from 'node:assert/strict';
import test from 'node:test';

import { buildChartSvg } from '../js/ui/components.js';
import { renderAppMarkup } from '../js/render.js';
import { state } from '../js/state.js';

function loadFixture() {
  state.ready = true;
  state.brands = [{ id: 'brand_1', name: 'Technogym', sortOrder: 0 }];
  state.machines = [{ id: 'machine_1', brandId: 'brand_1', name: 'Chest Press', note: '', sortOrder: 0 }];
  state.sets = [{
    id: 'set_1',
    machineId: 'machine_1',
    loggedAt: '2026-07-20T10:00:00.000Z',
    weight: '100',
    reps: '8',
    notes: '',
  }];
  state.bodyweights = [{ id: 'bodyweight_1', loggedAt: '2026-07-20T12:00:00.000Z', weight: '80.5' }];
  state.search = { brands: '', machines: '' };
  state.reorder = { brands: false, machines: false };
  state.recentActivityExpanded = { '2026-07-20': true };
  state.modal = null;
  state.confirmSheet = null;
  state.toast = null;
  state.menuOpen = false;
  state.preferences.chartSeriesMode = 'e1rmMax';
}

test('editing a zero-weight set preserves zero and associates form labels', () => {
  loadFixture();
  state.modal = { type: 'set', mode: 'edit', data: { weight: 0, reps: 0 } };
  const markup = renderAppMarkup();
  assert.match(markup, /id="set-weight"[^>]*value="0"/);
  assert.match(markup, /id="set-reps"[^>]*value="0"/);
  state.modal = { type: 'brand', mode: 'create' };
  assert.match(renderAppMarkup(), /label for="entity-name"/);
});

test('empty search results explain filtering rather than missing workout data', () => {
  loadFixture();
  state.route = { screen: 'brands' };
  state.search.brands = 'not a brand';
  assert.match(renderAppMarkup(), /Geen passende merken/);
  assert.doesNotMatch(renderAppMarkup(), /Je eerste workout begint hier/);
  state.route = { screen: 'machines', brandId: 'brand_1' };
  state.search.machines = 'not a machine';
  assert.match(renderAppMarkup(), /Geen passende apparaten/);
});

test('imported record identifiers cannot inject HTML attributes', () => {
  loadFixture();
  const id = 'record" onfocus="alert(1)';
  state.brands[0].id = id;
  state.machines[0].brandId = id;
  state.machines[0].id = id;
  state.sets[0].machineId = id;
  for (const screen of ['brands', 'machines', 'recentActivity']) {
    state.route = { screen, brandId: id };
    const markup = renderAppMarkup();
    assert.doesNotMatch(markup, / onfocus="/);
    assert.match(markup, /record&quot; onfocus=&quot;alert\(1\)/);
  }
});

test('all routes render their existing screen content', () => {
  loadFixture();
  const expectations = [
    [{ screen: 'brands', brandId: null, machineId: null }, 'Technogym'],
    [{ screen: 'machines', brandId: 'brand_1', machineId: null }, 'Chest Press'],
    [{ screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' }, '100 kg'],
    [{ screen: 'recentActivity', brandId: null, machineId: null }, 'Recent'],
    [{ screen: 'bodyweight', brandId: null, machineId: null }, '80,5 kg'],
    [{ screen: 'settings', brandId: null, machineId: null }, 'Exporteer data'],
  ];

  expectations.forEach(([route, text]) => {
    state.route = route;
    assert.match(renderAppMarkup(), new RegExp(text));
  });
});

test('set sheet has labeled actions above and below one form and shows machine context', () => {
  loadFixture();
  state.machines[0].note = 'Stoel op stand 4';
  state.route = { screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' };
  state.modal = { type: 'set', mode: 'create', machineId:'machine_1' };
  const markup = renderAppMarkup().split('class="modal-backdrop"')[1];
  assert.match(markup, /data-action="close-modal">Annuleer/);
  assert.match(markup, /<h2>Set toevoegen<\/h2>/);
  assert.match(markup, /type="submit" form="set-form" disabled>Bewaar/);
  assert.equal((markup.match(/id="set-form"/g) || []).length, 1);
  assert.equal((markup.match(/type="submit"/g) || []).length, 2);
  assert.match(markup, /Chest Press[\s\S]*Technogym[\s\S]*Stoel op stand 4/);
  assert.match(markup, /type="submit" class="save-set" disabled>Bewaar set/);
  assert.match(markup, /id="estimate" hidden/);
});

test('set editor includes exact numeric input and two accessible wheels', () => {
  loadFixture();
  state.modal = { type:'set', mode:'edit', data:{weight:80.25, reps:8} };
  const markup = renderAppMarkup();
  assert.match(markup, /id="set-weight"[^>]*inputmode="decimal"[^>]*value="80,25"/);
  assert.match(markup, /data-precision="10">0,1/);
  assert.match(markup, /data-precision="5">0,05/);
  assert.equal((markup.match(/role="spinbutton"/g) || []).length, 2);
  assert.match(markup, /aria-label="Hele kilo’s"/);
  assert.match(markup, /aria-label="Decimalen in kilogram"/);
});

test('set modal keeps native date and time input semantics', () => {
  loadFixture();
  state.route = { screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' };
  state.modal = { type: 'set', mode: 'add', data: null };

  const markup = renderAppMarkup();
  const form = markup.match(/<form class="modal-body" id="set-form">([\s\S]*?)<\/form>/)?.[1] || '';

  assert.match(form, /<input id="set-date" name="date" type="date" value="[^"]*" \/>/);
  assert.match(form, /<input id="set-time" name="time" type="time" value="[^"]*" \/>/);
});

test('set modal restores optional RPE without making it required', () => {
  loadFixture();
  state.route = { screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' };
  state.modal = {
    type: 'set',
    mode: 'edit',
    data: { ...state.sets[0], rpe: '8.5' },
  };

  const markup = renderAppMarkup();
  const rpeInput = markup.match(/<input\s+id="set-rpe"[\s\S]*?\/>/)?.[0] || '';

  assert.match(markup, /<label for="set-rpe">RPE \(1–10\)<\/label>/);
  assert.match(rpeInput, /name="rpe"/);
  assert.match(rpeInput, /inputmode="decimal"/);
  assert.match(rpeInput, /data-quantum="0.5"/);
  assert.match(rpeInput, /data-min="1"/);
  assert.match(rpeInput, /data-max="10"/);
  assert.match(rpeInput, /value="8,5"/);
  assert.doesNotMatch(rpeInput, /\brequired\b/);
});

test('set rows edit directly and keep the swipe actions available by keyboard', () => {
  loadFixture();
  state.route = { screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' };

  const markup = renderAppMarkup();
  assert.match(markup, /<button class="set-card" data-action="edit-set" data-id="set_1">/);
  assert.match(markup, /data-swipe-menu aria-label="Wijzig of verwijder"/);
  assert.match(markup, /class="swipe-actions"[^>]*aria-hidden="true" inert/);
  assert.match(markup, /data-action="edit-set"[^>]*tabindex="-1"/);
  assert.match(markup, /data-action="delete-set"[^>]*tabindex="-1"/);
});

test('machine set values and accessible labels follow every chart mode without changing data', () => {
  loadFixture();
  state.route = { screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' };
  const savedSets = JSON.stringify(state.sets);

  for (const mode of ['e1rmMax', 'volumeMax', 'set1', 'set2', 'set3', 'volumeMax', 'e1rmMax']) {
    state.preferences.chartSeriesMode = mode;
    const markup = renderAppMarkup();
    const label = mode === 'volumeMax' ? 'volume' : 'e1RM';
    const value = mode === 'volumeMax' ? '800' : '126,67';
    assert.ok(markup.includes(`<strong>100 kg × 8</strong>`), mode);
    assert.ok(markup.includes(`<small>${value} kg ${label}</small>`), mode);
    assert.equal(JSON.stringify(state.sets), savedSets);
  }
});

test('machine history renders chronological e1RM trophies and optional RPE', () => {
  loadFixture();
  state.route = { screen: 'machineDetail', brandId: 'brand_1', machineId: 'machine_1' };
  state.sets = [
    { id: 'set_4', machineId: 'machine_1', loggedAt: '2026-07-04T10:00:00.000Z', weight: '100', reps: '6', rpe: '8.5' },
    { id: 'set_3', machineId: 'machine_1', loggedAt: '2026-07-03T10:00:00.000Z', weight: '90', reps: '9' },
    { id: 'set_2', machineId: 'machine_1', loggedAt: '2026-07-02T10:00:00.000Z', weight: '90', reps: '9' },
    { id: 'set_1', machineId: 'machine_1', loggedAt: '2026-07-01T10:00:00.000Z', weight: '100', reps: '5' },
  ];

  const markup = renderAppMarkup();
  assert.equal((markup.match(/class="set-card"/g) || []).length, 4);
  assert.equal((markup.match(/Persoonlijk record · e1RM/g) || []).length, 3);
  assert.match(markup, /<small>RPE 8,5<\/small>/);
  const rows = markup.split('class="set-card"').slice(1);
  assert.deepEqual(rows.map(row => row.includes('Persoonlijk record')), [true,false,true,true]);
});

test('charts center single measurements and space readings by calendar date', () => {
  const single = buildChartSvg([{day:'2026-03-28',value:80}]);
  assert.match(single, /cx="140" cy="92"/);
  assert.doesNotMatch(single, /NaN|Infinity/);
  const chart = buildChartSvg(['2026-03-28','2026-03-29','2026-04-01'].map(day=>({day,value:80})));
  assert.match(chart, /points="8,92 74,92 272,92"/);
  assert.match(chart, /28 mrt/);
});
