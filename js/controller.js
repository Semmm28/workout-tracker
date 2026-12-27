import { createTrainingController } from './training-controller.js';
import { CHART_SERIES_OPTIONS, icon } from './constants.js';
import { buildExportPayload, importDataFile } from './data-transfer.js';
import { loadState } from './data.js';
import { deleteById, saveRecord } from './database.js';
import {
  deleteBrandCascade,
  deleteMachineCascade,
  getMachineCascade,
  reorderItems,
  restoreSnapshot,
  saveBodyweight,
  saveBrand,
  saveMachine,
  saveSet,
} from './repository.js';
import { state } from './state.js';
import { renderEquipmentList } from './screens/workouts.js';
import { toggleRecentDay } from './screens/recent-activity.js';
import { wireWeightWheels } from './ui/wheels.js';
import { wireSheet, wireHold } from './ui/motion.js';
import { renderToast } from './ui/components.js';
import { parseNumericInput, wireAsyncForm, wireNumericFields } from './ui/forms.js';
import { wireSwipeRows } from './ui/gestures.js';
import {
  displayWeight,
  estimateE1rm,
  formatDateKey,
  normalizeOptionalRpe,
  parseBodyweightDate,
  parseDateTime,
  persistChartSeriesMode,
  todayInputValue,
} from './utils.js';

