"""Automated tests for the WASH FIT Analyser and WASH FIT Dashboard.

Run from the folder that contains build.py:
    python3 tests/run_tests.py

One-time setup (Python 3.9 or later):
    pip install playwright openpyxl
    python3 -m playwright install chromium

What is tested:
  1. build       the source builds, the build is reproducible, dist/ is up to date
  2. dashboard   empty start on the database page; the demo database loads; every view at
                 national, district and facility level opens without error
  3. formulas    district and national averages, risk counts, plan counts and the external
                 funding scenario are recomputed here in Python, independently of the tool,
                 and compared with what the Dashboard shows
  4. analyser    import of a WASH FIT Excel (scores, risks, actions match the database),
                 export to Excel and re-import give the same results, comparison of two
                 assessments, every view opens without error
  5. language    the English and Dutch interfaces show no untranslated text keys
  6. adding      the data manager adds a KoboToolbox export and a submission file in the
                 Dashboard: new rounds, new facility and its district, no duplicates, new extract
  7. setup       the country setup workbook: official facility list, other names, coverage,
                 Kobo columns renamed, indicators not used, another level shown
  8. country     Selvania, built from the generic tools: three levels, indicators removed, renamed
                 and added, two KoboToolbox exports, Dashboard and Analyser give the same scores
  9. privacy     no request leaves the computer during all of the above
Exit code 0 when every check passes, 1 otherwise."""
import json, math, os, re, sys, tempfile, asyncio, collections, importlib.util

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO = os.path.join(ROOT, 'demo')
DB_FILE = os.path.join(DEMO, 'washfit_database_Demoland_DEMO.json')
XL_R1 = os.path.join(DEMO, 'WASHFIT_Health_centre_01_2026-10-26_EN.xlsx')
XL_R2 = os.path.join(DEMO, 'WASHFIT_Health_centre_01_2027-07-08_EN.xlsx')
RK_HIGH, RK_MED = 15, 7          # must match js/page/08_step3_risk_assessment.js
ENV = 10000                      # amount used to test the external funding scenario

results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('  PASS  ' if ok else '  FAIL  ') + name + ('' if ok or not detail else '  -> ' + str(detail)))

def jsround(x, d=0):             # JavaScript Math.round (half up), not Python's banker's rounding
    f = 10 ** d
    return math.floor(x * f + 0.5) / f

# ---------------------------------------------------------------------------------------------
# 1. build
# ---------------------------------------------------------------------------------------------
def test_build(tmp):
    print('\n1. Build')
    spec = importlib.util.spec_from_file_location('build', os.path.join(ROOT, 'build.py'))
    build = importlib.util.module_from_spec(spec); spec.loader.exec_module(build)
    out = {}
    for tool, dist in (('analyser', 'WASH_FIT_Analyser.html'), ('dashboard', 'WASH_FIT_Dashboard.html')):
        a, b = os.path.join(tmp, tool + '_a.html'), os.path.join(tmp, tool + '_b.html')
        build.build(os.path.join(ROOT, tool), a); build.build(os.path.join(ROOT, tool), b)
        ta, tb = open(a, encoding='utf-8').read(), open(b, encoding='utf-8').read()
        check(tool + ': builds', len(ta) > 500000)
        check(tool + ': build is reproducible', ta == tb)
        check(tool + ': no placeholder left', not re.search(r'\{\{(FILE|JOIN|BASE64):', ta))
        check(tool + ': no external script or stylesheet', not re.search(r'<(script|link)[^>]+(src|href)="https?:', ta))
        dp = os.path.join(ROOT, 'dist', dist)
        check(tool + ': dist/ is up to date (run python3 build.py)', os.path.exists(dp) and open(dp, encoding='utf-8').read() == ta)
        out[tool] = a
    # a country adaptation builds from the same source
    for c in sorted(os.listdir(os.path.join(ROOT, 'countries'))):
        st = json.load(open(os.path.join(ROOT, 'countries', c, 'settings.json'), encoding='utf-8'))
        xl = sorted(f for f in os.listdir(os.path.join(ROOT, 'countries', c)) if f.lower().startswith('country_setup') and f.endswith('.xlsx'))
        setup = build.read_setup(os.path.join(ROOT, 'countries', c, xl[0])) if xl else None
        dbf = sorted(f for f in os.listdir(os.path.join(ROOT, 'countries', c)) if f.startswith('database') and f.endswith('.json'))
        database = json.load(open(os.path.join(ROOT, 'countries', c, dbf[0]), encoding='utf-8')) if dbf else None
        p = os.path.join(tmp, c + '_dashboard.html')
        build.build(os.path.join(ROOT, 'dashboard'), p, os.path.join(ROOT, 'countries', c, 'dashboard'), st, setup, database)
        t = open(p, encoding='utf-8').read()
        check('country "%s": builds with its name and title' % c, "W.COUNTRY = W.COUNTRY || '%s'" % st['country'] in t and ('— %s</title>' % st['title']) in t)
        out['country_' + c] = p
        pa = os.path.join(tmp, c + '_analyser.html')
        build.build(os.path.join(ROOT, 'analyser'), pa, os.path.join(ROOT, 'countries', c, 'analyser'), st, setup)
        out['country_' + c + '_analyser'] = pa
    return out

