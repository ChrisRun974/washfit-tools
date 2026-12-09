/*==============================================================================
 * FACILITY NAME DIALOG
 * When an imported file does not say which facility or date it belongs to, this small
 * dialog asks the user before the data are loaded (window.askFacilityIfNeeded).
 ==============================================================================*/

(function(){
  var modal=document.getElementById('wf-facility-modal');
  var nameIn=document.getElementById('wf-modal-name');
  var dateIn=document.getElementById('wf-modal-date');
  var okBtn=document.getElementById('wf-modal-ok');
  var cancelBtn=document.getElementById('wf-modal-cancel');
  var _resolve=null, _table=null, _fileName=null;

  window.askFacilityIfNeeded=function(table, fileName){
    // Check first data row for facility name
    if(!table||table.length<2) return Promise.resolve({table:table,fileName:fileName});
    var headers=table[0], row=table[1];
    var nameIdx=headers.indexOf('health_facility_name');
    var name=nameIdx>=0?String(row[nameIdx]||'').trim():'';
    var dateIdx=headers.indexOf('_date_from_file');
    var date=dateIdx>=0?String(row[dateIdx]||'').trim():'';
    if(name) return Promise.resolve({table:table,fileName:fileName}); // name found, skip modal
    // Show modal
    _table=table; _fileName=fileName;
    dateIn.value=date||(new Date().toISOString().slice(0,10));
    nameIn.value='';
    modal.style.display='flex';
    nameIn.focus();
    return new Promise(function(resolve){ _resolve=resolve; });
  };

  function confirm(){
    var n=nameIn.value.trim();
    if(!n){ nameIn.style.borderColor='red'; return; }
    nameIn.style.borderColor='';
    modal.style.display='none';
    // Patch the table row
    var t=_table, h=t[0], r=t[1];
    var ni=h.indexOf('health_facility_name'); if(ni>=0) r[ni]=n;
    var di=h.indexOf('_date_from_file'); if(di>=0) r[di]=dateIn.value||'';
    if(_resolve) _resolve({table:t,fileName:_fileName});
    _resolve=null;
  }

  okBtn.addEventListener('click', confirm);
  nameIn.addEventListener('keydown',function(e){ if(e.key==='Enter') confirm(); });
  cancelBtn.addEventListener('click',function(){
    modal.style.display='none';
    if(_resolve) _resolve(null);
    _resolve=null;
  });
})();
