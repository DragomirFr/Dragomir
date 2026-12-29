// The dashboard. Every number is counted from what the server sent; nothing is estimated.
import { $, html, paint, on, ago, left, played, num, plural, clock, shortDate, cosmetic, memory, compareVersions, HOUR, DAY } from '../lib.js';
import { avatar, icon, seg, state, empty, bars } from '../ui.js';
import { draw, asTable, spark } from '../charts.js';
import { data, errors, status, isNew, isActive, isBehind, unreadCount, freshBugs, newest } from '../state.js';
import { describe } from './activity.js';

let root, days = 30;
const tables = { online: false, joins: false };
const count = (list, of) => { const n = {}; for (const x of list) { const k = of(x); if (k) n[k] = (n[k] || 0) + 1; } return Object.entries(n).map(([label, c]) => ({ label, count: c })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)); };
const midnight = (back) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d.getTime(); };
const dayName = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

function joins(n) {
  const starts = Array.from({ length: n }, (_, i) => midnight(n - 1 - i)), out = new Array(n).fill(0);
  for (const p of data.players || []) if (p.firstSeen >= starts[0]) { let i = n - 1; while (i > 0 && p.firstSeen < starts[i]) i--; out[i]++; }
  return { starts, out };
}

function onlinePoints(n) {
  const { online, hour } = data.stats, keys = Object.keys(online).map(Number);
  const first = keys.length ? Math.min(...keys) : hour + 1;
  if (n === 7) return Array.from({ length: 168 }, (_, i) => {
    const h = hour - 167 + i, t = h * HOUR, at = new Date(t);
    return { value: h < first ? null : online[h] || 0, label: `${dayName(t)}, ${clock(t)}`, tick: at.getHours() === 12 ? at.toLocaleDateString(undefined, { weekday: 'short' }) : '' };
  });
  return Array.from({ length: n }, (_, i) => {
    const from = midnight(n - 1 - i) / HOUR, to = i === n - 1 ? hour + 1 : midnight(n - 2 - i) / HOUR;
    let best = null;
    for (let h = Math.floor(from); h < to; h++) if (h >= first) best = Math.max(best || 0, online[h] || 0);
    return { value: best, label: dayName(from * HOUR), tick: shortDate(from * HOUR) };
  });
}

function chartCard(which, title, note, chart, el) {
  const card = $(`#${which}`, el);
  if (!$('.cardhead', card)) card.innerHTML = String(html`<div class="cardhead"><div><h2>${title}</h2><p class="muted" data-note></p></div><button class="icon small" data-table="${which}" aria-label="Show ${title} as a table" title="Show as a table">${icon('table')}</button></div><div data-chart></div>`);
  $('[data-note]', card).textContent = note;
  $('[data-table]', card).setAttribute('aria-pressed', tables[which]);
  const box = $('[data-chart]', card);
  box.className = tables[which] ? '' : 'chart';
  if (tables[which]) { box._chart = null; paint(box, asTable(chart)); } else draw(box, chart);
}

