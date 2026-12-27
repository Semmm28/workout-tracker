import { state } from '../state.js';
import { icon } from '../constants.js';
import { renderNumericField } from '../ui/forms.js';

export function renderSettingsScreen() {
  const { defaultSetCount, defaultRepMin, defaultRepMax, restTimerEnabled } = state.preferences;
  return `<section class="screen-shell">
    <div class="screen-scroll large-title grouped">
      <h1>Instellingen</h1>
      <section>
        <h2 class="section-title">Trainingsschema’s</h2>
        <div class="list-wrap">
          ${renderNumericField({id:'training-default-sets',name:'defaultSetCount',label:'Standaard aantal sets',value:defaultSetCount,min:1,max:50,integer:true,scroll:true})}
          ${renderNumericField({id:'training-default-rep-min',name:'defaultRepMin',label:'Standaard minimum herhalingen',value:defaultRepMin,min:1,max:1000,integer:true,scroll:true})}
          ${renderNumericField({id:'training-default-rep-max',name:'defaultRepMax',label:'Standaard maximum herhalingen',value:defaultRepMax,min:1,max:1000,integer:true,scroll:true})}
          <label class="value-row">Rusttimer gebruiken<input id="training-rest-enabled" type="checkbox" role="switch" ${restTimerEnabled ? 'checked' : ''} aria-describedby="training-rest-hint"></label>
        </div>
        <p class="footnote" id="training-rest-hint">Het aantal sets en de herhalingen gelden voor nieuwe apparaten in een schema. Bestaande schema’s blijven hetzelfde. De rusttimer start na het opslaan van een set tijdens een schematraining.</p>
      </section>
      <section>
        <h2 class="section-title">Back-up</h2>
        <div class="list-wrap">
          <button class="action-row" data-action="export-data">${icon.export}Exporteer data</button>
          <button class="action-row" data-action="trigger-import">${icon.import}Importeer data</button>
        </div>
        <input id="import-file-input" type="file" accept="application/json" hidden />
        <p class="footnote">Je kunt JSON-back-ups uitwisselen met de iPhone-app. Import werkt bestaande vermeldingen bij en voegt nieuwe toe. Je andere gegevens blijven staan.</p>
      </section>
      <section>
        <h2 class="section-title">App</h2>
        <div class="list-wrap"><button class="action-row" data-action="refresh-app">${icon.refresh}App vernieuwen</button></div>
        <p class="footnote">Controleer op een nieuwe versie. Je gegevens blijven op dit apparaat staan.</p>
      </section>
    </div>
  </section>`;
}
