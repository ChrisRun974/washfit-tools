# Guide to the code: changing a view

This guide is for anyone who wants to change what the WASH FIT Analyser or Dashboard shows: a colour, a text, a threshold, a card, a chart. It assumes basic knowledge of HTML and JavaScript, or an AI assistant to help. The overall architecture, data model and formulas are in `README.md`.

## The golden rule

Never edit the files in `dist/`. Edit the source, then rebuild and test:

```
python3 build.py                                  # generic tools
python3 build.py --country countries/<country>    # a country version
python3 tests/run_tests.py                        # 100+ checks; all must pass
```

The Analyser (`analyser/`) and the Dashboard (`dashboard/`) keep separate copies of the shared modules. A change to a shared module must be made in both folders. The tests check both.

## Where each view is drawn

The page is built from `template.html`. Each card is a `<div class="wf-card" id="card-…">` with an empty box inside, which a function fills. The page script is split into numbered files in `js/page/`, all part of one function, so the file order matters.

| Tab | What you see | Card ids (template.html) | Drawn by | File (Dashboard) |
|---|---|---|---|---|
| L1 Facility | headline figures, radar of domain scores, JMP levels, indicators by domain | `card-s-radar`, `card-s-jmp`, `card-s-ind` | `renderFacility()`, `renderDomainTabs()`, `radar()` | `07_render_step2_summary.js`, `05_charts.js` |
| L1 Facility | Step 3: ranked problems, risk profile by domain, severity × likelihood | `card-s-risk`, `card-s-riskdom`, `card-s-riskmx` | `renderRisk()`, `rkMatrix()` | `08_step3_risk_assessment.js` |
| L1 Facility | Step 4: improvement plan, budget by timeframe, resources and domain | `card-s-plan`, `card-s-planmx`, `card-s-plandom` | `renderPlan()` | `09_step4_improvement_plan.js` |
| L1 Facility | Step 5: progress between two assessments | `card-s-progress` | `renderProgress()` | `13_step5_progress.js` |
| L2 and L3 | Step 2: unit overview, heatmap, ranking, JMP ladder | `card-d-…`, `card-n-…` | `renderDistrict()`, `renderNational()`, `heat()`, `dotplot()` | `19_dashboard_jmp_view.js`, `05_charts.js` |
| L2 and L3 | headline tiles: average and coverage; strongest and weakest domain | `n-avg`, `n-f`…, `d-…` | `renderNational()` and `renderDistrict()`; `dsHeadline()` | `19_dashboard_jmp_view.js`; `18_dashboard_headline_kpis.js` |
| L2 and L3 | Steps 3 to 5: risks, plans and budgets, funding scenario, follow-up | built by the code | `renderSteps()` | `15_dashboard_steps3_5_aggregated.js` |
| Database | current data, loading, adding assessments, country setup | `db-info`, `db-add-…` | `dbInfo()`, `dbAddFiles()`, `setupApply()` | `16_dashboard_database_source.js`, `17_dashboard_country_setup.js` |

`render()` in `07_render_step2_summary.js` decides what to draw for the open tab. It runs again whenever the data or a setting changes (`dash.setParams()`, `WF.invalidate()`).

The figures shown are computed from the data by `dash.calc()` tables in `js/02_calculations.js`: latest assessment per facility, district and national averages, and JMP shares. A view reads them with `rows('district_rollup')` or `dash.data('national')`.

## Recipes

### Change a colour

All colours are CSS variables in `css/01_theme.css`. The score bands are `--sc0` (red), `--sc1` (amber) and `--sc2` (green). The JMP ladder uses `--jmp-none` to `--jmp-safe`. Change the value there; every view follows.

### Change the score bands (red below 33, green from 66)

The thresholds are in `scBand` in `js/page/03_helpers.js`. Change the numbers, then check the legends: the texts saying "<33%" and "≥66%" are in `js/page/02_translations_en_nl.js` (search for `33`).

### Change the risk thresholds

Change `RK_HIGH` and `RK_MED` in `js/page/08_step3_risk_assessment.js`, in both tools. Then change `RK_HIGH, RK_MED` at the top of `tests/run_tests.py`, because the tests recompute the risk levels themselves.

### Change a title or an explanation under a card

Every text is in `js/page/02_translations_en_nl.js`, under `en:` and `nl:`, and in `T.es` (Spanish) and `T.fr` (French) at the end of the file. The card heading keys are in `template.html`. For example, `data-i18n="c_nheat"` is the heading of the national heatmap, and `c_nheat_s` is the line under it. Change the text for both languages.

### Add a language

Copy the whole `en: { … }` block in `02_translations_en_nl.js`, name it with the language code (for example `fr`), and translate the values. Then accept the code in `lang()` in `03_helpers.js` and add a button next to EN and NL in `template.html`. Keys added later in other files with `Object.assign(T.en, …)` need a matching `Object.assign(T.fr, …)`.

### Hide a card

Add `hidden` to the card's `<div class="wf-card" …>` in `template.html`. Nothing else is needed: the function that fills it still runs, but the card is not shown.

### Add a headline tile

The tiles of L2 and L3 are filled by `renderDistrict()` and `renderNational()` in `19_dashboard_jmp_view.js`, which handle average and coverage, and by `dsHeadline()` in `18_dashboard_headline_kpis.js`, which handles the strongest and weakest domain. They read the table `district_rollup` (one row per unit) or `national`. To add a tile:

1. Add an empty tile to the row of tiles in `template.html`, with the same classes as its neighbours.
2. In `renderNational()` (or `renderDistrict()`), read the value from the row, format it with `pct()` or `num()`, and write it into the tile.
3. Add its label to both languages in `02_translations_en_nl.js`.

### Add a chart to a card

Charts are SVG drawn with D3 (version 7). The simplest model is `heat()` or `dotplot()` in `05_charts.js`. A chart function receives the container element and the rows. It empties the container (`box.replaceChildren()`), creates an `svg` with `d3.select(box).append('svg')`, and draws. Call your function from the view's render function: `renderNational()` for L3, `renderDistrict()` for L2, `renderFacility()` for L1. Give the card an explanation line, as every card has one.

### Add a calculated figure

Add a `dash.calc('my_table', { title, description, inputs: ['facility_scores'], fn: (rows) => … })` in `js/02_calculations.js`. Write the title and description in plain words: they document the method. The result is computed once and cached; read it with `rows('my_table')`.

### Use the national indicators added by a country

Added indicators (country setup, sheet 3) are added to `WF.CODES`, `WF.CDOM` and `IND_LABELS` at start-up by `applyIndicatorSetup()` in `04_country_indicators.js`. Views that loop over `WF.CODES` or read `IND_LABELS` show them without any change. Avoid writing lists of indicator codes by hand in a view.

## Network and privacy, when changing the code

The tools must keep working offline and keep the data on the computer. Do not load libraries or fonts from the internet: put them in `lib/` and include them in `template.html` with a FILE placeholder. Do not send data with `fetch()`. The only network hook is `WF_DB_URL` in `16_dashboard_database_source.js`, which reads a database extract. The tests fail if any request leaves the computer.

## Working with an AI assistant

Give the assistant `README.md`, this guide, and only the source files concerned. Do not give it the built HTML, which is mostly libraries. Ask it to change the source files, rebuild and run the tests, and accept the change only when every test passes. For example: "Read README.md and GUIDE_code.md. In the Dashboard, add a tile on the national view with the number of facilities that have a validated improvement plan. Change both languages, rebuild, run the tests."