# ---------------------------------------------------------------------------------------------
# 3. expected values, computed independently from the database file
# ---------------------------------------------------------------------------------------------
def expected(db, district=None):
    D = ['water', 'san', 'hcw', 'hh', 'ec', 'en', 'mg']
    by = collections.defaultdict(list)
    for r in db['facility_scores']:
        if r.get('kind') == 'assessed': by[r['facility_id']].append(r)
    latest = {fid: sorted(rs, key=lambda r: r['date'])[-1] for fid, rs in by.items()}
    # district averages (mean of each facility's latest round), then national = weighted by facilities
    dist = collections.defaultdict(list)
    for f in latest.values(): dist[f['district']].append(f)
    roll = {}
    for d, fs in dist.items():
        o = {'nfac': len(fs), 'overall': jsround(sum(f['overall'] for f in fs) / len(fs), 1)}
        for k in D:
            v = [f[k] for f in fs if f[k] is not None]
            o[k] = jsround(sum(v) / len(v), 1) if v else None
        roll[d] = o
    N = sum(o['nfac'] for o in roll.values())
    nat = {k: jsround(sum(o[k] * o['nfac'] for o in roll.values()) / N, 1) for k in D + ['overall']}
    # scope for risks and plans
    fl = [f for f in latest.values() if district is None or f['district'] == district]
    K = {(f['facility_id'], f['round']) for f in fl}
    risks = [r for r in db['risk_scores'] if (r['facility_id'], r['round']) in K and not r.get('na')
             and r.get('severity') is not None and r.get('likelihood') is not None]
    lvl = lambda v: 'high' if v >= RK_HIGH else 'med' if v >= RK_MED else 'low'
    rc = collections.Counter(lvl(r['severity'] + r['likelihood']) for r in risks)
    plan = [r for r in db['improvement_plan'] if (r['facility_id'], r['round']) in K and r.get('selected') is not False
            and (r.get('action_en') or r.get('action_nl')) and not re.search(r'not planned|niet gepland', r.get('status') or '', re.I)]
    rk = {(r['facility_id'], r['indicator']): r['severity'] + r['likelihood'] for r in risks}
    for r in plan: r['_risk'] = rk.get((r['facility_id'], r['indicator']))
    ext = [r for r in plan if r.get('funding') == 'ext']
    order = sorted(ext, key=lambda r: (-(r['_risk'] if r['_risk'] is not None else -1), r.get('budget') or 0))
    left, funded = ENV, []
    for r in order:
        v = r.get('budget') or 0
        if v <= left: funded.append(r); left -= v
    high = lambda r: r['_risk'] is not None and r['_risk'] >= RK_HIGH
    return dict(latest=latest, roll=roll, nat=nat, nfac=N, ndist=len(roll),
                risks=rc, n_risk_fac=len({r['facility_id'] for r in risks}), nfl=len(fl),
                n_plan=len(plan), n_st=sum(r.get('horizon') == 'st' for r in plan), n_mt=sum(r.get('horizon') == 'mt' for r in plan),
                own_pct=jsround(sum(r.get('budget') or 0 for r in plan if r.get('funding') != 'ext') /
                                max(1, sum(r.get('budget') or 0 for r in plan)) * 100),
                scn_funded=len(funded), scn_ext=len(ext), scn_used=ENV - left, scn_left=left,
                scn_hi=sum(high(r) for r in funded), scn_hi_all=sum(high(r) for r in ext),
                scn_fac=len({r['facility_id'] for r in funded}), scn_fac_all=len({r['facility_id'] for r in ext}))

# ---------------------------------------------------------------------------------------------
# browser helpers
# ---------------------------------------------------------------------------------------------
class Watch:
    """Collects JavaScript errors and any request that would leave the computer."""
    def __init__(self, page, label):
        self.label, self.errors, self.external = label, [], []
        page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
        page.on('console', lambda m: self.errors.append(m.text[:200]) if m.type == 'error' else None)
        page.on('request', lambda r: self.external.append(r.url[:120]) if not r.url.startswith(('file:', 'data:', 'blob:', 'about:')) else None)
    def report(self):
        check(self.label + ': no JavaScript error', not self.errors, self.errors[:3])
        check(self.label + ': no request leaves the computer', not self.external, self.external[:3])

async def click_text(pg, text):
    loc = pg.get_by_text(text, exact=True)
    for i in range(await loc.count()):
        if await loc.nth(i).is_visible():
            await loc.nth(i).click(); await pg.wait_for_timeout(400); return True
    return False

async def kpi(pg, label):
    """Text of the visible KPI tile whose label starts with `label`."""
    return await pg.evaluate("""(lab) => { const k = [...document.querySelectorAll('.wf-kpi')].find(e => e.offsetParent && e.innerText.trim().startsWith(lab));
                                return k ? k.innerText.replace(/\\s+/g, ' ') : ''; }""", label)

async def raw_keys(pg):
    """Visible text nodes that look like untranslated keys (for example ds_scn_t)."""
    return await pg.evaluate("""() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) { const t = w.currentNode.nodeValue.trim(); const p = w.currentNode.parentElement;
          if (/^[a-z]{1,6}_[a-z0-9_]{2,}$/.test(t) && p && p.offsetParent && !['SCRIPT','STYLE','OPTION'].includes(p.tagName)) out.push(t); }
        return [...new Set(out)].slice(0, 10); }""")

STEPS = ['WASH FIT scores (Step 2)', 'Risks (Step 3)', 'Plans & budgets (Step 4)', 'Follow-up (Step 5)', 'JMP service levels']
fmt = lambda v: '{:,.0f}'.format(v)

