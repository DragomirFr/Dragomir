// Messages players sent with /dm, as conversations.
import { $, html, paint, on, admin, ago, matches, plural } from '../lib.js';
import { avatar, icon, state, empty, search, toast, act } from '../ui.js';
import { data, errors, load, threads, find, byName, markRead, markAllRead, unreadCount } from '../state.js';
import { bubbles } from '../player.js';

let root, q = '', chosen = null, composing = false;
const drafts = {};
let shownThread = '';

async function send(target, box, button) {
  const text = box.value.trim();
  if (!text) { box.focus(); return; }
  await act(button, async () => {
    await admin('message', { ...target, text });
    box.value = ''; delete drafts[target.uuid];
    toast('Sent. They get it in chat, or the next time they play.');
    await Promise.all([load('support'), load('log')]);
    const p = target.uuid ? null : byName(target.name);
    if (p) location.hash = `#inbox/${p.uuid}`;
  });
}

export default {
  title: 'Inbox',
  mount(el, arg) {
    root = el; q = ''; shownThread = '';
    el.innerHTML = String(html`<div class="card inbox" id="inbox"><div class="threads"><div class="top">${search('iq', 'Search messages')}<button class="icon" id="iNew" aria-label="New message" title="New message">${icon('plus')}</button></div><div class="threadlist" id="threads"></div><div id="iRead" style="padding:8px"></div></div><div class="chat" id="chat"></div></div>`);
    $('#iq', el).addEventListener('input', (e) => { q = e.target.value; this.update('support'); });
    $('#iNew', el).onclick = () => { composing = true; chosen = null; history.replaceState(null, '', '#inbox/new'); this.update('support'); $('#nTo', root)?.focus(); };
    on(el, 'click', '[data-thread]', (b) => { location.hash = `#inbox/${b.dataset.thread}`; });
    on(el, 'click', '#iBack', () => { location.hash = '#inbox'; });
    on(el, 'click', '#iAll', () => markAllRead());
    on(el, 'click', '#cSend', (b) => send({ uuid: chosen }, $('#cText', root), b));
    on(el, 'click', '#nSend', (b) => { const name = $('#nTo', root).value.trim(); if (name) send({ name }, $('#nText', root), b); else $('#nTo', root).focus(); });
    el.addEventListener('input', (e) => { if (e.target.id === 'cText') drafts[chosen] = e.target.value; });
    el.addEventListener('keydown', (e) => { if (e.target.id === 'cText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#cSend', root).click(); } });
    this.open(arg);
  },
  open(arg) {
    const next = /^[0-9a-f]{32}$/.test(arg || '') ? arg : null;
    composing = arg === 'new' || (arg || '').startsWith('to:');
    const to = composing && arg.startsWith('to:') ? decodeURIComponent(arg.slice(3)) : '';
    if (next !== chosen || composing) { chosen = next; this.update('support'); }
    if (to && $('#nTo', root)) { $('#nTo', root).value = to; $('#nText', root).focus(); }
    if (chosen) { markRead(chosen); }
  },
  update(what) {
    if (!['*', 'support', 'players'].includes(what)) return;
    const all = threads();
    const list = all.filter((t) => matches(q, t.name, ...t.messages.map((m) => m.text)));
    paint($('#threads', root), state(data.support, errors.support, 'support', () => (list.length ? list.map((t) => html`<button class="thread" data-thread="${t.uuid}"${t.uuid === chosen ? html` aria-current="true"` : ''}>${avatar(t.name, t.uuid, 40, find(t.uuid)?.online)}
      <span class="mid"><span class="spread"><strong class="clip">${t.name}</strong><span class="subtle">${ago(t.last.at)}</span></span><span class="muted clip" style="font-size:13px">${t.last.reply ? 'You: ' : ''}${t.last.text}</span></span>${t.unread ? html`<span class="unread" role="img" aria-label="${plural(t.unread, 'unread message')}"></span>` : ''}</button>`)
      : all.length ? empty('Nothing found', 'No conversation matches.', 'search') : empty('No messages yet', 'Players can write to you with /dm in game.', 'inbox'))));
    paint($('#iRead', root), unreadCount() ? html`<button class="small ghost" id="iAll" style="width:100%">Mark everything as read</button>` : '');
    $('#inbox', root).classList.toggle('open', !!chosen || composing);

    const chat = $('#chat', root), t = all.find((x) => x.uuid === chosen), who = find(chosen);
    const back = html`<button class="icon small phoneonly" id="iBack" aria-label="All conversations">${icon('prev')}</button>`;
    if (composing) {
      if (shownThread !== 'new') {
        shownThread = 'new';
        paint(chat, html`<div class="top">${back}<h2>New message</h2></div><div class="stack" style="padding:18px"><label class="field"><span>To</span><input id="nTo" list="names" autocomplete="off" placeholder="Player name"></label>
          <label class="field"><span>Message</span><textarea id="nText" maxlength="256" data-count="nCount" placeholder="Shown in their chat as a message from Dragomir"></textarea></label><div class="spread"><span class="subtle num" id="nCount">0 / 256</span><button class="primary" id="nSend">Send</button></div></div><datalist id="names"></datalist>`);
      }
      paint($('#names', chat), (data.players || []).map((p) => html`<option value="${p.name}">`));
      return;
    }
    if (!chosen || (!t && !who)) { shownThread = ''; paint(chat, chosen && !data.support ? '' : empty('Pick a conversation', 'Or write to any player with the + button.', 'inbox')); return; }
    if (shownThread !== chosen) {
      shownThread = chosen;
      paint(chat, html`<div class="top" id="cTop"></div><div class="bubbles" id="cBubbles" tabindex="0" aria-label="Messages"></div><div class="composer"><textarea id="cText" rows="1" maxlength="256" aria-label="Your reply" placeholder="Reply as Dragomir"></textarea><button class="primary icon" id="cSend" style="width:42px" aria-label="Send">${icon('send')}</button></div>`);
      $('#cText', chat).value = drafts[chosen] || '';
    }
    paint($('#cTop', chat), html`${back}${avatar(who?.name || t.name, chosen, 38, who?.online)}<div style="min-width:0;flex:1"><button class="link clip" data-player="${chosen}">${who?.name || t.name}</button><div class="subtle clip">${who?.online ? `Online · ${who.server || 'in the menus'}` : who ? `Last seen ${ago(who.lastSeen)}` : ''}</div></div><button class="small" data-player="${chosen}">Profile</button>`);
    const box = $('#cBubbles', chat);
    if (paint(box, t ? bubbles(t) : html`<p class="muted" style="text-align:center">No messages yet.</p>`)) box.scrollTop = box.scrollHeight;
    if (t?.unread && !document.hidden) setTimeout(() => markRead(chosen));
  }
};
