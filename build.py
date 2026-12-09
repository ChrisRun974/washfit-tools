"""Assemble a single, self-contained HTML file from a tool's source folder.

Usage:
  python3 build.py                                  build both generic tools into dist/
  python3 build.py analyser out.html                build one tool
  python3 build.py --country countries/selvania     build both tools adapted to a country into dist/<country>/

Placeholders in template.html (between double curly braces):
  FILE:path      inserts the file as text
  JOIN:a,b,c     inserts several files joined by a newline (the page script, split by topic)
  BASE64:path    inserts the file encoded in base64 (banner image, Excel template)

A country folder holds settings.json ({"country": "...", "title": "..."}), its country setup workbook
(country_setup_*.xlsx, built into both tools; reading it needs the openpyxl package), optionally a database
extract (database_*.json) built into the Dashboard so that it opens with data (demonstration), and, optionally,
files that replace the generic ones, at the same path: for example countries/selvania/dashboard/assets/banner.svg."""
import re, sys, os, base64, json

CODE_RE = re.compile(r'^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$')
def read_setup(xlsx):
    """Country setup workbook -> the setup object used by the tools (same rules as the Dashboard)."""
    try:
        from openpyxl import load_workbook
    except ImportError:
        sys.exit('Reading the country setup needs openpyxl: pip install openpyxl')
    wb = load_workbook(xlsx, data_only=True)
    sheet = lambda rx: next((wb[n] for n in wb.sheetnames if re.search(rx, n, re.I)), None)
    rows = lambda ws: [[('' if v is None else str(v).strip()) for v in r] for r in ws.iter_rows(values_only=True)] if ws else []
    C = {r[0].lower(): (r[1] if len(r) > 1 else '') for r in rows(sheet(r'country'))[1:] if r and r[0]}
    val = lambda rx: next((v for k, v in C.items() if re.search(rx, k)), '')
    levels = [x.strip() for x in re.split(r'[;,]', val(r'^levels')) if x.strip()]
    F = rows(sheet(r'health\s*facilit')); h = F[0] if F else []
    col = lambda rx: next((i for i, x in enumerate(h) if re.search(rx, x, re.I)), -1)
    ic = {k: col(rx) for k, rx in dict(code='code', name='^facility name|^name', other='other name', type='^type', org='organi[sz]ation', lat='^lat', lon='^lon', active='^active').items()}
    g = lambda r, k: r[ic[k]] if ic[k] >= 0 and ic[k] < len(r) else ''
    num = lambda v: float(v) if re.match(r'^-?\d+(\.\d+)?$', v or '') else None
    facilities = [dict(code=g(r, 'code') or g(r, 'name'), name=g(r, 'name') or g(r, 'code'),
                       aliases=[a.strip() for a in g(r, 'other').split(';') if a.strip()],
                       units={l: (r[h.index(l)] if l in h and h.index(l) < len(r) else '') for l in levels},
                       type=g(r, 'type'), organisation=g(r, 'org'), lat=num(g(r, 'lat')), lon=num(g(r, 'lon')),
                       active=not re.match(r'^(no|non|nee|0|false)$', g(r, 'active'), re.I))
                  for r in F[1:] if r and (g(r, 'code') or g(r, 'name'))]
    I = rows(sheet(r'indicator')); ih = I[0] if I else []
    ix = lambda rx: next((i for i, x in enumerate(ih) if re.search(rx, x, re.I)), -1)
    iu, ik, idm, il = ix('used'), ix('kobo'), ix('^domain'), ix('^indicator')
    gi = lambda r, i: r[i] if 0 <= i < len(r) else ''
    indicators = [dict(code=r[0], domain=gi(r, idm), label=gi(r, il), used=not re.match(r'^(no|non|nee|0|false)$', gi(r, iu) or 'yes', re.I),
                       kobo=gi(r, ik)) for r in I[1:] if r and CODE_RE.match(r[0] or '')]
    shown = val(r'level shown')
    return dict(schema='washfit-setup/1', country=val(r'^country'), currency=val(r'^currency'), levels=levels,
                shown=shown if shown in levels else (levels[0] if levels else 'District'), facilities=facilities, indicators=indicators)

