/*==============================================================================
 * PAGE SCRIPT, PART 9: Step 4, improvement plan and budget
 * Each problem can have actions with a cost, a timeframe (st = short term, mt = medium term),
 * a funding type (loc = own means, ext = external funding), a responsible and a status.
 * The facility manager ticks the actions kept in the plan; the selection is stored in the
 * browser (localStorage) until the Excel file is downloaded. renderPlan() draws the plan
 * table and the budget breakdowns; plDownload() exports the plan as CSV.
 * TO ADAPT: the currency is a setting (see CUR() in part 10).
 ==============================================================================*/
/* ---------- Step 4 · improvement plan: proposed actions + manager's selection ---------- */
const PL_HOR = ['st', 'mt'];
const PL_FUND = ['loc', 'ext'];
const PL_FVAR = { loc: 'var(--pl-loc)', ext: 'var(--pl-ext)' };
const PL_HICON = { st: '⚡ ', mt: '' };
const PL_TOP = 15;
let plShowAll = false, plLastId = null;
const usd = (v) => (v == null ? '—' : CUR() + ' ' + new Intl.NumberFormat(loc(), { maximumFractionDigits: 0 }).format(v));
const usdK = (v) => (v >= 10000 ? CUR() + ' ' + new Intl.NumberFormat(loc(), { maximumFractionDigits: 1 }).format(v / 1000) + 'k' : usd(v));
const plMonth = (ym) => { if (!ym) return '—'; const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1); return isNaN(d) ? ym : d.toLocaleDateString(loc(), { month: 'short', year: 'numeric' }); };
const plStatusKey = (s) => (/not planned|niet gepland/i.test(s || '') ? 'none' : /complet|afgerond/i.test(s || '') ? 'done' : /delay|vertrag/i.test(s || '') ? 'delay' : /ongoing|lopend/i.test(s || '') ? 'ongoing' : 'todo');
const plFundChip = (f) => { const c = el('span', 'pl-fchip'); const sw = el('i', 'pl-sw pl-sw-' + f); sw.style.background = PL_FVAR[f]; c.append(sw, document.createTextNode(t('pl_f_' + f))); return c; };
const plHorChip = (h) => el('span', 'pl-hchip pl-h-' + h, PL_HICON[h] + t('pl_hs_' + h));

// ── selection state: default = the proposal in the data (selected flag); the manager's ticks are kept in this browser
const PL_SEL = new Map();
const plKey = (id, rnd) => 'wf-plan-sel:' + id + '|' + rnd;
function plDefault(id, rnd) {
  return new Set((rows('improvement_plan') || []).filter((r) => r.facility_id === id && String(r.round) === String(rnd) && r.selected !== false && (r.action_en || r.action_nl)).map((r) => r.indicator));
}
function plSelSet(id, rnd) {
  const k = plKey(id, rnd);
  if (!PL_SEL.has(k)) {
    let s = null;
    if (!window.WF_RO) try { const raw = window.localStorage.getItem(k); if (raw) s = new Set(JSON.parse(raw)); } catch (e) { s = null; }
    PL_SEL.set(k, s || plDefault(id, rnd));
  }
  return PL_SEL.get(k);
}
function plSave(id, rnd) { try { window.localStorage.setItem(plKey(id, rnd), JSON.stringify([...plSelSet(id, rnd)])); } catch (e) { /* storage unavailable: selection kept for this session only */ } }
function plReset(id, rnd) { PL_SEL.set(plKey(id, rnd), plDefault(id, rnd)); try { window.localStorage.removeItem(plKey(id, rnd)); } catch (e) { /* ignore */ } }
function plIsCustom(id, rnd) { const a = plSelSet(id, rnd), b = plDefault(id, rnd); return a.size !== b.size || [...a].some((x) => !b.has(x)); }
function plLatestRound(id) { return wfLatestRound(id); }
function plInPlan(id) { const rnd = plLatestRound(id); if (rnd == null) return new Set(); const s = plSelSet(id, rnd); const has = new Set((rows('improvement_plan') || []).filter((r) => r.facility_id === id && String(r.round) === String(rnd) && (r.action_en || r.action_nl)).map((r) => r.indicator)); return new Set([...s].filter((c) => has.has(c))); }
function plRerender(id) { wfRerender(id); }

