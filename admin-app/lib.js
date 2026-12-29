// Small helpers: safe HTML, formatting, remembered choices, and talking to the server.

// ---------------------------------------------------------------- HTML
// html`...` escapes everything put into it, unless it came out of html`...` itself. Player names, statuses, messages
// and logs are all written by strangers, so nothing goes into the page any other way.

class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const put = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : v === null || v === undefined || v === false || v === true ? '' : esc(v));
// true and false are left out of text, but written out in attributes: aria-pressed="${chosen}".
export const html = (parts, ...values) => new Safe(parts.reduce((out, s, i) => out + s + (i < values.length ? (typeof values[i] === 'boolean' && s.endsWith('="') ? values[i] : put(values[i])) : ''), ''));
export const trusted = (s) => new Safe(s);   // only for constants written in this code (icons)

const painted = new WeakMap();
/** Puts html into an element, but only if it changed, so refreshing doesn't flicker or lose the keyboard's place. */
export function paint(el, content) {
  if (!el) return false;
  const s = put(content);
  if (painted.get(el) === s) return false;
  painted.set(el, s);
  el.innerHTML = s;
  return true;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const on = (root, type, sel, fn) => root.addEventListener(type, (e) => { const el = e.target.closest(sel); if (el && root.contains(el)) fn(el, e); });

// ---------------------------------------------------------------- formatting

export const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const dateF = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const fullF = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const timeF = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const bothF = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const shortDate = (t) => dateF.format(t);
export const fullDate = (t) => fullF.format(t);
export const clock = (t) => timeF.format(t);
export const dateTime = (t) => bothF.format(t);
export const num = (n) => Number(n || 0).toLocaleString();
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export function ago(t) {
  if (!t) return 'never';
  const d = Math.max(0, Date.now() - t);
  if (d < MIN) return 'just now';
  if (d < HOUR) return `${Math.floor(d / MIN)} min ago`;
  if (d < DAY) return `${Math.floor(d / HOUR)} h ago`;
  if (d < 2 * DAY) return 'yesterday';
  if (d < 60 * DAY) return `${Math.floor(d / DAY)} days ago`;
  return fullDate(t);
}
/** "in 5 h" for things that end by themselves. */
export function left(t) {
  const d = Math.max(0, t - Date.now());
  if (d < HOUR) return `${Math.max(1, Math.round(d / MIN))} min`;
  if (d < 2 * DAY) return `${Math.round(d / HOUR)} h`;
  return `${Math.round(d / DAY)} days`;
}
export function played(ms) {
  const h = (ms || 0) / HOUR;
  return h < 1 ? `${Math.round(h * 60)} min` : `${h < 10 ? h.toFixed(1) : num(Math.round(h))} h`;
}
/** "anim_moonlake" -> "Moonlake"; "cape:royal" -> "Royal cape". */
export const cosmetic = (s) => {
  if (!s) return '';
  const [kind, name] = s.includes(':') ? s.split(':') : ['', s];
  const nice = name.replace(/^anim_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return kind && !['accessory'].includes(kind) ? `${nice} ${kind}` : nice;
};
export const compareVersions = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
export const matches = (q, ...fields) => { const s = q.trim().toLowerCase(); return !s || fields.some((f) => String(f ?? '').toLowerCase().includes(s)); };

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** CSV that a spreadsheet can't mistake for a formula: some of these cells were written by players. */
export function csv(columns, rows) {
  const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return [columns.join(','), ...rows.map((r) => r.map(cell).join(','))].join('\r\n');
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Opens a player's sheet over whatever page is open: #inbox/<thread>~<player>. */
export const showPlayer = (uuid) => { location.hash = `${location.hash.split('~')[0] || '#overview'}~${uuid}`; };

// ---------------------------------------------------------------- remembered in this browser

export const memory = {
  get(key, otherwise = null) { try { const v = localStorage.getItem(key); return v === null ? otherwise : JSON.parse(v); } catch { return otherwise; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ } }
};

// ---------------------------------------------------------------- the server

const TOKEN_KEY = 'dragomir_client_admin_token';
export const session = {
  get token() { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return this.kept || null; } },
  set token(value) { this.kept = value; try { if (value) sessionStorage.setItem(TOKEN_KEY, value); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* kept in memory */ } },
  /** When it ends. Only for showing: the server decides. */
  get expires() { try { return JSON.parse(atob(this.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).exp || 0; } catch { return 0; } },
  /** Set by main.js: asks for the passcode again, and answers whether it worked. */
  renew: async () => false
};

export async function call(body, { keepalive = false } = {}) {
  let res;
  try {
    res = await fetch('/api/client', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, token: session.token }), keepalive });
  } catch { throw Object.assign(new Error('Can\'t reach the server. Check your connection.'), { status: 0 }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `The server answered with error ${res.status}`), { status: res.status });
  return data;
}

/** One admin action. If the session ended, asks for the passcode and then carries on where it was. */
export async function admin(op, extra = {}, options = {}) {
  const used = session.token;
  try { return await call({ ...extra, action: 'admin', op }, options); } catch (e) {
    if (e.status !== 401 || options.keepalive) throw e;
    if (session.token !== used || await session.renew()) return call({ ...extra, action: 'admin', op }, options);
    throw e;
  }
}
