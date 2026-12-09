/*==============================================================================
 * DERIVED TABLES (calculations)
 * Each dash.calc(id, {...}) defines a table computed from the raw data, with a title
 * and a plain-language description of the method:
 *   fac_latest       latest assessment of each facility and change since the round before
 *   fac_indicators   number of indicators not met (0), partly met (1), met (2)
 *   district_rollup  district averages
 *   national         national averages (district averages weighted by facilities)
 *   national_jmp     share of facilities on each JMP service level
 * WASH FIT score of a domain = points obtained / maximum points x 100,
 * with 0 = not met, 1 = partly met, 2 = met (computed at import, see the import modules).
 ==============================================================================*/

/* calcs */

/* ---------- calculations (readers see these) ---------- */
dash.calc('fac_latest', {
  title: 'Latest assessment per facility',
  description: 'Each facility’s most recent assessed round (targets excluded), with domain and overall changes and JMP levels gained since the round before.',
  inputs: ['facility_scores'],
  fn: (facility_scores) => {
    const doms = ['water','san','hcw','hh','ec','en','mg'], jd = ['water','san','hcw','hh','ec'];
    const ladder = ['none','lim','basic','adv','safe'];
    const by = {};
    facility_scores.filter((r) => r.kind === 'assessed').forEach((r) => { (by[r.facility_id] = by[r.facility_id] || []).push(r); });
    return Object.values(by).map((rs) => {
      rs.sort((a, b) => (a.date < b.date ? -1 : 1));
      const cur = rs[rs.length - 1], prev = rs.length > 1 ? rs[rs.length - 2] : null;
      const o = { facility_id: cur.facility_id, facility: cur.facility, country: cur.country, district: cur.district, resort: cur.resort,
        operator: cur.operator, access: cur.access, round: cur.round, date: cur.date, n_rounds: rs.length, overall: cur.overall,
        prev_round: prev ? prev.round : null, prev_date: prev ? prev.date : null, prev_overall: prev ? prev.overall : null,
        delta_overall: prev ? Math.round((cur.overall - prev.overall) * 10) / 10 : null };
      doms.forEach((k) => {
        o[k] = cur[k];
        o['prev_' + k] = prev ? prev[k] : null;
        o['delta_' + k] = prev && cur[k] != null && prev[k] != null ? Math.round((cur[k] - prev[k]) * 10) / 10 : null;
      });
      jd.forEach((k) => { o['jmp_' + k] = cur['jmp_' + k]; o['prev_jmp_' + k] = prev ? prev['jmp_' + k] : null; });
      const up = prev ? jd.filter((k) => ladder.indexOf(cur['jmp_' + k]) > ladder.indexOf(prev['jmp_' + k])) : [];
      o.jmp_up = prev ? up.length : null;
      o.jmp_up_domains = up.join(',');
      return o;
    });
  },
});

dash.calc('fac_indicators', {
  title: 'Indicator counts per facility',
  description: 'For each facility, indicators not met (0), partly met (1) and fully met (2) in its latest round, and the change from the round before.',
  inputs: ['indicator_scores'],
  fn: (indicator_scores) => {
    const m = {};
    indicator_scores.forEach((r) => {
      const f = (m[r.facility_id] = m[r.facility_id] || {});
      const o = (f[r.round] = f[r.round] || { red: 0, yellow: 0, green: 0, total: 0 });
      o.total++;
      if (r.score === 0) o.red++; else if (r.score === 1) o.yellow++; else if (r.score === 2) o.green++;
    });
    return Object.entries(m).map(([id, f]) => {
      const rounds = Object.keys(f).sort();
      const c = f[rounds[rounds.length - 1]], p = rounds.length > 1 ? f[rounds[rounds.length - 2]] : null;
      return { facility_id: id, round: rounds[rounds.length - 1], n_red: c.red, n_yellow: c.yellow, n_green: c.green, n_total: c.total,
        prev_round: p ? rounds[rounds.length - 2] : null, prev_red: p ? p.red : null, prev_yellow: p ? p.yellow : null, prev_green: p ? p.green : null,
        delta_red: p ? c.red - p.red : null, delta_green: p ? c.green - p.green : null };
    });
  },
});


