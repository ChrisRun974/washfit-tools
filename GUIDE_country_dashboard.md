# Creating the WASH FIT Dashboard of a country, step by step

This guide takes you from the generic tools to a working country version of the WASH FIT Analyser and the WASH FIT Dashboard. Each step uses **Selvania** as its example. Selvania is a fictional country whose files are in `countries/selvania/`, so you can repeat every step yourself before doing it for your country.

Selvania was chosen to show the differences a real country brings:

- three levels in the health system (Province, Health zone, Health area), with the Dashboard grouping facilities by health zone;
- a national form with 4 WASH FIT indicators removed, 1 asked under another name, and 3 national indicators added;
- names written differently in the field, and one facility that is not in the official list.

**Time needed:** about one working day once the official facility list is available. Most of that day is spent filling and checking the list.

**Who does what:**

| Role | Steps |
|---|---|
| WASH focal point of the Ministry of Health | 2, 3 (indicators), 7 |
| HMIS / planning unit (official facility list) | 2, 3 (facilities and levels) |
| Data manager | 4 to 9, then the routine of step 9 |
| A person comfortable with a terminal (may be the data manager) | 5 |

## Step 1. Get the package

The **Ready to deploy** package contains:

```
dist/                        the blank tools: WASH_FIT_Analyser.html, WASH_FIT_Dashboard.html
setup/country_setup_TEMPLATE.xlsx   the workbook that describes a country
countries/selvania/          the worked example (setup workbook, two KoboToolbox exports)
build.py                     makes the country version of both tools
GUIDE_country_dashboard.md   this guide
GUIDE_code.md                how the code is organised and how to change a view
tests/                       automated tests
```

The tools are single HTML files. They open in any web browser, work without internet and send no data anywhere.

## Step 2. Collect what you need from the country

Before filling anything, gather five things:

1. **The national WASH FIT form**, usually a KoboToolbox form (XLSForm), and **one real KoboToolbox export** of a few assessments, as a CSV or XLSX file.
2. **The official list of health facilities**, with a unique code for each. The best source is the HMIS: DHIS2 organisation units or the master facility list of the Ministry.
3. **The levels of the health system** below the national level, for example Province, District, Health area.
4. **The level the Ministry wants to see** between the national level and the facility.
5. **The currency** used for the costs of the improvement plans.

## Step 3. Fill the country setup workbook

Copy `setup/country_setup_TEMPLATE.xlsx` and name the copy `country_setup_<Country>.xlsx`. Do not rename its sheets or column headings. Open `countries/selvania/country_setup_Selvania.xlsx` next to it as a model.

### Sheet "1 Country"

| Setting | Selvania |
|---|---|
| Country | Selvania |
| Currency | USD |
| Levels (top down, separated by ;) | Province; Health zone; Health area |
| Level shown in the Dashboard (L2) | Health zone |

### Sheet "2 Health facilities"

Each row is one facility. Fill the columns as follows:

- **Facility code.** The HMIS or DHIS2 code. It must be unique and must not change, because assessments are stored under it.
- **Facility name.** The official name, which the Dashboard displays.
- **Other names (separated by ;).** Names that teams type in the field. In Selvania, "Hopital de Mbali" and "Mbali Hosp." are other names of Mbali District Hospital. You do not need to think of all of them now: step 7 adds them as they appear.
- **One column per level.** The column headings must be the level names of sheet 1, for example Province, Health zone, Health area. Give the unit each facility belongs to.
- **Type, managing organisation, latitude, longitude.** Optional, kept for later use (filters, maps).
- **Active (yes/no).** A closed or merged facility is marked "no" and does not count for coverage. Selvania lists 38 facilities, of which 37 are active.

### Sheet "3 Indicators"

The sheet lists the 100 indicators of WHO WASH FIT (2022). Compare it with the national form, one domain at a time:

| If the national form… | Then in sheet 3… | Selvania |
|---|---|---|
| does not ask an indicator | write **no** in "Used in this country" | W_16, S_12, EC_14, E_12 |
| asks it under another column name | write that name in "KoboToolbox column name" | W_2 is `water_taps_ok` |
| adds a national indicator | add a row at the end: a new code following the domain's series, the domain, the wording, "yes", and its KoboToolbox column name | W_18 (water quality tested by a laboratory), HCWM_21 (placenta pit), M_13 (WASH budget line) |

Write domains exactly as in column B: Water, Sanitation, Health care waste, Hand hygiene, Environmental cleaning, Energy and environment, Management and workforce. A new code continues the series of its domain: W_18 after W_17, S_14 after S_13, HCWM_21 after HCWM_20, H_6, EC_17, E_14, M_13.

Removed indicators are left out of the scores computed from KoboToolbox exports. Added indicators count in their domain score and in the overall score, and appear in the views like the others.

**Limitation:** the WHO WASH FIT Excel workbook has no row for an added indicator. When a facility works with the Excel workbook rather than KoboToolbox, its added indicators must be entered in the Analyser. The KoboToolbox export, the submission file and the database carry them.

## Step 4. Create the country folder

In `countries/`, create a folder with the country name in lower case, for example `countries/selvania/`, and put in it:

- **`settings.json`**: `{"country": "Selvania", "title": "Selvania"}`. The title is added to the page titles.
- **The setup workbook**: `country_setup_Selvania.xlsx`. Its name must start with `country_setup`.
- **Optionally, a banner with the country's logos**, at `dashboard/assets/banner.svg` and `analyser/assets/banner.svg` inside the country folder. They replace the generic banner.

## Step 5. Build the country version

This step needs Python 3, which is free (python.org), and one package. Run it once:

```
pip install openpyxl
```

Then, from the folder that contains `build.py`:

