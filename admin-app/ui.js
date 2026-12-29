// The pieces every page shares: icons, avatars, toasts, questions, tooltips.
import { $, $$, html, trusted, on, esc } from './lib.js';

// ---------------------------------------------------------------- icons (24 x 24 strokes)

const ICONS = {
  overview: '<rect x="3.5" y="3.5" width="7" height="8" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="3.5" y="14.5" width="7" height="6" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/>',
  players: '<circle cx="9" cy="8" r="3.6"/><path d="M2.8 19.6c.5-3.6 3-5.6 6.2-5.6s5.7 2 6.2 5.6M15.5 4.8a3.5 3.5 0 0 1 0 6.6M17.6 14.4c2 .7 3.3 2.4 3.7 5"/>',
  activity: '<path d="M3 12h4l3-8 4.5 16 2.8-8H21"/>',
  inbox: '<path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.5A8 8 0 1 1 20.5 11.5z"/>',
  announce: '<path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H8l8 4.5V4L8 8.5H5.5A1.5 1.5 0 0 0 4 10zM19.5 9.5a4 4 0 0 1 0 5M8 15.5l1 4.5"/>',
  control: '<path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9"/><circle cx="15.2" cy="7" r="2.3"/><circle cx="8.8" cy="17" r="2.3"/>',
  usage: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>',
  bugs: '<path d="M8 8a4 4 0 0 1 8 0M7.5 8h9v6a4.5 4.5 0 0 1-9 0zM12 11v7M3.5 13h4M16.5 13h4M4.5 7l3 2.5M19.5 7l-3 2.5M5 19.5l3-2.5M19 19.5l-3-2.5"/>',
  website: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', refresh: '<path d="M20 11.5A8 8 0 1 0 18 17.3M20.5 5v6h-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>', auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>',
  out: '<path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7M10.5 12H21M17.5 8.5L21 12l-3.5 3.5"/>', open: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', warn: '<path d="M12 4L2.8 19.5h18.4zM12 10v4.5M12 17v.100"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.100"/>',
  prev: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', next: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>', more: '<circle cx="5.5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="18.5" cy="12" r="1" fill="currentColor"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>', send: '<path d="M12 19.5V5M5.5 11L12 4.5l6.5 6.5"/>', table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M3.5 15h17M10 10v9.5"/>',
  gift: '<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7 6.5 7.5 4.8S11 3.5 12 7.5c1-4 4-4.4 4.5-2.7S15 7.5 12 7.5z"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>', mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>', shield: '<path d="M12 3.5l7.5 2.7v5.3c0 4.6-3 7.7-7.5 9-4.5-1.3-7.5-4.4-7.5-9V6.2z"/>', key: '<circle cx="8" cy="15.5" r="4"/><path d="M11 12.5l8.5-8.5M16 7.5l3 3"/>',
  save: '<path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 19.5h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.100M10 10h.100M13.5 10h.100M17 10h.100M8 14h8"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/>', desktop: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V7A2.5 2.5 0 0 0 13 4.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5"/>'
};
export const icon = (name) => trusted(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`);

// ---------------------------------------------------------------- small pieces

export const avatar = (name, uuid = '', size = 34, online = false) => html`<span class="avatar${online ? ' on' : ''}" aria-hidden="true" style="--s:${size}px;--h:${parseInt(String(uuid).slice(0, 6) || '80', 16) % 360}">${String(name || '?').slice(0, 1).toUpperCase()}</span>`;
export const empty = (title, text = '', name = 'info', action = '') => html`<div class="empty">${icon(name)}<strong>${title}</strong>${text && html`<span>${text}</span>`}${action}</div>`;
export const skeleton = (n = 4) => html`<div aria-busy="true" aria-label="Loading">${Array.from({ length: n }, (_, i) => html`<div class="skel" style="width:${[92, 74, 84, 62][i % 4]}%"></div>`)}</div>`;
/** What to show for data that's loading, failed or here. Failing keeps the last good data on screen. */
export const state = (value, error, name, show) => (value !== null && value !== undefined ? show(value)
  : error ? empty('This didn\'t load', error, 'warn', html`<button class="small" data-retry="${name}">Try again</button>`) : skeleton());
export const seg = (name, options, chosen, label) => html`<div class="seg" role="group" aria-label="${label}">${options.map(([v, text, n]) => html`<button type="button" data-${trusted(name)}="${v}" aria-pressed="${String(v) === String(chosen)}">${text}${n !== undefined && html` <span class="n">${n}</span>`}</button>`)}</div>`;
export const search = (id, placeholder, value = '') => html`<label class="search">${icon('search')}<input type="search" id="${id}" placeholder="${placeholder}" aria-label="${placeholder}" value="${value}" autocomplete="off" spellcheck="false" data-search></label>`;
export const bars = (list, total) => { const top = Math.max(1, ...list.map((x) => x.count)); return list.map((x) => html`<div class="barrow"><div class="spread"><span class="clip">${x.label}</span><span class="num muted">${x.count}${total ? html` <span class="subtle">· ${Math.round(x.count / total * 100)}%</span>` : ''}</span></div><div class="bar"><i style="width:${x.count / top * 100}%"></i></div></div>`); };

export const DURATIONS = [[1, '1 hour'], [6, '6 hours'], [24, '1 day'], [72, '3 days'], [168, '1 week'], [720, '30 days'], [0, 'Permanent']];
export const durationName = (h) => (DURATIONS.find(([v]) => v === h) || [h, `${h} h`])[1];

// ---------------------------------------------------------------- toasts, with undo

const box = () => $('#toasts');
function showToasts() {
  // Shown again each time, so it sits above a dialog that opened after it.
  const el = box();
  if (!el.showPopover) { el.style.display = 'grid'; return; }
  if (el.matches(':popover-open')) el.hidePopover();
  if (el.children.length) el.showPopover();
}
const waiting = new Set();

export function toast(text, { undo, bad = false, seconds = undo ? 7 : bad ? 7 : 3.5, done } = {}) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`;
  el.innerHTML = String(html`${icon(bad ? 'warn' : 'check')}<span>${text}</span>${undo && html`<button class="small">Undo</button>`}`);
  const item = { ended: false, end(run) {
    if (item.ended) return;
    item.ended = true; waiting.delete(item); clearTimeout(timer);
    if (run && done) done();
    el.classList.add('out');
    setTimeout(() => { el.remove(); if (!box().children.length && box().matches?.(':popover-open')) box().hidePopover(); }, 220);
  } };
  let timer = setTimeout(() => item.end(true), seconds * 1000);
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => { if (!item.ended) timer = setTimeout(() => item.end(true), 2500); });
  if (undo) $('button', el).onclick = () => { item.end(false); Promise.resolve(undo()).catch((e) => toast(e.message, { bad: true })); };
  waiting.add(item);
  while (box().children.length >= 3) box().firstChild.remove();
  box().append(el);
  showToasts();
  return item;
}
/** For deleting: nothing is sent until the undo time has passed (or the page is closed). */
export const later = (text, commit, undo) => { let gone = false; const once = (o) => { if (!gone) { gone = true; commit(o); } }; const item = toast(text, { undo: () => { gone = true; undo(); }, done: () => once({}) }); item.flush = () => once({ keepalive: true }); return item; };
addEventListener('pagehide', () => { for (const item of waiting) if (item.flush) item.flush(); });

