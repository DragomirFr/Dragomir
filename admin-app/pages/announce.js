// Announcements (everyone sees it once, for some hours) and messages to whoever is online right now.
import { $, html, paint, on, admin, left, dateTime, plural } from '../lib.js';
import { icon, seg, state, toast, act, ask } from '../ui.js';
import { data, errors, load } from '../state.js';

let root, as = 'chat', hours = 24;
const online = () => (data.players || []).filter((p) => p.online).length;

export default {
  title: 'Announcements',
  mount(el) {
    root = el;
    el.innerHTML = String(html`<p class="lead">An announcement reaches everyone who plays while it's up. A live message goes only to the players online right now.</p>
      <div class="grid"><section class="card s6 stack" style="align-content:start"><h2>Announcement</h2><div id="aNow"></div>
        <label class="field"><span>New announcement</span><textarea id="aText" maxlength="200" data-count="aCount" placeholder="Shown once to every player, as a pop-up"></textarea></label>
        <div class="field"><span>Show it for</span><div class="row"><div id="aHours"></div><label class="row subtle"><input id="aCustom" type="number" min="1" max="168" style="width:78px" aria-label="Hours"> hours</label></div></div>
        <div><p class="subtle" style="margin-bottom:6px">How it looks</p><div class="preview-toast"><strong>Dragomir</strong><small id="aPreview"></small></div></div>
        <div class="spread"><span class="subtle num" id="aCount">0 / 200</span><button class="primary" id="aPost">Post announcement</button></div></section>
      <section class="card s6 stack" style="align-content:start"><h2>Live message</h2><p class="muted" id="bOnline"></p><div id="bAs"></div>
        <label class="field"><span>Message</span><textarea id="bText" maxlength="256" data-count="bCount" placeholder="Server restarting in 5 minutes"></textarea></label>
        <div><p class="subtle" style="margin-bottom:6px">How it looks</p><div id="bPreview"></div></div>
        <div class="spread"><span class="subtle num" id="bCount">0 / 256</span><button class="primary" id="bSend">Send to everyone online</button></div></section></div>`);
    $('#aCustom', el).value = hours;
    el.addEventListener('input', (e) => { if (e.target.id === 'aCustom') hours = Math.max(1, Math.min(168, Math.round(Number(e.target.value)) || 24)); this.preview(); });
    on(el, 'click', '[data-hours]', (b) => { hours = Number(b.dataset.hours); $('#aCustom', el).value = hours; this.preview(); });
    on(el, 'click', '[data-as]', (b) => { as = b.dataset.as; this.preview(); });
    $('#aPost', el).onclick = (e) => act(e.currentTarget, async () => {
      const text = $('#aText', el).value.trim();
      if (!text) { $('#aText', el).focus(); return; }
      if (data.notices?.announcement && !await ask({ title: 'Replace the current announcement?', body: html`Now showing: “${data.notices.announcement.text}”`, action: 'Replace' })) return;
      await admin('announce', { text, hours });
      $('#aText', el).value = ''; $('#aCount', el).textContent = '0 / 200';
      toast(`Announced for ${hours} h`);
      this.preview(); load('notices'); load('log');
    });
    on(el, 'click', '#aClear', (b) => act(b, async () => {
      const old = data.notices.announcement;
      await admin('announceClear');
      toast('Announcement removed', { undo: async () => { await admin('announce', { text: old.text, hours: Math.max(1, Math.ceil((old.until - Date.now()) / 36e5)) }); load('notices'); load('log'); } });
      load('notices'); load('log');
    }));
    $('#bSend', el).onclick = (e) => act(e.currentTarget, async () => {
      const text = $('#bText', el).value.trim();
      if (!text) { $('#bText', el).focus(); return; }
      if (!await ask({ title: `Send to ${plural(online(), 'player')}?`, body: html`As a ${as === 'toast' ? 'pop-up' : 'chat message'}, right now. It can't be taken back.<br><br>“${text}”`, action: 'Send' })) return;
      const r = await admin('broadcast', { text, as });
      $('#bText', el).value = ''; $('#bCount', el).textContent = '0 / 256';
      toast(`Sent to ${plural(r.sent, 'player')}`);
      this.preview(); load('log');
    });
  },
  preview() {
    paint($('#aHours', root), seg('hours', [[1, '1 h'], [24, '1 day'], [72, '3 days'], [168, '1 week']], hours, 'Show it for'));
    paint($('#bAs', root), seg('as', [['chat', 'Chat message'], ['toast', 'Pop-up']], as, 'Send as'));
    $('#aPreview', root).textContent = $('#aText', root).value.trim() || 'Your announcement';
    const text = $('#bText', root).value.trim() || 'Your message';
    paint($('#bPreview', root), as === 'toast' ? html`<div class="preview-toast"><strong>Dragomir</strong><small>${text}</small></div>` : html`<div class="preview-chat"><b>From Dragomir:</b> ${text}</div>`);
  },
  update(what) {
    if (!['*', 'notices', 'players'].includes(what)) return;
    paint($('#aNow', root), state(data.notices, errors.notices, 'notices', ({ announcement: a }) => (a ? html`<div class="notice info">${icon('announce')}<div><strong>“${a.text}”</strong><div class="muted" title="${dateTime(a.until)}">Showing for ${left(a.until)} more</div></div><button class="small" id="aClear">Remove</button></div>` : html`<p class="muted">Nothing is showing right now.</p>`)));
    $('#bOnline', root).textContent = data.players ? `${plural(online(), 'player')} online right now. Chat messages work on every version, pop-ups need 1.15 or newer.` : 'Counting who is online…';
    this.preview();
  }
};
