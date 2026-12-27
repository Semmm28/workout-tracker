import { createController } from './js/controller.js';
import { loadState } from './js/data.js';
import { openDb } from './js/database.js';
import {
  refreshApp,
  registerServiceWorker,
  setupServiceWorkerAutoRefresh,
  setupVisualViewportTracking,
} from './js/pwa.js';
import { renderAppMarkup, renderLoadingMarkup } from './js/render.js';
import { beforeTransition } from './js/ui/motion.js';
import { activeTab } from './js/ui/components.js';
import { deriveRouteFromHash, routeToHash, navigationDepth, parentRoute, writeRoute } from './js/router.js';
import { state } from './js/state.js';
import { closeSwipeRows } from './js/ui/gestures.js';
import { setupEdgeBackGesture } from './js/ui/edge-back.js';

import { createFocusManager } from './js/ui/focus.js';

const app = document.getElementById('app');
const beforeRender = createFocusManager(app, goBack);

let controller;

function render(reverse = false) {
  if (!state.ready) {
    app.innerHTML = renderLoadingMarkup();
    return;
  }

  const animate = beforeTransition(app, routeToHash(state.route), reverse);
  const restoreFocus = beforeRender();
  app.innerHTML = renderAppMarkup();
  controller.wireRenderedUi();
  restoreFocus();
  animate();
}

const roots = { workouts:'brands', recent:'recentActivity', bodyweight:'bodyweight', settings:'settings' };
const tabs = new Map();
const trainingRoutes = ['planEdit','planItemEdit','trainingPicker','plan','training'];

function switchTab(tab) {
  const current = activeTab(state.route);
  tabs.set(current, state.route);
  const destination = current !== tab ? tabs.get(tab) : null;
  navigate(destination || {screen:roots[tab]}, true);
}

function navigate(route, replace = false, reverse = false) {
  if (route.screen === 'machines' && state.route.brandId !== route.brandId) {
    state.search.machines = '';
    state.searchOpen.machines = false;
    state.reorder.machines = false;
  }
  state.route = route;
  state.menuOpen = false;
  writeRoute(route, replace);
  closeSwipeRows();
  render(reverse);
}

function canGoBack() {
  return state.ready && Boolean(state.confirmSheet || state.modal || state.menuOpen || navigationDepth() || parentRoute(state.route));
}

function goBack() {
  if (document.querySelector('.modal [aria-busy="true"]')) return;
  if (state.confirmSheet) state.confirmSheet = null;
  else if (state.modal) state.modal = state.modal.picker || null;
  else if (state.menuOpen) state.menuOpen = false;
  else {
    if (trainingRoutes.includes(state.route.screen)) return controller.trainingBack();
    const parent = parentRoute(state.route);
    if (parent && navigationDepth() > 0 && history.state.previousHash === routeToHash(parent)) {
      history.back();
      return;
    }
    if (parent) navigate(parent, true, true);
    return;
  }
  closeSwipeRows();
  render();
}

controller = createController({
  render,
  navigate,
  goBack,
  switchTab,
  refreshApp: () => refreshApp(controller.showToast),
});

async function init() {
  controller.attachEventDelegation();
  setupServiceWorkerAutoRefresh(controller.showToast);
  setupVisualViewportTracking();
  setupEdgeBackGesture({ canGoBack, goBack });
  window.addEventListener('popstate', () => {
    state.route = deriveRouteFromHash();
    if (history.state?.fromRecent) state.route.fromRecent = true;
    state.modal = null;
    state.confirmSheet = null;
    state.menuOpen = false;
    closeSwipeRows();
    render(true);
  });

  await openDb();
  await loadState();
  state.route = deriveRouteFromHash();
  if (history.state?.fromRecent) state.route.fromRecent = true;
  state.ready = true;
  writeRoute(state.route, true);
  render();
  registerServiceWorker();
}

init().catch((error) => {
  console.error(error);
  app.innerHTML = `
    <div class="loading-screen">
      <div class="loading-logo">!</div>
      <h1>Openen mislukt</h1>
      <p>Open de app opnieuw. Je gegevens blijven op dit apparaat staan.</p>
    </div>
  `;
});
