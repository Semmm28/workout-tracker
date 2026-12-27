import { escapeAttr } from '../utils.js';

const row = 34;
const key = 'workout.weightWheelHundredths';

export function weightParts(text, step) {
  const value = String(text ?? '').trim().replace(',', '.');
  const valid = value !== '' && Number(value) >= 0 && Number(value) <= 2000;
  const kilos = valid ? Math.floor(Number(value)) : -1;
  const fraction = valid ? (value.split('.')[1] || '').padEnd(2, '0') : '00';
  const interval = step === 10 ? 10 : 5;
  const fractions = Array.from({ length: 100 / interval }, (_, i) => String(i * interval).padStart(2, '0'));
  if (!fractions.includes(fraction)) fractions.push(fraction);
  return { kilos, fraction, fractions: fractions.sort() };
}

export function weightText(kilos, fraction) {
  if (kilos < 0) return '';
  return kilos === 2000 || fraction === '00' ? String(kilos) : kilos + ',' + fraction;
}

export function wheelMarkup(label) {
  return `<div class="wheel" role="spinbutton" tabindex="0" aria-label="${escapeAttr(label)}">
    <div class="wheel-range" aria-hidden="true"></div>
  </div>`;
}

// Recycle only the visible rows. The scrolling surface still has the full range
// so touch momentum and trackpads use the browser's own scrolling physics.
export function mountWheel(wheel, onSelect) {
  const range = wheel.firstElementChild;
  const cells = Array.from({ length: 7 }, () => range.appendChild(document.createElement('span')));
  let last, label, index, timer;
  function paint() {
    if (!wheel.isConnected || !wheel.clientHeight) return;
    const offset = wheel.scrollTop / row;
    const center = Math.min(last, Math.max(0, Math.round(offset)));
    cells.forEach((cell, i) => {
      const n = center + i - 3;
      cell.hidden = n < 0 || n > last;
      if (cell.hidden) return;
      const distance = Math.abs(n - offset);
      cell.style.transform = `translateY(${n * row}px) scaleY(${Math.max(.5, 1-distance*.11)})`;
      cell.style.opacity = String(Math.max(.12, 1 - distance * .35));
      cell.textContent = label(n);
    });
    wheel.setAttribute('aria-valuenow', center);
    wheel.setAttribute('aria-valuetext', label(center));
    if (index !== center) {
      index = center;
      onSelect(index);
    }
  }
  function choose(n) {
    if (wheel.inert || !wheel.isConnected) return;
    wheel.scrollTop = Math.min(last, Math.max(0, n)) * row;
    paint();
  }
  wheel.addEventListener('scroll', () => {
    paint();
    clearTimeout(timer);
    timer = setTimeout(() => choose(index), 100);
  }, { passive: true });
  wheel.addEventListener('click', event => {
    const delta = event.clientY - wheel.getBoundingClientRect().top - wheel.clientHeight / 2;
    choose(index + Math.round(delta / row));
  });
  wheel.addEventListener('keydown', event => {
    const keys = { ArrowUp:index+1, ArrowDown:index-1, PageUp:index+10, PageDown:index-10, Home:0, End:last };
    if (!Object.hasOwn(keys,event.key)) return;
    event.preventDefault();
    choose(keys[event.key]);
  });
  return (selected, maxIndex, format = String) => {
    last = maxIndex;
    label = format;
    index = selected;
    wheel.setAttribute('aria-valuemin', 0);
    wheel.setAttribute('aria-valuemax', last);
    range.style.height = `calc(100% + ${last * row}px)`;
    wheel.scrollTop = selected * row;
    paint();
  };
}

export function renderWeightWheels(value = '') {
  return `<div class="weight-field">
    <div class="weight-line">
      <input id="set-weight" name="weight" type="text" inputmode="decimal" autocomplete="off" required
        aria-label="Gewicht in kilogram" placeholder="Gewicht" value="${escapeAttr(String(value).replace('.', ','))}" />
      <span class="meta-text">kg</span>
      <div class="precision" role="group" aria-label="Stapgrootte in kilogram">
        <button type="button" data-precision="10">0,1</button>
        <button type="button" data-precision="5">0,05</button>
      </div>
    </div>
    <div class="weight-wheels">${wheelMarkup('Hele kilo’s')}<b>,</b>${wheelMarkup('Decimalen in kilogram')}</div>
  </div>`;
}

export function wireWeightWheels(field) {
  const input = field.querySelector('input');
  const [whole, decimal] = field.querySelectorAll('.wheel');
  let step = 5, writing = false, choices;
  try { if (localStorage.getItem(key) === '10') step = 10; } catch {}
  const parts = () => weightParts(input.value, step);
  function set(kilos, fraction) {
    input.blur();
    input.value = weightText(kilos, fraction);
    writing = true;
    input.dispatchEvent(new Event('input', { bubbles:true }));
    writing = false;
  }
  const positionWhole = mountWheel(whole, n => {
    set(n-1, parts().fraction);
    syncFraction();
  });
  const positionFraction = mountWheel(decimal, n => {
    const { kilos } = parts();
    set(Math.max(0, kilos), choices[n]);
    if (kilos < 0) syncWhole();
  });
  function syncWhole() {
    positionWhole(parts().kilos + 1, 2001, n => n ? String(n-1) : '—');
  }
  function syncFraction() {
    const { kilos, fraction, fractions } = parts();
    choices = fractions;
    decimal.inert = kilos === 2000;
    positionFraction(fractions.indexOf(fraction), fractions.length-1, n => fractions[n]);
    for (const button of field.querySelectorAll('[data-precision]')) {
      button.setAttribute('aria-pressed', Number(button.dataset.precision) === step);
    }
  }
  for (const button of field.querySelectorAll('[data-precision]')) {
    button.addEventListener('click', () => {
      step = Number(button.dataset.precision);
      try { localStorage.setItem(key, step); } catch {}
      syncFraction();
    });
  }
  input.addEventListener('input', () => {
    if (writing) return;
    syncWhole();
    syncFraction();
  });
  syncWhole();
  syncFraction();
}
