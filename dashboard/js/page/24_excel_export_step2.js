/*==============================================================================
 * PAGE SCRIPT: export of the assessment into the WASH FIT Excel (last part)
 * exportWashFitExcelFromRow() writes the Step 2 indicator scores into a copy of the
 * official template, so a Kobo assessment ends up in the standard workbook. This part
 * also closes the page script function opened in part 01.
 ==============================================================================*/
function exportWashFitExcel(exportLang) {
  const { id } = facilityContext();
  if (!id) { alert('No facility selected.'); return; }

  // Find the facility name and latest round date
  const fs = rows('facility_scores');
  const mine = fs ? fs.filter((r) => r.facility_id === id).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];
  const assessed = mine.filter((r) => r.kind === 'assessed');
  const cur = assessed[assessed.length - 1];
  const facName = cur ? (cur.facility || id) : id;
  const facDate = cur ? (cur.date || '') : '';
  const facDistrict = cur ? (cur.district || '') : '';

  // Get all indicator scores for this facility (last round)
  const ind = rows('indicator_scores');
  if (!ind || !ind.length) { alert('No indicator data available for this facility.'); return; }

  const mineI = ind.filter((r) => r.facility_id === id);
  if (!mineI.length) { alert('No indicator data available for this facility.'); return; }

  const roundsAll = [...new Set(mineI.map((r) => r.round))].sort();
  const lastR = roundsAll[roundsAll.length - 1];
  const lastRound = mineI.filter((r) => r.round === lastR);

  // Build a Kobo-like row object: { code: score, code + '_Comments': comment }
  // exportKoboToWashFitExcel reads row[code] for score, row[commentKey] for comment
  const fakeRow = {
    // facility meta (used for filename + header cells)
    facility_name:  facName,
    district:       facDistrict,
    date_of_assessment: facDate,
  };

  lastRound.forEach((r) => {
    const code = r.indicator;
    // Score
    fakeRow[code] = r.score;
    // Comment — prefer the language being exported, fall back to other
    const comment = exportLang === 'nl'
      ? (r.comment_nl || r.comment_en || '')
      : (r.comment_en || r.comment_nl || '');
    if (comment) {
      // Handle commentOverride codes (W_2, H_1, E_2, M_2 have special Kobo field names)
      const override = {
        'W_2': 'water2_notes',
        'H_1': 'hygiene1a_notes',
        'E_2': 'power2_notes',
        'M_2': 'M_2_Comments_001',
      };
      const commentKey = override[code] || (code + '_Comments');
      fakeRow[commentKey] = comment;
    }
  });

  // The export function uses C.name, C.district, C.date internally for filename/header.
  // Map these to our fake row using the same keys it expects:
  // In v31 these were `C.name` etc from column-mapping constants.
  // Here we set them directly by the keys the function uses:
  fakeRow['facility_name']     = facName;
  fakeRow['district']          = facDistrict;
  fakeRow['date_of_assessment'] = facDate;

  // exportKoboToWashFitExcel reads row[C.name] etc, but C is from v31.
  // We patch the references: the function uses `row[C.name]` and `row[C.district]`
  // and `row[C.date]`. Our wrapper below substitutes these.
  const ctx0 = window.WF._expCtx && window.WF._expCtx.id === id ? window.WF._expCtx : { id, round: wfLatestRound(id), date: facDate };
  window.WF._expCtx = ctx0;
  exportWashFitExcelFromRow(fakeRow, facName, facDistrict, facDate, exportLang);
}

