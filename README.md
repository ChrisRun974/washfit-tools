# WASH FIT Analyser and WASH FIT Dashboard: source code

Two offline web tools for WHO/UNICEF WASH FIT (Water and Sanitation for Health Facility Improvement Tool), developed for UNICEF LACRO in 2026.

- **WASH FIT Analyser** is used by one health care facility. It imports an assessment (KoboToolbox CSV export or the WHO WASH FIT Excel), shows the Step 2 results, lets the team score the risks (Step 3), choose and cost the improvement actions (Step 4) and compare two assessments (Step 5). It then exports the completed WASH FIT Excel and a submission package for the national data manager.
- **WASH FIT Dashboard** is used at district and national level. It reads a database extract containing validated assessments only. It shows scores, risks, plans and budgets, follow-up and JMP service levels by facility, by district and nationally. It also includes an external funding scenario. On its Database page, the data manager can also add checked assessments to the data shown and save a new extract. The assessments can come from a KoboToolbox export (one or many facilities), a WASH FIT Excel workbook or a facility's submission file.

Each tool is **one self-contained HTML file**: HTML, CSS, JavaScript, the D3 charting library and the JSZip library, all inside the file. It opens in any web browser, works without internet, needs no installation or licence, and sends no data anywhere (see "Network and privacy").

This folder holds the readable source those HTML files are built from. Use it to understand, adapt or extend the tools.

## Start here

| You want to… | Read |
|---|---|
| use the blank tools as they are | open `dist/WASH_FIT_Dashboard.html` and `dist/WASH_FIT_Analyser.html`; user guide: WASH_FIT_Analyser_Dashboard_User_guide |
| create the Dashboard of your country | `GUIDE_country_dashboard.md`: step by step, with the fictional country Selvania |
| change a view, a colour, a text or a chart | `GUIDE_code.md` |
| understand the architecture, data and formulas | this README |

## Folder contents

```
README.md                    this file
GUIDE_country_dashboard.md   step-by-step guide: creating the Dashboard of a country
GUIDE_code.md                guide to the code: where each view is drawn, how to change it
build.py                     builds the tools: generic, or adapted to a country (--country)
analyser/                    source of the WASH FIT Analyser
dashboard/                   source of the WASH FIT Dashboard
setup/                       country setup workbook template (Excel)
countries/selvania/          FICTIONAL country of the guide: 3 levels, indicators removed and added, 2 KoboToolbox exports
countries/demoland/          FICTIONAL demonstration: the Dashboard opens with a full dataset (Steps 2 to 5)
tools/                       make_country_setup.py: writes a setup workbook, blank or from a list
tests/run_tests.py           automated tests (see "Testing")
docs/img/                    screenshots used in the guides
dist/                        the blank tools, ready to open, and dist/<Country>/ for country builds
demo/                        FICTIONAL demonstration files (Demoland)
  washfit_database_Demoland_DEMO.json         load it in the Dashboard (Database page)
  WASHFIT_Health_centre_01_2026-10-26_EN.xlsx open it in the Analyser (round 1)
  WASHFIT_Health_centre_01_2027-07-08_EN.xlsx round 2 of the same facility: use both with "Compare two assessments"
  WASHFIT_Health_centre_07_2027-06-05_EN.xlsx another facility
```

The demonstration data were derived from a real dataset and then fully altered. The country, districts, facility names and areas are invented. About 12% of the indicator scores, plus the risk ratings, costs and dates, were changed, and all free-text observations were removed. They describe no real facility.

## Building

```
python3 build.py                     # builds both tools into dist/
python3 build.py analyser out.html   # builds one tool
python3 build.py --country countries/selvania   # builds both tools adapted to a country, into dist/Selvania/
```

Inside each tool folder, `template.html` is the page skeleton. `build.py` replaces three kinds of placeholders, written between double curly braces:

- `FILE:path` inserts a file as text (CSS, scripts, embedded data).
- `JOIN:a,b,c` inserts several files joined by a newline. This is how the page script is built from `js/page/`.
- `BASE64:path` inserts a binary file in base64: the banner image and the two WASH FIT Excel templates.

