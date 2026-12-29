// Everything done with admin powers, here or in game.
import { $, html, paint, on, ago, clock, matches, dateTime, csv, download, cosmetic } from '../lib.js';
import { icon, seg, state, empty, search, toast } from '../ui.js';
import { data, errors } from '../state.js';

// op: [what it says, icon, good or bad, group]
const OPS = {
  ban: ['Banned', 'ban', 'bad', 'moderation'], unban: ['Unbanned', 'check', 'good', 'moderation'], mute: ['Muted', 'mute', 'bad', 'moderation'], unmute: ['Unmuted', 'check', 'good', 'moderation'], resetProfile: ['Cleared the profile of', 'trash', 'bad', 'moderation'],
  makeAdmin: ['Made admin:', 'shield', 'good', 'moderation'], removeAdmin: ['Took admin from', 'shield', 'bad', 'moderation'],
  message: ['Messaged', 'inbox', '', 'messages'], announce: ['Posted an announcement', 'announce', '', 'messages'], announceClear: ['Removed the announcement', 'announce', '', 'messages'], 'broadcast:chat': ['Chat message to', 'send', '', 'messages'], 'broadcast:toast': ['Pop-up to', 'send', '', 'messages'], 'command:toast': ['Sent a pop-up to', 'send', '', 'messages'],
  supportDelete: ['Deleted a message from', 'trash', 'bad', 'messages'], bugDelete: ['Deleted a bug report from', 'trash', 'bad', 'messages'],
  grant: ['Gave a cosmetic to', 'gift', 'good', 'client'], revoke: ['Took a cosmetic back from', 'gift', 'bad', 'client'], flags: ['Changed feature switches', 'control', '', 'client'], control: ['Changed mods or minimum version', 'control', '', 'client'], 'command:disableMod': ['Turned a mod off for', 'control', 'bad', 'client'], 'command:resync': ['Resynced', 'refresh', '', 'client'],
  site: ['Published website settings', 'website', '', 'website'], signIn: ['Signed in on the website', 'key', '', 'website'], passcode: ['Changed the passcode', 'key', '', 'website'], signOutAll: ['Signed out every other session', 'out', '', 'website']
};
const GROUPS = [['', 'Everything'], ['moderation', 'Moderation'], ['messages', 'Messages'], ['client', 'Client'], ['website', 'Website and sign-ins']];
const detail = (e) => (['grant', 'revoke'].includes(e.op) ? cosmetic(e.detail) : e.detail);
const row = (e, when) => { const [label, i, kind] = OPS[e.op] || [e.op, 'info', '']; return html`<div class="logrow"><span class="logicon ${kind}">${icon(i)}</span><p>${label}${e.target ? html` <strong>${e.target}</strong>` : ''}${e.detail ? html`<br><span class="muted">${detail(e)}</span>` : ''}</p><span class="subtle" title="${dateTime(e.at)}">${e.by} · ${when}</span></div>`; };
export const describe = (e) => row(e, ago(e.at));

let root, q = '', group = '', by = '';
const shown = () => (data.log || []).filter((e) => (!group || (OPS[e.op] || [])[3] === group) && (!by || e.by === by) && matches(q, e.by, e.op, e.target, e.detail, (OPS[e.op] || [])[0]));

export default {
  title: 'Activity',
  mount(el) {
    root = el; q = '';
    el.innerHTML = String(html`<p class="lead">Everything done with admin powers, here or in game. The newest 200 are shown.</p><div class="toolbar">${search('lq', 'Search by who, what or which player')}<select id="lBy" aria-label="Done by"></select><button id="lCsv">${icon('save')}Export</button></div><div class="toolbar" id="lGroup"></div><div class="card" id="log"></div>`);
    $('#lq', el).addEventListener('input', (e) => { q = e.target.value; this.update('log'); });
    $('#lBy', el).addEventListener('change', (e) => { by = e.target.value; this.update('log'); });
    on(el, 'click', '[data-group]', (b) => { group = b.dataset.group; this.update('log'); });
    $('#lCsv', el).onclick = () => { const list = shown(); download(`dragomir-activity-${new Date().toISOString().slice(0, 10)}.csv`, csv(['time', 'by', 'action', 'player', 'detail'], list.map((e) => [new Date(e.at).toISOString(), e.by, e.op, e.target, e.detail])), 'text/csv'); toast(`Saved ${list.length} entries`); };
  },
  update(what) {
    if (!['*', 'log'].includes(what)) return;
    paint($('#lBy', root), html`<option value="">Anyone</option>${[...new Set((data.log || []).map((e) => e.by))].sort().map((n) => html`<option${n === by ? html` selected` : ''}>${n}</option>`)}`);
    paint($('#lGroup', root), seg('group', GROUPS, group, 'Kind of action'));
    paint($('#log', root), state(data.log, errors.log, 'log', () => {
      const list = shown();
      if (!list.length) return data.log.length ? empty('Nothing matches', 'Try a different search or filter.', 'search') : empty('No admin actions yet', 'Bans, messages, gifts and switches are listed here as they happen.', 'activity');
      const today = new Date().toDateString(), yesterday = new Date(Date.now() - 864e5).toDateString();
      let day = '';
      return list.map((e) => { const d = new Date(e.at), key = d.toDateString(), head = key !== day; day = key; return html`${head && html`<h2 class="logday">${key === today ? 'Today' : key === yesterday ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>`}${row(e, clock(e.at))}`; });
    }));
  }
};