function exportWashFitExcelFromRow(row, facName, facDistrict, facDate, exportLang) {
  console.log('[WASHFIT] exportWashFitExcelFromRow', exportLang, facName);
  const isNL = exportLang === 'nl', isES = exportLang === 'es' || exportLang === 'fr';
  const XL_TABS = exportLang === 'fr' ? FR_XL_TABS : ES_XL_TABS, XL_TEXT = exportLang === 'fr' ? FR_XL_TEXT : ES_XL_TEXT, XL_NA = exportLang === 'fr' ? '"Non évalué"' : '"No evaluado"';
  window.WF._xlLang = exportLang;
  const templateB64  = EN_WASHFIT_TEMPLATE; // NL uses same EN template; tab names patched at export time
  const indicatorMap = isNL ? NL_INDICATOR_MAP    : EN_INDICATOR_MAP;

  const commentOverride = {
    'W_2': 'water2_notes',
    'H_1': 'hygiene1a_notes',
    'E_2': 'power2_notes',
    'M_2': 'M_2_Comments_001',
  };

  // Mutually exclusive indicator pairs: when indicator B is scored, write its score
  // to the row of indicator A (the merged-cell head) so Excel's merged cells stay intact.
  // Key = the "ghost" indicator, value = row number of the merge-head indicator.
  // Currently only W_1b/W_1a have a merged H cell; S_9a/b and S_10a/b have independent cells.
  const MERGED_H_REDIRECT = {
    'W_1b': 3  // W_1b (row 4) → write score/code to row 3 (W_1a is the merge head)
  };

  function xmlEsc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/\'/g, '&apos;');
  }

  function patchCachedFormulaValue(xml, rowNum, numVal, ns) {
    // Update the cached <v> in a formula cell so Excel/LibreOffice doesn't use stale zeros
    var hRef = 'r="H' + rowNum + '"';
    var hIdx = xml.indexOf(hRef);
    if (hIdx === -1) return xml;
    var vTag = '<' + ns + 'v>', vEndTag = '</' + ns + 'v>';
    var cellEnd = xml.indexOf('</' + ns + 'c>', hIdx);
    var vStart = xml.indexOf(vTag, hIdx);
    var vEnd   = xml.indexOf(vEndTag, vStart);
    if (vStart !== -1 && vEnd !== -1 && vStart < cellEnd) {
      xml = xml.substring(0, vStart + vTag.length) + numVal + xml.substring(vEnd);
    }
    return xml;
  }

  function patchSheet(xml, rows, useInlineStr, summaryRows) {
    // Detect namespace prefix (NL template uses x: prefix, EN uses none)
    var ns = xml.indexOf('<x:worksheet') !== -1 ? 'x:' : '';
    var cTag = '<' + ns + 'c ', cClose = '</' + ns + 'c>';
    var vTag = '<' + ns + 'v>', vClose = '</' + ns + 'v>';
    var isTag = '<' + ns + 'is><' + ns + 't>', isClose = '</' + ns + 't></' + ns + 'is>';

    var scoreSum = 0, scoreCount = 0;
    for (var ri = 0; ri < rows.length; ri++) {
      var rowNum = rows[ri][0];
      var code   = rows[ri][1];

      // For mutually-exclusive pairs with merged H cells: redirect the ghost row
      // to the merge-head row so the score lands in the correct (non-ghost) cell.
      var writeRowNum = (MERGED_H_REDIRECT && MERGED_H_REDIRECT[code] !== undefined)
        ? MERGED_H_REDIRECT[code] : rowNum;

      var scoreVal = row[code];
      if (writeRowNum !== rowNum && (scoreVal === undefined || scoreVal === null || scoreVal === '')) continue;
      if (scoreVal !== undefined && scoreVal !== null && scoreVal !== '') {
        var parsed = parseInt(scoreVal);
        if (!isNaN(parsed)) {
          scoreSum += parsed;
          scoreCount += 1;
          var hRef = 'r="H' + writeRowNum + '"';
          var hIdx = xml.indexOf(hRef);
          if (hIdx !== -1) {
            var cellStart = xml.lastIndexOf(cTag, hIdx);
            var scEnd = xml.indexOf('/>', hIdx);
            var fullEnd = xml.indexOf(cClose, hIdx);
            var isSelfClosing = scEnd !== -1 && (fullEnd === -1 || scEnd < fullEnd);
            if (isSelfClosing) {
              var cellStr = xml.substring(cellStart, scEnd + 2);
              var newCell = cellStr
                .replace(/\s+t="[^"]*"/, '')
                .replace('/>', ' t="n">' + vTag + parsed + vClose + cClose);
              xml = xml.substring(0, cellStart) + newCell + xml.substring(scEnd + 2);
            } else {
              var vStart = xml.indexOf(vTag, hIdx);
              var vEnd   = xml.indexOf(vClose, vStart);
              if (vStart !== -1 && vEnd !== -1 && vStart < fullEnd) {
                xml = xml.substring(0, vStart + vTag.length) + parsed + xml.substring(vEnd);
              } else {
                xml = xml.substring(0, fullEnd) + vTag + parsed + vClose + xml.substring(fullEnd);
              }
            }
          }
        }
      }

      // Also write indicator ID in col A so re-import can identify each row.
      // For redirected rows (e.g. W_1b → row 3), write the actual code (W_1b) to
      // the merge-head row's col A so re-import reads the correct indicator.
      var aRef = 'r="A' + writeRowNum + '"';
      var aIdx = xml.indexOf(aRef);
      var newACell = cTag + 'r="A' + writeRowNum + '" ' + (useInlineStr ? 't="inlineStr">' + isTag + xmlEsc(code) + isClose : 't="str">' + vTag + xmlEsc(code) + vClose) + cClose;
      if (aIdx !== -1) {
        // Replace existing cell
        var aCellStart = xml.lastIndexOf(cTag, aIdx);
        var aScEnd  = xml.indexOf('/>', aIdx);
        var aFullEnd = xml.indexOf(cClose, aIdx);
        var aSelfClosing = aScEnd !== -1 && (aFullEnd === -1 || aScEnd < aFullEnd);
        if (aSelfClosing) {
          xml = xml.substring(0, aCellStart) + newACell + xml.substring(aScEnd + 2);
        } else {
          xml = xml.substring(0, aCellStart) + newACell + xml.substring(aFullEnd + cClose.length);
        }
      } else {
        // Col A cell doesn't exist — insert before the H cell of this row
        var hRefForRow = 'r="H' + writeRowNum + '"';
        var hIdxForRow = xml.indexOf(hRefForRow);
        var rowStart = hIdxForRow !== -1 ? xml.lastIndexOf('<' + ns + 'row ', hIdxForRow) : -1;
        if (rowStart !== -1) {
          var firstCellIdx = xml.indexOf(cTag, rowStart);
          if (firstCellIdx !== -1 && firstCellIdx < hIdxForRow) {
            xml = xml.substring(0, firstCellIdx) + newACell + xml.substring(firstCellIdx);
          }
        }
      }

      var commentKey = commentOverride[code] || (code + '_Comments');
      var commentVal = (row[commentKey] || '').trim();
      // Always locate the J cell for this row — write the comment if present, or blank it
      // so the template's pre-existing J content (indicator IDs, guidance text, etc.) is
      // not mistakenly read back as a comment on re-import.
      var jRef = 'r="J' + writeRowNum + '"';
      var jIdx = xml.indexOf(jRef);
      if (jIdx !== -1) {
        var jCellStart = xml.lastIndexOf(cTag, jIdx);
        var jScEnd  = xml.indexOf('/>', jIdx);
        var jFullEnd = xml.indexOf(cClose, jIdx);
        var jSelfClosing = jScEnd !== -1 && (jFullEnd === -1 || jScEnd < jFullEnd);
        var jTagEnd = xml.indexOf('>', jCellStart);
        var jOpenTag = xml.substring(jCellStart, jTagEnd);
        var jAttrs = jOpenTag.replace(/^<[^:]*:?c\s*/, '').replace(/\s+t="[^"]*"/, '').replace(/\s*\/?$/, '');
        var newJCell;
        var hasComment = commentVal && commentVal.toLowerCase() !== 'n/a' && commentVal.toLowerCase() !== 'nvt';
        if (hasComment) {
          var esc = xmlEsc(commentVal);
          if (useInlineStr) {
            newJCell = cTag + jAttrs + ' t="inlineStr">' + isTag + esc + isClose + cClose;
          } else {
            newJCell = cTag + jAttrs + ' t="str">' + vTag + esc + vClose + cClose;
          }
        } else {
          // No comment: replace cell content with an empty self-closing cell to clear
          // any pre-existing template content (indicator IDs, guidance text, etc.)
          newJCell = cTag + jAttrs + '/>';
        }
        if (jSelfClosing) {
          xml = xml.substring(0, jCellStart) + newJCell + xml.substring(jScEnd + 2);
        } else {
          xml = xml.substring(0, jCellStart) + newJCell + xml.substring(jFullEnd + cClose.length);
        }
      }
    }
    // Update cached formula values so Excel/LibreOffice doesn't use stale zeros from the template
    if (summaryRows && summaryRows.length === 3) {
      var pct = scoreCount > 0 ? (scoreSum / (scoreCount * 2) * 100) : 0;
      xml = patchCachedFormulaValue(xml, summaryRows[0], scoreSum, ns);
      xml = patchCachedFormulaValue(xml, summaryRows[1], scoreCount, ns);
      xml = patchCachedFormulaValue(xml, summaryRows[2], pct, ns);
    }
    return xml;
  }

  function fallbackDownload(blob, fileName) {
    var reader = new FileReader();
    reader.onloadend = function() {
      var a = document.createElement('a');
      a.href = reader.result;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(function() { document.body.removeChild(a); }, 1000);
    };
    reader.readAsDataURL(blob);
  }

  if (!window.JSZip) { alert('JSZip not loaded — cannot export.'); return; }
  var JSZip = window.JSZip;

  JSZip.loadAsync(templateB64, {base64: true}).then(function(zip) {
    var patches = Object.entries(indicatorMap).map(function(entry) {
      var file = entry[0], sheetRows = entry[1];
      if (!zip.file(file)) { console.warn('[WASHFIT] Missing sheet in zip:', file); return Promise.resolve(); }
      return zip.file(file).async('string').then(function(xml) {
        zip.file(file, patchSheet(xml, sheetRows, isNL || isES, DOMAIN_SUMMARY_ROWS[file]));
      });
    });
    var s3 = zip.file('xl/worksheets/sheet3.xml');
    if (s3 && window.WF._expCtx) patches.push(s3.async('string').then(function(x) { zip.file('xl/worksheets/sheet3.xml', wfPatchSteps(x, indicatorMap, window.WF._expCtx)); }));
    Promise.all(patches).then(function() {
      // Remove calcChain so Excel/LibreOffice can't use stale formula ordering
      zip.remove('xl/calcChain.xml');
      // Force full recalculation on load (Excel respects this even when calcChain is absent)
      var wbFile = zip.file('xl/workbook.xml');
      if (wbFile) {
        wbFile.async('string').then(function(wbXml) {
          wbXml = wbXml.replace(/<(?:x:)?calcPr([^/]*)\/>/,
            function(m, attrs) {
              var tag = m.match(/^<([^: >]+:)?calcPr/)[0].replace('<','');
              if (attrs.indexOf('fullCalcOnLoad') === -1) {
                return '<' + tag + attrs + ' fullCalcOnLoad="1"/>';
              }
              return m.replace('fullCalcOnLoad="0"', 'fullCalcOnLoad="1"');
            });
          // Rename sheet tabs to NL if exporting NL
          if (isNL) {
            var NL_TAB_NAMES = {
              'Instructions':             'Instructies',
              'Summary Tables':           'Overzichtstabellen',
              'Steps 3-5':                'Stappen 3-5',
              '2 Sanitation':             '2 Sanitaire voorzieningen',
              '3 Health care waste':      '3 Afval uit de gezondheidszorg',
              '4 Hand hygiene':           '4 Handhygiëne',
              '5 Environmental cleaning': '5 Reiniging van de omgeving',
              '6 Energy &amp; environment':   '6 Energie en milieu',
              '7 Management &amp; workforce': '7 Management en personeel',
              'Record of changes':        'Wijzigingslogboek'
            };
            Object.keys(NL_TAB_NAMES).forEach(function(en) {
              var nl = NL_TAB_NAMES[en];
              wbXml = wbXml.split('name="' + en + '"').join('name="' + nl + '"');
            });
            // Also patch definedNames in workbook.xml (e.g. FilterDatabase refs 'Steps 3-5'!)
            wbXml = wbXml.split("'Steps 3-5'!").join("'Stappen 3-5'!");
            wbXml = wbXml.split("'Summary Tables'!").join("'Overzichtstabellen'!");
            wbXml = wbXml.split("'Instructions'!").join("'Instructies'!");
            wbXml = wbXml.split("'Record of changes'!").join("'Wijzigingslogboek'!");
          }
          // Spanish or French: rename the tabs, their references, and replace the fixed texts (shared strings)
          var esPromise = Promise.resolve();
          if (isES) {
            var xa = function (v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
            Object.keys(XL_TABS).forEach(function (en) {
              wbXml = wbXml.split('name="' + xa(en) + '"').join('name="' + xa(XL_TABS[en]) + '"');
              wbXml = wbXml.split("'" + xa(en) + "'!").join("'" + xa(XL_TABS[en]) + "'!");
            });
            var shf = []; for (var sj = 1; sj <= 11; sj++) shf.push('xl/worksheets/sheet' + sj + '.xml');
            var esJobs = shf.map(function (sheetFile) {
              var sf = zip.file(sheetFile); if (!sf) return Promise.resolve();
              return sf.async('string').then(function (sxml) {
                Object.keys(XL_TABS).forEach(function (en) { sxml = sxml.split("'" + xa(en) + "'!").join("'" + xa(XL_TABS[en]) + "'!"); });
                sxml = sxml.split('"Not assessed"').join(XL_NA);
                zip.file(sheetFile, sxml);
              });
            });
            var ssF = zip.file('xl/sharedStrings.xml');
            if (ssF) esJobs.push(ssF.async('string').then(function (ss) {
              ss = ss.replace(/<si>([\s\S]*?)<\/si>/g, function (whole, inner) {
                var parts = inner.match(/<t[^>]*>([^<]*)<\/t>/g); if (!parts) return whole;
                var txt = parts.map(function (x) { return x.replace(/<[^>]+>/g, ''); }).join('')
                  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\r\n/g, '\n');
                var es = XL_TEXT[txt]; if (es == null) return whole;
                return '<si><t xml:space="preserve">' + xa(es) + '</t></si>';
              });
              zip.file('xl/sharedStrings.xml', ss);
            }));
            esPromise = Promise.all(esJobs);
          }
          // Patch formula sheet references in all sheets that cross-reference other sheets
          var formulaPatchPromise = esPromise;
          if (isNL) {
            var NL_FORMULA_MAP = {
              "'Summary Tables'!":           "'Overzichtstabellen'!",
              "'Steps 3-5'!":                "'Stappen 3-5'!",
              "'Instructions'!":             "'Instructies'!",
              "'Record of changes'!":        "'Wijzigingslogboek'!",
              "'2 Sanitation'!":             "'2 Sanitaire voorzieningen'!",
              "'3 Health care waste'!":      "'3 Afval uit de gezondheidszorg'!",
              "'4 Hand hygiene'!":           "'4 Handhygiëne'!",
              "'5 Environmental cleaning'!": "'5 Reiniging van de omgeving'!",
              "'6 Energy &amp; environment'!":   "'6 Energie en milieu'!",
              "'7 Management &amp; workforce'!": "'7 Management en personeel'!"
            };
            // Patch ALL sheets (domain sheets reference 'Summary Tables'!, summary sheets reference domain sheets)
            var allSheets = [];
            for (var si = 1; si <= 11; si++) {
              allSheets.push('xl/worksheets/sheet' + si + '.xml');
            }
            var formulaPatches = allSheets.map(function(sheetFile) {
              var sf = zip.file(sheetFile);
              if (!sf) return Promise.resolve();
              return sf.async('string').then(function(sxml) {
                Object.keys(NL_FORMULA_MAP).forEach(function(en) {
                  sxml = sxml.split(en).join(NL_FORMULA_MAP[en]);
                });
                zip.file(sheetFile, sxml);
              });
            });
            formulaPatchPromise = Promise.all(formulaPatches);
          }
          formulaPatchPromise.then(function() {
            zip.file('xl/workbook.xml', wbXml);
            zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: {level: 6} })
              .then(function(bytes) {
                var safeName = facName.replace(/[^a-zA-Z0-9\-_]/g, '_').substring(0, 40);
                var fileName = 'WASHFIT_' + safeName + '_' + (facDate || 'assessment') + '_' + exportLang.toUpperCase() + '.xlsx';
                var mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                var blob = new Blob([bytes], {type: mime});
                fallbackDownload(blob, fileName); WF_DIRTY = false; var cx = window.WF._expCtx; window.WF._expCtx = null; if (cx && cx.onDone) cx.onDone(fileName, blob);
              })
              .catch(function(err) { alert('Export error (generateAsync): ' + err.message); });
          }).catch(function(err) { alert('Export error (formula patch): ' + err.message); });
        });
      } else {
        zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: {level: 6} })
          .then(function(bytes) {
            var safeName = facName.replace(/[^a-zA-Z0-9\-_]/g, '_').substring(0, 40);
            var fileName = 'WASHFIT_' + safeName + '_' + (facDate || 'assessment') + '_' + exportLang.toUpperCase() + '.xlsx';
            var mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            var blob = new Blob([bytes], {type: mime});
            fallbackDownload(blob, fileName); WF_DIRTY = false; var cx = window.WF._expCtx; window.WF._expCtx = null; if (cx && cx.onDone) cx.onDone(fileName, blob);
          })
          .catch(function(err) { alert('Export error (generateAsync): ' + err.message); });
      }
    }).catch(function(err) { alert('Export error (patches): ' + err.message); });
  }).catch(function(err) { alert('Export error (loadAsync): ' + err.message); });
}

// Show the export language picker modal
function showExportModal() {
  const modal = document.getElementById('wf-export-modal');
  if (modal) modal.hidden = false;
}
function hideExportModal() {
  const modal = document.getElementById('wf-export-modal');
  if (modal) modal.hidden = true;
}

// Expose export functions to global scope (called from inline onclick handlers)
window.exportWashFitExcel = exportWashFitExcel;
window.showExportModal = showExportModal;
window.hideExportModal = hideExportModal;
})();

