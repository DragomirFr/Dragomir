// This admin page itself: how it looks, the passcode, sessions, and whether the database is locked.
import { $, html, paint, on, admin, ago, memory, session, copy, clock } from '../lib.js';
import { icon, seg, state, toast, act, ask } from '../ui.js';
import { data, errors, load } from '../state.js';

const DB_KEY = 'dragomir_firebase_config', DEFAULT_DB = 'https://admin-dragomir-default-rtdb.europe-west1.firebasedatabase.app';
let root;

export default {
  title: 'Settings and security',
  mount(el) {
    root = el;
    el.innerHTML = String(html`<div class="grid">
      <section class="card s6"><h2 style="margin-bottom:14px">This page</h2><div class="setting"><div><h3>Theme</h3><p class="muted">Auto follows this device</p></div><div id="sTheme"></div></div>
        <div class="setting"><div><h3>Refresh by itself</h3><p class="muted">Every 30 seconds while the page is open</p></div><input type="checkbox" class="switch" role="switch" id="sAuto" aria-label="Refresh by itself"></div></section>
      <section class="card s6"><h2 style="margin-bottom:10px">Sessions</h2><div id="sSessions"></div></section>
      <section class="card s6"><form id="sPass" class="stack"><div><h2>Passcode</h2><p class="muted" id="sChanged"></p></div><input type="text" name="username" value="admin" autocomplete="username" hidden>
        <label class="field"><span>Current passcode</span><input type="password" name="current" autocomplete="current-password" required></label><label class="field"><span>New passcode, at least 10 characters</span><input type="password" name="next" minlength="10" maxlength="200" autocomplete="new-password" required></label><label class="field"><span>New passcode again</span><input type="password" name="again" autocomplete="new-password" required></label>
        <p class="error" role="alert"></p><button class="primary" style="justify-self:start">Change passcode</button></form></section>
      <section class="card s6"><h2 style="margin-bottom:12px">Database</h2><div id="sDb"></div></section>
      <section class="card"><details><summary>Advanced: which database this browser reads the website from</summary><form id="sFire" class="stack"><p class="muted">Only changes what this browser shows on the public pages. Publishing always goes to the server's own database.</p>
        <label class="field"><span>Firebase Realtime Database address</span><input type="url" name="url" spellcheck="false" required></label><div class="row"><button class="primary">Test and save</button><button type="button" id="sFireReset">Use the normal one</button></div></form></details></section></div>`);
    on(el, 'click', '[data-theme-pick]', async (b) => { (await import('../main.js')).setTheme(b.dataset.themePick); this.update('*'); });
    $('#sAuto', el).checked = memory.get('dragomir_admin_auto', true);
    $('#sAuto', el).addEventListener('change', async (e) => { memory.set('dragomir_admin_auto', e.target.checked); (await import('../main.js')).autoRefresh(); });
    on(el, 'click', '#sOutAll', (b) => act(b, async () => {
      if (!await ask({ title: 'Sign out everywhere else?', action: 'Sign them out', body: 'Every other browser signed in to this page has to enter the passcode again.' })) return;
      session.token = (await admin('signOutAll')).token;
      toast('Every other session is signed out'); load('security'); load('log');
    }));
    $('#sPass', el).addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target, v = Object.fromEntries(new FormData(form)), error = $('.error', form), button = $('button', form);
      error.textContent = '';
      if (v.next !== v.again) { error.textContent = 'The two new passcodes aren\'t the same'; form.again.focus(); return; }
      button.disabled = true;
      try { session.token = (await admin('changePasscode', { current: v.current, next: v.next })).token; form.reset(); toast('Passcode changed. Other sessions are signed out.'); load('log'); } catch (err) { error.textContent = err.message; }
      button.disabled = false;
      load('security');
    });
    on(el, 'click', '#sRules', (b) => act(b, async () => { const r = await fetch('/database.rules.json', { cache: 'no-store' }); if (!r.ok) throw new Error('The rules file didn\'t load'); toast(await copy(await r.text()) ? 'Rules copied' : 'Copying isn\'t allowed here. Open /database.rules.json instead.'); }));
    on(el, 'click', '#sCheck', (b) => act(b, async () => { await load('security'); toast('Checked'); }));
    const fire = $('#sFire', el);
    fire.url.value = memory.get(DB_KEY, {})?.databaseURL || DEFAULT_DB;
    fire.addEventListener('submit', (e) => { e.preventDefault(); act($('button', fire), async () => {
      const url = fire.url.value.trim().replace(/\/+$/, '');
      let ok = false;
      try { ok = (await fetch(`${url}/siteConfig.json`)).ok; } catch { /* not reachable */ }
      if (!ok && !await ask({ title: 'That address didn\'t answer', body: 'The public pages may not load their settings in this browser. Save it anyway?', action: 'Save anyway' })) return;
      memory.set(DB_KEY, { databaseURL: url }); toast(ok ? 'Works, and saved for this browser' : 'Saved for this browser');
    }); });
    $('#sFireReset', el).onclick = () => { localStorage.removeItem(DB_KEY); fire.url.value = DEFAULT_DB; toast('Using the normal database'); };
  },
  update(what) {
    if (!['*', 'security'].includes(what)) return;
    paint($('#sTheme', root), seg('theme-pick', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], window.adminTheme.get(), 'Theme'));
    const s = data.security;
    $('#sChanged', root).textContent = s ? `${s.passcodeChangedAt ? `Last changed ${ago(s.passcodeChangedAt)}. ` : ''}Changing it signs out every other browser.` : '';
    paint($('#sSessions', root), state(s, errors.security, 'security', () => html`<div class="setting"><div><h3>This session</h3><p class="muted">Ends at ${clock(session.expires)}, then you enter the passcode again. Sessions last ${s.sessionHours} hour.</p></div></div>
      <div class="setting"><div><h3>Wrong passcodes</h3><p class="muted">${s.wrongTries ? `${s.wrongTries} of ${s.maxTries} in the last 15 minutes. At ${s.maxTries}, signing in locks for a while.` : 'None in the last 15 minutes.'}</p></div><span class="tag ${s.wrongTries ? 'warn' : 'good'}">${s.wrongTries ? s.wrongTries : 'Fine'}</span></div>
      <div class="setting"><div><h3>Other browsers</h3><p class="muted">${s.signedOutAt ? `Last signed out everywhere ${ago(s.signedOutAt)}.` : 'Sign out anywhere you may have left this open.'}</p></div><button id="sOutAll">Sign them out</button></div>`));
    paint($('#sDb', root), state(s, errors.security, 'security', () => (s.databaseOpen === null ? html`<p class="muted">Couldn't check whether the database is locked.</p><button class="small" id="sCheck" style="margin-top:12px">Check again</button>`
      : s.databaseOpen ? html`<div class="notice bad">${icon('warn')}<div><strong>Open to everyone</strong><div class="muted">Anyone on the internet can read it, without a passcode. Players' data is in there.</div></div></div>
        <ol style="margin:14px 0 14px 20px;display:grid;gap:6px"><li>Press Copy rules below.</li><li>Open the Firebase console, then Realtime Database, then Rules.</li><li>Replace everything there with what you copied, and press Publish.</li><li>Come back and press Check again.</li></ol>
        <div class="row"><button class="primary" id="sRules">${icon('copy')}Copy rules</button><a class="btn" href="https://console.firebase.google.com/project/admin-dragomir/database/admin-dragomir-default-rtdb/rules" target="_blank" rel="noopener noreferrer">${icon('open')}Firebase console</a><button id="sCheck">Check again</button></div>`
        : html`<div class="setting"><div><h3>Locked</h3><p class="muted">Strangers can't read players' data. Only the server can.</p></div><span class="tag good">${'Safe'}</span></div><button class="small" id="sCheck" style="margin-top:12px">Check again</button>`)));
  }
};
