/*==============================================================================
 * PAGE SCRIPT, PART 7: Step 2 views (assessment results)
 * render() is the main drawing function, called again whenever data or parameters change.
 * renderFacility() draws the facility summary: overall and domain scores, radar,
 * indicators not met / partly met / met, and the per-domain tabs (renderDomainTabs).
 ==============================================================================*/
/* ---------- render ---------- */
function render() {
  const _sy = window.scrollY;
  const L = lang();
  document.documentElement.lang = L;
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === L)));
  document.querySelectorAll('.wf-ban-def').forEach((b) => { b.hidden = L === 'es' || L === 'fr'; }); document.querySelectorAll('.wf-ban-es').forEach((b) => { b.hidden = L !== 'es'; }); document.querySelectorAll('.wf-ban-fr').forEach((b) => { b.hidden = L !== 'fr'; });
  document.querySelectorAll('.jmpleg').forEach((b) => jmpoLegend(b));
  if (tab === 'summary') renderFacility();
  if (tab === 'district') { dsViewBar('district'); renderDistrict(); renderSteps('district'); }
  if (tab === 'national') { dsViewBar('national'); renderNational(); renderSteps('national'); }
  if (tab === 'import') dbInfo();
  // Restore scroll position after DOM rebuild (prevents jump when sort changes)
  if (_sy > 0) requestAnimationFrame(() => window.scrollTo(0, _sy));
}

function facilityContext() {
  const sel = $('fac-sel');
  const ctry = curCountry();
  let fl = rows('fac_latest');
  if (fl) fl = fl.filter((f) => f.country === ctry);
  if (fl) {
    let cur = dash.params().facility;
    if (!fl.some((f) => f.facility_id === cur)) { const pref = [...fl].sort((a, b) => b.n_rounds - a.n_rounds || d3.ascending(a.facility, b.facility))[0]; cur = pref ? pref.facility_id : null; }
    const sorted = [...fl].sort((a, b) => d3.ascending(a.facility, b.facility));
    sel.replaceChildren(...sorted.map((f) => new Option(f.facility + (f.access === 'boat' ? ' (' + t('boat') + ')' : ''), f.facility_id)));
    if (fl.some((f) => f.facility_id === cur)) sel.value = cur;
  }
  const id = sel.value;
  const f = fl ? fl.find((x) => x.facility_id === id) : null;
  $('fac-meta').textContent = f ? [f.country, f.district, f.resort, f.operator, (f.access === 'boat' ? t('boat') : null)].filter(Boolean).join(' · ') : '';
  return { id, f };
}

