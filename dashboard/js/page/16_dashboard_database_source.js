/*==============================================================================
 * PAGE SCRIPT, PART 16 (Dashboard only): database source
 * The Dashboard shows the database extract embedded in the page. A newer extract
 * (JSON, schema "washfit-database/1") can be loaded with the database panel (dbLoad).
 * ONLINE USE: set WF_DB_URL to the address of the national database export (API);
 * the Dashboard then loads it at start-up. Left empty, the Dashboard makes no network call.
 ==============================================================================*/
/* ---------- Database source ---------- */
const WF_DB_URL = ''; // when the national database exposes an export URL, set it here: the Dashboard then loads it at start-up
function dbInfo() {
  const box = $('db-info'); if (!box) return; box.replaceChildren();
  const M = window.WF.DB_META || {};
  const D = window.WF.DATA, fs = (D.facility_scores || []).filter((r) => r.kind === 'assessed');
  const items = [[t('db_source'), M.source || (fs.length ? t('db_src_embedded') : t('db_src_none'))], [t('db_extracted'), M.extracted || '—'], [t('db_country'), M.country || window.WF.COUNTRY],
    [t('db_fac'), String(new Set(fs.map((r) => r.facility_id)).size)], [t('db_assess'), String(fs.length)], [t('db_dists'), String(new Set(fs.map((r) => r.district)).size)],
    [t('db_plans'), String(new Set((D.improvement_plan || []).filter((r) => r.selected !== false).map((r) => r.facility_id + '|' + r.round)).size)]];
  const nAdded = fs.filter((r) => r.added).length; if (nAdded) items.push([t('db_added'), String(nAdded)]);
  const S = D.setup; if (S) items.push([t('su_row'), t('su_row_v', { n: S.facilities.length, l: S.levels.join(' › '), s: S.shown })]);
  if (S && (window.WF.SETUP_UNMATCHED || []).length) items.push(['⚠', t('su_unmatched', { l: window.WF.SETUP_UNMATCHED.join(', ') })]);
  const dl = el('dl', 'db-dl'); items.forEach(([k, v]) => dl.append(el('dt', null, k), el('dd', null, v))); box.appendChild(dl);
}
function dbFillProblems() {
  (window.WF.DATA.risk_scores || []).forEach((r) => { if (!r.problem_en) r.problem_en = wfDefaultProblem(r.indicator, r.score, 'en'); if (!r.problem_nl) r.problem_nl = wfDefaultProblem(r.indicator, r.score, 'nl'); });
}
function dbLoad(obj, label) {
  if (!obj || !/^washfit-database\//.test(obj.schema || '')) throw new Error(t('db_err_schema'));
  const D = window.WF.DATA;
  ['facility_scores', 'indicator_scores', 'risk_scores', 'improvement_plan'].forEach((k) => { D[k] = Array.isArray(obj[k]) ? obj[k] : []; });
  if (obj.facility_totals) D.facility_totals = obj.facility_totals;
  if (obj.country) window.WF.COUNTRY = obj.country;   // the database file says which country it covers
  window.WF.DB_META = { source: label, extracted: obj.extracted || '', country: obj.country || '' };
  dbFillProblems();
  if (window.WF.invalidate) window.WF.invalidate();
  if (obj.setup || D.setup) setupApply(obj.setup || D.setup);   // country setup saved in the extract, or the one already loaded
  dbInfo(); dash.setParams({ country: window.WF.COUNTRY, facility: null, district: null });
  showTab('national', true);   // once data are loaded, open the national view
}
function dbExport() {
  const D = window.WF.DATA, M = window.WF.DB_META || {};
  const o = { schema: 'washfit-database/1', country: M.country || window.WF.COUNTRY, extracted: M.extracted || new Date().toISOString().slice(0, 10), currency: CUR(),
    setup: D.setup || null,
    facility_scores: D.facility_scores.map((r) => { const c = Object.assign({}, r); delete c.added; return c; }), indicator_scores: D.indicator_scores, risk_scores: D.risk_scores, improvement_plan: D.improvement_plan, facility_totals: D.facility_totals || {} };
  wfDownload(new Blob([JSON.stringify(o)], { type: 'application/json' }), 'washfit_database_' + o.country + '_' + o.extracted + '.json');
}
(function wireDb() {
  const fi = $('db-file'), z = $('db-drop'), msg = $('db-msg');
  const read = (f) => { if (!f) return; const r = new FileReader(); r.onload = (e) => { try { dbLoad(JSON.parse(e.target.result), f.name); msg.className = 'wf-import-ok'; msg.textContent = t('db_ok', { f: f.name }); } catch (err) { msg.className = 'wf-import-err'; msg.textContent = err.message; } msg.hidden = false; }; r.readAsText(f, 'UTF-8'); };
  if (z && fi) {
    z.addEventListener('click', () => fi.click());
    fi.addEventListener('change', () => { read(fi.files[0]); fi.value = ''; });
    z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('wf-drop--active'); });
    z.addEventListener('dragleave', () => z.classList.remove('wf-drop--active'));
    z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('wf-drop--active'); read(e.dataTransfer.files[0]); });
  }
  const ex = $('db-export'); if (ex) ex.addEventListener('click', dbExport);
  window.WF.DB_META = window.WF.DB_META || { source: '', extracted: (window.WF.DATA.db_extracted || ''), country: window.WF.COUNTRY };
  if (WF_DB_URL) fetch(WF_DB_URL).then((r) => r.json()).then((o) => dbLoad(o, WF_DB_URL)).catch(() => { if (msg) { msg.hidden = false; msg.className = 'wf-import-err'; msg.textContent = t('db_err_url'); } });
  dbFillProblems();
  setTimeout(dbInfo, 0);
})();