Always edit the source, rebuild, then run the tests. The built HTML is too large to edit by hand (about 1 MB, mostly the libraries and the Excel template).

## How the code is organised

Both tools have the same layout. The Dashboard was derived from the Analyser, so most files are identical or nearly identical. The Dashboard adds modules 15 to 19 (aggregated steps, database, country setup, headline figures, JMP view) and is read-only (`window.WF_RO = true`).

| Path | Role |
|---|---|
| `template.html` | Page structure: tabs, panels, dialogs. The visible texts are filled in from the translations. |
| `css/01_theme.css` | Colours, fonts and spacing as CSS variables. Restyle here. |
| `css/02_app.css` | Layout and component styles. |
| `lib/` | Third-party libraries, unmodified: D3 v7.9.0 (ISC licence) and JSZip v3.10.1 (MIT licence). |
| `data/embedded_data.json` | Data built into the page. Empty here, apart from the wording of the indicator gaps. |
| `assets/` | Banner image and the official WHO WASH FIT Excel template, used for export. The Dutch export uses the same file and renames the tabs. The Spanish export also renames the tabs and replaces the fixed texts with those of the official WHO WASH FIT Spanish workbook (`ES_XL_TABS`, `ES_XL_TEXT` in the Excel template maps). |
| `js/01_state.js` | `window.WF` holds the data and the country setting. `window.dash` is a small state manager: `params()`, `setParams()`, `data(id)` and subscriptions that redraw the views. |
| `js/02_calculations.js` | Derived tables (`dash.calc`): latest round per facility, indicator counts, trends, district and national aggregates. |
| `js/page/NN_*.js` | The page script, split by topic. **The files form one single JavaScript function**, joined in numerical order by `build.py`. A name defined in one part is visible in the following parts. Do not reorder or rename the numbers. |
| `js/09_facility_modal.js` | Dialog asking for the facility name or date when an imported file lacks them. |

Each source file starts with a header that explains what it does, its main functions and what to change when adapting it.

Main flow: the data are loaded (from the embedded JSON, an imported file or a database extract) into `WF.DATA`. Then `dash.setParams()` or `WF.invalidate()` triggers `render()` (module 07) and the step views (modules 08, 09, 13 and, in the Dashboard, 15 to 19). The views read the data through `dash.data(id)` and draw with the chart functions of module 05.

## Data model

A Dashboard database extract is a JSON file with `"schema": "washfit-database/1"`, `country`, `extracted` (date), `currency` and the following tables. One facility can have several rounds (assessments).

| Table | One row per | Main fields |
|---|---|---|
| `facility_scores` | facility and round | `facility_id`, `facility`, `district`, `country`, `round`, `date`, `kind` (`assessed`), domain scores `water san hcw hh ec en mg` (0–100), `overall`, JMP levels `jmp_water` … `jmp_ec` (`none`, `lim`, `basic`, `adv`), counts `<domain>_full / _partial / _notmeet / _total` |
| `indicator_scores` | indicator, facility and round | `indicator` (WASH FIT code, for example `W_1a`), `domain`, `score` (0 not met, 1 partly met, 2 met, null not applicable) |
| `risk_scores` | problem (indicator scored 0 or 1) | `severity` (0–10), `likelihood` (0–10), `climate`, `problem_*`, `consequence_*`, `lik_note_*` (texts in `_en` and `_nl`) |
| `improvement_plan` | proposed action | `action_*`, `horizon` (`st` short term, `mt` medium term), `funding` (`loc` own means, `ext` external), `budget`, `target` (month), `responsible_*`, `status`, `spent`, `why_*`, `selected` (kept in the plan by the facility manager) |
| `facility_totals` | district | number of facilities known per `"Country|District"` and `_national`, used for coverage (facilities assessed out of facilities known) |

## Calculations

- **WASH FIT score** of a domain = sum of indicator scores ÷ (2 × number of indicators answered) × 100, rounded. Indicators marked not applicable are left out. The **overall score** applies the same formula to all indicators together.
- **Risk score** = severity + likelihood (0–20). It is high from 15, medium from 7 to 14 and low up to 6. The thresholds `RK_HIGH` and `RK_MED` are defined once, in `js/page/08_step3_risk_assessment.js`.
- **Budget of the plan** = sum of the costs of the selected actions, broken down by timeframe, funding type, domain, facility and district.
- **External funding scenario** (Dashboard): for an amount entered by the user, only the actions that need external funding are funded, from the highest risk down, then the cheapest first, until the amount runs out. Actions with own means are expected to be carried out by the facilities.
- **Score colours**: red below 33, amber 33 to 65, green from 66.

