/*==============================================================================
 * STATE AND DATA ACCESS
 * Creates two global objects used by every other module:
 *   window.WF    the data: WF.DATA is read from the JSON embedded in the page
 *                (<script id="wf-data">), WF.CODES lists the WASH FIT indicator codes,
 *                WF.CDOM gives the technical domain of each code.
 *   window.dash  a small state manager: dash.params() holds the current choices
 *                (language, country, facility, district, sort orders, filters);
 *                dash.setParams() changes them and asks every view to redraw;
 *                dash.data(id) returns a raw table or a derived table defined in
 *                02_calculations.js (computed once, then cached).
 * TO ADAPT: change DEFAULTS (default country, facility and district) for another country.
 ==============================================================================*/

/* dash state machine */
window.WF = window.WF || {};
(() => {
  const W = window.WF;
  // COUNTRY: name used for the national level. TO ADAPT: change it here. When the Dashboard
  // loads a database file, the country written in that file replaces this value.
  W.COUNTRY = W.COUNTRY || 'Demoland';
  W.DATA = JSON.parse(document.getElementById('wf-data').textContent);
  // Note: (S_3) in row 5 of the Hand Hygiene sheet is a cross-reference to Sanitation,
  // not a scorable indicator. It is excluded from both W.CODES and EN/NL_INDICATOR_MAP.
  // H_5 (row 8, "Supplies") IS a real Hand Hygiene indicator and is included.
  W.CODES = ["W_1a","W_1b","W_2","W_3a","W_3b","W_4","W_5","W_6","W_7","W_8","W_9","W_10","W_11","W_12","W_13","W_14","W_15","W_16","W_17","S_1","S_2","S_3","S_4","S_5","S_6","S_7","S_8","S_9a","S_9b","S_10a","S_10b","S_11","S_12","S_13","HCWM_1","HCWM_2","HCWM_3","HCWM_4","HCWM_5","HCWM_6","HCWM_7","HCWM_8","HCWM_9","HCWM_10","HCWM_11","HCWM_12","HCWM_13","HCWM_14","HCWM_15","HCWM_16","HCWM_17","HCWM_18","HCWM_19","HCWM_20","H_1","H_2","H_3","H_4","H_5","EC_1","EC_2","EC_3","EC_4","EC_5","EC_6","EC_7","EC_8","EC_9","EC_10","EC_11","EC_12","EC_13","EC_14","EC_15","EC_16","E_1","E_2","E_3","E_4","E_5","E_6","E_7","E_8","E_9","E_10","E_11","E_12","E_13","M_1","M_2","M_3","M_4","M_5","M_6","M_7","M_8","M_9","M_10","M_11","M_12"];
  W.CDOM = {"W_1a":"water","W_1b":"water","W_2":"water","W_3a":"water","W_3b":"water","W_4":"water","W_5":"water","W_6":"water","W_7":"water","W_8":"water","W_9":"water","W_10":"water","W_11":"water","W_12":"water","W_13":"water","W_14":"water","W_15":"water","W_16":"water","W_17":"water","S_1":"san","S_2":"san","S_3":"san","S_4":"san","S_5":"san","S_6":"san","S_7":"san","S_8":"san","S_9a":"san","S_9b":"san","S_10a":"san","S_10b":"san","S_11":"san","S_12":"san","S_13":"san","HCWM_1":"hcw","HCWM_2":"hcw","HCWM_3":"hcw","HCWM_4":"hcw","HCWM_5":"hcw","HCWM_6":"hcw","HCWM_7":"hcw","HCWM_8":"hcw","HCWM_9":"hcw","HCWM_10":"hcw","HCWM_11":"hcw","HCWM_12":"hcw","HCWM_13":"hcw","HCWM_14":"hcw","HCWM_15":"hcw","HCWM_16":"hcw","HCWM_17":"hcw","HCWM_18":"hcw","HCWM_19":"hcw","HCWM_20":"hcw","H_1":"hh","H_2":"hh","H_3":"hh","H_4":"hh","H_5":"hh","EC_1":"ec","EC_2":"ec","EC_3":"ec","EC_4":"ec","EC_5":"ec","EC_6":"ec","EC_7":"ec","EC_8":"ec","EC_9":"ec","EC_10":"ec","EC_11":"ec","EC_12":"ec","EC_13":"ec","EC_14":"ec","EC_15":"ec","EC_16":"ec","E_1":"en","E_2":"en","E_3":"en","E_4":"en","E_5":"en","E_6":"en","E_7":"en","E_8":"en","E_9":"en","E_10":"en","E_11":"en","E_12":"en","E_13":"en","M_1":"mg","M_2":"mg","M_3":"mg","M_4":"mg","M_5":"mg","M_6":"mg","M_7":"mg","M_8":"mg","M_9":"mg","M_10":"mg","M_11":"mg","M_12":"mg"};
  W.IND = {};
  if (!W.DATA.indicator_scores || !W.DATA.indicator_scores.length) W.DATA.indicator_scores = [];
  if (!Array.isArray(W.DATA.risk_scores)) W.DATA.risk_scores = [];
  if (!Array.isArray(W.DATA.improvement_plan)) W.DATA.improvement_plan = [];
  const DEFAULTS = {
    lang: 'en',
    country: W.COUNTRY,
    facility: null,
    district: null,
    dsort: 'overall', nsort: 'overall', rsort: 'overall',
    rsrc: 'washfit', tdom: 'water',
    kdom: 'all', kord: 'risk', klev: 'all',
    pdom: 'all', phor: 'all', pfund: 'all', psel: 'all', pord: 'risk'
  };
  const calcs = {}, cache = {}, subs = [];
  let params = { ...DEFAULTS };
  const notify = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  window.dash = {
    colors: ['#2a78d6','#1baf7a','#eb6834','#d9a100','#6250d6','#d03b8a','#3f9fa0','#8a6d3b'],
    calc(id, o) { calcs[id] = o; },
    loader() {},
    data(id) {
      if (id in W.DATA) return { status: 'ok', data: W.DATA[id], columns: [], meta: [] };
      const c = calcs[id];
      if (c) {
        if (!(id in cache)) cache[id] = c.fn(...c.inputs.map((i) => window.dash.data(i).data));
        return { status: 'ok', data: cache[id], meta: [] };
      }
      return { status: 'missing', data: [] };
    },
    onData(fn) { subs.push(fn); fn(); },
    params() { return params; },
    setParams(p) { params = { ...params, ...p }; notify(); },
    resetParams() { params = { ...DEFAULTS }; notify(); },
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch (e) {} },
    refresh() {},
  };
  W.invalidate = () => { Object.keys(cache).forEach((k) => delete cache[k]); notify(); };
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(notify, 150); });
})();
