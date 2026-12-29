// Everything about one player, in a sheet over whatever page is open. Opened by any [data-player].
import { $, html, paint, on, admin, ago, left, fullDate, dateTime, played, cosmetic, plural, copy, showPlayer } from './lib.js';
import { avatar, icon, seg, skeleton, empty, toast, act, dismissable, ask, later } from './ui.js';
import { data, load, emit, find, listen, threads, markRead, hiddenKeys, isBehind, errors } from './state.js';
import { describe } from './pages/activity.js';
import * as actions from './actions.js';

let dialog, uuid = null, info = null, failed = '', tab = 'about', order = [], drafts = {}, onClose = () => {};
const TABS = [['about', 'About'], ['messages', 'Messages'], ['cosmetics', 'Cosmetics'], ['client', 'Client'], ['manage', 'Manage'], ['history', 'History']];

export const isOpen = () => !!dialog?.open;

export function setup(closed) {
  onClose = closed;
  dialog = document.createElement('dialog');
  dialog.className = 'sheet';
  dialog.setAttribute('aria-label', 'Player');
  dialog.innerHTML = '<div class="sheethead"></div><div class="sheetbody" tabindex="-1"></div>';
  document.body.append(dialog);
  dismissable(dialog);
  dialog.addEventListener('close', () => { uuid = null; info = null; onClose(); });
  dialog.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === 'j' || e.key === 'k') step(e.key === 'j' ? 1 : -1);
  });
  dialog.addEventListener('input', (e) => { if (e.target.dataset.draft) drafts[e.target.dataset.draft + uuid] = e.target.value; });
  on(dialog, 'click', '[data-ptab]', (b) => { tab = b.dataset.ptab; draw(); $('.sheetbody', dialog).scrollTop = 0; });
  on(dialog, 'click', '[data-do]', (b) => run(b.dataset.do, b));
  on(dialog, 'click', '[data-item]', toggleItem);
  on(dialog, 'click', '[data-friend]', (b) => showPlayer(b.dataset.friend));
  // The list is loaded again after everything done to a player (undo too), so that's when this panel catches up.
  listen((name) => { if (!uuid) return; if (name === 'players') reload(); else if (['support', 'log', 'unlocks'].includes(name)) draw(); });
}

/** list: the uuids the arrows step through. */
export function open(id, list) {
  if (list) order = list;
  const same = uuid === id;
  uuid = id;
  if (!same) { info = null; failed = ''; }
  if (!dialog.open) { tab = 'about'; dialog.showModal(); }
  if (!data.unlocks) load('unlocks');
  draw();
  if (!same) { $('.sheetbody', dialog).scrollTop = 0; reload(); }
}
export const close = () => dialog.close();

async function reload() {
  const mine = uuid;
  try { const p = await admin('player', { uuid: mine }); if (uuid === mine) { info = p; failed = ''; } } catch (e) { if (uuid === mine) failed = e.message; }
  if (uuid === mine) draw();
}

function step(by) {
  const i = order.indexOf(uuid);
  const next = order[i + by];
  if (i >= 0 && next) showPlayer(next);
}

export const tags = (p) => html`${p.owner ? html`<span class="tag blue">Owner</span>` : p.admin ? html`<span class="tag blue">Admin</span>` : ''}${p.banned ? html`<span class="tag bad">Banned</span>` : ''}${p.muted ? html`<span class="tag warn">Muted</span>` : ''}${p.online && p.hidden ? html`<span class="tag">Appears offline</span>` : ''}`;
const until = (b) => `${b.until ? `for ${left(b.until)} more (until ${dateTime(b.until)})` : 'permanently'}${b.reason ? `: ${b.reason}` : ''}`;