function plDownload(id, items) {
  const f = (rows('facility_scores') || []).find((x) => x.facility_id === id) || {};
  const nl = lang() === 'nl';
  const H = ['Facility', 'Assessment date', 'Indicator', 'Domain', 'Problem', 'Risk score', 'Risk level', 'Action', 'Timeframe', 'Resources', 'Estimated budget (' + CUR() + ')', 'Target month', 'Responsible', 'Status'];
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [H.map(q).join(';')];
  items.forEach((r) => lines.push([f.facility || id, f.date || r.date, r.indicator, dname(r.domain), r.rk ? (nl ? r.rk.problem_nl : r.rk.problem_en) : '', r.risk ?? '', r.level ? t('rk_' + r.level) : '',
    nl ? r.action_nl : r.action_en, t('pl_h_' + r.horizon), t('pl_f_' + r.funding), r.budget ?? '', r.target || '', (nl ? r.responsible_nl : r.responsible_en) || '', r.status && plStatusKey(r.status) !== 'none' ? r.status : 'Not yet started'].map(q).join(';')));
  const tot = items.reduce((s, r) => s + (r.budget || 0), 0);
  lines.push(['', '', '', '', '', '', '', 'TOTAL (' + items.length + ')', '', '', tot, '', '', ''].map(q).join(';'));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'WASHFIT_improvement_plan_' + String(f.facility || id).replace(/[^A-Za-z0-9]+/g, '_') + '_' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function renderPlan(id) {
  const kpis = $('s-plan-kpis'), list = $('s-plan-list'), mx = $('s-plan-mx'), dom = $('s-plan-dombars'), gapBox = $('s-plan-gaps'), more = $('s-plan-more'), tools = $('s-plan-tools');
  [kpis, list, mx, dom, gapBox, tools].forEach((b) => b.replaceChildren());
  more.hidden = true;
  if (plLastId !== id) { plShowAll = false; plLastId = id; }
  const plan = rows('improvement_plan');
  if (failed(['improvement_plan'])) { fail(list); return; }
  const lastR = plLatestRound(id);
  const SEL = lastR == null ? new Set() : plSelSet(id, lastR);
  const risks = (rows('risk_scores') || []).filter((r) => r.facility_id === id && String(r.round) === String(lastR)).map((r) => { const ok = r.severity != null && r.likelihood != null; return { ...r, risk: ok ? r.severity + r.likelihood : null, level: ok ? rkLevel(r.severity + r.likelihood) : 'none' }; });
  const rIdx = new Map(risks.map((r) => [r.indicator, r]));
  if (lastR != null) wfEnsureProblems(id, lastR);
  const editing = WF_EDIT.plan;
  const pIdx = new Map((plan || []).filter((r) => r.facility_id === id && String(r.round) === String(lastR)).map((r) => [r.indicator, r]));
  // one line per problem of the latest assessment: its action (if any) — problems without an action yet are shown as empty lines
  const all = risks.filter((rk) => !rk.na).map((rk) => {
    const r = pIdx.get(rk.indicator);
    const has = !!(r && (r.action_en || r.action_nl));
    return r ? { ...r, src: r, risk: rk.risk, level: rk.level, rk, virtual: !has, on: has && SEL.has(rk.indicator) }
      : { facility_id: id, round: lastR, indicator: rk.indicator, domain: rk.domain, action_en: '', action_nl: '', horizon: 'st', funding: 'loc', budget: null, target: null, src: null, risk: rk.risk, level: rk.level, rk, virtual: true, on: false };
  });

  const p = dash.params();
  const pdom = p.pdom === 'all' || DOMS.includes(p.pdom) ? p.pdom : 'all';
  const phor = p.phor === 'all' || PL_HOR.includes(p.phor) ? p.phor : 'all';
  const pfund = ['all', ...PL_FUND].includes(p.pfund) ? p.pfund : 'all';
  const psel = ['all', 'in', 'out'].includes(p.psel) ? p.psel : 'all';
  const pord = ['risk', 'budget', 'target'].includes(p.pord) ? p.pord : 'risk';
  const inFund = (r, f) => f === 'all' || r.funding === f;
  const fDom = (r) => pdom === 'all' || r.domain === pdom;
  const fHor = (r) => phor === 'all' || (!r.virtual && r.horizon === phor);
  const fFund = (r) => pfund === 'all' || (!r.virtual && inFund(r, pfund));
  const fSel = (r) => psel === 'all' || (psel === 'in' ? r.on : !r.on);

  const n = (pred) => all.filter(pred).length;
  const di = [['all', t('rk_all'), n(() => true)], ...DOMS.map((k) => [k, dname(k), n((r) => r.domain === k)])]; di.label = t('domain') + ':';
  rkPills($('s-plan-dom'), di, pdom, 'pdom');
  const hi = [['all', t('rk_all'), n(fDom)], ...PL_HOR.map((h) => [h, PL_HICON[h] + t('pl_h_' + h), n((r) => fDom(r) && r.horizon === h)])]; hi.label = t('pl_tf') + ':';
  rkPills($('s-plan-hor'), hi, phor, 'phor');
  const fi = [['all', t('rk_all'), n((r) => fDom(r) && fHor(r))], ...PL_FUND.map((f) => [f, t('pl_f_' + f), n((r) => fDom(r) && fHor(r) && r.funding === f)])]; fi.label = t('pl_res') + ':';
  rkPills($('s-plan-fund'), fi, pfund, 'pfund');
  const base3 = (r) => fDom(r) && fHor(r) && fFund(r);
  const si = [['all', t('pl_sel_all'), n(base3)], ['in', '☑ ' + t('pl_sel_in'), n((r) => base3(r) && r.on)], ['out', '☐ ' + t('pl_sel_out'), n((r) => base3(r) && !r.on)]]; si.label = t('pl_show') + ':';
  rkPills($('s-plan-sel'), si, psel, 'psel');
  const oi = [['risk', t('rk_risk'), null], ['budget', t('pl_budget'), null], ['target', t('pl_target'), null]]; oi.label = t('sort') + ':';
  rkPills($('s-plan-ord'), oi, pord, 'pord');
  { const lg = $('s-plan-leg'); lg.replaceChildren(); PL_FUND.forEach((f) => { const s = el('span'); const sw = el('i', 'wf-sw'); sw.style.background = PL_FVAR[f]; s.append(sw, document.createTextNode(t('pl_f_' + f + '_l'))); lg.appendChild(s); }); }

  if (!all.length) { list.appendChild(el('p', 'wf-empty', t('no_plan'))); return; }

  const sum = (a) => a.reduce((s, r) => s + (r.budget || 0), 0);
  const scope = all.filter(base3);                 // proposals in the current domain / timeframe / resources view
  const scopeP = scope.filter((r) => !r.virtual);   // ...that have an action
  const chosen = scope.filter((r) => r.on);        // ...that the manager kept in the plan
  const tot = sum(chosen), totP = sum(scopeP), loc_ = sum(chosen.filter((r) => r.funding !== 'ext')), ext = sum(chosen.filter((r) => r.funding === 'ext'));
  const pct = (a) => (tot ? Math.round(a / tot * 100) + '%' : '—');
  const highD = risks.filter((r) => fDom(r) && r.level === 'high' && !r.na);
  const kp = (cls, lab, v, sub) => { const k = el('div', 'wf-kpi ' + cls); k.append(el('div', 'wf-kpi-l', lab)); const vv = el('div', 'wf-kpi-v'); vv.appendChild(el('span', null, v)); k.append(vv, el('div', 'wf-kpi-s', sub || '')); return k; };
  kpis.append(
    (() => { const k = kp('kc-overall', t('pl_k_inplan'), String(chosen.length), t('pl_k_of', { n: scopeP.length }));
      const sub = el('div', 'pl-selby'); ['high', 'medium', 'low'].forEach((l) => { const a = scopeP.filter((r) => r.level === l); const s = el('span'); const sw = el('i', 'pl-sw'); sw.style.background = RK_VAR[l]; s.append(sw, document.createTextNode(t('rk_' + l) + ' ' + a.filter((r) => r.on).length + '/' + a.length)); sub.appendChild(s); });
      k.appendChild(sub); return k; })(),
    kp('kc-overall', t('pl_k_tot'), usdK(tot), t('pl_k_ofusd', { v: usdK(totP) })),
    kp('kc-hcf', t('pl_k_loc'), usdK(loc_), t('pl_k_share', { p: pct(loc_) }) + ' · ' + t('pl_k_loc_s')),
    kp('kc-ext', t('pl_k_ext'), usdK(ext), t('pl_k_share', { p: pct(ext) }) + ' · ' + t('pl_k_ext_s')),
  );

  // list of proposed actions with tick boxes
  const key = { risk: (r) => r.risk ?? -1, budget: (r) => r.budget || 0, target: (r) => -(+String(r.target || '9999-12').replace('-', '')) }[pord];
  const sorted = scope.filter(fSel).sort((a, b) => key(b) - key(a) || (b.risk ?? -1) - (a.risk ?? -1) || d3.ascending(a.indicator, b.indicator));
  const shown = (plShowAll || editing) ? sorted : sorted.slice(0, PL_TOP);
  // tools
  const btn = (txt, fn, cls) => { const b = el('button', 'wf-btn ' + (cls || 'wf-btn-ghost') + ' pl-btn', txt); b.type = 'button'; b.addEventListener('click', fn); return b; };
  tools.append(
    btn('☑ ' + t('pl_b_all', { n: sorted.length }), () => { sorted.filter((r) => !r.virtual).forEach((r) => SEL.add(r.indicator)); plSave(id, lastR); wfDirty(); plRerender(id); }),
    btn('☐ ' + t('pl_b_none', { n: sorted.length }), () => { sorted.forEach((r) => SEL.delete(r.indicator)); plSave(id, lastR); wfDirty(); plRerender(id); }),
    btn('↺ ' + t('pl_b_reset'), () => { plReset(id, lastR); plRerender(id); }),
    btn('⬇ ' + t('pl_b_csv', { n: all.filter((r) => r.on).length }), () => plDownload(id, all.filter((r) => r.on).sort((a, b) => (b.risk ?? -1) - (a.risk ?? -1))), 'wf-btn-primary'),
  );
  { const eb = btn(editing ? '✓ ' + t('ed_done') : '✎ ' + t('pl_edit'), () => { WF_EDIT.plan = !WF_EDIT.plan; wfRerender(id); }, editing ? 'wf-btn-primary' : 'wf-btn-ghost'); tools.insertBefore(eb, tools.firstChild); }
  { const cl = el('label', 'pl-cur'); cl.appendChild(el('span', 'wf-meta', t('pl_currency') + ' '));
    const ci = el('input', 'rk-in pl-cur-in'); ci.value = CUR(); ci.maxLength = 6; ci.setAttribute('aria-label', t('pl_currency'));
    ci.addEventListener('change', () => { wfCfgSet({ currency: (ci.value || 'USD').trim().toUpperCase() }); wfRerender(id); });
    cl.appendChild(ci); tools.appendChild(cl); }
  const nVirt = all.filter((r) => r.virtual).length;
  tools.appendChild(el('span', 'wf-meta pl-state', (nVirt ? t('pl_k_noact', { n: nVirt }) + ' · ' : '') + (plIsCustom(id, lastR) ? t('pl_custom') : t('pl_default'))));

  const tt = rkTip(list);
  const head = el('div', 'pl-row pl-head');
  head.append(el('div', null, t('pl_incl')), el('div', null, t('pl_action')), el('div', null, t('pl_tf')), el('div', null, t('pl_res')), el('div', null, t('pl_target')), el('div', 'pl-r', t('pl_budget')));
  list.appendChild(head);
  if (!sorted.length) list.appendChild(el('p', 'wf-empty', t('pl_none')));
  const nl = lang() === 'nl';
  const save = (r, fields) => {
    let src = r.src;
    if (!src) { src = wfNewPlanRow(r.rk.src || r.rk); window.WF.DATA.improvement_plan.push(src); }
    const wasEmpty = !(src.action_en || src.action_nl);
    Object.assign(src, fields);
    if (wasEmpty && (src.action_en || src.action_nl)) { SEL.add(src.indicator); plSave(id, lastR); }
    wfOvPut('plan', src, Object.assign({}, fields, { action_en: src.action_en, action_nl: src.action_nl, why_en: src.why_en, why_nl: src.why_nl }));
    wfRerender(id);
  };
  shown.forEach((r) => {
    const row = el(editing ? 'div' : 'label', 'pl-row' + (r.on ? '' : ' off') + (editing ? ' pl-edit' : '') + (r.virtual ? ' pl-virtual' : ''));
    const cb = el('input', 'pl-cb'); cb.type = 'checkbox'; cb.checked = r.on; cb.disabled = r.virtual;
    cb.setAttribute('aria-label', t('pl_incl') + ' — ' + ((nl ? r.action_nl : r.action_en) || codeTxt(r.indicator)));
    cb.addEventListener('change', () => { if (cb.checked) SEL.add(r.indicator); else SEL.delete(r.indicator); plSave(id, lastR); wfDirty(); plRerender(id); });
    const c0 = el('div', 'pl-cbw'); c0.appendChild(cb); row.appendChild(c0);
    const tx = el('div', 'rk-txt');
    if (editing) {
      const ai = el('input', 'rk-in pl-in-act'); ai.type = 'text'; ai.value = (nl ? r.action_nl : r.action_en) || ''; ai.placeholder = t('pl_act_ph');
      ai.setAttribute('aria-label', t('pl_action') + ' ' + codeTxt(r.indicator));
      ai.addEventListener('change', () => save(r, { action_en: ai.value, action_nl: ai.value, why_en: r.src && r.src.why_en ? r.src.why_en : 'Defined by the facility team', why_nl: r.src && r.src.why_nl ? r.src.why_nl : 'Bepaald door het faciliteitsteam' }));
      const ri = el('input', 'rk-in pl-in-resp'); ri.type = 'text'; ri.value = (nl ? r.responsible_nl : r.responsible_en) || ''; ri.placeholder = t('pl_resp');
      ri.addEventListener('change', () => save(r, { responsible_en: ri.value, responsible_nl: ri.value }));
      tx.append(ai, ri);
    } else tx.appendChild(el('div', 'rk-prob', r.virtual ? t('pl_noact') : (nl ? r.action_nl : r.action_en)));
    const meta = el('div', 'rk-meta');
    const dot = el('i', 'rk-dot'); dot.style.background = color(DCOL[r.domain]); meta.appendChild(dot);
    meta.appendChild(document.createTextNode(codeTxt(r.indicator) + ' · ' + (r.rk ? (nl ? r.rk.problem_nl : r.rk.problem_en) : dname(r.domain))));
    if (r.level) { const c = rkChip(r.level); c.textContent = RK_ICON[r.level] + ' ' + (r.risk == null ? '—' : r.risk); c.classList.add('pl-rchip'); meta.appendChild(c); }
    const sk = plStatusKey(r.status); if (r.on && sk !== 'todo' && sk !== 'none') meta.appendChild(el('span', 'pl-st pl-st-' + sk, t('pl_s_' + sk)));
    tx.appendChild(meta);
    if (editing) {
      const hs = el('select', 'rk-in pl-in-sel'); PL_HOR.forEach((h) => { const o = el('option', null, t('pl_hs_' + h)); o.value = h; o.selected = r.horizon === h; hs.appendChild(o); });
      hs.addEventListener('change', () => save(r, { horizon: hs.value }));
      const fs2 = el('select', 'rk-in pl-in-sel'); PL_FUND.forEach((f) => { const o = el('option', null, t('pl_f_' + f)); o.value = f; o.selected = r.funding === f; fs2.appendChild(o); });
      fs2.addEventListener('change', () => save(r, { funding: fs2.value }));
      const ti = el('input', 'rk-in pl-in-month'); ti.type = 'month'; ti.value = r.target || '';
      ti.addEventListener('change', () => save(r, { target: ti.value || null }));
      const bi = el('input', 'rk-in pl-in-bud'); bi.type = 'number'; bi.min = 0; bi.step = 10; bi.value = r.budget == null ? '' : r.budget; bi.setAttribute('aria-label', t('pl_budget') + ' (' + CUR() + ')');
      bi.addEventListener('change', () => save(r, { budget: bi.value === '' ? null : Math.max(0, +bi.value) }));
      row.append(tx, hs, fs2, ti, bi);
    } else if (r.virtual) {
      row.append(tx, el('div'), el('div'), el('div'), el('div', 'pl-r pl-bud', '—'));
    } else {
      row.append(tx, plHorChip(r.horizon), plFundChip(r.funding), el('div', 'pl-tg', plMonth(r.target)), el('div', 'pl-r pl-bud', r.budget ? usd(r.budget) : (r.budget === 0 ? t('pl_nocost') : '—')));
    }
    if (!editing && !r.virtual) row.addEventListener('mousemove', (ev) => {
      const nodes = [el('div', 'wf-tip-t', codeTxt(r.indicator) + ' · ' + dname(r.domain)), el('div', 'rk-tip-h', nl ? r.action_nl : r.action_en)];
      const rr = (l, v) => { const d = el('div', 'wf-tip-r'); d.append(el('span', null, l), el('b', null, v)); return d; };
      if (r.rk) nodes.push(el('div', 'rk-tip-p', (nl ? r.rk.problem_nl : r.rk.problem_en)));
      if (r.level && r.risk != null) nodes.push(rr(t('rk_risk'), r.risk + ' / 20 · ' + t('rk_' + r.level)));
      nodes.push(rr(t('pl_tf'), t('pl_h_' + r.horizon)), rr(t('pl_res'), t('pl_f_' + r.funding)), rr(t('pl_budget'), r.budget ? usd(r.budget) : (r.budget === 0 ? t('pl_nocost') : '—')),
        rr(t('pl_target'), plMonth(r.target)), rr(t('pl_resp'), (nl ? r.responsible_nl : r.responsible_en) || '—'), rr(t('pl_incl'), r.on ? t('pl_yes') : t('pl_no')));
      if (r.on && sk !== 'none') nodes.push(rr(t('pl_status'), t('pl_s_' + sk)));
      if (r.on && r.spent) nodes.push(rr(t('pl_spent'), usd(r.spent)));
      const why = nl ? (r.why_nl || r.why_en) : r.why_en; if (why) { const d = el('div', 'rk-tip-p'); d.append(el('b', null, t('pl_why') + ' '), document.createTextNode(why)); nodes.push(d); }
      tt.show(ev, nodes);
    });
    row.addEventListener('mouseleave', () => tt.hide());
    list.appendChild(row);
  });
  if (sorted.length) {
    const ft = el('div', 'pl-row pl-foot');
    const lab = el('div'); lab.append(el('div', null, t('pl_total_in', { n: chosen.length })), el('div', 'wf-meta', t('pl_total_prop', { n: scopeP.length, v: usd(totP) })));
    ft.append(el('div'), lab, el('div'), el('div'), el('div'), el('div', 'pl-r pl-bud', usd(tot)));
    list.appendChild(ft);
  }
  if (!editing && sorted.length > PL_TOP) {
    more.hidden = false;
    more.textContent = plShowAll ? t('pl_less') : t('pl_more', { n: sorted.length });
    more.onclick = () => { plShowAll = !plShowAll; renderPlan(id); };
  }
  // high risks left out of the plan
  const out = highD.filter((r) => !SEL.has(r.indicator));
  if (out.length) {
    const w = el('p', 'wf-note pl-gap');
    w.append(el('b', null, '⚠ ' + t('pl_gap', { n: out.length }) + ' '), document.createTextNode(out.map((r) => codeTxt(r.indicator) + ' (' + r.risk + ')').join(', ')));
    gapBox.appendChild(w);
  }

  // timeframe × resources (domain filter only): actions and budget in the plan, out of what is proposed
  const base = all.filter((r) => fDom(r) && !r.virtual);
  const g = el('div', 'pl-tab');
  const hd = (txt, f) => { const d = el('div', 'pl-th'); if (f) { const sw = el('i', 'pl-sw'); sw.style.background = PL_FVAR[f]; d.appendChild(sw); } d.appendChild(document.createTextNode(txt)); return d; };
  g.append(el('div', 'pl-th'), ...PL_FUND.map((f) => hd(t('pl_f_' + f), f)), hd(t('pl_tot')));
  const cell = (rs, h, f, isTot) => {
    const c = el(isTot ? 'div' : 'button', 'pl-td' + (isTot ? ' pl-tot' : ''));
    if (!isTot) {
      c.type = 'button';
      const on = (phor === 'all' || phor === h) && (pfund === 'all' || inFund({ funding: f }, pfund));
      if (!on) c.classList.add('dim');
      if (phor === h && pfund === f) c.classList.add('sel');
      c.style.setProperty('--pl-c', PL_FVAR[f]);
      c.addEventListener('click', () => dash.setParams(phor === h && pfund === f ? { phor: 'all', pfund: 'all' } : { phor: h, pfund: f }));
    }
    if (!rs.length) { c.appendChild(el('span', 'wf-meta', '—')); return c; }
    const on = rs.filter((r) => r.on);
    c.append(el('b', null, on.length + ' / ' + rs.length + ' ' + (rs.length === 1 ? t('pl_act1') : t('pl_actn'))), el('span', 'pl-tdv', usd(sum(on))), el('span', 'pl-tdp', t('pl_ofprop', { v: usd(sum(rs)) })));
    return c;
  };
  PL_HOR.forEach((h) => {
    const rs = base.filter((r) => r.horizon === h);
    const lab = el('button', 'rk-dl pl-rh' + (phor === h ? ' sel' : '')); lab.type = 'button';
    lab.textContent = PL_HICON[h] + t('pl_h_' + h);
    lab.appendChild(el('small', 'pl-hsub', t('pl_h_' + h + '_d')));
    lab.addEventListener('click', () => dash.setParams({ phor: phor === h ? 'all' : h }));
    g.append(lab, ...PL_FUND.map((f) => cell(rs.filter((r) => r.funding === f), h, f)), cell(rs, h, null, true));
  });
  g.append(el('div', 'pl-th pl-rh', t('pl_tot')), ...PL_FUND.map((f) => cell(base.filter((r) => r.funding === f), null, f, true)), cell(base, null, null, true));
  mx.appendChild(g);

  // budget by domain (timeframe + resources filters): plan budget per source, over the total proposed (outline)
  const tt3 = rkTip(dom);
  const bd = all.filter((r) => fHor(r) && fFund(r) && !r.virtual);
  const st = DOMS.map((k) => { const rs = bd.filter((r) => r.domain === k); return { k, rs, on: rs.filter((r) => r.on), prop: sum(rs) }; })
    .map((o) => ({ ...o, tot: sum(o.on) })).sort((a, b) => b.tot - a.tot || b.prop - a.prop);
  const maxD = Math.max(1, ...st.map((o) => o.prop));
  const g2 = el('div', 'pl-mx');
  st.forEach(({ k, rs, on, tot: tv, prop }) => {
    const lab = el('button', 'rk-dl' + (pdom === k ? ' sel' : '')); lab.type = 'button';
    const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[k]); lab.append(dd, document.createTextNode(dname(k)));
    lab.addEventListener('click', () => dash.setParams({ pdom: pdom === k ? 'all' : k }));
    const wrap = el('div', 'pl-bwrap');
    const ghost = el('div', 'pl-ghost'); ghost.style.width = (prop / maxD * 100) + '%'; wrap.appendChild(ghost);
    const bar = el('div', 'pl-sbar');
    PL_FUND.forEach((f) => {
      const v = sum(on.filter((r) => r.funding === f)); if (!on.some((r) => r.funding === f)) return;
      const seg = el('div', 'pl-seg'); seg.style.width = Math.max(v / maxD * 100, 1.2) + '%'; seg.style.background = PL_FVAR[f];
      if (v / maxD > 0.16) seg.appendChild(el('span', 'pl-segl', usdK(v)));
      seg.addEventListener('mousemove', (ev) => tt3.show(ev, [el('div', 'wf-tip-t', dname(k) + ' · ' + t('pl_f_' + f)),
        (() => { const d = el('div', 'wf-tip-r'); d.append(el('span', null, t('pl_k_inplan')), el('b', null, on.filter((r) => r.funding === f).length + ' / ' + rs.filter((r) => r.funding === f).length)); return d; })(),
        (() => { const d = el('div', 'wf-tip-r'); d.append(el('span', null, t('pl_budget')), el('b', null, usd(v) + ' / ' + usd(sum(rs.filter((r) => r.funding === f))))); return d; })()]));
      seg.addEventListener('mouseleave', () => tt3.hide());
      bar.appendChild(seg);
    });
    wrap.appendChild(bar);
    if (!rs.length) wrap.appendChild(el('span', 'wf-meta', '—'));
    g2.append(lab, wrap, el('div', 'pl-r pl-mxv', on.length + '/' + rs.length + ' · ' + usdK(tv)));
  });
  dom.appendChild(g2);
}
window.plResetSel = () => PL_SEL.clear();

