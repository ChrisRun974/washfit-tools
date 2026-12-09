"""Create a country setup workbook (Excel) for the WASH FIT Dashboard.

Usage:
    python3 tools/make_country_setup.py                         # blank template -> setup/country_setup_TEMPLATE.xlsx
    python3 tools/make_country_setup.py spec.json out.xlsx      # pre-filled workbook from a JSON description

spec.json: {"country": "...", "currency": "USD", "levels": ["District", "Health area"], "shown": "District",
            "facilities": [{"code": "...", "name": "...", "other_names": "...", "units": {"District": "...", ...},
                            "type": "...", "organisation": "...", "active": "yes"}]}
The workbook has four sheets: Instructions, 1 Country, 2 Health facilities, 3 Indicators.
The Dashboard reads sheets 1 to 3 (see README, "Country setup")."""
import json, os, re, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOM = {'water': 'Water', 'san': 'Sanitation', 'hcw': 'Health care waste', 'hh': 'Hand hygiene',
       'ec': 'Environmental cleaning', 'en': 'Energy and environment', 'mg': 'Management and workforce'}
HEAD = Font(bold=True, color='FFFFFF'); FILL = PatternFill('solid', fgColor='1B225D'); WRAP = Alignment(wrap_text=True, vertical='top')

def indicators():
    t = open(os.path.join(ROOT, 'analyser/js/page/01_constants_and_indicator_labels.js'), encoding='utf-8').read()
    labels = json.loads(re.search(r'const IND_LABELS = (\{.*?\});', t, re.S).group(1))
    s = open(os.path.join(ROOT, 'analyser/js/01_state.js'), encoding='utf-8').read()
    codes = json.loads(re.search(r'W\.CODES = (\[.*?\]);', s).group(1))
    return [(c, DOM[labels[c]['d']], labels[c]['l']) for c in codes]

def header(ws, cols, widths):
    ws.append(cols)
    for i, c in enumerate(ws[1]):
        c.font, c.fill, c.alignment = HEAD, FILL, WRAP
        ws.column_dimensions[c.column_letter].width = widths[i] if i < len(widths) else 18
    ws.freeze_panes = 'A2'

def build(spec, out):
    levels = spec.get('levels') or ['Region', 'District', 'Health area']
    wb = Workbook()
    ws = wb.active; ws.title = 'Instructions'
    for line in [
        'WASH FIT country setup',
        '',
        'This workbook describes the country for the WASH FIT Dashboard. Fill it once, then load it on the',
        'Dashboard\'s Database page ("Add assessments", drop this file). The Dashboard keeps it in the database',
        'extract that you save, so it only has to be loaded again when it changes.',
        '',
        'Sheet 1 Country: country name, currency, the levels of the health system from the top down, and the',
        '   level shown in the Dashboard between the national level and the facilities (tab L2).',
        'Sheet 2 Health facilities: the official list of health facilities, one row per facility, with a',
        '   unique code, the official name, other names used in the field (separated by ;), and the unit it',
        '   belongs to at each level. Assessments are matched to this list by code, name or other name.',
        '   Coverage (facilities assessed out of facilities listed) is computed from the facilities marked active.',
        'Sheet 3 Indicators: the 100 WASH FIT indicators (WHO 2022). Mark the indicators the country does not use',
        '   with "no", and give the KoboToolbox column name when the country form uses a different one.',
        '   To add a national indicator, add a row at the end: a new code in the series of its domain (for example',
        '   W_18 after W_17, HCWM_21 after HCWM_20), the domain as written in column B, the wording, and its column',
        '   name in KoboToolbox. Domains: Water, Sanitation, Health care waste, Hand hygiene, Environmental cleaning,',
        '   Energy and environment, Management and workforce.',
        '',
        'Do not rename the sheets or the column headings.']:
        ws.append([line])
    ws['A1'].font = Font(bold=True, size=14); ws.column_dimensions['A'].width = 110

    ws = wb.create_sheet('1 Country'); header(ws, ['Setting', 'Value', 'Explanation'], [34, 40, 80])
    for row in [('Country', spec.get('country', ''), 'Name shown in the Dashboard and written in the database extract.'),
                ('Currency', spec.get('currency', 'USD'), 'Currency of the costs in the improvement plans (for example USD, EUR, SRD).'),
                ('Levels (top down, separated by ;)', '; '.join(levels), 'Levels of the health system below the national level, for example Region; District; Health area.'),
                ('Level shown in the Dashboard (L2)', spec.get('shown', levels[0]), 'One of the levels above: the Dashboard groups facilities by this level.')]:
        ws.append(list(row))
    for r in ws.iter_rows(min_row=2):
        for c in r: c.alignment = WRAP

    ws = wb.create_sheet('2 Health facilities')
    cols = ['Facility code', 'Facility name', 'Other names (separated by ;)'] + levels + ['Type', 'Managing organisation', 'Latitude', 'Longitude', 'Active (yes/no)']
    header(ws, cols, [16, 34, 34] + [22] * len(levels) + [18, 24, 11, 11, 12])
    for f in spec.get('facilities', []):
        ws.append([f.get('code', ''), f.get('name', ''), f.get('other_names', '')] + [f.get('units', {}).get(l, '') for l in levels]
                  + [f.get('type', ''), f.get('organisation', ''), f.get('lat', ''), f.get('lon', ''), f.get('active', 'yes')])
    dv = DataValidation(type='list', formula1='"yes,no"', allow_blank=True); ws.add_data_validation(dv)
    dv.add('%s2:%s2000' % ((ws.cell(1, len(cols)).column_letter,) * 2))

    ws = wb.create_sheet('3 Indicators')
    header(ws, ['Code', 'Domain', 'Indicator', 'Used in this country (yes/no)', 'KoboToolbox column name, if different', 'Notes'], [10, 24, 90, 14, 30, 40])
    used = spec.get('indicators', {})
    for c, d, l in indicators():
        u = used.get(c, {})
        ws.append([c, d, l, u.get('used', 'yes'), u.get('kobo', ''), u.get('notes', '')])
    # indicators added by the country: a new code in the domain's series (for example W_18), domain, wording
    for a in spec.get('added', []):
        ws.append([a['code'], a['domain'], a['label'], 'yes', a.get('kobo', ''), a.get('notes', 'Added by the country')])
        for c in ws[ws.max_row]: c.font = Font(color='1F4E79', bold=c.column == 1)
    for r in ws.iter_rows(min_row=2):
        r[2].alignment = WRAP
    dv = DataValidation(type='list', formula1='"yes,no"', allow_blank=False); ws.add_data_validation(dv); dv.add('D2:D200')
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    wb.save(out); print('written', out)

if __name__ == '__main__':
    if len(sys.argv) == 3:
        build(json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2])
    else:
        build({'country': '', 'levels': ['Region', 'District', 'Health area'], 'shown': 'District'}, os.path.join(ROOT, 'setup', 'country_setup_TEMPLATE.xlsx'))