export function progress(text, total) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = String(html`<span>${text}</span><div class="progress"><i style="width:0"></i></div>`);
  box().append(el);
  showToasts();
  return { step(n) { $('i', el).style.width = `${n / total * 100}%`; }, end() { el.remove(); if (!box().children.length && box().matches?.(':popover-open')) box().hidePopover(); } };
}

// ---------------------------------------------------------------- questions

/** Closes a dialog when its backdrop is clicked. */
export function dismissable(dialog) {
  let down = false;
  dialog.addEventListener('pointerdown', (e) => { down = e.target === dialog; });
  dialog.addEventListener('click', (e) => { if (down && e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
}

const fieldHtml = (f) => {
  if (f.type === 'select') return html`<label class="field"><span>${f.label}</span><select name="${f.name}" style="width:100%">${f.options.map(([v, l]) => html`<option value="${v}"${v === f.value ? trusted(' selected') : ''}>${l}</option>`)}</select></label>`;
  if (f.type === 'textarea') return html`<label class="field"><span>${f.label}</span><textarea name="${f.name}" maxlength="${f.max}" placeholder="${f.placeholder || ''}" required></textarea></label>`;
  return html`<label class="field"><span>${f.label}</span><input name="${f.name}" maxlength="${f.max || 200}" placeholder="${f.placeholder || ''}"${f.required ? trusted(' required') : ''}${f.list ? html` list="${f.list}" autocomplete="off"` : ''}></label>`;
};

/** Asks something in a dialog. Answers null when cancelled, otherwise the fields ({} without any). */
export function ask({ title, body = '', fields = [], action = 'OK', danger = false, cancel = 'Cancel' }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'box';
    d.setAttribute('aria-labelledby', 'askTitle');
    d.innerHTML = String(html`<form method="dialog"><h2 id="askTitle">${title}</h2><div class="muted" style="margin-top:5px">${body}</div>
      ${fields.length ? html`<div class="stack">${fields.map(fieldHtml)}</div>` : ''}
      <div class="actions"><button type="button" data-cancel>${cancel}</button><button class="primary${danger ? ' danger' : ''}" value="ok">${action}</button></div></form>`);
    document.body.append(d);
    dismissable(d);
    let answer = null;
    $('form', d).addEventListener('submit', () => { answer = Object.fromEntries(new FormData($('form', d))); });
    $('[data-cancel]', d).onclick = () => d.close();
    d.addEventListener('close', () => { setTimeout(() => d.remove(), 400); resolve(answer); });
    d.showModal();
    // Something that can't be taken back starts on Cancel, so Enter alone never does it.
    ($('input, textarea, select', d) || $(danger ? '[data-cancel]' : '.primary', d)).focus();
  });
}

/** Runs something from a button: shows it's working, stops double clicks, and says what went wrong. */
export async function act(button, fn) {
  if (button?.disabled) return undefined;
  if (button) button.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message, { bad: true }); return undefined; } finally { if (button?.isConnected) button.disabled = false; }
}

