/*==============================================================================
 * PAGE SCRIPT: import of a WHO WASH FIT Excel workbook
 * parseWashFitExcelFromZip() opens the .xlsx with JSZip and reads the domain sheets
 * (Step 2 scores) and the "Steps 3-5" sheet (risks, actions, follow-up), in English,
 * Dutch or Spanish. handleImportFile() decides between CSV and Excel and loads the result.
 ==============================================================================*/
function parseExcel(arrayBuffer) {
  if (!window.JSZip) return Promise.reject(new Error('JSZip not available'));
  return window.JSZip.loadAsync(new Uint8Array(arrayBuffer)).then(function(zip) {
    var ssFile = zip.file('xl/sharedStrings.xml');
    var sheet1 = zip.file('xl/worksheets/sheet1.xml');
    if (!sheet1) throw new Error('No worksheet found');
    return Promise.all([ssFile ? ssFile.async('string') : Promise.resolve(null), sheet1.async('string')]).then(function(res) {
      var ssXml = res[0], sheetXml = res[1], strings = [];
      if (ssXml) { (ssXml.match(/<si>[\s\S]*?<\/si>/g)||[]).forEach(function(si){ var p=si.match(/<t[^>]*>([^<]*)<\/t>/g)||[]; strings.push(p.map(function(x){return x.replace(/<t[^>]*>/,'').replace(/<\/t>/,'');}).join('').replace(/&#(\d+);/g,function(_,n){return String.fromCodePoint(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCodePoint(parseInt(n,16));}).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')); }); }
      // Fix self-closing <c .../> so the regex doesn't span across cells
      sheetXml = sheetXml.replace(/<c ([^>]*?)\/>/g,'<c $1></c>');
      var rows={},maxRow=0,maxCol=0,cellRe=/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g,cm;
      while((cm=cellRe.exec(sheetXml))!==null){
        var colL=cm[1],rowN=parseInt(cm[2]),attrs=cm[3],inner=cm[4];
        var vMatch=inner.match(/<v>([^<]*)<\/v>/), val='';
        // Inline string (<is><t>...</t></is>) — used by Kobo XLSX exports (no sharedStrings.xml)
        var isMatch=inner.match(/<is>([\s\S]*?)<\/is>/);
        if(isMatch){ var tp=isMatch[1].match(/<t[^>]*>([^<]*)<\/t>/g)||[]; val=tp.map(function(x){return x.replace(/<t[^>]*>/,'').replace(/<\/t>/,'');}).join(''); }
        else if(vMatch){ if(attrs.indexOf('t="s"')>=0) val=strings[parseInt(vMatch[1])]||''; else val=vMatch[1]; }
        var ci=0; for(var k=0;k<colL.length;k++) ci=ci*26+(colL.charCodeAt(k)-64); ci--;
        if(!rows[rowN])rows[rowN]={}; rows[rowN][ci]=val.replace(/&#(\d+);/g,function(_,n){return String.fromCodePoint(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCodePoint(parseInt(n,16));}).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
        if(rowN>maxRow)maxRow=rowN; if(ci>maxCol)maxCol=ci;
      }
      var table=[];
      for(var r=1;r<=maxRow;r++){ var row=[]; for(var cc=0;cc<=maxCol;cc++) row.push((rows[r]&&rows[r][cc]!=null)?rows[r][cc]:''); table.push(row); }
      return table;
    });
  });
}

function parseWashFitExcelFromZip(zip, fileName) {
  var wbFile=zip.file('xl/workbook.xml');
  if(!wbFile) return Promise.resolve(null);
  var ssFile=zip.file('xl/sharedStrings.xml');
  return Promise.all([wbFile.async('string'), ssFile?ssFile.async('string'):Promise.resolve(null)]).then(function(res){
    var wbXml=res[0],ssXml=res[1],strings=[];
    if(ssXml){ (ssXml.match(/<si>[\s\S]*?<\/si>/g)||[]).forEach(function(si){ var p=si.match(/<t[^>]*>([^<]*)<\/t>/g)||[]; strings.push(p.map(function(x){return x.replace(/<t[^>]*>/,'').replace(/<\/t>/,'');}).join('').replace(/&#(\d+);/g,function(_,n){return String.fromCodePoint(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCodePoint(parseInt(n,16));}).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')); }); }
    var sheetRe=/<sheet\b[^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g,sm,sumRId=null;
    while((sm=sheetRe.exec(wbXml))!==null){ if(/summary.?table|overzichtstabel|cuadro.?recapitulativo|tableaux?.?de.?synth/i.test(sm[1])){ sumRId=sm[2]; break; } /* English, Dutch or Spanish WASH FIT workbook */ }
    if(!sumRId) return null;
    var relsFile=zip.file('xl/_rels/workbook.xml.rels');
    if(!relsFile) return null;
    return relsFile.async('string').then(function(relsXml){
      // attribute order varies between writers (Excel: Id … Target; openpyxl: Target … Id), and the
      // target may be relative (worksheets/sheet2.xml) or absolute (/xl/worksheets/sheet2.xml)
      var relEl=(relsXml.match(/<Relationship\b[^>]*>/g)||[]).filter(function(x){ return x.indexOf('Id="'+sumRId+'"')>=0; })[0];
      var relMatch=relEl?/Target="([^"]*)"/.exec(relEl):null;
      if(!relMatch) return null;
      var sf=zip.file(relMatch[1].charAt(0)==='/'?relMatch[1].slice(1):'xl/'+relMatch[1]);
      if(!sf) return null;
      return sf.async('string').then(function(sheetXml){
        // Fix self-closing <c .../> so the regex doesn't span across cells
        var sheetXmlFixed=sheetXml.replace(/<c ([^>]*?)\/>/g,'<c $1></c>');
        var rows={},cellRe=/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g,cm;
        while((cm=cellRe.exec(sheetXmlFixed))!==null){
          var colL=cm[1],rowN=parseInt(cm[2]),attrs=cm[3],inner=cm[4];
          var vMatch=inner.match(/<v>([^<]*)<\/v>/), val='';
          if(vMatch){ if(attrs.indexOf('t="s"')>=0) val=strings[parseInt(vMatch[1])]||''; else val=vMatch[1]; }
          var ci=0; for(var k=0;k<colL.length;k++) ci=ci*26+(colL.charCodeAt(k)-64); ci--;
          if(!rows[rowN])rows[rowN]={}; rows[rowN][ci]=val.replace(/&#(\d+);/g,function(_,n){return String.fromCodePoint(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCodePoint(parseInt(n,16));}).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
        }
        var domMap={'water':'wscore','sanitation':'sscore','health care waste':'hcwmscore','hand hygiene':'hscore','environmental cleaning':'ecscore','energy':'escore','management':'mscore'};
        var jmpMap={'water':'w_jmp','sanitation':'s_jmp','health care waste':'hcwm_jmp','hand hygiene':'h_jmp','environmental cleaning':'ec_jmp'};
        var vals={};
        for(var r=3;r<=10;r++){
          var row=rows[r]||{}, dn=String(row[2]||'').toLowerCase().trim(), sr=row[6], jc=String(row[8]||'');
          if(dn==='total'){ var sc=parseFloat(sr); if(!isNaN(sc)) vals.finalscore=Math.round(sc*100*10)/10; continue; }
          for(var key in domMap){
            if(dn.indexOf(key)>=0||(key.length>5&&key.indexOf(dn.substring(0,6))>=0)){
              var sc2=parseFloat(sr); if(!isNaN(sc2)) vals[domMap[key]]=Math.round(sc2*100*10)/10;
              if(jc&&jmpMap[key]){ var jm=jc.match(/JMP level:\s*(.+)/i); if(jm) vals[jmpMap[key]]=jm[1].trim(); }
              break;
            }
          }
        }
        var fnBase=fileName.replace(/\.xlsx?$/i,'');
        var fnM=fnBase.match(/^(?:WASHFIT|WASH.FIT)[-_](.+?)[-_](\d{4}-\d{2}-\d{2}|\d{6,8})[-_][A-Z]{2}/i)
              ||fnBase.match(/^(?:WASHFIT|WASH.FIT)[-_](.+?)[-_][A-Z]{2}[-_\d]/i)
              ||fnBase.match(/^(?:WASHFIT|WASH.FIT)[-_\s](.+)/i);
        var nameFromFile=fnM?fnM[1].replace(/[-_]/g,' ').trim():'';
        var dateFromFile=fnM&&fnM[2]?fnM[2]:'';
        // Domain-sheet score reading (col H = score 0/1/2, col A = indicator ID)
        var domSheets=[
          {name:'1 Water',key:'w'},{name:'2 Sanitation',key:'s'},{name:'3 Health care waste',key:'hcwm'},
          {name:'4 Hand hygiene',key:'h'},{name:'5 Environmental cleaning',key:'ec'},
          {name:'6 Energy & environment',key:'en'},{name:'7 Management & workforce',key:'mg'},
          // NL sheet names
          {name:'1 Water',key:'w'},{name:'2 Sanitaire voorzieningen',key:'s'},
          {name:'3 Afval uit de gezondheidszorg',key:'hcwm'},{name:'4 Handhygiëne',key:'h'},
          {name:'5 Reiniging van de omgeving',key:'ec'},
          {name:'6 Energie en milieu',key:'en'},{name:'7 Management en personeel',key:'mg'}
        ];
        // Build sheet name → key map (dedup)
        var dsMap={}; domSheets.forEach(function(d){ if(!dsMap[d.name]) dsMap[d.name]=d.key; });
        // Spanish WHO WASH FIT workbook (and small variants such as "1. Agua"): match on the
        // sheet number and the first word, accents and punctuation ignored.
        var ES_SHEETS=[['1','agua','w'],['2','saneamiento','s'],['3','desechos','hcwm'],['4','higiene','h'],
                       ['5','limpieza','ec'],['6','energia','en'],['7','gestion','mg'],
                       ['1','eau','w'],['2','assainissement','s'],['3','dechets','hcwm'],['4','hygiene','h'],['5','nettoyage','ec'],['6','energie','en']]; /* Spanish, then French */
        var normSheet=function(n){ return String(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim(); };
        var sheetKey=function(n){ if(dsMap[n]) return dsMap[n]; var m=normSheet(n).match(/^(\d) ([a-z]+)/); if(!m) return null;
          for(var q=0;q<ES_SHEETS.length;q++){ if(ES_SHEETS[q][0]===m[1]&&ES_SHEETS[q][1]===m[2]) return ES_SHEETS[q][2]; } return null; };
        // Find sheet xml paths from workbook
        var wbSheetRe=/<sheet\b[^>]*name="([^"]*)"|<Relationships>[\s\S]*?<\/Relationships>/g;
        var sheetNames=[]; var shRe2=/<sheet\b[^>]*name="([^"]*)"/g,shM2;
        while((shM2=shRe2.exec(wbXml))!==null) sheetNames.push(shM2[1].replace(/&#(\d+);/g,function(_,n){return String.fromCodePoint(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCodePoint(parseInt(n,16));}).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"'));
        var domainPromises=sheetNames.map(function(sn,si){
          if(!sheetKey(sn)) return Promise.resolve(null);
          var sf2=zip.file('xl/worksheets/sheet'+(si+1)+'.xml');
          if(!sf2) return Promise.resolve(null);
          return sf2.async('string').then(function(sx){
            var key=sheetKey(sn),scores=[],totals=0;
            // Replace self-closing <c .../> with explicit <c ...></c> so the regex doesn't
            // span across multiple cells when a self-closing cell is followed by a non-empty one.
            var sxFixed=sx.replace(/<c ([^>]*?)\/>/g,'<c $1></c>');
            var cRe=/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g,cm2;
            var rowData={};
            while((cm2=cRe.exec(sxFixed))!==null){
              var col=cm2[1],row2=parseInt(cm2[2]),attrs2=cm2[3],inner2=cm2[4];
              var vm=inner2.match(/<v>([^<]*)<\/v>/), v2;
              if(vm){ v2=vm[1]; if(attrs2.indexOf('t="s"')>=0) v2=strings[parseInt(v2)]||''; }
              else {   // inline text (written by the tools' own Excel export, for example the indicator codes in column A)
                var ts2=inner2.match(/<t[^>]*>([^<]*)<\/t>/g); if(!ts2) continue;
                v2=ts2.map(function(x){ return x.replace(/<[^>]+>/g,''); }).join('');
              }
              if(!rowData[row2]) rowData[row2]={};
              var ci2=0; for(var k2=0;k2<col.length;k2++) ci2=ci2*26+(col.charCodeAt(k2)-64); ci2--;
              rowData[row2][ci2]=v2;
            }
            // col H=7 holds score 0/1/2; col A=0 holds indicator ID
            // Strategy 1: use col A ID directly (new exports always have it)
            // Strategy 2: fall back to sequential Kobo order (old exports without col A IDs)
            var KOBO_INDS={
              w:['W_1a','W_1b','W_2','W_3a','W_3b','W_4','W_5','W_6','W_7','W_8','W_9','W_10','W_11','W_12','W_13','W_14','W_15','W_16','W_17'],
              s:['S_1','S_2','S_3','S_4','S_5','S_6','S_7','S_8','S_9a','S_9b','S_10a','S_10b','S_11','S_12'],
              hcwm:['HCWM_1','HCWM_2','HCWM_3','HCWM_4','HCWM_5','HCWM_6','HCWM_7','HCWM_8','HCWM_9','HCWM_10','HCWM_11','HCWM_12','HCWM_13','HCWM_14','HCWM_15','HCWM_16','HCWM_17','HCWM_18','HCWM_19'],
              h:['H_1','H_2','H_3','H_4','H_5'],
              ec:['EC_1','EC_2','EC_3','EC_4','EC_5','EC_6','EC_7','EC_8','EC_9','EC_10','EC_11','EC_12','EC_13','EC_14','EC_15','EC_16'],
              en:['E_1','E_2','E_3','E_4','E_5','E_6','E_7','E_8','E_9','E_10','E_11','E_12'],
              mg:['M_1','M_2','M_3','M_4','M_5','M_6','M_7','M_8','M_9','M_10','M_11','M_12']
            };
            var koboInds=KOBO_INDS[key]||[];
            var indMap={};   // indId -> score
            var commMap={};  // indId -> comment text (col J)
            var koboIdx=0;
            var scoredRows=Object.keys(rowData).map(Number).sort(function(a,b){return a-b;});
            // When column A carries indicator codes, rows without a code are not indicators
            // (for example the sheet totals under the table: a sum of 0, 1 or 2 must not count as a score).
            var IND_RE=/^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$/i;
            var hasIds=scoredRows.some(function(r2){ return IND_RE.test(String(rowData[r2][0]||'').trim()); });
            scoredRows.forEach(function(r2){
              var row2=rowData[r2];
              if(hasIds && !IND_RE.test(String(row2[0]||'').trim())) return;
              var sc3=parseFloat(row2[7]);
              if(isNaN(sc3)||sc3<0||sc3>2) return; // 0/1/2 only
              scores.push(sc3); totals++;
              // Use col A ID if present (new exports), else sequential Kobo order (old exports)
              var colAId=String(row2[0]||'').trim();
              var indId=colAId||(koboIdx<koboInds.length?koboInds[koboIdx]:'');
              if(colAId) {
                var ki=koboInds.indexOf(colAId);
                if(ki>=0) koboIdx=ki+1;
              } else {
                koboIdx++;
              }
              if(indId){
                indMap[indId]=sc3;
                // Col J (index 9) holds evaluator comments in dashboard exports (text)
                // but holds numeric sharedString indices in official Kobo exports — skip those.
                // Also skip values that look like indicator codes (W_1a, S_3, HCWM_5, etc.)
                // which are pre-existing template content that was not overwritten during export.
                var cmt=String(row2[9]||'').trim();
                var cmtIsNumeric=cmt!=='' && !isNaN(parseFloat(cmt)) && isFinite(cmt);
                var cmtIsIndCode=/^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$/i.test(cmt);
                if(cmt && !cmtIsNumeric && !cmtIsIndCode && cmt.toLowerCase()!=='n/a' && cmt.toLowerCase()!=='nvt') commMap[indId]=cmt;
              }
            });
            if(totals===0) return null;
            var pct=Math.round(scores.reduce(function(a,b){return a+b;},0)/(totals*2)*100*10)/10;
            return {key:key,pct:pct,scores:scores,indMap:indMap,commMap:commMap};
          });
        });
        // Step 3 risk scores: tab 'Steps 3-5' — col B indicator, D score, E problem, F risk description, G severity, H likelihood
        window.WF._pendingRisk=null;
        sheetNames.forEach(function(sn,si){
          if(!/steps?\s*3\s*[-–]\s*5|stappen\s*3\s*[-–]\s*5|(tareas|pasos)\s*3\s*(a|[-–])\s*5|[eé]tapes?\s*3\s*(a|à|[-–])\s*5/i.test(sn)) return;
          var rf=zip.file('xl/worksheets/sheet'+(si+1)+'.xml'); if(!rf) return;
          domainPromises.push(rf.async('string').then(function(rx){
            var rxf=rx.replace(/<c ([^>]*?)\/>/g,'<c $1></c>'), cR=/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g, cm3, rd={};
            var unx=function(v){ return String(v).replace(/&#(\d+);/g,function(_,n){return String.fromCodePoint(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCodePoint(parseInt(n,16));}).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'"); };
            while((cm3=cR.exec(rxf))!==null){
              var inner3=cm3[4], v3=null, vm3=inner3.match(/<v>([^<]*)<\/v>/);
              if(vm3){ v3=vm3[1]; if(cm3[3].indexOf('t="s"')>=0) v3=strings[parseInt(v3)]||''; }
              else { var ts=inner3.match(/<t[^>]*>([^<]*)<\/t>/g); if(ts) v3=ts.map(function(x){ return x.replace(/<[^>]+>/g,''); }).join(''); }
              if(v3==null) continue;
              var c3=0; for(var k3=0;k3<cm3[1].length;k3++) c3=c3*26+(cm3[1].charCodeAt(k3)-64); c3--;
              (rd[+cm3[2]]=rd[+cm3[2]]||{})[c3]=unx(v3);
            }
            var out=[];
            Object.keys(rd).map(Number).sort(function(a,b){return a-b;}).forEach(function(rn){
              if(rn<4) return; var q=rd[rn], code=String(q[1]||'').trim();
              if(!/^(W|S|HCWM|H|EC|E|M)_\d+[ab]?$/i.test(code)) return;
              var sv=parseFloat(q[6]), lk=parseFloat(q[7]), act=String(q[9]||'').trim();
              var naP=/^N\/?A\b/i.test(String(q[4]||'').trim());
              if((isNaN(sv)||isNaN(lk))&&!act&&!naP) return;
              out.push({indicator:code,score:parseFloat(q[3]),severity:isNaN(sv)?null:Math.max(0,Math.min(10,sv)),likelihood:isNaN(lk)?null:Math.max(0,Math.min(10,lk)),
                problem:String(q[4]||'').trim(),consequence:String(q[5]||'').trim(),na:naP,
                action:act,target:q[10],resText:String(q[11]||'').trim(),resp:String(q[12]||'').trim(),spent:parseFloat(String(q[13]||'').replace(/[^0-9.]/g,'')),
                sel:String(q[22]==null?'':q[22]).trim(),status:String(q[14]||'').trim(),why:String(q[18]||'').trim().replace(/^(why selected|rationale|justificaci[oó]n|justification)\s*:\s*/i,''),tf:String(q[19]||'').trim(),fund:String(q[20]||'').trim(),budget:q[21]});
            });
            if(out.length) window.WF._pendingRisk=out;
            return null;
          }));
        });
        return Promise.all(domainPromises).then(function(domResults){
          var domScoreMap={'w':'wscore','s':'sscore','hcwm':'hcwmscore','h':'hscore','ec':'ecscore','en':'escore','mg':'mscore'};
          var anyDomain=false;
          // Merge indicator maps by domain key
          var allInds={};  // indId -> score
          var allComms={}; // indId -> comment
          domResults.forEach(function(d){
            if(!d) return; anyDomain=true;
            vals[domScoreMap[d.key]]=d.pct;
            if(d.indMap) Object.keys(d.indMap).forEach(function(id){ allInds[id]=d.indMap[id]; });
            if(d.commMap) Object.keys(d.commMap).forEach(function(id){ allComms[id]=d.commMap[id]; });
          });
          if(anyDomain){
            // recalculate overall using official method: Σ(all raw scores) / (Σ N_assessed × 2) × 100
            // same as Kobo XLSForm finalscore formula — weighted by indicator count per domain
            var totalSum=0, totalN=0;
            domResults.forEach(function(d){
              if(!d||!d.scores) return;
              totalSum+=d.scores.reduce(function(a,b){return a+b;},0);
              totalN+=d.scores.length;
            });
            if(totalN>0) vals.finalscore=Math.round(totalSum/(totalN*2)*100*10)/10;
            // Derive JMP levels from indicator scores (Kobo XLSForm logic)
            function ind(id){ return parseFloat(allInds[id])||0; }
            // Water: W_1a>0 or W_1b>0 → if W_3b>0 → Basic else Limited → else No Service
            if(ind('W_1a')>0||ind('W_1b')>0) vals.w_jmp=ind('W_3b')>0?'Basic':'Limited'; else vals.w_jmp='No Service';
            // Sanitation: S_1→S_2→S_4→S_5→S_6→S_7 all >0 → Basic, any missing→Limited, S_1=0→No Service
            if(ind('S_1')>0){ if(ind('S_2')>0&&ind('S_4')>0&&ind('S_5')>0&&ind('S_6')>0&&ind('S_7')>0) vals.s_jmp='Basic'; else vals.s_jmp='Limited'; } else vals.s_jmp='No Service';
            // HCWM: HCWM_2>0 → (HCWM_9>0 or HCWM_11>0) → Basic else Limited → else No Service
            if(ind('HCWM_2')>0) vals.hcwm_jmp=(ind('HCWM_9')>0||ind('HCWM_11')>0)?'Basic':'Limited'; else vals.hcwm_jmp='No Service';
            // Hand hygiene: H_1>0 and S_3>0 → Basic; H_1+S_3=0 → No Service; else Limited
            if(ind('H_1')>0&&ind('S_3')>0) vals.h_jmp='Basic'; else if(ind('H_1')===0&&ind('S_3')===0) vals.h_jmp='No Service'; else vals.h_jmp='Limited';
            // Env cleaning: EC_1>0 and EC_5>1 → Basic; EC_1+EC_5=0 → No Service; else Limited
            if(ind('EC_1')>0&&ind('EC_5')>1) vals.ec_jmp='Basic'; else if(ind('EC_1')===0&&ind('EC_5')===0) vals.ec_jmp='No Service'; else vals.ec_jmp='Limited';
          }
        vals.health_facility_name=nameFromFile||'';
        if(dateFromFile) vals._date_from_file=dateFromFile;
        var headers=['health_facility_name','_date_from_file','wscore','sscore','hcwmscore','hscore','ecscore','escore','mscore','finalscore','w_jmp','s_jmp','hcwm_jmp','h_jmp','ec_jmp'];
        // Add individual indicator scores + comments as columns so ingest() populates indicator_scores
        Object.keys(allInds).forEach(function(indId){
          if(headers.indexOf(indId)<0){ headers.push(indId); vals[indId]=allInds[indId]; }
          // Add comment column using the standard _Comments suffix ingest() looks for
          var commentKey=indId+'_Comments';
          if(allComms[indId] && headers.indexOf(commentKey)<0){
            headers.push(commentKey); vals[commentKey]=allComms[indId];
          }
        });
        return [headers, headers.map(function(h){ return vals[h]!=null?String(vals[h]):''; })];
        }); // end Promise.all(domainPromises)
      });
    });
  });
}

function showImportError(msg) {
  var e=document.getElementById('imp-err'), s=document.getElementById('imp-status');
  if(e){e.hidden=false;e.textContent=msg;} if(s) s.hidden=true;
}

function processTable(tableOrPromise, fileName) {
  var statusEl=document.getElementById('imp-status'), resultsEl=document.getElementById('imp-results'), errEl=document.getElementById('imp-err');
  if(errEl) errEl.hidden=true;
  Promise.resolve(tableOrPromise).then(function(table){
    if(!table||table.length<2){ showImportError('No data rows found.'); return; }
    var appendEl=document.getElementById('imp-append'), append=!!(appendEl&&appendEl.checked)||!!window.WF._dbAppend;
    if(!append){
      window.WF.DATA.facility_scores=[];
      window.WF.DATA.indicator_scores=[];
      window.WF.DATA.risk_scores=[];
      window.WF.DATA.improvement_plan=[];
    }
    if(window.WF.invalidate) window.WF.invalidate();
    var nBefore=window.WF.DATA.facility_scores.length;
    ingest(table,window.WF.COUNTRY,fileName,'');
    var dupSkipped=0;
    if(append){
      // same facility + same assessment date already loaded: do not add it twice
      var FS=window.WF.DATA.facility_scores, added=FS.slice(nBefore), keep=FS.slice(0,nBefore);
      added.forEach(function(r){
        // the facility of the official list when the name is one of its other names (country setup)
        var sm=(typeof setupMatch==='function')?setupMatch(r.facility,r.facility_id):null, fid=sm?sm.code:r.facility_id;
        var dup=keep.some(function(x){ return (x.facility_id===r.facility_id||x.facility_id===fid)&&x.kind==='assessed'&&x.date===r.date; });
        if(dup){ dupSkipped++; window.WF.DATA.indicator_scores=window.WF.DATA.indicator_scores.filter(function(i){ return !(i.facility_id===r.facility_id&&String(i.round)===String(r.round)); }); }
        else keep.push(r);
      });
      window.WF.DATA.facility_scores=keep;
    }
    var addedRows=window.WF.DATA.facility_scores.slice(nBefore);
    function wfYM(v){
      if(v==null||v==='') return null; var s=String(v).trim(), n=parseFloat(s);
      if(/^\d{4,5}(\.\d+)?$/.test(s)&&n>20000){ var d=new Date(Math.round((n-25569)*864e5)); return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'); }
      var m=s.match(/^(\d{4})-(\d{1,2})/); if(m) return m[1]+'-'+m[2].padStart(2,'0');
      var MO={jan:1,feb:2,mar:3,mrt:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,sep:9,oct:10,okt:10,nov:11,dec:12};
      m=s.match(/([a-z]{3})[a-z]*\.?\s+(\d{4})/i); if(m&&MO[m[1].toLowerCase()]) return m[2]+'-'+String(MO[m[1].toLowerCase()]).padStart(2,'0');
      var d2=new Date(s); return isNaN(d2)?null:d2.getFullYear()+'-'+String(d2.getMonth()+1).padStart(2,'0');
    }
    (function attachRisk(){
      var pr=window.WF._pendingRisk; window.WF._pendingRisk=null;
      var fsr=addedRows;
      if(!pr||!pr.length||fsr.length!==1) return;
      var f0=fsr[0];
      pr.forEach(function(r){
        var sc=window.WF.DATA.indicator_scores.find(function(x){ return x.facility_id===f0.facility_id&&String(x.round)===String(f0.round)&&x.indicator===r.indicator; });
        var s0=sc?sc.score:r.score;
        if(s0!==0&&s0!==1) return;
        if(r.action){
          var tgt=wfYM(r.target), months=null;
          if(tgt&&f0.date){ months=(+tgt.slice(0,4)-+String(f0.date).slice(0,4))*12+(+tgt.slice(5,7)-+String(f0.date).slice(5,7)); }
          var tf=/medium|middel|long|lang|mediano|largo|moyen/i.test(r.tf)?'mt':/quick|snel|short|kort|corto|r[aá]pid|court/i.test(r.tf)?'st':(months==null||months<=6?'st':'mt');
          var fu=/extern/i.test(r.fund)?'ext':/communit|gemeensch|facilit|hcf|eigen|poli|own|local|comunidad|establecimiento|propio|communaut|propres|tablissement/i.test(r.fund)?'loc':(/extern|donor|ministr|MoH|BOG|unicef|head office|hoofdkantoor/i.test(r.resText)?'ext':'loc');
          var bud=parseFloat(String(r.budget==null?'':r.budget).replace(/[^0-9.]/g,''));
          if(isNaN(bud)){ var mm=String(r.resText).match(/(?:USD|US\$|\$|SRD)\s*([0-9][0-9.,]*)/i); bud=mm?parseFloat(mm[1].replace(/,/g,'')):null; }
          window.WF.DATA.improvement_plan.push({facility_id:f0.facility_id,round:f0.round,date:f0.date,indicator:r.indicator,domain:window.WF.CDOM[r.indicator]||'',
            action_en:r.action,action_nl:r.action,horizon:tf,funding:fu,budget:bud,target:tgt,responsible_en:r.resp||null,responsible_nl:r.resp||null,
            status:r.status||'Not yet started',spent:isNaN(r.spent)?0:r.spent,why_en:r.why||null,why_nl:r.why||null,selected:!/^(no|nee|n|0|false|non)$/i.test(r.sel)});
        }
        if(!r.na&&(r.severity==null||r.likelihood==null)) return;
        window.WF.DATA.risk_scores=window.WF.DATA.risk_scores.filter(function(x){ return !(x.facility_id===f0.facility_id&&String(x.round)===String(f0.round)&&x.indicator===r.indicator); });
        window.WF.DATA.risk_scores.push({facility_id:f0.facility_id,round:f0.round,date:f0.date,indicator:r.indicator,domain:window.WF.CDOM[r.indicator]||'',
          score:s0,severity:r.na?null:r.severity,likelihood:r.na?null:r.likelihood,na:!!r.na,climate:false,
          problem_en:r.problem||r.indicator,problem_nl:r.problem||r.indicator,consequence_en:r.consequence||null,consequence_nl:r.consequence||null,
          lik_note_en:null,lik_note_nl:null,obs_en:null,obs_nl:null});
      });
    })();
    if(window.plResetSel) window.plResetSel();
    if(window.wfOvApply) window.wfOvApply();
    var n=append?addedRows.length:window.WF.DATA.facility_scores.length;
    if(window.WF._afterImport){ var cb=window.WF._afterImport; window.WF._afterImport=null; cb(addedRows, fileName, dupSkipped); return; }
    if(window.WF._afterImport){ var cb=window.WF._afterImport; window.WF._afterImport=null; cb(addedRows, fileName, dupSkipped); return; }
    if(n===0&&append&&dupSkipped){ showImportError('This assessment is already loaded (same facility and date).'); return; }
    if(n===0){ showImportError(t('imp_err_rows')); return; }
    if(window.WF._cmpSlot){ var sl=window.WF._cmpSlot; window.WF._cmpSlot=null; if(statusEl) statusEl.hidden=true; window.cmpStore(sl,fileName); return; }
    if(window.cmpExit) window.cmpExit();
    if(statusEl) statusEl.hidden=true;
    if(resultsEl){
      resultsEl.hidden=false; resultsEl.innerHTML='';
      var msg=document.createElement('p'); msg.className='wf-import-ok';
      msg.textContent=t(n===1?'imp_n1':'imp_n',{n:n,f:fileName});
      var btn=document.createElement('button'); btn.className='wf-btn-primary';
      btn.textContent=t('imp_btn');
      btn.onclick=function(){ showTab('summary',true); };
      var btn2=document.createElement('button'); btn2.className='wf-btn-secondary';
      btn2.textContent=t('imp_new');
      btn2.onclick=function(){
        resultsEl.hidden=true; if(statusEl) statusEl.hidden=true; if(errEl) errEl.hidden=true;
        var fi=document.getElementById('imp-file'); if(fi) fi.value='';
      };
      resultsEl.appendChild(msg); resultsEl.appendChild(btn); resultsEl.appendChild(btn2);
    }
    if(window.WF.invalidate) window.WF.invalidate();
    window.dash.setParams({ country: window.WF.COUNTRY, district: null, facility: append&&addedRows.length ? addedRows[0].facility_id : null });
  }).catch(function(err){ if(window.WF._afterImport){ var cb=window.WF._afterImport; window.WF._afterImport=null; cb(null, fileName, 0, err); return; } showImportError(err.message||'Error reading file.'); });
}

function handleImportFile(file) {
  if(!file) return;
  var sEl=document.getElementById('imp-status'), rEl=document.getElementById('imp-results'), eEl=document.getElementById('imp-err'), dEl=document.getElementById('imp-drop');
  if(sEl){sEl.hidden=false; sEl.textContent=t('imp_reading',{f:file.name});}
  window.WF._pendingRisk=null;
  if(rEl) rEl.hidden=true; if(eEl) eEl.hidden=true;
  if(dEl) dEl.classList.add('wf-drop--loading');
  var ext=file.name.split('.').pop().toLowerCase();
  var done=function(){ if(dEl) dEl.classList.remove('wf-drop--loading'); };
  if(ext==='csv'||ext==='tsv'||ext==='txt'){
    var r=new FileReader();
    r.onload=function(e){ try{ processTable(parseCSV(e.target.result),file.name); }catch(err){ showImportError(err.message); } done(); };
    r.onerror=function(){ showImportError('Error reading file.'); done(); };
    r.readAsText(file,'UTF-8');
  } else if(ext==='xlsx'||ext==='xls'){
    var r2=new FileReader();
    r2.onload=function(e){
      var ab=e.target.result;
      if(!window.JSZip){ showImportError('JSZip not available'); done(); return; }
      window.JSZip.loadAsync(new Uint8Array(ab)).then(function(zip){
        return parseWashFitExcelFromZip(zip,file.name).then(function(tbl){
          if(tbl){
            return window.askFacilityIfNeeded(tbl,file.name).then(function(r){
              if(r) processTable(r.table,r.fileName);
            });
          } else {
            return parseExcel(ab).then(function(t){
              // Detect Kobo multi-facility XLSX: header row contains _validation_status or group_*/ columns
              var hdr = t && t[0] ? t[0].map(function(h){ return String(h||'').trim(); }) : [];
              var isKoboMulti = hdr.some(function(h){ return h === '_validation_status'; }) ||
                                hdr.filter(function(h){ return h.indexOf('/') >= 0; }).length > 5;
              if (isKoboMulti) {
                // Route as Kobo CSV-equivalent: ingest directly, no facility-name dialog
                processTable(t, file.name);
              } else {
                return window.askFacilityIfNeeded(t,file.name).then(function(r){
                  if(r) processTable(r.table,r.fileName);
                });
              }
            });
          }
        });
      }).catch(function(err){ showImportError(err.message||'Error.'); }).then(done);
    };
    r2.onerror=function(){ showImportError('Error reading file.'); done(); };
    r2.readAsArrayBuffer(file);
  } else { showImportError('Unsupported file type. Use CSV or XLSX.'); done(); }
}

(function wireImport(){
  var drop=document.getElementById('imp-drop'), fi=document.getElementById('imp-file');
  if(!drop||!fi) return;
  drop.addEventListener('click',function(){ fi.click(); });
  drop.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' ') fi.click(); });
  fi.addEventListener('change',function(){ window.WF._cmpSlot=null; if(fi.files[0]) handleImportFile(fi.files[0]); });
  drop.addEventListener('dragover',function(e){ e.preventDefault(); drop.classList.add('wf-drop--active'); });
  drop.addEventListener('dragleave',function(){ drop.classList.remove('wf-drop--active'); });
  drop.addEventListener('drop',function(e){ e.preventDefault(); drop.classList.remove('wf-drop--active'); var f=e.dataTransfer.files[0]; window.WF._cmpSlot=null; if(f) handleImportFile(f); });
})();
