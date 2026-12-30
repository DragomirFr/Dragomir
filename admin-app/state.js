// Everything the pages show, loaded from the server and kept here. Pages redraw when something they use changes.
import { admin, memory, DAY, compareVersions } from './lib.js';

export const data = { players: null, support: null, bugs: null, log: null, stats: null, usage: null, notices: null, control: null, unlocks: null,
  site: null, security: null, latest: null };
export const errors = {};
export const status = { updated: 0, busy: 0 };

const LOADERS = {
  players: async () => (await admin('players')).players,
  support: async () => (await admin('support')).messages,
  bugs: async () => (await admin('bugs')).bugs,
  log: async () => (await admin('log')).log || [],
  stats: () => admin('stats'),
  usage: () => admin('usage'),
  notices: () => admin('getNotices'),
  control: async () => { const c = await admin('getControl'); return { blockedMods: c.blockedMods || [], minVersion: c.minVersion || null, lecternServers: c.lecternServers || [] }; },
  unlocks: async () => (await admin('unlocks')).items,
  site: () => admin('siteGet'),
  security: () => admin('security'),
  latest: async () => { const r = await fetch('/client/latest.json', { cache: 'no-store' }); if (!r.ok) throw new Error('No version list'); return r.json(); }
};

const listeners = new Set();
export const listen = (fn) => listeners.add(fn);
export const emit = (name) => listeners.forEach((fn) => fn(name));

const turn = {};
/** Loads one thing again. A slow old answer never replaces a newer one, and a failure keeps what was there. */
export async function load(name) {
  const mine = turn[name] = (turn[name] || 0) + 1;
  try {
    const value = await LOADERS[name]();
    if (turn[name] !== mine) return;
    data[name] = value;
    delete errors[name];
    if (name === 'players') status.updated = Date.now();
  } catch (e) {
    if (turn[name] !== mine) return;
    errors[name] = e.message;
  }
  emit(name);
}

const OFTEN = ['players', 'support', 'bugs', 'log'];
const NOW_AND_THEN = ['stats', 'notices', 'control', 'usage', 'latest', 'security', 'site'];
export async function refresh(everything = false) {
  status.busy++; emit('busy');
  await Promise.all([...OFTEN, ...(everything ? NOW_AND_THEN : [])].map(load));
  status.busy--; emit('busy');
}

// ---------------------------------------------------------------- worked out from it

export const isNew = (p) => !!p.firstSeen && Date.now() - p.firstSeen < 7 * DAY;
export const isActive = (p) => p.online || (!!p.lastSeen && Date.now() - p.lastSeen < DAY);
/** The newest client version for each Minecraft version (from /client/latest.json): Map { "1.71.0" => "26.4.1" }. */
export const newest = () => new Map(data.latest ? [[data.latest.client189, '1.8.9'], [data.latest.client, '26.3'], [data.latest.client264, '26.4.1']].filter(([v]) => v) : []);
/** Running a version that isn't the newest one for any Minecraft version. */
export const isBehind = (p) => !!p.version && newest().size > 0 && !newest().has(p.version);
export const find = (uuid) => (data.players || []).find((p) => p.uuid === uuid);
export const byName = (name) => (data.players || []).find((p) => p.name.toLowerCase() === String(name || '').trim().toLowerCase());
export const versions = () => [...new Set((data.players || []).map((p) => p.version).filter(Boolean))].sort((a, b) => compareVersions(b, a));

// Things being deleted that can still be undone: hidden straight away, sent a few seconds later.
export const hiddenKeys = new Set();
export const messages = () => data.support && data.support.filter((m) => !hiddenKeys.has(m.key));
export const reports = () => data.bugs && data.bugs.filter((b) => !hiddenKeys.has(b.key));

/** The inbox as conversations, newest first; messages in each run oldest to newest. */
export function threads() {
  const all = new Map();
  for (const m of messages() || []) {
    const uuid = m.reply ? m.to : m.from;
    if (!all.has(uuid)) all.set(uuid, { uuid, name: (find(uuid) || {}).name || (m.reply ? m.toName : m.name) || '?', messages: [] });
    all.get(uuid).messages.unshift(m);
  }
  return [...all.values()].map((t) => ({ ...t, last: t.messages.at(-1), unread: unreadIn(t.messages, t.uuid) }));
}

// What's been read is remembered in this browser: everything up to a time, plus later times per conversation.
const SEEN = 'dragomir_client_admin_seen', SEEN_BY = 'dragomir_admin_seen_threads';
// Answering counts as reading too.
const unreadIn = (list, uuid) => { const from = Math.max(Number(memory.get(SEEN, 0)), memory.get(SEEN_BY, {})[uuid] || 0, ...list.filter((m) => m.reply).map((m) => m.at)); return list.filter((m) => !m.reply && m.at > from).length; };
export const unreadCount = () => threads().reduce((n, t) => n + t.unread, 0);
export function markRead(uuid) {
  const last = Math.max(0, ...(messages() || []).filter((m) => !m.reply && m.from === uuid).map((m) => m.at));
  const seen = memory.get(SEEN_BY, {});
  if (!last || (seen[uuid] || 0) >= last) return;
  memory.set(SEEN_BY, { ...seen, [uuid]: last });
  emit('support');
}
export function markAllRead() { memory.set(SEEN, Date.now()); memory.set(SEEN_BY, {}); emit('support'); }
export const freshBugs = () => (reports() || []).filter((b) => Date.now() - b.at < DAY).length;