function draw() {
  const p = info || find(uuid) || { name: '…', uuid };
  const i = order.indexOf(uuid);
  paint($('.sheethead', dialog), html`
    <div class="spread">
      <div class="row"><button class="icon small" data-do="prev" aria-label="Previous player"${i > 0 ? '' : html` disabled`}>${icon('prev')}</button><button class="icon small" data-do="next" aria-label="Next player"${i >= 0 && i < order.length - 1 ? '' : html` disabled`}>${icon('next')}</button>${i >= 0 && html`<span class="subtle num">${i + 1} of ${order.length}</span>`}</div>
      <button class="icon small" data-do="close" aria-label="Close">${icon('close')}</button>
    </div>
    <div class="who">${avatar(p.name, p.uuid, 54, p.online)}<div style="min-width:0"><div class="row" style="gap:6px"><h2 class="clip" style="font-size:21px">${p.name}</h2>${tags(p)}</div>
      <p class="muted">${p.online ? `Online${p.dnd ? ', Do Not Disturb' : ''} · ${p.server || 'in the menus'}` : `Last seen ${ago(p.lastSeen)}`}${p.status ? ` · “${p.status}”` : ''}</p></div></div>
    ${seg('ptab', TABS, tab, 'About this player')}`);
  const body = $('.sheetbody', dialog);
  const keep = document.activeElement?.id;
  const changed = paint(body, info ? views[tab](info) : failed ? empty('This player didn\'t load', failed, 'warn', html`<button class="small" data-do="retry">Try again</button>`) : skeleton(6));
  if (!changed) return;
  body.querySelectorAll('[data-draft]').forEach((el) => { el.value = drafts[el.dataset.draft + uuid] || ''; });
  if (keep && body.querySelector(`#${CSS.escape(keep)}`)) body.querySelector(`#${CSS.escape(keep)}`).focus();
}

