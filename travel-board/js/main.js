/* =========================================================================
   여행 보드 · main.js
   부팅 · 이벤트 처리 · 설정 저장 · 동기화/샘플/초기화
   ========================================================================= */
'use strict';

var LS_UI = 'travelBoard.v1.ui';

/* ------------------------------ 부팅 ------------------------------ */
function boot(){
  var shareBoot = (typeof isShareHash === 'function' && isShareHash());
  loadCfg(shareBoot);
  loadLocal();
  var ui = read(LS_UI);
  if(ui && typeof ui === 'object'){
    if(TABS.some(function(t){ return t.v === ui.view; })) UI.view = ui.view;
    if(Array.isArray(ui.recStyles)) UI.recStyles = ui.recStyles;
    if(ui.recBudget) UI.recBudget = ui.recBudget;
    if(ui.recDensity) UI.recDensity = ui.recDensity;
  }
  if(!ST.activeTripId && ST.trips.length) ST.activeTripId = ST.trips[0].id;
  var trip = getTrip();
  if(trip && !UI.recStyles.length && trip.style && trip.style.length) UI.recStyles = trip.style.slice();
  UI.booted = true;
  syncStickyTop();
  window.addEventListener('resize', syncStickyTop);
  window.addEventListener('hashchange', function(){ if(typeof onShareHashChange === 'function') onShareHashChange(); });
  /* #share= 공유 링크로 열면 읽기 전용 모드 — 기존 보드·설정·동기화를 건드리지 않고 열람만 합니다 */
  if(shareBoot){
    bindEvents();
    registerSW();
    if(typeof initShareMode === 'function') initShareMode();
    return;
  }
  renderAll();
  bindEvents();
  registerSW();
  bootSync();
  if(typeof pullApiKeys === 'function' && ghToken()) setTimeout(function(){ pullApiKeys(true); }, 1500);
}
function syncStickyTop(){
  var tb = $('#topbar'); if(!tb) return;
  document.documentElement.style.setProperty('--sticky-top', (tb.offsetHeight - 2) + 'px');
}
function saveUi(){
  store(LS_UI, { view:UI.view, recStyles:UI.recStyles, recBudget:UI.recBudget || '보통', recDensity:UI.recDensity || '보통' });
}

/* ------------------------------ 서비스 워커 ------------------------------ */
function registerSW(){
  if(!('serviceWorker' in navigator)) return;
  if(!/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', function(){
    navigator.serviceWorker.register('./sw.js').catch(function(){});
  });
}

/* ------------------------------ 이벤트 바인딩 ------------------------------ */
function bindEvents(){
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKeyDown);
  /* AI 일정 추출 미리보기 — 새 여행 정보 입력을 고치면 상단 요약도 바로 갱신 */
  document.addEventListener('input', function(e){
    if(e.target && e.target.closest && e.target.closest('#exNewTripBox') && typeof updateExtractNewSummary === 'function') updateExtractNewSummary();
  });
  document.addEventListener('dragover', function(e){
    var dz = e.target.closest && e.target.closest('#dropzone, #tfImportDrop');
    if(dz){ e.preventDefault(); dz.classList.add('drag'); }
  });
  document.addEventListener('dragleave', function(e){
    var dz = e.target.closest && e.target.closest('#dropzone, #tfImportDrop');
    if(dz) dz.classList.remove('drag');
  });
  document.addEventListener('drop', function(e){
    var dz = e.target.closest && e.target.closest('#dropzone, #tfImportDrop');
    if(dz){
      e.preventDefault(); dz.classList.remove('drag');
      var files = e.dataTransfer && e.dataTransfer.files;
      if(files && files.length){
        if(dz.id === 'tfImportDrop') handleTripFormImportFile(files[0]);
        else handleFiles(files);
      }
    }
  });
  window.addEventListener('beforeunload', function(){
    if(typeof saveUi === 'function') saveUi();
  });
}

