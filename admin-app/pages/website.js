// The public website's settings, with a live preview. Nothing changes for visitors until Publish, which the server checks.
import { $, $$, html, paint, on, admin, ago, dateTime, plural, download } from '../lib.js';
import { icon, seg, state, toast, act, ask } from '../ui.js';
import { data, errors, load } from '../state.js';

const DEFAULTS = { hero: { title: 'Dragomir', showSubtitle: false, subtitle: '' }, banner: { enabled: false, text: '', type: 'info', dismissible: true }, spotify: { enabled: false, clientId: '', demoMode: false },
  pages: { clockEnabled: true, vaultEnabled: true, maintenanceMode: false, maintenanceMessage: '' }, socials: { discord: '', github: '' }, theme: { accentColor: '#7877c6' } };
const NAMES = { 'hero.title': 'Title', 'hero.showSubtitle': 'Subtitle on or off', 'hero.subtitle': 'Subtitle', 'banner.enabled': 'Banner on or off', 'banner.text': 'Banner text', 'banner.type': 'Banner style', 'banner.dismissible': 'Banner closing', 'spotify.enabled': 'Spotify on or off', 'spotify.clientId': 'Spotify Client ID', 'spotify.demoMode': 'Spotify example song',
  'pages.clockEnabled': 'Clock link', 'pages.vaultEnabled': 'Vault link', 'pages.maintenanceMode': 'Maintenance mode', 'pages.maintenanceMessage': 'Maintenance message', 'socials.discord': 'Discord link', 'socials.github': 'GitHub link', 'theme.accentColor': 'Accent colour' };
const COLOURS = [['#7877c6', 'Violet'], ['#1db954', 'Green'], ['#06b6d4', 'Cyan'], ['#f43f5e', 'Crimson'], ['#f59e0b', 'Amber']];

