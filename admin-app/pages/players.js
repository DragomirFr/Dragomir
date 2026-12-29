// Everyone who has used the client: search, filter, sort, pick several and act on them together.
import { $, html, paint, on, ago, shortDate, played, cosmetic, matches, memory, num } from '../lib.js';
import { avatar, icon, seg, state, empty, search, skeleton } from '../ui.js';
import { data, errors, isNew, isActive, isBehind, versions, find } from '../state.js';
import { tags } from '../player.js';
import * as actions from '../actions.js';

const SHOW = [['all', 'Everyone', () => true], ['online', 'Online', (p) => p.online], ['hidden', 'Appearing offline', (p) => p.online && p.hidden], ['new', 'New this week', isNew], ['active', 'Played in 24 h', isActive],
  ['behind', 'Not on the newest', isBehind], ['banned', 'Banned', (p) => p.banned], ['muted', 'Muted', (p) => p.muted], ['admins', 'Admins', (p) => p.admin]];
const COLUMNS = [['name', 'Player'], ['online', 'Status'], ['server', 'Server'], ['capeStyle', 'Cape'], ['friends', 'Friends'], ['playMs', 'Played'], ['version', 'Version'], ['firstSeen', 'Joined'], ['lastSeen', 'Last seen']];
const TEXT = ['name', 'server', 'capeStyle', 'version'];
const PAGE = 60;
const fresh = () => ({ show: 'all', q: '', version: '', key: 'online', dir: -1 });
let root, f = fresh(), limit = PAGE, lastPicked = null;
const picked = new Set();

function shown() {
  const test = SHOW.find(([k]) => k === f.show)[2];
  return (data.players || []).filter((p) => test(p) && (!f.version || p.version === f.version) && matches(f.q, p.name, p.server, p.status, p.uuid, p.version))
    .sort((a, b) => {
      if (TEXT.includes(f.key)) return f.dir * String(a[f.key] || '').localeCompare(String(b[f.key] || ''), undefined, { numeric: true, sensitivity: 'base' }) || a.name.localeCompare(b.name);
      return f.dir * (Number(a[f.key] || 0) - Number(b[f.key] || 0)) || b.lastSeen - a.lastSeen;
    });
}
const pickedPlayers = () => [...picked].map(find).filter(Boolean);

const row = (p) => html`<tr data-player="${p.uuid}" class="${picked.has(p.uuid) ? 'sel' : ''}">
  <td class="c-check" data-noopen><input type="checkbox" class="check" data-pick="${p.uuid}" aria-label="Select ${p.name}"${picked.has(p.uuid) ? html` checked` : ''}></td>
  <td class="c-name"><span class="who">${avatar(p.name, p.uuid, 34, p.online)}<span style="min-width:0"><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="link clip">${p.name}</button>${tags(p)}${isNew(p) ? html`<span class="tag good">New</span>` : ''}</span><span class="subtle clip phoneonly" style="max-width:100%">${p.online ? p.server || 'In the menus' : p.status || p.version || ''}</span></span></span></td>
  <td><span class="row" style="gap:8px;flex-wrap:nowrap"><span class="dot${p.online ? (p.dnd ? ' busy' : ' on') : ''}"></span>${p.online ? (p.dnd ? 'Do Not Disturb' : 'Online') : 'Offline'}${p.status && html`<span class="tag" title="${p.status}">${p.status.slice(0, 18)}</span>`}</span></td>
  <td><span class="server clip" title="${p.server}">${p.online ? p.server || 'In the menus' : ''}</span></td>
  <td>${p.capeStyle ? cosmetic(p.capeStyle) : ''}</td><td class="n">${p.friends}</td><td class="n c-played">${played(p.playMs)}</td>
  <td class="n">${p.version}${isBehind(p) ? html` <span class="tag warn" title="Not the newest version">Old</span>` : ''}</td><td class="n"><span title="${ago(p.firstSeen)}">${p.firstSeen ? shortDate(p.firstSeen) : ''}</span></td><td class="n c-seen">${p.online ? 'Now' : ago(p.lastSeen)}</td></tr>`;

function save() { memory.set('dragomir_admin_filter', { ...f, q: '' }); }
function choose(uuid, onNow, range) {
  const list = shown().map((p) => p.uuid);
  if (range && lastPicked && list.includes(lastPicked)) { const [a, b] = [list.indexOf(lastPicked), list.indexOf(uuid)].sort((x, y) => x - y); list.slice(a, b + 1).forEach((u) => (onNow ? picked.add(u) : picked.delete(u))); } else if (onNow) picked.add(uuid); else picked.delete(uuid);
  lastPicked = uuid;
}