export function createController({ render, navigate, goBack, refreshApp, switchTab }) {
  let toastTimer = null;
  const training = createTrainingController({render,navigate,showToast});

  function openBrandModal(mode, data = null) {
    state.modal = { type: 'brand', mode, data };
    render();
  }

  function openMachineModal(mode, data = null) {
    state.modal = { type: 'machine', mode, data };
    render();
  }

  function openSetModal(mode, data = null, machineId = state.route.machineId) {
    const picker = state.modal?.type === 'set-picker' ? state.modal : null;
    if (mode === 'create') {
      const previous = state.lastSets.get(machineId);
      data = previous ? { weight:previous.weight, reps:previous.reps } : null;
    }
    state.modal = { type:'set', mode, data, machineId, picker };
    render();
  }

  function openQuickLog() {
    if (state.route.screen === 'machineDetail' && findMachine(state.route.machineId)) {
      return openSetModal('create');
    }
    state.modal = { type:'set-picker', search:'' };
    render();
  }

  function closeModal() {
    if (document.querySelector('.modal [aria-busy="true"]')) return;
    state.modal = state.modal?.picker || null;
    render();
  }

  function openConfirmSheet(config) {
    state.confirmSheet = config;
    render();
  }

  function closeConfirmSheet() {
    state.confirmSheet = null;
    render();
  }

  function showToast(message, undo) {
    clearTimeout(toastTimer);
    state.toast = { message, undo };
    document.querySelector('[data-toast-region]').innerHTML = renderToast();
    toastTimer = setTimeout(() => {
      state.toast = null;
      document.querySelector('[data-toast-region]').innerHTML = '';
    }, 4500);
  }

  function closeToast() {
    clearTimeout(toastTimer);
    state.toast = null;
    document.querySelector('[data-toast-region]').innerHTML = '';
    render();
  }

  function downloadJson(filename, payload) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function exportAllData() {
    downloadJson(`workout-tracker-export-${todayInputValue()}.json`, buildExportPayload());
    showToast('Gegevens geëxporteerd');
  }

  function filterEquipment(input) {
    const key = state.route.screen;
    state.search[key] = input.value;
    document.querySelector('[data-action^="toggle-"][data-action$="-reorder"]').disabled = Boolean(input.value);
    const list = document.getElementById('equipment-list');
    list.innerHTML = renderEquipmentList();
    list.scrollTop = 0;
    wireSwipeRows();
  }

  function toggleSearch(button) {
    const key = state.route.screen;
    const input = document.querySelector('.search-drawer input');
    const open = input.closest('.search-drawer').inert;
    state.searchOpen[key] = open;
    input.closest('.search-drawer').inert = !open;
    button.setAttribute('aria-expanded', open);
    button.setAttribute('aria-label', open ? 'Sluit zoeken' : input.placeholder);
    button.innerHTML = open ? icon.close : icon.search;
    if (open) input.focus({preventScroll:true});
    else {
      input.value = '';
      filterEquipment(input);
    }
  }

  function wireInputs() {
    const search = document.querySelector('.search-drawer input');
    search?.addEventListener('input', () => filterEquipment(search));
    search?.addEventListener('keydown', event => {
      if (event.key === 'Enter') search.blur();
      if (event.key === 'Escape') toggleSearch(document.querySelector('[data-action="toggle-search"]'));
    });
    const quick = document.getElementById('quick-search');
    if (quick && state.machines.length) {
      const choices = document.querySelectorAll('.quick-log-machine');
      const filter = () => {
        state.modal.search = quick.value;
        const query = quick.value.trim().toLocaleLowerCase();
        let count = 0;
        choices.forEach(button => {
          const [name,brand] = button.children;
          button.hidden = ![name,brand].some(node => node.textContent.toLocaleLowerCase().includes(query));
          if (!button.hidden) count++;
        });
        document.getElementById('no-matches').hidden = count > 0;
      };
      quick.value = state.modal.search || '';
      quick.addEventListener('input',filter);
      filter();
    }
    const importFileInput = document.getElementById('import-file-input');
    if (importFileInput) {
      importFileInput.addEventListener('change', async (event) => {
        const [file] = Array.from(event.target.files || []);
        if (!file) return;
        try {
          const total = await importDataFile(file);
          render();
          if (!total) showToast('Geen geldige gegevens gevonden');
          else showToast(`${total} vermelding${total === 1 ? '' : 'en'} geïmporteerd`);
        } catch (error) {
          showToast(error.message || 'Import niet voltooid. Controleer of dit een geldig JSON-bestand van Workout Log is.');
        } finally {
          event.target.value = '';
        }
      });
    }
  }

  function wireForms() {
    const form = document.querySelector('.modal form');
    if (form) {
      const weight = form.querySelector('.weight-field');
      if (weight) wireWeightWheels(weight);
      const validate = () => {
        const { name, weight, reps, rpe } = form.elements;
        let valid = name ? Boolean(name.value.trim()) : parseNumericInput(weight.value) > 0;
        if (reps) {
          const kg = parseNumericInput(weight.value), count = parseNumericInput(reps.value);
          valid = Number.isFinite(kg) && Number.isInteger(count);
          const estimate = document.getElementById('estimate');
          estimate.hidden = !valid;
          estimate.querySelector('output').textContent = valid ? displayWeight(estimateE1rm(kg, count)) + ' kg' : '';
          if (rpe.value && normalizeOptionalRpe(parseNumericInput(rpe.value)) === null) valid = false;
        }
        for (const button of form.querySelectorAll('button[type="submit"]')) button.disabled = !valid;
        document.querySelector('.modal-header [type="submit"]').disabled = !valid;
      };
      form.addEventListener('input', validate);
      validate();
    }
    const entityForm = document.getElementById('entity-form');
    if (entityForm) {
      wireAsyncForm(entityForm, async () => {
        const modal = state.modal;
        const form = new FormData(entityForm);
        const name = String(form.get('name') || '').trim();
        if (!name) return;
        if (state.modal.type === 'brand') {
          await saveBrand(name, state.modal.mode === 'edit' ? state.modal.data : null);
        } else {
          const note = String(form.get('note') || '').trim();
          await saveMachine(name, note, state.modal.mode === 'edit' ? state.modal.data : null);
        }
        if (state.modal === modal) { state.modal = null; render(); }
      }, showToast);
    }

    const setForm = document.getElementById('set-form');
    if (setForm) {
      setForm.addEventListener('invalid', (event) => {
        const extra = event.target.closest('details');
        if (extra) extra.open = true;
      }, true);
      wireAsyncForm(setForm, async () => {
        const modal = state.modal;
        const form = new FormData(setForm);
        const weight = parseNumericInput(form.get('weight'));
        const reps = parseNumericInput(form.get('reps'));
        const rawRpe=String(form.get('rpe')||'').trim();
        const rpe = normalizeOptionalRpe(rawRpe?parseNumericInput(rawRpe):'');
        if (!Number.isFinite(weight) || weight<0 || !Number.isInteger(reps) || reps<0) return;
        if (rpe === null) return;
        const payload = {
          machineId: modal.machineId,
          weight,
          reps,
          loggedAt: parseDateTime(
            String(form.get('date') || ''),
            String(form.get('time') || ''),
            state.modal.mode === 'edit' ? state.modal.data.loggedAt : undefined,
          ),
          notes: String(form.get('notes') || '').trim(),
          rpe,
        };
        await saveSet(payload, state.modal.mode === 'edit' ? state.modal.data : null);
        if (state.modal !== modal) return;
        setForm.classList.add('saved');
        setForm.querySelector('.save-set').innerHTML = icon.check + 'Bewaard';
        document.querySelector('.modal-header [type="submit"]').textContent = '✓';
        await new Promise(resolve => setTimeout(resolve, 360));
        if (state.modal === modal) { state.modal = modal.picker; render(); }
      }, showToast);
    }

    const bodyweightForm = document.getElementById('bodyweight-form');
    if (bodyweightForm) {
      wireAsyncForm(bodyweightForm, async () => {
        const form = new FormData(bodyweightForm);
        const weight = parseNumericInput(form.get('weight'));
        const loggedAt = parseBodyweightDate(String(form.get('date') || '').trim());
        if (!Number.isFinite(weight) || weight <= 0 || !formatDateKey(loggedAt)) return;
        await saveBodyweight({ loggedAt, weight: String(weight) });
        state.modal = null;
        render();
      }, showToast);
    }
  }

  async function moveBrand(direction, brandId) {
    const brands = state.brands.slice();
    const index = brands.findIndex((item) => item.id === brandId);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= brands.length) return;
    [brands[index], brands[swapIndex]] = [brands[swapIndex], brands[index]];
    await reorderItems('brands', brands);
    render();
  }

  async function moveMachine(direction, machineId) {
    const brandMachines = state.machines.filter((machine) => machine.brandId === state.route.brandId);
    const index = brandMachines.findIndex((item) => item.id === machineId);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= brandMachines.length) return;
    [brandMachines[index], brandMachines[swapIndex]] = [brandMachines[swapIndex], brandMachines[index]];
    const untouched = state.machines.filter((machine) => machine.brandId !== state.route.brandId);
    await reorderItems('machines', [...untouched, ...brandMachines]);
    render();
  }

  const findBrand = (id) => state.brands.find((item) => item.id === id);
  const findMachine = (id) => state.machines.find((item) => item.id === id);
  const findSet = (id) => state.sets.find((item) => item.id === id);
  const findBodyweight = (id) => state.bodyweights.find((item) => item.id === id);

  async function handleDeleteSet(id) {
    const target = findSet(id);
    if (!target) return;
    await deleteById('sets', id);
    await loadState();
    render();
    showToast('Set verwijderd', async () => {
      await saveRecord('sets', target);
      await loadState();
      closeToast();
    });
  }

  async function handleDeleteBodyweight(id) {
    const target = findBodyweight(id);
    if (!target) return;
    await deleteById('bodyweights', id);
    await loadState();
    render();
    showToast('Meting verwijderd', async () => {
      await saveRecord('bodyweights', target);
      await loadState();
      closeToast();
    });
  }

  function attachEventDelegation() {
    async function handleClick(event) {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      const id = target.dataset.id;
      const brandId = target.dataset.brandId;

      if (action === 'noop') return;
      if (action === 'backdrop-close') {
        if (event.target !== target) return;
        return state.confirmSheet ? closeConfirmSheet() : closeModal();
      }
      if (action === 'dismiss-toast') {
        clearTimeout(toastTimer);
        state.toast = null;
        document.querySelector('[data-toast-region]').innerHTML = '';
        return;
      }
      if (action === 'hold-delete' && event.detail === 0) {
        // Keyboard and assistive activation use a second explicit confirmation.
        state.confirmSheet.hold = false;
        render();
        return;
      }
      if (action === 'toggle-search') return toggleSearch(target);
      if (action === 'show-devices') return navigate({screen:'brands'}, true);
      if (action === 'training-plans') return navigate({screen:'plans'}, true);
      if (action === 'open-measurement') {
        state.modal = {type:'bodyweight', mode:'create'};
        render();
        return;
      }
      if (action.startsWith('training-')) return training.handle(action, target);
      if (action === 'close-modal') return closeModal();
      if (action === 'close-sheet') return closeConfirmSheet();
      if (action === 'undo-toast' && state.toast?.undo) return state.toast.undo();

      if (action === 'go-brands' || action === 'go-machines') return goBack();
      if (action === 'nav-workouts') return switchTab('workouts');
      if (action === 'nav-recent-activity') return switchTab('recent');
      if (action === 'nav-bodyweight') return switchTab('bodyweight');
      if (action === 'nav-settings') return switchTab('settings');
      if (action === 'quick-log-set') return openQuickLog();
      if (action === 'quick-log-machine') {
        const machine = findMachine(id);
        if (!machine) return;
        openSetModal('create', null, machine.id);
        return;
      }
      if (action === 'export-data') return exportAllData();
      if (action === 'trigger-import') return document.getElementById('import-file-input')?.click();
      if (action === 'refresh-app') return refreshApp();
      if (action === 'set-chart-series-mode' && CHART_SERIES_OPTIONS[id]) {
        state.preferences.chartSeriesMode = id;
        persistChartSeriesMode(id);
        render();
        return;
      }

      if (action === 'open-brand-create') return openBrandModal('create');
      if (action === 'open-machine-create') return openMachineModal('create');
      if (action === 'open-set-create') return openSetModal('create');

      if (action === 'open-brand') return navigate({ screen: 'machines', brandId: id, machineId: null });
      if (action === 'open-machine') return navigate({ screen: 'machineDetail', brandId: state.route.brandId, machineId: id });
      if (action === 'open-recent-machine' && brandId) {
        return navigate({ screen: 'machineDetail', brandId, machineId: id, fromRecent: true });
      }

      if (action === 'toggle-brand-reorder') {
        state.reorder.brands = !state.reorder.brands;
        render();
        return;
      }
      if (action === 'toggle-machine-reorder') {
        state.reorder.machines = !state.reorder.machines;
        render();
        return;
      }
      if (action === 'toggle-recent-group') {
        state.recentActivityExpanded[id] = !state.recentActivityExpanded[id];
        toggleRecentDay(target, state.recentActivityExpanded[id]);
        return;
      }

      if (action === 'move-brand-up') return moveBrand('up', id);
      if (action === 'move-brand-down') return moveBrand('down', id);
      if (action === 'move-machine-up') return moveMachine('up', id);
      if (action === 'move-machine-down') return moveMachine('down', id);

      if (action === 'edit-brand') return openBrandModal('edit', findBrand(id));
      if (action === 'edit-machine') return openMachineModal('edit', findMachine(id));
      if (action === 'edit-set') return openSetModal('edit', findSet(id));

      if (action === 'delete-brand') {
        const brand = findBrand(id);
        if (!brand) return;
        const related = getMachineCascade(id);
        return openConfirmSheet({
          title: `${brand.name} verwijderen?`, hold:true,
          message: `Ook de bijbehorende apparaten (${related.machines.length}) en sets (${related.sets.length}) worden verwijderd.`,
          confirm: async () => {
            const snapshot = await deleteBrandCascade(id);
            if (state.route.brandId === id) navigate({ screen: 'brands', brandId: null, machineId: null }, true);
            closeConfirmSheet();
            showToast('Merk verwijderd', async () => {
              await restoreSnapshot(snapshot);
              closeToast();
            });
          },
        });
      }

      if (action === 'delete-machine') {
        const machine = findMachine(id);
        if (!machine) return;
        const relatedSets = state.sets.filter((entry) => entry.machineId === id);
        return openConfirmSheet({
          title: `${machine.name} verwijderen?`, hold:true,
          message: `Ook de bijbehorende sets (${relatedSets.length}) worden verwijderd.`,
          confirm: async () => {
            const snapshot = await deleteMachineCascade(id);
            if (state.route.machineId === id) {
              navigate({ screen: 'machines', brandId: state.route.brandId, machineId: null }, true);
            }
            closeConfirmSheet();
            showToast('Apparaat verwijderd', async () => {
              await restoreSnapshot(snapshot);
              closeToast();
            });
          },
        });
      }

      if (action === 'delete-set') return handleDeleteSet(id);
      if (action === 'delete-bodyweight') return handleDeleteBodyweight(id);
      if (action === 'confirm-sheet' && state.confirmSheet?.confirm) return state.confirmSheet.confirm();
    }
    document.addEventListener('click', (event) => {
      void handleClick(event).catch((error) => {
        console.warn('Action failed:', error);
        showToast('Actie niet voltooid. Probeer het opnieuw.');
      });
    });

    document.addEventListener('change', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      const id = target.dataset.id || target.value;

      if (action === 'set-chart-series-mode' && CHART_SERIES_OPTIONS[id]) {
        state.preferences.chartSeriesMode = id;
        persistChartSeriesMode(id);
        render();
      }
    });
  }

  function wireRenderedUi() {
    wireSheet(goBack);
    const hold = document.querySelector('[data-action="hold-delete"]');
    if (hold) wireHold(hold, () => {
      if (!hold.isConnected || !state.confirmSheet?.hold) return;
      state.confirmSheet.confirm().catch(() => showToast('Verwijderen mislukt. Probeer het opnieuw.'));
    });
    wireNumericFields();
    wireInputs();
    wireForms();
    training.wire();
    wireSwipeRows();
  }

  return {
    attachEventDelegation,
    trainingBack: () => training.handle('training-back', { dataset:{} }),
    showToast,
    wireRenderedUi,
  };
}