## Network and privacy

- The tools load nothing from the internet. The libraries, images and Excel templates are inside the file.
- No data is sent anywhere. Imported files are read in the browser.
- The Analyser keeps the edits of Steps 3 and 4 and the selected actions in the browser's local storage, on the computer used, until the Excel file is downloaded.
- The submission button opens the user's own e-mail program (`mailto:`) with a pre-filled message. The user attaches and sends the files.
- The only network hook is `WF_DB_URL` in `dashboard/js/page/16_dashboard_database_source.js`. It is empty, so it is inactive. When a national database offers an export address (API), put it there and the Dashboard loads the data at start-up.
- D3 contains functions that can fetch files from the web (`d3.json`, `d3.csv`…). The tools never call them.

## Adapting the tools to another country or programme

| What | Where |
|---|---|
| Country, health system levels, official facility list, coverage | The country setup workbook (see GUIDE_country_dashboard.md), loaded in the Dashboard. No code change is needed. |
| Country name and banner of a country build | `countries/<country>/settings.json` and the files placed in that folder |
| Indicators not used, named differently, or added by the country | Sheet 3 of the country setup workbook; added indicators need no code change |
| Languages | `js/page/02_translations_en_nl.js` (English and Dutch; Spanish in `T.es` and French in `T.fr` at the end of the file, indicator wording in `IND_LABELS_ES` and `IND_LABELS_FR`). Copy the `en` block under a new language code, translate it, then allow the code in `lang()` (module 03) and add a button in `template.html`. |
| Risk thresholds | `RK_HIGH` and `RK_MED` in `js/page/08_step3_risk_assessment.js` |
| Currency | `CUR()` and `wfCfg` in `js/page/10_editing_steps3_4.js` |
| Colours, fonts | `css/01_theme.css` |
| Banner and logos | `assets/banner.svg` |
| WASH FIT Excel template | `assets/WASHFIT_template_EN.xlsx`, and the row maps in the `excel_template_maps` module |
| Kobo form | Column matching in the `import_kobo_csv` module |
| Online database | `WF_DB_URL` (see above). A two-way link with DHIS2 would be added at this point, through its API. |

## Working on the code with an AI assistant

Give the assistant this README and only the source files concerned, not the built HTML. The built file is mostly libraries and binary templates and is too long to read usefully. Ask for changes in the source files, then have it run `python3 build.py` and `python3 tests/run_tests.py`, and accept the change only when every test passes. A useful first prompt is: "Read README.md and the header of each file in dashboard/js/page/, then tell me which files to change to …".

## Testing

```
pip install playwright openpyxl        # once
python3 -m playwright install chromium # once
python3 tests/run_tests.py
```

The script rebuilds both tools and opens them in a headless browser with the demo data. It runs 123 checks and ends with `123 checks, 123 passed, 0 failed`, or names each failure. It covers:

- **Build:** both tools build, the build is reproducible, `dist/` is up to date, and nothing is loaded from the internet.
- **Dashboard:** it opens empty on the database page, loads the demo database, and opens every view at national, district and facility level.
- **Figures:** district and national averages for every domain, coverage, high, medium and low risk counts, plan counts, the share of own means and the external funding scenario. Each is recomputed in Python, independently of the tool, and compared with what the Dashboard computes and shows.
- **Analyser:** import of a WASH FIT Excel (scores, risk ratings, actions and selection match the database), export to the English, Dutch, Spanish and French workbooks followed by re-import with identical results, and the comparison of two assessments.
- **Country setup:** the Demoland setup workbook is loaded. The checks cover the official facility list, other names, coverage, Kobo columns renamed, unused indicators left out of the scores, unknown names linked to a facility, the setup kept in the extract, and another level shown. Each country folder builds and opens empty.
- **Country builds:** Selvania, the fictional country of the guide, is checked end to end. The checks cover three levels, indicators removed, renamed and added, two KoboToolbox exports, and the same scores in the Dashboard and the Analyser.
- **Adding assessments:** the data manager adds a KoboToolbox export and a submission file in the Dashboard. A known facility gets a new round, a new facility is asked for its district, nothing is added twice, and the new extract holds everything.
- **Languages:** no untranslated text in English, Dutch, Spanish or French.
- **Privacy:** no request leaves the computer during any of these steps.