const views = {
  about(p) {
    const e = p.extras || {};
    const wearing = [p.capeStyle && `${cosmetic(p.capeStyle)} cape`, e.hat && cosmetic(`hat:${e.hat}`), e.wings && cosmetic(`wings:${e.wings}`), e.trail && cosmetic(`trail:${e.trail}`), e.accessory && cosmetic(e.accessory), e.pet && cosmetic(`pet:${e.pet}`)].filter(Boolean);
    const friends = p.links.filter((l) => l.state === 'friends'), asked = p.links.length - friends.length;
    return html`${p.banned && html`<div class="notice bad" style="margin-bottom:12px">${icon('ban')}<div><strong>Banned</strong> ${until(p.banned)}</div></div>`}
      ${p.muted && html`<div class="notice" style="margin-bottom:12px">${icon('mute')}<div><strong>Muted</strong> ${until(p.muted)}</div></div>`}
      <section><dl class="facts">
        <dt>Joined</dt><dd>${p.firstSeen ? `${fullDate(p.firstSeen)} (${ago(p.firstSeen)})` : 'Unknown'}</dd>
        <dt>Played</dt><dd>${played(p.playMs)}</dd>
        <dt>Version</dt><dd>${p.version || 'Unknown'} ${isBehind(p) && html`<span class="tag warn">Not the newest</span>`}</dd>
        <dt>Wearing</dt><dd>${wearing.join(', ') || 'Nothing'}</dd>
        <dt>Badge</dt><dd>${p.badge ? 'Shown' : 'Hidden'}</dd>
        <dt>Bio</dt><dd>${p.bio || 'None'}</dd>
        <dt>Party</dt><dd>${p.party ? html`<span class="mono">${p.party}</span>` : 'None'}</dd>
        <dt>Sharing</dt><dd>${p.sharingWith ? `Location with ${plural(p.sharingWith, 'friend')}` : 'Not sharing location'}${p.hasSetup ? ', has a setup code on their profile' : ''}</dd>
        <dt>Blocked</dt><dd>${plural(p.blocked, 'player')}</dd>
        <dt>UUID</dt><dd class="mono">${p.uuid}</dd>
      </dl>
      <div class="row" style="margin-top:14px"><button class="small" data-do="copy">${icon('copy')}Copy UUID</button><a class="btn small" href="https://namemc.com/profile/${p.uuid}" target="_blank" rel="noopener noreferrer">${icon('open')}NameMC</a></div></section>
      <section><h3>Friends (${friends.length})</h3>${asked > 0 && html`<p class="muted">and ${plural(asked, 'request')} waiting</p>`}
        <div class="chips" style="margin-top:8px">${friends.length ? friends.map((f) => html`<button class="chip" data-friend="${f.uuid}">${f.name}</button>`) : html`<span class="muted">None yet.</span>`}</div></section>`;
  },
  messages(p) {
    const thread = threads().find((t) => t.uuid === p.uuid);
    if (thread?.unread) setTimeout(() => markRead(p.uuid));
    return html`<section class="stack"><textarea id="pMsg" data-draft="msg" data-count="pMsgN" maxlength="256" aria-label="Message to ${p.name}" placeholder="Shown in their chat as a message from Dragomir"></textarea>
      <div class="spread"><span class="subtle num" id="pMsgN">0 / 256</span><button class="primary" data-do="send">Send</button></div></section>
      <section>${data.support ? (thread ? html`<div class="bubbles" style="padding:0">${bubbles(thread)}</div>` : html`<p class="muted">No messages with ${p.name} yet.</p>`) : errors.support || skeleton(3)}</section>`;
  },
  cosmetics(p) {
    return html`<section><h3>Locked cosmetics</h3><p class="muted">Tap one to give it; they get a gift message. What you gave can be taken back, what they earned by playing can't.</p>
      <div class="chips">${data.unlocks ? data.unlocks.map((item) => {
        const has = p.unlocked.includes(item), gift = p.gifts.includes(item);
        return html`<button class="chip" data-item="${item}" data-gift="${gift}" aria-pressed="${has}">${gift ? icon('gift') : has ? icon('check') : ''}${cosmetic(item)}</button>`;
      }) : skeleton(3)}</div>
      <p class="subtle" style="margin-top:14px">A gift icon means it was given, a tick means it was earned.</p></section>`;
  },
  client(p) {
    return html`${p.commandsWaiting ? html`<div class="notice info" style="margin-bottom:14px">${icon('info')}<div>${plural(p.commandsWaiting, 'action')} waiting for their client.</div></div>` : ''}
      <section class="stack"><div><h3>Send a pop-up</h3><p class="muted" style="margin:0">Arrives at their next check-in: within a minute while they play. Needs version 1.15 or newer.</p></div>
        <div class="row"><input id="pToast" data-draft="toast" maxlength="256" aria-label="Pop-up text" placeholder="Just for ${p.name}" style="flex:1 1 200px;width:auto"><button data-do="toast">Send</button></div></section>
      <section><div class="spread"><div><h3>Resync</h3><p class="muted" style="margin:0">Sends their mod list again and refreshes friends, cosmetics and settings.</p></div><button data-do="resync">Resync</button></div></section>
      <section><h3>Mods they have on (${p.mods.length})</h3><p class="muted">Tap a mod to turn it off for ${p.name}.</p>
        <div class="chips">${p.mods.length ? p.mods.map((m) => html`<button class="chip" data-do="modoff" data-mod="${m}">${m}</button>`) : html`<span class="muted">Their client hasn't reported any.</span>`}</div></section>`;
  },
  manage(p) {
    return html`<section>${p.owner ? html`<h3>Owner</h3><p class="muted" style="margin:0">Owners are set on the server, not here.</p>`
      : html`<div class="spread"><div><h3>Admin</h3><p class="muted" style="margin:0">Can see everyone online, message anyone and use the admin tools in game.</p></div><button class="${p.admin ? 'danger' : ''}" data-do="admin">${p.admin ? 'Take away' : 'Make admin'}</button></div>`}</section>
      ${p.admin ? html`<section><p class="muted">Admins can't be banned or muted.</p></section>` : html`
      <section><div class="spread"><div><h3>Mute</h3><p class="muted" style="margin:0">${p.muted ? `Muted ${until(p.muted)}` : 'Stops messages to friends and parties. They can still write to you.'}</p></div><button data-do="${p.muted ? 'unmute' : 'mute'}">${p.muted ? 'Unmute' : 'Mute…'}</button></div></section>
      <section><div class="spread"><div><h3>Ban</h3><p class="muted" style="margin:0">${p.banned ? `Banned ${until(p.banned)}` : 'Signs them out of everything online. The client itself keeps working.'}</p></div><button class="${p.banned ? '' : 'danger'}" data-do="${p.banned ? 'unban' : 'ban'}">${p.banned ? 'Unban' : 'Ban…'}</button></div></section>`}
      <section><div class="spread"><div><h3>Clear profile</h3><p class="muted" style="margin:0">Removes their bio, status and shared setup code.</p></div><button class="danger" data-do="reset">Clear…</button></div></section>`;
  },
  history(p) {
    const list = (data.log || []).filter((e) => e.target === p.name);
    return html`<section><h3>What admins did</h3><p class="muted">From the newest 200 entries in the activity log.</p>
      ${data.log ? (list.length ? list.map(describe) : html`<p class="muted" style="margin-top:8px">Nothing about ${p.name}.</p>`) : errors.log || skeleton(3)}</section>`;
  }
};