# ---------------------------------------------------------------------------------------------
# 2-3. Dashboard
# ---------------------------------------------------------------------------------------------
async def test_dashboard(browser, html, db):
    print('\n2. Dashboard: start, loading, navigation')
    pg = await browser.new_page(); w = Watch(pg, 'dashboard')
    await pg.goto('file://' + html); await pg.wait_for_timeout(800)
    check('opens on the database page when empty', await pg.locator('#db-drop').is_visible())
    check('holds no facility data before loading', await pg.evaluate('window.WF.DATA.facility_scores.length') == 0)
    await pg.locator('#db-file').set_input_files(DB_FILE); await pg.wait_for_timeout(1200)
    check('demo database loads', await pg.evaluate('window.WF.DATA.facility_scores.length') == len(db['facility_scores']))
    check('country taken from the database file', await pg.evaluate('window.WF.COUNTRY') == db['country'])
    check('opens the national view after loading', await pg.locator('#n-avg').is_visible())
    for tab in ('national', 'district', 'summary'):
        await pg.locator('#tab-' + tab).click(); await pg.wait_for_timeout(500)
        opened = [s for s in STEPS if await click_text(pg, s)]
        check('%s level: all step views open' % tab, len(opened) == len(STEPS) or tab == 'summary', opened)

    print('\n3. Dashboard: figures against an independent calculation')
    E = expected(db)
    roll = {d['district']: d for d in await pg.evaluate("dash.data('district_rollup').data")}
    nat = (await pg.evaluate("dash.data('national').data"))[0]
    bad = [(d, k) for d, o in E['roll'].items() for k, v in o.items() if roll.get(d, {}).get(k) != v]
    check('district averages (%d districts, all domains)' % len(E['roll']), not bad, bad[:4])
    bad = [k for k, v in E['nat'].items() if nat.get(k) != v]
    check('national averages (all domains)', not bad, [(k, nat.get(k), E['nat'][k]) for k in bad[:4]])
    check('facilities and districts assessed', nat['nfac'] == E['nfac'] and nat['districts_assessed'] == E['ndist'])
    await pg.locator('#tab-national').click(); await pg.wait_for_timeout(400); await click_text(pg, STEPS[0])
    shown = await pg.locator('#n-avg').inner_text()
    check('national average shown (%s%%)' % E['nat']['overall'], ('%.1f%%' % E['nat']['overall']) in shown, shown)
    known = db['facility_totals']['_national']
    t = await kpi(pg, 'Facilities assessed')
    check('coverage shown (%d of %d known)' % (E['nfac'], known), str(E['nfac']) in t and str(known) in t, t)

    await click_text(pg, STEPS[1])
    t = await kpi(pg, 'High risks'); check('high risks: %d' % E['risks']['high'], (' %d ' % E['risks']['high']) in t + ' ', t)
    t = await kpi(pg, 'Medium risks'); check('medium risks: %d' % E['risks']['med'], (' %d' % E['risks']['med']) in t, t)
    t = await kpi(pg, 'Low risks'); check('low risks: %d' % E['risks']['low'], (' %d' % E['risks']['low']) in t, t)
    t = await kpi(pg, 'Facilities with risk scoring'); check('facilities with risk scoring', '%d / %d' % (E['n_risk_fac'], E['nfl']) in t, t)

    await click_text(pg, STEPS[2])
    t = await kpi(pg, 'Actions in the plans'); check('actions in the plans: %d' % E['n_plan'], (' %d ' % E['n_plan']) in t, t)
    t = await kpi(pg, 'Total budget'); check('short / medium term: %d / %d' % (E['n_st'], E['n_mt']), '%d short-term' % E['n_st'] in t and '%d medium-term' % E['n_mt'] in t, t)
    t = await kpi(pg, 'Own means'); check('own means share: %d%%' % E['own_pct'], '%d%%' % E['own_pct'] in t, t)
    await pg.evaluate("dash.setParams({env: '%d'})" % ENV); await pg.wait_for_timeout(500)
    t = await kpi(pg, 'Actions funded')
    check('scenario USD %s: actions funded %d / %d' % (fmt(ENV), E['scn_funded'], E['scn_ext']),
          '%d / %d' % (E['scn_funded'], E['scn_ext']) in t and fmt(E['scn_used']) in t, t)
    t = await kpi(pg, 'High risks covered'); check('scenario: high risks covered %d / %d' % (E['scn_hi'], E['scn_hi_all']), '%d / %d' % (E['scn_hi'], E['scn_hi_all']) in t, t)
    t = await kpi(pg, 'Facilities reached'); check('scenario: facilities reached %d / %d' % (E['scn_fac'], E['scn_fac_all']), '%d / %d' % (E['scn_fac'], E['scn_fac_all']) in t, t)
    t = await kpi(pg, 'Left over'); check('scenario: amount left %s' % fmt(E['scn_left']), fmt(E['scn_left']) in t, t)
    await pg.evaluate("dash.setParams({env: ''})")

    # one district, same checks on its own scope
    d0 = sorted(E['roll'])[0]; Ed = expected(db, d0)
    did = [k for k, v in roll.items() if k == d0][0]
    await pg.evaluate("(id) => dash.setParams({district: id})", roll[did]['district_id'])
    await pg.locator('#tab-district').click(); await pg.wait_for_timeout(500); await click_text(pg, STEPS[2])
    t = await kpi(pg, 'Actions in the plans'); check('district %s: actions in the plans %d' % (d0, Ed['n_plan']), (' %d ' % Ed['n_plan']) in t, t)

    print('\n5. Language')
    keys = []
    for tab in ('national', 'district', 'summary'):
        await pg.locator('#tab-' + tab).click(); await pg.wait_for_timeout(400)
        for s in STEPS:
            if await click_text(pg, s): keys += await raw_keys(pg)
    await pg.locator('#tab-import').click(); await pg.wait_for_timeout(300); keys += await raw_keys(pg)
    check('dashboard in English: no untranslated keys', not keys, sorted(set(keys))[:8])
    await pg.locator('#tab-national').click(); await click_text(pg, 'NL'); await pg.wait_for_timeout(500)
    keys = []
    for tab in ('national', 'district', 'summary'):
        await pg.locator('#tab-' + tab).click(); await pg.wait_for_timeout(400)
        for s in await pg.evaluate("[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Stap|JMP/.test(b.innerText)).map(b => b.innerText)"):
            await click_text(pg, s); keys += await raw_keys(pg)
    check('dashboard in Dutch: no untranslated keys', not keys, sorted(set(keys))[:8])
    w.report(); await pg.close()

# ---------------------------------------------------------------------------------------------
# 4. Analyser
# ---------------------------------------------------------------------------------------------
async def analyser_import(browser, html, files, label, compare=False):
    pg = await browser.new_page(); w = Watch(pg, label)
    await pg.goto('file://' + html); await pg.wait_for_timeout(800)
    if compare:
        await click_text(pg, 'Compare two assessments')
        await pg.locator('#cmp-file-1').set_input_files(files[0]); await pg.wait_for_timeout(1200)
        await pg.locator('#cmp-file-2').set_input_files(files[1]); await pg.wait_for_timeout(1200)
    else:
        await pg.locator('#imp-file').set_input_files(files[0]); await pg.wait_for_timeout(1800)
        if await pg.locator('#wf-facility-modal').is_visible(): await pg.locator('#wf-modal-ok').click(); await pg.wait_for_timeout(800)
    return pg, w

