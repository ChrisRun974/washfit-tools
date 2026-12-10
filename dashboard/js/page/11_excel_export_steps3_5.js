/*==============================================================================
 * PAGE SCRIPT, PART 11: writing Steps 3 to 5 into the WASH FIT Excel
 * Fills the "Steps 3-5" sheet of the official WHO WASH FIT workbook (risk scores,
 * actions, costs, selection, follow-up) by editing the sheet XML inside the .xlsx with JSZip,
 * so formulas and formatting of the template are kept.
 ==============================================================================*/
/* ---------- Excel export of Steps 3–4 (tab "Steps 3-5") + submission package ---------- */
const WF_SHEET_FILES = { '1 Water': 'xl/worksheets/sheet4.xml', '2 Sanitation': 'xl/worksheets/sheet5.xml', '3 Health care waste': 'xl/worksheets/sheet6.xml',
  '4 Hand hygiene': 'xl/worksheets/sheet7.xml', '5 Environmental cleaning': 'xl/worksheets/sheet8.xml', '6 Energy &amp; environment': 'xl/worksheets/sheet9.xml',
  '7 Management &amp; workforce': 'xl/worksheets/sheet10.xml' };
const wfX = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wfColIdx = (c) => { let n = 0; for (const ch of c) n = n * 26 + ch.charCodeAt(0) - 64; return n; };

// Replace / insert cells of one row. spec: {t:'s'|'n'|'f', v, f} ; null clears the value (style kept)
function wfPatchRow(xml, rowN, cellsMap) {
  const re = new RegExp('<row r="' + rowN + '"([^>]*?)(?:/>|>([\\s\\S]*?)</row>)');
  const m = xml.match(re); if (!m) return xml;
  let attrs = m[1]; const inner = m[2] || '';
  const cells = []; const cre = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let c;
  while ((c = cre.exec(inner))) cells.push({ col: c[1], attrs: c[2], body: c[3] == null ? null : c[3] });
  Object.entries(cellsMap).forEach(([col, spec]) => {
    let cell = cells.find((x) => x.col === col);
    if (!cell) { cell = { col, attrs: '', body: null }; cells.push(cell); }
    const st = (cell.attrs.match(/\s+s="\d+"/) || [''])[0];
    if (spec == null || spec.v == null || spec.v === '') { cell.attrs = st; cell.body = spec && spec.f ? '<f>' + spec.f + '</f>' : null; return; }
    if (spec.t === 'n') { cell.attrs = st; cell.body = '<v>' + spec.v + '</v>'; }
    else if (spec.t === 'f') { cell.attrs = st + (typeof spec.v === 'number' ? '' : ' t="str"'); cell.body = '<f>' + spec.f + '</f><v>' + wfX(spec.v) + '</v>'; }
    else { cell.attrs = st + ' t="inlineStr"'; cell.body = '<is><t xml:space="preserve">' + wfX(spec.v) + '</t></is>'; }
  });
  cells.sort((x, y) => wfColIdx(x.col) - wfColIdx(y.col));
  const out = cells.map((x) => '<c r="' + x.col + rowN + '"' + x.attrs + (x.body == null ? '/>' : '>' + x.body + '</c>')).join('');
  attrs = attrs.replace(/\s+spans="[^"]*"/, '');
  return xml.replace(m[0], '<row r="' + rowN + '"' + attrs + '>' + out + '</row>');
}

function wfMonthTxt(ym) { if (!ym) return null; const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1); return isNaN(d) ? ym : d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }); }

