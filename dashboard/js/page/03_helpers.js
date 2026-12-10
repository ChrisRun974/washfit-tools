/*==============================================================================
 * PAGE SCRIPT, PART 3: small helpers used everywhere
 * Language and number formatting (t, pct, num, signed, mon), colour of a score band
 * (scBand: red below 33, amber below 66, green from 66), DOM shortcuts ($, el),
 * access to tables (rows, status), JMP chips, tooltips and chart legends.
 ==============================================================================*/
const lang = () => { const p = dash.params().lang; return ['en','nl','es','fr'].includes(p) ? p : 'en'; };
const t = (k, vars) => { let s = (T[lang()][k] ?? T.en[k] ?? k); if (vars) Object.entries(vars).forEach(([a, b]) => { s = s.split('{' + a + '}').join(b); }); return s; };
/* text field of a record in the current language, falling back to English then Dutch */
const lt = (r, f) => (r ? (r[f + '_' + lang()] || r[f + '_en'] || r[f + '_nl'] || '') : '');
const loc = () => ({ nl: 'nl-NL', es: 'es-419', fr: 'fr-FR', pt: 'pt-BR' }[lang()] || 'en-GB');
const pct = (v) => (v == null ? '—' : new Intl.NumberFormat(loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v) + '%');
const pct0 = (v) => (v == null ? '—' : Math.round(v) + '%');
const num = (v) => (v == null ? '—' : new Intl.NumberFormat(loc()).format(v));
const signed = (v, unit) => (v == null ? '' : (v > 0 ? '+' : v < 0 ? '−' : '±') + new Intl.NumberFormat(loc(), { maximumFractionDigits: 1 }).format(Math.abs(v)) + (unit ? ' ' + unit : ''));
const mon = (d) => (d ? new Intl.DateTimeFormat(loc(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d)) : '—');
const dname = (k) => t('d_' + k);
const color = (i) => dash.colors[i % dash.colors.length];
const DCOL = { water: 0, san: 1, hcw: 2, hh: 3, ec: 4, en: 5, mg: 6 };
const scBand = (v) => (v == null ? null : v < 33 ? 0 : v < 66 ? 1 : 2);
const colorKpiOverall = (eid, v) => { const kpi = $(eid) && $(eid).closest('.wf-kpi'); if (!kpi) return; const b = scBand(v); kpi.style.borderTopColor = b == null ? '' : scVar(b); };
const scVar = (b) => ['var(--sc0)', 'var(--sc1)', 'var(--sc2)'][b];
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; };
const status = (id) => dash.data(id).status;
const failed = (ids) => ids.some((i) => status(i) === 'error');
const mark = (e, src, field, where) => { e.dataset.source = src; if (field) e.dataset.field = field; if (where) e.dataset.where = where; else delete e.dataset.where; return e; };
const enc = encodeURIComponent;
const fail = (box) => { box.replaceChildren(el('div', 'wf-fail', 'Failed to load')); };
const chip = (lvl) => { const c = el('span', 'wf-chip lv-' + (lvl || 'na'), t('jmp_' + (lvl || 'na'))); return c; };

/* tooltip */
function tip(box) {
  let tp = box.querySelector(':scope > .wf-tip');
  if (!tp) { tp = el('div', 'wf-tip'); tp.hidden = true; box.appendChild(tp); }
  return {
    show(ev, title, lines) {
      tp.replaceChildren(el('div', 'wf-tip-t', title));
      lines.forEach(([c, l, v]) => { const r = el('div', 'wf-tip-r'); if (c) { const s = el('span', 'wf-sw'); s.style.background = c; s.style.flex = 'none'; r.appendChild(s); } r.append(el('span', null, l), el('b', null, v)); tp.appendChild(r); });
      tp.hidden = false;
      const bb = box.getBoundingClientRect(); const tw = tp.offsetWidth, th = tp.offsetHeight;
      let x = ev.clientX - bb.left + 12, y = ev.clientY - bb.top + 12;
      if (x + tw > bb.width) x = Math.max(0, ev.clientX - bb.left - tw - 12);
      if (y + th > Math.max(bb.height, th + 4)) y = Math.max(0, ev.clientY - bb.top - th - 12);
      tp.style.left = x + 'px'; tp.style.top = y + 'px';
    },
    hide() { tp.hidden = true; },
  };
}
const legend = (box, items) => { box.replaceChildren(...items.map(([c, l, dashed]) => { const s = el('span'); const sw = el('i', 'wf-sw'); if (dashed) { sw.style.background = 'none'; sw.style.border = '1.5px dashed ' + c; } else sw.style.background = c; s.append(sw, document.createTextNode(l)); return s; })); };