async def facility_state(pg):
    return await pg.evaluate("""() => { const D = window.WF.DATA; const f = D.facility_scores[D.facility_scores.length - 1];
        return { n: D.facility_scores.length, f, risks: D.risk_scores.filter(r => r.severity != null).length,
                 plan: D.improvement_plan.length, sel: D.improvement_plan.filter(r => r.selected !== false).length }; }""")

async def test_analyser(browser, html, db, tmp):
    print('\n4. Analyser')
    pg = await browser.new_page(); w0 = Watch(pg, 'analyser (empty start)')
    await pg.goto('file://' + html); await pg.wait_for_timeout(800)
    check('starts empty', await pg.evaluate('window.WF.DATA.facility_scores.length') == 0)
    check('opens on the import page', await pg.locator('#imp-file').count() == 1 and await pg.get_by_text('Import assessment data').first.is_visible())
    w0.report(); await pg.close()

    # import one Excel and compare with the database it was exported from
    pg, w = await analyser_import(browser, html, [XL_R2], 'analyser (import)')
    s = await facility_state(pg)
    ref = [r for r in db['facility_scores'] if r['facility_id'] == 'hcf-01' and r['round'] == 2][0]
    D = ['water', 'san', 'hcw', 'hh', 'ec', 'en', 'mg', 'overall']
    diff = [(k, s['f'].get(k), ref[k]) for k in D if s['f'].get(k) is None or abs(s['f'][k] - ref[k]) > 0.51]
    check('Excel import: one assessment loaded', s['n'] == 1, s['n'])
    check('Excel import: domain and overall scores match the database (rounding apart)', not diff, diff)
    rr = [r for r in db['risk_scores'] if r['facility_id'] == 'hcf-01' and r['round'] == 2 and r.get('severity') is not None]
    pr = [r for r in db['improvement_plan'] if r['facility_id'] == 'hcf-01' and r['round'] == 2]
    check('Excel import: risk ratings (%d)' % len(rr), s['risks'] == len(rr), s['risks'])
    check('Excel import: proposed actions (%d)' % len(pr), s['plan'] == len(pr), s['plan'])
    check('Excel import: actions kept in the plan (%d)' % sum(r.get('selected') is not False for r in pr),
          s['sel'] == sum(r.get('selected') is not False for r in pr), s['sel'])
    await pg.locator('#tab-summary').click(); await pg.wait_for_timeout(600)
    check('facility summary shows charts', await pg.evaluate("[...document.querySelectorAll('svg')].filter(x => x.getBoundingClientRect().width > 0).length") >= 2)
    for lab in ('Show all', 'Water', 'Sanitation'):
        await click_text(pg, lab)
    # export to Excel, then re-import in a fresh page: same results
    await pg.locator('#s-export-btn').click(); await pg.wait_for_timeout(300)
    async with pg.expect_download() as dl:
        await pg.get_by_text('English workbook').first.click()
    d = await dl.value; out = os.path.join(tmp, d.suggested_filename); await d.save_as(out)   # the facility name is read from the file name
    check('Excel export produces a workbook', os.path.getsize(out) > 50000)
    w.report(); await pg.close()
    pg, w = await analyser_import(browser, html, [out], 'analyser (re-import)')
    s2 = await facility_state(pg)
    diff = [(k, s2['f'].get(k), s['f'].get(k)) for k in D if s2['f'].get(k) != s['f'].get(k)]
    check('export then re-import: same scores', not diff, diff)
    check('export then re-import: same risks, actions and selection',
          (s2['risks'], s2['plan'], s2['sel']) == (s['risks'], s['plan'], s['sel']), (s2['risks'], s2['plan'], s2['sel']))
    await click_text(pg, 'NL'); await pg.locator('#tab-summary').click(); await pg.wait_for_timeout(600)
    keys = await raw_keys(pg)
    check('analyser in Dutch: no untranslated keys', not keys, keys)
    # Dutch workbook: export then re-import
    await pg.locator('#s-export-btn').click(); await pg.wait_for_timeout(300)
    async with pg.expect_download() as dl:
        await pg.locator('#wf-export-modal .wf-export-lang-btn').nth(1).click()
    d = await dl.value; out_nl = os.path.join(tmp, 'nl', d.suggested_filename); os.makedirs(os.path.dirname(out_nl), exist_ok=True); await d.save_as(out_nl)
    w.report(); await pg.close()
    pg, w = await analyser_import(browser, html, [out_nl], 'analyser (Dutch workbook)')
    s3 = await facility_state(pg)
    diff = [] if s3['f'] is None else [(k, s3['f'].get(k), s['f'].get(k)) for k in D if s3['f'].get(k) != s['f'].get(k)]
    check('Dutch workbook export then re-import: same scores', s3['f'] is not None and not diff, diff or 'nothing imported from ' + os.path.basename(out_nl))
    check('Dutch workbook export then re-import: same risks, actions and selection',
          (s3['risks'], s3['plan'], s3['sel']) == (s['risks'], s['plan'], s['sel']), (s3['risks'], s3['plan'], s3['sel']))
    w.report(); await pg.close()
    # Spanish interface and workbook: export then re-import
    pg, w = await analyser_import(browser, html, [out], 'analyser (Spanish)')
    await click_text(pg, 'ES'); await pg.locator('#tab-summary').click(); await pg.wait_for_timeout(600)
    keys = await raw_keys(pg)
    check('analyser in Spanish: no untranslated keys', not keys, keys)
    await pg.locator('#s-export-btn').click(); await pg.wait_for_timeout(300)
    async with pg.expect_download() as dl:
        await pg.locator('#wf-export-modal .wf-export-lang-btn').nth(2).click()
    d = await dl.value; out_es = os.path.join(tmp, 'es', d.suggested_filename); os.makedirs(os.path.dirname(out_es), exist_ok=True); await d.save_as(out_es)
    w.report(); await pg.close()
    pg, w = await analyser_import(browser, html, [out_es], 'analyser (Spanish workbook)')
    s4 = await facility_state(pg)
    diff = [] if s4['f'] is None else [(k, s4['f'].get(k), s['f'].get(k)) for k in D if s4['f'].get(k) != s['f'].get(k)]
    check('Spanish workbook export then re-import: same scores', s4['f'] is not None and not diff, diff or 'nothing imported from ' + os.path.basename(out_es))
    check('Spanish workbook export then re-import: same risks, actions and selection',
          (s4['risks'], s4['plan'], s4['sel']) == (s['risks'], s['plan'], s['sel']), (s4['risks'], s4['plan'], s4['sel']))
    w.report(); await pg.close()

    # French interface and workbook: export then re-import
    pg, w = await analyser_import(browser, html, [out], 'analyser (French)')
    await click_text(pg, 'FR'); await pg.locator('#tab-summary').click(); await pg.wait_for_timeout(600)
    keys = await raw_keys(pg)
    check('analyser in French: no untranslated keys', not keys, keys)
    await pg.locator('#s-export-btn').click(); await pg.wait_for_timeout(300)
    async with pg.expect_download() as dl:
        await pg.locator('#wf-export-modal .wf-export-lang-btn').nth(3).click()
    d = await dl.value; out_fr = os.path.join(tmp, 'fr', d.suggested_filename); os.makedirs(os.path.dirname(out_fr), exist_ok=True); await d.save_as(out_fr)
    w.report(); await pg.close()
    pg, w = await analyser_import(browser, html, [out_fr], 'analyser (French workbook)')
    s5 = await facility_state(pg)
    diff = [] if s5['f'] is None else [(k, s5['f'].get(k), s['f'].get(k)) for k in D if s5['f'].get(k) != s['f'].get(k)]
    check('French workbook export then re-import: same scores', s5['f'] is not None and not diff, diff or 'nothing imported from ' + os.path.basename(out_fr))
    check('French workbook export then re-import: same risks, actions and selection',
          (s5['risks'], s5['plan'], s5['sel']) == (s['risks'], s['plan'], s['sel']), (s5['risks'], s5['plan'], s5['sel']))
    w.report(); await pg.close()


    # comparison of two assessments
    pg, w = await analyser_import(browser, html, [XL_R1, XL_R2], 'analyser (compare)', compare=True)
    await pg.get_by_text('Show the comparison', exact=False).first.click(); await pg.wait_for_timeout(1200)
    check('compare: both assessments loaded', await pg.evaluate('window.WF.DATA.facility_scores.length') == 2)
    btns = await pg.evaluate("[...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.innerText)")
    tabs = [t for t in ('Assessment 1', 'Assessment 2', 'Show progress') if any(t in x for x in btns)]
    check('compare: tabs Assessment 1, Assessment 2, Show progress', len(tabs) == 3, tabs)
    for t in ('Assessment 1', 'Assessment 2'):
        b = [x for x in btns if t in x]
        if b: await click_text(pg, b[0])
    await click_text(pg, [x for x in btns if 'Show progress' in x][0] if tabs else 'Show progress'); await pg.wait_for_timeout(800)
    txt = await pg.evaluate("document.body.innerText")
    check('compare: progress view shows improved / worsened indicators', 'Improved' in txt and 'Worsened' in txt)
    w.report(); await pg.close()