When a rule changes on purpose (for example the risk thresholds), update the matching constant at the top of `tests/run_tests.py` too.

## Known limitations

- The Analyser and the Dashboard keep separate copies of the shared code. A change to a shared module (scores, risks, plan, Excel export) must be made in both folders. The tests cover both tools.
- The page script is one function split into files, so the file order matters.
- Some import and export functions are long and densely written.
- The Excel import and export follow the WHO WASH FIT 2022 template. Its "Steps 3-5" tab lists 97 of the 100 indicators. The export writes the 3 missing ones (S_12, HCWM_6, E_12) in extra rows below the table, so that no risk rating or action is lost. Another template version needs the row maps to be updated.

## Changes from the first pilot version (2026)

- No data inside the tools: the Analyser starts empty, and the Dashboard opens on the database page.
- Country setup: an Excel workbook describes the country's health system levels, the official facility list and the indicators used. The Dashboard reads it and keeps it in the database extract (see GUIDE_country_dashboard.md).
- Country builds: `build.py --country` makes a country version from the generic source, as done for Selvania and the Demoland demonstration. The country setup is built into both tools.
- National indicators: a country can add indicators in its setup workbook. They are read from KoboToolbox, scored in their domain and shown in the views, with no code change.
- The country is one setting (`WF.COUNTRY`). Texts, logo and map specific to the pilot country were removed.
- The risk thresholds are defined in one place.
- French (December 2026): interface in French (button FR) with a French banner; indicator wording adapted from the WHO WASH FIT French guide (2nd edition, Annex 2). French workbook export (button FR in the export window; tab names and fixed texts in `FR_XL_TABS`, `FR_XL_TEXT`, a working translation aligned on the WHO French guide wording) and import of WASH FIT workbooks in French.
- Spanish (December 2026): interface in Spanish (button ES), indicator wording from the official WHO WASH FIT Spanish workbook (2nd edition), Spanish workbook export, and import of WASH FIT workbooks in Spanish. The default currency is the one of the country setup. Import fixes: the totals row under each domain table was counted as an indicator when it equalled 0, 1 or 2; workbooks saved by other programs (relationship attributes in another order, absolute targets) were not read. Country builds accept an optional "tag" in settings.json to name the output folder. The Suriname note on facilities reached by boat was removed from the district view.
- Unused code from earlier prototypes was removed: about 20 functions and constants, 2 calculations, 110 to 120 unused interface texts in each language, and an unused copy of the Excel template. The views are pixel-identical before and after, and the tests pass.
- The Dashboard's Database page can add assessments from a KoboToolbox export, a WASH FIT Excel workbook or a submission file. A facility already in the data gets a new round; a new facility is asked for its district.
- The Kobo import now computes the overall score the same way as the Excel import: all indicator points ÷ (2 × indicators answered) × 100. It used to take the mean of the domain scores.
- Facility names are matched on the exact name first, then on a looser match.
- Two Excel defects found by the tests were corrected. First, the "Steps 3-5" export skipped four indicators (S_8, S_12, HCWM_6, E_12), so their risk ratings and actions were lost. Second, a workbook exported in Dutch could not be imported again.

## Licence

Developed by Christophe Valingot for the UNICEF Latin America and Caribbean Regional Office (LACRO), 2026.

Copyright (c) 2026 UNICEF

- **Code:** MIT licence (`LICENSE`).
- **Documentation, setup template and demonstration data:** Creative Commons Attribution 4.0 (`LICENSE-docs.md`).

Third-party libraries keep their own licences: D3 (ISC) and JSZip (MIT). Their notices are at the top of the files in `lib/`. The WHO WASH FIT Excel template keeps its own terms of use.
