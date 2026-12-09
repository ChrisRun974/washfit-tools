/*==============================================================================
 * PAGE SCRIPT, PART 19 (Dashboard only): district and national views of Step 2, and JMP
 * renderDistrict() and renderNational() draw the Step 2 cards of tabs L2 and L3: overview of the
 * units, heatmap of domain scores, ranking, and the JMP service ladder (no service, limited,
 * basic, advanced) by domain. dsJmpKpis() fills the headline figures of the JMP view.
 ==============================================================================*/
/* ---------- JMP view: its own headline figures ---------- */
function dsJmpKpis(level) {
  const box = $(level === 'district' ? 'd-jmpk' : 'n-jmpk'); if (!box) return;
  box.replaceChildren();
  const S = dsScope(level); if (!S || !S.fl.length) return;
  const N = S.fl.length;
  JORD.forEach((k) => {
    const v = S.fl.map((f) => f['jmp_' + k]).filter(Boolean);
    const basic = v.filter((x) => x === 'basic' || x === 'adv' || x === 'safe').length, none = v.filter((x) => x === 'none').length;
    const kp = el('div', 'wf-kpi ds-jk'); kp.style.borderTopColor = JMPO[k];
    kp.append(el('div', 'wf-kpi-l', t('ds_jk', { d: dname(k) })));
    const vv = el('div', 'wf-kpi-v'); vv.append(el('span', null, basic + ' / ' + N)); kp.append(vv);
    kp.append(el('div', 'wf-kpi-s', t('ds_jk_s', { p: Math.round(100 * basic / N), n: none, m: N - v.length })));
    box.appendChild(kp);
  });
}
window.dsJmpKpis = dsJmpKpis;

function renderDistrict() {
  const dr = rows('district_rollup'); const fl = rows('fac_latest');
  const sel = $('dist-sel');
  const ctry = curCountry();
  if (dr) {
    const opts = dr.filter((d) => d.source === 'facilities' && d.country === ctry).sort((a, b) => d3.ascending(a.district, b.district));
    sel.replaceChildren(...opts.map((d) => new Option(d.district, d.district_id)));
    const want = dash.params().district;
    sel.value = opts.some((d) => d.district_id === want) ? want : ((opts[0] || {}).district_id || '');
  }
  const dn = sel.value;
  const d = dr ? dr.find((x) => x.district_id === dn) : null;
  const w = 'district_id=' + enc(dn);
  const setK = (eid, v, field, fmt) => { const e = $(eid); mark(e, 'district_rollup', field, w); e.textContent = v == null ? '—' : fmt(v); };
  setK('d-avg', d && d.overall, 'overall', pct); colorKpiOverall('d-avg', d && d.overall);
  const ofN = (eid) => { const s = $(eid); s.replaceChildren(); if (!d) return; const n = el('span', null, String(d.nfac)); mark(n, 'district_rollup', 'nfac', w); const [a, b] = t('of_fac').split('{n}'); s.append(a, n, b); };
  { const s = $('d-avg-s'); s.replaceChildren(); if (d && d.min_overall != null) { const a = el('span', null, pct(d.min_overall)); mark(a, 'district_rollup', 'min_overall', w); const b = el('span', null, pct(d.max_overall)); mark(b, 'district_rollup', 'max_overall', w); const [p1, rest] = t('range').split('{a}'); const [p2, p3] = rest.split('{b}'); s.append(p1, a, p2, b, p3); } }
  setK('d-n', d && d.nfac, 'nfac', num);
  { const s = $('d-n-s'); s.replaceChildren(); if (d && d.n_boat) { const n = el('span', null, String(d.n_boat)); /* shown only when some facilities are reached by boat only */ mark(n, 'district_rollup', 'n_boat', w); const [a, b] = t('boat_n').split('{n}'); s.append(a, n, b); } if (d) { const ft = window.WF.DATA.facility_totals; const tot = ft && ft[d.country + '|' + d.district]; if (tot != null && tot > 0) { const tn = el('span', null, String(tot)); const [a, b] = t('of_fac_total').split('{n}'); if (s.childNodes.length) s.append(' · '); s.append(a, tn, b); } } }
  setK('d-ec', d && d.n_ec_none, 'n_ec_none', num); ofN('d-ec-s');
  setK('d-w', d && d.n_water_basic, 'n_water_basic', num); ofN('d-w-s');
  if (d) takeaway(t('t_dist', { n: d.district, v: '{v}', f: '{f}', e: '{e}' }), {
    v: { text: pct(d.overall), src: 'district_rollup', field: 'overall', where: w },
    f: { text: String(d.nfac), src: 'district_rollup', field: 'nfac', where: w },
    e: { text: String(d.n_ec_none), src: 'district_rollup', field: 'n_ec_none', where: w },
  }); else $('takeaway').replaceChildren();
  const jb = $('d-jmp');
  if (failed(['district_rollup'])) fail(jb); else if (d) columnsJMP(jb, jmpCats(d, (r, k, l) => (l === 'basic' ? basicPlus(r, k) : r[k + '_' + l])), false);
  const mine = fl && d ? fl.filter((f) => f.district === d.district && f.country === d.country).sort((a, b) => b.overall - a.overall) : [];
  const cols = [...DOMS, 'overall'].map((k) => ({ key: k, label: dname(k) }));
  const hb = $('d-heat');
  if (failed(['fac_latest', 'district_rollup'])) fail(hb);
  else if (d) heat(hb, cols, [...mine.map((f) => ({ label: f.facility, row: f, boat: f.access === 'boat', onClick: () => goFacility(f) })), { label: t('mean'), row: d, italic: true }]);
  const key = DOMS.includes(dash.params().dsort) ? dash.params().dsort : 'overall';
  sortbar($('d-sort'), key, 'dsort'); dotLegend($('d-rank-leg'));
  const rb = $('d-rank');
  if (failed(['fac_latest', 'district_rollup'])) fail(rb);
  else if (d) dotplot(rb, mine.map((f) => ({ label: f.facility, row: f, boat: f.access === 'boat', clickable: true, f })), key, d[key] ?? d.overall, (it) => goFacility(it.f));
}

