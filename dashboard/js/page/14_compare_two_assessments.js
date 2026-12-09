/*==============================================================================
 * PAGE SCRIPT, PART 14: comparing two assessments of one facility
 * In the Dashboard both rounds are already in the database, so the comparison opens
 * directly from the facility page (tabs Assessment 1 / Assessment 2 / Show progress).
 ==============================================================================*/
/* ---------- Compare two assessments of the same facility (Step 5) ---------- */
const WF_CMP = { 1: null, 2: null };
let WF_CMPMODE = null; // { id, master:{...}, A:{round,date}, B:{round,date} }
const CMP_KEYS = ['facility_scores', 'indicator_scores', 'risk_scores', 'improvement_plan'];

function impMode(m) {
  $('imp-one').hidden = m !== 'one'; $('imp-cmp').hidden = m !== 'cmp';
  document.querySelectorAll('#imp-mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
  const e = $('imp-err'); if (e) e.hidden = true; const r = $('imp-results'); if (r) r.hidden = true;
  if (m === 'cmp') cmpRenderSlots();
}
function cmpStore(slot, fileName) {
  const D = window.WF.DATA;
  const snap = {}; CMP_KEYS.forEach((k) => { snap[k] = (D[k] || []).slice(); });
  if (snap.facility_scores.length !== 1) { showImportError(t('cmp_err_multi')); return; }
  const f = snap.facility_scores[0];
  WF_CMP[slot] = Object.assign(snap, { name: f.facility, date: f.date, fileName });
  cmpRenderSlots();
}
function cmpRenderSlots() {
  [1, 2].forEach((s) => {
    const st = $('cmp-st-' + s); if (!st) return; const c = WF_CMP[s];
    st.replaceChildren();
    $('cmp-slot-' + s).classList.toggle('cmp-ok', !!c);
    if (c) { st.append(el('div', 'cmp-fac', '✓ ' + c.name), el('div', 'wf-meta', t('cmp_date') + ' ' + (c.date || '—')), el('div', 'wf-meta cmp-fn', c.fileName)); }
    else st.appendChild(el('div', 'wf-meta', t('cmp_drop')));
  });
  const msg = $('cmp-msg'); msg.replaceChildren();
  const A = WF_CMP[1], B = WF_CMP[2];
  const go = $('cmp-go'); go.disabled = !(A && B);
  if (A && B) {
    if (A.date && B.date && A.date === B.date) { msg.appendChild(el('p', 'wf-import-err', t('cmp_err_same'))); go.disabled = true; }
    else {
      if (norm(A.name) !== norm(B.name)) msg.appendChild(el('p', 'cmp-warn', '⚠ ' + t('cmp_name_warn', { a: A.name, b: B.name })));
      if (A.date && B.date && A.date > B.date) msg.appendChild(el('p', 'wf-meta', t('cmp_swapped')));
    }
  }
}
function cmpBuild() {
  let A = WF_CMP[1], B = WF_CMP[2]; if (!A || !B) return;
  if (A.date && B.date && A.date > B.date) { const x = A; A = B; B = x; }
  const fA = A.facility_scores[0], id = fA.facility_id;
  const relabel = (S, rnd) => CMP_KEYS.forEach((k) => S[k].forEach((r) => { r.facility_id = id; r.round = rnd; if (k === 'facility_scores') r.facility = fA.facility; }));
  relabel(A, 'T1'); relabel(B, 'T2');
  const master = {}; CMP_KEYS.forEach((k) => { master[k] = A[k].concat(B[k]); });
  WF_CMPMODE = { id, master, A: { round: 'T1', date: A.date }, B: { round: 'T2', date: B.date }, view: null };
  if (window.plResetSel) window.plResetSel();
  cmpView('prog', true);
  showTab('summary', true);
}
function cmpRounds(v) { return v === 'a1' ? ['T1'] : v === 'a2' ? ['T2'] : ['T1', 'T2']; }
function cmpSync() {
  const M = WF_CMPMODE; if (!M || !M.view) return;
  const inView = new Set(cmpRounds(M.view)); const D = window.WF.DATA;
  CMP_KEYS.forEach((k) => { M.master[k] = M.master[k].filter((r) => !(r.facility_id === M.id && inView.has(String(r.round)))).concat(D[k] || []); });
}
function cmpView(v, first) {
  const M = WF_CMPMODE; if (!M) return;
  if (!first) cmpSync();
  M.view = v; const rs = new Set(cmpRounds(v)); const D = window.WF.DATA;
  CMP_KEYS.forEach((k) => { D[k] = M.master[k].filter((r) => r.facility_id === M.id && rs.has(String(r.round))); });
  if (window.WF.invalidate) window.WF.invalidate();
  dash.setParams({ country: window.WF.COUNTRY, district: null, facility: M.id, cmp: v });
  window.scrollTo(0, 0);
}
function cmpExit() { WF_CMPMODE = null; WF_CMP[1] = WF_CMP[2] = null; const s = $('summary'); if (s) s.classList.remove('cmp-prog'); const b = $('cmp-tabs'); if (b) b.hidden = true; }
function renderCmpTabs() {
  const bar = $('cmp-tabs'), sec = $('summary'); if (!bar) return;
  const M = WF_CMPMODE;
  if (!M) { bar.hidden = true; sec.classList.remove('cmp-prog'); return; }
  bar.hidden = false; bar.replaceChildren();
  const v = M.view || 'prog';
  [['a1', t('tab_a1', { d: mon(M.A.date) })], ['a2', t('tab_a2', { d: mon(M.B.date) })], ['prog', '▲ ' + t('tab_prog')]].forEach(([k, l]) => {
    const b = el('button', 'cmp-tab', l); b.type = 'button'; b.setAttribute('aria-pressed', String(k === v));
    b.onclick = () => { if (k !== v) cmpView(k); }; bar.appendChild(b);
  });
  bar.appendChild(el('span', 'wf-meta cmp-hint', v === 'prog' ? t('cmp_hint_prog') : t('cmp_hint_one')));
  sec.classList.toggle('cmp-prog', v === 'prog');
  const fs = (rows('facility_scores') || []).filter((r) => r.facility_id === M.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const tk = $('takeaway');
  if (tk && fs.length) {
    if (v === 'prog' && fs.length > 1) { const a = fs[0], z = fs[fs.length - 1], d = Math.round((z.overall - a.overall) * 10) / 10; tk.textContent = t('cmp_take_prog', { f: z.facility, a: pct(a.overall), b: pct(z.overall), d: (d > 0 ? '+' : '') + d, d1: mon(a.date), d2: mon(z.date) }); }
    else { const z = fs[fs.length - 1]; tk.textContent = t('cmp_take_one', { f: z.facility, v: pct(z.overall), n: v === 'a1' ? '1' : '2', d: mon(z.date) }); }
  }
}
window.cmpStore = cmpStore; window.cmpExit = cmpExit; window.impMode = impMode; window.cmpBuild = cmpBuild;
window.cmpActive = () => !!WF_CMPMODE; window.cmpView = cmpView;
(function wireCmp() {
  [1, 2].forEach((s) => {
    const z = $('cmp-slot-' + s), fi = $('cmp-file-' + s); if (!z || !fi) return;
    const go = (f) => { if (!f) return; window.WF._cmpSlot = s; WF_CMP[s] = null; handleImportFile(f); };
    z.addEventListener('click', () => fi.click());
    z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') fi.click(); });
    fi.addEventListener('change', () => { go(fi.files[0]); fi.value = ''; });
    z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('wf-drop--active'); });
    z.addEventListener('dragleave', () => z.classList.remove('wf-drop--active'));
    z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('wf-drop--active'); go(e.dataTransfer.files[0]); });
  });
  document.querySelectorAll('#imp-mode button').forEach((b) => b.addEventListener('click', () => impMode(b.dataset.m)));
  const g = $('cmp-go'); if (g) g.addEventListener('click', cmpBuild);
})();

