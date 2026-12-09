/*==============================================================================
 * PAGE SCRIPT, PART 8: Step 3, risk assessment
 * Every indicator scored 0 or 1 is a problem. The team rates severity (0-10) and
 * likelihood (0-10); risk score = severity + likelihood (0-20).
 * RK_HIGH and RK_MED below set the high / medium / low thresholds for the whole tool.
 * renderRisk() draws the ranked list, the risk profile by domain and rkMatrix() the
 * severity x likelihood chart. Problems not yet scored are shown as "not scored".
 ==============================================================================*/
/* ---------- Step 3 · risk assessment ---------- */
// Additive scoring (WASH FIT Module 4, corrected): risk = severity (0–10) + likelihood (0–10), max 20.
// Bands: High ≥ 15 · Medium 7–14 · Low ≤ 6.
// Risk score = severity (0-10) + likelihood (0-10). Thresholds used everywhere in the tool:
// high from RK_HIGH, medium from RK_MED, low below. Change them here only.
const RK_HIGH = 15, RK_MED = 7;
const rkLevel = (v) => (v == null ? 'none' : v >= RK_HIGH ? 'high' : v >= RK_MED ? 'medium' : 'low');
const RK_VAR = { high: 'var(--rk-high)', medium: 'var(--rk-med)', low: 'var(--rk-low)', none: 'var(--color-border-line)' };
const RK_ICON = { high: '▲', medium: '■', low: '▼', none: '○' };
const RK_TOP = 15;
let rkShowAll = false, rkLastId = null;

const rkChip = (lvl) => el('span', 'wf-chip rk-' + lvl, RK_ICON[lvl] + ' ' + (lvl === 'none' ? t('rk_none_lvl') : t('rk_' + lvl)));
const indLabel = (c) => { const i = IND_LABELS[c]; return i ? (lang() === 'nl' && i.nl ? i.nl : i.l) : c; };
const codeTxt = (c) => c.replace(/_/g, '');

function rkTip(box) {
  let tp = box.querySelector(':scope > .wf-tip.rk-tip');
  if (!tp) { tp = el('div', 'wf-tip rk-tip'); tp.hidden = true; box.appendChild(tp); }
  return {
    show(ev, nodes) {
      tp.replaceChildren(...nodes); tp.hidden = false;
      const bb = box.getBoundingClientRect(); const tw = tp.offsetWidth, th = tp.offsetHeight;
      let x = ev.clientX - bb.left + 14, y = ev.clientY - bb.top + 14;
      if (x + tw > bb.width) x = Math.max(0, ev.clientX - bb.left - tw - 14);
      if (ev.clientY + th + 20 > window.innerHeight) y = Math.max(0, ev.clientY - bb.top - th - 14);
      tp.style.left = x + 'px'; tp.style.top = y + 'px';
    },
    hide() { tp.hidden = true; },
  };
}

function rkTipNodes(r) {
  const nl = lang() === 'nl';
  const out = [el('div', 'wf-tip-t', codeTxt(r.indicator) + ' · ' + dname(r.domain)), el('div', 'rk-tip-h', nl ? r.problem_nl : r.problem_en)];
  const row = (l, v) => { const d = el('div', 'wf-tip-r'); d.append(el('span', null, l), el('b', null, v)); return d; };
  out.push(row(t('rk_ws'), r.score === 0 ? t('sc0') : t('sc1')));
  out.push(row(t('rk_sev'), r.severity + ' / 10'));
  out.push(row(t('rk_lik'), r.likelihood + ' / 10'));
  out.push(row(t('rk_risk'), r.risk + ' / 20 · ' + t('rk_' + r.level)));
  const p = (k, txt) => { if (!txt) return; const d = el('div', 'rk-tip-p'); d.append(el('b', null, t(k) + ' '), document.createTextNode(txt)); out.push(d); };
  p('rk_cons', nl ? r.consequence_nl : r.consequence_en);
  p('rk_why', nl ? r.lik_note_nl : r.lik_note_en);
  p('rk_obs', nl ? (r.obs_nl || r.obs_en) : (r.obs_en || r.obs_nl));
  if (r.climate) out.push(el('div', 'rk-tip-p', '☂ ' + t('rk_clim_l')));
  return out;
}

