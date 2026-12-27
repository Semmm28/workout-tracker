import { mountWheel, renderWeightWheels, wheelMarkup, wireWeightWheels } from './wheels.js';
import { wireSheet } from './motion.js';
import { escapeAttr, safeText } from '../utils.js';

export function parseNumericInput(value) {
  const text = String(value ?? '').trim();
  return /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text) ? Number(text.replace(',', '.')) : NaN;
}

export function steppedValue(value, direction, step, min, max) {
  const current = parseNumericInput(value);
  const next = Number.isFinite(current) ? Number((current + direction * step).toFixed(10)) : Math.max(min, direction > 0 ? step : min);
  return Math.min(max, Math.max(min, next));
}

export function renderNumericField({ id, name, label, value = '', min = 0, max = 2000, step = 1, integer = false, optional = false, scroll = false, quantum = 0 }) {
  const a = escapeAttr;
  const stepButton = direction => `<button type="button" class="numeric-step" data-number-step="${direction}"
    aria-label="${a(label)} ${direction > 0 ? 'verhogen' : 'verlagen'}">${direction > 0 ? '+' : '−'}</button>`;
  const weight = name === 'weight' && max === 2000;
  return `<div class="numeric-field">
    <label for="${a(id)}">${safeText(label)}</label>
    <div class="numeric-controls">
      ${weight ? '' : stepButton(-1)}
      <input id="${a(id)}" name="${a(name)}" type="text" inputmode="${integer ? 'numeric' : 'decimal'}" autocomplete="off"
        data-number data-scroll="${scroll}" data-weight="${weight}" data-min="${min}" data-max="${max}" data-step="${step}"
        data-integer="${integer}" data-quantum="${quantum}" ${optional ? '' : 'required'} placeholder="${optional ? 'Niet ingevuld' : 'Invullen'}"
        value="${a(String(value).replace('.', ','))}" />
      ${weight ? '' : stepButton(1)}
    </div>
  </div>`;
}

function validationError(input, raw) {
  const {min, max, integer, quantum} = input.dataset;
  if (!raw.trim()) return '';
  const n = parseNumericInput(raw);
  if (Number.isFinite(n) && n >= Number(min) && n <= Number(max)
    && (integer !== 'true' || Number.isInteger(n))
    && (!Number(quantum) || Math.abs(n / quantum - Math.round(n / quantum)) < 1e-8)) return '';
  return `Vul ${integer === 'true' ? 'een geheel getal' : 'een getal'} ${isFinite(Number(max)) ? `van ${min} tot ${max}` : `van ${min} of meer`} in${Number(quantum) ? ' in stappen van ' + quantum.replace('.', ',') : ''}.`;
}