// Fill tab "Steps 3-5": risk scores (E–I), plan (J–O), rationale (S), planning tags (T–W)
// In the English template, the second line of S_8 (row 11 of the Sanitation sheet) is the one linked in "Steps 3-5".
const WF_ROW_ALIASES = { '2 Sanitation|11': 'S_8' };
function wfPatchSteps(xml, indicatorMap, ctx) {
  const D = window.WF.DATA, id = ctx.id, rnd = ctx.round, cur = CUR();
  const inR = (r) => r.facility_id === id && String(r.round) === String(rnd);
  const risk = new Map(D.risk_scores.filter(inR).map((r) => [r.indicator, r]));
  const plan = new Map(D.improvement_plan.filter(inR).map((r) => [r.indicator, r]));
  const score = new Map(D.indicator_scores.filter(inR).map((r) => [r.indicator, r.score]));
  const SEL = plSelSet(id, rnd);
  const XLL = window.WF._xlLang, ES = XLL === 'es' || XLL === 'fr', L = (en, es) => (XLL === 'fr' ? (FR_XL_L[en] ?? es) : XLL === 'es' ? es : en);
  const tx = (o, k) => (ES ? (o[k + '_' + XLL] || o[k + '_en'] || o[k + '_nl']) : (o[k + '_en'] || o[k + '_nl'])) || '';
  const fileRows = {}; Object.entries(indicatorMap).forEach(([f, rs]) => { fileRows[f] = new Map(rs.map(([n, c]) => [n, c])); });
  // headers
  xml = wfPatchRow(xml, 1, { T: { t: 's', v: L('Step 4 — planning tags read by the WASH FIT Analyser', 'Tarea 4: etiquetas de planificación leídas por el Analizador WASH FIT') } });
  const so = ctx.signoff;
  xml = wfPatchRow(xml, 2, { A: { t: 's', v: L('Assessment date: ', 'Fecha de la evaluación: ') + (ctx.date || '') }, T: so ? { t: 's', v: 'Plan signed off by ' + so.name + (so.role ? ' (' + so.role + ')' : '') + ' on ' + so.date } : null });
  xml = wfPatchRow(xml, 3, { I: { t: 's', v: L('Risk score = G + H (0–20).\nHigh ≥ 15 · Medium 7–14 · Low ≤ 6.', 'Puntuación del riesgo = G + H (0–20).\nAlto ≥ 15 · Medio 7–14 · Bajo ≤ 6.') },
    K: { t: 's', v: L('Target date (month)', 'Fecha prevista (mes)') }, L: { t: 's', v: L('Resources needed (estimated cost, source)', 'Recursos necesarios (costo estimado, fuente)') }, N: { t: 's', v: L('Costs/expenditure to date (', 'Gastos a la fecha (') + cur + ')' },
    T: { t: 's', v: L('Timeframe\n(Short term (quick win) = within 6 months · Medium term = within 1 year)', 'Plazo\n(Corto plazo (solución rápida) = en 6 meses · Mediano plazo = en 1 año)') },
    U: { t: 's', v: L('Resources\n(Facility + community = own means · External funding)', 'Recursos\n(Establecimiento + comunidad = medios propios · Financiamiento externo)') }, V: { t: 's', v: L('Estimated budget (', 'Presupuesto estimado (') + cur + ')' },
    W: { t: 's', v: L('Included in the plan\n(Yes / No — decided by the facility manager)', 'Incluida en el plan\n(Sí / No — decide la dirección del establecimiento)') } });
  // Which indicator sits on each row of "Steps 3-5": the English template links column D to the
  // domain sheets by formula; the Dutch template writes the indicator code in column B.
  const CODE_RE = /^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$/;
  const cellsFor = (rn, code, sheet, srow, added) => {
    const sc = score.get(code); const r = risk.get(code); const p = plan.get(code);
    const hasAct = p && (p.action_en || p.action_nl);
    const inPlan = hasAct && SEL.has(code);
    const sum = r && r.severity != null && r.likelihood != null ? r.severity + r.likelihood : '';
    const cells = {
      // B, D: formula links to the domain sheet (English template), plain values otherwise
      B: sheet ? { t: 'f', f: "'" + sheet + "'!A" + srow, v: code } : (added ? { t: 's', v: code } : undefined),
      D: sheet ? { t: 'f', f: "IF(ISBLANK('" + sheet + "'!H" + srow + "),\"Not assessed\",'" + sheet + "'!H" + srow + ')', v: sc == null ? 'Not assessed' : sc }
               : (sc == null ? { t: 's', v: added ? 'Not assessed' : 'Niet beoordeeld' } : { t: 'n', v: sc }),
      E: r ? { t: 's', v: r.na ? L('N/A — not applicable to this facility', 'N/A — no aplica a este establecimiento') : tx(r, 'problem') } : null,
      F: r && !r.na && (r.consequence_en || r.lik_note_en) ? { t: 's', v: [r.consequence_en, r.lik_note_en ? L('Likelihood: ', 'Probabilidad: ') + r.lik_note_en : null].filter(Boolean).join('. ') } : null,
      G: r && !r.na && r.severity != null ? { t: 'n', v: r.severity } : null,
      H: r && !r.na && r.likelihood != null ? { t: 'n', v: r.likelihood } : null,
      I: { t: 'f', f: 'IF(AND(ISNUMBER(G' + rn + '),ISNUMBER(H' + rn + ')),G' + rn + '+H' + rn + ',"")', v: sum },
      J: hasAct ? { t: 's', v: tx(p, 'action') } : null,
      K: hasAct && p.target ? { t: 's', v: wfMonthTxt(p.target) } : null,
      L: hasAct ? { t: 's', v: (p.budget != null ? (p.budget ? cur + ' ' + p.budget.toLocaleString('en-US') : L('No cost', 'Sin costo')) + ' — ' : '') + (p.funding === 'ext' ? L('external funding needed', 'financiamiento externo') : L('facility + community (own means)', 'establecimiento + comunidad (medios propios)')) } : null,
      M: hasAct && (p.responsible_en || p.responsible_nl) ? { t: 's', v: tx(p, 'responsible') } : null,
      N: inPlan && p.spent ? { t: 'n', v: p.spent } : null,
      O: inPlan && p.status && !/not planned/i.test(p.status) ? { t: 's', v: p.status } : null,
      S: hasAct && (p.why_en || p.why_nl) ? { t: 's', v: L('Rationale: ', 'Justificación: ') + tx(p, 'why') } : null,
      T: hasAct ? { t: 's', v: p.horizon === 'mt' ? L('Medium term', 'Mediano plazo') : L('Short term (quick win)', 'Corto plazo (solución rápida)') } : null,
      U: hasAct ? { t: 's', v: p.funding === 'ext' ? L('External funding', 'Financiamiento externo') : L('Facility + community', 'Establecimiento + comunidad') } : null,
      V: hasAct && p.budget != null ? { t: 'n', v: p.budget } : null,
      W: hasAct ? { t: 's', v: inPlan ? L('Yes', 'Sí') : L('No', 'No') } : null,
    };
    Object.keys(cells).forEach((k) => { if (cells[k] === undefined) delete cells[k]; });
    return cells;
  };
  const lastRow = Math.max(...[...xml.matchAll(/<row r="(\d+)"/g)].map((m) => +m[1]), 101);
  const done = new Set(); let lastUsed = 3;
  for (let rn = 4; rn <= lastRow; rn++) {
    let code = null, sheet = null, srow = null;
    const rm = xml.match(new RegExp('<c r="D' + rn + '"[^>]*><f>[^<]*?\'([^\']+)\'!H(\\d+)'));
    if (rm) {
      sheet = rm[1]; srow = +rm[2]; const file = WF_SHEET_FILES[sheet];
      code = (file && fileRows[file] ? fileRows[file].get(srow) : null) || WF_ROW_ALIASES[sheet + '|' + srow] || null;
    } else {
      const bm = xml.match(new RegExp('<c r="B' + rn + '"[^>]*><is><t[^>]*>([^<]+)</t></is></c>'));
      if (bm && CODE_RE.test(bm[1].trim())) code = bm[1].trim();
    }
    if (!code || done.has(code)) continue;
    done.add(code); lastUsed = rn;
    xml = wfPatchRow(xml, rn, cellsFor(rn, code, sheet, srow, false));
  }
  // Indicators that have no row in the template (the 2022 template lists 97 of the 100 indicators):
  // written below the table, so that no risk rating or action is lost on export.
  let rn = lastUsed;
  window.WF.CODES.filter((c) => !done.has(c) && (risk.has(c) || plan.has(c))).forEach((code) => {
    rn++;
    if (!new RegExp('<row r="' + rn + '"').test(xml)) {
      const after = [...xml.matchAll(/<row r="(\d+)"/g)].find((m) => +m[1] > rn);
      xml = after ? xml.replace(after[0], '<row r="' + rn + '"></row>' + after[0]) : xml.replace('</sheetData>', '<row r="' + rn + '"></row></sheetData>');
    }
    xml = wfPatchRow(xml, rn, cellsFor(rn, code, null, null, true));
  });
  // drop-down lists for T, U, W and widths for the new columns
  const endRow = Math.max(101, rn);
  const dv = '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="T4:T' + endRow + '"><formula1>"' + (ES ? 'Corto plazo (solución rápida),Mediano plazo' : 'Short term (quick win),Medium term') + '"</formula1></dataValidation>' +
    '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="U4:U' + endRow + '"><formula1>"Facility + community,External funding"</formula1></dataValidation>' +
    '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="W4:W' + endRow + '"><formula1>"Yes,No"</formula1></dataValidation>' +
    '<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" sqref="V4:V' + endRow + '"><formula1>0</formula1></dataValidation>';
  xml = xml.replace(/<dataValidations count="(\d+)">/, (m0, n) => '<dataValidations count="' + (+n + 4) + '">').replace('</dataValidations>', dv + '</dataValidations>');
  xml = xml.replace('</cols>', '<col min="20" max="21" width="24" customWidth="1"/><col min="22" max="22" width="14" customWidth="1"/><col min="23" max="23" width="18" customWidth="1"/></cols>');
  return xml;
}