# ---------------------------------------------------------------------------------------------
# 6. Dashboard: adding assessments (data manager)
# ---------------------------------------------------------------------------------------------
async def test_dashboard_add(browser, html, db, tmp):
    print('\n6. Dashboard: adding assessments')
    codes = sorted({r['indicator'] for r in db['indicator_scores']})
    ref = {r['indicator']: r['score'] for r in db['indicator_scores'] if r['facility_id'] == 'hcf-02' and r['round'] == 2}
    # a KoboToolbox-style export: a new round for Health centre 03 and a new facility
    kobo = os.path.join(tmp, 'kobo_export.csv')
    with open(kobo, 'w', encoding='utf-8') as fh:
        fh.write(';'.join(['health_facility_name', 'date_of_assessment'] + codes) + '\n')
        for name, date in (('Health centre 03', '2027-11-20'), ('Health centre 15', '2027-11-22')):
            fh.write(';'.join([name, date] + ['' if ref.get(c) is None else str(ref[c]) for c in codes]) + '\n')
    v = [x for x in ref.values() if x is not None]
    pooled = jsround(sum(v) / (2 * len(v)) * 100, 1)
    pg = await browser.new_page(); w = Watch(pg, 'dashboard (add)')
    await pg.goto('file://' + html); await pg.wait_for_timeout(600)
    await pg.locator('#db-file').set_input_files(DB_FILE); await pg.wait_for_timeout(1000)
    await pg.locator('#tab-import').click(); await pg.wait_for_timeout(300)
    await pg.locator('#db-add-file').set_input_files(kobo); await pg.wait_for_timeout(2500)
    added = await pg.evaluate("window.WF.DATA.facility_scores.filter(r => r.added).map(r => ({id: r.facility_id, f: r.facility, d: r.district, round: r.round, o: r.overall}))")
    check('Kobo export: 2 assessments added', len(added) == 2, added)
    hc3 = [a for a in added if a['f'] == 'Health centre 03']
    check('Kobo export: known facility gets round 3', hc3 and hc3[0]['round'] == 3 and hc3[0]['id'] == 'hcf-03', hc3)
    new = [a for a in added if a['f'] == 'Health centre 15']
    check('Kobo export: new facility asks for its district', new and new[0]['d'] == '\u2014' and await pg.locator('#db-add-msg select').count() == 1, new)
    check('Kobo export: overall score = all points / (2 x indicators) (%s)' % pooled, all(abs(a['o'] - pooled) < 0.051 for a in added), [a['o'] for a in added])
    await pg.locator('#db-add-msg select').select_option('North'); await pg.wait_for_timeout(400)
    check('district chosen for the new facility', await pg.evaluate("window.WF.DATA.facility_scores.find(r => r.facility === 'Health centre 15').district") == 'North')
    await pg.locator('#db-add-file').set_input_files(kobo); await pg.wait_for_timeout(2500)
    check('same file twice: nothing added twice', await pg.evaluate("window.WF.DATA.facility_scores.length") == len(db['facility_scores']) + 2)
    # a submission file from the Analyser: Health centre 05, new assessment date
    src = lambda t: [r for r in db[t] if r['facility_id'] == 'hcf-05' and r['round'] == 2]
    f5 = dict(src('facility_scores')[0]); f5['date'] = '2027-12-01'
    sub = {'schema': 'washfit-submission/1', 'facility': {'id': 'hcf-05', 'name': f5['facility'], 'district': f5['district'], 'assessment_date': '2027-12-01', 'round': 2},
           'domain_scores': f5, 'indicator_scores': src('indicator_scores'), 'risk_scores': src('risk_scores'), 'improvement_plan': src('improvement_plan')}
    sp = os.path.join(tmp, 'WASHFIT_submission_hcf05.json'); json.dump(sub, open(sp, 'w'))
    await pg.locator('#db-add-file').set_input_files(sp); await pg.wait_for_timeout(1200)
    got = await pg.evaluate("""() => { const D = window.WF.DATA; const k = r => r.facility_id === 'hcf-05' && r.round === 3;
        return [D.facility_scores.filter(k).length, D.risk_scores.filter(k).length, D.improvement_plan.filter(k).length]; }""")
    check('submission file: added as round 3 with its risks and actions', got == [1, len(sub['risk_scores']), len(sub['improvement_plan'])], got)
    await pg.locator('#tab-national').click(); await pg.wait_for_timeout(600)
    t = await kpi(pg, 'Facilities assessed')
    check('national view counts the new facility (15)', ' 15 ' in ' ' + t + ' ', t)
    await pg.locator('#tab-import').click()
    async with pg.expect_download() as dl:
        await pg.locator('#db-export').click()
    d = await dl.value; out = os.path.join(tmp, d.suggested_filename); await d.save_as(out)
    o = json.load(open(out, encoding='utf-8'))
    check('new database extract holds the added assessments', len(o['facility_scores']) == len(db['facility_scores']) + 3, len(o['facility_scores']))
    check('new extract: no working flags left', not any('added' in r for r in o['facility_scores']))
    w.report(); await pg.close()