function onClick(e){
  var t = e.target;
  if(t && t.classList && t.classList.contains('modal-back')){ closeModal(); return; }
  var tripBtn = t.closest && t.closest('#tripBtn');
  if(tripBtn){ openTripMenu(); return; }
  var setBtn = t.closest && t.closest('#settingsBtn');
  if(setBtn){ openSettings(); return; }
  var syncBtn = t.closest && t.closest('#syncChip');
  if(syncBtn){ openSettings(); return; }
  var dz = t.closest && t.closest('#dropzone');
  if(dz){ var fi = $('#fileInput'); if(fi) fi.click(); return; }
  var tfDz = t.closest && t.closest('#tfImportDrop');
  if(tfDz){ var tfi = $('#tfImportInput'); if(tfi) tfi.click(); return; }
  var el = t.closest && t.closest('[data-act]');
  if(!el) return;
  var act = el.getAttribute('data-act');
  var id = el.getAttribute('data-id') || '';
  var ds = el.dataset || {};
  switch(act){
    case 'nav': saveUi(); goView(ds.view); syncStickyTop(); break;
    case 'notice-close': UI.notice = null; renderView(); break;
    case 'pp-close': UI.autoPhoto = null; renderView(); break;
    case 'modal-close': closeModal(); break;
    case 'open-settings': openSettings(); break;
    case 'confirm-ok': {
      var d = MODAL && MODAL.data; if(!d) return;
      d.prev = null; closeModal();
      if(typeof d.onOk === 'function') d.onOk();
      break;
    }
    /* 여행 */
    case 'trip-new': openTripForm({ mode:'new' }); break;
    case 'trip-sample': loadSampleTrip(); break;
    case 'trip-edit': { var t1 = tripById(id); if(t1) openTripForm({ mode:'edit', trip:t1 }); break; }
    case 'trip-dup': { var t2 = tripById(id); if(t2) openTripForm({ mode:'dup', trip:t2 }); break; }
    case 'trip-del': { var t3 = tripById(id); if(t3) deleteTripConfirm(t3.id); break; }
    case 'trip-share': { if(typeof openShareModal === 'function') openShareModal(id || ST.activeTripId); break; }
    case 'share-copy-link': if(typeof copyShareLink === 'function') copyShareLink(); break;
    case 'share-native': if(typeof nativeShareLink === 'function') nativeShareLink(); break;
    case 'share-text-copy': if(typeof copyShareText === 'function') copyShareText(); break;
    case 'share-text-native': if(typeof nativeShareText === 'function') nativeShareText(); break;
    case 'share-html-save': if(typeof saveShareHtml === 'function') saveShareHtml(); break;
    case 'share-html-native': if(typeof nativeShareHtml === 'function') nativeShareHtml(); break;
    case 'share-import': if(typeof importSharedTrip === 'function') importSharedTrip(); break;
    case 'share-exit': if(typeof exitShareMode === 'function') exitShareMode(); break;
    case 'trip-del-modal': { if(MODAL && MODAL.kind === 'tripForm'){ var did = MODAL.data.draft.id; confirmDeleteTripFromForm(did); } break; }
    case 'trip-switch': switchTrip(id); break;
    case 'trip-save': saveTripForm(); break;
    case 'trip-import-ai': runTripFormImport(); break;
    case 'trip-import-clear': {
      if(!MODAL || MODAL.kind !== 'tripForm') break;
      var taImp = $('#tfImportText');
      MODAL.data.import = { state:'idle', pasted: taImp ? taImp.value : ((MODAL.data.import && MODAL.data.import.pasted) || ''), fileSeq: ((MODAL.data.import && MODAL.data.import.fileSeq) || 0) + 1 };
      var tfi2 = $('#tfImportInput'); if(tfi2) tfi2.value = '';
      updateTripImportDom();
      break;
    }
    /* 일정 */
    case 'day-tab': UI.dayFilter = ds.day === 'all' ? 'all' : +ds.day; renderView(); break;
    case 'jump-day': UI.dayFilter = +ds.day || 'all'; goView('plan'); break;
    case 'item-add': {
      var day = ds.day ? +ds.day : (UI.dayFilter !== 'all' ? +UI.dayFilter : 1);
      openItemForm(null, { day: day });
      break;
    }
    case 'item-edit': { var it = findItem(id); if(it) openItemForm(it); break; }
    case 'item-menu': { var itm = findItem(id); if(itm) openItemForm(itm, { focusMenu:true }); break; }
    case 'item-cat': {
      if(!MODAL || MODAL.kind !== 'itemForm') return;
      syncItemDraftDom();
      MODAL.data.draft.cat = ds.cat; renderModal();
      break;
    }
    case 'item-menu-add': {
      if(!MODAL || MODAL.kind !== 'itemForm') return;
      syncItemDraftDom();
      MODAL.data.draft.menu.push({ id: uid('mn'), name:'', price:0, qty:1, note:'' });
      renderModal();
      var rows = $$('#menuEditList .menu-edit-row'); var last = rows[rows.length - 1];
      if(last){ var inp = $('.me-name', last); if(inp) inp.focus(); }
      break;
    }
    case 'item-photo-add': {
      var pInput = $('#ifPhotoInput'); if(pInput) pInput.click();
      break;
    }
    case 'item-photo-auto': {
      if(typeof autoFindItemPhoto === 'function') autoFindItemPhoto();
      break;
    }
    case 'item-photo-del': {
      if(!MODAL || MODAL.kind !== 'itemForm') break;
      syncItemDraftDom();
      var pData = MODAL.data, pid = ds.id;
      var wasNew = (pData.newPhotoIds || []).indexOf(pid) >= 0;
      pData.draft.photos = (pData.draft.photos || []).filter(function(p){ return p.id !== pid; });
      if(wasNew){
        pData.newPhotoIds = pData.newPhotoIds.filter(function(x){ return x !== pid; });
        if(typeof deletePhotoEverywhere === 'function') deletePhotoEverywhere(pid);
      }
      renderModal();
      break;
    }
    case 'item-photo-view': {
      if(typeof openItemPhotoView === 'function') openItemPhotoView(ds.item, ds.id);
      break;
    }
    case 'item-menu-del': {
      if(!MODAL || MODAL.kind !== 'itemForm') return;
      syncItemDraftDom();
      var row = el.closest('.menu-edit-row');
      var all = $$('#menuEditList .menu-edit-row');
      var idx = all.indexOf(row);
      if(idx >= 0){ MODAL.data.draft.menu.splice(idx, 1); renderModal(); }
      break;
    }
    case 'item-save': saveItemForm(); break;
    case 'item-up': moveItemAct(id, -1); break;
    case 'item-down': moveItemAct(id, 1); break;
    case 'item-del': deleteItemConfirm(id); break;
    /* 비용 */
    case 'cost-add': openCostForm(); break;
    case 'cost-edit': { var tc = getTrip(); var c = tc && tc.costs.filter(function(x){ return x.id === id; })[0]; if(c) openCostForm(c); break; }
    case 'cost-save': saveCostForm(); break;
    case 'cost-del': deleteCostConfirm(id); break;
    case 'cost-status': toggleCostStatus(id); break;
    /* 준비물 */
    case 'check-add': openCheckForm(null, ds.cat || '여권·서류'); break;
    case 'check-edit': { var tr = getTrip(); var ck = tr && tr.checklist.filter(function(x){ return x.id === id; })[0]; if(ck) openCheckForm(ck); break; }
    case 'check-save': saveCheckForm(); break;
    case 'check-del': deleteCheckConfirm(id); break;
    case 'check-quick-add': quickAddCheck(ds.cat); break;
    case 'check-all-done': markAllChecksDone(); break;
    /* 자료함 */
    case 'file-preview': openFilePreview(id); break;
    case 'file-download': downloadFile(id); break;
    case 'file-extract': runFileExtract(id); break;
    case 'file-del': deleteFile(id); break;
    case 'copy-text': copyExtractedText(id); break;
    /* AI */
    case 'ai-rec': runAiRecommend(); break;
    case 'ai-rec-quick': goView('ai'); if(activeEngine()) setTimeout(function(){ runAiRecommend(); }, 180); break;
    case 'ai-test': doAiTest(); break;
    case 'style-toggle': {
      var s = ds.style; if(!s) break;
      var i = UI.recStyles.indexOf(s);
      if(i >= 0) UI.recStyles.splice(i, 1); else UI.recStyles.push(s);
      el.classList.toggle('active', i < 0);
      el.setAttribute('aria-pressed', i < 0 ? 'true' : 'false');
      var tr = getTrip(); if(tr){ tr.style = UI.recStyles.slice(); touchTrip(tr); }
      saveUi();
      break;
    }
    case 'rec-pick': {
      var hid = document.getElementById(ds.hidden || '');
      if(hid) hid.value = ds.val || '';
      var wrap = el.parentNode;
      if(wrap && wrap.querySelectorAll){
        Array.prototype.forEach.call(wrap.querySelectorAll('.chip'), function(b){
          var on = (b === el);
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      break;
    }
    case 'rec-date-mode': setRecDateMode(ds.mode); break;
    case 'rec-flex-nights': setRecFlexNights(+ds.nights); break;
    /* AI 미리보기 */
    case 'pv-day-all': {
      if(!MODAL || MODAL.kind !== 'aiPreview') break;
      var di = +ds.day, dayObj = MODAL.data.result.days[di]; if(!dayObj) break;
      var allSel = dayObj.items.every(function(x){ return x._sel; });
      dayObj.items.forEach(function(x){ x._sel = !allSel; });
      renderModal();
      break;
    }
    case 'pv-append': applyAiResult('append'); break;
    case 'pv-replace': applyAiResult('replace'); break;
    case 'ex-add': applyExtractPreview(); break;
    case 'ex-new': applyExtractNewTrip(); break;
    /* 설정 */
    case 'set-engine': switchEngine(ds.engine); break;
    case 'set-eye': toggleEye(ds.target); break;
    case 'set-save-ai': saveAiKeyFromSettings(false); break;
    case 'set-test-ai': saveAiKeyFromSettings(true); doAiTest(); break;
    case 'set-del-ai': deleteAiKeyConfirm(); break;
    case 'set-save-tok': saveTokenFromSettings(); break;
    case 'set-sync-now': syncNowFromSettings(); break;
    case 'set-del-tok': deleteTokenConfirm(); break;
    case 'export-json': exportTripJson(); break;
    case 'reset-all': resetAllConfirm(); break;
    default: break;
  }
}

function onChange(e){
  var t = e.target;
  if(!t || !t.classList) return;
  if(t.id === 'fileInput'){ if(t.files && t.files.length) handleFiles(t.files); t.value = ''; return; }
  if(t.id === 'shPhoto'){ if(typeof toggleSharePhoto === 'function') toggleSharePhoto(t.checked); return; }
  if(t.id === 'ifPhotoInput'){ if(t.files && t.files.length) handleItemPhotoFiles(t.files); t.value = ''; return; }
  if(t.id === 'filesAutoPhoto' || t.id === 'tfAutoPhoto' || t.id === 'exAutoPhoto'){
    if(typeof setAutoPhotoOn === 'function') setAutoPhotoOn(t.checked);
    if(t.id === 'exAutoPhoto' && MODAL && MODAL.kind === 'extractPreview') MODAL.data.autoPhoto = t.checked;
    return;
  }
  if(t.id === 'tfImportInput'){ if(t.files && t.files.length) handleTripFormImportFile(t.files[0]); t.value = ''; return; }
  var trip = getTrip();
  if(t.classList.contains('js-cost-inc')){
    if(!trip) return; var c = trip.costs.filter(function(x){ return x.id === t.dataset.id; })[0];
    if(c){ c.included = t.checked; touchTrip(trip); renderView(); renderTabs(); }
    return;
  }
  if(t.classList.contains('js-cost-amount')){
    if(!trip) return; var c2 = trip.costs.filter(function(x){ return x.id === t.dataset.id; })[0];
    if(c2){ c2.amount = Math.max(0, Math.round(num(t.value))); touchTrip(trip); renderView(); renderTabs(); }
    return;
  }
  if(t.classList.contains('js-cost-memo')){
    if(!trip) return; var c3 = trip.costs.filter(function(x){ return x.id === t.dataset.id; })[0];
    if(c3){ c3.memo = t.value.trim(); touchTrip(trip); }
    return;
  }
  if(t.classList.contains('js-check')){
    if(!trip) return; var ck = trip.checklist.filter(function(x){ return x.id === t.dataset.id; })[0];
    if(ck){ ck.done = t.checked; touchTrip(trip); renderView(); renderTabs(); }
    return;
  }
  if(t.classList.contains('js-pv-item')){
    if(!MODAL || MODAL.kind !== 'aiPreview') return;
    var day = MODAL.data.result.days[+t.dataset.day]; if(day){ var it = day.items[+t.dataset.i]; if(it) it._sel = t.checked; }
    updatePreviewCount(); return;
  }
  if(t.classList.contains('js-pv-ck')){
    if(!MODAL || MODAL.kind !== 'aiPreview') return;
    var ck2 = MODAL.data.result.checklist[+t.dataset.i]; if(ck2) ck2._sel = t.checked; return;
  }
  if(t.classList.contains('js-pv-cg')){
    if(!MODAL || MODAL.kind !== 'aiPreview') return;
    var cg = MODAL.data.result.costGuide[+t.dataset.i]; if(cg) cg._sel = t.checked; return;
  }
  if(t.classList.contains('js-ex-item')){
    if(!MODAL || MODAL.kind !== 'extractPreview') return;
    var exi = MODAL.data.items[+t.dataset.i]; if(exi) exi._sel = t.checked; return;
  }
  if(t.classList.contains('js-ex-day')){
    if(!MODAL || MODAL.kind !== 'extractPreview') return;
    var exd = MODAL.data.items[+t.dataset.i]; if(exd) exd.day = +t.value || 1; return;
  }
  if(t.id === 'recBudget'){ UI.recBudget = t.value; saveUi(); return; }
  if(t.id === 'recDensity'){ UI.recDensity = t.value; saveUi(); return; }
  if(t.id === 'recCustomStyle'){
    if(trip){ trip.customStyle = t.value.trim(); touchTrip(trip); }
    return;
  }
  if(t.id === 'recStart' || t.id === 'recEnd'){
    var rs = $('#recStart'), re = $('#recEnd');
    if(rs && re){
      if(t.id === 'recStart' && rs.value && (!re.value || re.value < rs.value)) re.value = addDaysISO(rs.value, 2);
      if(t.id === 'recEnd' && rs.value && re.value && re.value < rs.value) re.value = rs.value;
      updateRecNights();
    }
    return;
  }
  if(t.id === 'recFlexMonth'){
    var fmTrip = getTrip();
    if(fmTrip){ fmTrip.dateMode = 'flex'; fmTrip.flexMonth = t.value; touchTrip(fmTrip); }
    updateRecFlexBadge();
    return;
  }
  if(t.id === 'recFlexNightsNum'){
    var fnTrip = getTrip();
    syncFlexNightsUi();
    if(fnTrip){ fnTrip.dateMode = 'flex'; fnTrip.flexMonth = $('#recFlexMonth') ? $('#recFlexMonth').value : flexMonthOf(fnTrip); fnTrip.flexNights = clamp(Math.round(num(t.value)), 0, 30); touchTrip(fnTrip); }
    return;
  }
  if(t.id === 'recPeople' && t.value !== ''){
    var pv = clamp(Math.round(num(t.value) || 1), 1, 99);
    if(String(pv) !== String(t.value)) t.value = pv;
    return;
  }
}
function updateRecNights(){
  var out = $('#recNights'); if(!out) return;
  var s = $('#recStart') ? $('#recStart').value : '', e = $('#recEnd') ? $('#recEnd').value : '';
  var a = parseISO(s), b = parseISO(e);
  if(a && b && b >= a){ var n = Math.round((b - a) / 86400000); out.textContent = n + '박 ' + (n + 1) + '일'; }
  else out.textContent = '날짜를 선택하면 자동 계산';
}
/* -------- 월·일수 선택(항공권 추천) 모드 -------- */
function setRecDateMode(mode){
  var trip = getTrip(); if(!trip) return;
  mode = mode === 'flex' ? 'flex' : 'fixed';
  var fixedPane = $('#recDateFixed'), flexPane = $('#recDateFlex'), hint = $('#recDateModeHint');
  if(!fixedPane || !flexPane) return;
  var mSel = $('#recFlexMonth'), nInp = $('#recFlexNightsNum');
  if(mode === 'flex'){
    /* 저장해 둔 월·박수가 있으면 그대로 유지하고, 없을 때만 직접 지정하던 날짜에서 가져옵니다 */
    var s = $('#recStart') ? $('#recStart').value : '', e = $('#recEnd') ? $('#recEnd').value : '';
    if(mSel && !(trip.flexMonth && flexMonthOptions(trip.flexMonth).some(function(o){ return o.value === trip.flexMonth; }))){
      if(s){
        var sm = s.slice(0, 7);
        if(flexMonthOptions(sm).some(function(o){ return o.value === sm; })) mSel.value = sm;
      }
    }
    if(nInp && trip.flexNights == null && s && e && e >= s){
      nInp.value = clamp(Math.round((parseISO(e) - parseISO(s)) / 86400000), 0, 30);
    }
    trip.dateMode = 'flex';
    trip.flexMonth = mSel && mSel.value ? mSel.value : flexMonthOf(trip);
    trip.flexNights = (nInp && nInp.value !== '') ? clamp(Math.round(num(nInp.value)), 0, 30) : flexNightsOf(trip);
    syncFlexNightsUi();
  } else {
    trip.dateMode = 'fixed';
    trip.flexMonth = mSel && mSel.value ? mSel.value : (trip.flexMonth || '');
    var nv = nInp ? nInp.value : '';
    trip.flexNights = nv !== '' ? clamp(Math.round(num(nv)), 0, 30) : (trip.flexNights != null ? trip.flexNights : null);
  }
  fixedPane.classList.toggle('hidden', mode !== 'fixed');
  flexPane.classList.toggle('hidden', mode !== 'flex');
  Array.prototype.forEach.call(document.querySelectorAll('#recDateMode button'), function(b){
    var on = b.getAttribute('data-mode') === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if(hint) hint.textContent = mode === 'flex' ? '여행 월과 박수만 고르면 AI가 항공권·숙소 가격이 가장 유리한 출발~귀국 날짜를 추천해 드립니다.' : '출발일·도착일을 직접 지정합니다. 월과 일수만 골라 항공권 가성비 날짜를 추천받을 수도 있어요.';
  updateRecFlexBadge();
  if(mode === 'flex'){ trip.dateMode = 'flex'; trip.flexMonth = $('#recFlexMonth') ? $('#recFlexMonth').value : trip.flexMonth; trip.flexNights = $('#recFlexNightsNum') && $('#recFlexNightsNum').value !== '' ? clamp(Math.round(num($('#recFlexNightsNum').value)), 0, 30) : trip.flexNights; }
  touchTrip(trip);
  toast(mode === 'flex' ? '월·일수 선택 모드로 바꿨습니다. 월과 박수를 고르고 AI 추천을 받아 보세요.' : '날짜 직접 지정 모드로 바꿨습니다.', 'ok');
}
function updateRecFlexBadge(){
  var badge = $('#recFlexBadge'); if(!badge) return;
  var fm = $('#recFlexMonth') ? $('#recFlexMonth').value : '', nv = $('#recFlexNightsNum') ? $('#recFlexNightsNum').value : '';
  var n = clamp(Math.round(num(nv)), 0, 30);
  badge.textContent = n + '박 ' + (n + 1) + '일 · ' + flexMonthLabel(fm);
  var hint = $('#recFlexNightsHint'); if(hint) hint.textContent = n + '박 ' + (n + 1) + '일 여행';
}
function syncFlexNightsUi(){
  var nInp = $('#recFlexNightsNum'); if(!nInp) return;
  var n = clamp(Math.round(num(nInp.value)), 0, 30);
  nInp.value = n;
  Array.prototype.forEach.call(document.querySelectorAll('#recFlexNightsChips .chip'), function(b){
    var on = +b.getAttribute('data-nights') === n;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  updateRecFlexBadge();
}
function setRecFlexNights(n){
  var nInp = $('#recFlexNightsNum'); if(!nInp) return;
  nInp.value = clamp(Math.round(+n || 0), 0, 30);
  syncFlexNightsUi();
  var trip = getTrip();
  if(trip){ trip.dateMode = 'flex'; trip.flexMonth = $('#recFlexMonth') ? $('#recFlexMonth').value : flexMonthOf(trip); trip.flexNights = clamp(Math.round(+n || 0), 0, 30); touchTrip(trip); }
}
function onKeyDown(e){
  if(e.key === 'Escape' && MODAL){ closeModal(); return; }
  var t = e.target;
  if((e.key === 'Enter' || e.key === ' ') && t && t.id === 'tfImportDrop'){
    e.preventDefault(); var tfi = $('#tfImportInput'); if(tfi) tfi.click(); return;
  }
  if(e.key === 'Enter' && t && t.classList && t.classList.contains('js-ck-quick')){
    e.preventDefault(); quickAddCheck(t.dataset.cat); return;
  }
  if(e.key === 'Enter' && t && t.id === 'tripBtn'){ openTripMenu(); return; }
  if(e.key === 'Enter' && t && (t.id === 'setAiKey' || t.id === 'setAiModel')){ saveAiKeyFromSettings(false); return; }
  if(e.key === 'Enter' && t && t.id === 'setTok'){ saveTokenFromSettings(); return; }
}

/* ------------------------------ 새 여행 만들기: 타 AI 일정표 파일 읽기 ------------------------------ */
async function handleTripFormImportFile(file){
  if(!MODAL || MODAL.kind !== 'tripForm' || !file) return;
  var old = MODAL.data.import || {};
  var seq = (old.fileSeq || 0) + 1;
  var pasteEl0 = $('#tfImportText');
  var keepPasted = pasteEl0 ? pasteEl0.value : (old.pasted || '');
  MODAL.data.import = { fileSeq: seq, state:'parsing', name: file.name, size: file.size, kind: detectKind(file), mime: file.type || '', msg:'여는 중…', pasted: keepPasted };
  updateTripImportDom();
  try{
    var r = await parseFileContent(file, function(m){
      if(!MODAL || MODAL.kind !== 'tripForm' || !MODAL.data.import || MODAL.data.import.fileSeq !== seq) return;
      MODAL.data.import.msg = m;
      var fi = $('#tfImportFileInfo'); if(fi) fi.innerHTML = tfImportFileInfoHtml(MODAL.data.import);
    });
    if(!MODAL || MODAL.kind !== 'tripForm' || !MODAL.data.import || MODAL.data.import.fileSeq !== seq) return;
    var cur = MODAL.data.import;
    var ta = $('#tfImportText'); if(ta) cur.pasted = ta.value;
    cur.state = 'ready'; cur.kind = r.kind; cur.text = r.text || ''; cur.textLen = (r.text || '').length;
    cur.preview = r.preview || null; cur.thumb = r.thumb || null; cur.note = r.note || ''; cur.status = r.status || '';
    cur.original = file; cur.mime = file.type || ''; cur.name = file.name; cur.size = file.size;
    updateTripImportDom();
    if(cur.textLen > 0) toast('"' + file.name + '"에서 텍스트 ' + NF(cur.textLen) + '자를 읽었습니다.', 'ok');
    else toast('"' + file.name + '" 파일을 첨부했습니다.' + (cur.note ? ' ' + cur.note : ''), 'info');
  }catch(e){
    if(!MODAL || MODAL.kind !== 'tripForm' || !MODAL.data.import || MODAL.data.import.fileSeq !== seq) return;
    var c2 = MODAL.data.import;
    var ta2 = $('#tfImportText'); if(ta2) c2.pasted = ta2.value;
    c2.state = 'err'; c2.msg = (e && e.message) || '파일을 읽지 못했습니다.';
    c2.original = file; c2.name = file.name; c2.size = file.size; c2.mime = file.type || '';
    updateTripImportDom();
    toast(c2.msg, 'err');
  }
}

/* ------------------------------ 여행 동작 ------------------------------ */
function switchTrip(id){
  if(!tripById(id)) return;
  ST.activeTripId = id;
  ST.updatedAt = now();
  saveLocal(); schedulePush();
  UI.dayFilter = 'all';
  var t = getTrip();
  UI.recStyles = (t && t.style) ? t.style.slice() : [];
  closeModal(); renderAll();
  toast('"' + (t ? t.name : '') + '"(으)로 전환했습니다.', 'ok');
}
function loadSampleTrip(){
  var t = sampleTrip();
  ST.trips.push(t); ST.activeTripId = t.id; ST.updatedAt = now();
  saveLocal(); schedulePush();
  UI.view = 'home'; UI.dayFilter = 'all'; UI.recStyles = t.style.slice(); saveUi();
  closeModal(); renderAll();
  toast('샘플 여행(이시가키 2박 3일)을 불러왔습니다. 자유롭게 수정해 보세요.', 'ok');
}
function deleteTripConfirm(id){
  var t = tripById(id); if(!t) return;
  askConfirm('여행 삭제', '"' + t.name + '" 여행을 삭제할까요?\n일정·비용·준비물·자료함 목록이 함께 삭제됩니다(되돌릴 수 없음).', '삭제', function(){
    ST.trips = ST.trips.filter(function(x){ return x.id !== id; });
    ST.deleted.push({ id: id, at: now() });
    if(ST.activeTripId === id){ ST.activeTripId = ST.trips[0] ? ST.trips[0].id : null; UI.dayFilter = 'all'; }
    ST.updatedAt = now(); saveLocal(); schedulePush();
    closeModal(); renderAll();
    toast('여행을 삭제했습니다.');
  }, true);
}
function confirmDeleteTripFromForm(id){
  var t = tripById(id); if(!t) return;
  var prev = MODAL; /* tripForm */
  askConfirm('여행 삭제', '"' + t.name + '" 여행을 삭제할까요?\n일정·비용·준비물·자료함 목록이 함께 삭제됩니다(되돌릴 수 없음).', '삭제', function(){
    ST.trips = ST.trips.filter(function(x){ return x.id !== id; });
    ST.deleted.push({ id: id, at: now() });
    if(ST.activeTripId === id){ ST.activeTripId = ST.trips[0] ? ST.trips[0].id : null; UI.dayFilter = 'all'; }
    ST.updatedAt = now(); saveLocal(); schedulePush();
    closeModal(); renderAll();
    toast('여행을 삭제했습니다.');
  }, true);
  if(MODAL && MODAL.data) MODAL.data.prev = prev; /* 취소 시 폼으로 복귀 */
}

/* ------------------------------ 일정 동작 ------------------------------ */
function findItem(id){
  var trip = getTrip(); if(!trip) return null;
  return trip.items.filter(function(it){ return it.id === id; })[0] || null;
}
function moveItemAct(id, dir){
  var trip = getTrip(); if(!trip) return;
  var idx = trip.items.findIndex(function(it){ return it.id === id; });
  if(idx < 0) return;
  var it = trip.items[idx];
  var sameIdx = [];
  trip.items.forEach(function(x, i){ if(x.day === it.day) sameIdx.push(i); });
  var pos = sameIdx.indexOf(idx), tgt = pos + dir;
  if(tgt < 0 || tgt >= sameIdx.length){ toast(dir < 0 ? '이 일차의 첫 일정입니다.' : '이 일차의 마지막 일정입니다.'); return; }
  var j = sameIdx[tgt];
  var tmp = trip.items[j]; trip.items[j] = trip.items[idx]; trip.items[idx] = tmp;
  touchTrip(trip);
  renderView();
}
function deleteItemConfirm(id){
  var trip = getTrip(); if(!trip) return;
  var it = findItem(id); if(!it) return;
  askConfirm('일정 삭제', '"' + it.title + '" 일정을 삭제할까요?', '삭제', function(){
    trip.items = trip.items.filter(function(x){ return x.id !== id; });
    touchTrip(trip); renderAll(); toast('일정을 삭제했습니다.');
  }, true);
}

/* ------------------------------ 비용·준비물 동작 ------------------------------ */
function toggleCostStatus(id){
  var trip = getTrip(); if(!trip) return;
  var c = trip.costs.filter(function(x){ return x.id === id; })[0]; if(!c) return;
  c.status = c.status === '결제완료' ? '예정' : '결제완료';
  touchTrip(trip); renderView();
}
function deleteCostConfirm(id){
  var trip = getTrip(); if(!trip) return;
  var c = trip.costs.filter(function(x){ return x.id === id; })[0]; if(!c) return;
  askConfirm('비용 항목 삭제', '"' + c.label + '" 항목을 삭제할까요?', '삭제', function(){
    trip.costs = trip.costs.filter(function(x){ return x.id !== id; });
    touchTrip(trip); renderAll(); toast('비용 항목을 삭제했습니다.');
  }, true);
}
function quickAddCheck(cat){
  var trip = getTrip(); if(!trip) return;
  var input = $$('.js-ck-quick').filter(function(el){ return el.dataset.cat === cat; })[0];
  if(!input) return;
  var text = input.value.trim();
  if(!text){ input.focus(); return; }
  if(CHECK_CATS.indexOf(cat) < 0) cat = '여권·서류';
  trip.checklist.push(normCheck({ id: uid('ck'), cat: cat, text: text, done:false }));
  input.value = '';
  touchTrip(trip); renderView(); renderTabs();
  /* 같은 분류 입력칸에 포커스 유지 */
  var again = $$('.js-ck-quick').filter(function(el){ return el.dataset.cat === cat; })[0];
  if(again) again.focus();
}
function deleteCheckConfirm(id){
  var trip = getTrip(); if(!trip) return;
  var c = trip.checklist.filter(function(x){ return x.id === id; })[0]; if(!c) return;
  askConfirm('준비물 삭제', '"' + c.text + '" 준비물을 삭제할까요?', '삭제', function(){
    trip.checklist = trip.checklist.filter(function(x){ return x.id !== id; });
    touchTrip(trip); renderAll(); toast('준비물을 삭제했습니다.');
  }, true);
}
function markAllChecksDone(){
  var trip = getTrip(); if(!trip) return;
  trip.checklist.forEach(function(c){ c.done = true; });
  touchTrip(trip); renderAll(); toast('모든 준비물을 완료 표시했습니다. 🎉', 'ok');
}

/* ------------------------------ 설정: AI ------------------------------ */
function toggleEye(id){
  var el = $('#' + id); if(!el) return;
  el.type = el.type === 'password' ? 'text' : 'password';
}
function switchEngine(eng){
  if(!MODAL || MODAL.kind !== 'settings') return;
  eng = eng === 'gemini' ? 'gemini' : 'groq';
  var keyEl = $('#setAiKey'), modelEl = $('#setAiModel');
  var cur = CFG.engine === 'gemini' ? 'gemini' : 'groq';
  if(keyEl){
    var v = keyEl.value.trim();
    if(v && !/^(ghp_|github_pat_)/i.test(v)) CFG.keys[cur] = v;
  }
  if(modelEl) CFG.models[cur] = modelEl.value.trim();
  CFG.engine = eng;
  saveCfg();
  renderModal();
  updateSettingsSyncView();
  settingsMsg('setAiStatus', 'info', '엔진을 <b>' + engineLabel(eng) + '</b>(으)로 바꿨습니다. ' + (keyOf(eng) ? '저장된 키가 있습니다. [AI 연결 테스트]로 확인해 보세요.' : '키를 입력하고 [AI 키 저장]을 눌러 주세요.'));
}
function saveAiKeyFromSettings(silent){
  if(!MODAL || MODAL.kind !== 'settings') return false;
  var eng = CFG.engine === 'gemini' ? 'gemini' : 'groq';
  var keyEl = $('#setAiKey'), modelEl = $('#setAiModel');
  var val = keyEl ? keyEl.value.trim() : '';
  var modelVal = modelEl ? modelEl.value.trim() : '';
  if(/^(ghp_|github_pat_|gho_|ghs_)/i.test(val)){
    settingsMsg('setAiStatus', 'warn', '🔐 지금 넣은 값은 <b>GitHub 동기화 토큰</b>입니다. AI API 키 칸이 아니라 <b>아래 GitHub 동기화 토큰</b> 칸에 넣어 주세요.<br><span class="tiny">Groq 키는 gsk_, Gemini 키는 AIza로 시작합니다.</span>');
    if(!silent) toast('그 값은 GitHub 토큰입니다. 아래 GitHub 동기화 토큰 칸에 넣어 주세요.', 'warn');
    return false;
  }
  if(/^AIza/i.test(val) && eng !== 'gemini'){
    CFG.keys.gemini = val; CFG.models.gemini = modelVal; CFG.engine = 'gemini'; CFG.keysUpdatedAt = new Date().toISOString(); saveCfg();
    renderModal(); updateSettingsSyncView();
    settingsMsg('setAiStatus', 'ok', '✦ 입력한 키는 <b>Gemini</b> 키(AIza…)라서 엔진을 Gemini로 바꿔 저장했습니다. [AI 연결 테스트]로 확인해 보세요.');
    pushApiKeys(true);
    return true;
  }
  if(/^gsk_/i.test(val) && eng !== 'groq'){
    CFG.keys.groq = val; CFG.models.groq = modelVal; CFG.engine = 'groq'; CFG.keysUpdatedAt = new Date().toISOString(); saveCfg();
    renderModal(); updateSettingsSyncView();
    settingsMsg('setAiStatus', 'ok', '⚡ 입력한 키는 <b>Groq</b> 키(gsk_…)라서 엔진을 Groq으로 바꿔 저장했습니다. [AI 연결 테스트]로 확인해 보세요.');
    pushApiKeys(true);
    return true;
  }
  var changed = false;
  if(val){ CFG.keys[eng] = val; CFG.keysUpdatedAt = new Date().toISOString(); changed = true; }
  if(CFG.models[eng] !== modelVal){ CFG.models[eng] = modelVal; changed = true; }
  if(!changed && !keyOf(eng)){
    settingsMsg('setAiStatus', 'warn', '키가 비어 있습니다. ' + (eng === 'groq' ? 'console.groq.com/keys' : 'aistudio.google.com/apikey') + ' 에서 발급한 키를 넣어 주세요.');
    return false;
  }
  saveCfg();
  if(val) pushApiKeys(true);
  if(!silent){
    var warnFmt = val && !/^(gsk_|AIza)/i.test(val) ? '<br><span class="tiny">참고: Groq 키는 보통 gsk_, Gemini 키는 AIza로 시작합니다. 저장은 했으니 연결 테스트로 확인해 보세요.</span>' : '';
    settingsMsg('setAiStatus', 'ok', '✓ AI ' + engineLabel(eng) + ' 설정을 저장했습니다.' + (val ? ' 이제 [AI 연결 테스트]로 확인해 보세요.' : '') + warnFmt);
    toast('AI 설정을 저장했습니다.', 'ok');
  }
  return true;
}
function deleteAiKeyConfirm(){
  if(!MODAL || MODAL.kind !== 'settings') return;
  var eng = CFG.engine === 'gemini' ? 'gemini' : 'groq';
  askConfirm('AI 키 삭제', engineLabel(eng) + ' API 키를 이 브라우저에서 삭제할까요?\n(비공개 저장소 shared/api-keys.json의 키는 다른 앱이 쓸 수 있어 지우지 않습니다.)', '삭제', function(){
    CFG.keys[eng] = ''; CFG.keysUpdatedAt = new Date().toISOString(); saveCfg();
    renderModal(); updateSettingsSyncView();
    settingsMsg('setAiStatus', 'info', engineLabel(eng) + ' 키를 이 브라우저에서 삭제했습니다.');
  }, true);
}
function showTestResult(cls, html){
  if(MODAL && MODAL.kind === 'settings'){ settingsMsg('setAiStatus', cls, html); return; }
  var el = $('#aiTestOut');
  if(el) el.innerHTML = '<div class="ai-status ' + cls + '">' + html + '</div>';
}
async function doAiTest(){
  var eng = activeEngine();
  if(!eng){
    showTestResult('warn', '🔑 AI API 키가 없습니다. 설정에서 Groq 또는 Gemini 키를 먼저 등록해 주세요.');
    return;
  }
  showTestResult('info', '⏳ ' + engineLabel(eng) + ' 연결을 확인하고 있어요… (최대 40초)');
  try{
    var r = await aiTestConnection();
    showTestResult('ok', '✅ <b>' + engineLabel(r.engine) + ' 연결 성공</b> · 모델 ' + esc(r.model) + ' · 응답: “' + esc(r.text || '연결됨') + '”');
    toast(engineLabel(r.engine) + ' 연결 테스트 성공', 'ok');
  }catch(e){
    var msg = errText(e);
    showTestResult('err', '⚠️ ' + esc(msg));
    toast(msg, 'err');
  }
}

/* ------------------------------ 설정: GitHub 동기화 ------------------------------ */
function setSyncDetail(cls, html){
  var el = $('#setSyncStatus'); if(!el) return;
  el.className = 'set-status ' + cls; el.innerHTML = html;
}
function saveTokenFromSettings(){
  if(!MODAL || MODAL.kind !== 'settings') return;
  var el = $('#setTok');
  var val = el ? el.value.trim() : '';
  if(val){
    if(/^(gsk_|AIza)/.test(val)){
      setSyncDetail('warn', '🔑 지금 넣은 값은 AI API 키입니다. 위의 <b>AI API 키</b> 칸에 넣어 주세요. 여기에는 <b>GitHub 토큰(ghp_…)</b>을 넣습니다.');
      toast('그 값은 AI API 키입니다. 위 AI API 키 칸에 넣어 주세요.', 'warn');
      return;
    }
    if(!/^(ghp_|github_pat_|gho_|ghs_)/i.test(val)){
      setSyncDetail('warn', 'GitHub 토큰은 보통 <b>ghp_</b> 또는 <b>github_pat_</b>로 시작합니다. 값을 확인해 주세요.');
      toast('ghp_ 또는 github_pat_로 시작하는 GitHub 토큰을 넣어 주세요.', 'warn');
      return;
    }
    CFG.token = val; saveCfg();
    try{ localStorage.setItem(TOKEN_KEY, val); }catch(e){}
    if(el) el.value = '';
  }
  if(!ghToken()){
    setSyncDetail('warn', '토큰을 입력해 주세요. 피클 PC에 등록한 토큰이 있으면 자동으로 인식합니다.');
    return;
  }
  verifyAndSync();
}
async function verifyAndSync(){
  setSync('busy', '연결 확인 중…');
  if(MODAL && MODAL.kind === 'settings') setSyncDetail('info', '⏳ 저장소 연결을 확인하고 동기화하는 중…');
  try{
    var res = await ghGetFile(GH.statePath);
    if(!res.absent && res.json){
      var remote = normState(res.json);
      ST = mergeStates(ST, remote);
      saveLocal();
    }
    await pushState(false);
    if(typeof pullApiKeys === 'function') await pullApiKeys(true);
    if(typeof pushApiKeys === 'function') await pushApiKeys(true);
    renderAll();
    if(MODAL && MODAL.kind === 'settings'){ renderModal(); updateSettingsSyncView(); settingsMsg('setAiStatus', 'ok', '✓ GitHub 동기화 토큰을 저장했습니다.'); }
    toast('GitHub 비공개 저장소에 연결했습니다. 여행 정보를 동기화했어요.', 'ok');
  }catch(e){
    setSync('error', e && e.message || '연결 실패');
    if(MODAL && MODAL.kind === 'settings') updateSettingsSyncView();
    toast(ghErrText(e), 'err');
  }
}
async function syncNowFromSettings(){
  var el = $('#setTok');
  if(el && el.value.trim()){ saveTokenFromSettings(); return; }
  if(!ghToken()){
    setSyncDetail('warn', 'GitHub 토큰을 먼저 입력해 주세요. 피클 PC 토큰(picklePc.token.v1)이 있으면 자동으로 인식됩니다.');
    return;
  }
  setSyncDetail('info', '⏳ 저장소와 동기화하는 중…');
  var ok1 = await pullState(true);
  var ok2 = await pushState(false);
  if(MODAL && MODAL.kind === 'settings') updateSettingsSyncView();
  renderAll();
}
function deleteTokenConfirm(){
  if(!MODAL || MODAL.kind !== 'settings') return;
  askConfirm('토큰 삭제', '이 브라우저에서 GitHub 동기화 토큰을 삭제할까요?\n(피클 PC와 공유하는 localStorage 토큰도 함께 지워집니다. 저장소의 여행 데이터는 그대로 남습니다.)', '삭제', function(){
    CFG.token = ''; saveCfg();
    try{ localStorage.removeItem(TOKEN_KEY); }catch(e){}
    SYNC.state = 'off'; SYNC.msg = ''; SYNC.at = 0;
    renderModal(); updateSettingsSyncView(); renderHeader();
    toast('동기화 토큰을 삭제했습니다. 이제 이 브라우저에만 저장됩니다.');
  }, true);
}
function exportTripJson(){
  var trip = getTrip(); if(!trip){ toast('내보낼 여행이 없습니다.', 'warn'); return; }
  var blob = new Blob([JSON.stringify(trip, null, 2)], { type:'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a'); a.href = url; a.download = (trip.name || 'trip').replace(/[\\/:*?"<>|]/g, '_') + '.json';
  document.body.appendChild(a); a.click();
  setTimeout(function(){ try{ document.body.removeChild(a); URL.revokeObjectURL(url); }catch(e){} }, 1500);
  toast('현재 여행을 JSON 파일로 내보냈습니다.', 'ok');
}
function resetAllConfirm(){
  askConfirm('전체 초기화', '이 브라우저에 저장된 여행 보드의 모든 데이터(여행·설정·자료함 파일)를 지울까요?\n비공개 저장소에 동기화된 데이터는 유지되며, 토큰이 있으면 다시 불러옵니다.', '전체 초기화', function(){
    try{ localStorage.removeItem(LS_STATE); localStorage.removeItem(LS_CFG); localStorage.removeItem(LS_UI); }catch(e){}
    try{ indexedDB.deleteDatabase(IDB_NAME); }catch(e){}
    ST = { version:1, app:APP, updatedAt:0, activeTripId:null, trips:[], deleted:[] };
    CFG = { engine:'groq', keys:{ groq:'', gemini:'' }, models:{ groq:'', gemini:'' }, token:'', keysUpdatedAt:'' };
    UI.view = 'home'; UI.dayFilter = 'all'; UI.recStyles = [];
    SYNC.state = 'off'; SYNC.at = 0; SYNC.msg = '';
    closeModal(); renderAll();
    toast('이 브라우저의 데이터를 초기화했습니다.');
  }, true);
}

/* ------------------------------ 시작 ------------------------------ */
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
