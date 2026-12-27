import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = (await readFile(new URL('../styles.css', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');

function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'm'))?.[1] || '';
}

test('app shell fills the standalone viewport without page scrolling', () => {
  const shell = rule('.app-shell');
  assert.match(shell, /position:\s*fixed/);
  assert.match(shell, /inset:\s*0/);
  assert.match(shell, /overflow:\s*hidden/);
  assert.match(shell, /background-color:\s*var\(--page-bottom\)/);
  assert.match(rule('html,\nbody'), /background-color:\s*var\(--page-bottom\)/);
});

test('workout content keeps gutters and clears the last tab', () => {
  assert.match(rule('.phone-frame'), /width:\s*100%/);
  assert.match(rule('.screen-scroll'), /padding:\s*36px\s+var\(--gutter\)\s+var\(--nav-scroll-clearance\)/);
});

test('content scrolls behind the pinned foreground navigation', () => {
  const app = rule('.app');
  const scroll = rule('.screen-scroll');
  const navigation = rule('.bottom-nav-shell');
  const bar = rule('.bottom-nav');

  assert.match(app, /padding:\s*var\(--safe-top\) var\(--safe-right\) 0 var\(--safe-left\)/);
  assert.match(navigation, /position:\s*fixed/);
  assert.match(navigation, /bottom:\s*var\(--nav-bottom-gap\)/);
  assert.match(navigation, /padding-bottom:\s*0/);
  assert.match(navigation, /z-index:\s*20/);
  assert.match(navigation, /pointer-events:\s*none/);
  assert.match(bar, /pointer-events:\s*auto/);
  assert.match(bar, /backdrop-filter:\s*saturate\(150%\)\s+blur\(22px\)/);
  assert.match(scroll, /overflow-y:\s*auto/);
  assert.match(scroll, /scroll-padding-bottom:\s*var\(--nav-scroll-clearance\)/);
});

test('foreground navigation keeps a compact safe-area-aware bottom gap', () => {
  const root = rule(':root');

  assert.match(root, /--nav-bottom-gap:\s*clamp\(8px,\s*calc\(var\(--safe-bottom\)\s*-\s*24px\),\s*14px\)/);
  assert.match(root, /--nav-scroll-clearance:\s*calc\(90px\s*\+\s*var\(--nav-bottom-gap\)\)/);
});

test('navigation buttons center each icon and label as one group', () => {
  const tab = rule('.tab-button');

  assert.match(tab, /display:\s*flex/);
  assert.match(tab, /flex-direction:\s*column/);
  assert.match(tab, /align-items:\s*center/);
  assert.match(tab, /justify-content:\s*center/);
  assert.match(tab, /padding:\s*3px\s+1px/);
  assert.doesNotMatch(tab, /justify-content:\s*flex-end/);
});

test('overlays remain above the foreground navigation', () => {
  assert.match(
    css,
    /\.modal-backdrop,\s*\.sheet-backdrop,\s*\.toast-layer\s*\{[^}]*z-index:\s*30/s,
  );
});

test('inputs and set fields can shrink for compact screens', () => {
  assert.match(css, /input,\s*textarea,\s*select\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*max-width:\s*100%/s);
  assert.match(rule('.numeric-field'), /min-width:\s*0/);
  assert.match(rule('.weight-line'), /flex-wrap:\s*wrap/);
  assert.match(rule('.date-fields'), /flex-wrap:\s*wrap/);
});

test('iOS date and time controls use the available set form width without changing input types', () => {
  assert.match(
    css,
    /@supports\s*\(-webkit-touch-callout:\s*none\)\s*\{[\s\S]*#set-form input\[type="date"\],\s*#set-form input\[type="time"\]\s*\{[^}]*width:\s*-webkit-fill-available;[^}]*inline-size:\s*-webkit-fill-available;[^}]*min-width:\s*0;[^}]*max-width:\s*100%/s,
  );
  assert.doesNotMatch(
    css,
    /#set-form input\[type="(?:date|time)"\][^}]*appearance:\s*none/s,
  );
});

test('sheet headers keep the title between actions with room for long labels', () => {
  assert.match(rule('.header, .modal-header'), /grid-template-columns: minmax\(max-content, 1fr\) minmax\(0, max-content\) minmax\(max-content, 1fr\)/);
  assert.match(css, /\.modal-header h2\s*\{[^}]*text-overflow: ellipsis/);
  assert.match(rule('button'), /min-height: 44px/);
});

test('set save is a full width capsule with saving and saved states', () => {
  assert.match(rule('.save-set'), /width: 100%/);
  assert.match(rule('.save-set'), /min-height: 48px/);
  assert.match(rule('[aria-busy="true"] .save-set::before'), /scale\(\.9,\.18\)/);
  assert.match(rule('.saved[aria-busy="true"] .save-set::before'), /var\(--green\)/);
});

test('sheets anchor at the bottom of the visible viewport and scroll above the keyboard', () => {
  const backdrop = rule('.toast-layer');
  assert.match(backdrop, /height:\s*var\(--visual-viewport-height\)/);
  assert.match(backdrop, /align-items:\s*flex-end/);
  const body = rule('.modal-body');
  assert.match(body, /min-height:\s*0/);
  assert.match(body, /overflow-y:\s*auto/);
  assert.match(body, /-webkit-overflow-scrolling:\s*touch/);
});

test('set metrics wrap on narrow screens and the swipe track covers its actions', () => {
  assert.match(rule('.set-line'), /flex-wrap: wrap/);
  assert.match(rule('.swipe-track'), /position: relative/);
  assert.match(rule('.swipe-track'), /background: var\(--panel\)/);
});

test('spring effects respect reduced motion', async () => {
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*animation: none[\s\S]*transition: none/);
  const motion = await readFile(new URL('../js/ui/motion.js', import.meta.url), 'utf8');
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /reduceMotion\(\).*return/);
});