# ---------------------------------------------------------------------------------------------
# 7. Dashboard: country setup (official facility list, levels, indicators)
# ---------------------------------------------------------------------------------------------
SETUP = os.path.join(ROOT, 'countries', 'demoland', 'country_setup_Demoland.xlsx')
async def test_country_setup(browser, html, db, tmp):
    print('\n7. Dashboard: country setup')
    from openpyxl import load_workbook
    wb = load_workbook(SETUP); fac = [r for r in wb['2 Health facilities'].iter_rows(min_row=2, values_only=True) if r[0]]
    active = [r for r in fac if str(r[-1]).lower() != 'no']
    codes = sorted({r['indicator'] for r in db['indicator_scores']})
    ref = {r['indicator']: r['score'] for r in db['indicator_scores'] if r['facility_id'] == 'hcf-02' and r['round'] == 2}
    kobo = os.path.join(tmp, 'kobo_setup.csv')
    cols = [('W2_taps' if c == 'W_2' else c) for c in codes]          # national form uses another name for W_2
    with open(kobo, 'w', encoding='utf-8') as fh:
        fh.write(';'.join(['health_facility_name', 'date_of_assessment'] + cols) + '\n')
        for name, date in (('HC3', '2027-11-20'), ('Health post 20', '2027-11-21'), ('Clinique inconnue', '2027-11-22')):
            fh.write(';'.join([name, date] + ['' if ref.get(c) is None else str(ref[c]) for c in codes]) + '\n')
    v = [x for c, x in ref.items() if x is not None and c != 'E_13']
    pooled = jsround(sum(v) / (2 * len(v)) * 100, 1)
    pg = await browser.new_page(); w = Watch(pg, 'dashboard (country setup)')
    await pg.goto('file://' + html); await pg.wait_for_timeout(600)
    await pg.locator('#db-file').set_input_files(DB_FILE); await pg.wait_for_timeout(1000)
    await pg.locator('#tab-import').click()
    await pg.locator('#db-add-file').set_input_files(SETUP); await pg.wait_for_timeout(1500)
    st = await pg.evaluate("({n: (window.WF.DATA.setup || {facilities: []}).facilities.length, tot: window.WF.DATA.facility_totals._national, msg: document.getElementById('db-add-msg').innerText})")
    check('setup workbook read: %d facilities' % len(fac), st['n'] == len(fac), st)
    check('coverage from the active facilities (%d)' % len(active), st['tot'] == len(active), st['tot'])
    await pg.locator('#db-add-file').set_input_files(kobo); await pg.wait_for_timeout(2500)
    msg = await pg.locator('#db-add-msg').inner_text()
    nf = len([c for c in codes if c != 'E_13'])
    check('Kobo export: column renamed from the setup, %d of the 99 indicators used found' % nf, 'found in kobo_setup.csv: %d of the 99' % nf in msg and 'W_2,' not in msg, msg[:300])
    check('Kobo export: indicator not used (E_13) reported', 'E_13' in msg)
    got = await pg.evaluate("""() => window.WF.DATA.facility_scores.filter(r => r.added).map(r => ({id: r.facility_id, f: r.facility, d: r.district, round: r.round, o: r.overall,
        e13: window.WF.DATA.indicator_scores.some(i => i.facility_id === r.facility_id && i.round === r.round && i.indicator === 'E_13'),
        w2: window.WF.DATA.indicator_scores.some(i => i.facility_id === r.facility_id && i.round === r.round && i.indicator === 'W_2')}))""")
    by = {g['f']: g for g in got}
    check('other name "HC3" recognised as Health centre 03, round 3', 'Health centre 03' in by and by['Health centre 03']['round'] == 3 and by['Health centre 03']['id'] == 'hcf-03', got)
    hp = [f for f in fac if f[1] == 'Health post 20'][0]
    check('listed facility never assessed: official code and district from the list', 'Health post 20' in by and by['Health post 20']['id'] == hp[0] and by['Health post 20']['d'] == hp[3], by.get('Health post 20'))
    check('indicator not used left out of the scores, renamed column kept', all(not g['e13'] and g['w2'] for g in got if g['f'] != 'Clinique inconnue'), got)
    check('overall score without the unused indicator (%s)' % pooled, all(abs(g['o'] - pooled) < 0.051 for g in got), [g['o'] for g in got])
    sel = pg.locator('#db-add-msg select')
    check('unknown name: asks which facility of the list it is', await sel.count() == 1)
    await sel.select_option('hcf-30'); await pg.wait_for_timeout(500)
    h30 = await pg.evaluate("window.WF.DATA.facility_scores.filter(r => r.facility_id === 'hcf-30').map(r => [r.facility, r.district, r.round])")
    check('chosen facility: takes the official name and district', h30 == [['Health post 30', [f for f in fac if f[0] == 'hcf-30'][0][3], 1]], h30)
    async with pg.expect_download() as dl:
        await pg.locator('#db-export').click()
    d = await dl.value; out = os.path.join(tmp, 'with_setup_' + d.suggested_filename); await d.save_as(out)
    o = json.load(open(out, encoding='utf-8'))
    check('extract keeps the country setup (and the new other name)', o.get('setup') and len(o['setup']['facilities']) == len(fac)
          and 'Clinique inconnue' in [a for f in o['setup']['facilities'] if f['code'] == 'hcf-30' for a in f['aliases']],
          (bool(o.get('setup')), [f for f in (o.get('setup') or {}).get('facilities', []) if f['code'] == 'hcf-30']))
    w.report(); await pg.close()
    # the same extract in a fresh Dashboard, with the level shown changed to "Health area"
    o['setup']['shown'] = 'Health area'; out2 = os.path.join(tmp, 'health_area_extract.json'); json.dump(o, open(out2, 'w'))
    pg = await browser.new_page(); w = Watch(pg, 'dashboard (level shown: Health area)')
    await pg.goto('file://' + html); await pg.wait_for_timeout(600)
    await pg.locator('#db-file').set_input_files(out2); await pg.wait_for_timeout(1200)
    units = sorted({f[4] for f in active})
    roll = sorted({r['district'] for r in await pg.evaluate("dash.data('district_rollup').data")})
    lab = await pg.locator('#tab-district').inner_text()
    check('another level shown: the Dashboard groups by health area', set(roll) <= set(units) and len(roll) > 4 and 'Health area' in lab, (roll, lab))
    await pg.locator('#tab-district').click(); await pg.wait_for_timeout(400)
    opened = [s for s in STEPS if await click_text(pg, s)]
    check('level shown changed: every view opens', len(opened) == len(STEPS), opened)
    w.report(); await pg.close()