function renderNational() {
  const ctry = curCountry();
  const dr = rows('district_rollup') && rows('district_rollup').filter((d) => d.country === ctry);
  const nat = rows('national'); const nj = rows('national_jmp') && rows('national_jmp').filter((r) => r.country === ctry);
  const n = nat ? nat.find((x) => x.country === ctry) : null; const w = n ? 'country=' + enc(n.country) : null;
  const setK = (eid, v, field, fmt) => { const e = $(eid); mark(e, 'national', field, w); e.textContent = v == null ? '—' : fmt(v); };
  setK('n-avg', n && n.overall, 'overall', pct); colorKpiOverall('n-avg', n && n.overall);
  { const s = $('n-avg-s'); s.replaceChildren(); if (n) { const a = el('span', null, pct(n.min_overall)); mark(a, 'national', 'min_overall', w); const b = el('span', null, pct(n.max_overall)); mark(b, 'national', 'max_overall', w); const [p1, rest] = t('range').split('{a}'); const [p2, p3] = rest.split('{b}'); s.append(p1, a, p2, b, p3); } }
  setK('n-d', n && n.districts_assessed, 'districts_assessed', num);
  { const s = $('n-d-s'); s.replaceChildren(); if (n) { const x = el('span', null, String(n.districts_total)); mark(x, 'national', 'districts_total', w); const [a, b] = t('of_dist').split('{n}'); s.append(a, x, b); } }
  setK('n-f', n && n.nfac, 'nfac', num);
  { const s = $('n-f-s'); s.replaceChildren(); if (n) { const ft = window.WF.DATA.facility_totals; const tot = ft && ft['_national']; if (tot != null && tot > 0) { const tn = el('span', null, String(tot)); const [a, b] = t('of_fac_total').split('{n}'); s.append(a, tn, b); } } }
  setK('n-ec', n && n.n_dist_ec_none, 'n_dist_ec_none', num);
  if (n) takeaway(t('t_nat', { c: n.country, v: '{v}', f: '{f}', a: '{a}', t: '{t}' }), {
    v: { text: pct(n.overall), src: 'national', field: 'overall', where: w }, f: { text: num(n.nfac), src: 'national', field: 'nfac', where: w },
    a: { text: String(n.districts_assessed), src: 'national', field: 'districts_assessed', where: w }, t: { text: String(n.districts_total), src: 'national', field: 'districts_total', where: w },
  }); else $('takeaway').replaceChildren();
  // grid
  legend($('n-grid-leg'), [[scVar(0), '<33%'], [scVar(1), '33–66%'], [scVar(2), '≥66%'], ['var(--color-border-line)', t('not_assessed'), true]]);
  const gb = $('n-grid'); gb.replaceChildren();
  if (failed(['district_rollup'])) fail(gb);
  else if (dr) {
    [...dr].sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1)).forEach((d) => {
      const clickable = d.source === 'facilities';
      const tl = el(clickable ? 'button' : 'div', 'wf-tile' + (d.assessed ? '' : ' nodata'));
      if (clickable) { tl.type = 'button'; tl.addEventListener('click', () => goDistrict(d)); }
      tl.style.borderLeftColor = d.assessed ? scVar(scBand(d.overall)) : 'var(--color-border-line)';
      tl.appendChild(el('div', 'wf-tile-n', d.district));
      if (d.type) tl.appendChild(el('div', 'wf-tile-t', t('type_' + d.type) + ' · ' + t('op_' + d.operator)));
      if (d.assessed) {
        const v = el('div', 'wf-tile-v', pct(d.overall)); mark(v, 'district_rollup', 'overall', 'district_id=' + enc(d.district_id)); tl.appendChild(v);
        const s = el('div', 'wf-tile-t'); const nf = el('span', null, String(d.nfac)); mark(nf, 'district_rollup', 'nfac', 'district_id=' + enc(d.district_id));
        s.append(nf, ' ' + t('fac_short') + ' · ' + mon(d.last_date)); tl.appendChild(s);
        tl.appendChild(el('div', 'wf-tile-t', d.source === 'facilities' ? t('src_fac') : t('src_sum')));
      } else tl.appendChild(el('div', 'wf-tile-nd', t('not_assessed')));
      gb.appendChild(tl);
    });
  }
  const jb = $('n-jmp');
  if (failed(['national_jmp'])) fail(jb); else if (nj) columnsJMP(jb, JORD.map((k) => { const r = nj.find((z) => z.domain === k); return { key: k, dom: k, label: dname(k), abbr: JABBR[k], n: r && r.nfac, basic: r ? r.basic + (r.adv || 0) + (r.safe || 0) : null, lim: r && r.lim, none: r && r.none }; }), false);
  // by district (small multiples)
  const jd = $('n-jmpd');
  if (failed(['district_rollup', 'national_jmp'])) fail(jd);
  else if (dr && nj) {
    const gd = (r, k, l) => (l === 'basic' ? basicPlus(r, k) : r[k + '_' + l]);
    const nat = Object.fromEntries(nj.flatMap((r) => [[r.domain + '_basic', r.basic + (r.adv || 0) + (r.safe || 0)], [r.domain + '_lim', r.lim], [r.domain + '_none', r.none]]));
    domainPanels(jd, dr.map((d) => ({ key: d.district_id, label: d.district, n: d.nfac, row: d.assessed ? d : null, get: gd, onClick: d.source === 'facilities' ? () => goDistrict(d) : null })),
      { key: '__all', label: n ? n.country : '', title: n ? n.country : '', n: n && n.nfac, strong: true, row: nat, get: (r, k, l) => r[k + '_' + l] });
  }
  // heatmap
  const hb = $('n-heat');
  const cols = [...DOMS, 'overall'].map((k) => ({ key: k, label: dname(k) }));
  if (failed(['district_rollup', 'national'])) fail(hb);
  else if (dr && n) heat(hb, cols, [...[...dr].sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1)).map((d) => ({ label: d.district, row: d.assessed ? d : null, na: t('not_assessed'), onClick: d.source === 'facilities' ? () => goDistrict(d) : null })), { label: n.country, row: n, italic: true }]);
  // ranking
  const key = DOMS.includes(dash.params().nsort) ? dash.params().nsort : 'overall';
  sortbar($('n-sort'), key, 'nsort'); dotLegend($('n-rank-leg'));
  const rb = $('n-rank');
  if (failed(['district_rollup', 'national'])) fail(rb);
  else if (dr && n) dotplot(rb, dr.map((d) => ({ label: d.district, row: d.assessed ? d : { overall: null }, clickable: d.source === 'facilities', d, na: t('not_assessed') })), key, n[key] ?? n.overall, (it) => goDistrict(it.d));
}

/* ================= standalone additions: home, import, technical domains ================= */
Object.assign(T.en, {
  nav_import: 'Database',                         imp_noname: 'no facility name', imp_noscore: 'no score or indicator',
                  imp_btn: 'View results \u2192',
});
Object.assign(T.nl, {
  nav_import: 'Database',                         imp_noname: 'geen naam van faciliteit', imp_noscore: 'geen score of indicator',
                  imp_btn: 'Resultaten bekijken \u2192',
});
