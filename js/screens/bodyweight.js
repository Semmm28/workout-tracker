import { bodyweightSeries } from '../selectors.js';
import { state } from '../state.js';
import { displayWeight, formatDate, safeText } from '../utils.js';
import { icon } from '../constants.js';
import { buildChartSvg, emptyState, renderHeader, renderSwipeContainer } from '../ui/components.js';

function measurement(entry) {
  const weight = displayWeight(entry.weight) + ' kg';
  const date = formatDate(entry.loggedAt);
  return renderSwipeContainer('bodyweight', entry.id, `<div class="item-body measurement">
    <strong>${weight}</strong><span class="meta-text">${safeText(date)}</span>
  </div>`, false, { label: weight + ', ' + date });
}

export function renderBodyweightScreen() {
  return `<section class="screen-shell">
    ${renderHeader({title:'Gewicht'})}
    <div class="screen-scroll grouped">
      <div class="list-wrap"><button class="action-row" data-action="open-measurement">${icon.plusCircle}Meting toevoegen</button></div>
      <section>
        <h2 class="section-title">Verloop lichaamsgewicht</h2>
        <div class="list-wrap chart-shell">${buildChartSvg(bodyweightSeries(), 'Gewicht (kg)')}</div>
      </section>
      <section>
        <h2 class="section-title">Metingen</h2>
        ${state.bodyweights.length ? `<div class="list-wrap">${state.bodyweights.slice().reverse().map(measurement).join('')}</div>`
          : emptyState('Nog geen metingen', 'Voeg je gewicht toe om het verloop bij te houden.')}
      </section>
    </div>
  </section>`;
}
