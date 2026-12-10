/*==============================================================================
 * PAGE SCRIPT, PART 15 (Dashboard only): Steps 3 to 5 at district and national level
 * renderSteps() draws, for the selected district or the whole country, in the order of the
 * steps: WASH FIT scores, risks (profile by domain, severity x likelihood), plans and
 * budgets (by funding, timeframe, domain, facility or district), follow-up, JMP.
 * External funding scenario: for an amount entered by the user, the actions that need
 * external funding are funded from the highest risk down, then the cheapest first, until
 * the amount runs out (actions with own means are expected to be done by the facility).
 * window.WF_RO = true makes the facility pages read-only.
 ==============================================================================*/
/* ---------- Dashboard: Steps 3–5 aggregated at district and national level ---------- */
window.WF_RO = true;
function dsScope(level) {
  const ctry = curCountry();
  let fl = (rows('fac_latest') || []).filter((f) => f.country === ctry);
  let dist = null;
  if (level === 'district') {
    const dr = rows('district_rollup'); const dn = $('dist-sel') && $('dist-sel').value;
    const d = dr && dr.find((x) => x.district_id === dn); if (!d) return null;
    dist = d.district; fl = fl.filter((f) => f.district === dist);
  }
  const D = window.WF.DATA, K = new Set(fl.map((f) => f.facility_id + '|' + f.round));
  const inK = (r) => K.has(r.facility_id + '|' + r.round);
  const risks = (D.risk_scores || []).filter((r) => inK(r) && !r.na && r.severity != null && r.likelihood != null);
  const plan = (D.improvement_plan || []).filter((r) => inK(r) && r.selected !== false && (r.action_en || r.action_nl) && plStatusKey(r.status) !== 'none');
  const unitOf = level === 'district' ? (r) => r.facility_id : (r) => (fl.find((f) => f.facility_id === r.facility_id) || {}).district;
  const units = level === 'district' ? fl.map((f) => ({ key: f.facility_id, label: f.facility, f })) : [...new Set(fl.map((f) => f.district))].map((d) => ({ key: d, label: d }));
  return { level, dist, fl, risks, plan, unitOf, units };
}
const gapLabel = (code) => { const g = (window.WF.DATA.gap_labels || {})[code]; return g && lang() !== 'es' && lang() !== 'fr' ? (lang() === 'nl' && g[1] ? g[1] : g[0]) : t('ds_gap_nm', { l: indLabel(code) }); };
const dsLvl = (r) => { const v = r.severity + r.likelihood; return v >= RK_HIGH ? 'high' : v >= RK_MED ? 'med' : 'low'; };
function dsCard(id, title, sub) {
  const c = el('div', 'wf-card ds-card'); c.id = id;
  c.append(el('h2', 'wf-h', title)); if (sub) c.append(el('p', 'wf-sub', sub));
  return c;
}
function dsKpi(cls, lab, v, sub) { const k = el('div', 'wf-kpi ' + cls); k.append(el('div', 'wf-kpi-l', lab)); const vv = el('div', 'wf-kpi-v'); vv.append(el('span', null, v)); k.append(vv, el('div', 'wf-kpi-s', sub || '')); return k; }
function dsStack(parts, max, h) {
  const tr = el('div', 'ds-stack'); if (h) tr.style.height = h + 'px';
  parts.forEach(([v, col, tip]) => { if (!v) return; const s = el('div', 'ds-seg'); s.style.width = (100 * v / (max || 1)) + '%'; s.style.background = col; s.title = tip || ''; tr.appendChild(s); });
  return tr;
}
function dsLegend(items) { const lg = el('div', 'wf-legend'); items.forEach(([c, l]) => { const s = el('span'); const i = el('i', 'ds-sw'); i.style.background = c; s.append(i, document.createTextNode(l)); lg.appendChild(s); }); return lg; }