function rkPills(box, items, cur, param) {
  const ex = box.querySelectorAll('button');
  if (box.dataset.lang === lang() && ex.length === items.length && [...ex].every((b, i) => b.dataset.k === items[i][0])) {
    ex.forEach((b, i) => { b.setAttribute('aria-pressed', String(items[i][0] === cur)); b.lastChild.textContent = items[i][2] != null ? ' ' + items[i][2] : ''; });
    return;
  }
  box.dataset.lang = lang();
  box.replaceChildren(el('span', 'wf-meta', items.label || ''));
  items.forEach(([k, l, n]) => {
    const b = el('button', null, l); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === cur));
    b.appendChild(el('small', 'rk-n', n != null ? ' ' + n : ''));
    b.addEventListener('click', () => dash.setParams({ [param]: k })); box.appendChild(b);
  });
}

function renderRisk(id) {
  const kpis = $('s-risk-kpis'), listBox = $('s-risk-list'), domBox = $('s-risk-dombars'), mxBox = $('s-risk-matrix');
  const more = $('s-risk-more'), tools = $('s-risk-tools');
  if (rkLastId !== id) { rkShowAll = false; rkLastId = id; }
  [kpis, listBox, domBox, mxBox, tools].forEach((b) => b.replaceChildren());
  more.hidden = true;
  const all = rows('risk_scores');
  if (failed(['risk_scores'])) { fail(listBox); return; }
  const ind = rows('indicator_scores') || [];
  const lastR = wfLatestRound(id);
  if (lastR != null) wfEnsureProblems(id, lastR);
  const inRound = (r) => r.facility_id === id && String(r.round) === String(lastR);
  const mine = (all || []).filter((r) => inRound(r) && !r.na).map((r) => { const ok = r.severity != null && r.likelihood != null; const risk = ok ? r.severity + r.likelihood : null; return { ...r, src: r, risk, level: ok ? rkLevel(risk) : 'none' }; });
  const naRows = (all || []).filter((r) => inRound(r) && r.na);
  const nGaps = ind.filter((r) => r.facility_id === id && String(r.round) === String(lastR) && (r.score === 0 || r.score === 1)).length;
  const editing = WF_EDIT.risk;

  const p = dash.params();
  const kdom = p.kdom === 'all' || DOMS.includes(p.kdom) ? p.kdom : 'all';
  const kord = ['risk', 'severity', 'likelihood'].includes(p.kord) ? p.kord : 'risk';
  const klev = ['all', 'high', 'medium', 'low', 'none'].includes(p.klev) ? p.klev : 'all';

  // filters (always drawn so the layout is stable)
  const cnt = (k) => mine.filter((r) => k === 'all' || r.domain === k).length;
  const di = [['all', t('rk_all'), cnt('all')], ...DOMS.map((k) => [k, dname(k), cnt(k)])]; di.label = t('domain') + ':';
  rkPills($('s-risk-dom'), di, kdom, 'kdom');
  const oi = [['risk', t('rk_risk'), null], ['severity', t('rk_sev'), null], ['likelihood', t('rk_lik'), null]]; oi.label = t('sort') + ':';
  rkPills($('s-risk-ord'), oi, kord, 'kord');
  const inDom = mine.filter((r) => kdom === 'all' || r.domain === kdom);
  const nNone = inDom.filter((r) => r.level === 'none').length;
  const li = [['all', t('rk_all'), inDom.length], ...['high', 'medium', 'low'].map((l) => [l, RK_ICON[l] + ' ' + t('rk_' + l), inDom.filter((r) => r.level === l).length])];
  if (nNone || klev === 'none') li.push(['none', RK_ICON.none + ' ' + t('rk_none_lvl'), nNone]);
  li.label = t('rk_show') + ':';
  rkPills($('s-risk-lev'), li, klev, 'klev');

  // tools: edit mode
  if (mine.length || naRows.length) {
    const b = el('button', 'wf-btn ' + (editing ? 'wf-btn-primary' : 'wf-btn-ghost') + ' pl-btn', editing ? '✓ ' + t('ed_done') : '✎ ' + t('rk_edit'));
    b.type = 'button'; b.addEventListener('click', () => { WF_EDIT.risk = !WF_EDIT.risk; wfRerender(id); });
    tools.append(b, el('span', 'wf-meta', editing ? t('rk_edit_hint') : (nNone ? t('rk_k_todo', { n: nNone }) : '')));
  }

  if (!mine.length) { listBox.appendChild(el('p', 'wf-empty', t('no_gaps'))); return; }

  // KPI tiles
  const kp = (cls, lab, v, sub) => { const k = el('div', 'wf-kpi ' + cls); k.append(el('div', 'wf-kpi-l', lab)); const vv = el('div', 'wf-kpi-v'); vv.appendChild(el('span', null, v)); k.append(vv, el('div', 'wf-kpi-s', sub || '')); return k; };
  const byL = (l) => inDom.filter((r) => r.level === l).length;
  const domTxt = kdom === 'all' ? t('rk_alldom') : dname(kdom);
  kpis.append(
    kp('kc-red', RK_ICON.high + ' ' + t('rk_high') + ' (≥' + RK_HIGH + ')', String(byL('high')), t('rk_k_high')),
    kp('kc-yellow', RK_ICON.medium + ' ' + t('rk_medium') + ' (' + RK_MED + '–' + (RK_HIGH - 1) + ')', String(byL('medium')), t('rk_k_med')),
    kp('kc-low', RK_ICON.low + ' ' + t('rk_low') + ' (≤' + (RK_MED - 1) + ')', String(byL('low')), t('rk_k_low')),
    kp('kc-overall', t('rk_k_n'), (inDom.length - nNone) + ' / ' + inDom.length, domTxt + (nNone ? ' · ' + t('rk_k_todo', { n: nNone }) : (kdom === 'all' ? ' · ' + t('rk_k_of', { n: nGaps }) : ''))),
  );

  { const lg = $('s-risk-leg'); lg.replaceChildren();
    const it = (cls, txt) => { const sp = el('span'); const sw = el('i', 'wf-sw'); sw.style.background = 'var(--color-fg-muted)'; if (cls) sw.style.opacity = .45; sw.style.width = '14px'; sp.append(sw, document.createTextNode(txt)); return sp; };
    lg.append(it(0, t('rk_sev') + ' (0–10)'), it(1, '+ ' + t('rk_lik') + ' (0–10)'), el('span', null, '☂ ' + t('rk_clim_s'))); }
  // ranked list
  const inPlan = plInPlan(id);
  const nz = (v) => (v == null ? -1 : v);
  const ordKey = { risk: (r) => nz(r.risk), severity: (r) => nz(r.severity), likelihood: (r) => nz(r.likelihood) }[kord];
  const tie = (a, b) => nz(b.risk) - nz(a.risk) || nz(b.severity) - nz(a.severity) || a.score - b.score || d3.ascending(a.indicator, b.indicator);
  const sorted = inDom.filter((r) => klev === 'all' || r.level === klev).sort((a, b) => ordKey(b) - ordKey(a) || tie(a, b));
  const shown = (rkShowAll || editing) ? sorted : sorted.slice(0, RK_TOP);
  const tt = rkTip(listBox);
  const head = el('div', 'rk-row rk-head' + (editing ? ' rk-edit' : ''));
  const scale = el('div', 'rk-scale');
  if (editing) { scale.append(el('span', 'rk-eh', t('rk_sev') + ' · ' + t('rk_lik'))); }
  else [0, RK_MED, RK_HIGH, 20].forEach((v) => { const s = el('span', null, String(v)); s.style.left = (v / 20 * 100) + '%'; scale.appendChild(s); });
  head.append(el('div', null, '#'), el('div', null, t('rk_gap')), scale, el('div', null, t('rk_risk')));
  listBox.appendChild(head);
  if (!sorted.length) listBox.appendChild(el('p', 'wf-empty', t('rk_none')));
  const nl = lang() === 'nl';
  const save = (r, fields) => { Object.assign(r.src, fields); wfOvPut('risk', r.src, fields); wfRerender(id); };
  shown.forEach((r, i) => {
    const row = el('div', 'rk-row' + (editing ? ' rk-edit' : '') + (r.level === 'none' ? ' rk-unscored' : ''));
    row.appendChild(el('div', 'rk-rank', String(i + 1)));
    const tx = el('div', 'rk-txt');
    if (editing) {
      const pi = el('input', 'rk-in rk-in-prob'); pi.type = 'text'; pi.value = (nl ? r.problem_nl : r.problem_en) || '';
      pi.setAttribute('aria-label', t('rk_gap') + ' ' + codeTxt(r.indicator));
      pi.addEventListener('change', () => save(r, { problem_en: pi.value, problem_nl: pi.value }));
      tx.appendChild(pi);
    } else tx.appendChild(el('div', 'rk-prob', nl ? r.problem_nl : r.problem_en));
    const meta = el('div', 'rk-meta');
    const dot = el('i', 'rk-dot'); dot.style.background = color(DCOL[r.domain]); meta.appendChild(dot);
    meta.appendChild(document.createTextNode(codeTxt(r.indicator) + ' · ' + dname(r.domain) + ' · ' + (r.score === 0 ? t('rk_s0') : t('rk_s1'))));
    if (r.climate) meta.appendChild(el('span', 'wf-boat rk-clim', '☂ ' + t('rk_clim')));
    if (inPlan.has(r.indicator)) meta.appendChild(el('span', 'pl-st pl-st-inplan', '✓ ' + t('rk_inplan')));
    if (editing) {
      const na = el('label', 'rk-na'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = false;
      cb.addEventListener('change', () => save(r, { na: cb.checked }));
      na.append(cb, document.createTextNode(' ' + t('rk_na'))); meta.appendChild(na);
    }
    tx.appendChild(meta);
    let mid;
    if (editing) {
      mid = el('div', 'rk-eds');
      [['severity', 'rk_sev'], ['likelihood', 'rk_lik']].forEach(([f, k]) => {
        const lab = el('label', 'rk-ed'); lab.appendChild(el('span', null, t(k)));
        const inp = el('input', 'rk-in rk-in-num'); inp.type = 'number'; inp.min = 0; inp.max = 10; inp.step = 1; inp.value = r[f] == null ? '' : r[f];
        inp.addEventListener('change', () => { let v = inp.value === '' ? null : Math.max(0, Math.min(10, Math.round(+inp.value))); save(r, { [f]: v }); });
        lab.appendChild(inp); mid.appendChild(lab);
      });
    } else {
      mid = el('div', 'rk-track');
      mid.appendChild(el('div', 'rk-z rk-z-low')); mid.appendChild(el('div', 'rk-z rk-z-med')); mid.appendChild(el('div', 'rk-z rk-z-high'));
      if (r.level !== 'none') {
        const bs = el('div', 'rk-seg rk-sev'); bs.style.width = `calc(${r.severity / 20 * 100}% - 1px)`; bs.style.background = RK_VAR[r.level];
        const bl = el('div', 'rk-seg rk-lik'); bl.style.left = `calc(${r.severity / 20 * 100}% + 1px)`; bl.style.width = `calc(${r.likelihood / 20 * 100}% - 1px)`; bl.style.background = RK_VAR[r.level];
        mid.append(bs, bl);
      }
    }
    const v = el('div', 'rk-val'); v.append(el('b', null, r.risk == null ? '—' : String(r.risk)), rkChip(r.level));
    row.append(tx, mid, v);
    if (!editing && r.level !== 'none') { row.addEventListener('mousemove', (ev) => tt.show(ev, rkTipNodes(r))); row.addEventListener('mouseleave', () => tt.hide()); }
    listBox.appendChild(row);
  });
  if (editing && naRows.length) {
    const w = el('div', 'rk-nalist'); w.appendChild(el('div', 'wf-meta', t('rk_na_list', { n: naRows.length })));
    naRows.forEach((r) => { const lab = el('label', 'rk-na'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = true;
      cb.addEventListener('change', () => { r.na = cb.checked; wfOvPut('risk', r, { na: cb.checked }); wfRerender(id); });
      lab.append(cb, document.createTextNode(' ' + codeTxt(r.indicator) + ' — ' + ((nl ? r.problem_nl : r.problem_en) || indLabel(r.indicator)))); w.appendChild(lab); });
    listBox.appendChild(w);
  }
  if (!editing && sorted.length > RK_TOP) {
    more.hidden = false;
    more.textContent = rkShowAll ? t('rk_less') : t('rk_more', { n: sorted.length });
    more.onclick = () => { rkShowAll = !rkShowAll; renderRisk(id); };
  }
  const scored = mine.filter((r) => r.risk != null);
  const scoredDom = inDom.filter((r) => r.risk != null);

  // risk profile by domain
  const tt2 = rkTip(domBox);
  const stats = DOMS.map((k) => {
    const rs = scored.filter((r) => r.domain === k);
    return { k, n: rs.length, high: rs.filter((r) => r.level === 'high').length, medium: rs.filter((r) => r.level === 'medium').length, low: rs.filter((r) => r.level === 'low').length,
      mean: rs.length ? rs.reduce((s, r) => s + r.risk, 0) / rs.length : null, max: rs.length ? Math.max(...rs.map((r) => r.risk)) : null };
  }).sort((a, b) => b.high - a.high || (b.mean ?? -1) - (a.mean ?? -1));
  const maxN = Math.max(1, ...stats.map((s) => s.n));
  const g = el('div', 'rk-dgrid');
  g.append(el('div', 'rk-dh', t('domain')), el('div', 'rk-dh', t('rk_dcount')), el('div', 'rk-dh rk-r', t('rk_mean')));
  stats.forEach((s) => {
    const lab = el('button', 'rk-dl' + (kdom === s.k ? ' sel' : ''));
    lab.type = 'button'; const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[s.k]); lab.append(dd, document.createTextNode(dname(s.k)));
    lab.addEventListener('click', () => dash.setParams({ kdom: kdom === s.k ? 'all' : s.k }));
    const bar = el('div', 'rk-dbar');
    ['high', 'medium', 'low'].forEach((l) => { if (!s[l]) return; const seg = el('div', 'rk-dseg'); seg.style.width = (s[l] / maxN * 100) + '%'; seg.style.background = RK_VAR[l]; if (s[l] / maxN > 0.06) seg.appendChild(el('span', 'rk-dsn rk-dsn-' + l, String(s[l]))); bar.appendChild(seg); });
    if (!s.n) bar.appendChild(el('span', 'wf-meta', '—'));
    bar.addEventListener('mousemove', (ev) => tt2.show(ev, [el('div', 'wf-tip-t', dname(s.k)), ...['high', 'medium', 'low'].map((l) => { const d = el('div', 'wf-tip-r'); const sw = el('span', 'wf-sw'); sw.style.background = RK_VAR[l]; d.append(sw, el('span', null, t('rk_' + l)), el('b', null, String(s[l]))); return d; }),
      (() => { const d = el('div', 'wf-tip-r'); d.append(el('span', null, t('rk_maxr')), el('b', null, s.max == null ? '—' : String(s.max))); return d; })()]));
    bar.addEventListener('mouseleave', () => tt2.hide());
    const m = el('div', 'rk-r rk-mean', s.mean == null ? '—' : new Intl.NumberFormat(loc(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(s.mean));
    g.append(lab, bar, m);
  });
  domBox.appendChild(g);

  // severity × likelihood matrix
  rkMatrix(mxBox, scoredDom);
}

function rkMatrix(box, rs) {
  const W = Math.max(260, Math.min(420, box.clientWidth || 360)), m = { l: 34, r: 10, t: 10, b: 34 };
  const cs = (W - m.l - m.r) / 11, H = m.t + m.b + cs * 11;
  const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
  const X = (lik) => m.l + lik * cs, Y = (sev) => m.t + (10 - sev) * cs;
  for (let s = 0; s <= 10; s++) for (let l = 0; l <= 10; l++) {
    svg.append('rect').attr('x', X(l) + 0.5).attr('y', Y(s) + 0.5).attr('width', cs - 1).attr('height', cs - 1).attr('rx', 2)
      .style('fill', RK_VAR[rkLevel(s + l)]).style('fill-opacity', 0.13);
  }
  // band boundaries (sum = 7 and sum = 15) as a staircase along the cell edges
  [RK_MED, RK_HIGH].forEach((th) => {
    const yb = (l) => { const s0 = th - l; return s0 > 10 ? m.t : s0 <= 0 ? m.t + 11 * cs : Y(s0) + cs; };
    let d = `M${X(0)},${yb(0)}`;
    for (let l = 0; l <= 10; l++) { d += `L${X(l)},${yb(l)}L${X(l) + cs},${yb(l)}`; }
    svg.append('path').attr('d', d).style('fill', 'none').style('stroke', 'var(--cds-chart-reference)').style('stroke-width', 1.25).style('stroke-dasharray', '3 2');
    const l0 = Math.max(0, th - 10);
    svg.append('text').attr('x', X(l0) + 2).attr('y', yb(l0) - 3).text('Σ ≥ ' + th).style('font-size', '10px').style('fill', 'var(--color-fg)');
  });
  [0, 5, 10].forEach((v) => {
    svg.append('text').attr('x', X(v) + cs / 2).attr('y', m.t + 11 * cs + 13).attr('text-anchor', 'middle').text(v);
    svg.append('text').attr('x', m.l - 6).attr('y', Y(v) + cs / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(v);
  });
  svg.append('text').attr('x', m.l + 5.5 * cs).attr('y', H - 4).attr('text-anchor', 'middle').text(t('rk_lik') + ' →');
  svg.append('text').attr('transform', `translate(10,${m.t + 5.5 * cs}) rotate(-90)`).attr('text-anchor', 'middle').text(t('rk_sev') + ' →');
  const cells = d3.groups(rs, (r) => r.severity + '|' + r.likelihood);
  const maxC = Math.max(1, ...cells.map(([, v]) => v.length));
  const tt = rkTip(box);
  cells.forEach(([k, v]) => {
    const [s, l] = k.split('|').map(Number); const lvl = rkLevel(s + l);
    const rad = Math.max(4, Math.sqrt(v.length / maxC) * (cs / 2 - 1));
    const gg = svg.append('g').style('cursor', 'default');
    gg.append('rect').attr('x', X(l)).attr('y', Y(s)).attr('width', cs).attr('height', cs).style('fill', 'transparent');
    gg.append('circle').attr('cx', X(l) + cs / 2).attr('cy', Y(s) + cs / 2).attr('r', rad).style('fill', RK_VAR[lvl]).style('stroke', 'var(--color-panel)').style('stroke-width', 1.5);
    if (v.length > 1 && rad >= 7) gg.append('text').attr('x', X(l) + cs / 2).attr('y', Y(s) + cs / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').text(v.length)
      .style('fill', lvl === 'low' ? '#3b2a00' : '#fff').style('font-size', '10px').style('font-weight', 600).style('pointer-events', 'none');
    gg.on('mousemove', (ev) => tt.show(ev, [el('div', 'wf-tip-t', t('rk_sev') + ' ' + s + ' · ' + t('rk_lik') + ' ' + l + ' = ' + (s + l)),
      ...v.slice(0, 8).map((r) => el('div', 'rk-tip-p', codeTxt(r.indicator) + ' — ' + (lang() === 'nl' ? r.problem_nl : r.problem_en))),
      ...(v.length > 8 ? [el('div', 'rk-tip-p', '+' + (v.length - 8))] : [])]))
      .on('mouseleave', () => tt.hide());
  });
}

