// What can be done to players, for one or for many at once. Each one is its own request, so the server checks and logs
// every single one.
import { admin, plural, html, csv, download, cosmetic } from './lib.js';
import { ask, toast, progress, DURATIONS, durationName } from './ui.js';
import { data, load, isBehind } from './state.js';

const names = (list) => (list.length === 1 ? list[0].name : plural(list.length, 'player'));

/** Runs fn for everyone, a few at a time, and says how it went. Answers the ones it worked for. */
async function each(list, doing, done, fn, undo) {
  const ok = [], failed = [];
  const bar = list.length > 3 ? progress(`${doing} ${names(list)}…`, list.length) : null;
  const queue = [...list];
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try { await fn(p); ok.push(p); } catch (e) { failed.push({ p, why: e.message }); }
      bar?.step(ok.length + failed.length);
    }
  }));
  bar?.end();
  if (ok.length) toast(`${done} ${names(ok)}`, undo ? { undo: () => undo(ok) } : {});
  if (failed.length === 1) toast(`${failed[0].p.name}: ${failed[0].why}`, { bad: true });
  else if (failed.length) await ask({ title: `Didn't work for ${plural(failed.length, 'player')}`, action: 'OK', cancel: 'Close',
    body: html`${failed.slice(0, 12).map((f) => html`<div class="line"><strong>${f.p.name}</strong><span>${f.why}</span></div>`)}${failed.length > 12 ? `and ${failed.length - 12} more` : ''}` });
  load('players'); load('log');
  return ok;
}

const time = { name: 'hours', label: 'How long', type: 'select', options: DURATIONS };
const reason = { name: 'reason', label: 'Reason (only admins see it)', max: 120, placeholder: 'Optional' };
const splitAdmins = (list) => { const able = list.filter((p) => !p.admin); return { able, skipped: list.length - able.length }; };
const skipNote = (n) => (n ? html`<br><strong>${plural(n, 'admin')} will be skipped.</strong>` : '');

export async function ban(list) {
  const { able, skipped } = splitAdmins(list);
  if (!able.length) return toast('Admins can\'t be banned', { bad: true });
  const a = await ask({ title: `Ban ${names(able)}?`, danger: true, action: 'Ban', fields: [{ ...time, value: 0 }, reason],
    body: html`They're signed out within a minute and can't sign in until it ends. Friends, messages, parties, badge and cape stop working; the client itself keeps working.${skipNote(skipped)}` });
  if (!a) return undefined;
  const hours = Number(a.hours);
  return each(able, 'Banning', `Banned ${hours ? `for ${durationName(hours)}:` : 'permanently:'}`, (p) => admin('ban', { uuid: p.uuid, reason: a.reason, hours }), unbanNow);
}
const unbanNow = (list) => each(list, 'Unbanning', 'Unbanned', (p) => admin('unban', { uuid: p.uuid }));
export const unban = (list) => unbanNow(list.filter((p) => p.banned));

export async function mute(list) {
  const { able, skipped } = splitAdmins(list);
  if (!able.length) return toast('Admins can\'t be muted', { bad: true });
  const a = await ask({ title: `Mute ${names(able)}?`, action: 'Mute', fields: [{ ...time, value: 24 }, reason],
    body: html`They can't message friends or parties. They can still write to you with /dm.${skipNote(skipped)}` });
  if (!a) return undefined;
  const hours = Number(a.hours);
  return each(able, 'Muting', `Muted ${hours ? `for ${durationName(hours)}:` : 'permanently:'}`, (p) => admin('mute', { uuid: p.uuid, reason: a.reason, hours }), unmuteNow);
}
const unmuteNow = (list) => each(list, 'Unmuting', 'Unmuted', (p) => admin('unmute', { uuid: p.uuid }));
export const unmute = (list) => unmuteNow(list.filter((p) => p.muted));

export async function message(list) {
  const a = await ask({ title: `Message ${names(list)}`, action: 'Send', body: 'Shown in their chat as a message from Dragomir. Anyone offline gets it the next time they play.',
    fields: [{ name: 'text', label: 'Message', type: 'textarea', max: 256 }] });
  if (!a) return;
  await each(list, 'Messaging', 'Message sent to', (p) => admin('message', { uuid: p.uuid, text: a.text }));
  load('support');
}

export async function popup(list) {
  const a = await ask({ title: `Send a pop-up to ${names(list)}`, action: 'Send', body: 'Appears at their next check-in: within a minute while they play. Needs version 1.15 or newer.',
    fields: [{ name: 'text', label: 'Text', type: 'textarea', max: 256 }] });
  if (a) await each(list, 'Sending to', 'Pop-up queued for', (p) => admin('command', { uuid: p.uuid, type: 'toast', text: a.text }));
}

export async function give(list) {
  if (!data.unlocks) await load('unlocks');
  const a = await ask({ title: `Give ${names(list)} a cosmetic`, action: 'Give', body: 'They get a gift message. Giving it to someone who already has it changes nothing for them.',
    fields: [{ name: 'item', label: 'Cosmetic', type: 'select', options: (data.unlocks || []).map((i) => [i, cosmetic(i)]) }] });
  if (a) await each(list, 'Giving to', `${cosmetic(a.item)} given to`, (p) => admin('grant', { uuid: p.uuid, item: a.item }));
}

export const resync = (list) => each(list, 'Resyncing', 'Resync queued for', (p) => admin('command', { uuid: p.uuid, type: 'resync' }));

export async function makeAdmin(p, on) {
  const a = await ask({ title: on ? `Make ${p.name} an admin?` : `Take admin away from ${p.name}?`, action: on ? 'Make admin' : 'Take away', danger: !on,
    body: on ? 'They can see everyone online and message anyone, and use the admin tools in game. They can\'t make more admins.' : 'It applies within a minute.' });
  if (a) return each([p], '', on ? 'New admin:' : 'No longer an admin:', () => admin('setAdmin', { uuid: p.uuid, admin: on }));
  return undefined;
}

export async function resetProfile(p) {
  const a = await ask({ title: `Clear ${p.name}'s profile?`, danger: true, action: 'Clear', body: 'Removes their bio, status and shared setup code. This can\'t be undone.' });
  if (a) return each([p], '', 'Profile cleared:', () => admin('resetProfile', { uuid: p.uuid }));
  return undefined;
}

export function exportPlayers(list) {
  const cols = ['name', 'uuid', 'online', 'hidden', 'server', 'capeStyle', 'friends', 'playMs', 'version', 'firstSeen', 'lastSeen', 'banned', 'muted', 'admin', 'behind'];
  const rows = list.map((p) => cols.map((c) => (['firstSeen', 'lastSeen'].includes(c) ? (p[c] ? new Date(p[c]).toISOString() : '') : c === 'behind' ? isBehind(p) : p[c])));
  download(`dragomir-players-${new Date().toISOString().slice(0, 10)}.csv`, csv(cols, rows), 'text/csv');
  toast(`Saved ${plural(list.length, 'player')}`);
}
