// The frame around the pages: signing in, moving between sections, refreshing, search, and keyboard shortcuts.
import { $, $$, html, paint, on, call, session, memory, ago, matches, showPlayer } from './lib.js';
import { icon, toast, avatar, dismissable, empty } from './ui.js';
import { data, status, listen, refresh, load, unreadCount, freshBugs } from './state.js';
import * as player from './player.js';
import * as actions from './actions.js';
import overview from './pages/overview.js';
import players from './pages/players.js';
import activity from './pages/activity.js';
import inbox from './pages/inbox.js';
import announce from './pages/announce.js';
import control from './pages/control.js';
import usage from './pages/usage.js';
import bugs from './pages/bugs.js';
import website from './pages/website.js';
import settings from './pages/settings.js';

// Each page: { title, mount(el), update(what changed), leave?() }
const PAGES = { overview, players, activity, inbox, announce, control, usage, bugs, website, settings };
const GROUPS = [['Monitor', ['overview', 'players', 'activity']], ['Talk to players', ['inbox', 'announce']], ['Client', ['control', 'usage', 'bugs']], ['Website', ['website', 'settings']]];
const DOCK = ['overview', 'players', 'inbox', 'activity'];
const KEYS = { o: 'overview', p: 'players', a: 'activity', i: 'inbox', n: 'announce', c: 'control', m: 'usage', b: 'bugs', w: 'website', s: 'settings' };
const OLD_NAMES = { tools: 'announce' };   // addresses from the earlier admin page
let current = null, timer = null, started = false;

// ---------------------------------------------------------------- moving around

export function go(page) { location.hash = `#${page}`; }

function route() {
  if (!started) return;
  const [place, uuid] = location.hash.slice(1).split('~');
  let [name, arg] = place.split('/');
  name = OLD_NAMES[name] || name;
  if (!PAGES[name]) name = 'overview';
  if (name !== current) {
    if (current && PAGES[current].leave) PAGES[current].leave();
    current = name;
    const el = $('#page').cloneNode(false);   // a fresh element: no old listeners, and the page animation plays
    $('#page').replaceWith(el);
    $('#pageTitle').textContent = PAGES[name].title;
    document.title = `${PAGES[name].title} · Dragomir admin`;
    PAGES[name].mount(el, arg);
    PAGES[name].update('*');
    if (!player.isOpen()) scrollTo(0, 0);
    drawNav();
  }
  if (PAGES[name].open) PAGES[name].open(arg);
  if (/^[0-9a-f]{32}$/.test(uuid || '')) player.open(uuid, name === 'players' ? players.order() : []); else if (player.isOpen()) player.close();
}

const badge = (name) => { const n = name === 'inbox' ? unreadCount() : name === 'bugs' ? freshBugs() : 0; return n ? html`<span class="badge" aria-label="${n} new">${n}</span>` : ''; };
const link = (name, cls = '') => html`<a class="${cls}" href="#${name}"${name === current ? html` aria-current="page"` : ''}>${icon(name)}<span>${PAGES[name].title}</span>${badge(name)}</a>`;
function drawNav() {
  paint($('#nav'), html`${GROUPS.map(([title, names]) => html`<div class="navgroup">${title}</div>${names.map((n) => link(n, 'navlink'))}`)}`);
  const more = !DOCK.includes(current), waiting = freshBugs();
  paint($('#dock'), html`${DOCK.map((n) => link(n))}<button id="moreButton"${more ? html` aria-current="page"` : ''}>${icon('more')}<span>More</span>${waiting ? html`<span class="badge">${waiting}</span>` : ''}</button>`);
}

function showMore() {
  const d = document.createElement('dialog');
  d.className = 'box';
  d.setAttribute('aria-label', 'More sections');
  d.innerHTML = String(html`<div class="spread" style="margin-bottom:10px"><h2>More</h2><button class="icon small" data-close aria-label="Close">${icon('close')}</button></div>
    ${GROUPS.flatMap(([, names]) => names).filter((n) => !DOCK.includes(n)).map((n) => link(n, 'navlink big'))}<div class="side-foot"><button class="navlink big" data-out>${icon('out')}<span>Sign out</span></button></div>`);
  document.body.append(d);
  dismissable(d);
  d.addEventListener('close', () => setTimeout(() => d.remove(), 400));
  on(d, 'click', 'a, [data-close]', () => d.close());
  on(d, 'click', '[data-out]', signOut);
  d.showModal();
}