# ---------------------------------------------------------------------------------------------
# 8. A country built from the generic tools: Selvania (fictional, 3 levels, indicators removed and added)
# ---------------------------------------------------------------------------------------------
async def test_selvania(browser, built, tmp):
    print('\n8. Country build: Selvania')
    import csv
    C = os.path.join(ROOT, 'countries', 'selvania')
    k26, k27 = os.path.join(C, 'kobo_export_Selvania_2026.csv'), os.path.join(C, 'kobo_export_Selvania_2027_followup.csv')
    rows = list(csv.reader(open(k26, encoding='utf-8'), delimiter=';')); h = rows[0]
    removed, added = ['W_16', 'S_12', 'EC_14', 'E_12'], ['W_18', 'HCWM_21', 'M_13']
    ren = {'water_taps_ok': 'W_2', 'water_lab_test': 'W_18', 'placenta_pit': 'HCWM_21', 'wash_budget_line': 'M_13'}
    sc = [i for i, x in enumerate(h) if re.match(r'^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$', ren.get(x, x))]
    r0 = rows[1]; v = [int(r0[i]) for i in sc if r0[i] != '']
    pooled = jsround(sum(v) / (2 * len(v)) * 100, 1)
    pg = await browser.new_page(); w = Watch(pg, 'Selvania dashboard')
    await pg.goto('file://' + built['country_selvania']); await pg.wait_for_timeout(900)
    st = await pg.evaluate("({tab: document.getElementById('tab-district').innerText, tot: window.WF.DATA.facility_totals._national, n: window.WF.CODES.length})")
    check('Selvania: setup built in (tab L2 "Health zone", 37 active facilities, 103 indicators)', 'Health zone' in st['tab'] and st['tot'] == 37 and st['n'] == 103, st)
    await pg.locator('#db-add-file').set_input_files(k26); await pg.wait_for_timeout(3000)
    msg = await pg.locator('#db-add-msg').inner_text()
    check('Selvania 2026 export: 99 of the 99 indicators used found, 4 not used, 3 added', '99 of the 99' in msg and all(c in msg for c in removed + added), msg[:400])
    n = await pg.evaluate("window.WF.DATA.facility_scores.length")
    check('Selvania 2026 export: 23 assessments added', n == len(rows) - 1, n)
    ind = await pg.evaluate("[...new Set(window.WF.DATA.indicator_scores.map(r => r.indicator))]")
    check('added indicators scored, removed ones absent', all(c in ind for c in added) and not any(c in ind for c in removed), [c for c in removed if c in ind])
    f0 = await pg.evaluate("(n) => window.WF.DATA.facility_scores.find(r => r.facility === n || (window.WF.DATA.setup.facilities.find(f => f.name === r.facility) || {aliases: []}).aliases.includes(n))", r0[h.index('health_facility_name')])
    check('overall score with the national indicators, without the removed ones (%s)' % pooled, f0 and abs(f0['overall'] - pooled) < 0.051, f0 and f0['overall'])
    check('facility outside the official list: asks which one, district left open',
          await pg.locator('#db-add-msg select').count() == 1 and await pg.evaluate("window.WF.DATA.facility_scores.find(r => r.facility === 'Dispensaire Sainte Anne').district") == '\u2014')
    await pg.locator('#db-add-file').set_input_files(k26); await pg.wait_for_timeout(3000)
    n2 = await pg.evaluate("window.WF.DATA.facility_scores.length")
    check('same export added twice: nothing added (facilities known by another name included)', n2 == n, n2)
    await pg.locator('#db-add-file').set_input_files(k27); await pg.wait_for_timeout(3000)
    r2 = await pg.evaluate("window.WF.DATA.facility_scores.filter(r => r.round === 2).length")
    check('Selvania 2027 follow-up: 8 second rounds', r2 == 8, r2)
    for tab in ('national', 'district'):
        await pg.locator('#tab-' + tab).click(); await pg.wait_for_timeout(400)
        opened = [s for s in STEPS if await click_text(pg, s)]
        check('Selvania %s level: every view opens' % tab, len(opened) == len(STEPS), opened)
    await pg.locator('#tab-summary').click(); await pg.wait_for_timeout(600)
    check('Selvania facility level: summary drawn', await pg.evaluate("[...document.querySelectorAll('svg')].filter(x => x.getBoundingClientRect().width > 0).length") >= 2)
    w.report(); await pg.close()
    # the Selvania Analyser reads the same export with the same rules
    pg = await browser.new_page(); w = Watch(pg, 'Selvania analyser')
    await pg.goto('file://' + built['country_selvania_analyser']); await pg.wait_for_timeout(800)
    await pg.locator('#imp-file').set_input_files(k26); await pg.wait_for_timeout(3000)
    a = await pg.evaluate("({n: window.WF.DATA.facility_scores.length, w18: window.WF.DATA.indicator_scores.filter(r => r.indicator === 'W_18').length, w16: window.WF.DATA.indicator_scores.filter(r => r.indicator === 'W_16').length})")
    check('Selvania Analyser: national indicators read, removed ones left out', a['n'] == len(rows) - 1 and a['w18'] > 0 and a['w16'] == 0, a)
    o = await pg.evaluate("(n) => (window.WF.DATA.facility_scores.find(r => r.facility === n) || {}).overall", r0[h.index('health_facility_name')])
    check('Selvania Analyser: same overall score as the Dashboard', o is not None and abs(o - pooled) < 0.051, o)
    w.report(); await pg.close()