dash.calc('district_rollup', {
  title: 'District averages',
  description: 'Per district (every district in the summaries or the facility rows): from facility rows where they exist (mean of each facility’s latest round, JMP shares as % of facilities), otherwise the district summary.',
  inputs: ['fac_latest', 'district_summaries'],
  fn: (fac_latest, district_summaries) => {
    const doms = ['water','san','hcw','hh','ec','en','mg'], jd = ['water','san','hcw','hh','ec'], lv = ['none','lim','basic','adv','safe'];
    const r1 = (v) => Math.round(v * 10) / 10;
    const keys = new Map();
    district_summaries.forEach((s) => keys.set(s.country + '|' + s.district, s));
    fac_latest.forEach((f) => { const k = f.country + '|' + f.district; if (!keys.has(k)) keys.set(k, { country: f.country, district: f.district, type: null, operator: null, assessed: true }); });
    return [...keys.entries()].map(([id, s]) => {
      const fs = fac_latest.filter((f) => f.district === s.district && f.country === s.country);
      const o = { district_id: id, country: s.country, district: s.district, type: s.type, operator: s.operator };
      if (fs.length) {
        o.source = 'facilities'; o.assessed = true; o.nfac = fs.length;
        o.last_date = fs.map((f) => f.date).sort().pop();
        doms.forEach((k) => { const v = fs.map((f) => f[k]).filter((x) => x != null); o[k] = v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null; });
        o.overall = r1(fs.reduce((a, f) => a + f.overall, 0) / fs.length);
        o.min_overall = Math.min(...fs.map((f) => f.overall)); o.max_overall = Math.max(...fs.map((f) => f.overall));
        jd.forEach((k) => lv.forEach((l) => { o[k + '_' + l] = r1(fs.filter((f) => f['jmp_' + k] === l).length / fs.length * 100); }));
        o.n_water_basic = fs.filter((f) => ['basic','adv','safe'].includes(f.jmp_water)).length;
        o.n_ec_none = fs.filter((f) => f.jmp_ec === 'none').length;
        o.n_boat = fs.filter((f) => f.access === 'boat').length;
      } else {
        o.source = s.assessed ? 'summary' : 'none'; o.assessed = s.assessed; o.nfac = s.nfac; o.last_date = s.last_date;
        doms.forEach((k) => { o[k] = s[k]; }); o.overall = s.overall; o.min_overall = null; o.max_overall = null;
        jd.forEach((k) => lv.forEach((l) => { o[k + '_' + l] = s[k + '_' + l] == null ? (s.assessed ? 0 : null) : s[k + '_' + l]; }));
        o.n_water_basic = null; o.n_ec_none = null; o.n_boat = null;
      }
      return o;
    });
  },
});

dash.calc('national', {
  title: 'National averages',
  description: 'Per country: district averages weighted by number of facilities assessed; counts of districts where most facilities have basic water or no environmental cleaning service.',
  inputs: ['district_rollup'],
  fn: (district_rollup) => {
    const doms = ['water','san','hcw','hh','ec','en','mg'];
    const byC = {};
    district_rollup.forEach((d) => { (byC[d.country] = byC[d.country] || []).push(d); });
    return Object.entries(byC).map(([country, ds]) => {
      const a = ds.filter((d) => d.assessed && d.nfac > 0);
      const n = a.reduce((s, d) => s + d.nfac, 0);
      const w = (k) => Math.round(a.reduce((s, d) => s + d[k] * d.nfac, 0) / n * 10) / 10;
      const o = { country, districts_total: ds.length, districts_assessed: a.length, nfac: n, overall: w('overall'),
        min_overall: Math.min(...a.map((d) => d.overall)), max_overall: Math.max(...a.map((d) => d.overall)),
        last_date: a.map((d) => d.last_date).filter(Boolean).sort().pop() || null,
        n_dist_water_basic: a.filter((d) => d.water_basic + d.water_adv + d.water_safe >= 50).length,
        n_dist_ec_none: a.filter((d) => d.ec_none >= 50).length };
      doms.forEach((k) => { o[k] = w(k); });
      return o;
    });
  },
});

dash.calc('national_jmp', {
  title: 'National JMP distribution',
  description: 'Per country, share of facilities at each JMP level per domain: district shares weighted by facilities assessed.',
  inputs: ['district_rollup'],
  fn: (district_rollup) => {
    const jd = ['water','san','hcw','hh','ec'], lv = ['none','lim','basic','adv','safe'];
    const out = [];
    [...new Set(district_rollup.map((d) => d.country))].forEach((country) => {
      const a = district_rollup.filter((d) => d.country === country && d.assessed && d.nfac > 0);
      const n = a.reduce((s, d) => s + d.nfac, 0);
      if (!n) return;
      jd.forEach((k) => {
        const o = { country, domain: k, nfac: n };
        lv.forEach((l) => { o[l] = Math.round(a.reduce((s, d) => s + (d[k + '_' + l] || 0) * d.nfac, 0) / n * 10) / 10; });
        out.push(o);
      });
    });
    return out;
  },
});


