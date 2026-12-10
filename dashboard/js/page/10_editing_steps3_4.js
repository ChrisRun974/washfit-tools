/*==============================================================================
 * PAGE SCRIPT, PART 10: editing Steps 3 and 4 in the tool
 * Lets the team enter or change risk scores and actions directly in the Analyser
 * (instead of the Excel). Changes are kept as "overrides" in the browser (wfOv* functions)
 * and applied on top of the imported data. wfCfg holds settings such as the currency.
 * In the Dashboard (window.WF_RO = true, read-only) editing is switched off.
 ==============================================================================*/
/* ---------- editing core: Steps 3–4 entered or changed in the Analyser ---------- */
const WF_EDIT = { risk: false, plan: false };
const WF_CFG_KEY = 'wf-config';
function wfCfg() { let c = {}; try { c = JSON.parse(window.localStorage.getItem(WF_CFG_KEY) || '{}'); } catch (e) { c = {}; } const D0 = (window.WF && window.WF.DATA) || {}; const cur0 = (D0.setup && D0.setup.currency) || D0.currency || 'USD';   // country currency by default
  return Object.assign({ currency: cur0, dmEmail: '', manager: '', role: '' }, c); }
function wfCfgSet(p) { const c = Object.assign(wfCfg(), p); try { window.localStorage.setItem(WF_CFG_KEY, JSON.stringify(c)); } catch (e) { /* storage unavailable */ } }
const CUR = () => (wfCfg().currency || 'USD');
let WF_DIRTY = false;
function wfDirty() { WF_DIRTY = true; }
window.addEventListener('beforeunload', (e) => { if (WF_DIRTY) { e.preventDefault(); e.returnValue = ''; } });

// Edits are kept in this browser (per facility, round and indicator) and re-applied when the file is reopened.
const WF_OV_KEY = 'wf-edits-v1';
let wfOvDone = false;
function wfOvLoad() { try { return JSON.parse(window.localStorage.getItem(WF_OV_KEY) || '{}'); } catch (e) { return {}; } }
function wfOvSave(o) { try { window.localStorage.setItem(WF_OV_KEY, JSON.stringify(o)); } catch (e) { /* session only */ } }
function wfOvPut(kind, row, fields) {
  const o = wfOvLoad(); const k = kind + '|' + row.facility_id + '|' + row.round + '|' + row.indicator;
  o[k] = Object.assign(o[k] || {}, fields); wfOvSave(o); wfDirty();
}
function wfOvApply() {
  if (window.WF_RO) { wfOvDone = true; return; }
  const o = wfOvLoad(), D = window.WF.DATA;
  Object.entries(o).forEach(([k, f]) => {
    const [kind, fid, rnd, code] = k.split('|');
    const arr = kind === 'risk' ? D.risk_scores : D.improvement_plan;
    let r = arr.find((x) => x.facility_id === fid && String(x.round) === rnd && x.indicator === code);
    if (!r) {
      const base = (D.indicator_scores || []).find((x) => x.facility_id === fid && String(x.round) === rnd && x.indicator === code);
      if (!base) return;
      r = kind === 'risk' ? wfNewRiskRow(base) : wfNewPlanRow(base); arr.push(r);
    }
    Object.assign(r, f);
  });
  wfOvDone = true;
}

function wfLatestRound(id) {
  if (!wfOvDone) wfOvApply();
  const fs = (rows('facility_scores') || []).filter((r) => r.facility_id === id && r.kind === 'assessed').sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return fs.length ? fs[fs.length - 1].round : null;
}
function wfDefaultProblem(code, score, lg) {
  const i = IND_LABELS[code]; const lab = i ? ((i[lg] || i.l)) : code;
  return (lg === 'nl' ? (score === 0 ? 'Niet behaald: ' : 'Niet volledig: ') : lg === 'es' ? (score === 0 ? 'No cumplido: ' : 'Parcialmente cumplido: ') : lg === 'fr' ? (score === 0 ? 'Non atteint : ' : 'Partiellement atteint : ') : (score === 0 ? 'Not met: ' : 'Not fully met: ')) + String(lab).trim();
}
function wfNewRiskRow(b) {
  return { facility_id: b.facility_id, round: b.round, date: b.date, indicator: b.indicator, domain: b.domain || window.WF.CDOM[b.indicator], score: b.score,
    severity: null, likelihood: null, climate: false, problem_en: wfDefaultProblem(b.indicator, b.score, 'en'), problem_nl: wfDefaultProblem(b.indicator, b.score, 'nl'), problem_es: wfDefaultProblem(b.indicator, b.score, 'es'), problem_fr: wfDefaultProblem(b.indicator, b.score, 'fr'),
    consequence_en: null, consequence_nl: null, lik_note_en: null, lik_note_nl: null, obs_en: b.comment_en || b.obs_en || null, obs_nl: b.comment_nl || b.obs_nl || null, team: true };
}
function wfNewPlanRow(b) {
  return { facility_id: b.facility_id, round: b.round, date: b.date, indicator: b.indicator, domain: b.domain || window.WF.CDOM[b.indicator],
    action_en: '', action_nl: '', horizon: 'st', funding: 'loc', budget: null, target: null, responsible_en: '', responsible_nl: '',
    status: 'Not yet started', spent: 0, why_en: 'Defined by the facility team', why_nl: 'Bepaald door het faciliteitsteam', selected: true };
}
// every indicator scored 0 or 1 in the round is a problem: create an empty (not yet scored) line for those without one
function wfEnsureProblems(id, rnd) {
  const D = window.WF.DATA;
  const have = new Set(D.risk_scores.filter((r) => r.facility_id === id && String(r.round) === String(rnd)).map((r) => r.indicator));
  D.indicator_scores.filter((r) => r.facility_id === id && String(r.round) === String(rnd) && (r.score === 0 || r.score === 1) && !have.has(r.indicator))
    .forEach((b) => D.risk_scores.push(wfNewRiskRow(b)));
}
function wfRerender(id) {
  const y = window.scrollY;
  renderRisk(id); renderPlan(id);
  if (typeof renderProgress === 'function') renderProgress(id);
  window.scrollTo(0, y);
}
window.wfOvApply = wfOvApply;

