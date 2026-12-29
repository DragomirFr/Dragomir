// Charts drawn as SVG from real numbers: a line (area) and columns. Both have a tooltip for the mouse, touch and the
// arrow keys, and every chart card can show the same numbers as a table.
import { html, paint, $ } from './lib.js';
import { tip } from './ui.js';

const L = 34, R = 10, T = 12, B = 24;

/** Whole-number steps: 0, 5, 10, 15 ... */
function scale(max) {
  const raw = Math.max(1, max) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw));
  const top = Math.max(step, Math.ceil(max / step) * step);
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

/**
 * points: [{ value (null = not known), label (for the tooltip), tick (under the axis, or '') }]
 * kind: 'line' or 'columns'; unit: "players"
 */
export function draw(el, { points, kind, unit, name }) {
  el._chart = { points, kind, unit, name };
  if (!el._watch) {
    el._watch = new ResizeObserver(() => { if (el._width !== el.clientWidth && el._chart) render(el); });
    el._watch.observe(el);
    wire(el);
  }
  render(el);
}

function render(el) {
  const { points, kind, unit, name } = el._chart;
  const w = el._width = el.clientWidth, h = el.clientHeight || 210;
  if (!w) return;
  const known = points.map((p) => p.value).filter((v) => v !== null);
  const max = Math.max(0, ...known), { top, ticks } = scale(max);
  const iw = w - L - R, ih = h - T - B, n = points.length;
  const x = (i) => L + (kind === 'columns' ? (i + 0.5) * iw / n : n > 1 ? i * iw / (n - 1) : iw / 2);
  const y = (v) => T + ih - v / top * ih;
  el._geometry = { x, y, n, w };
  let marks;
  if (kind === 'columns') {
    const bw = Math.max(2, Math.min(24, iw / n - 2));
    marks = points.map((p, i) => {
      if (!p.value) return '';
      const yy = y(p.value), r = Math.min(4, bw / 2, T + ih - yy), x0 = x(i) - bw / 2;
      return html`<path data-i="${i}" fill="var(--series)" d="M${x0} ${T + ih}V${yy + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${T + ih}z"/>`;
    });
  } else {
    // Gaps where nothing was known are left as gaps.
    const runs = [];
    points.forEach((p, i) => { if (p.value === null) return; if (i && points[i - 1].value !== null && runs.length) runs.at(-1).push(i); else runs.push([i]); });
    marks = runs.map((run) => {
      const line = run.map((i) => `${x(i).toFixed(1)} ${y(points[i].value).toFixed(1)}`).join('L');
      return html`<path d="M${line}L${x(run.at(-1))} ${T + ih}L${x(run[0])} ${T + ih}z" fill="var(--series)" opacity="0.12"/><path d="M${line}" fill="none" stroke="var(--series)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    });
  }
  const best = max > 0 ? points.findIndex((p) => p.value === max) : -1;
  const summary = max > 0 ? `${name}. Highest: ${max} ${unit}, ${points[best].label}. Use the arrow keys to read each point.` : `${name}. Nothing yet.`;
  // Keep tick labels from touching: at most one per 62 px.
  let last = -99;
  paint(el, html`<svg viewBox="0 0 ${w} ${h}" role="img" tabindex="0" aria-label="${summary}">
    ${ticks.map((t) => html`<line x1="${L}" x2="${w - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(${t ? '--grid' : '--axis'})"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`)}
    ${marks}
    ${points.map((p, i) => { if (!p.tick || x(i) - last < 62) return ''; last = x(i); return html`<text x="${Math.min(w - R - 16, Math.max(L + 10, x(i)))}" y="${h - 5}" text-anchor="middle">${p.tick}</text>`; })}
    ${best >= 0 && html`<text x="${Math.min(w - R - 8, Math.max(L + 8, x(best)))}" y="${y(max) - (kind === 'columns' ? 5 : 9)}" text-anchor="middle" style="fill:var(--ink);font-weight:650">${max}</text>`}
    <g class="cursor" visibility="hidden"><line y1="${T}" y2="${T + ih}" stroke="var(--axis)"/><circle r="5" fill="var(--series)" stroke="var(--surface)" stroke-width="2"/></g></svg>`);
}

function wire(el) {
  let at = -1;
  const show = (i) => {
    const { x, y, n } = el._geometry, { points, unit, kind } = el._chart;
    at = Math.max(0, Math.min(n - 1, i));
    const p = points[at], r = el.getBoundingClientRect(), g = $('.cursor', el);
    g.setAttribute('visibility', 'visible');
    const line = $('line', g), dot = $('circle', g);
    line.setAttribute('x1', x(at)); line.setAttribute('x2', x(at));
    line.setAttribute('visibility', kind === 'columns' ? 'hidden' : 'inherit');
    dot.setAttribute('visibility', kind === 'columns' || p.value === null ? 'hidden' : 'inherit');
    dot.setAttribute('cx', x(at)); dot.setAttribute('cy', y(p.value || 0));
    el.querySelectorAll('[data-i]').forEach((b) => b.setAttribute('opacity', Number(b.dataset.i) === at ? 1 : 0.45));
    tip(r.left + x(at), r.top + y(p.value || 0), p.value === null ? 'Not counted yet' : `${p.value} ${unit}`, p.label);
  };
  const hide = () => { at = -1; tip(); $('.cursor', el)?.setAttribute('visibility', 'hidden'); el.querySelectorAll('[data-i]').forEach((b) => b.removeAttribute('opacity')); };
  const nearest = (e) => {
    const { n, w } = el._geometry, px = e.clientX - el.getBoundingClientRect().left, f = (px - L) / (w - L - R);
    show(el._chart.kind === 'columns' ? Math.floor(f * n) : Math.round(f * (n - 1)));
  };
  el.addEventListener('pointermove', nearest);
  el.addEventListener('pointerdown', nearest);
  el.addEventListener('pointerleave', hide);
  el.addEventListener('focusin', () => { if (el.matches(':focus-visible') || $('svg:focus-visible', el)) show(el._chart.points.length - 1); });
  el.addEventListener('focusout', hide);
  el.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    show(at < 0 ? el._chart.points.length - 1 : at + step);
  });
}

export const asTable = ({ points, unit }) => html`<div class="charttable" tabindex="0"><table><thead><tr><th scope="col">When</th><th scope="col">${unit.replace(/^./, (c) => c.toUpperCase())}</th></tr></thead>
  <tbody>${[...points].reverse().filter((p) => p.value !== null).map((p) => html`<tr><td>${p.label}</td><td class="n">${p.value}</td></tr>`)}</tbody></table></div>`;

/** A tiny trend beside a number. The text next to it says the same, so it's hidden from screen readers. */
export function spark(values) {
  const max = Math.max(1, ...values), n = values.length;
  if (n < 2) return '';
  const pts = values.map((v, i) => [2 + i / (n - 1) * 78, 27 - v / max * 23]);
  return html`<svg class="spark" viewBox="0 0 84 30" aria-hidden="true"><path d="M${pts.map((p) => p.map((c) => c.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="var(--series)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3" fill="var(--series)"/></svg>`;
}