export default {
  title: 'Overview',
  mount(el) {
    root = el;
    days = memory.get('dragomir_admin_days', 30);
    el.innerHTML = String(html`<div class="attention" id="attention"></div><div class="tiles" id="tiles"></div><div class="card facts4" id="more"></div>
      <div class="toolbar"><div id="range"></div></div>
      <div class="grid"><section class="card s6" id="online"></section><section class="card s6" id="joins"></section>
        <section class="card s4"><div class="cardhead"><h2>Online now</h2><a class="quiet" href="#players">See all</a></div><div id="ovOnline"></div></section>
        <section class="card s4"><div class="cardhead"><h2>Servers being played</h2></div><div id="ovServers"></div></section>
        <section class="card s4"><div class="cardhead"><h2>Versions</h2></div><p class="subtle">Online or played in the last 7 days</p><div id="ovVersions"></div></section>
        <section class="card s4"><div class="cardhead"><h2>Last played</h2></div><div id="ovSeen"></div></section>
        <section class="card s4"><div class="cardhead"><h2>Most time played</h2></div><div id="ovTop"></div></section>
        <section class="card s4"><div class="cardhead"><h2>Newest players</h2></div><div id="ovNew"></div></section>
        <section class="card s7"><div class="cardhead"><h2>Latest activity</h2><a class="quiet" href="#activity">See all</a></div><div id="ovLog"></div></section>
        <section class="card s5"><div class="cardhead"><h2>Favourite capes</h2></div><div id="ovCapes"></div></section></div>
      <p class="subtle" style="margin-top:16px">Online means the game checked in during the last 2½ minutes. Players appearing offline are told that admins can still see them.</p>`);
    on(el, 'click', '[data-days]', (b) => { days = Number(b.dataset.days); memory.set('dragomir_admin_days', days); this.update('*'); });
    on(el, 'click', '[data-table]', (b) => { tables[b.dataset.table] = !tables[b.dataset.table]; paint($(`#${b.dataset.table} [data-chart]`, el), ''); this.update('*'); });
  },
  update() {
    const el = root, all = data.players;
    const on = (all || []).filter((p) => p.online);

    // Only things that really need a look.
    const alerts = [];
    if (data.security?.databaseOpen) alerts.push(['bad', 'shield', 'The database can be read by anyone on the internet', 'Its rules need to be published in Firebase. It takes about two minutes.', 'settings', 'How to fix']);
    if (data.site?.config?.pages?.maintenanceMode) alerts.push(['', 'warn', 'The website is in maintenance mode', 'Visitors only see the maintenance message.', 'website', 'Change']);
    if (unreadCount()) alerts.push(['info', 'inbox', `${plural(unreadCount(), 'unread message')}`, 'From players, sent with /dm.', 'inbox', 'Read']);
    if (freshBugs()) alerts.push(['info', 'bugs', `${plural(freshBugs(), 'bug report')} in the last 24 hours`, '', 'bugs', 'Look']);
    if (data.notices?.announcement) alerts.push(['info', 'announce', `Announcement showing for ${left(data.notices.announcement.until)} more`, `“${data.notices.announcement.text}”`, 'announce', 'Manage']);
    if (errors.players && all) alerts.push(['bad', 'warn', 'Couldn\'t refresh', `${errors.players}. Showing what was there ${ago(status.updated)}.`, 'overview', '']);
    paint($('#attention', el), alerts.map(([kind, i, title, text, to, label]) => html`<div class="notice ${kind}">${icon(i)}<div><strong>${title}</strong>${text && html`<div class="muted clip">${text}</div>`}</div>${label && html`<a class="btn small" href="#${to}">${label}</a>`}</div>`));
    $('#attention', el).hidden = !alerts.length;

    const tile = (label, value, sub, extra, to) => html`<button class="card tile" data-show="${to}"><span class="label">${label}</span><span class="value">${value}</span><span class="sub">${sub}</span>${extra}</button>`;
    const jc = $('#joins', el);
    if (!all) {
      jc._empty = true;
      paint(jc, html`<div class="cardhead"><h2>New players</h2></div>${state(null, errors.players, 'players')}`);
      paint($('#tiles', el), errors.players ? html`<div class="card" style="grid-column:1/-1">${state(null, errors.players, 'players')}</div>` : [1, 2, 3, 4].map(() => html`<div class="card">${state(null, '', '')}</div>`));
    } else {
      if (jc._empty) { jc._empty = false; jc.innerHTML = ''; }
      const fresh = all.filter(isNew).length, before = all.filter((p) => p.firstSeen >= Date.now() - 14 * DAY && p.firstSeen < Date.now() - 7 * DAY).length;
      const active = all.filter(isActive).length, hidden = on.filter((p) => p.hidden).length;
      const last24 = data.stats ? Array.from({ length: 24 }, (_, i) => data.stats.online[data.stats.hour - 23 + i] || 0) : [];
      const j = joins(14).out;
      paint($('#tiles', el), html`${tile('Online now', num(on.length), hidden ? `${hidden} appearing offline` : 'Nobody is hiding', last24.some(Boolean) ? spark(last24) : '', 'online')}
        ${tile('Played in the last 24 hours', num(active), all.length ? `${Math.round(active / all.length * 100)}% of all players` : '', '', 'active')}
        ${tile('New this week', num(fresh), fresh === before ? 'Same as the week before' : html`<span class="${fresh > before ? 'up' : ''}">${fresh > before ? '+' : '−'}${Math.abs(fresh - before)}</span> against the week before`, spark(j), 'new')}
        ${tile('Players in total', num(all.length), all.length ? `${plural(all.filter((p) => isBehind(p) && isActive(p)).length, 'active player')} not on a newest version` : '', '', 'all')}`);
      paint($('#more', el), html`<div><strong>${num(Math.round(all.reduce((t, p) => t + (p.playMs || 0), 0) / HOUR))}</strong><span>Hours played by everyone</span></div><div><strong>${all.filter((p) => p.admin).length}</strong><span>Admins</span></div>
        <div><strong>${all.filter((p) => p.banned).length}</strong><span>Banned now</span></div><div><strong>${all.filter((p) => p.muted).length}</strong><span>Muted now</span></div>`);
      const j2 = joins(days);
      chartCard('joins', 'New players', `${plural(j2.out.reduce((a, b) => a + b, 0), 'player')} joined in ${days} days`, { kind: 'columns', unit: 'new players', name: `New players per day, last ${days} days`, points: j2.out.map((value, i) => ({ value, label: dayName(j2.starts[i]), tick: shortDate(j2.starts[i]) })) }, el);
    }
    $('#more', el).hidden = !all;
    paint($('#range', el), seg('days', [[7, '7 days'], [30, '30 days'], [60, '60 days']], days, 'Time range for both charts'));

    const oc = $('#online', el);
    if (data.stats && Object.keys(data.stats.online).length) {
      if (oc._empty) { oc._empty = false; oc.innerHTML = ''; }
      const first = Math.min(...Object.keys(data.stats.online).map(Number)) * HOUR;
      chartCard('online', 'Most players online', `${days === 7 ? 'At the same time, each hour' : 'At the same time, each day'}${first > Date.now() - days * DAY ? `. Counting since ${shortDate(first)}` : ''}`, { kind: 'line', unit: 'online', name: `Most players online, last ${days} days`, points: onlinePoints(days) }, el);
    } else {
      oc._empty = true;
      paint(oc, html`<div class="cardhead"><h2>Most players online</h2></div>${data.stats ? empty('Counting has just started', 'The busiest moment of every hour shows up here from now on.', 'activity') : state(null, errors.stats, 'stats')}`);
    }

    const list = (id, show) => paint($(`#${id}`, el), state(all, errors.players, 'players', show));
    const person = (p, right) => html`<div class="line"><span class="who">${avatar(p.name, p.uuid, 30, p.online)}<button class="link clip" data-player="${p.uuid}">${p.name}</button>${p.online && p.hidden ? html`<span class="tag">Hidden</span>` : ''}</span><span class="muted clip num">${right}</span></div>`;
    const nobody = html`<p class="muted">Nobody is online right now.</p>`;
    list('ovOnline', () => (on.length ? html`${on.slice(0, 7).map((p) => person(p, p.server || 'In the menus'))}${on.length > 7 ? html`<p class="subtle" style="margin-top:9px">and ${on.length - 7} more</p>` : ''}` : nobody));
    list('ovServers', () => (on.length ? bars(count(on, (p) => p.server || 'In the menus').slice(0, 7)) : nobody));
    list('ovVersions', () => {
      const recent = all.filter((p) => p.version && (p.online || Date.now() - p.lastSeen < 7 * DAY)), latest = newest();
      const v = count(recent, (p) => p.version).sort((a, b) => compareVersions(b.label, a.label));
      return v.length ? bars(v.slice(0, 7).map((x) => ({ ...x, label: html`${x.label} ${latest.has(x.label) && html`<span class="tag good">Newest for ${latest.get(x.label)}</span>`}` })), recent.length) : html`<p class="muted">No versions reported yet.</p>`;
    });
    list('ovSeen', () => {
      if (!all.length) return html`<p class="muted">No players yet.</p>`;
      const age = (p) => (p.online ? 0 : Date.now() - (p.lastSeen || 0));
      const parts = [['Last 24 hours', (a) => a < DAY, 1], ['Last 7 days', (a) => a >= DAY && a < 7 * DAY, 0.68], ['Last 30 days', (a) => a >= 7 * DAY && a < 30 * DAY, 0.42], ['Longer ago', (a) => a >= 30 * DAY, 0.2]].map(([label, test, o]) => ({ label, o, n: all.filter((p) => test(age(p))).length }));
      return html`<div class="sharebar" role="img" aria-label="${parts.map((p) => `${p.label}: ${p.n}`).join(', ')}">${parts.filter((p) => p.n).map((p) => html`<i style="flex:${p.n};opacity:${p.o}"></i>`)}</div>
        <div class="legend">${parts.map((p) => html`<div><i style="background:var(--series);opacity:${p.o}"></i>${p.label}<b>${p.n}</b></div>`)}</div>`;
    });
    list('ovTop', () => { const top = [...all].filter((p) => p.playMs).sort((a, b) => b.playMs - a.playMs).slice(0, 7); return top.length ? top.map((p) => person(p, played(p.playMs))) : html`<p class="muted">No play time yet.</p>`; });
    list('ovNew', () => { const n = [...all].filter((p) => p.firstSeen).sort((a, b) => b.firstSeen - a.firstSeen).slice(0, 7); return n.length ? n.map((p) => person(p, ago(p.firstSeen))) : html`<p class="muted">No players yet.</p>`; });
    list('ovCapes', () => { const c = count(all, (p) => p.capeStyle && cosmetic(p.capeStyle)).slice(0, 7); return c.length ? bars(c) : html`<p class="muted">Nobody is wearing a cape yet.</p>`; });
    paint($('#ovLog', el), state(data.log, errors.log, 'log', (log) => (log.length ? log.slice(0, 6).map(describe) : html`<p class="muted">No admin actions yet.</p>`)));
  }
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-show]'); if (b) { memory.set('dragomir_admin_filter', { show: b.dataset.show }); location.hash = '#players'; } });