const page = {
  title: 'Players',
  order: () => shown().map((p) => p.uuid),
  mount(el) {
    root = el;
    f = { ...fresh(), ...memory.get('dragomir_admin_filter', {}), q: '' };
    if (!SHOW.some(([k]) => k === f.show)) f.show = 'all';
    limit = PAGE;
    el.innerHTML = String(html`<div class="toolbar">${search('pq', 'Search by name, server, status, version or UUID')}
        <select id="pVersion" aria-label="Version"></select>
        <select id="pSort" class="phoneonly" aria-label="Sort by">${COLUMNS.map(([k, l]) => html`<option value="${k}">Sort: ${l}</option>`)}</select>
        <button id="pCsv" title="Export these players (CSV)" aria-label="Export">${icon('save')}<span>Export</span></button></div>
      <div class="toolbar" id="pShow"></div>
      <div class="card tablewrap"><div class="tablescroll"><table id="players-table"><thead id="pHead"></thead><tbody id="rows"></tbody></table></div><div class="tablefoot" id="pFoot"></div></div><div id="pBulk"></div>`);
    $('#pq', el).addEventListener('input', (e) => { f.q = e.target.value; limit = PAGE; this.update('players'); });
    $('#pVersion', el).addEventListener('change', (e) => { f.version = e.target.value; limit = PAGE; save(); this.update('players'); });
    $('#pSort', el).addEventListener('change', (e) => { f.key = e.target.value; f.dir = TEXT.includes(f.key) ? 1 : -1; save(); this.update('players'); });
    $('#pCsv', el).onclick = () => actions.exportPlayers(shown());
    on(el, 'click', '[data-filter]', (b) => { f.show = b.dataset.filter; limit = PAGE; save(); this.update('players'); });
    on(el, 'click', '[data-sort]', (b) => { const k = b.dataset.sort; f = { ...f, key: k, dir: f.key === k ? -f.dir : TEXT.includes(k) ? 1 : -1 }; save(); this.update('players'); });
    on(el, 'click', '[data-pick]', (b, e) => { choose(b.dataset.pick, b.checked, e.shiftKey); this.update('players'); });
    on(el, 'click', '#pAll', (b) => { const list = shown(); list.forEach((p) => (b.checked ? picked.add(p.uuid) : picked.delete(p.uuid))); this.update('players'); });
    on(el, 'click', '#pMore', () => { limit += PAGE * 2; this.update('players'); });
    on(el, 'click', '#pReset', () => { f = fresh(); $('#pq', el).value = ''; save(); this.update('players'); });
    on(el, 'click', '[data-bulk]', async (b) => {
      const what = b.dataset.bulk;
      if (what === 'clear') { picked.clear(); return this.update('players'); }
      if (what === 'csv') return actions.exportPlayers(pickedPlayers());
      return { message: actions.message, popup: actions.popup, give: actions.give, mute: actions.mute, unmute: actions.unmute, ban: actions.ban, unban: actions.unban, resync: actions.resync }[what](pickedPlayers());
    });
  },
  leave() { picked.clear(); },
  update(what) {
    if (!['*', 'players', 'latest'].includes(what)) return;
    const el = root, all = data.players;
    paint($('#pVersion', el), html`<option value="">Any version</option>${versions().map((v) => html`<option${v === f.version ? html` selected` : ''}>${v}</option>`)}`);
    $('#pSort', el).value = f.key;
    paint($('#pShow', el), seg('filter', SHOW.map(([k, l, test]) => [k, l, all ? all.filter(test).length : undefined]), f.show, 'Which players'));
    if (!all) { paint($('#rows', el), html`<tr><td class="wide" colspan="10" style="height:auto;padding:14px 20px">${errors.players ? state(null, errors.players, 'players') : skeleton(8)}</td></tr>`); return; }
    const list = shown(), some = list.filter((p) => picked.has(p.uuid)).length;
    paint($('#pHead', el), html`<tr><th scope="col"><input type="checkbox" class="check" id="pAll" aria-label="Select all ${list.length} shown"></th>${COLUMNS.map(([k, l]) => html`<th scope="col"${f.key === k ? html` aria-sort="${f.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${k}">${l}${f.key === k ? (f.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`)}</tr>`);
    const box = $('#pAll', el); box.checked = !!some && some === list.length; box.indeterminate = !!some && some < list.length;
    paint($('#rows', el), list.length ? list.slice(0, limit).map(row) : html`<tr><td class="wide" colspan="10" style="height:auto">${all.length ? empty('Nobody matches', 'Try a different search or filter.', 'search', html`<button class="small" id="pReset">Clear filters</button>`) : empty('No players yet', 'They show up here the first time they start the client.', 'players')}</td></tr>`);
    paint($('#pFoot', el), html`<span class="muted">${num(Math.min(limit, list.length))} of ${num(list.length)} shown${list.length !== all.length ? html` <span class="subtle">(${num(all.length)} in total)</span>` : ''}</span>${list.length > limit ? html`<button class="small" id="pMore">Show more</button>` : ''}`);
    const chosen = pickedPlayers();
    paint($('#pBulk', el), chosen.length ? html`<div class="bulk" role="toolbar" aria-label="Selected players"><strong>${chosen.length} selected</strong><button class="small primary" data-bulk="message">Message</button><button class="small" data-bulk="popup">Pop-up</button><button class="small" data-bulk="give">Give cosmetic</button>
      ${chosen.some((p) => !p.muted) ? html`<button class="small" data-bulk="mute">Mute</button>` : ''}${chosen.some((p) => p.muted) ? html`<button class="small" data-bulk="unmute">Unmute</button>` : ''}
      ${chosen.some((p) => !p.banned) ? html`<button class="small danger" data-bulk="ban">Ban</button>` : ''}${chosen.some((p) => p.banned) ? html`<button class="small" data-bulk="unban">Unban</button>` : ''}
      <button class="small" data-bulk="resync">Resync</button><button class="small" data-bulk="csv">Export</button><button class="small icon" data-bulk="clear" aria-label="Clear selection">${icon('close')}</button></div>` : '');
  }
};
export default page;
