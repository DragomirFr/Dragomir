// Bug reports from Client Settings and the crash screen, with the end of the game log.
import { $, html, paint, on, admin, ago, dateTime, matches, copy, download, compareVersions } from '../lib.js';
import { icon, avatar, state, empty, search, act, later, toast } from '../ui.js';
import { data, errors, load, emit, reports, byName, hiddenKeys } from '../state.js';

let root, q = '', version = '';
const logs = {}, open = new Set();
async function getLog(key) { logs[key] ??= (await admin('bug', { key })).log || ''; return logs[key]; }

export default {
  title: 'Bug reports',
  mount(el) {
    root = el; q = '';
    el.innerHTML = String(html`<p class="lead">Sent from the client's settings and the crash screen, with the end of the game log. The newest 100 are shown.</p><div class="toolbar">${search('bq', 'Search by player, version or text')}<select id="bVersion" aria-label="Version"></select></div><div class="card" id="bugs"></div>`);
    $('#bq', el).addEventListener('input', (e) => { q = e.target.value; this.update('bugs'); });
    $('#bVersion', el).addEventListener('change', (e) => { version = e.target.value; this.update('bugs'); });
    on(el, 'click', '[data-log]', (b) => act(b, async () => { const k = b.dataset.log; if (open.has(k)) open.delete(k); else { await getLog(k); open.add(k); } this.update('bugs'); }));
    on(el, 'click', '[data-copy]', (b) => act(b, async () => toast(await copy(await getLog(b.dataset.copy)) ? 'Log copied' : 'Copying isn\'t allowed here')));
    on(el, 'click', '[data-save]', (b) => act(b, async () => download(`${b.dataset.name}-log.txt`, await getLog(b.dataset.save), 'text/plain')));
    on(el, 'click', '[data-delete]', (b) => {
      const key = b.dataset.delete;
      hiddenKeys.add(key); emit('bugs');
      later('Report deleted', (o) => admin('bugDelete', { key }, o).then(() => load('log')).catch((e) => { hiddenKeys.delete(key); emit('bugs'); toast(e.message, { bad: true }); }), () => { hiddenKeys.delete(key); emit('bugs'); });
    });
  },
  update(what) {
    if (!['*', 'bugs', 'players'].includes(what)) return;
    const all = reports();
    paint($('#bVersion', root), html`<option value="">Any version</option>${[...new Set((all || []).map((b) => b.version).filter(Boolean))].sort((a, b) => compareVersions(b, a)).map((v) => html`<option${v === version ? html` selected` : ''}>${v}</option>`)}`);
    paint($('#bugs', root), state(all, errors.bugs, 'bugs', () => {
      const list = all.filter((b) => (!version || b.version === version) && matches(q, b.name, b.version, b.text));
      return list.length ? list.map((b) => {
        const p = byName(b.name), text = logs[b.key];
        return html`<article class="bug"><div class="who">${avatar(b.name, p?.uuid, 38, p?.online)}<div style="min-width:0"><div class="row" style="gap:7px">${p ? html`<button class="link" data-player="${p.uuid}">${b.name}</button>` : html`<strong>${b.name}</strong>`}<span class="tag">${b.version || 'Unknown version'}</span>${Date.now() - b.at < 864e5 ? html`<span class="tag blue">New</span>` : ''}</div><span class="subtle" title="${dateTime(b.at)}">${ago(b.at)}</span></div></div>
          <p>${b.text}</p><div class="row">${b.hasLog ? html`<button class="small" data-log="${b.key}" aria-expanded="${open.has(b.key)}">${open.has(b.key) ? 'Hide log' : 'Show log'}</button>` : html`<span class="subtle">No log</span>`}
          ${open.has(b.key) ? html`<button class="small" data-copy="${b.key}">${icon('copy')}Copy</button><button class="small" data-save="${b.key}" data-name="${b.name}">${icon('save')}Save</button>` : ''}
          <a class="btn small" href="${p ? `#inbox/${p.uuid}` : `#inbox/to:${encodeURIComponent(b.name)}`}">${icon('inbox')}Message</a><button class="small ghost" data-delete="${b.key}">${icon('trash')}Delete</button></div>
          ${open.has(b.key) ? html`<pre tabindex="0">${text || 'The log is empty.'}</pre>` : ''}</article>`;
      }) : all.length ? empty('No reports match', '', 'search') : empty('No bug reports', 'Good news.', 'bugs');
    }));
  }
};