function renderDomainTabs(id) {
  const domTabEl = $('s-dom-tabs');
  const domBody  = $('s-dom-body');
  const tdom     = dash.params().tdom || 'water';
  const ind      = rows('indicator_scores');

  // Build tab bar (in-place update to avoid scroll jumps)
  const existingBtns = domTabEl.querySelectorAll('button');
  if (existingBtns.length === DOMS.length) {
    existingBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dom === tdom)));
  } else {
    domTabEl.replaceChildren();
    DOMS.forEach((k) => {
      const b = el('button', null, dname(k));
      b.type = 'button'; b.dataset.dom = k;
      b.setAttribute('aria-pressed', String(k === tdom));
      b.addEventListener('click', () => dash.setParams({ tdom: k }));
      domTabEl.appendChild(b);
    });
  }

  domBody.replaceChildren();
  if (failed(['indicator_scores'])) { fail(domBody); return; }
  if (!ind) return;

  const mineI = ind.filter((r) => r.facility_id === id);
  if (!mineI.length) { domBody.appendChild(el('p', 'wf-empty', t('no_ind'))); return; }

  const rounds = [...new Set(mineI.map((r) => r.round))].sort();
  const lastR  = rounds[rounds.length - 1];
  const domI   = mineI.filter((r) => r.round === lastR && r.domain === tdom);

  if (!domI.length) { domBody.appendChild(el('p', 'wf-empty', t('no_ind'))); return; }

  // Build a lookup: code → {score, comment_en, comment_nl} for this domain
  const scoreMap = {};
  domI.forEach((r) => {
    scoreMap[r.indicator] = {
      score: r.score,
      comment_en: r.comment_en || null,
      comment_nl: r.comment_nl || null,
    };
  });;

  // All indicator codes that belong to this domain (from IND_LABELS)
  const domCodes = Object.entries(IND_LABELS)
    .filter(([, v]) => v.d === tdom)
    .map(([k]) => k);

  // Split by score category
  const met     = domCodes.filter((c) => scoreMap[c] && scoreMap[c].score === 2);
  const partial = domCodes.filter((c) => scoreMap[c] && scoreMap[c].score === 1);
  const notmet  = domCodes.filter((c) => scoreMap[c] && scoreMap[c].score === 0);
  // indicators scored but code not in IND_LABELS — append as codes only
  const unknown = Object.keys(scoreMap).filter((c) => !IND_LABELS[c]);
  if (unknown.length) {
    unknown.forEach((c) => {
      const s = scoreMap[c] ? scoreMap[c].score : scoreMap[c];
      if (s === 2) met.push(c);
      else if (s === 1) partial.push(c);
      else notmet.push(c);
    });
  }

  const total = domCodes.filter((c) => c in scoreMap).length || domI.length;

  const grid = el('div', 'wf-dom-grid');

  [
    { key: 'met',     codes: met,     cls: 'dom-met',     score: 2 },
    { key: 'partial', codes: partial, cls: 'dom-partial',  score: 1 },
    { key: 'notmet',  codes: notmet,  cls: 'dom-notmet',   score: 0 },
  ].forEach(({ key, codes, cls }) => {
    const col = el('div', 'wf-dom-col ' + cls);
    const hdr = el('div', 'wf-dom-hdr');
    hdr.appendChild(el('span', 'wf-dom-hdr-label', t('dom_' + key)));
    hdr.appendChild(el('span', 'wf-dom-hdr-count', String(codes.length)));
    col.appendChild(hdr);
    const list = el('ul', 'wf-dom-list');
    codes.forEach((c) => {
      const li = el('li', 'wf-ind-item');
      const info = IND_LABELS[c];
      const lbl = info ? ((info[lang()] || info.l)) : c;
      // Indicator number prefix (e.g. "W1a" or "HCWM16")
      const numStr = c.replace('_', '').replace('_', '');
      const numSpan = el('span', 'wf-ind-num', numStr);
      const lblSpan = el('span', 'wf-ind-lbl', lbl);
      li.appendChild(numSpan);
      li.appendChild(lblSpan);
      // Comment tooltip
      const entry = scoreMap[c];
      const commentEn = entry && entry.comment_en;
      const commentNl = entry && entry.comment_nl;
      if (commentEn || commentNl) {
        li.classList.add('wf-has-comment');
        const tooltip = el('span', 'wf-tooltip');
        tooltip.textContent = (lang() === 'nl' ? (commentNl || commentEn) : (commentEn || commentNl));
        li.appendChild(tooltip);
      }
      list.appendChild(li);
    });
    col.appendChild(list);
    const foot = el('div', 'wf-dom-foot', `${codes.length}/${total}`);
    col.appendChild(foot);
    grid.appendChild(col);
  });

  domBody.appendChild(grid);
}

