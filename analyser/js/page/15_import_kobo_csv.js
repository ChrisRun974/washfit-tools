/*==============================================================================
 * PAGE SCRIPT: import of a KoboToolbox export (CSV)
 * parseCSV() reads the file; ingest() turns each submission into facility rows and
 * indicator scores and computes the domain scores:
 * score = sum of indicator scores / (2 x number of indicators answered) x 100.
 * Indicators answered "not applicable" are left out of both sums.
 ==============================================================================*/
/* ---------- import ---------- */
let IMP = null, impSubmitted = false;
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const cnt = (c) => first.split(c).length - 1;
  const sep = cnt('\t') > Math.max(cnt(';'), cnt(',')) ? '\t' : cnt(';') >= cnt(',') ? ';' : ',';
  const out = []; let row = [], fld = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { fld += '"'; i++; } else q = false; } else fld += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(fld); fld = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(fld); out.push(row); row = []; fld = ''; }
    else fld += ch;
  }
  if (fld !== '' || row.length) { row.push(fld); out.push(row); }
  return out.filter((r) => r.some((c) => String(c).trim() !== ''));
}
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\b(centre de sante|centro de salud|health centre|health center|ubs|poli|polikliniek|de|du|la|el)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const toNum = (v) => { if (v == null || v === '') return null; const x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? null : x; };
const toJmp = (v) => { const s = String(v || '').toLowerCase(); if (!s.trim()) return null; if (/safe|seguro|veilig/.test(s)) return 'safe'; if (/adv|avanz|gevord/.test(s)) return 'adv'; if (/^no|none|geen|sin |sem |no service/.test(s)) return 'none'; if (/limit|beperkt/.test(s)) return 'lim'; if (/basi|básic|basis/.test(s)) return 'basic'; return null; };
const toScore = (v) => { const s = String(v ?? '').trim().toLowerCase(); if (s === '') return null; if (/^[012](\.0+)?$/.test(s)) return Number(s[0]); if (/^0__/.test(s)) return 0; if (/not|non|no |rojo|red|rood/.test(s)) return 0; if (/part|yellow|geel|amar/.test(s)) return 1; if (/met|yes|green|groen|verde|cumpl|atend/.test(s)) return 2; return null; };
const toDate = (v) => { const s = String(v || '').trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; const n = Number(s); if (n > 30000 && n < 60000) return new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10); return new Date().toISOString().slice(0, 10); };
/* KoboToolbox exports come in several formats. Bring them to the one ingest() reads:
 * - group separator "." or ":" in the column names ("group_x.W_1a") becomes "/";
 * - an export made with "Labels" (question texts as headers, answer texts as values)
 *   is turned back into field names and scores with KOBO_FORM_LABELS (25_kobo_form_labels.js).
 * Returns the number of columns renamed from a label. */