/** The bubbles of one conversation; also used by the inbox. */
export const bubbles = (thread) => thread.messages.map((m) => html`<div class="bubble${m.reply ? ' me' : ''}">${m.text}</div>
  <div class="meta subtle${m.reply ? ' me' : ''}"><span title="${dateTime(m.at)}">${m.reply ? `${m.name} · ` : ''}${ago(m.at)}</span><button data-delmsg="${m.key}" aria-label="Delete this message">Delete</button></div>`);

/** Deleting a message anywhere on the page, with time to undo it. The player keeps their copy. */
export function deleteMessage(key) {
  hiddenKeys.add(key);
  emit('support');
  later('Message deleted here. The player keeps it.', (o) => admin('supportDelete', { key }, o).then(() => load('log')).catch((e) => { hiddenKeys.delete(key); emit('support'); toast(e.message, { bad: true }); }),
    () => { hiddenKeys.delete(key); emit('support'); });
}

async function toggleItem(b) {
  const item = b.dataset.item, has = b.getAttribute('aria-pressed') === 'true', gift = b.dataset.gift === 'true', p = info;
  if (has && !gift) return toast('They earned that by playing, so it can\'t be taken back', { bad: true });
  if (gift && !await ask({ title: `Take ${cosmetic(item)} back?`, danger: true, action: 'Take back', body: `${p.name} loses it straight away.` })) return undefined;
  return act(b, async () => {
    await admin(gift ? 'revoke' : 'grant', { uuid: p.uuid, item });
    toast(gift ? `Took ${cosmetic(item)} back` : `Gave ${p.name} ${cosmetic(item)}`, gift ? {} : { undo: async () => { await admin('revoke', { uuid: p.uuid, item }); toast('Taken back'); reload(); } });
    load('log');
    await reload();
  });
}

async function run(what, button) {
  if (what === 'close') return close();
  if (what === 'prev' || what === 'next') return step(what === 'next' ? 1 : -1);
  if (what === 'retry') return reload();
  const p = info;
  if (what === 'copy') return toast(await copy(p.uuid) ? 'UUID copied' : 'Copying isn\'t allowed here', {});
  if (what === 'send') {
    const box = $('#pMsg', dialog);
    if (!box.value.trim()) return box.focus();
    return act(button, async () => { await admin('message', { uuid: p.uuid, text: box.value }); delete drafts[`msg${p.uuid}`]; if (box.isConnected) box.value = ''; toast(`Sent to ${p.name}`); await Promise.all([load('support'), load('log')]); });
  }
  if (what === 'toast') {
    const box = $('#pToast', dialog);
    if (!box.value.trim()) return box.focus();
    return act(button, async () => { await admin('command', { uuid: p.uuid, type: 'toast', text: box.value }); delete drafts[`toast${p.uuid}`]; box.value = ''; toast(`Pop-up queued for ${p.name}`); load('log'); await reload(); });
  }
  if (what === 'modoff') {
    const mod = button.dataset.mod;
    if (!await ask({ title: `Turn ${mod} off for ${p.name}?`, action: 'Turn off', body: 'They can turn it on again themselves.' })) return undefined;
    return act(button, async () => { await admin('command', { uuid: p.uuid, type: 'disableMod', mod }); toast(`${mod} will be turned off`); load('log'); await reload(); });
  }
  const done = { admin: () => actions.makeAdmin(p, !p.admin), mute: () => actions.mute([p]), unmute: () => actions.unmute([p]), ban: () => actions.ban([p]), unban: () => actions.unban([p]), reset: () => actions.resetProfile(p), resync: () => actions.resync([p]) }[what];
  return done();
}