function renderFacility() {
  const { id, f } = facilityContext();
  const w = 'facility_id=' + enc(id);
  const fi = rows('fac_indicators'); const ic = fi ? fi.find((r) => r.facility_id === id) : null;
  const fs = rows('facility_scores');
  const mine = fs ? fs.filter((r) => r.facility_id === id).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];
  const assessed = mine.filter((r) => r.kind === 'assessed');
  const cur = assessed[assessed.length - 1];

  // takeaway
  if (f) {
    const x = f.delta_overall != null ? t('t_fac_x', { v: '{dv}', d: mon(f.prev_date) }) + (f.jmp_up != null ? t('t_fac_jmp', { n: '{ju}' }) : '') : '';
    takeaway(t('t_fac', { f: f.facility, v: '{ov}', d: mon(f.date), x }), {
      ov: { text: pct(f.overall), src: 'fac_latest', field: 'overall', where: w },
      dv: { text: signed(f.delta_overall), src: 'fac_latest', field: 'delta_overall', where: w },
      ju: { text: String(f.jmp_up), src: 'fac_latest', field: 'jmp_up', where: w },
    });
  } else $('takeaway').replaceChildren();

  const setK = (eid, v, src, field, where, fmt) => { const e = $(eid); mark(e, src, field, where); e.textContent = v == null ? '—' : fmt(v); e.classList.toggle('dash-skeleton', status(src) === 'loading'); };
  const iw = ic ? `facility_id=${enc(id)}` : w;
  if (tab === 'summary') {
    // Show "View progress" button only when ≥2 assessment rounds exist
    const progRow = $('s-progress-row');
    if (progRow) {
      const hasMultiRound = assessed.length > 1 || (window.cmpActive && window.cmpActive());
      progRow.hidden = false;
      const btn = $('s-progress-btn');
      if (hasMultiRound) {
        btn.disabled = false; btn.removeAttribute('aria-disabled'); btn.style.opacity = ''; btn.style.cursor = '';
        btn.onclick = () => { if (window.cmpActive && window.cmpActive()) { window.cmpView('prog'); return; } const c = $('card-s-progress'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      } else {
        btn.disabled = false; btn.removeAttribute('aria-disabled'); btn.style.opacity = ''; btn.style.cursor = '';
        btn.onclick = () => { showTab('import', true); window.impMode('cmp'); };
      }
      const bl = btn.querySelector('span'); if (bl) bl.textContent = hasMultiRound ? t('btn_progress') : t('btn_cmp');
      if (window.WF_RO) btn.style.display = hasMultiRound ? '' : 'none';
    }
    setK('s-overall', f && f.overall, 'fac_latest', 'overall', w, pct); colorKpiOverall('s-overall', f && f.overall);
    $('s-overall-s').textContent = f ? `${f.round} · ${mon(f.date)}` : '';
    ['green', 'yellow', 'red'].forEach((k) => { setK('s-' + k, ic && ic['n_' + k], 'fac_indicators', 'n_' + k, iw, num); });
    ['green', 'yellow', 'red'].forEach((k) => {
      const s = $('s-' + k + '-s'); s.replaceChildren();
      if (ic) { const n = el('span', null, String(ic.n_total)); mark(n, 'fac_indicators', 'n_total', iw); const [a, b] = t('of_ind').split('{n}'); s.append(a, n, b); }
      else s.textContent = status('fac_indicators') === 'ok' ? t('no_ind') : '';
    });
    // radar
    const rb = $('s-radar');
    if (failed(['facility_scores'])) fail(rb); else if (cur) radar(rb, [{ row: cur, color: color(0), label: `${cur.round} · ${mon(cur.date)}` }]); else rb.replaceChildren();
    // JMP panel — Option A: horizontal bars + domain-coloured JMP pill
    const jb = $('s-jmp'); jb.replaceChildren();
    if (cur) {
      // Domain-specific JMP colours (washdata.org palette)
      const JDOM = {
        water: { adv:'#0080C6', basic:'#00B8EC' },
        san:   { adv:'#2E7D32', basic:'#51B453' },
        hh:    { adv:null,      basic:'#AB47BC' },
        hcw:   { adv:null,      basic:'#EF414A' },
        ec:    { adv:null,      basic:'#EF5BA1' },
      };
      const jmpPillStyle = (lvl, k) => {
        if (!lvl || !JDOM[k]) return null;
        const dc = JDOM[k];
        // 'adv' not shown (nationally defined) — treat as basic colour if encountered
        if (lvl === 'basic')             return { bg: dc.basic,  fg:'#fff',    border:'none' };
        if (lvl === 'lim')               return { bg:'#FFF176',  fg:'#5a4a00', border:'1px solid #c8b800' };
        if (lvl === 'none')              return { bg:'#FEBC11',  fg:'#fff',    border:'none' };
        return null;
      };
      // Score bar colour: Google colour-picker saturated pastels
      const scoreBarBg    = (v) => v >= 60 ? '#b4d4b4' : v >= 40 ? '#edceab' : '#f2c2c2';
      const scoreBarBorder= (v) => v >= 60 ? 'var(--sc2)' : v >= 40 ? 'var(--sc1)' : 'var(--sc0)';
      const scoreBarColor = scoreBarBg; // alias kept for fill.style.background
      const scoreTextColor = (v) => v >= 60 ? 'var(--color-ok)' : v >= 40 ? 'var(--color-warn)' : 'var(--color-bad)';
      const wrap = el('div', 'wf-dombar-wrap');
      // Column headers (5-col grid: label | bar | pct | sep | jmp)
      const hdr = el('div', 'wf-dombar-hdr');
      hdr.appendChild(el('div', null));
      hdr.appendChild(el('div', 'wf-dombar-hdr-lbl', t('c_jmp_col_score') || 'WASH FIT score per technical domain'));
      hdr.appendChild(el('div', null)); // pct col — no header
      hdr.appendChild(el('div', null)); // sep
      hdr.appendChild(el('div', 'wf-dombar-hdr-lbl', t('c_jmp_col_jmp') || 'JMP level'));
      wrap.appendChild(hdr);
      // Rows
      [...JD, 'en', 'mg'].forEach((k) => {
        const v = cur[k];
        const lvl = JD.includes(k) ? cur['jmp_' + k] : null;
        const ps = lvl ? jmpPillStyle(lvl, k) : null;
        const row = el('div', 'wf-dombar-row');
        // label
        row.appendChild(el('div', 'wf-dombar-label', dname(k)));
        // bar track
        const track = el('div', 'wf-dombar-track');
        const fill = el('div', 'wf-dombar-fill');
        fill.style.width = (v != null ? v : 0) + '%';
        fill.style.background = v != null ? scoreBarBg(v) : 'var(--color-border-line)';
        if (v != null) { fill.style.borderRight = '2px solid ' + scoreBarBorder(v); fill.style.boxSizing = 'border-box'; }
        track.appendChild(fill); row.appendChild(track);
        // pct
        const pctEl = el('div', 'wf-dombar-pct', v != null ? pct(v) : '—');
        pctEl.style.color = v != null ? scoreTextColor(v) : 'var(--color-fg-muted)';
        row.appendChild(pctEl);
        // visual separator
        row.appendChild(el('div', 'wf-dombar-sep'));
        // JMP cell
        const jmpCell = el('div', 'wf-dombar-jmp');
        if (ps) {
          const pill = el('span', 'wf-dombar-pill', t('jmp_' + lvl));
          pill.style.background = ps.bg; pill.style.color = ps.fg; pill.style.border = ps.border;
          jmpCell.appendChild(pill);
        } else if (JD.includes(k)) {
          jmpCell.appendChild(el('span', 'wf-dombar-na', t('jmp_na')));
        } else {
          jmpCell.appendChild(el('span', 'wf-dombar-na', t('jmp_na')));
        }
        row.appendChild(jmpCell);
        wrap.appendChild(row);
      });
      jb.appendChild(wrap);
    } else if (failed(['facility_scores'])) fail(jb);
    // Enriched JMP legend: domain colours (Basic) + cross-domain levels
    // JMP Legend — matrix: rows = levels, columns = domains
    const legBox = $('s-jmp-leg'); legBox.replaceChildren();
    // JMP HCF colours: Advanced = darker shade, Basic = standard domain colour
    const JDOM_LEG = {
      water: { adv:'#0080C6', basic:'#00B8EC' },
      san:   { adv:'#2E7D32', basic:'#51B453' },
      hh:    { adv:null,      basic:'#AB47BC' },
      hcw:   { adv:null,      basic:'#EF414A' },
      ec:    { adv:null,      basic:'#EF5BA1' },
    };
    // JMP HCF ladder: Basic, Limited, No service (Advanced = nationally defined, excluded)
    const LEVELS = [
      { key:'basic', label: t('jmp_basic') || 'Basic',      hasDomain: true  },
      { key:'lim',   label: t('jmp_lim')   || 'Limited',    hasDomain: false },
      { key:'none',  label: t('jmp_none')  || 'No service', hasDomain: false },
    ];
    const LVL_CROSS = {
      lim:  { bg:'#FFF176', fg:'#5a4a00', border:'1px solid #c8b800' },
      none: { bg:'#FEBC11', fg:'#fff',    border:'none' },
    };
    // matrix wrapper
    const mat = document.createElement('div');
    mat.style.cssText = 'margin-top:var(--cds-gap-md);overflow-x:auto';
    const tbl = document.createElement('table');
    tbl.style.cssText = 'border-collapse:collapse;width:100%;font-size:10px';
    // header row: empty + domain names
    const thead = tbl.createTHead();
    const hrow = thead.insertRow();
    const th0 = document.createElement('th');
    th0.style.cssText = 'text-align:left;padding:3px 6px 3px 0;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--color-fg-muted);white-space:nowrap;border-bottom:1px solid var(--color-border-line)';
    th0.textContent = t('c_jmp_col_jmp') || 'JMP level';
    hrow.appendChild(th0);
    JD.forEach((k) => {
      const th = document.createElement('th');
      th.style.cssText = 'text-align:center;padding:3px 4px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--color-fg-muted);white-space:nowrap;border-bottom:1px solid var(--color-border-line)';
      th.textContent = dname(k);
      hrow.appendChild(th);
    });
    // data rows
    const tbody = tbl.createTBody();
    LEVELS.forEach((lvl) => {
      const row = tbody.insertRow();
      // level label cell
      const lc = row.insertCell();
      lc.style.cssText = 'padding:4px 6px 4px 0;font-weight:700;white-space:nowrap;color:var(--color-fg-base);border-bottom:1px solid var(--color-border-line)';
      lc.textContent = lvl.label;
      // domain cells
      JD.forEach((k) => {
        const td = row.insertCell();
        td.style.cssText = 'text-align:center;padding:4px;border-bottom:1px solid var(--color-border-line)';
        if (lvl.hasDomain) {
          const dc = JDOM_LEG[k];
          const colour = dc ? dc[lvl.key] : null;
          if (colour) {
            const sw = document.createElement('span');
            sw.style.cssText = 'display:inline-block;width:18px;height:14px;border-radius:3px;background:' + colour;
            td.appendChild(sw);
          } else {
            // sm not available for this domain
            const na = document.createElement('span');
            na.style.cssText = 'color:var(--color-fg-muted);font-style:italic';
            na.textContent = '—';
            td.appendChild(na);
          }
        } else {
          // Limited / No service: same colour for all domains
          const cx = LVL_CROSS[lvl.key];
          const sw = document.createElement('span');
          sw.style.cssText = 'display:inline-block;width:18px;height:14px;border-radius:3px;background:' + cx.bg + (cx.border !== 'none' ? ';border:' + cx.border + ';box-sizing:border-box' : '');
          td.appendChild(sw);
        }
      });
    });
    // "no JMP ladder" note row for en/mg
    const naRow = tbody.insertRow();
    const naTd = naRow.insertCell();
    naTd.colSpan = JD.length + 1;
    naTd.style.cssText = 'padding:5px 0 2px;color:var(--color-fg-muted);font-style:italic;font-size:10px';
    naTd.textContent = '— ' + (t('jmp_na') || 'No JMP ladder') + ' (Energy, Management)';
    mat.appendChild(tbl);
    legBox.appendChild(mat);
    // Step 3 — risk assessment
    renderRisk(id);
    // Step 4 — improvement plan
    renderPlan(id);
    // Step 5 — progress between two assessments
    renderProgress(id);
    renderCmpTabs();

    // domain tabs view
    renderDomainTabs(id);
  }

}

