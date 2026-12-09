/*==============================================================================
 * PAGE SCRIPT: where each indicator sits in the WASH FIT Excel
 * EN_INDICATOR_MAP / NL_INDICATOR_MAP: for each sheet of the template, the row of every
 * indicator; DOMAIN_SUMMARY_ROWS: rows of the domain totals. The two templates themselves
 * is assets/WASHFIT_template_EN.xlsx: the Dutch export uses the same file and renames the tabs.
 * TO ADAPT: if a country uses a modified template, update the rows here.
 ==============================================================================*/
// === WASH FIT Excel export ===
// Summary row positions (SUM row, COUNT row, PCT row) per sheet file - same for EN and NL
const DOMAIN_SUMMARY_ROWS = {
  "xl/worksheets/sheet4.xml":  [22, 23, 24],  // 1 Water
  "xl/worksheets/sheet5.xml":  [19, 20, 21],  // 2 Sanitation
  "xl/worksheets/sheet6.xml":  [24, 25, 26],  // 3 Health care waste
  "xl/worksheets/sheet7.xml":  [ 9, 10, 11],  // 4 Hand hygiene
  "xl/worksheets/sheet8.xml":  [19, 20, 21],  // 5 Environmental cleaning
  "xl/worksheets/sheet9.xml":  [16, 17, 18],  // 6 Energy & environment
  "xl/worksheets/sheet10.xml": [15, 16, 17],  // 7 Management & workforce
};
const EN_INDICATOR_MAP = {"xl/worksheets/sheet4.xml": [[3, "W_1a"], [4, "W_1b"], [5, "W_2"], [6, "W_3a"], [7, "W_3b"], [8, "W_4"], [9, "W_5"], [10, "W_6"], [11, "W_7"], [12, "W_8"], [13, "W_9"], [14, "W_10"], [15, "W_11"], [16, "W_12"], [17, "W_13"], [18, "W_14"], [19, "W_15"], [20, "W_16"], [21, "W_17"]], "xl/worksheets/sheet5.xml": [[3, "S_1"], [4, "S_2"], [5, "S_3"], [6, "S_4"], [7, "S_5"], [8, "S_6"], [9, "S_7"], [10, "S_8"], [12, "S_9a"], [13, "S_9b"], [14, "S_10a"], [15, "S_10b"], [16, "S_11"], [17, "S_12"], [18, "S_13"]], "xl/worksheets/sheet6.xml": [[4, "HCWM_1"], [5, "HCWM_2"], [6, "HCWM_3"], [7, "HCWM_4"], [8, "HCWM_5"], [9, "HCWM_6"], [10, "HCWM_7"], [11, "HCWM_8"], [12, "HCWM_9"], [13, "HCWM_10"], [14, "HCWM_11"], [15, "HCWM_12"], [16, "HCWM_13"], [17, "HCWM_14"], [18, "HCWM_15"], [19, "HCWM_16"], [20, "HCWM_17"], [21, "HCWM_18"], [22, "HCWM_19"], [23, "HCWM_20"]], "xl/worksheets/sheet7.xml": [[3, "H_1"], [4, "H_2"], [6, "H_3"], [7, "H_4"], [8, "H_5"]], "xl/worksheets/sheet8.xml": [[3, "EC_1"], [4, "EC_2"], [5, "EC_3"], [6, "EC_4"], [7, "EC_5"], [8, "EC_6"], [9, "EC_7"], [10, "EC_8"], [11, "EC_9"], [12, "EC_10"], [13, "EC_11"], [14, "EC_12"], [15, "EC_13"], [16, "EC_14"], [17, "EC_15"], [18, "EC_16"]], "xl/worksheets/sheet9.xml": [[3, "E_1"], [4, "E_2"], [5, "E_3"], [6, "E_4"], [7, "E_5"], [8, "E_6"], [9, "E_7"], [10, "E_8"], [11, "E_9"], [12, "E_10"], [13, "E_11"], [14, "E_12"], [15, "E_13"]], "xl/worksheets/sheet10.xml": [[3, "M_1"], [4, "M_2"], [5, "M_3"], [6, "M_4"], [7, "M_5"], [8, "M_6"], [9, "M_7"], [10, "M_8"], [11, "M_9"], [12, "M_10"], [13, "M_11"], [14, "M_12"]]};

const NL_INDICATOR_MAP = {"xl/worksheets/sheet4.xml": [[3, "W_1a"], [4, "W_1b"], [5, "W_2"], [6, "W_3a"], [7, "W_3b"], [8, "W_4"], [9, "W_5"], [10, "W_6"], [11, "W_7"], [12, "W_8"], [13, "W_9"], [14, "W_10"], [15, "W_11"], [16, "W_12"], [17, "W_13"], [18, "W_14"], [19, "W_15"], [20, "W_16"], [21, "W_17"]], "xl/worksheets/sheet5.xml": [[3, "S_1"], [4, "S_2"], [5, "S_3"], [6, "S_4"], [7, "S_5"], [8, "S_6"], [9, "S_7"], [10, "S_8"], [12, "S_9a"], [13, "S_9b"], [14, "S_10a"], [15, "S_10b"], [16, "S_11"], [17, "S_12"], [18, "S_13"]], "xl/worksheets/sheet6.xml": [[4, "HCWM_1"], [5, "HCWM_2"], [6, "HCWM_3"], [7, "HCWM_4"], [8, "HCWM_5"], [9, "HCWM_6"], [10, "HCWM_7"], [11, "HCWM_8"], [12, "HCWM_9"], [13, "HCWM_10"], [14, "HCWM_11"], [15, "HCWM_12"], [16, "HCWM_13"], [17, "HCWM_14"], [18, "HCWM_15"], [19, "HCWM_16"], [20, "HCWM_17"], [21, "HCWM_18"], [22, "HCWM_19"], [23, "HCWM_20"]], "xl/worksheets/sheet7.xml": [[3, "H_1"], [4, "H_2"], [6, "H_3"], [7, "H_4"], [8, "H_5"]], "xl/worksheets/sheet8.xml": [[3, "EC_1"], [4, "EC_2"], [5, "EC_3"], [6, "EC_4"], [7, "EC_5"], [8, "EC_6"], [9, "EC_7"], [10, "EC_8"], [11, "EC_9"], [12, "EC_10"], [13, "EC_11"], [14, "EC_12"], [15, "EC_13"], [16, "EC_14"], [17, "EC_15"], [18, "EC_16"]], "xl/worksheets/sheet9.xml": [[3, "E_1"], [4, "E_2"], [5, "E_3"], [6, "E_4"], [7, "E_5"], [8, "E_6"], [9, "E_7"], [10, "E_8"], [11, "E_9"], [12, "E_10"], [13, "E_11"], [14, "E_12"], [15, "E_13"]], "xl/worksheets/sheet10.xml": [[3, "M_1"], [4, "M_2"], [5, "M_3"], [6, "M_4"], [7, "M_5"], [8, "M_6"], [9, "M_7"], [10, "M_8"], [11, "M_9"], [12, "M_10"], [13, "M_11"], [14, "M_12"]]};

const EN_WASHFIT_TEMPLATE = '{{BASE64:assets/WASHFIT_template_EN.xlsx}}';



// ═══════════════════════════════════════════════════════════════════════════
// WASH FIT Excel Export — dashboard adapter
// Adapts the structured JSON data (scoreMap) to the row format expected by
// exportKoboToWashFitExcel, then triggers the download.
// ═══════════════════════════════════════════════════════════════════════════
