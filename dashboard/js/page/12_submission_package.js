/*==============================================================================
 * PAGE SCRIPT, PART 12: submission package
 * Prepares what the facility sends to the data manager: the completed Excel workbook and
 * a structured JSON file (wfSubmissionJSON), plus a pre-filled e-mail opened in the
 * user's own mail program (mailto:). Nothing is sent automatically: the user attaches
 * and sends the files.
 ==============================================================================*/
/* ---------- submission package ---------- */
function wfSubmissionJSON(id, rnd, signoff) {
  const D = window.WF.DATA;
  const inR = (r) => r.facility_id === id && String(r.round) === String(rnd);
  const f = D.facility_scores.find((r) => inR(r) && r.kind === 'assessed') || {};
  const SEL = plSelSet(id, rnd);
  const risks = D.risk_scores.filter(inR);
  const plan = D.improvement_plan.filter((r) => inR(r) && (r.action_en || r.action_nl)).map((r) => Object.assign({}, r, { selected: SEL.has(r.indicator) }));
  const sel = plan.filter((r) => r.selected), sum = (a) => a.reduce((s, r) => s + (r.budget || 0), 0);
  const scored = risks.filter((r) => !r.na && r.severity != null && r.likelihood != null);
  return {
    schema: 'washfit-submission/1', generated_at: new Date().toISOString(), tool: 'WASH FIT Analyser', currency: CUR(),
    facility: { id, name: f.facility, district: f.district, country: f.country, assessment_date: f.date, round: rnd },
    signoff,
    summary: { problems: risks.filter((r) => !r.na).length, not_applicable: risks.filter((r) => r.na).length, scored: scored.length,
      high: scored.filter((r) => r.severity + r.likelihood >= RK_HIGH).length, actions_proposed: plan.length, actions_in_plan: sel.length,
      budget_in_plan: sum(sel), budget_own_means: sum(sel.filter((r) => r.funding !== 'ext')), budget_external: sum(sel.filter((r) => r.funding === 'ext')) },
    domain_scores: f, indicator_scores: D.indicator_scores.filter(inR), risk_scores: risks, improvement_plan: plan,
  };
}
function wfDownload(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); }

function showSubmitModal() {
  const { id } = facilityContext(); if (!id) return;
  const rnd = wfLatestRound(id); const cfg = wfCfg();
  const m = $('wf-submit-modal'); const body = $('wf-submit-body'); body.replaceChildren();
  const f = (rows('facility_scores') || []).find((r) => r.facility_id === id && String(r.round) === String(rnd)) || {};
  const pkg = wfSubmissionJSON(id, rnd, null);
  const s = pkg.summary;
  body.appendChild(el('h3', 'wf-h', t('sub_title')));
  body.appendChild(el('p', 'wf-sub', t('sub_lead', { f: f.facility || id, d: f.date || '' })));
  const ul = el('ul', 'sub-sum');
  [t('sub_s1', { a: s.scored, b: s.problems }), t('sub_s2', { a: s.actions_in_plan, b: s.actions_proposed }), t('sub_s3', { v: usd(s.budget_in_plan), o: usd(s.budget_own_means), e: usd(s.budget_external) })]
    .forEach((x) => ul.appendChild(el('li', null, x)));
  body.appendChild(ul);
  if (s.scored < s.problems) body.appendChild(el('p', 'wf-note pl-gap', '⚠ ' + t('sub_warn', { n: s.problems - s.scored })));
  const fld = (lab, type, val, key) => { const l = el('label', 'sub-f'); l.appendChild(el('span', null, lab)); const i = el('input', 'rk-in'); i.type = type; i.value = val || ''; i.dataset.k = key; l.appendChild(i); body.appendChild(l); return i; };
  const iName = fld(t('sub_name'), 'text', cfg.manager, 'name');
  const iRole = fld(t('sub_role'), 'text', cfg.role, 'role');
  const iDate = fld(t('sub_date'), 'date', new Date().toISOString().slice(0, 10), 'date');
  const iMail = fld(t('sub_email'), 'email', cfg.dmEmail, 'email');
  const ok = el('label', 'sub-f sub-ok'); const cb = el('input'); cb.type = 'checkbox'; ok.append(cb, document.createTextNode(' ' + t('sub_confirm'))); body.appendChild(ok);
  const msg = el('p', 'wf-meta'); body.appendChild(msg);
  const bar = el('div', 'sub-bar');
  const go = el('button', 'wf-btn wf-btn-primary pl-btn', t('sub_go')); go.type = 'button';
  const cancel = el('button', 'wf-btn wf-btn-ghost pl-btn', t('export_cancel')); cancel.type = 'button'; cancel.onclick = () => { m.hidden = true; };
  bar.append(cancel, go); body.appendChild(bar);
  go.onclick = () => {
    if (!iName.value.trim() || !cb.checked) { msg.textContent = t('sub_need'); return; }
    wfCfgSet({ manager: iName.value.trim(), role: iRole.value.trim(), dmEmail: iMail.value.trim() });
    const signoff = { name: iName.value.trim(), role: iRole.value.trim(), date: iDate.value };
    const base = 'WASHFIT_' + String(f.facility || id).replace(/[^a-zA-Z0-9\-_]/g, '_').substring(0, 40) + '_' + (f.date || '');
    window.WF._expCtx = { id, round: rnd, date: f.date, signoff, onDone: (xlsName) => {
      const pk = wfSubmissionJSON(id, rnd, signoff);
      const jsName = base + '_submission.json';
      wfDownload(new Blob([JSON.stringify(pk, null, 1)], { type: 'application/json' }), jsName);
      WF_DIRTY = false;
      const subj = 'WASH FIT submission — ' + (f.facility || id) + ' — assessment ' + (f.date || '');
      const bodyTxt = [t('sub_mail_hi'), '', t('sub_mail_l1', { f: f.facility || id, d: f.date || '' }),
        '- ' + t('sub_s1', { a: pk.summary.scored, b: pk.summary.problems }), '- ' + t('sub_s2', { a: pk.summary.actions_in_plan, b: pk.summary.actions_proposed }),
        '- ' + t('sub_s3', { v: usd(pk.summary.budget_in_plan), o: usd(pk.summary.budget_own_means), e: usd(pk.summary.budget_external) }), '',
        t('sub_mail_att'), '  ' + xlsName, '  ' + jsName, '', signoff.name + (signoff.role ? ', ' + signoff.role : '') + ' — ' + signoff.date].join('\n');
      const href = 'mailto:' + encodeURIComponent(iMail.value.trim()) + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(bodyTxt);
      body.replaceChildren(el('h3', 'wf-h', '✓ ' + t('sub_done')), el('p', 'wf-sub', t('sub_done_l', { x: xlsName, j: jsName })));
      const a = el('a', 'wf-btn wf-btn-primary pl-btn', '✉ ' + t('sub_open_mail')); a.href = href; a.target = '_blank'; a.rel = 'noopener';
      const close = el('button', 'wf-btn wf-btn-ghost pl-btn', t('sub_close')); close.type = 'button'; close.onclick = () => { m.hidden = true; };
      const b2 = el('div', 'sub-bar'); b2.append(close, a); body.appendChild(b2);
    } };
    msg.textContent = t('sub_working');
    exportWashFitExcel(lang() === 'nl' ? 'nl' : 'en');
  };
  m.hidden = false;
}
window.showSubmitModal = showSubmitModal; window.wfLatestRound = wfLatestRound;

