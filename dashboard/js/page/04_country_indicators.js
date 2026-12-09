/*==============================================================================
 * PAGE SCRIPT, PART 4: country indicators (both tools)
 * Applies the indicator part of the country setup (WF.DATA.setup.indicators):
 *  - indicators ADDED by the country (a code that is not one of the 100 WHO indicators,
 *    with its domain and wording) join the indicator list, the domain scores and the views;
 *  - indicators marked as NOT USED are left out of the scores at import (setupUnused);
 *  - KoboToolbox columns named differently are renamed to the codes (setupKoboHeaders).
 * In a country build the setup is built into the page (build.py --country); the Dashboard can
 * also load a newer setup workbook on its Database page.
 * Note: the WHO WASH FIT Excel workbook has no rows for added indicators. Their scores travel in
 * the KoboToolbox export, the submission file (.json) and the database extract.
 ==============================================================================*/
const DOM_KEY = (s) => {
  const x = String(s || '').toLowerCase();
  return /^water/.test(x) ? 'water' : /^sanit/.test(x) ? 'san' : /waste|hcwm/.test(x) ? 'hcw' : /^hand/.test(x) ? 'hh'
    : /clean/.test(x) ? 'ec' : /^energy|environment/.test(x) ? 'en' : /manag|workforce/.test(x) ? 'mg' : null;
};
function applyIndicatorSetup(S) {
  const W = window.WF, added = [];
  ((S && S.indicators) || []).forEach((i) => {
    if (W.CODES.includes(i.code)) return;
    const d = DOM_KEY(i.domain); if (!d || !i.label) return;
    W.CODES.push(i.code); W.CDOM[i.code] = d;
    IND_LABELS[i.code] = { d, l: i.label, nl: i.label_nl || i.label };
    added.push(i.code);
  });
  W.ADDED_CODES = (W.ADDED_CODES || []).concat(added);
  return added;
}
// KoboToolbox export: rename the columns given in the setup, and say which indicators were found
function setupKoboHeaders(table) {
  const S = window.WF.DATA.setup; if (!S || !table || !table[0]) return null;
  const last = table[0].map((h) => String(h || '').trim().split('/').pop().toLowerCase());
  S.indicators.filter((i) => i.kobo).forEach((i) => { const j = last.indexOf(i.kobo.toLowerCase()); if (j >= 0) { table[0][j] = i.code; last[j] = i.code.toLowerCase(); } });
  const used = S.indicators.filter((i) => i.used).map((i) => i.code);
  const found = used.filter((c) => last.includes(c.toLowerCase()));
  return { used: used.length, found: found.length, missing: used.filter((c) => !found.includes(c)),
           unused: S.indicators.filter((i) => !i.used).map((i) => i.code), added: (window.WF.ADDED_CODES || []).filter((c) => found.includes(c)) };
}
const setupUnused = () => new Set(((window.WF.DATA.setup || {}).indicators || []).filter((i) => !i.used).map((i) => i.code));
if (window.WF.DATA.setup) applyIndicatorSetup(window.WF.DATA.setup);   // setup built into a country version
