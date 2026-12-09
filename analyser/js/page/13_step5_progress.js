/*==============================================================================
 * PAGE SCRIPT, PART 13: Step 5, progress between two assessments
 * renderProgress() compares two rounds of the same facility: change of the domain scores,
 * indicators improved or worsened, high risks solved, and status of the planned actions.
 ==============================================================================*/
/* ---------- Step 5 · progress between two assessments ---------- */
const PG_JMP = ['none', 'lim', 'basic', 'adv', 'safe'];
function renderProgress(id) {
  const card = $('card-s-progress'); if (!card) return;
  const box = $('s-progress'); box.replaceChildren();
  const fs = (rows('facility_scores') || []).filter((r) => r.facility_id === id && r.kind === 'assessed').sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (fs.length < 2) { card.hidden = true; return; }
  card.hidden = false;
  const A = fs[fs.length - 2], B = fs[fs.length - 1];
  const nl = lang() === 'nl';
  const ind = rows('indicator_scores') || [];
  const sc = (r) => new Map(ind.filter((x) => x.facility_id === id && String(x.round) === String(r.round)).map((x) => [x.indicator, x.score]));
  const sA = sc(A), sB = sc(B);
  const codes = [...new Set([...sA.keys(), ...sB.keys()])].filter((c) => sA.has(c) && sB.has(c));
  const ch = codes.map((c) => ({ c, d: window.WF.CDOM[c], a: sA.get(c), b: sB.get(c) }));
  const up = ch.filter((x) => x.b > x.a), down = ch.filter((x) => x.b < x.a), still = ch.filter((x) => x.b === x.a && x.b < 2);
  // previous round's risks and plan
  const rA = (rows('risk_scores') || []).filter((r) => r.facility_id === id && String(r.round) === String(A.round) && !r.na && r.severity != null && r.likelihood != null);
  const highA = rA.filter((r) => r.severity + r.likelihood >= RK_HIGH);
  const highFixed = highA.filter((r) => sB.get(r.indicator) === 2);
  const SELA = plSelSet(id, A.round);
  const planA = (rows('improvement_plan') || []).filter((r) => r.facility_id === id && String(r.round) === String(A.round) && (r.action_en || r.action_nl) && SELA.has(r.indicator));
  const planMet = planA.filter((r) => sB.get(r.indicator) === 2), planUp = planA.filter((r) => (sB.get(r.indicator) ?? -1) > (sA.get(r.indicator) ?? 9));
  const dOv = B.overall != null && A.overall != null ? B.overall - A.overall : null;
  const sgn = (v) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(Math.round(v * 10) / 10));

  box.appendChild(el('p', 'wf-sub', t('pg_lead', { a: mon(B.date), b: mon(A.date) })));
  const kp = (cls, lab, v, sub) => { const k = el('div', 'wf-kpi ' + cls); k.append(el('div', 'wf-kpi-l', lab)); const vv = el('div', 'wf-kpi-v'); vv.appendChild(el('span', null, v)); k.append(vv, el('div', 'wf-kpi-s', sub || '')); return k; };
  const kk = el('div', 'wf-kpis');
  kk.append(
    kp('kc-overall', t('pg_k_ov'), sgn(dOv), pct(A.overall) + ' → ' + pct(B.overall)),
    kp('kc-green', t('pg_k_up'), String(up.length), t('pg_k_down', { n: down.length })),
    kp('kc-red', t('pg_k_high'), highFixed.length + ' / ' + highA.length, t('pg_k_high_s')),
    kp('kc-hcf', t('pg_k_plan'), planMet.length + ' / ' + planA.length, t('pg_k_plan_s', { n: planUp.length })),
  );
  box.appendChild(kk);

  // domain scores: before → after
  const g = el('div', 'pg-dom');
  g.append(el('div', 'rk-dh', t('domain')), el('div', 'rk-dh', '0 — 100 %'), el('div', 'rk-dh pl-r', t('pg_change')), el('div', 'rk-dh', 'JMP'));
  DOMS.forEach((k) => {
    const a = A[k], b = B[k];
    const lab = el('div', 'pg-dl'); const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[k]); lab.append(dd, document.createTextNode(dname(k)));
    const tr = el('div', 'pg-track');
    if (a != null && b != null) {
      const lo = Math.min(a, b), hi = Math.max(a, b);
      const ln = el('div', 'pg-line'); ln.style.left = lo + '%'; ln.style.width = (hi - lo) + '%'; ln.style.background = b >= a ? color(DCOL[k]) : 'var(--rk-high)'; tr.appendChild(ln);
      const pa = el('div', 'pg-dot pg-a'); pa.style.left = a + '%'; pa.title = mon(A.date) + ': ' + pct(a); tr.appendChild(pa);
      const pb = el('div', 'pg-dot pg-b'); pb.style.left = b + '%'; pb.style.background = color(DCOL[k]); pb.title = mon(B.date) + ': ' + pct(b); tr.appendChild(pb);
    }
    const d = a != null && b != null ? b - a : null;
    const dv = el('div', 'pl-r pg-d ' + (d > 0 ? 'pg-up' : d < 0 ? 'pg-down' : ''), (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + sgn(d));
    const jm = el('div', 'pg-jmp');
    if (JD.includes(k)) {
      const ja = A['jmp_' + k], jb = B['jmp_' + k];
      const lvl = (j) => (j ? t('jmp_' + j) : '—');
      const better = PG_JMP.indexOf(jb) > PG_JMP.indexOf(ja), worse = PG_JMP.indexOf(jb) < PG_JMP.indexOf(ja);
      jm.textContent = ja === jb ? lvl(jb) : lvl(ja) + ' → ' + lvl(jb);
      if (better) jm.classList.add('pg-up'); if (worse) jm.classList.add('pg-down');
    }
    g.append(lab, tr, dv, jm);
  });
  box.appendChild(g);
  const lg = el('div', 'wf-legend'); { const s1 = el('span'); s1.append(el('i', 'pg-dot pg-a pg-leg'), document.createTextNode(mon(A.date))); const s2 = el('span'); const d2 = el('i', 'pg-dot pg-b pg-leg'); d2.style.background = 'var(--color-fg)'; s2.append(d2, document.createTextNode(mon(B.date))); lg.append(s1, s2); }
  box.appendChild(lg);

  // indicator changes
  const p = dash.params(); const pv = ['up', 'down', 'still', 'plan'].includes(p.pgv) ? p.pgv : 'up';
  const bar = el('div', 'wf-sortbar'); bar.appendChild(el('span', 'wf-meta', t('pl_show') + ':'));
  [['up', '▲ ' + t('pg_v_up'), up.length], ['down', '▼ ' + t('pg_v_down'), down.length], ['still', '■ ' + t('pg_v_still'), still.length], ['plan', '☑ ' + t('pg_v_plan'), planA.length]].forEach(([k, l, n]) => {
    const b = el('button', null, l); b.type = 'button'; b.setAttribute('aria-pressed', String(k === pv)); b.appendChild(el('small', 'rk-n', ' ' + n));
    b.addEventListener('click', () => dash.setParams({ pgv: k })); bar.appendChild(b);
  });
  box.appendChild(bar);
  const pIdx = new Map(planA.map((r) => [r.indicator, r]));
  const rIdx = new Map(rA.map((r) => [r.indicator, r]));
  const listRows = pv === 'plan' ? planA.map((r) => ({ c: r.indicator, d: r.domain, a: sA.get(r.indicator), b: sB.get(r.indicator) })) : (pv === 'up' ? up : pv === 'down' ? down : still);
  const SYM = (v) => { const d = el('div', 'pg-sc pg-s' + v); if (v == null) { d.textContent = '—'; return d; } d.append(el('i', 'pg-ic pg-ic' + v), document.createTextNode(t('sc' + v))); return d; };
  const tbl = el('div', 'pg-list');
  const hd = el('div', 'pg-row pg-head'); hd.append(el('div', null, t('pg_ind')), el('div', null, mon(A.date)), el('div', null, mon(B.date)), el('div', null, t('pg_planned'))); tbl.appendChild(hd);
  if (!listRows.length) tbl.appendChild(el('p', 'wf-empty', t('pg_none')));
  listRows.sort((x, y) => (y.b - y.a) - (x.b - x.a) || d3.ascending(x.c, y.c)).forEach((x) => {
    const row = el('div', 'pg-row');
    const tx = el('div', 'rk-txt'); tx.appendChild(el('div', 'rk-prob', indLabel(x.c)));
    const meta = el('div', 'rk-meta'); const dd = el('i', 'rk-dot'); dd.style.background = color(DCOL[x.d]); meta.append(dd, document.createTextNode(codeTxt(x.c) + ' · ' + dname(x.d)));
    const rk = rIdx.get(x.c); if (rk) { const c = rkChip(rkLevel(rk.severity + rk.likelihood)); c.textContent = RK_ICON[rkLevel(rk.severity + rk.likelihood)] + ' ' + (rk.severity + rk.likelihood); c.classList.add('pl-rchip'); meta.appendChild(c); }
    tx.appendChild(meta);
    const pa = pIdx.get(x.c);
    const pc = el('div', 'pg-plan'); if (pa) { pc.appendChild(el('div', null, '☑ ' + ((nl ? pa.action_nl : pa.action_en) || ''))); const sk = plStatusKey(pa.status); pc.appendChild(el('span', 'pl-st pl-st-' + sk, t('pl_s_' + sk))); } else pc.appendChild(el('span', 'wf-meta', '—'));
    row.append(tx, SYM(x.a), SYM(x.b), pc);
    tbl.appendChild(row);
  });
  box.appendChild(tbl);
  box.appendChild(el('p', 'wf-note', t('pg_note')));
}