// ---------------------------------------------------------------- keeping it fresh

export function autoRefresh() {
  clearInterval(timer);
  if (memory.get('dragomir_admin_auto', true)) timer = setInterval(() => { if (!document.hidden && started) refresh(); }, 30000);
}
let slow = 0;
setInterval(() => { if (!started) return; drawUpdated(); if (++slow % 10 === 0 && !document.hidden && memory.get('dragomir_admin_auto', true)) load('stats'); }, 30000);
const drawUpdated = () => { const b = $('#refresh'); b.title = status.updated ? `Refresh (R). Updated ${ago(status.updated)}.` : 'Refresh (R)'; b.setAttribute('aria-label', b.title); b.classList.toggle('busy', status.busy > 0); };

listen((what) => {
  if (!started) return;
  if (what === 'busy') return drawUpdated();
  if (current) PAGES[current].update(what);
  if (['support', 'bugs'].includes(what)) drawNav();
  return undefined;
});

// ---------------------------------------------------------------- theme

const THEMES = { auto: ['auto', 'Theme: same as this device'], light: ['sun', 'Theme: light'], dark: ['moon', 'Theme: dark'] };
export function setTheme(value) { window.adminTheme.set(value); drawTheme(); }
function drawTheme() { const [name, label] = THEMES[window.adminTheme.get()]; paint($('#themeToggle'), icon(name)); $('#themeToggle').title = label; $('#themeToggle').setAttribute('aria-label', label); }

// ---------------------------------------------------------------- search everything (Ctrl K)

const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
let palette = null, chosen = 0, found = [];

const COMMANDS = () => [
  ['Post an announcement', 'announce', () => go('announce')], ['Message everyone online', 'send', () => go('announce')], ['Refresh everything', 'refresh', () => refresh(true)],
  ['Use the light theme', 'sun', () => setTheme('light')], ['Use the dark theme', 'moon', () => setTheme('dark')], ['Match this device\'s theme', 'auto', () => setTheme('auto')],
  ['Export every player (CSV)', 'save', () => actions.exportPlayers(data.players || [])], ['Change the passcode', 'key', () => go('settings')], ['Keyboard shortcuts', 'keyboard', showKeys],
  ['Open the website', 'open', () => window.open('/', '_blank', 'noopener')], ['Sign out', 'out', signOut]
].map(([label, i, run]) => ({ group: 'Actions', label, icon: i, run }));

function search(q) {
  const pages = Object.entries(PAGES).map(([name, p]) => ({ group: 'Go to', label: p.title, icon: name, run: () => go(name) }));
  const people = (data.players || []).filter((p) => q.trim() && matches(q, p.name, p.uuid))
    .sort((a, b) => b.name.toLowerCase().startsWith(q.toLowerCase()) - a.name.toLowerCase().startsWith(q.toLowerCase()) || b.online - a.online || b.lastSeen - a.lastSeen).slice(0, 7)
    .map((p) => ({ group: 'Players', label: p.name, player: p, note: p.online ? 'Online' : ago(p.lastSeen), run: () => showPlayer(p.uuid) }));
  return [...people, ...pages.filter((x) => matches(q, x.label)), ...COMMANDS().filter((x) => matches(q, x.label))];
}

function drawResults() {
  found = search($('input', palette).value);
  chosen = Math.max(0, Math.min(chosen, found.length - 1));
  let group = '';
  paint($('.results', palette), found.length ? html`${found.map((r, i) => { const head = r.group !== group; group = r.group; return html`${head && html`<div class="navgroup" role="presentation">${r.group}</div>`}<div class="result" role="option" id="r${i}" data-r="${i}" aria-selected="${i === chosen}">${r.player ? avatar(r.player.name, r.player.uuid, 32, r.player.online) : icon(r.icon)}<span>${r.label}</span>${r.note && html`<span class="subtle">${r.note}</span>`}</div>`; })}` : empty('Nothing found', 'Try a player\'s name, a section or an action.', 'search'));
  $('input', palette).setAttribute('aria-activedescendant', found.length ? `r${chosen}` : '');
  $(`#r${chosen}`, palette)?.scrollIntoView({ block: 'nearest' });
}