const DS_VIEWS = ['scores', 'risk', 'plan', 'follow', 'jmp'];
function dsViewBar(level) {
  const bar = $(level === 'district' ? 'd-dsbar' : 'n-dsbar'), sec = $(level); if (!bar || !sec) return;
  const p = dash.params(); const v = DS_VIEWS.includes(p.dv) ? p.dv : 'scores';
  sec.dataset.dv = v; bar.replaceChildren();
  DS_VIEWS.forEach((k) => { const b = el('button', 'ds-dv', t('dv_' + k)); b.type = 'button'; b.setAttribute('aria-pressed', String(k === v)); b.onclick = () => { if (k !== v) dash.setParams({ dv: k }); }; bar.appendChild(b); });
}
function renderSteps(level) {
  dsViewBar(level);
  dsHeadline(level);
  dsJmpKpis(level);
  const box = $(level === 'district' ? 'd-steps' : 'n-steps'); if (!box) return;
  box.replaceChildren();
  const S = dsScope(level); if (!S || !S.fl.length) return;
  const N = S.fl.length, unitLab = level === 'district' ? t('ds_facility') : t('ds_district');
  const RK = { high: 'var(--rk-high)', med: 'var(--rk-med)', low: 'var(--rk-low)' };

  /* ---- Step 3: risk profile ---- */
  {
    const c = dsCard('card-' + level + '-risk', t('ds_risk_t'), t('ds_risk_s'));
    const facR = new Set(S.risks.map((r) => r.facility_id));
    const n = { high: 0, med: 0, low: 0 }; S.risks.forEach((r) => n[dsLvl(r)]++);
    const kk = el('div', 'wf-kpis');
    kk.append(dsKpi('kc-overall', t('ds_k_scored'), facR.size + ' / ' + N, t('ds_k_scored_s')),
      dsKpi('kc-red', t('ds_k_high'), String(n.high), t('ds_k_perfac', { v: facR.size ? (n.high / facR.size).toFixed(1) : '—' })),
      dsKpi('kc-yellow', t('ds_k_med'), String(n.med), ''), dsKpi('kc-low', t('ds_k_low'), String(n.low), ''));
    c.appendChild(kk);
    box.appendChild(c);
    if (!S.risks.length) c.appendChild(el('p', 'wf-empty', t('ds_none_risk')));
    else {
      const adom = DOMS.includes(dash.params().adom) ? dash.params().adom : 'all';
      const rs = S.risks.map((r) => Object.assign({}, r, { risk: r.severity + r.likelihood, level: rkLevel(r.severity + r.likelihood) }));
      const rsD = adom === 'all' ? rs : rs.filter((r) => r.domain === adom);
      const g = el('div', 'ds-two');
      // risk profile by domain (as at facility level, aggregated)
      const L = el('div'); L.appendChild(el('h3', 'ds-h3', t('c_riskdom'))); L.appendChild(el('p', 'wf-sub', t('ds_riskdom_s')));
      const stats = DOMS.map((k) => { const v = rs.filter((r) => r.domain === k); return { k, n: v.length, high: v.filter((r) => r.level === 'high').length, medium: v.filter((r) => r.level === 'medium').length, low: v.filter((r) => r.level === 'low').length, mean: v.length ? d3.mean(v, (r) => r.risk) : null }; })
        .sort((a2, b2) => b2.high - a2.high || (b2.mean ?? -1) - (a2.mean ?? -1));
      const maxN = Math.max(1, ...stats.map((x) => x.n));
      const dg = el('div', 'rk-dgrid');
      dg.append(el('div', 'rk-dh', t('domain')), el('div', 'rk-dh', t('rk_dcount')), el('div', 'rk-dh rk-r', t('rk_mean')));
      stats.forEach((x) => {
        const lab = el('button', 'rk-dl' + (adom === x.k ? ' sel' : '')); lab.type = 'button'; const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[x.k]); lab.append(dd, document.createTextNode(dname(x.k)));
        lab.addEventListener('click', () => dash.setParams({ adom: adom === x.k ? 'all' : x.k }));
        const bar = el('div', 'rk-dbar');
        ['high', 'medium', 'low'].forEach((l) => { if (!x[l]) return; const seg = el('div', 'rk-dseg'); seg.style.width = (x[l] / maxN * 100) + '%'; seg.style.background = RK_VAR[l]; seg.title = t('rk_' + l) + ': ' + x[l]; if (x[l] / maxN > 0.06) seg.appendChild(el('span', 'rk-dsn rk-dsn-' + l, String(x[l]))); bar.appendChild(seg); });
        dg.append(lab, bar, el('div', 'rk-r rk-mean', x.mean == null ? '—' : new Intl.NumberFormat(loc(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(x.mean)));
      });
      L.appendChild(dg);
      // severity × likelihood
      const R = el('div'); R.appendChild(el('h3', 'ds-h3', t('c_riskmx') + (adom === 'all' ? '' : ' · ' + dname(adom)))); R.appendChild(el('p', 'wf-sub', t('ds_riskmx_s')));
      const mxb = el('div'); mxb.style.position = 'relative'; R.appendChild(mxb);
      g.append(L, R); c.appendChild(g);
      rkMatrix(mxb, rsD);
      // most frequent high risks
      const T = el('div'); T.appendChild(el('h3', 'ds-h3', t('ds_top_high', { n: facR.size }) + (adom === 'all' ? '' : ' · ' + dname(adom))));
      const cnt = d3.rollups(rsD.filter((r) => r.level === 'high'), (v) => new Set(v.map((r) => r.facility_id)).size, (r) => r.indicator).sort((a2, b2) => b2[1] - a2[1] || d3.ascending(a2[0], b2[0])).slice(0, 10);
      if (!cnt.length) T.appendChild(el('p', 'wf-empty', t('ds_none_high')));
      cnt.forEach(([code, k]) => {
        const r = el('div', 'ds-top'); const tx = el('div'); const gl = el('div', 'ds-top-l', gapLabel(code)); tx.append(gl, el('div', 'ds-std', t('ds_std', { l: indLabel(code) })));
        const m = el('div', 'rk-meta'); const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[window.WF.CDOM[code]]); m.append(dd, document.createTextNode(codeTxt(code) + ' · ' + dname(window.WF.CDOM[code]))); tx.append(m);
        r.append(tx, dsStack([[k, RK.high, '']], facR.size, 10), el('div', 'ds-num', k + ' / ' + facR.size));
        T.appendChild(r);
      });
      c.appendChild(T);
    }
  }

  /* ---- Step 4: plans and budgets ---- */
  {
    const c = dsCard('card-' + level + '-plan', t('ds_plan_t'), t('ds_plan_s'));
    const sum = (a) => a.reduce((s, r) => s + (r.budget || 0), 0);
    const pp = dash.params(), ah = ['st', 'mt'].includes(pp.ah) ? pp.ah : 'all', af = ['loc', 'ext'].includes(pp.af) ? pp.af : 'all';
    const isF = (r, f) => (f === 'ext' ? r.funding === 'ext' : r.funding !== 'ext');
    const ar = ['high', 'med', 'low'].includes(pp.ar) ? pp.ar : 'all', ad = DOMS.includes(pp.ad) ? pp.ad : 'all';
    const rk = new Map(S.risks.map((r) => [r.facility_id + '|' + r.indicator, r.severity + r.likelihood]));
    S.plan.forEach((r) => { r._risk = rk.get(r.facility_id + '|' + r.indicator) ?? null; r._lvl = r._risk == null ? 'none' : r._risk >= RK_HIGH ? 'high' : r._risk >= RK_MED ? 'med' : 'low'; });
    const Pbase = S.plan.filter((r) => (ar === 'all' || r._lvl === ar) && (ad === 'all' || r.domain === ad));
    const P = Pbase.filter((r) => (ah === 'all' || r.horizon === ah) && (af === 'all' || isF(r, af)));
    const filtered = ah !== 'all' || af !== 'all' || ar !== 'all' || ad !== 'all';
    const ownA = Pbase.filter((r) => isF(r, 'loc')), extA = Pbase.filter((r) => isF(r, 'ext'));
    // budget line filters: risk level and technical domain
    {
      const fl2 = el('div', 'rk-filters');
      const pills = (lab, opts, cur, key) => { const bar = el('div', 'wf-sortbar'); bar.appendChild(el('span', 'wf-meta', lab + ':'));
        opts.forEach(([k, l, n]) => { const bt = el('button', null, l); bt.type = 'button'; bt.setAttribute('aria-pressed', String(k === cur)); if (n != null) bt.appendChild(el('small', 'rk-n', ' ' + n)); bt.onclick = () => dash.setParams({ [key]: k }); bar.appendChild(bt); }); return bar; };
      const byL = (l) => S.plan.filter((r) => (ad === 'all' || r.domain === ad) && (l === 'all' || r._lvl === l)).length;
      const byD = (d) => S.plan.filter((r) => (ar === 'all' || r._lvl === ar) && (d === 'all' || r.domain === d)).length;
      fl2.append(pills(t('ds_f_risk'), [['all', t('ds_all'), byL('all')], ['high', '▲ ' + t('ds_k_high'), byL('high')], ['med', '■ ' + t('ds_k_med'), byL('med')], ['low', '▼ ' + t('ds_k_low'), byL('low')]], ar, 'ar'),
        pills(t('domain'), [['all', t('ds_all'), byD('all')], ...DOMS.map((k) => [k, dname(k), byD(k)])], ad, 'ad'));
      c.appendChild(fl2);
    }
    const own = P.filter((r) => isF(r, 'loc')), ext = P.filter((r) => isF(r, 'ext'));
    if (filtered) {
      const fb = el('div', 'ds-fbar');
      const lab = [ar !== 'all' ? t('ds_k_' + ar) : null, ad !== 'all' ? dname(ad) : null, ah !== 'all' ? t('pl_h_' + ah) : null, af !== 'all' ? (af === 'ext' ? t('ds_k_ext') : t('ds_k_own')) : null].filter(Boolean).join(' · ');
      fb.append(el('span', null, t('ds_filtered', { f: lab })));
      const rb = el('button', 'wf-btn wf-btn-primary pl-btn', '↺ ' + t('ds_full_budget')); rb.type = 'button'; rb.onclick = () => dash.setParams({ ah: 'all', af: 'all', ar: 'all', ad: 'all', env: '' });
      fb.appendChild(rb); c.appendChild(fb);
    }
    const facP = new Set(S.plan.map((r) => r.facility_id));
    const highNo = S.risks.filter((r) => dsLvl(r) === 'high' && !S.plan.some((p) => p.facility_id === r.facility_id && p.indicator === r.indicator)).length;
    const kk = el('div', 'wf-kpis');
    kk.append(dsKpi('kc-overall', t('ds_k_actions'), String(P.length), t('ds_k_actions_s', { a: facP.size, b: N })),
      dsKpi('kc-hcf', t('ds_k_budget'), usdK(sum(P)), t('ds_k_budget_s', { s: P.filter((r) => r.horizon === 'st').length, m: P.filter((r) => r.horizon === 'mt').length })),
      dsKpi('kc-green', t('ds_k_own'), usdK(sum(own)), t('ds_k_share', { p: sum(P) ? Math.round(100 * sum(own) / sum(P)) : 0 })),
      dsKpi('kc-red', t('ds_k_ext'), usdK(sum(ext)), t('ds_k_highno', { n: highNo })));
    c.appendChild(kk);
    if (!S.plan.length) { c.appendChild(el('p', 'wf-empty', t('ds_none_plan'))); box.appendChild(c); }
    else {
      // timeframe × resources matrix
      const mxw = el('div', 'ds-mx');
      const cell = (rs, cls, head, h, f) => {
        const d = el(h !== undefined ? 'button' : 'div', 'ds-mc ' + (cls || ''));
        if (head) d.textContent = head; else d.append(el('div', 'ds-mc-v', usdK(sum(rs))), el('div', 'ds-mc-s', t('ds_n_actions', { n: rs.length })));
        if (h !== undefined) { d.type = 'button'; d.classList.add('ds-click'); const inF = (ah === 'all' || h === ah) && (af === 'all' || f === af) && (h !== 'all' || ah === 'all') && (f !== 'all' || af === 'all'); if (ah === h && af === f) d.classList.add('ds-sel'); else if (filtered && !inF) d.classList.add('ds-dim'); d.onclick = () => dash.setParams(ah === h && af === f ? { ah: 'all', af: 'all' } : { ah: h, af: f }); }
        return d;
      };
      const H = [['st', '⚡ ' + t('pl_h_st')], ['mt', t('pl_h_mt')]], F = [['loc', t('ds_k_own')], ['ext', t('ds_k_ext')]];
      mxw.append(cell(null, 'ds-mh', ' '), ...F.map(([f, l]) => cell(null, 'ds-mh ds-mh-' + f, l, 'all', f)), cell(null, 'ds-mh', t('ds_total')));
      H.forEach(([h, l]) => {
        mxw.append(cell(null, 'ds-mr', l, h, 'all'));
        F.forEach(([f]) => mxw.append(cell(Pbase.filter((r) => r.horizon === h && isF(r, f)), 'ds-c-' + f, null, h, f)));
        mxw.append(cell(Pbase.filter((r) => r.horizon === h), 'ds-ct', null, h, 'all'));
      });
      mxw.append(cell(null, 'ds-mr', t('ds_total')), cell(ownA, 'ds-ct', null, 'all', 'loc'), cell(extA, 'ds-ct', null, 'all', 'ext'), cell(Pbase, 'ds-ct ds-cg', null, 'all', 'all'));
      const mwrap = el('div'); mwrap.append(el('h3', 'ds-h3', t('ds_mx_t')), el('p', 'wf-sub', t('ds_mx_hint')), mxw); c.appendChild(mwrap);
      const g = el('div', 'ds-two');
      const L = el('div'); L.appendChild(el('h3', 'ds-h3', t('ds_by_unit', { u: unitLab.toLowerCase() })));
      const uu = S.units.map((u) => { const p = P.filter((r) => S.unitOf(r) === u.key); return { u, n: p.length, own: sum(p.filter((r) => r.funding !== 'ext')), ext: sum(p.filter((r) => r.funding === 'ext')) }; }).map((o) => Object.assign(o, { tot: o.own + o.ext })).sort((a, b) => b.tot - a.tot);
      const mx = d3.max(uu, (o) => o.tot) || 1;
      const hd = el('div', 'ds-row ds-head'); hd.append(el('div', null, unitLab), el('div', null, t('ds_budget_bar')), el('div', 'ds-num', t('ds_total'))); L.appendChild(hd);
      uu.forEach((o) => {
        const r = el('div', 'ds-row'); const lab = el('div', 'ds-lab', o.u.label);
        if (o.u.f) { lab.classList.add('ds-link'); lab.onclick = () => goFacility(o.u.f); }
        else { lab.classList.add('ds-link'); lab.onclick = () => { const dr = rows('district_rollup'); const d = dr && dr.find((x) => x.district === o.u.key && x.source === 'facilities'); if (d) { dash.setParams({ district: d.district_id }); showTab('district', true); } }; }
        r.append(lab, dsStack([[o.own, 'var(--pl-loc)', t('ds_k_own') + ': ' + usd(o.own)], [o.ext, 'var(--pl-ext)', t('ds_k_ext') + ': ' + usd(o.ext)]], mx), el('div', 'ds-num', usdK(o.tot) + ' · ' + o.n));
        L.appendChild(r);
      });
      L.appendChild(dsLegend([['var(--pl-loc)', t('ds_k_own')], ['var(--pl-ext)', t('ds_k_ext')]]));
      const R = el('div'); R.appendChild(el('h3', 'ds-h3', t('ds_by_dom_b')));
      const bd = DOMS.map((k) => { const p = P.filter((r) => r.domain === k); return { k, own: sum(p.filter((r) => r.funding !== 'ext')), ext: sum(p.filter((r) => r.funding === 'ext')), n: p.length }; }).sort((a, b) => (b.own + b.ext) - (a.own + a.ext));
      const mx2 = d3.max(bd, (o) => o.own + o.ext) || 1;
      bd.forEach((o) => {
        const r = el('div', 'ds-row'); const lab = el('div', 'ds-lab'); const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[o.k]); lab.append(dd, document.createTextNode(dname(o.k)));
        r.append(lab, dsStack([[o.own, 'var(--pl-loc)', usd(o.own)], [o.ext, 'var(--pl-ext)', usd(o.ext)]], mx2), el('div', 'ds-num', usdK(o.own + o.ext) + ' · ' + o.n));
        R.appendChild(r);
      });
      g.append(L, R); c.appendChild(g);
      // funding scenario: a limited envelope for the actions shown, highest risk first
      {
        const sc = el('div', 'ds-scn'); sc.appendChild(el('h3', 'ds-h3', t('ds_scn_t'))); sc.appendChild(el('p', 'wf-sub', t('ds_scn_s')));
        const row = el('div', 'ds-scn-in'); const inp = el('input', 'rk-in ds-env'); inp.type = 'number'; inp.min = 0; inp.step = 500; inp.placeholder = t('ds_scn_ph');
        const env = +pp.env > 0 ? +pp.env : null; if (env) inp.value = env;
        inp.addEventListener('change', () => dash.setParams({ env: inp.value ? String(Math.max(0, +inp.value)) : '' }));
        row.append(el('span', null, t('ds_scn_lab') + ' (' + CUR() + ')'), inp); sc.appendChild(row);
        const PE = P.filter((r) => isF(r, 'ext'));
        if (env && !PE.length) sc.appendChild(el('p', 'wf-empty', t('ds_scn_noext')));
        if (env && PE.length) {
          const ord = [...PE].sort((x, y) => (y._risk ?? -1) - (x._risk ?? -1) || (x.budget || 0) - (y.budget || 0));
          let left = env; const fund = new Set();
          ord.forEach((r) => { const v = r.budget || 0; if (v <= left) { fund.add(r); left -= v; } });
          const F2 = [...fund], hiAll = PE.filter((r) => r._lvl === 'high'), hiF = F2.filter((r) => r._lvl === 'high');
          const kk2 = el('div', 'wf-kpis');
          kk2.append(dsKpi('kc-green', t('ds_scn_k1'), F2.length + ' / ' + PE.length, usd(env - left) + ' ' + t('ds_scn_used')),
            dsKpi('kc-red', t('ds_scn_k2'), hiF.length + ' / ' + hiAll.length, hiF.length === hiAll.length ? t('ds_scn_allhigh') : t('ds_scn_needhigh', { v: usd(hiAll.filter((r) => !fund.has(r)).reduce((s2, r) => s2 + (r.budget || 0), 0)) })),
            dsKpi('kc-overall', t('ds_scn_k3'), String(new Set(F2.map((r) => r.facility_id)).size) + ' / ' + new Set(PE.map((r) => r.facility_id)).size, ''),
            dsKpi('kc-hcf', t('ds_scn_k4'), usd(left), t('ds_scn_gap', { v: usd(PE.reduce((s2, r) => s2 + (r.budget || 0), 0) - (env - left)) })));
          sc.appendChild(kk2);
          const L2 = el('div'); const hd2 = el('div', 'ds-row ds-head'); hd2.append(el('div', null, unitLab), el('div', null, t('ds_scn_bar')), el('div', 'ds-num', t('ds_scn_col'))); L2.appendChild(hd2);
          const uu2 = S.units.map((u) => { const p2 = PE.filter((r) => S.unitOf(r) === u.key); const f2 = p2.filter((r) => fund.has(r)); return { u, tot: sum(p2), f: sum(f2), nf: f2.length, n: p2.length }; }).filter((o) => o.n).sort((x, y) => y.f - x.f || y.tot - x.tot);
          const mx3 = d3.max(uu2, (o) => o.tot) || 1;
          uu2.forEach((o) => { const r = el('div', 'ds-row'); r.append(el('div', 'ds-lab', o.u.label), dsStack([[o.f, 'var(--sc2,#2e7d32)', t('ds_scn_funded') + ': ' + usd(o.f)], [o.tot - o.f, 'var(--cds-chart-muted,#c9ced6)', t('ds_scn_notf') + ': ' + usd(o.tot - o.f)]], mx3), el('div', 'ds-num', usdK(o.f) + ' · ' + o.nf + '/' + o.n)); L2.appendChild(r); });
          L2.appendChild(dsLegend([['var(--sc2,#2e7d32)', t('ds_scn_funded')], ['var(--cds-chart-muted,#c9ced6)', t('ds_scn_notf')]]));
          sc.appendChild(L2);
          window.WF._dsFund = fund;
        } else window.WF._dsFund = null;
        c.appendChild(sc);
      }
      // the actions behind the figures
      {
        const al = el('div'); al.appendChild(el('h3', 'ds-h3', t('ds_al_t', { n: P.length })));
        const fund = window.WF._dsFund;
        const hd3 = el('div', 'ds-arow ds-head'); hd3.append(el('div', null, t('ds_al_risk')), el('div', null, t('ds_al_act')), el('div', null, t('ds_facility')), el('div', null, t('ds_al_cat')), el('div', 'ds-num', t('ds_al_bud'))); al.appendChild(hd3);
        const ord = [...P].sort((x, y) => (y._risk ?? -1) - (x._risk ?? -1) || (y.budget || 0) - (x.budget || 0));
        const all = dash.params().alall === '1', shown = all ? ord : ord.slice(0, 15);
        const nl = lang() === 'nl';
        shown.forEach((r) => {
          const f = S.fl.find((x) => x.facility_id === r.facility_id) || {};
          const row = el('div', 'ds-arow' + (fund && fund.has(r) ? ' ds-funded' : ''));
          const rc = el('div'); if (r._risk != null) { const ch = rkChip(rkLevel(r._risk)); ch.textContent = RK_ICON[rkLevel(r._risk)] + ' ' + r._risk; rc.appendChild(ch); } else rc.textContent = '—';
          const tx = el('div'); tx.append(el('div', 'ds-top-l', lt(r, 'action') || '')); const m = el('div', 'rk-meta'); const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[r.domain]); m.append(dd, document.createTextNode(codeTxt(r.indicator) + ' · ' + dname(r.domain))); tx.appendChild(m);
          const fc = el('div', 'ds-link', f.facility || ''); fc.onclick = () => goFacility(f);
          row.append(rc, tx, fc, el('div', 'wf-meta', t('pl_hs_' + r.horizon) + ' · ' + (r.funding === 'ext' ? t('ds_k_ext') : t('ds_k_own'))), el('div', 'ds-num', usd(r.budget) + (fund && fund.has(r) ? ' ✓' : '')));
          al.appendChild(row);
        });
        if (ord.length > 15) { const mb = el('button', 'wf-btn wf-btn-ghost pl-btn', all ? t('rk_less') : t('ds_al_more', { n: ord.length })); mb.type = 'button'; mb.style.width = 'auto'; mb.style.marginTop = '8px'; mb.onclick = () => dash.setParams({ alall: all ? '0' : '1' }); al.appendChild(mb); }
        c.appendChild(al);
      }
      c.appendChild(el('p', 'wf-note', t('ds_plan_note')));
      box.appendChild(c);
    }
  }

  /* ---- Step 5: implementation ---- */
  {
    const c = dsCard('card-' + level + '-impl', t('ds_impl_t'), t('ds_impl_s'));
    const ST = ['done', 'ongoing', 'delay', 'todo'], SC = { done: 'var(--sc2,#2e7d32)', ongoing: '#2f5fb3', delay: 'var(--rk-med)', todo: 'var(--cds-chart-muted,#c9ced6)' };
    // which plans: the current ones, or the earlier plans of facilities that already had a second assessment (final status)
    const hasPrev = S.fl.some((f) => f.prev_round);
    const ipl = hasPrev && dash.params().ipl === 'prev' ? 'prev' : 'cur';
    if (hasPrev) {
      const bar = el('div', 'wf-sortbar'); bar.appendChild(el('span', 'wf-meta', t('ds_ipl') + ':'));
      [['cur', t('ds_ipl_cur')], ['prev', t('ds_ipl_prev')]].forEach(([k, l]) => { const bt = el('button', null, l); bt.type = 'button'; bt.setAttribute('aria-pressed', String(k === ipl)); bt.onclick = () => dash.setParams({ ipl: k }); bar.appendChild(bt); });
      c.appendChild(bar);
    }
    const PLAN = ipl === 'cur' ? S.plan : (() => { const K2 = new Set(S.fl.filter((f) => f.prev_round).map((f) => f.facility_id + '|' + f.prev_round));
      return (window.WF.DATA.improvement_plan || []).filter((r) => K2.has(r.facility_id + '|' + r.round) && r.selected !== false && (r.action_en || r.action_nl) && plStatusKey(r.status) !== 'none'); })();
    const n = {}; ST.forEach((k) => { n[k] = 0; }); PLAN.forEach((r) => n[plStatusKey(r.status)]++);
    const spent = PLAN.reduce((s, r) => s + (r.spent || 0), 0), bud = PLAN.reduce((s, r) => s + (r.budget || 0), 0);
    const kk = el('div', 'wf-kpis');
    kk.append(dsKpi('kc-green', t('pl_s_done'), String(n.done), t('ds_of_actions', { n: PLAN.length })), dsKpi('kc-hcf', t('pl_s_ongoing'), String(n.ongoing), ''),
      dsKpi('kc-yellow', t('pl_s_delay'), String(n.delay), ''), dsKpi('kc-overall', t('ds_k_spent'), usdK(spent), t('ds_k_spent_s', { p: bud ? Math.round(100 * spent / bud) : 0 })));
    c.appendChild(kk);
    if (PLAN.length) {
      const L = el('div');
      const hd = el('div', 'ds-row ds-head'); hd.append(el('div', null, unitLab), el('div', null, t('ds_status_bar')), el('div', 'ds-num', t('ds_done_of'))); L.appendChild(hd);
      S.units.map((u) => { const p = PLAN.filter((r) => S.unitOf(r) === u.key); const o = { u, tot: p.length }; ST.forEach((k) => { o[k] = p.filter((r) => plStatusKey(r.status) === k).length; }); return o; })
        .filter((o) => o.tot).sort((a, b) => b.done / b.tot - a.done / a.tot)
        .forEach((o) => { const r = el('div', 'ds-row'); r.append(el('div', 'ds-lab', o.u.label), dsStack(ST.map((k) => [o[k], SC[k], t('pl_s_' + k) + ': ' + o[k]]), o.tot), el('div', 'ds-num', o.done + ' / ' + o.tot)); L.appendChild(r); });
      L.appendChild(dsLegend(ST.map((k) => [SC[k], t('pl_s_' + k)])));
      c.appendChild(L);
    }
    c.appendChild(el('p', 'wf-note', t('ds_impl_note')));
    box.appendChild(c);
  }

  /* ---- Step 5: progress between assessments ---- */
  {
    const c = dsCard('card-' + level + '-prog', t('ds_prog_t'), t('ds_prog_s'));
    const two = S.fl.filter((f) => f.prev_round);
    if (!two.length) c.appendChild(el('p', 'wf-empty', t('ds_none_prog', { n: N })));
    else {
      const D = window.WF.DATA;
      const per = two.map((f) => {
        const hi = (D.risk_scores || []).filter((r) => r.facility_id === f.facility_id && String(r.round) === String(f.prev_round) && !r.na && r.severity != null && r.severity + r.likelihood >= RK_HIGH);
        const now = new Map((D.indicator_scores || []).filter((x) => x.facility_id === f.facility_id && String(x.round) === String(f.round)).map((x) => [x.indicator, x.score]));
        const pl = (D.improvement_plan || []).filter((r) => r.facility_id === f.facility_id && String(r.round) === String(f.prev_round) && r.selected !== false && (r.action_en || r.action_nl) && plStatusKey(r.status) !== 'none');
        return { f, hi: hi.length, fixed: hi.filter((r) => now.get(r.indicator) === 2).length, pl: pl.length, done: pl.filter((r) => plStatusKey(r.status) === 'done').length, d: f.delta_overall };
      });
      const sumK = (k) => per.reduce((x, o) => x + o[k], 0);
      const kk = el('div', 'wf-kpis');
      const md = d3.mean(per, (o) => o.d);
      kk.append(dsKpi('kc-overall', t('ds_pk_n'), two.length + ' / ' + N, t('ds_pk_n_s', { u: per.filter((o) => o.d > 0).length, w: per.filter((o) => o.d < 0).length })),
        dsKpi('kc-green', t('ds_pk_d'), (md > 0 ? '+' : '') + (Math.round(md * 10) / 10) + ' ' + t('ds_pts'), pct(d3.mean(two, (f) => f.prev_overall)) + ' → ' + pct(d3.mean(two, (f) => f.overall))),
        dsKpi('kc-red', t('pg_k_high'), sumK('fixed') + ' / ' + sumK('hi'), t('pg_k_high_s')),
        dsKpi('kc-hcf', t('ds_pk_done'), sumK('done') + ' / ' + sumK('pl'), t('ds_pk_done_s')));
      c.appendChild(kk);
      // domain means before → after
      const g = el('div', 'pg-dom');
      g.append(el('div', 'rk-dh', t('domain')), el('div', 'rk-dh', t('ds_pk_dom')), el('div', 'rk-dh pl-r', t('pg_change')), el('div', 'rk-dh', ''));
      DOMS.forEach((k) => {
        const a2 = d3.mean(two, (f) => f['prev_' + k]), b2 = d3.mean(two, (f) => f[k]);
        const lab = el('div', 'pg-dl'); const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[k]); lab.append(dd, document.createTextNode(dname(k)));
        const tr = el('div', 'pg-track');
        if (a2 != null && b2 != null) { const lo = Math.min(a2, b2), hi2 = Math.max(a2, b2); const ln = el('div', 'pg-line'); ln.style.left = lo + '%'; ln.style.width = (hi2 - lo) + '%'; ln.style.background = b2 >= a2 ? color(DCOL[k]) : 'var(--rk-high)'; tr.appendChild(ln);
          const pa = el('div', 'pg-dot pg-a'); pa.style.left = a2 + '%'; pa.title = pct(a2); tr.appendChild(pa); const pb = el('div', 'pg-dot pg-b'); pb.style.left = b2 + '%'; pb.style.background = color(DCOL[k]); pb.title = pct(b2); tr.appendChild(pb); }
        const d = a2 != null && b2 != null ? Math.round((b2 - a2) * 10) / 10 : null;
        g.append(lab, tr, el('div', 'pl-r pg-d ' + (d > 0 ? 'pg-up' : d < 0 ? 'pg-down' : ''), d == null ? '—' : (d > 0 ? '▲ +' : d < 0 ? '▼ ' : '') + d), el('div', null, ''));
      });
      c.appendChild(g);
      const lg = el('div', 'wf-legend'); { const s1 = el('span'); s1.append(el('i', 'pg-dot pg-a pg-leg'), document.createTextNode(t('ds_pk_first'))); const s2 = el('span'); const d2 = el('i', 'pg-dot pg-b pg-leg'); d2.style.background = 'var(--color-fg)'; s2.append(d2, document.createTextNode(t('ds_pk_second'))); lg.append(s1, s2); } c.appendChild(lg);
      // per facility (district) or per district (national)
      const units = level === 'district' ? per.map((o) => ({ label: o.f.facility, f: o.f, a: o.f.prev_overall, b: o.f.overall, sub: mon(o.f.prev_date) + ' → ' + mon(o.f.date), hi: o.hi, fixed: o.fixed, pl: o.pl, done: o.done }))
        : [...d3.group(per, (o) => o.f.district)].map(([dn, v]) => ({ label: dn, district: dn, a: d3.mean(v, (o) => o.f.prev_overall), b: d3.mean(v, (o) => o.f.overall), sub: t(v.length === 1 ? 'ds_pk_nfac1' : 'ds_pk_nfac', { n: v.length }), hi: d3.sum(v, (o) => o.hi), fixed: d3.sum(v, (o) => o.fixed), pl: d3.sum(v, (o) => o.pl), done: d3.sum(v, (o) => o.done) }));
      c.appendChild(el('h3', 'ds-h3', level === 'district' ? t('ds_pk_byfac') : t('ds_pk_bydist')));
      const hd = el('div', 'ds-prow ds-head'); hd.append(el('div', null, level === 'district' ? t('ds_facility') : t('ds_district')), el('div', null, level === 'district' ? t('ds_rounds') : t('ds_pk_fac')), el('div', null, '0 — 100 %'), el('div', 'ds-num', t('pg_change')), el('div', 'ds-num', t('ds_pk_hi_short'))); c.appendChild(hd);
      units.sort((x, y) => (y.b - y.a) - (x.b - x.a)).forEach((u) => {
        const r = el('div', 'ds-prow');
        const lab = el('div', 'ds-lab ds-link', u.label);
        lab.onclick = u.f ? () => goFacility(u.f) : () => { const dr = rows('district_rollup'); const d = dr && dr.find((x) => x.district === u.district && x.source === 'facilities'); if (d) { dash.setParams({ district: d.district_id }); showTab('district', true); } };
        const tr = el('div', 'pg-track'); const lo = Math.min(u.a, u.b), hi2 = Math.max(u.a, u.b);
        const ln = el('div', 'pg-line'); ln.style.left = lo + '%'; ln.style.width = (hi2 - lo) + '%'; ln.style.background = u.b >= u.a ? 'var(--sc2,#2e7d32)' : 'var(--rk-high)'; tr.appendChild(ln);
        const pa = el('div', 'pg-dot pg-a'); pa.style.left = u.a + '%'; pa.title = pct(u.a); tr.appendChild(pa); const pb = el('div', 'pg-dot pg-b'); pb.style.left = u.b + '%'; pb.style.background = 'var(--color-fg)'; pb.title = pct(u.b); tr.appendChild(pb);
        const d = Math.round((u.b - u.a) * 10) / 10;
        r.append(lab, el('div', 'wf-meta', u.sub), tr, el('div', 'ds-num pg-d ' + (d > 0 ? 'pg-up' : d < 0 ? 'pg-down' : ''), (d > 0 ? '▲ +' : d < 0 ? '▼ ' : '') + d), el('div', 'ds-num', u.fixed + ' / ' + u.hi));
        c.appendChild(r);
      });
      c.appendChild(el('p', 'wf-note', t('ds_pk_note')));
    }
    box.appendChild(c);
  }
}
