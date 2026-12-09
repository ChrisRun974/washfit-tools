/*==============================================================================
 * PAGE SCRIPT, PART 18 (Dashboard only): headline figures
 * dsHeadline() fills the KPI tiles: average score, facilities assessed out of the
 * facilities known (coverage), strongest and weakest domain.
 ==============================================================================*/
/* ---------- Headline: strengths and weaknesses at a glance ---------- */
function dsHeadline(level) {
  const S = dsScope(level); if (!S || !S.fl.length) return;
  const nat = rows('national') && rows('national').find((x) => x.country === curCountry());
  const dr = rows('district_rollup');
  const row = level === 'district' ? (dr && dr.find((x) => x.district === S.dist && x.source === 'facilities')) : nat;
  if (!row) return;
  const doms = DOMS.filter((k) => row[k] != null).map((k) => ({ k, v: row[k], d: nat && nat[k] != null ? row[k] - nat[k] : null }));
  if (!doms.length) return;
  const best = doms.reduce((a, b) => (b.v > a.v ? b : a)), worst = doms.reduce((a, b) => (b.v < a.v ? b : a));
  const sg = (d) => (d == null ? '' : (d >= 0 ? '+' : '−') + Math.abs(Math.round(d * 10) / 10) + ' ' + t('ds_pts'));
  const put = (vid, labTxt, dom, sub) => { const v = $(vid); if (!v) return; const box = v.closest('.wf-kpi'); box.querySelector('.wf-kpi-l').textContent = labTxt;
    v.textContent = ''; v.append(el('span', 'ds-kd', dname(dom.k) + ' '), el('span', null, pct(dom.v))); const s = box.querySelector('.wf-kpi-s'); s.removeAttribute('data-i18n'); s.textContent = sub; };
  if (level === 'district') {
    put('d-ec', t('ds_k_strong'), best, best.d == null ? '' : t('ds_vs_nat', { d: sg(best.d) }));
    put('d-w', t('ds_k_weak'), worst, worst.d == null ? '' : t('ds_vs_nat', { d: sg(worst.d) }));
  } else {
    // facilities and districts in one box, then strongest and weakest domain
    const nd = $('n-d'), nb = nd && nd.closest('.wf-kpi');
    if (nb) { nb.querySelector('.wf-kpi-l').textContent = t('ds_k_fac'); nd.textContent = String(S.fl.length);
      const dAll = rows('district_rollup') ? rows('district_rollup').filter((d) => d.country === curCountry()).length : null;
      const ft = window.WF.DATA.facility_totals || {}; const tot = ft['_national'];
      const sb = nb.querySelector('.wf-kpi-s'); sb.textContent = t('ds_k_fac_s', { a: new Set(S.fl.map((f) => f.district)).size, b: dAll || '—' }) + (tot ? ' · ' + t('ds_cov', { n: S.fl.length, t: tot, p: Math.round(100 * S.fl.length / tot) }) : ''); }
    const fb = $('n-f') && $('n-f').closest('.wf-kpi'); if (fb) { fb.classList.add('kc-green'); }
    const drs = (rows('district_rollup') || []).filter((d) => d.country === curCountry() && d.source === 'facilities');
    const range = (k) => { const v = drs.filter((d) => d[k] != null); if (!v.length) return ''; const hi = v.reduce((a2, b2) => (b2[k] > a2[k] ? b2 : a2)), lo = v.reduce((a2, b2) => (b2[k] < a2[k] ? b2 : a2));
      return t('ds_k_dist_range', { h: hi.district, hv: pct(hi[k]), l: lo.district, lv: pct(lo[k]) }); };
    put('n-f', t('ds_k_strong'), best, range(best.k));
    put('n-ec', t('ds_k_weak'), worst, range(worst.k));
  }
  // most frequent gap in the headline sentence
  const K = new Set(S.fl.map((f) => f.facility_id + '|' + f.round));
  const gaps = d3.rollups((window.WF.DATA.indicator_scores || []).filter((x) => K.has(x.facility_id + '|' + x.round) && (x.score === 0 || x.score === 1)), (v) => new Set(v.map((x) => x.facility_id)).size, (x) => x.indicator).sort((a, b) => b[1] - a[1] || d3.ascending(a[0], b[0]));
  const tk = $('takeaway');
  if (tk && gaps.length) {
    const [code, n] = gaps[0];
    tk.textContent = t(level === 'district' ? 'ds_take_d' : 'ds_take_n', { a: level === 'district' ? S.dist : curCountry(), v: pct(row.overall), f: S.fl.length, g: codeTxt(code) + ' ' + gapLabel(code), n, m: S.fl.length });
  }
  // coverage of the known facilities
  const ft = window.WF.DATA.facility_totals || {};
  const tot = level === 'district' ? ft[curCountry() + '|' + S.dist] : ft['_national'];
  const cs = level === 'district' ? $('d-n-s') : null;
  if (cs && tot) cs.textContent = (level === 'district' && /boat|boot/i.test(cs.textContent) ? cs.textContent.split('·')[0].trim() + ' · ' : '') + t('ds_cov', { n: S.fl.length, t: tot, p: Math.round(100 * S.fl.length / tot) });
}