function openPalette() {
  if (!palette) {
    palette = document.createElement('dialog');
    palette.className = 'palette';
    palette.setAttribute('aria-label', 'Search everything');
    palette.innerHTML = String(html`<label class="search">${icon('search')}<input type="search" placeholder="Search players, sections and actions" aria-label="Search players, sections and actions" role="combobox" aria-expanded="true" aria-controls="results" autocomplete="off" spellcheck="false"></label><div class="results" id="results" role="listbox"></div>`);
    document.body.append(palette);
    dismissable(palette);
    const pick = (i) => { const r = found[i]; if (r) { palette.close(); r.run(); } };
    $('input', palette).addEventListener('input', () => { chosen = 0; drawResults(); });
    palette.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); chosen = (chosen + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(1, found.length); drawResults(); }
      if (e.key === 'Enter') { e.preventDefault(); pick(chosen); }
    });
    on(palette, 'click', '[data-r]', (el) => pick(Number(el.dataset.r)));
    on(palette, 'pointermove', '[data-r]', (el) => { if (chosen !== Number(el.dataset.r)) { chosen = Number(el.dataset.r); $$('[data-r]', palette).forEach((r, i) => r.setAttribute('aria-selected', i === chosen)); } });
  }
  if (palette.open) return palette.close();
  $('input', palette).value = '';
  chosen = 0;
  palette.showModal();
  drawResults();
  return undefined;
}

// ---------------------------------------------------------------- keyboard

function showKeys() {
  const d = document.createElement('dialog');
  d.className = 'box';
  d.setAttribute('aria-label', 'Keyboard shortcuts');
  const row = (label, ...keys) => html`<div class="line"><span>${label}</span><span class="row" style="gap:4px">${keys.map((k) => html`<kbd>${k}</kbd>`)}</span></div>`;
  d.innerHTML = String(html`<div class="spread" style="margin-bottom:8px"><h2>Keyboard shortcuts</h2><button class="icon small" aria-label="Close">${icon('close')}</button></div><div style="overflow:auto;max-height:65dvh">
    ${row('Search everything', mac ? '⌘' : 'Ctrl', 'K')}${row('Search on this page', '/')}${row('Refresh', 'R')}${row('Next / previous player', 'J', 'K')}${Object.entries(KEYS).map(([k, n]) => row(PAGES[n].title, 'G', k.toUpperCase()))}${row('This list', '?')}</div>`);
  document.body.append(d);
  dismissable(d);
  d.addEventListener('close', () => setTimeout(() => d.remove(), 400));
  $('button', d).onclick = () => d.close();
  d.showModal();
}

let gAt = 0;
document.addEventListener('keydown', (e) => {
  if (!started) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!lock?.open) openPalette(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input:not([type=checkbox]), textarea, select') || $('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (Date.now() - gAt < 1200 && KEYS[k]) { gAt = 0; e.preventDefault(); go(KEYS[k]); return; }
  if (k === 'g') gAt = Date.now();
  else if (k === 'r') refresh(true);
  else if (e.key === '?') showKeys();
  else if (k === '/') { const s = $('[data-search]'); e.preventDefault(); if (s) s.focus(); else openPalette(); }
});

// ---------------------------------------------------------------- signing in and out

async function signIn(passcode) {
  const { token } = await call({ action: 'adminLogin', passcode });
  session.token = token;
}

function start() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  started = true;
  current = null;
  drawNav(); drawTheme(); drawUpdated();
  route();
  refresh(true);
  autoRefresh();
}