def build(srcdir, out, overlay=None, settings=None, setup=None, database=None):
    def path(p):
        if overlay:
            q = os.path.join(overlay, p)
            if os.path.exists(q): return q
        return os.path.join(srcdir, p)
    rd = lambda p: open(path(p), encoding='utf-8', newline='').read()
    def sub(m):
        kind, arg = m.group(1), m.group(2)
        if kind == 'FILE': return expand(rd(arg))
        if kind == 'JOIN': return '\n'.join(expand(rd(p)) for p in arg.split(','))
        if kind == 'BASE64': return base64.b64encode(open(path(arg), 'rb').read()).decode()
    def expand(t): return re.sub(r'\{\{(FILE|JOIN|BASE64):([^}]+)\}\}', sub, t)
    html = expand(rd('template.html'))
    if setup or database:   # the country setup (and a demonstration database) go into the data built into the page
        setup = setup or (database or {}).get('setup')
        m = re.search(r'(<script type="application/json" id="wf-data">)(.*?)(</script>)', html, re.S)
        data = json.loads(m.group(2)); data['setup'] = setup
        if database:   # demonstration: the Dashboard opens with these data
            for k in ('facility_scores', 'indicator_scores', 'risk_scores', 'improvement_plan', 'facility_totals'):
                if k in database: data[k] = database[k]
            data['db_extracted'] = database.get('extracted', '')
        html = html[:m.start(2)] + json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + html[m.end(2):]
    if settings:   # country name and page title
        c = settings['country'].replace("'", "\\'")
        html = html.replace("W.COUNTRY = W.COUNTRY || 'Demoland';", "W.COUNTRY = W.COUNTRY || '%s';" % c)
        suffix = settings.get('title')
        if suffix:
            for name in ('WASH FIT Analyser', 'WASH FIT Dashboard'):
                html = html.replace("title: '%s'" % name, "title: '%s — %s'" % (name, suffix))
                html = html.replace('<title>%s</title>' % name, '<title>%s — %s</title>' % (name, suffix))
                html = html.replace('data-i18n="title">%s</h1>' % name, 'data-i18n="title">%s — %s</h1>' % (name, suffix))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    open(out, 'w', encoding='utf-8', newline='').write(html)
    print('built', out, '(%d characters)' % len(html))

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == '--country':
        cdir = os.path.join(here, args[1]) if not os.path.isabs(args[1]) else args[1]
        st = json.load(open(os.path.join(cdir, 'settings.json'), encoding='utf-8'))
        tag = re.sub(r'[^A-Za-z0-9]+', '_', st.get('tag') or st['country'])   # optional "tag": output name when two builds share a country
        xl = sorted(f for f in os.listdir(cdir) if f.lower().startswith('country_setup') and f.lower().endswith('.xlsx'))
        setup = read_setup(os.path.join(cdir, xl[0])) if xl else None
        if setup: print('country setup:', xl[0], '-', len(setup['facilities']), 'facilities,', len(setup['indicators']), 'indicators')
        dbf = sorted(f for f in os.listdir(cdir) if f.lower().startswith('database') and f.lower().endswith('.json'))
        database = json.load(open(os.path.join(cdir, dbf[0]), encoding='utf-8')) if dbf else None
        if database: print('database built into the Dashboard:', dbf[0], '-', len(database.get('facility_scores', [])), 'assessments')
        for tool, name in (('analyser', 'Analyser'), ('dashboard', 'Dashboard')):
            build(os.path.join(here, tool), os.path.join(here, 'dist', tag, 'WASH_FIT_%s_%s.html' % (name, tag)), os.path.join(cdir, tool), st, setup,
                  database if tool == 'dashboard' else None)
    elif len(args) == 2:
        build(os.path.join(here, args[0]), args[1])
    else:
        build(os.path.join(here, 'analyser'), os.path.join(here, 'dist', 'WASH_FIT_Analyser.html'))
        build(os.path.join(here, 'dashboard'), os.path.join(here, 'dist', 'WASH_FIT_Dashboard.html'))