let root, draft = null, base = 0, saved = null, size = 'desktop', frameWatch = null;
const pick = (c) => Object.fromEntries(Object.entries(DEFAULTS).map(([s, fields]) => [s, Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, c?.[s]?.[k] ?? v]))]));
const get = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
const changed = () => (draft && saved ? Object.keys(NAMES).filter((k) => get(draft, k) !== get(saved, k)) : []);
const glow = (hex) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, 0.12)`;
const label = (keys) => { const n = keys.map((k) => NAMES[k] || k); return n.length > 4 ? `${n.slice(0, 4).join(', ')} and ${n.length - 4} more` : n.join(', '); };

const text = (path, title, placeholder, max, type = 'text') => html`<label class="field"><span>${title}</span><input type="${type}" data-f="${path}" maxlength="${max}" placeholder="${placeholder}"></label>`;
const toggle = (path, title, about) => html`<div class="setting"><div><h3>${title}</h3><p class="muted">${about}</p></div><input type="checkbox" class="switch" role="switch" data-f="${path}" aria-label="${title}"></div>`;

function adopt(site) { saved = pick(site.config); draft = structuredClone(saved); base = site.config?.updatedAt || 0; }

function fill() {
  $$('[data-f]', root).forEach((el) => { const v = get(draft, el.dataset.f); if (el.type === 'checkbox') el.checked = !!v; else if (el.value !== String(v)) el.value = v; });
  $$('[data-if]', root).forEach((el) => { el.hidden = !get(draft, el.dataset.if); });
  paint($('#wColours', root), html`${COLOURS.map(([c, n]) => html`<button class="swatch" style="--c:${c}" data-colour="${c}" aria-pressed="${draft.theme.accentColor === c}" aria-label="${n}" title="${n}"></button>`)}<label class="row subtle"><input type="color" data-f="theme.accentColor" value="${draft.theme.accentColor}" aria-label="Your own colour">Your own</label>`);
  const keys = changed();
  paint($('#wBar', root), keys.length ? html`<div class="publishbar"><div><strong>${plural(keys.length, 'change')} not published</strong><div class="subtle clip">${label(keys)}</div></div><button id="wDiscard">Discard</button><button class="primary" id="wPublish">Publish</button></div>` : '');
  show();
}

// ---------------------------------------------------------------- the preview: the real page, with the draft put into it

function show() {
  const win = $('#wFrame', root)?.contentWindow;
  if (!win?.SiteSync) return;
  // The site remembers its settings in this browser; the draft must not stay there.
  const KEY = 'dragomir_site_config', kept = localStorage.getItem(KEY);
  win.SiteSync.applyLiveChanges({ ...structuredClone(draft), theme: { accentColor: draft.theme.accentColor, accentGlow: glow(draft.theme.accentColor) } });
  if (kept === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, kept);
}
function fit() {
  const box = $('.frame', root), frame = $('#wFrame', root);
  if (!box || !frame) return;
  const w = size === 'phone' ? 390 : 1280, outer = $('.cardhead', box.parentElement).clientWidth, wide = size === 'phone' ? Math.min(outer, 330) : outer;
  box.style.width = `${wide}px`;
  if (size === 'desktop') box.style.height = `${Math.round(wide * 0.66)}px`; else box.style.height = '';
  const scale = wide / w;
  frame.style.width = `${w}px`; frame.style.height = `${box.clientHeight / scale}px`; frame.style.transform = `scale(${scale})`;
}

async function publish(button, config, done = 'Published to every visitor') {
  await act(button, async () => {
    if (config.pages.maintenanceMode && !saved.pages.maintenanceMode && !await ask({ title: 'Turn on maintenance mode?', danger: true, action: 'Publish', body: 'Everyone who visits the website sees only the maintenance message until you turn it off.' })) return;
    const before = structuredClone(saved);
    let r;
    try { r = await admin('siteSet', { config, base }); } catch (e) {
      if (e.status === 409) { await load('site'); fill(); }
      throw e;
    }
    adopt(r);
    fill();
    if (r.changed.length) toast(done, { undo: () => publish(null, before, 'Put back the way it was') }); else toast('Nothing to publish');
    load('site'); load('log');
  });
}

export default {
  title: 'Website settings',
  dirty: () => changed().length > 0,
  mount(el) {
    root = el;
    el.innerHTML = String(html`<p class="lead">What visitors see on dragomir.vercel.app. Try things freely: nothing changes for them until you publish.</p><div id="wState"></div>
      <div class="website" id="wMain" hidden><div class="stack" style="gap:16px">
        <section class="card stack"><h2>Name and look</h2>${text('hero.title', 'Title', 'Dragomir', 60)}${toggle('hero.showSubtitle', 'Subtitle', 'A line of text under the title')}<div data-if="hero.showSubtitle">${text('hero.subtitle', 'Subtitle text', 'Software developer and designer', 160)}</div><div class="field"><span>Accent colour</span><div class="swatches" id="wColours"></div></div></section>
        <section class="card stack"><h2>Banner</h2>${toggle('banner.enabled', 'Show a banner', 'Appears at the top of the pages, straight away for everyone')}${text('banner.text', 'Banner text', 'New project just released!', 300)}
          <div class="two"><label class="field"><span>Style</span><select data-f="banner.type" style="width:100%"><option value="info">Info (blue)</option><option value="success">Success (green)</option><option value="warning">Warning (amber)</option><option value="accent">Accent (violet)</option></select></label>
          <div class="field"><span>Closing</span><label class="row" style="min-height:36px"><input type="checkbox" class="check" data-f="banner.dismissible"> Visitors can close it</label></div></div></section>
        <section class="card"><h2 style="margin-bottom:14px">Pages</h2>${toggle('pages.clockEnabled', 'Clock link', 'The button to the clock at the bottom of the page')}${toggle('pages.vaultEnabled', 'Vault link', 'The button to the vault at the bottom of the page')}${toggle('pages.maintenanceMode', 'Maintenance mode', 'Hides the website behind a message')}<div data-if="pages.maintenanceMode">${text('pages.maintenanceMessage', 'Maintenance message', 'We\'ll be back soon', 300)}</div></section>
        <section class="card stack"><h2>Spotify</h2>${toggle('spotify.enabled', 'Show what\'s playing', 'The song you\'re listening to, under your name')}${toggle('spotify.demoMode', 'Example song', 'Shown while nothing is playing')}${text('spotify.clientId', 'Spotify Client ID', 'From the Spotify developer dashboard', 64)}</section>
        <section class="card stack"><h2>Social links</h2><div class="two">${text('socials.discord', 'Discord', 'https://discord.gg/yourserver', 300, 'url')}${text('socials.github', 'GitHub', 'https://github.com/yourname', 300, 'url')}</div></section>
        <section class="card"><div class="cardhead"><div><h2>Earlier versions</h2><p class="muted">The last 20 times something was published.</p></div><div class="row"><button class="small" id="wSave">${icon('save')}Save as file</button><button class="small" id="wOpen">${icon('open')}Open file</button><input type="file" id="wFile" accept=".json,application/json" hidden></div></div><div id="wHistory"></div></section>
        <div id="wBar"></div></div>
      <aside class="card sitepreview"><div class="cardhead"><h2>Preview</h2><div id="wSize"></div></div><div class="frame"><iframe id="wFrame" src="/" title="Preview of the website"></iframe></div></aside></div>`);
    // The bar has to stay in view while the long column scrolls.
    const bar = $('#wBar', el); el.append(bar);
    el.addEventListener('input', (e) => { const p = e.target.dataset?.f; if (!p || !draft) return; const [s, k] = p.split('.'); draft[s][k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; fill(); });
    on(el, 'click', '[data-colour]', (b) => { draft.theme.accentColor = b.dataset.colour; fill(); });
    on(el, 'click', '[data-size]', (b) => { size = b.dataset.size; this.sizes(); });
    on(el, 'click', '#wPublish', (b) => publish(b, draft));
    on(el, 'click', '#wDiscard', () => { const kept = draft; draft = structuredClone(saved); fill(); toast('Changes discarded', { undo: () => { draft = kept; if (root.isConnected) fill(); } }); });
    on(el, 'click', '[data-version]', (b) => { const h = data.site.history.find((x) => x.key === b.dataset.version); draft = pick(h.config); fill(); toast('Loaded into the form. Publish to use it.'); });
    $('#wSave', el).onclick = () => { download('site-config.json', `${JSON.stringify({ ...(data.site.config || {}), ...Object.fromEntries(Object.entries(draft).map(([s, v]) => [s, { ...(data.site.config?.[s] || {}), ...v }])) }, null, 2)}\n`, 'application/json'); toast('Saved site-config.json'); };
    $('#wOpen', el).onclick = () => $('#wFile', el).click();
    $('#wFile', el).addEventListener('change', async (e) => {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      try { const c = JSON.parse(await file.text()); if (!c || typeof c !== 'object' || !Object.keys(DEFAULTS).some((k) => c[k])) throw new Error(); const next = pick(c); if (!/^#[0-9a-f]{6}$/i.test(next.theme.accentColor)) next.theme.accentColor = saved.theme.accentColor; draft = next; fill(); toast('Loaded into the form. Publish to use it.'); } catch { toast('That isn\'t a website settings file', { bad: true }); }
    });
    $('#wFrame', el).addEventListener('load', () => {
      const win = $('#wFrame', root)?.contentWindow;
      if (!win) return;
      // The page loads the published settings itself; put the draft back after it does. Links do nothing in here.
      win.addEventListener('siteConfigUpdated', () => { if (root.isConnected && draft) show(); });
      win.document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true);
      if (draft) show();
    });
    frameWatch = new ResizeObserver(fit); frameWatch.observe($('.sitepreview', el));
    this.sizes();
  },
  leave() { frameWatch?.disconnect(); },
  sizes() { paint($('#wSize', root), seg('size', [['desktop', 'Desktop'], ['phone', 'Phone']], size, 'Preview size')); fit(); },
  update(what) {
    if (!['*', 'site'].includes(what)) return;
    paint($('#wState', root), data.site ? '' : html`<div class="card">${state(null, errors.site, 'site')}</div>`);
    $('#wMain', root).hidden = !data.site;
    if (!data.site) return;
    const now = data.site.config?.updatedAt || 0;
    if (!draft || (now !== base && !changed().length)) adopt(data.site);
    else if (now !== base) {
      // Published somewhere else while editing here: keep what was typed, on top of the new version.
      const mine = changed().map((k) => [k, get(draft, k)]);
      adopt(data.site);
      for (const [k, v] of mine) { const [s, f] = k.split('.'); draft[s][f] = v; }
      toast('The settings were changed somewhere else. Your changes are kept on top of the newest version.');
    }
    fit();
    fill();
    paint($('#wHistory', root), data.site.history.length ? data.site.history.slice(0, 20).map((h) => html`<div class="line"><div style="min-width:0"><span title="${dateTime(h.at)}">Before ${ago(h.at)}</span><div class="subtle clip">Changed after it: ${label(h.changed)}</div></div><button class="small" data-version="${h.key}">Load</button></div>`)
      : html`<p class="muted">None yet. ${data.site.config?.updatedAt ? `Last published ${ago(data.site.config.updatedAt)}.` : ''}</p>`);
  }
};
