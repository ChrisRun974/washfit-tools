/*==============================================================================
 * PAGE SCRIPT, PART 5: chart functions (D3)
 * Reusable charts drawn with the D3 library: radar of the 7 domain scores, timelines,
 * stacked bars of JMP service levels, domain panels, small multiples, heatmap, dot plots
 * and sorted bars. Each function receives a container element and an array of rows and
 * draws an SVG; none of them reads the global state directly.
 ==============================================================================*/
/* ---------- charts ---------- */
function radar(box, series) {
  box.replaceChildren();
  const W = Math.max(260, box.clientWidth), H = Math.min(340, Math.max(260, W * 0.8));
  const labels = DOMS.map(dname);
  const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
  const meas = svg.append('text').text(labels.reduce((a, b) => (b.length > a.length ? b : a)));
  const lw = meas.node().getComputedTextLength(); meas.remove();
  const R = Math.max(60, Math.min(H / 2 - 24, W / 2 - lw - 14)), cx = W / 2, cy = H / 2;
  const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / DOMS.length;
  const pt = (i, v) => [cx + Math.cos(ang(i)) * R * v / 100, cy + Math.sin(ang(i)) * R * v / 100];
  [25, 50, 75, 100].forEach((lv) => {
    svg.append('polygon').attr('points', DOMS.map((_, i) => pt(i, lv).join(',')).join(' ')).style('fill', 'none').style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('x', cx + 3).attr('y', cy - R * lv / 100 - 2).text(lv + '%').style('font-size', '10px');
  });
  DOMS.forEach((_, i) => {
    const [x, y] = pt(i, 100);
    svg.append('line').attr('x1', cx).attr('y1', cy).attr('x2', x).attr('y2', y).style('stroke', 'var(--cds-chart-grid)');
    const [lx, ly] = pt(i, 100 + 14 * 100 / R);
    const c = Math.cos(ang(i));
    svg.append('text').attr('x', lx).attr('y', ly).attr('dy', '0.35em').attr('text-anchor', Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end').text(labels[i]).style('fill', 'var(--color-fg)');
  });
  const tt = tip(box);
  series.forEach((s) => {
    const vals = DOMS.map((k) => s.row[k]);
    const pts = vals.map((v, i) => (v == null ? null : pt(i, v))).filter(Boolean);
    svg.append('polygon').attr('points', pts.map((p) => p.join(',')).join(' ')).style('fill', s.color).style('fill-opacity', s.muted ? 0.05 : 0.14).style('stroke', s.color).style('stroke-width', s.muted ? 1.5 : 2).style('stroke-dasharray', s.muted ? '4 3' : null).style('stroke-linejoin', 'round');
    vals.forEach((v, i) => {
      if (v == null) return;
      const [x, y] = pt(i, v);
      svg.append('circle').attr('cx', x).attr('cy', y).attr('r', s.muted ? 3 : 4).style('fill', s.color).style('stroke', 'var(--color-panel)').style('stroke-width', 1.5)
        .on('mousemove', (ev) => tt.show(ev, labels[i], series.map((z) => [z.color, z.label, pct(z.row[DOMS[i]])])))
        .on('mouseleave', () => tt.hide());
    });
  });
}


/* horizontal 100% stacked JMP bars */

/* JMP service-ladder bars in the JMP palette (washdata.org, JMP 2020 colour palette) */
const JMPO = { water: '#00B8EC', san: '#51B453', hh: '#AB47BC', hcw: '#EF414A', ec: '#EF5BA1', lim: '#FFF176', none: '#FEBC11', nodata: '#C7C8CA' };
const JORD = ['water', 'san', 'hh', 'hcw', 'ec'];
const JABBR = { water: 'W', san: 'S', hh: 'H', hcw: 'HCWM', ec: 'EC' };
function columnsJMP(box, cats, small) {
  box.replaceChildren();
  const W = Math.max(small ? 150 : 280, box.clientWidth); let H = small ? 170 : 300;
  box.style.minHeight = '0';
  const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
  const tk = svg.append('text').text('100%'); const ml = tk.node().getComputedTextLength() + 8; tk.remove();
  const m = { t: 6, r: 4, b: small ? 20 : 38, l: ml };
  const x = d3.scaleBand(cats.map((c) => c.key), [m.l, W - m.r]).padding(small ? 0.22 : 0.3);
  const bw = Math.min(x.bandwidth(), small ? 30 : 64), off = (x.bandwidth() - bw) / 2;
  const y = d3.scaleLinear([0, 100], [H - m.b, m.t]);
  const wOf = (txt) => { const n = svg.append('text').text(txt); const w = n.node().getComputedTextLength(); n.remove(); return w; };
  const full = small || cats.every((c) => wOf(c.label) <= x.step() - 4);
  const pick = (c) => (full ? c.label : c.abbr || c.label);
  const rot = !cats.every((c) => wOf(pick(c)) <= x.step() - 4);
  if (rot) { const mw = Math.max(...cats.map((c) => wOf(pick(c)))); const nb = Math.ceil(mw * 0.72) + 16; H += Math.max(0, nb - m.b); m.b = nb; svg.attr('viewBox', `0 0 ${W} ${H}`).attr('height', H); y.range([H - m.b, m.t]); }
  (small ? [0, 50, 100] : [0, 25, 50, 75, 100]).forEach((v) => {
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(v)).attr('y2', y(v)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('x', m.l - 5).attr('y', y(v)).attr('dy', '0.35em').attr('text-anchor', 'end').text(v + '%');
  });
  const tt = tip(box);
  cats.forEach((c) => {
    const x0 = x(c.key) + off;
    const lt = svg.append('text').text(pick(c)).style('fill', 'var(--color-fg)').style('font-weight', c.strong ? 600 : null);
    if (rot) lt.attr('transform', `translate(${x0 + bw / 2 + 4},${H - m.b + 10}) rotate(-45)`).attr('text-anchor', 'end').attr('dy', '0.35em');
    else lt.attr('x', x0 + bw / 2).attr('y', H - m.b + 14).attr('text-anchor', 'middle');
    if (c.onClick) lt.style('cursor', 'pointer').style('text-decoration', 'underline').style('text-decoration-color', 'var(--color-border-line)').on('click', c.onClick);
    if (c.basic == null && c.lim == null && c.none == null) {
      svg.append('rect').attr('x', x0).attr('y', y(100)).attr('width', bw).attr('height', y(0) - y(100)).attr('rx', 2).style('fill', JMPO.nodata)
        .on('mousemove', (ev) => tt.show(ev, c.title || c.label, [[JMPO.nodata, t('insufficient'), '']])).on('mouseleave', () => tt.hide());
      return;
    }
    const segs = [['basic', JMPO[c.dom], '#fff'], ['lim', JMPO.lim, '#3b2a00'], ['none', JMPO.none, '#3b2a00']];
    let acc = 0;
    segs.forEach(([l, fill, ink]) => {
      const v = c[l] || 0; if (!v) return;
      svg.append('rect').attr('x', x0).attr('y', y(acc + v)).attr('width', bw).attr('height', Math.max(0, y(acc) - y(acc + v) - 1)).attr('rx', 2).style('fill', fill)
        .style('cursor', c.onClick ? 'pointer' : null).on('click', c.onClick || null)
        .on('mousemove', (ev) => tt.show(ev, (c.title || c.label) + (c.n ? ` · n=${num(c.n)}` : ''), segs.filter(([z]) => c[z]).map(([z, f]) => [f, t('jmp_' + z), pct0(c[z])])))
        .on('mouseleave', () => tt.hide());
      if (y(acc) - y(acc + v) > 14 && bw >= 24) svg.append('text').attr('x', x0 + bw / 2).attr('y', (y(acc) + y(acc + v)) / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').text(pct0(v)).style('fill', ink).style('font-weight', 600).style('pointer-events', 'none').style('font-size', small ? '10px' : null);
      acc += v;
    });
  });
}
const jmpCats = (r, field) => JORD.map((k) => ({ key: k, dom: k, label: dname(k), abbr: JABBR[k], title: dname(k), n: r ? r.nfac : null,
  basic: r ? field(r, k, 'basic') : null, lim: r ? field(r, k, 'lim') : null, none: r ? field(r, k, 'none') : null }));
function domainPanels(box, ents, agg) {
  box.replaceChildren();
  JORD.forEach((k) => {
    const wrap = el('div'); wrap.style.marginBottom = 'var(--cds-gap-lg)';
    const h = el('div', 'wf-subh'); const sw = el('i', 'wf-sw'); sw.style.background = JMPO[k]; sw.style.display = 'inline-block'; sw.style.marginRight = '6px';
    h.append(sw, dname(k)); wrap.appendChild(h);
    const ch = el('div', 'wf-chart'); wrap.appendChild(ch); box.appendChild(wrap);
    const cat = (e) => ({ key: e.key, dom: k, label: e.label, abbr: e.abbr, title: e.title || e.label, n: e.n, strong: e.strong, onClick: e.onClick,
      basic: e.row ? e.get(e.row, k, 'basic') : null, lim: e.row ? e.get(e.row, k, 'lim') : null, none: e.row ? e.get(e.row, k, 'none') : null });
    const list = ents.map(cat).sort((p, q) => (q.basic ?? -1) - (p.basic ?? -1) || d3.ascending(p.label, q.label));
    columnsJMP(ch, agg ? [cat(agg), ...list] : list, false);
  });
}
const jmpoLegend = (box, doms) => {
  const items = (doms || JORD).map((k) => [JMPO[k], t('jmp_basic') + ' — ' + dname(k) + ' (' + JABBR[k] + ')']);
  legend(box, [...items, [JMPO.lim, t('jmp_lim')], [JMPO.none, t('jmp_none')], [JMPO.nodata, t('insufficient')]]);
};
const basicPlus = (r, k) => (r[k + '_basic'] == null ? null : (r[k + '_basic'] || 0) + (r[k + '_adv'] || 0) + (r[k + '_safe'] || 0));

/* heatmap: rows × cols of scores (%) */
function heat(box, cols, list, opts = {}) {
  box.replaceChildren();
  const g = el('div', 'wf-hm');
  g.style.gridTemplateColumns = `minmax(7rem,max-content) repeat(${cols.length}, minmax(3.4rem,1fr))`;
  g.appendChild(el('div', 'wf-hh'));
  cols.forEach((c) => g.appendChild(el('div', 'wf-hh', c.label)));
  const tt = tip(box);
  list.forEach((r) => {
    const lab = el('div', 'wf-hl'); if (r.onClick) { const b = el('button', null, r.label); b.type = 'button'; b.style.cssText = 'all:unset;cursor:pointer;text-decoration:underline;text-decoration-color:var(--color-border-line);text-underline-offset:3px'; b.addEventListener('click', r.onClick); lab.appendChild(b); } else lab.textContent = r.label; if (r.italic) lab.classList.add('wf-hmean'); if (r.boat) lab.appendChild(el('span', 'wf-boat', t('boat')));
    g.appendChild(lab);
    cols.forEach((c) => {
      const v = r.row ? r.row[c.key] : null;
      if (v == null) { g.appendChild(el('div', 'wf-hna', r.na || '—')); return; }
      const b = scBand(v); const cell = el('div', 'wf-hv', pct0(v));
      cell.style.background = `color-mix(in srgb, ${scVar(b)} 78%, var(--color-panel))`; cell.style.color = '#fff';
      if (r.italic) cell.classList.add('wf-hmean');
      cell.addEventListener('mousemove', (ev) => tt.show(ev, r.label, [[null, c.label, pct(v)]]));
      cell.addEventListener('mouseleave', () => tt.hide());
      g.appendChild(cell);
    });
  });
  box.appendChild(g);
}

/* dot plot ranking */
function dotplot(box, items, sel, mean, onClick) {
  box.replaceChildren();
  const g = el('div', 'wf-rank');
  const sorted = [...items].sort((a, b) => (b.row[sel] ?? -1) - (a.row[sel] ?? -1));
  const tt = tip(box);
  sorted.forEach((it) => {
    const n = el('div', 'wf-rn');
    if (onClick && it.clickable) { const b = el('button', null, it.label); b.type = 'button'; b.addEventListener('click', () => onClick(it)); n.appendChild(b); } else n.appendChild(document.createTextNode(it.label));
    if (it.boat) n.appendChild(el('span', 'wf-boat', t('boat')));
    if (it.badge) n.appendChild(el('span', 'wf-boat', it.badge));
    const tr = el('div', 'wf-track'); tr.appendChild(el('div', 'wf-base'));
    if (it.row.overall != null) { const ov = el('div', 'wf-ov'); ov.style.width = it.row.overall + '%'; tr.appendChild(ov); }
    if (mean != null) { const a = el('div', 'wf-avg'); a.style.left = `calc(${mean}% - 1px)`; tr.appendChild(a); }
    DOMS.forEach((k) => {
      const v = it.row[k]; if (v == null) return;
      const d = el('div', 'wf-dot' + (k === sel ? ' sel' : '')); d.style.left = v + '%'; d.style.background = color(DCOL[k]);
      if (sel !== 'overall' && k !== sel) d.style.opacity = 0.35;
      tr.appendChild(d);
    });
    tr.addEventListener('mousemove', (ev) => tt.show(ev, it.label, ['overall', ...DOMS].filter((k) => it.row[k] != null).map((k) => [k === 'overall' ? 'var(--cds-chart-muted)' : color(DCOL[k]), dname(k), pct(it.row[k])])));
    tr.addEventListener('mouseleave', () => tt.hide());
    const v = el('div', null, it.row[sel] == null ? (it.na || '—') : pct0(it.row[sel])); v.style.textAlign = 'right';
    g.append(n, tr, v);
  });
  box.appendChild(g);
}

const sortbar = (box, key, param) => {
  const keys = ['overall', ...DOMS];
  // If already built for this param, just update aria-pressed without destroying the focused button
  const existing = box.querySelectorAll('button');
  if (existing.length === keys.length) {
    existing.forEach((b, i) => b.setAttribute('aria-pressed', String(keys[i] === key)));
    return;
  }
  box.replaceChildren(el('span', 'wf-meta', t('sort') + ':'));
  keys.forEach((k) => {
    const b = el('button', null, dname(k)); b.type = 'button'; b.setAttribute('aria-pressed', String(k === key));
    b.addEventListener('click', () => dash.setParams({ [param]: k })); box.appendChild(b);
  });
};
const dotLegend = (box) => legend(box, [['var(--cds-chart-muted)', t('d_overall')], ...DOMS.map((k) => [color(DCOL[k]), dname(k)])]);
