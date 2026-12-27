export const ACTION_WIDTH = 176;
export const CHART_SERIES_MODE_KEY = 'workout-tracker.chartSeriesMode';

export const CHART_SERIES_OPTIONS = {
  e1rmMax: 'Hoogste e1RM per dag',
  volumeMax: 'Hoogste volume per dag',
  set1: 'Eerste set · e1RM',
  set2: 'Tweede set · e1RM',
  set3: 'Derde set · e1RM',
};

function symbol(paths) {
  return `<svg class="symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

export const icon = {
  plus: symbol('<path d="M12 3v18M3 12h18"/>'),
  plusCircle: symbol('<circle cx="12" cy="12" r="11" fill="currentColor" stroke="none"/><path stroke="var(--panel)" d="M12 6v12M6 12h12"/>'),
  back: symbol('<path d="m15.5 3-9 9 9 9" stroke-width="2.6"/>'),
  search: symbol('<circle cx="10" cy="10" r="7.5"/><path d="m15.5 15.5 6 6" stroke-width="2.6"/>'),
  close: symbol('<path d="m5 5 14 14M5 19 19 5"/>'),
  chevron: symbol('<path d="m8 4 8 8-8 8" stroke-width="3"/>'),
  up: symbol('<path d="m5 15 7-7 7 7"/>'),
  down: symbol('<path d="m5 9 7 7 7-7"/>'),
  check: symbol('<path d="m4 12 5 5L20 6" stroke-width="2.8"/>'),
  trash: symbol('<path d="M3 6h18M9 5V3h6v2M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'),
  edit: symbol('<path d="m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4"/>'),
  play: symbol('<path fill="currentColor" d="M6 3v18l15-9z"/>'),
  trophy: symbol('<path fill="currentColor" d="M6 3h12v5a6 6 0 1 1-12 0z"/><path d="M6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 2v6m-4 1h8"/>'),
  export: symbol('<path d="M12 15V1m-5 5 5-5 5 5M8 9H4v13h16V9h-4"/>'),
  import: symbol('<path d="M12 1v14m-5-5 5 5 5-5M8 7H4v15h16V7h-4"/>'),
  refresh: symbol('<path d="M21 10a9 9 0 1 0-1 7M21 4v6h-6"/>'),
  workouts: symbol('<rect x="3.5" y="5" width="4" height="14" rx="1.5"/><rect x="16.5" y="5" width="4" height="14" rx="1.5"/><path d="M1 8v8m22-8v8m-15.5-6h9m-9 4h9"/>'),
  recent: symbol('<circle cx="12" cy="12" r="10"/><path d="M12 5v8H7"/>'),
  bodyweight: symbol('<circle cx="12" cy="4.5" r="2.5"/><path d="M5.5 9h13l3 12h-19z"/>'),
  settings: symbol('<circle cx="12" cy="12" r="3.7"/><path d="M10 2h4l.6 2.5 2 .8L19 4l2 2.5-1.2 2 .8 2 2.2.5v3l-2.5.6-.8 2L21 19l-2.5 2-2-1.2-2 .8L14 23h-4l-.6-2.5-2-.8L5 21l-2-2.5 1.2-2-.8-2L1 14v-3l2.5-.6.8-2L3 6l2.5-2 2 1.2 2-.8z"/>'),
};