async def test_kobo_formats(browser, built, tmp):
    print('\n9. KoboToolbox export formats')
    import csv
    src = os.path.join(ROOT, 'countries', 'demoland', 'kobo_export_Demoland_new_assessments.csv')
    rows = list(csv.reader(open(src, encoding='utf-8'), delimiter=';'))
    labels = json.loads(open(os.path.join(ROOT, 'dashboard', 'js', 'page', '25_kobo_form_labels.js'), encoding='utf-8').read().split('const KOBO_FORM_LABELS = ', 1)[1].rstrip().rstrip(';'))
    lower = {k.lower(): k for k in labels}
    def write(name, table):
        path = os.path.join(tmp, name)
        with open(path, 'w', encoding='utf-8', newline='') as f: csv.writer(f, delimiter=';').writerows(table)
        return path
    # group names with "." as separator, as KoboToolbox can export them
    dots = [['grp_' + str(i // 20) + '.' + h for i, h in enumerate(rows[0])]] + rows[1:]
    # "Labels" export: question texts as headers, answer texts as values (Dutch where the form has it)
    def label_of(h):
        e = labels.get(lower.get(h.lower(), ''), None)
        return (e['l'][-1] if e and e['l'] else h), e
    lab = [[label_of(h)[0] for h in rows[0]]]
    for r in rows[1:]:
        out = []
        for h, v in zip(rows[0], r):
            e = label_of(h)[1]
            txt = next((k for k, val in (e or {}).get('c', {}).items() if val == v), None) if e else None
            out.append(txt if txt else v)
        lab.append(out)
    async def overall(path):
        pg = await browser.new_page(); await pg.goto('file://' + built['dashboard']); await pg.wait_for_timeout(600)
        await pg.locator('#db-add-file').set_input_files(path); await pg.wait_for_timeout(2500)
        o = await pg.evaluate("window.WF.DATA.facility_scores.map(r => [r.facility, r.overall])"); await pg.close(); return o
    base = await overall(src)
    check('Kobo export with field names: %d assessments read' % len(base), len(base) == len(rows) - 1, base)
    check('Kobo export with "." as group separator: same scores', await overall(write('kobo_dots.csv', dots)) == base)
    check('Kobo export with labels (Dutch question and answer texts): same scores', await overall(write('kobo_labels.csv', lab)) == base)

# ---------------------------------------------------------------------------------------------
async def main():
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        print('Playwright is not installed. Run:\n  pip install playwright\n  python3 -m playwright install chromium'); sys.exit(2)
    db = json.load(open(DB_FILE, encoding='utf-8'))
    with tempfile.TemporaryDirectory() as tmp:
        built = test_build(tmp)
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            ctx = await browser.new_context(accept_downloads=True, viewport={'width': 1400, 'height': 1100})
            await test_dashboard(ctx, built['dashboard'], db)
            await test_analyser(ctx, built['analyser'], db, tmp)
            await test_dashboard_add(ctx, built['dashboard'], db, tmp)
            await test_country_setup(ctx, built['dashboard'], db, tmp)
            await test_selvania(ctx, built, tmp)
            await test_kobo_formats(ctx, built, tmp)
            for k in [k for k in built if k.startswith('country_') and not k.endswith('_analyser')]:
                pg = await ctx.new_page(); w = Watch(pg, k.replace('_', ' ') + ' (empty start)')
                await pg.goto('file://' + built[k]); await pg.wait_for_timeout(800)
                n = await pg.evaluate('window.WF.DATA.facility_scores.length')
                if n: check(k.replace('_', ' ') + ': demonstration data built in, opens on the national view (%d assessments)' % n, await pg.locator('#n-avg').is_visible())
                else: check(k.replace('_', ' ') + ': opens empty on the database page', await pg.locator('#db-drop').is_visible())
                w.report(); await pg.close()
            await browser.close()
    failed = [r for r in results if not r[1]]
    print('\n%d checks, %d passed, %d failed' % (len(results), len(results) - len(failed), len(failed)))
    sys.exit(1 if failed else 0)

if __name__ == '__main__':
    asyncio.run(main())