// ---------------------------------------------------------------- tooltips for charts

export function tip(x, y, value, label) {
  const el = $('#tip');
  if (value === undefined) { if (el.matches?.(':popover-open')) el.hidePopover(); return; }
  el.replaceChildren(Object.assign(document.createElement('b'), { textContent: value }), Object.assign(document.createElement('span'), { textContent: label }));
  if (el.showPopover && !el.matches(':popover-open')) el.showPopover();
  const r = el.getBoundingClientRect();
  el.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2))}px`;
  el.style.top = `${y - r.height - 14 < 8 ? y + 18 : y - r.height - 14}px`;
}

/** On a narrow screen the tab you pick slides fully into view (the row may have been drawn again by then). */
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.seg button');
  if (!b) return;
  const a = [...b.attributes].find((x) => x.name.startsWith('data-')), box = b.closest('dialog') || document;
  if (a) setTimeout(() => $(`.seg [${a.name}="${CSS.escape(a.value)}"]`, box)?.scrollIntoView({ inline: 'center', block: 'nearest' }), 0);
}, true);   // before the click draws the row again

/** Counters under text boxes: <textarea data-count="id">. */
on(document, 'input', '[data-count]', (el) => { const c = document.getElementById(el.dataset.count); if (c) c.textContent = `${el.value.length} / ${el.maxLength}`; });
export { esc, $$ };
