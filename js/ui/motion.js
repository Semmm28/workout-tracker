const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const spring = 'cubic-bezier(.19,.88,.29,1.04)';
const ease = 'cubic-bezier(.25,.78,.28,1)';

function animate(node, frames, duration, easing = ease) {
  return node?.animate(frames, { duration, easing });
}

function dismiss(root, old, sheet, reverse) {
  // The outgoing view is only a visual layer. Never leave a second live form,
  // focus target or id in the document during a pop animation.
  old.inert = true;
  old.setAttribute('aria-hidden', 'true');
  old.removeAttribute('id');
  old.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  old.classList.add('outgoing');
  if (reverse) old.classList.add('reverse');
  root.append(old);
  const frames = sheet ? { opacity:[1,0] } : {
    transform: ['translateX(0)', reverse ? 'translateX(100%)' : 'translateX(-26%)'],
    opacity: [1, reverse ? 1 : .55],
  };
  if (sheet) {
    const panel = old.firstElementChild;
    animate(panel, { transform:[panel.style.transform || 'none','translateY(100%)'] }, 255);
  }
  const animation = animate(old, frames, sheet ? 260 : 320);
  animation.onfinish = () => old.remove();
}

const scrollPositions = new Map();
const editors = ['planEdit','planItemEdit','trainingPicker'];

export function beforeTransition(root, routeKey, reverse) {
  root.querySelector('.outgoing')?.remove();
  const old = root.querySelector('.phone-frame');
  const current = old?.dataset.screen;
  const oldScroll = old?.querySelector('.screen-scroll');
  const contentTop = oldScroll?.offsetTop;
  const oldDialog = root.querySelector('.modal-backdrop, .sheet-backdrop');
  const from = root.querySelector('[aria-current="page"]')?.getBoundingClientRect();
  const scroll = oldScroll?.scrollTop || 0;
  if (old) scrollPositions.set(old.dataset.key, scroll);
  return () => {
    const frame = root.querySelector('.phone-frame');
    const next = frame.dataset.screen;
    const scroller = frame.querySelector('.screen-scroll');
    frame.dataset.key = routeKey;
    scroller.scrollTop = scrollPositions.get(routeKey) || 0;
    if (scroller.classList.contains('large-title')) {
      const compact = document.createElement('div');
      compact.className = 'compact-title';
      compact.setAttribute('aria-hidden','true');
      compact.textContent = scroller.querySelector('h1').textContent;
      frame.append(compact);
      const collapse = () => compact.classList.toggle('visible', scroller.scrollTop >= 63);
      scroller.addEventListener('scroll', collapse, {passive:true});
      collapse();
    }
    if (!oldScroll || reduceMotion() || !scroller.animate) return;
    const dialog = root.querySelector('.modal-backdrop, .sheet-backdrop');
    const tab = root.querySelector('[aria-current="page"]');
    const to = tab.getBoundingClientRect();
    const segment = ['brands', 'plans'];
    if (dialog) {
      const log = dialog.querySelector('#set-form, .quick-log-modal');
      animate(dialog, { opacity:[0,1] }, 180);
      animate(dialog.firstElementChild, {
        transform:[log ? 'translateY(55%) scale(.76)' : 'translateY(100%)', 'none'],
        opacity:[log ? .45 : 1, 1],
      }, 360, spring);
      return;
    }
    if (oldDialog) dismiss(root, oldDialog, true);
    if (current === next) return;
    if (from?.width && to.width && from.left !== to.left) {
      tab.style.setProperty('--tab-offset', (from.left - to.left) + 'px');
      tab.classList.add('arriving');
      animate(scroller, { opacity:[.55,1] }, 170);
    } else if (segment.includes(current) && segment.includes(next)) {
      frame.querySelector('.training-segment').classList.add('glide');
      animate(scroller, {opacity:[.4,1]}, 190);
    } else if (editors.includes(next) || editors.includes(current)) {
      const entering = editors.indexOf(next) > editors.indexOf(current);
      animate(scroller, { transform:[entering ? 'translateY(80%)' : 'translateY(5%)','none'], opacity:[.5,1] }, 330, spring);
    } else {
      if (!oldDialog) {
        // Keep the new toolbar fixed. Only the two content lists travel, each
        // starting below its own header (including any open search drawer).
        oldScroll.style.top = contentTop + 'px';
        dismiss(frame, oldScroll, false, reverse);
        oldScroll.scrollTop = scroll;
      }
      animate(scroller, { transform:[reverse ? 'translateX(-26%)' : 'translateX(100%)','none'], opacity:[reverse ? .6 : 1,1] },320);
    }
  };
}

export function wireSheet(close, panel = document.querySelector('.modal, .sheet')) {
  if (!panel) return;
  let start, distance = 0;
  panel.addEventListener('pointerdown', event => {
    if (!event.isPrimary || !event.target.closest('.grabber, .modal-header') || event.target.closest('button')) return;
    panel.setPointerCapture(event.pointerId);
    start = event.clientY;
    distance = 0;
  });
  panel.addEventListener('pointermove', event => {
    if (start == null) return;
    distance = Math.max(0,event.clientY - start);
    if (!reduceMotion()) panel.style.transform = `translateY(${distance}px)`;
  });
  function end(event) {
    if (start == null) return;
    start = null;
    if (event.type === 'pointerup' && distance > 85) close();
    else {
      if (!reduceMotion() && distance) animate(panel, {transform:[panel.style.transform,'none']},230,spring);
      panel.style.transform = '';
    }
  }
  panel.addEventListener('pointerup',end);
  panel.addEventListener('pointercancel',end);
}

export function wireHold(button, confirm) {
  let timer, origin;
  function cancel() {
    clearTimeout(timer);
    origin = null;
    button.classList.remove('holding');
  }
  button.addEventListener('pointerdown',event => {
    if (event.button !== 0 || !event.isPrimary) return;
    button.setPointerCapture(event.pointerId);
    origin = event;
    button.classList.add('holding');
    timer = setTimeout(() => {
      cancel();
      if (button.isConnected) confirm();
    },1100);
  });
  button.addEventListener('pointermove',event => {
    if (origin && Math.hypot(event.clientX-origin.clientX,event.clientY-origin.clientY) > 24) cancel();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture','blur']) button.addEventListener(type,cancel);
  button.oncontextmenu = event => event.preventDefault();
}