/* ---------- Adding assessments to the data shown (data manager) ----------
 * Accepted files: a KoboToolbox export (.csv or .xlsx, one or many facilities), a WASH FIT Excel
 * workbook (.xlsx, one facility, Steps 2 to 5), or the submission file (.json) sent by a facility
 * from the Analyser. A facility already in the data (same name) gets a new round; the same facility
 * and date replaces the earlier copy. Added rows carry added: true until a new extract is saved. */
const dbSlug = (name) => { const b = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'facility'; const ids = new Set(window.WF.DATA.facility_scores.map((r) => r.facility_id)); let id = b, i = 2; while (ids.has(id)) id = b + '-' + i++; return id; };
const dbRoundNo = (r) => parseInt(String(r).replace(/\D/g, ''), 10) || 0;
function dbRetag(fid0, rnd0, fid, rnd) {   // move every row of one assessment to a new facility id / round
  const D = window.WF.DATA;
  ['facility_scores', 'indicator_scores', 'risk_scores', 'improvement_plan'].forEach((k) => (D[k] || []).forEach((r) => {
    if (r.facility_id === fid0 && String(r.round) === String(rnd0)) { r.facility_id = fid; r.round = rnd; }
  }));
  const I = window.WF.IND || {};   // indicator string kept per facility and round by the import
  if (I[fid0] && I[fid0][rnd0] != null) { const v = I[fid0][rnd0]; delete I[fid0][rnd0]; (I[fid] = I[fid] || {})[rnd] = v; }
}
const dbDistricts = () => {   // districts known for this country: coverage list of the database, then the facilities
  const D = window.WF.DATA, c = curCountry(), out = new Set();
  Object.keys(D.facility_totals || {}).forEach((k) => { const [kc, kd] = k.split('|'); if (kd && kc === c) out.add(kd); });
  D.facility_scores.forEach((r) => { if (r.country === c && r.district && r.district !== '—' && !r.added) out.add(r.district); });
  return [...out].sort();
};
function dbAskDistricts(rows) {   // a new facility whose district is not known: let the data manager choose it
  if (window.WF.DATA.setup) return setupAskFacilities(rows);
  const known = dbDistricts(), box = $('db-add-msg');
  const todo = (rows || []).filter((f) => !known.includes(f.district));
  [...new Map(todo.map((f) => [f.facility_id, f])).values()].forEach((f) => {
    const p = el('p', 'wf-import-err'); p.append(document.createTextNode(t('db_dist_q', { f: f.facility }) + ' '));
    const sel = el('select', 'rk-in'); sel.append(el('option', null, '—'));
    known.forEach((d) => { const o = el('option', null, d); o.value = d; sel.append(o); });
    sel.addEventListener('change', () => {
      window.WF.DATA.facility_scores.forEach((r) => { if (r.facility_id === f.facility_id) r.district = sel.value; });
      p.className = 'wf-import-ok'; window.WF.invalidate(); dbInfo();
    });
    p.append(sel); box.appendChild(p);
  });
}
function dbTidyAdded(rows) {   // stable ids for new facilities, rounds numbered 1, 2, 3 ... like the database
  (rows || []).forEach((f) => { f.added = true; });   // so that their own district names are not taken as known
  const D = window.WF.DATA, known = dbDistricts();
  (rows || []).forEach((f) => {
    let fid = f.facility_id;
    const sm = setupMatch(f.facility, fid);   // official facility list (country setup), when loaded
    if (sm) { if (sm.code !== fid) { dbRetag(fid, f.round, sm.code, f.round); fid = sm.code; } f.facility = sm.name; f.district = setupUnit(sm); }
    else if (/^imp-/.test(fid)) { const nid = dbSlug(f.facility); dbRetag(fid, f.round, nid, f.round); fid = nid; }
    const others = D.facility_scores.filter((r) => r.facility_id === fid && r !== f && r.kind === 'assessed');
    if (!sm && !others.length && !known.includes(f.district)) f.district = '—';   // new facility: a village name from the form is not a district
    const rnd = others.length ? Math.max(...others.map((r) => dbRoundNo(r.round))) + 1 : 1;
    dbRetag(fid, f.round, fid, rnd); f.added = true;
  });
}
function dbAddSubmission(o) {
  const D = window.WF.DATA, F = o.facility || {}, f = Object.assign({}, o.domain_scores || {});
  f.facility = f.facility || F.name; f.kind = 'assessed'; f.date = f.date || F.assessment_date;
  f.country = f.country || F.country || window.WF.COUNTRY; f.district = f.district || F.district || '—';
  if (!f.facility || !f.date) throw new Error(t('db_err_sub'));
  const ex = D.facility_scores.filter((r) => r.kind === 'assessed');
  const m = ex.find((r) => r.facility_id === F.id) || ex.find((r) => String(r.facility).trim().toLowerCase() === String(f.facility).trim().toLowerCase()) || ex.find((r) => norm(r.facility).length >= 4 && norm(r.facility) === norm(f.facility));
  const sm = setupMatch(f.facility, F.id);
  const fid = sm ? sm.code : m ? m.facility_id : dbSlug(f.facility);
  if (sm) { f.facility = sm.name; f.district = setupUnit(sm); }
  const same = ex.find((r) => r.facility_id === fid && r.date === f.date);
  const rnd = same ? same.round : (ex.filter((r) => r.facility_id === fid).reduce((a, r) => Math.max(a, dbRoundNo(r.round)), 0) + 1);
  if (same) ['facility_scores', 'indicator_scores', 'risk_scores', 'improvement_plan'].forEach((k) => { D[k] = D[k].filter((r) => !(r.facility_id === fid && String(r.round) === String(rnd))); });
  if (m && !sm) { f.district = m.district; f.facility = m.facility; }
  const tag = (r) => Object.assign({}, r, { facility_id: fid, round: rnd, date: f.date });
  D.facility_scores.push(Object.assign(f, { facility_id: fid, round: rnd, added: true }));
  (o.indicator_scores || []).forEach((r) => D.indicator_scores.push(tag(r)));
  (o.risk_scores || []).forEach((r) => D.risk_scores.push(tag(r)));
  (o.improvement_plan || []).forEach((r) => D.improvement_plan.push(tag(r)));
  if (!m && !sm && !dbDistricts().includes(f.district)) f.district = '—';
  return f;
}
function setupAskFacilities(rows) {   // with a country setup: which official facility is this?
  const S = window.WF.DATA.setup, box = $('db-add-msg'), D = window.WF.DATA;
  const todo = [...new Map((rows || []).filter((f) => !setupMatch(f.facility, f.facility_id)).map((f) => [f.facility_id, f])).values()];
  todo.forEach((f) => {
    const p = el('p', 'wf-import-err'); p.append(document.createTextNode(t('su_which', { f: f.facility }) + ' '));
    const sel = el('select', 'rk-in'); sel.append(el('option', null, '—'));
    [...S.facilities].sort((a, b) => (setupUnit(a) + a.name).localeCompare(setupUnit(b) + b.name)).forEach((m) => { const o = el('option', null, setupUnit(m) + ' · ' + m.name); o.value = m.code; sel.append(o); });
    sel.addEventListener('change', () => {
      const m = S.facilities.find((x) => x.code === sel.value); if (!m) return;
      const typed = f.facility;   // the name written in the file
      const mine = D.facility_scores.filter((r) => r.facility_id === f.facility_id);
      mine.forEach((r) => {
        const rnd = D.facility_scores.filter((x) => x.facility_id === m.code && x.kind === 'assessed').reduce((a, x) => Math.max(a, dbRoundNo(x.round)), 0) + 1;
        const old = r.round; dbRetag(f.facility_id, old, m.code, rnd);
      });
      D.facility_scores.forEach((r) => { if (r.facility_id === m.code) { r.facility = m.name; r.district = setupUnit(m); } });
      if (!m.aliases.includes(typed)) m.aliases.push(typed);   // remembered for the next imports (saved with the extract)
      f.facility_id = m.code; p.className = 'wf-import-ok'; window.WF.invalidate(); dbInfo();
    });
    p.append(sel); box.appendChild(p);
  });
}
function dbAddFiles(files) {
  const box = $('db-add-msg'); const say = (cls, txt) => { const p = el('p', cls, txt); box.appendChild(p); };
  box.replaceChildren();
  const queue = [...files];
  const next = () => {
    const f = queue.shift();
    if (!f) { const M = window.WF.DB_META || (window.WF.DB_META = {}); if (!M.source) M.source = t('db_src_files'); if (window.WF.invalidate) window.WF.invalidate(); dbInfo(); return; }
    if (/\.json$/i.test(f.name)) {
      const r = new FileReader();
      r.onload = (e) => {
        try {
          const o = JSON.parse(e.target.result);
          if (/^washfit-submission\//.test(o.schema || '')) { const fr = dbAddSubmission(o); dbFillProblems(); say('wf-import-ok', t('db_add_ok', { n: 1, f: f.name })); dbAskDistricts([fr]); }
          else throw new Error(t('db_err_add'));
        } catch (err) { say('wf-import-err', f.name + ': ' + err.message); }
        next();
      };
      r.readAsText(f); return;
    }
    if (/\.xlsx$/i.test(f.name) && !f._notSetup) {   // a country setup workbook?
      const r = new FileReader();
      r.onload = (e) => xlsxSheets(e.target.result).then((sh) => {
        if (!isSetupWorkbook(sh)) { f._notSetup = true; queue.unshift(f); return next(); }
        const S = parseSetup(sh); const un = setupApply(S, f.name);
        say('wf-import-ok', t('su_ok', { f: f.name, n: S.facilities.length, l: S.shown }));
        if (un.length) say('wf-import-err', t('su_unmatched', { l: un.join(', ') }));
        next();
      }).catch((err) => { say('wf-import-err', f.name + ': ' + err.message); next(); });
      r.readAsArrayBuffer(f); return;
    }
    window.WF._dbAppend = true;
    window.WF._afterImport = (rows, name, dup, err) => {
      const K = window.WF._lastKoboCheck; window.WF._lastKoboCheck = null;
      if (K && rows && rows.length) {
        say(K.missing.length ? 'wf-import-err' : 'wf-import-ok', t('su_kobo', { f: f.name, a: K.found, b: K.used }) + (K.missing.length ? ' ' + t('su_missing', { l: K.missing.join(', ') }) : ''));
        if (K.unused.length) say('wf-import-ok', t('su_unused', { l: K.unused.join(', ') }));
        if (K.added && K.added.length) say('wf-import-ok', t('su_added', { l: K.added.join(', ') }));
      }
      window.WF._dbAppend = false;
      if (err) say('wf-import-err', f.name + ': ' + (err.message || err));
      else if (rows && rows.length) { dbTidyAdded(rows); dbFillProblems(); say('wf-import-ok', t('db_add_ok', { n: rows.length, f: f.name })); dbAskDistricts(rows); }
      else say('wf-import-err', t('db_add_none', { f: f.name }));
      next();
    };
    handleImportFile(f);
  };
  next();
}
(function wireAdd() {
  const fi = $('db-add-file'), z = $('db-add-drop'); if (!fi || !z) return;
  z.addEventListener('click', () => fi.click());
  fi.addEventListener('change', () => { dbAddFiles(fi.files); fi.value = ''; });
  z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('wf-drop--active'); });
  z.addEventListener('dragleave', () => z.classList.remove('wf-drop--active'));
  z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('wf-drop--active'); dbAddFiles(e.dataTransfer.files); });
})();
Object.assign(T.en, {
  db_add_t: 'Add assessments', db_add_s: 'For the data manager: add assessments to the data shown, from a KoboToolbox export (one or many facilities), a WASH FIT Excel workbook, or the submission file (.json) sent by a facility. A facility already in the data gets a new round. Then save the data as a new database extract.',
  db_add_drop: 'Drop the files here, or click to choose (.csv, .xlsx, .json)', db_add_ok: '{n} assessment(s) added from {f}.',
  db_add_none: 'Nothing added from {f}: no new assessment found. Either it is already in the data, or the file is not a WASH FIT export. From KoboToolbox, the safest choice is: Downloads, type XLS, Value and header format "Question & choice names".',
  db_add_warn: 'Assessments added here are shown at once. Add only assessments you have checked, then save a new database extract to keep them.',
  db_added: 'Added in this session (not yet saved)', db_src_none: 'No data yet: load a database extract or add assessments below', db_src_files: 'Files added in this session', db_dist_q: 'New facility "{f}": choose its district', db_err_sub: 'the submission file has no facility name or date', db_err_add: 'this .json file is not a submission from the WASH FIT Analyser',
});
Object.assign(T.nl, {
  db_add_t: 'Beoordelingen toevoegen', db_add_s: 'Voor de databeheerder: voeg beoordelingen toe aan de getoonde gegevens, uit een KoboToolbox-export (een of meer faciliteiten), een WASH FIT Excel-werkmap, of het indieningsbestand (.json) dat een faciliteit stuurt. Een faciliteit die al in de gegevens staat, krijgt een nieuwe ronde. Sla daarna de gegevens op als nieuw database-uittreksel.',
  db_add_drop: 'Sleep de bestanden hierheen, of klik om te kiezen (.csv, .xlsx, .json)', db_add_ok: '{n} beoordeling(en) toegevoegd uit {f}.',
  db_add_none: 'Niets toegevoegd uit {f}: geen nieuwe beoordeling gevonden. Ofwel staat ze al in de gegevens, ofwel is het bestand geen WASH FIT-export. Vanuit KoboToolbox is de veiligste keuze: Downloads, type XLS, Value and header format "Question & choice names".',
  db_add_warn: 'Hier toegevoegde beoordelingen worden meteen getoond. Voeg alleen gecontroleerde beoordelingen toe en sla daarna een nieuw database-uittreksel op om ze te bewaren.',
  db_added: 'Toegevoegd in deze sessie (nog niet opgeslagen)', db_src_none: 'Nog geen gegevens: laad een database-uittreksel of voeg hieronder beoordelingen toe', db_src_files: 'Bestanden toegevoegd in deze sessie', db_dist_q: 'Nieuwe faciliteit "{f}": kies het district', db_err_sub: 'het indieningsbestand heeft geen naam of datum van de faciliteit', db_err_add: 'dit .json-bestand is geen indiening uit de WASH FIT Analyser',
});
window.dbExport = dbExport; window.dbLoad = dbLoad; window.renderSteps = renderSteps;