function koboNormalizeTable(table) {
  if (!table || !table[0] || typeof KOBO_FORM_LABELS === 'undefined') return 0;
  const nl = (s, cut = 48) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/<[^>]+>|\*\*/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, cut).trim();
  // a label can belong to several fields (same text in two questions): keep them in form order
  const byLabel = {};
  Object.entries(KOBO_FORM_LABELS).forEach(([name, e]) => e.l.forEach((l) => { (byLabel[l] = byLabel[l] || []).push(name); }));
  const hdr = table[0]; let renamed = 0;
  const taken = new Set(hdr.map((h) => String(h || '').trim().split(/[/.:]/).pop().toLowerCase()));
  const setName = (j, name) => {
    hdr[j] = name; taken.add(name.toLowerCase()); renamed++;
    const ch = KOBO_FORM_LABELS[name].c; const keys = Object.keys(ch);
    if (!keys.length) return;
    for (let i = 1; i < table.length; i++) {
      const v = String(table[i][j] ?? '').trim();
      if (v === '' || /^[012](\.0+)?$/.test(v)) continue;
      const n = nl(v, 90); const k = n in ch ? n : keys.find((x) => x.startsWith(n) || n.startsWith(x));
      if (k) table[i][j] = ch[k];
    }
  };
  const later = [];
  hdr.forEach((h0, j) => {
    const h = String(h0 || '').trim();
    if (/^[\w-]+([.:][\w-]+)+$/.test(h)) { hdr[j] = h.replace(/[.:]/g, '/'); return; }
    if (!/\s/.test(h)) return;                                   // already a field name
    const parts = h.split('/'); const last = parts[parts.length - 1].trim();
    const cands = byLabel[nl(h)] || byLabel[nl(last)];
    const name = cands && cands.find((c) => !taken.has(c.toLowerCase()));
    if (name) setName(j, name); else if (!cands) later.push([j, last]);
  });
  // last resort: a question text that starts with the indicator code ("W_1a An improved ..."),
  // only for codes no other column has taken
  later.forEach(([j, last]) => {
    const m = last.match(/^((?:W|S|HCWM|H|EC|E|M)_\d+[ab]?)\s/i); if (!m) return;
    const name = Object.keys(KOBO_FORM_LABELS).find((k) => k.toLowerCase() === m[1].toLowerCase());
    if (name && !taken.has(name.toLowerCase())) setName(j, name);
  });
  return renamed;
}
function ingest(table, country, fileName, province) {
  const W = window.WF;
  koboNormalizeTable(table);   // other KoboToolbox export formats (labels, "." separator)
  // country setup (Dashboard): rename columns named differently in the national form, note what was found
  W._lastKoboCheck = typeof setupKoboHeaders === 'function' ? setupKoboHeaders(table) : null;
  const UNUSED = typeof setupUnused === 'function' ? setupUnused() : new Set();   // indicators not used in this country
  const hdr = table[0].map((h) => String(h).trim()); const low = hdr.map((h) => h.toLowerCase());
  const lowShort = low.map((h) => h.includes('/') ? h.split('/').pop() : h);
  const col = (...ns) => { for (const nm of ns) { const nml = nm.toLowerCase(); const i = low.indexOf(nml); if (i >= 0) return i; const j = lowShort.indexOf(nml); if (j >= 0) return j; } return -1; };
  const ci = { name: col('health_facility_name', 'facility_name', 'facility', 'hcf_name', 'name'), dist: col('district', 'district_name'), loc: col('health_facility_loca_town_village_etc'), date: col('date_of_assessment', 'assessment_date', '_date_from_file', 'date', '_submission_time', 'start'), ass: col('assessor_name', 'assessor'), valStatus: col('_validation_status') };
  const SC = { water: 'wscore', san: 'sscore', hcw: 'hcwmscore', hh: 'hscore', ec: 'ecscore', en: 'escore', mg: 'mscore' };
  const JC = { water: 'w_jmp', san: 's_jmp', hcw: 'hcwm_jmp', hh: 'h_jmp', ec: 'ec_jmp' };
  const codeIdx = W.CODES.map((c) => { if (UNUSED.has(c)) return -1; const cl = c.toLowerCase(); const i = low.indexOf(cl); if (i >= 0) return i; return lowShort.indexOf(cl); });
  // Comment column index per code — first tries explicit Kobo field name overrides,
  // then generic <code>_comments, <code>_comment, <code>_notes variants
  const KOBO_COMMENT_OVERRIDE = {
    // Water — Kobo uses sequential water1_notes…water6_notes_NNN for W_1a…W_17
    'w_1a':'water1_notes','w_1b':'water1_notes','w_2':'water2_notes',
    'w_3a':'water3_notes','w_3b':'water4_notes','w_4':'water5_notes',
    'w_5':'water6_notes','w_6':'water6_notes_001','w_7':'water6_notes_001_001',
    'w_8':'water6_notes_006','w_9':'water6_notes_005','w_10':'water6_notes_004',
    'w_11':'water6_notes_003','w_12':'water6_notes_002_001',
    'w_13':'water6_notes_002_001_001','w_14':'water6_notes_002_001_001_001',
    'w_15':'water6_notes_002_001_001_001_001','w_16':'water6_notes_002_001_001_001_0_001',
    'w_17':'water6_notes_002_001_001_001_0_002',
    // Sanitation — first four use hygiene1a_notes_NNN, rest use S_N_Comments
    's_1':'hygiene1a_notes','s_2':'hygiene1a_notes_001',
    's_3':'hygiene1a_notes_001_001','s_4':'hygiene1a_notes_001_001_001',
    // Energy — E_1 uses power1_notes, E_3 uses power2_notes, rest E_N_Comments
    'e_1':'power1_notes','e_3':'power2_notes',
    // Management — M_2 and M_3 have shifted comment fields
    'm_2':'m_2_comments_001','m_3':'m_2_comments',
    'm_4':'m_3_comments','m_5':'m_4_comments',
  };
  const commentIdx = W.CODES.map((c) => {
    const cl = c.toLowerCase();
    // 1. Try explicit override
    const ov = KOBO_COMMENT_OVERRIDE[cl];
    if (ov) { const i = low.indexOf(ov); if (i >= 0) return i; const j = lowShort.indexOf(ov); if (j >= 0) return j; }
    // 2. Try generic <code>_comments, <code>_comment, <code>_notes
    for (const sfx of ['_comments', '_comment', '_notes']) { const k = cl + sfx; const i = low.indexOf(k); if (i >= 0) return i; const j = lowShort.indexOf(k); if (j >= 0) return j; }
    return -1;
  });
  const data = table.slice(1);
  const allSc = data.flatMap((r) => Object.values(SC).map((sc) => toNum(r[col(sc)]))).filter((v) => v != null);
  const frac = allSc.length && allSc.every((v) => v <= 1);
  const recs = [];
  data.forEach((r) => {
    // Skip Kobo submissions explicitly marked "not approved"
    if (ci.valStatus >= 0) { const vs = String(r[ci.valStatus] || '').trim().toLowerCase(); if (vs.includes('not_approved')) return; }
    const name = ci.name >= 0 ? String(r[ci.name] || '').trim() : '';
    const rec = { name, district: (ci.dist >= 0 && String(r[ci.dist] || '').trim()) || (province || '').trim() || (ci.loc >= 0 && String(r[ci.loc] || '').trim()) || '—', date: toDate(ci.date >= 0 ? r[ci.date] : '') };
    if (!name) { rec.err = t('imp_noname'); recs.push(rec); return; }
    const ind = codeIdx.map((i) => { const v = i >= 0 ? toScore(r[i]) : null; return v == null ? '-' : String(v); }).join('');
    const row = { country, district: rec.district, resort: null, operator: null, access: 'road', kind: 'assessed', date: rec.date, imported: true };
    DOMS.forEach((k) => {
      // Always recompute domain score from individual indicator values (ignore Kobo pre-computed scores
      // like wscore/sscore which are integer-rounded and inconsistent with the Excel re-import path).
      const vals = W.CODES.map((c, i) => (W.CDOM[c] === k && ind[i] !== '-' ? Number(ind[i]) : null)).filter((x) => x != null);
      let v = vals.length ? vals.reduce((a, b) => a + b, 0) / (2 * vals.length) * 100 : null;
      // Fallback to Kobo pre-computed score only when no individual indicator data is available
      if (v == null) { const kv = toNum(r[col(SC[k])]); if (kv != null) v = kv * (frac ? 100 : 1); }
      row[k] = v == null ? null : Math.round(v * 10) / 10;
    });
    JD.forEach((k) => { row['jmp_' + k] = toJmp(r[col(JC[k])]); });
    // Overall score = all indicator points / (2 x indicators answered) x 100, as in the WASH FIT Excel
    // (falls back to the mean of the domain scores when the file has no indicator columns).
    const allv = [...ind].filter((x) => x !== '-').map(Number);
    const av = DOMS.map((k) => row[k]).filter((v) => v != null);
    row.overall = allv.length ? Math.round(allv.reduce((a, b) => a + b, 0) / (2 * allv.length) * 1000) / 10
      : av.length ? Math.round(av.reduce((a, b) => a + b, 0) / av.length * 10) / 10 : null;
    if (row.overall == null && !/[012]/.test(ind)) { rec.err = t('imp_noscore'); recs.push(rec); return; }
    const existing = W.DATA.facility_scores.filter((x) => x.country === country && x.kind === 'assessed');
    const key = norm(name);
    // same name first (case and spaces ignored), then a looser match on the name without words such as 'health centre'
    const same = (a, b) => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ') === String(b || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const match = existing.find((x) => same(x.facility, name)) || existing.find((x) => { const e = norm(x.facility); return e.length >= 4 && key.length >= 4 && (e === key || key.includes(e) || e.includes(key)); });
    if (match) {
      const n = new Set(existing.filter((x) => x.facility_id === match.facility_id).map((x) => x.round)).size;
      Object.assign(row, { facility_id: match.facility_id, facility: match.facility, district: match.district, resort: match.resort, operator: match.operator, access: match.access, round: 'T' + (n + 1) });
      rec.kind = 'round'; rec.round = row.round;
    } else {
      row.facility_id = 'imp-' + key.replace(/ /g, '-') + '-' + Math.random().toString(36).slice(2, 6); row.facility = name; row.round = 'T1'; rec.kind = 'new';
    }
    W.DATA.facility_scores.push(row);
    if (/[012]/.test(ind)) {
      (W.IND[row.facility_id] = W.IND[row.facility_id] || {})[row.round] = ind;
      // Mutually exclusive pairs: only one of each pair should be scored.
      // If both members appear scored (data error), keep only the first non-null one.
      const MUTEX_PAIRS = [['W_1a','W_1b'],['S_9a','S_9b'],['S_10a','S_10b']];
      const mutexSeen = {};
      MUTEX_PAIRS.forEach(pair => { const scored = pair.filter(c => { const i = W.CODES.indexOf(c); return i >= 0 && ind[i] !== '-'; }); if (scored.length > 1) mutexSeen[scored[1]] = true; }); // suppress second member if both scored
      W.CODES.forEach((c, i) => { if (ind[i] !== '-' && !mutexSeen[c]) { const ci2 = commentIdx[i]; const cmt = ci2 >= 0 ? String(r[ci2] || '').trim() : ''; W.DATA.indicator_scores.push({ facility_id: row.facility_id, domain: W.CDOM[c], indicator: c, round: row.round, score: Number(ind[i]), comment_en: cmt || null, comment_nl: null }); } });
    }
    Object.assign(rec, { row, overall: row.overall, nInd: (ind.match(/[012]/g) || []).length, district: row.district });
    recs.push(rec);
  });
  IMP = IMP && IMP.recs ? { file: IMP.file + ', ' + fileName, recs: [...IMP.recs, ...recs] } : { file: fileName, recs };
  impSubmitted = false;
  W.invalidate();
}
