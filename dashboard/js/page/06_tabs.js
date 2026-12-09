/*==============================================================================
 * PAGE SCRIPT, PART 6: navigation between levels
 * showTab, goCountry, goDistrict, goFacility switch the view (national, district, facility)
 * by changing dash params; takeaway() writes the one-line summary under each title.
 ==============================================================================*/
/* ---------- tabs ---------- */
const CONSULT = ['import', 'summary', 'district', 'national'];
const TABS = [...CONSULT];
let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1)
  : ((window.WF.DATA.facility_scores || []).length ? 'national' : 'import');   // no data yet: database page first
let lastConsult = 'summary';
function showTab(id, link) {
  tab = id;
  const consult = CONSULT.includes(id); if (consult) lastConsult = id;
  TABS.forEach((x) => { $(x).hidden = x !== id; const tb = document.getElementById('tab-' + x); if (tb) tb.setAttribute('aria-selected', String(x === id)); });
  document.querySelector('.wf-tabs').hidden = !consult;
  $('facbar').hidden = id !== 'summary';
  window.scrollTo(0, 0);
  if (link) dash.setLink(id);
  render();
}
document.querySelectorAll('.wf-tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab, true)));
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => dash.setParams({ lang: b.dataset.lang })));
$('fac-sel').addEventListener('change', (e) => dash.setParams({ facility: e.target.value }));
const goDistrict = (d) => { dash.setParams({ country: d.country, district: d.district_id, facility: null }); showTab('district', true); };
const goFacility = (f) => { dash.setParams({ country: f.country, facility: f.facility_id }); showTab('summary', true); };
const curCountry = () => window.WF.COUNTRY;
const _ds = $('dist-sel'); if (_ds) _ds.addEventListener('change', (e) => dash.setParams({ district: e.target.value, facility: null }));

/* takeaway with marked numbers */
function takeaway(tpl, parts) {
  const box = $('takeaway'); box.replaceChildren();
  const re = /\{(\w+)\}/g; let last = 0, m;
  while ((m = re.exec(tpl))) {
    box.appendChild(document.createTextNode(tpl.slice(last, m.index)));
    const p = parts[m[1]];
    if (p instanceof Node) box.appendChild(p);
    else if (p && typeof p === 'object') { const s = el('span', 'wf-num', p.text); mark(s, p.src, p.field, p.where); box.appendChild(s); }
    else box.appendChild(document.createTextNode(p ?? ''));
    last = re.lastIndex;
  }
  box.appendChild(document.createTextNode(tpl.slice(last)));
}
