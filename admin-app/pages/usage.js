// Which mods players have on, and which versions they run.
import { $, html, paint, on, matches, plural, compareVersions, csv, download } from '../lib.js';
import { icon, state, empty, search, bars, seg, act, toast } from '../ui.js';
import { data, errors, newest } from '../state.js';
import { switchMod } from './control.js';

let root, q = '', order = 'most';
export default {
  title: 'Mod usage',
  mount(el) {
    root = el; q = '';
    el.innerHTML = String(html`<p class="lead" id="uLead"></p><div class="toolbar">${search('uq', 'Search mods')}<div id="uOrder"></div><button id="uCsv">${icon('save')}Export</button></div>
      <div class="grid"><section class="card s8"><h2>Mods</h2><div id="uMods" style="margin-top:8px"></div></section><section class="card s4" style="align-self:start"><h2>Versions</h2><div id="uVersions" style="margin-top:8px"></div></section></div>`);
    $('#uq', el).addEventListener('input', (e) => { q = e.target.value; this.update('usage'); });
    on(el, 'click', '[data-order]', (b) => { order = b.dataset.order; this.update('usage'); });
    on(el, 'click', '[data-switch]', (b) => act(b, () => switchMod(b.dataset.switch)));
    $('#uCsv', el).onclick = () => { if (!data.usage) return; download('dragomir-mod-usage.csv', csv(['mod', 'players', 'percent'], data.usage.mods.map((m) => [m.name, m.count, Math.round(m.count / Math.max(1, data.usage.players) * 100)])), 'text/csv'); toast('Saved'); };
  },
  update(what) {
    if (!['*', 'usage', 'control', 'latest'].includes(what)) return;
    $('#uLead', root).textContent = data.usage ? `From the ${plural(data.usage.players, 'player')} seen in the last 30 days.` : 'From the players seen in the last 30 days.';
    paint($('#uOrder', root), seg('order', [['most', 'Most used'], ['least', 'Least used'], ['name', 'A to Z']], order, 'Order'));
    paint($('#uMods', root), state(data.usage, errors.usage, 'usage', (u) => {
      const top = Math.max(1, u.players), off = new Set((data.control?.blockedMods || []).map((m) => m.toLowerCase()));
      const list = u.mods.filter((m) => matches(q, m.name)).sort(order === 'name' ? (a, b) => a.name.localeCompare(b.name) : order === 'least' ? (a, b) => a.count - b.count : (a, b) => b.count - a.count);
      return list.length ? list.map((m) => { const isOff = off.has(m.name.toLowerCase()); return html`<div class="barrow"><div class="spread"><span class="clip">${m.name} ${isOff ? html`<span class="tag bad">Off everywhere</span>` : ''}</span><span class="row" style="flex-wrap:nowrap"><span class="num muted">${m.count} <span class="subtle">· ${Math.round(m.count / top * 100)}%</span></span><button class="small ghost" data-switch="${m.name}">${isOff ? 'Allow' : 'Turn off'}</button></span></div><div class="bar"><i style="width:${m.count / top * 100}%"></i></div></div>`; })
        : u.mods.length ? empty('No mods match', '', 'search') : empty('No usage yet', 'Clients send it when they start.', 'usage');
    }));
    paint($('#uVersions', root), state(data.usage, errors.usage, 'usage', (u) => {
      const latest = newest(), v = Object.entries(u.versions).sort((a, b) => compareVersions(b[0], a[0]));
      return v.length ? bars(v.map(([label, count]) => ({ label: html`${label} ${latest.has(label) && html`<span class="tag good">Newest for ${latest.get(label)}</span>`}`, count })), u.players) : html`<p class="muted">None yet.</p>`;
    }));
  }
};