```
python3 build.py --country countries/selvania
```

The command reads the setup workbook and writes `dist/Selvania/WASH_FIT_Analyser_Selvania.html` and `dist/Selvania/WASH_FIT_Dashboard_Selvania.html`. The setup is built into both files: the indicators added and removed apply in the Analyser as well as in the Dashboard. Both start empty.

Repeat this step each time sheet 3 or the banner changes. A new facility list does not need a new build: it can be loaded in the Dashboard (step 9).

![Empty country Dashboard](docs/img/01_database_page_empty.png)

*The Selvania Dashboard just after the build: the setup is there (38 facilities, three levels, health zone shown), no assessment yet.*

## Step 6. Check the indicators with a real export

Open the country Dashboard. On the **Database** page, drop the KoboToolbox export on **Add assessments**. In Selvania, use `countries/selvania/kobo_export_Selvania_2026.csv`.

![Report after adding the KoboToolbox export](docs/img/02_kobo_import_report.png)

*The report after the import of the 2026 Selvania export.*

Read the report:

- **"Indicators found: 99 of the 99 used in this country".** Every indicator the country uses was found in the file. If some are listed as **not found**, the export uses another column name for them: write that name in sheet 3, rebuild (step 5) and try again.
- **"Not used in this country".** The indicators marked "no" in sheet 3.
- **"National indicators added … found and scored".** The rows added at the end of sheet 3.

## Step 7. Check the facilities

The same report says how many assessments were added. Each one was matched to the official list by code, official name or other name. When a name is not recognised, the Dashboard asks: **"Which facility of the official list is …?"**

- If it is a facility of the list under another name, choose it. The name is added to its other names, and the Dashboard remembers it in the database it saves.
- If it is not in the list at all, like the private "Dispensaire Sainte Anne" in Selvania, decide with the Ministry. Either add it to sheet 2 and load the workbook again on the Database page, or leave it outside the official list.

A second export of the same facilities, for example `kobo_export_Selvania_2027_followup.csv`, is added as a second round (Step 5 of WASH FIT, follow-up). An assessment already in the data (same facility, same date) is not added twice.

## Step 8. Check the views

Open the three levels and compare a few figures with the files.

![National view](docs/img/03_national_view.png)

*L3, national: average score, facilities assessed out of facilities listed, strongest and weakest domain, one card per health zone.*

![Health zone view](docs/img/04_health_zone_view.png)

*L2, health zone: the level chosen in sheet 1. The tab, the selector and the texts use its name.*

![Facility view](docs/img/05_facility_view.png)

*L1, facility: scores by domain, including the national indicators.*

To group facilities by another level, change "Level shown in the Dashboard (L2)" in sheet 1, for example to Province or Health area, and load the workbook again on the Database page.

## Step 9. Create the country database, then keep it up to date

On the Database page, click **Save the data shown as a database extract**. The file `washfit_database_<Country>_<date>.json` is the country database. It holds the assessments, risk scores, improvement plans and the setup. Keep it in a shared, backed-up folder, and keep each dated version.

The routine of the data manager is then:

1. Open the Dashboard and load the latest database extract.
2. Add the new files: KoboToolbox exports, WASH FIT Excel workbooks, or the submission files (.json) sent by facilities from the Analyser. Facilities' submission files carry their risk scores and improvement plans.
3. Check the report and the facility matches.
4. Save a new extract, with the date in its name.

When the facility list changes, drop the updated setup workbook on Add assessments. It replaces the setup kept in the database.

## Step 10. Give the Analyser to the facilities

Send `WASH_FIT_Analyser_<Country>.html` to the facility teams, or put it on a shared drive. A team then works through four stages:

1. Import its assessment: a KoboToolbox export or the WASH FIT Excel workbook.
2. Score the risks (Step 3) and choose and cost the improvement actions (Step 4).
3. Download the completed WASH FIT Excel workbook, its record.
4. Prepare the submission package for the data manager, which goes back to step 9.

The user guide (WASH_FIT_Analyser_Dashboard_User_guide) explains each screen.

## Step 11. Online use (optional)

The tools work as files. To give districts and partners a link instead of a file:

- Put the Dashboard file on a web server or an intranet page.
- When the national database can publish its extract at a fixed address (an API), write that address in `WF_DB_URL` (see GUIDE_code.md). The Dashboard then loads it at start-up.
- The same API is where a link with DHIS2 would be added: facility list in, selected indicators out.

## Checklist

| Done | Check |
|---|---|
| ☐ | Sheet 1: country, currency, levels, level shown |
| ☐ | Sheet 2: every active facility has a unique code and a unit at each level |
| ☐ | Sheet 3: indicators not used, other column names, national indicators added |
| ☐ | Country folder: `settings.json`, setup workbook, banner (optional) |
| ☐ | Build done, both files open |
| ☐ | Real KoboToolbox export: "found N of the N used", no indicator missing |
| ☐ | Every assessment matched to a facility, or the case decided with the Ministry |
| ☐ | Figures checked at the three levels |
| ☐ | First database extract saved in a backed-up folder |
| ☐ | Analyser sent to facilities, submission routine agreed with the data manager |

## Troubleshooting

- **"not found" indicators in the report.** The column name in the export differs from the code. Copy the column name from the export into sheet 3, column E, and rebuild.
- **A facility appears twice.** The second name was not recognised. Choose the facility when asked, or add the name to "Other names" in sheet 2.
- **A unit shows "—".** The facility is not in the official list, or its unit is empty in sheet 2.
- **Scores differ from a national report.** Check the indicators marked "no" and the national indicators added: both change the denominator of the score.
- **The setup workbook is not recognised.** Its sheet names must still contain "Country" and "Health facilities".