// This dialog owns a draft. Only Gereed publishes input/change to the parent
// form, including preference changes and in-progress training sets.
function openNumberSheet(input, change) {
  const { min, max, step, scroll, weight } = input.dataset;
  const title = input.labels[0].textContent;
  const dialog = document.createElement('dialog');
  dialog.className = 'number-sheet';
  dialog.setAttribute('aria-label', title);
  const rest = input.name === 'restSeconds';
  const effort = input.name === 'rpe';
  const range = Math.min(1000, Number(max));
  let typing = scroll !== 'true' || (!rest && parseNumericInput(input.value) > range);
  const wheel = rest ? wheelMarkup('Minuten') + wheelMarkup('Seconden') : wheelMarkup(title);
  dialog.innerHTML = `<div class="grabber"></div>
    <div class="modal-header"><button type="button">Annuleer</button><h2>${safeText(title)}</h2><button type="submit" form="number-draft">Gereed</button></div>
    <form id="number-draft">
      ${weight === 'true' ? renderWeightWheels(input.value) : `
        ${scroll === 'true' ? `<div class="precision">
          <button type="button" data-mode="scroll">Scrollen</button>
          <button type="button" data-mode="type">Typen</button></div>
          <div class="number-wheels">${wheel}</div>` : ''}
        <div class="number-typing">
          <input type="text" aria-label="${escapeAttr(title)}" inputmode="${input.inputMode}" value="${escapeAttr(input.value)}" />
          <div class="step-actions">
            <button type="button" data-shift="-1">− ${step.replace('.',',')}</button>
            <button type="button" data-shift="1">+ ${step.replace('.',',')}</button>
          </div>
        </div>`}
      <p class="meta-text" role="status"></p>
      ${effort ? '<button type="button" data-clear>Niet ingevuld</button>' : ''}
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const draft = form.querySelector('input');
  const done = dialog.querySelector('[type="submit"]');
  const modes = form.querySelectorAll('[data-mode]');
  const wheels = form.querySelector('.number-wheels');
  const close = () => {
    if (!dialog.open || dialog.inert) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !dialog.animate) {
      dialog.close();
      return;
    }
    dialog.inert = true;
    const exit = dialog.animate({ transform:[dialog.style.transform || 'none','translateY(100%)'] },
      {duration:210,easing:'ease-in',fill:'forwards'});
    exit.onfinish = () => dialog.close();
  };
  dialog.oncancel = event => { event.preventDefault(); close(); };
  dialog.querySelector('button').onclick = close;
  dialog.onclose = () => { dialog.remove(); if (input.isConnected) input.focus({preventScroll:true}); };
  dialog.showModal();
  wireSheet(close,dialog);
  function validate() {
    const error = validationError(input,draft.value);
    done.disabled = Boolean(error || (input.required && !draft.value.trim()));
    form.querySelector('p').textContent = error || (rest ? 'Bij 0 start er geen rusttimer.' : effort ? 'Optioneel, van 1 tot 10 in stappen van 0,5.' : '');
    if (modes.length) modes[0].disabled = Boolean(error || (!rest && parseNumericInput(draft.value) > range));
  }
  function update(value) {
    draft.value = String(value).replace('.', ',');
    validate();
  }
  function positionWheels() {
    const value = parseNumericInput(draft.value) || 0;
    const [first, second] = wheels.children;
    if (rest) {
      let minutes = Math.floor(value/60), seconds = value%60;
      const sync = () => {
        second.inert = minutes === 60;
        if (second.inert) seconds = 0;
        update(minutes*60+seconds);
      };
      const positionSeconds = mountWheel(second,n => { seconds = n; sync(); });
      const reset = () => positionSeconds(seconds,59,n => n+' sec');
      mountWheel(first,n => { minutes = n; sync(); reset(); })(minutes,60,n => n+' min');
      second.inert = minutes === 60;
      reset();
    } else if (effort) {
      const label = n => n ? String((n+1)/2).replace('.',',') : 'Niet ingevuld';
      mountWheel(first,n => update(n ? label(n) : ''))(value ? value*2-1 : 0,19,label);
    } else {
      const blank = !draft.value && Number(min) === 0;
      const base = blank ? -1 : Number(min);
      mountWheel(first,n => update(n+base < 0 ? '' : n+base))(draft.value ? value-base : 0, range-base, n => n+base < 0 ? '—' : String(n+base));
    }
  }
  function setMode() {
    form.querySelector('.number-typing').hidden = !typing;
    modes.forEach(button => button.setAttribute('aria-pressed', (button.dataset.mode === 'type') === typing));
    if (wheels) wheels.hidden = typing;
    if (typing) {
      draft.focus();
      draft.select();
    } else {
      // Re-create the scroll surfaces when switching from typed input.
      wheels.innerHTML = wheel;
      positionWheels();
    }
  }
  modes.forEach(button => button.onclick = () => { typing = button.dataset.mode === 'type'; setMode(); });
  form.querySelectorAll('[data-shift]').forEach(button => button.onclick = () => {
    update(steppedValue(draft.value, Number(button.dataset.shift), Number(step), Number(min), Number(max)));
  });
  form.querySelector('[data-clear]')?.addEventListener('click', () => { update(''); setMode(); });
  draft.addEventListener('input',validate);
  form.onsubmit = event => {
    event.preventDefault();
    if (done.disabled) return;
    change(draft.value.trim());
    close();
  };
  if (weight === 'true') wireWeightWheels(form.querySelector('.weight-field'));
  else setMode();
  validate();
}

export function wireNumericFields(root = document) {
  root.querySelectorAll('.numeric-field').forEach(field => {
    const input = field.querySelector('[data-number]');
    const { min, max, step } = input.dataset;
    const controls = field.querySelectorAll('[data-number-step]');
    const validate = () => {
      const n = parseNumericInput(input.value);
      input.setCustomValidity(validationError(input, input.value));
      controls.forEach(button => {
        button.disabled = Number(button.dataset.numberStep) < 0 ? !input.value || n <= Number(min) : n >= Number(max);
      });
    };
    const change = value => {
      input.value = String(value).replace('.', ',');
      input.dispatchEvent(new Event('input', { bubbles:true }));
      input.dispatchEvent(new Event('change', { bubbles:true }));
    };
    input.addEventListener('input', validate);
    input.addEventListener('focus', () => { if (!input.readOnly) input.select(); });
    controls.forEach(button => button.addEventListener('click', () => {
      change(steppedValue(input.value, Number(button.dataset.numberStep), Number(step), Number(min), Number(max)));
    }));
    if (typeof HTMLDialogElement !== 'undefined') {
      input.readOnly = true;
      input.setAttribute('aria-haspopup','dialog');
      input.addEventListener('click', () => openNumberSheet(input, change));
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openNumberSheet(input, change);
      });
    }
    validate();
  });
}

export function wireAsyncForm(form, save, onError) {
  let saving = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    const buttons = Array.from(document.querySelectorAll('button[type="submit"]'))
      .filter((button) => button.form === form);
    buttons.forEach((button) => { button.disabled = true; });
    form.setAttribute('aria-busy', 'true');
    try {
      await save();
    } catch (error) {
      console.warn('Saving failed:', error);
      onError('Opslaan niet gelukt. Je invoer blijft staan. Probeer het opnieuw.');
    } finally {
      saving = false;
      buttons.forEach((button) => { button.disabled = false; });
      form.removeAttribute('aria-busy');
    }
  });
}
