// Steering every client: feature switches, the oldest version that's fine, and mods turned off everywhere.
import { $, html, paint, on, admin, matches, compareVersions, plural } from '../lib.js';
import { icon, state, toast, act, ask, search } from '../ui.js';
import { data, errors, load, versions, isActive } from '../state.js';

// The features the client checks (the server keeps any name).
const FLAGS = { linkPreviews: ['Link previews', 'Pictures and titles for links in chat'], screenshots: ['Sending screenshots', 'Pictures between friends'], parties: ['Parties', 'Making and joining parties'], locationSharing: ['Location sharing', 'Showing friends where you are'],
  cloudSync: ['Cloud settings sync', 'Keeping settings the same on every PC'], cosmetics: ['Other players\' cosmetics', 'Seeing capes, hats, wings and pets'], gifts: ['Cosmetic gifts', 'Giving cosmetics to friends'], bugReports: ['Bug reports', 'Sending reports from the client'] };
let root, q = '';
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const isOff = (name) => data.control.blockedMods.some((m) => same(m, name));

async function save(changes) { data.control = await admin('setControl', changes); load('control'); load('log'); }

/** Turns a mod off in every client, or allows it again. Also used by the Mod usage page. */
export async function switchMod(name) {
  if (!data.control) await load('control');
  if (!data.control) throw new Error('The current list didn\'t load. Try again.');
  const off = isOff(name);
  if (!off && !await ask({ title: `Turn ${name} off everywhere?`, danger: true, action: 'Turn off', body: 'It stops in every client within a minute and disappears from the mod menu until you allow it again.' })) return;
  // Always from the newest list, so two people changing it don't undo each other.
  await load('control');
  const without = data.control.blockedMods.filter((m) => !same(m, name));
  await save({ blockedMods: off ? without : [...without, name] });
  toast(off ? `${name} is allowed again` : `${name} is off in every client`, { undo: () => save({ blockedMods: off ? [...data.control.blockedMods, name] : data.control.blockedMods.filter((m) => !same(m, name)) }) });
}

// ---------------------------------------------------------------- where Auto Lectern may run

