/*==============================================================================
 * PAGE SCRIPT (Dashboard only): country setup
 * Reads the country setup workbook (Excel, sheets "1 Country", "2 Health facilities",
 * "3 Indicators"; template in setup/) and applies it to the data shown:
 *  - every assessment is matched to the official facility list by code, name or other name,
 *    and takes the facility's official code, name and unit at the level shown (tab L2);
 *  - coverage (facilities assessed out of facilities listed) uses the active facilities;
 *  - in a KoboToolbox export, columns named differently are renamed to the WASH FIT codes,
 *    and indicators marked as not used are left out of the scores.
 * The setup is kept in WF.DATA.setup and saved inside the database extract.
 * TO ADAPT: nothing to change here; fill the workbook instead (see GUIDE_country_dashboard.md).
 ==============================================================================*/
// Read every sheet of an .xlsx file: { sheetName: [[cell, cell, ...], ...] }
function xlsxSheets(arrayBuffer) {
  return window.JSZip.loadAsync(arrayBuffer).then((zip) => {
    const rd = (p) => (zip.file(p) ? zip.file(p).async('string') : Promise.resolve(''));
    return Promise.all([rd('xl/workbook.xml'), rd('xl/_rels/workbook.xml.rels'), rd('xl/sharedStrings.xml')]).then(([wb, rels, ss]) => {
      const unx = (v) => String(v).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
      const strings = (ss.match(/<si>[\s\S]*?<\/si>/g) || []).map((si) => (si.match(/<t[^>]*>([^<]*)<\/t>/g) || []).map((x) => unx(x.replace(/<[^>]+>/g, ''))).join(''));
      const target = {}; (rels.match(/<Relationship\b[^>]*>/g) || []).forEach((r) => { const id = (r.match(/Id="([^"]+)"/) || [])[1], tg = (r.match(/Target="([^"]+)"/) || [])[1]; if (id && tg) target[id] = tg.replace(/^\/?xl\//, '').replace(/^\//, ''); });
      const sheets = [...wb.matchAll(/<sheet\b[^>]*name="([^"]*)"[^>]*r:id="([^"]+)"/g)].map((m) => [unx(m[1]), target[m[2]]]);
      return Promise.all(sheets.map(([name, file]) => rd('xl/' + file).then((x) => {
        const rows = [];
        for (const c of x.replace(/<c ([^>]*?)\/>/g, '<c $1></c>').matchAll(/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g)) {
          let v = null; const vm = c[4].match(/<v>([^<]*)<\/v>/);
          if (/t="s"/.test(c[3]) && vm) v = strings[+vm[1]];
          else if (vm) v = unx(vm[1]);
          else { const ts = c[4].match(/<t[^>]*>([^<]*)<\/t>/g); if (ts) v = unx(ts.map((y) => y.replace(/<[^>]+>/g, '')).join('')); }
          if (v == null) continue;
          let ci = 0; for (const ch of c[1]) ci = ci * 26 + ch.charCodeAt(0) - 64;
          (rows[+c[2] - 1] = rows[+c[2] - 1] || [])[ci - 1] = String(v).trim();
        }
        return [name, Array.from(rows, (r) => Array.from(r || [], (v) => (v == null ? '' : v)))];
      }))).then((list) => Object.fromEntries(list));
    });
  });
}
const setupSheet = (sheets, re) => { const k = Object.keys(sheets).find((n) => re.test(n)); return k ? sheets[k] : null; };
const isSetupWorkbook = (sheets) => !!setupSheet(sheets, /health\s*facilit/i) && !!setupSheet(sheets, /country/i);
// Turn the workbook into the setup object kept in the database extract
function parseSetup(sheets) {
  const C = {}; (setupSheet(sheets, /country/i) || []).slice(1).forEach((r) => { if (r && r[0]) C[r[0].toLowerCase()] = r[1] || ''; });
  const val = (re) => { const k = Object.keys(C).find((x) => re.test(x)); return k ? C[k].trim() : ''; };
  const levels = val(/^levels/).split(/[;,]/).map((x) => x.trim()).filter(Boolean);
  const F = setupSheet(sheets, /health\s*facilit/i) || [[]]; const h = (F[0] || []).map((x) => String(x || '').trim());
  const col = (re) => h.findIndex((x) => re.test(x));
  const ic = { code: col(/code/i), name: col(/^facility name|^name/i), other: col(/other name/i), type: col(/^type/i), org: col(/organi[sz]ation/i), lat: col(/^lat/i), lon: col(/^lon/i), active: col(/^active/i) };
  const facilities = F.slice(1).filter((r) => r && (r[ic.code] || r[ic.name])).map((r) => ({
    code: String(r[ic.code] || r[ic.name]).trim(), name: String(r[ic.name] || r[ic.code]).trim(),
    aliases: ic.other >= 0 ? String(r[ic.other] || '').split(';').map((x) => x.trim()).filter(Boolean) : [],
    units: Object.fromEntries(levels.map((l) => [l, String(r[h.indexOf(l)] || '').trim()])),
    type: ic.type >= 0 ? r[ic.type] || '' : '', organisation: ic.org >= 0 ? r[ic.org] || '' : '',
    lat: ic.lat >= 0 ? parseFloat(r[ic.lat]) || null : null, lon: ic.lon >= 0 ? parseFloat(r[ic.lon]) || null : null,
    active: ic.active < 0 || !/^(no|non|nee|0|false)$/i.test(String(r[ic.active] || '').trim()) }));
  const I = setupSheet(sheets, /indicator/i) || [[]]; const ih = (I[0] || []).map((x) => String(x || ''));
  const iu = ih.findIndex((x) => /used/i.test(x)), ik = ih.findIndex((x) => /kobo/i.test(x));
  const idm = ih.findIndex((x) => /^domain/i.test(x)), il = ih.findIndex((x) => /^indicator/i.test(x));
  const indicators = I.slice(1).filter((r) => r && /^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$/.test(r[0] || '')).map((r) => ({
    code: r[0], domain: idm >= 0 ? r[idm] || '' : '', label: il >= 0 ? r[il] || '' : '',
    used: !/^(no|non|nee|0|false)$/i.test(String(r[iu] || 'yes').trim()), kobo: ik >= 0 ? String(r[ik] || '').trim() : '' }));
  const shown = val(/level shown/);
  if (!facilities.length) throw new Error(t('su_err_empty'));
  return { schema: 'washfit-setup/1', country: val(/^country/), currency: val(/^currency/), levels,
    shown: levels.includes(shown) ? shown : (levels[0] || 'District'), facilities, indicators };
}
// Official facility for a name or code (code, exact name, other name, then a looser match)
const setupKey = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
function setupMatch(name, id) {
  const S = window.WF.DATA.setup; if (!S) return null;
  const n = setupKey(name);
  return S.facilities.find((f) => f.code === id) || S.facilities.find((f) => setupKey(f.name) === n || f.aliases.some((a) => setupKey(a) === n))
    || S.facilities.find((f) => { const a = norm(f.name), b = norm(name); return a.length >= 4 && a === b; }) || null;
}
const setupUnit = (f) => { const S = window.WF.DATA.setup; return (f && S && f.units[S.shown]) || '—'; };
function setupApply(S, label) {
  const W = window.WF, D = W.DATA;
  D.setup = S; if (S.country) W.COUNTRY = S.country;
  applyIndicatorSetup(S);   // national indicators added by the country
  // coverage: active facilities per unit of the level shown
  const tot = {}; S.facilities.filter((f) => f.active).forEach((f) => { const k = W.COUNTRY + '|' + setupUnit(f); tot[k] = (tot[k] || 0) + 1; });
  tot._national = S.facilities.filter((f) => f.active).length; D.facility_totals = tot;
  // assessments already loaded: official code, name and unit
  const ids = [...new Set(D.facility_scores.map((r) => r.facility_id))]; const unmatched = [];
  ids.forEach((id) => {
    const rows = D.facility_scores.filter((r) => r.facility_id === id); const m = setupMatch(rows[0].facility, id);
    if (!m) { unmatched.push(rows[0].facility); rows.forEach((r) => { r.country = W.COUNTRY; }); return; }
    if (m.code !== id) [...new Set(rows.map((r) => r.round))].forEach((rd) => dbRetag(id, rd, m.code, rd));
    rows.forEach((r) => { r.facility = m.name; r.district = setupUnit(m); r.country = W.COUNTRY; });
  });
  W.SETUP_UNMATCHED = unmatched;
  // the level shown names tab L2, and replaces the word "district" in the interface texts
  if (!W._T0) W._T0 = { en: Object.assign({}, T.en), nl: Object.assign({}, T.nl), es: Object.assign({}, T.es), fr: Object.assign({}, T.fr) };
  ['en', 'nl', 'es', 'fr'].forEach((lg) => Object.assign(T[lg], W._T0[lg]));
  if (!/^(district|distrito)$/i.test(S.shown)) {
    const L = S.shown, l = L.toLowerCase(), Ls = /s$/i.test(L) ? L : L + 's', ls = Ls.toLowerCase();
    ['en', 'nl', 'es', 'fr'].forEach((lg) => Object.keys(T[lg]).forEach((k) => {
      const v = T[lg][k]; if (typeof v !== 'string') return;
      T[lg][k] = v.replace(/\bDistricts\b|\bDistricten\b|\bDistritos\b/g, Ls).replace(/\bdistricts\b|\bdistricten\b|\bdistritos\b/g, ls).replace(/\bDistrict\b|\bDistrito\b/g, L).replace(/\bdistrict\b|\bdistrito\b/g, l);
    }));
  }
  T.en.tab_district = S.shown; T.nl.tab_district = S.shown; T.es.tab_district = S.shown; T.fr.tab_district = S.shown;
  document.querySelectorAll('[data-i18n]').forEach((e) => { const v = t(e.dataset.i18n); if (v && v !== e.dataset.i18n) e.textContent = v; });
  document.querySelectorAll('[data-i18n="tab_district"]').forEach((e) => { e.textContent = S.shown; });
  if (W.invalidate) W.invalidate();
  dbInfo(); dash.setParams({ country: W.COUNTRY, facility: null, district: null });
  return unmatched;
}
Object.assign(T.en, {
  db_add_drop: 'Drop the files here, or click to choose (.csv, .xlsx, .json, country setup .xlsx)',
  su_ok: 'Country setup loaded from {f}: {n} facilities listed, level shown: {l}.', su_unmatched: 'Assessments whose facility is not in the official list: {l}.',
  su_err_empty: 'the sheet "2 Health facilities" has no facility', su_row: 'Country setup', su_row_v: '{n} facilities listed · levels: {l} · shown: {s}',
  su_which: 'Which facility of the official list is "{f}"?', su_kobo: 'Indicators found in {f}: {a} of the {b} used in this country.', su_missing: 'Not found: {l}.', su_unused: 'Not used in this country, left out of the scores: {l}.', su_added: 'National indicators added by the country, found and scored: {l}.',
});
Object.assign(T.nl, {
  su_ok: 'Landinstelling geladen uit {f}: {n} faciliteiten in de lijst, getoond niveau: {l}.', su_unmatched: 'Beoordelingen waarvan de faciliteit niet in de officiële lijst staat: {l}.',
  su_err_empty: 'het blad "2 Health facilities" bevat geen faciliteit', su_row: 'Landinstelling', su_row_v: '{n} faciliteiten in de lijst · niveaus: {l} · getoond: {s}',
  su_which: 'Welke faciliteit uit de officiële lijst is "{f}"?', su_kobo: 'Indicatoren gevonden in {f}: {a} van de {b} die in dit land gebruikt worden.', su_missing: 'Niet gevonden: {l}.', su_unused: 'Niet gebruikt in dit land, niet meegeteld in de scores: {l}.', su_added: 'Nationale indicatoren toegevoegd door het land, gevonden en meegeteld: {l}.',
});
// a country version carries its setup: apply it at start (coverage, official names, level shown)
if (window.WF.DATA.setup && window.WF.DATA.setup.facilities) setupApply(window.WF.DATA.setup);