function signOut() {
  if (PAGES.website.dirty() && !confirm('You have website changes that aren\'t published. Sign out anyway?')) return;
  session.token = null;
  started = false;
  history.replaceState(null, '', location.pathname);
  location.reload();   // clears everything that was loaded
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = $('#loginButton'), box = $('#passcode');
  button.disabled = true; button.textContent = 'Checking…'; $('#loginError').textContent = '';
  try { await signIn(box.value); box.value = ''; start(); } catch (err) {
    $('#loginError').textContent = err.message;
    const card = $('.login-card'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    box.select(); box.focus();
  } finally { button.disabled = false; button.textContent = 'Sign in'; }
});

// The session ended while working: ask for the passcode on top of the page, then carry on where it was.
let lock = null, renewing = null;
session.renew = () => {
  renewing ??= new Promise((resolve) => {
    if (!started) { resolve(false); return; }
    lock = document.createElement('dialog');
    lock.className = 'box';
    lock.innerHTML = String(html`<form><h2>Your session ended</h2><p class="muted" style="margin-top:4px">Enter the passcode to carry on. Nothing you typed is lost.</p>
      <div class="stack"><input type="text" name="username" value="admin" autocomplete="username" hidden><input type="password" aria-label="Master passcode" placeholder="Master passcode" autocomplete="current-password" required><p class="error" role="alert"></p></div>
      <div class="actions"><button type="button">Sign out</button><button class="primary">Continue</button></div></form>`);
    document.body.append(lock);
    $('#app').style.filter = 'blur(14px)';
    $$('dialog[open]').forEach((d) => { if (d !== lock) d.style.filter = 'blur(14px)'; });
    const finish = (ok) => { $('#app').style.filter = ''; $$('dialog').forEach((d) => { d.style.filter = ''; }); lock.close(); lock.remove(); lock = null; renewing = null; resolve(ok); };
    lock.addEventListener('cancel', (e) => e.preventDefault());
    $('button[type=button]', lock).onclick = () => { finish(false); session.token = null; started = false; location.reload(); };
    $('form', lock).addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = $('.primary', lock);
      b.disabled = true;
      try { await signIn($('[type=password]', lock).value); finish(true); toast('Signed in again'); } catch (err) { $('.error', lock).textContent = err.message; b.disabled = false; $('[type=password]', lock).select(); }
    });
    lock.showModal();
    $('[type=password]', lock).focus();
  });
  return renewing;
};

// ---------------------------------------------------------------- wiring

paint($('#viewSite'), html`${icon('open')}<span>View website</span>`);
paint($('#signOut'), html`${icon('out')}<span>Sign out</span>`);
paint($('#openPalette'), html`${icon('search')}<span>Search</span><kbd>${mac ? '⌘ K' : 'Ctrl K'}</kbd>`);
paint($('#refresh'), icon('refresh'));
$('#signOut').onclick = signOut;
$('#openPalette').onclick = openPalette;
$('#refresh').onclick = () => refresh(true);
$('#themeToggle').onclick = () => { const order = ['auto', 'light', 'dark']; setTheme(order[(order.indexOf(window.adminTheme.get()) + 1) % 3]); toast($('#themeToggle').title); };
on(document, 'click', '#moreButton', showMore);
on(document, 'click', '[data-player]', (el, e) => { if (!e.target.closest('[data-noopen]')) showPlayer(el.dataset.player); });
on(document, 'click', '[data-go]', (el) => go(el.dataset.go));
on(document, 'click', '[data-retry]', (el) => load(el.dataset.retry));
on(document, 'click', '[data-delmsg]', (el) => player.deleteMessage(el.dataset.delmsg));
addEventListener('hashchange', route);
addEventListener('scroll', () => $('#topbar').classList.toggle('stuck', scrollY > 8), { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && started && Date.now() - status.updated > 30000 && memory.get('dragomir_admin_auto', true)) refresh(); });
addEventListener('beforeunload', (e) => { if (started && PAGES.website.dirty()) e.preventDefault(); });
player.setup(() => { if (location.hash.includes('~')) history.replaceState(null, '', location.hash.split('~')[0]); });

if (session.token && session.expires > Date.now()) start();
else { session.token = null; $('#login').hidden = false; $('#passcode').focus(); }