const hostOf = (address) => String(address || '').trim().toLowerCase().replace(/^\w+:\/\//, '').replace(/\/.*$/, '').replace(/:\d{1,5}$/, '').replace(/\.$/, '');
const servers = () => data.control.lecternServers;

/** Changes one server's line (allowed true or false, or null to take it off the list), always from the newest list. */
async function setServer(host, allowed) {
  await load('control');
  if (!data.control) throw new Error('The current list didn\'t load. Try again.');
  const before = servers().find((s) => s.host === host), rest = servers().filter((s) => s.host !== host);
  await save({ lecternServers: allowed === null ? rest : [...rest, { host, allowed }] });
  return before ? before.allowed : null;
}
async function changeServer(host, allowed) {
  if (allowed && !await ask({ title: `Allow Auto Lectern on ${host}?`, action: 'Allow', body: 'Everyone with the client can use it there. Only allow servers whose owner is fine with it: elsewhere it can get players banned.' })) return false;
  const before = await setServer(host, allowed);
  toast(allowed === null ? `${host} is off the list, so Auto Lectern doesn't run there` : allowed ? `Auto Lectern may run on ${host}` : `Auto Lectern is off on ${host}`, { undo: () => setServer(host, before) });
  return true;
}

export default {
  title: 'Client control',
  mount(el) {
    root = el; q = '';
    el.innerHTML = String(html`<p class="lead">Changes reach every client within a minute, without a new release.</p><div class="grid">
      <section class="card s6"><h2>Feature switches</h2><p class="muted" style="margin-bottom:12px">Turning one off stops it in every client from version 1.11.</p><div id="flags"></div></section>
      <section class="card s6 stack" style="align-self:start"><div><h2>Oldest version that's fine</h2><p class="muted">Players on something older are asked to update, once per session. Leave it empty to ask nobody.</p></div>
        <div class="row"><input id="minV" maxlength="11" placeholder="1.15.0" aria-label="Oldest version" style="flex:1 1 120px;width:auto"><button id="minNew">Newest</button><button class="primary" id="minSave">Save</button></div><p class="muted" id="minNote"></p></section>
      <section class="card"><h2>Auto Lectern servers</h2><p class="muted" style="margin-bottom:12px">Auto Lectern only runs in singleplayer and on servers that are switched on here, from version 1.73. example.net also covers play.example.net.</p>
        <div id="lServers"></div><div class="row" style="margin-top:16px"><input id="lHost" maxlength="110" placeholder="play.example.net" aria-label="Server address" list="lSeen" autocomplete="off" spellcheck="false" autocapitalize="off" style="flex:1 1 220px;width:auto"><datalist id="lSeen"></datalist><button class="primary" id="lAdd">Allow</button></div></section>
      <section class="card"><div class="cardhead"><div><h2>Mods turned off everywhere</h2><p class="muted">Tap a mod to turn it off in every client, or to allow it again.</p></div>${search('mq', 'Search mods')}</div>
        <div id="modsOff"></div><div class="chips" id="mods" style="max-height:340px;overflow:auto;padding:3px"></div>
        <div class="row" style="margin-top:16px"><input id="modName" maxlength="40" placeholder="Another mod, exactly as in the mod menu" aria-label="Mod name" style="flex:1 1 220px;width:auto"><button id="modAdd">Turn off</button></div></section></div>`);
    on(el, 'change', '[data-flag]', async (box) => {
      const k = box.dataset.flag, value = box.checked;
      const set = async (v) => { const r = await admin('flags', { flags: { [k]: v } }); if (data.notices) data.notices = { ...data.notices, flags: r.flags }; load('notices'); load('log'); };
      box.disabled = true;
      try { await set(value); toast(`${FLAGS[k][0]} turned ${value ? 'on' : 'off'}`, { undo: () => set(!value) }); } catch (e) { box.checked = !value; toast(e.message, { bad: true }); }
      box.disabled = false;
    });
    $('#mq', el).addEventListener('input', (e) => { q = e.target.value; this.update('control'); });
    on(el, 'click', '[data-mod]', (b) => act(b, () => switchMod(b.dataset.mod)));
    $('#modAdd', el).onclick = (e) => act(e.currentTarget, async () => { const box = $('#modName', el), name = box.value.trim(); if (!name) { box.focus(); return; } if (!data.control) await load('control'); if (data.control && isOff(name)) { toast(`${name} is already off`); return; } await switchMod(name); box.value = ''; });
    on(el, 'change', '[data-lserver]', async (box) => {
      const value = box.checked;
      box.disabled = true;
      try { if (!await changeServer(box.dataset.lserver, value)) box.checked = !value; } catch (e) { box.checked = !value; toast(e.message, { bad: true }); }
      box.disabled = false;
    });
    on(el, 'click', '[data-lremove]', (b) => act(b, () => changeServer(b.dataset.lremove, null)));
    $('#lAdd', el).onclick = (e) => act(e.currentTarget, async () => {
      const box = $('#lHost', el), host = hostOf(box.value);
      if (!host) { box.focus(); return; }
      if (!data.control) await load('control');
      if (data.control && servers().some((s) => s.host === host && s.allowed)) { toast(`${host} is already allowed`); return; }
      if (await changeServer(host, true)) box.value = '';
    });
    $('#lHost', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lAdd', el).click(); });
    $('#minNew', el).onclick = () => { const v = data.latest?.client264 || versions().find((x) => /^\d+\.\d+(\.\d+)?$/.test(x)); if (v) { $('#minV', el).value = v; this.note(); } };
    $('#minV', el).addEventListener('input', () => this.note());
    $('#minSave', el).onclick = (e) => act(e.currentTarget, async () => {
      const before = data.control?.minVersion || null, value = $('#minV', el).value.trim() || null;
      const affected = value ? this.older(value) : 0;
      if (affected && !await ask({ title: `Ask ${plural(affected, 'player')} to update?`, body: `Everyone below ${value} gets a pop-up and a line in chat, once per session.`, action: 'Save' })) return;
      await save({ minVersion: value });
      toast(value ? `Below ${value} is asked to update` : 'Nobody is asked to update', { undo: async () => { await save({ minVersion: before }); $('#minV', root).value = before || ''; this.note(); } });
    });
    delete el.dataset.filled;
  },
  older: (v) => (data.players || []).filter((p) => p.version && isActiveLately(p) && compareVersions(p.version, v) < 0).length,
  note() {
    const v = $('#minV', root).value.trim();
    $('#minNote', root).textContent = !v ? 'Nobody is asked to update.' : /^\d{1,3}\.\d{1,3}(\.\d{1,3})?$/.test(v) ? `${plural(this.older(v), 'player')} seen in the last 30 days ${this.older(v) === 1 ? 'is' : 'are'} below ${v}. That includes other Minecraft versions, which have their own version numbers.` : 'Versions look like 1.15.0.';
  },
  update(what) {
    if (!['*', 'notices', 'control', 'usage', 'players', 'latest'].includes(what)) return;
    paint($('#flags', root), state(data.notices, errors.notices, 'notices', ({ flags }) => Object.entries(FLAGS).map(([k, [label, about]]) => html`<div class="setting"><div><h3>${label}</h3><p class="muted">${about}</p></div><input type="checkbox" class="switch" role="switch" aria-label="${label}" data-flag="${k}"${flags[k] === false ? '' : html` checked`}></div>`)));
    if (data.control && !root.dataset.filled) { root.dataset.filled = '1'; $('#minV', root).value = data.control.minVersion || ''; }
    this.note();
    paint($('#lServers', root), state(data.control, errors.control, 'control', (c) => (c.lecternServers.length
      ? [...c.lecternServers].sort((a, b) => a.host.localeCompare(b.host)).map((s) => html`<div class="setting"><div><h3 class="clip">${s.host}</h3><p class="muted">${s.allowed ? 'Allowed' : 'Not allowed'}</p></div><div class="row" style="flex-wrap:nowrap"><button class="quiet icon small" data-lremove="${s.host}" aria-label="Take ${s.host} off the list">${icon('trash')}</button><input type="checkbox" class="switch" role="switch" aria-label="Auto Lectern on ${s.host}" data-lserver="${s.host}"${s.allowed ? html` checked` : ''}></div></div>`)
      : html`<p class="muted">No servers yet, so Auto Lectern only runs in singleplayer.</p>`)));
    // Servers players are on now, to pick from.
    const seen = [...new Set((data.players || []).map((p) => p.server).filter((s) => s && s.includes('.')).map(hostOf))].sort();
    paint($('#lSeen', root), html`${seen.map((s) => html`<option value="${s}"></option>`)}`);
    paint($('#mods', root), state(data.control, errors.control, 'control', (c) => {
      const all = [...new Set([...(data.usage ? data.usage.mods.map((m) => m.name) : []), ...c.blockedMods])].filter((n) => matches(q, n)).sort((a, b) => isOff(b) - isOff(a) || a.localeCompare(b));
      return all.length ? all.map((n) => html`<button class="chip${isOff(n) ? ' off' : ''}" data-mod="${n}" aria-pressed="${isOff(n)}">${isOff(n) ? icon('ban') : ''}${n}</button>`) : html`<span class="muted">${q ? 'No mods match.' : 'No mods reported yet.'}</span>`;
    }));
    paint($('#modsOff', root), data.control?.blockedMods.length ? html`<p style="margin-bottom:10px"><strong>${plural(data.control.blockedMods.length, 'mod')} off:</strong> ${data.control.blockedMods.join(', ')}</p>` : '');
  }
};
const isActiveLately = (p) => isActive(p) || Date.now() - p.lastSeen < 30 * 864e5;
