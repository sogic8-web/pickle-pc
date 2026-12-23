/* =========================================================================
   명함첩 · ui.js
   명함첩 목록(초성 검색·그룹·정렬) · 스캔/확인 폼 · 상세 시트 · 그룹/내보내기 · 설정
   ========================================================================= */
'use strict';

var UI = { view: 'cards', q: '', group: 'all', sort: 'recent', detailId: null, detailSide: 'front', groupEditMode: false };
var EDIT = null;        /* 편집/확인 중인 명함 {mode, cardId, queueId, fields, front, back, ocrFront, ocrBack, engine, label, errors, groupId, metDate, metPlace, busy} */
var MYED = null;        /* 내 명함 등록/수정 시트 상태 {fields, front, back, ocrFront, ocrBack, engine, label, errors, ocrRunning, busy} */
var PHOTO_PICK = null;  /* 사진 선택 대상 { context:'detail'|'my', cardId, side:'front'|'back' } */
var PHOTO_BUSY = null;  /* 상세 시트 사진 업로드·OCR 진행 상태 { cardId, side, step } */
var SCAN = { queue: [], busy: false, lastApiAt: 0 };
var PICK_TARGET = 'back';
var TOAST_TIMER = null;
var CROP = null;        /* v7: 명함 영역 자르기 모달 상태 { srcUrl, img, quad, found, handlers, busy, drag, layout } */
var SHARE = null;       /* v9: 내 명함 전달 시트 상태 { gen, c, text, dataUrl, loading, file } */
var SHARE_GEN = 0;
var CROP_PAD = 22;      /* 꼭짓점 핸들이 사진 모서리에서 잘리지 않도록 두는 여백(px) */
var CROP_HANDLE_HIT = 26; /* 손가락 터치용 꼭짓점 히트 반경(px) — 지름 52px */

var ICONS = {
  phone: '<path d="M6.6 3.8h2.6l1.4 3.6-2 1.4a11.4 11.4 0 0 0 5.2 5.2l1.4-2 3.6 1.4v2.6a2 2 0 0 1-2.2 2C10.4 18.2 5.8 13.6 4.6 6a2 2 0 0 1 2-2.2Z"/>',
  message: '<path d="M4 5.6h16a1.6 1.6 0 0 1 1.6 1.6v8.2a1.6 1.6 0 0 1-1.6 1.6H10l-4.4 3.4V17H4a1.6 1.6 0 0 1-1.6-1.6V7.2A1.6 1.6 0 0 1 4 5.6Z"/>',
  mail: '<rect x="3" y="5.4" width="18" height="13.2" rx="2.2"/><path d="m3.6 7 8.4 6 8.4-6"/>',
  mapPin: '<path d="M12 21s6.4-5.4 6.4-10.2A6.4 6.4 0 0 0 5.6 10.8C5.6 15.6 12 21 12 21Z"/><circle cx="12" cy="10.6" r="2.3"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2"/><path d="M12 3.4c2.4 2.5 3.6 5.4 3.6 8.6s-1.2 6.1-3.6 8.6c-2.4-2.5-3.6-5.4-3.6-8.6S9.6 5.9 12 3.4Z"/>',
  copy: '<rect x="8.6" y="8.6" width="11" height="11" rx="2"/><path d="M15.4 5.4H6.4a2 2 0 0 0-2 2v9"/>',
  download: '<path d="M12 4v11"/><path d="m7.6 10.6 4.4 4.4 4.4-4.4"/><path d="M4.6 19h14.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  folder: '<path d="M3.4 7.4a1.8 1.8 0 0 1 1.8-1.8h4l1.8 2h7.8a1.8 1.8 0 0 1 1.8 1.8v7.4a1.8 1.8 0 0 1-1.8 1.8H5.2a1.8 1.8 0 0 1-1.8-1.8V7.4Z"/>',
  edit: '<path d="M4.4 19.6h3.8L19 8.8l-3.8-3.8L4.4 15.8v3.8Z"/><path d="m13.6 6.6 3.8 3.8"/>',
  trash: '<path d="M4.6 7h14.8"/><path d="M9 7V4.8h6V7"/><path d="m6.4 7 .8 12.2h9.6L17.6 7"/><path d="M10.2 10.6v5.4M13.8 10.6v5.4"/>',
  sync: '<path d="M19.4 12a7.4 7.4 0 0 1-12.6 5.2"/><path d="M4.6 12a7.4 7.4 0 0 1 12.6-5.2"/><path d="M17.2 3.8v3.4h-3.4"/><path d="M6.8 20.2v-3.4h3.4"/>',
  card: '<rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.8"/><circle cx="8" cy="11" r="1.9"/><path d="M4.9 16.1c.5-1.5 1.7-2.3 3.1-2.3s2.6.8 3.1 2.3"/><path d="M14.2 9.6h4.4"/><path d="M14.2 12.6h4.4"/>',
  check: '<path d="m5 12.6 4.4 4.4L19 7.4"/>',
  user: '<circle cx="12" cy="8.4" r="3.4"/><path d="M5.4 19.2c.8-3 3.2-4.8 6.6-4.8s5.8 1.8 6.6 4.8"/>',
  qr: '<rect x="3.4" y="3.4" width="6.4" height="6.4" rx="1"/><rect x="14.2" y="3.4" width="6.4" height="6.4" rx="1"/><rect x="3.4" y="14.2" width="6.4" height="6.4" rx="1"/><path d="M14.2 14.2h2.8v2.8h-2.8z"/><path d="M17.8 17.8h2.8v2.8h-2.8z"/><path d="M14.2 20.6h.01"/><path d="M20.6 14.2v.01"/><rect x="6.2" y="6.2" width="1" height="1" rx=".2"/><rect x="17" y="6.2" width="1" height="1" rx=".2"/><rect x="6.2" y="17" width="1" height="1" rx=".2"/>',
  share: '<circle cx="18" cy="5.4" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.6" r="2.5"/><path d="m8.2 10.8 7.6-4.2"/><path d="m8.2 13.2 7.6 4.2"/>',
  camera: '<path d="M4 8.6h2.6l1.3-2.2h8.2l1.3 2.2H20a1.6 1.6 0 0 1 1.6 1.6v7.6A1.6 1.6 0 0 1 20 19.4H4a1.6 1.6 0 0 1-1.6-1.6v-7.6A1.6 1.6 0 0 1 4 8.6Z"/><circle cx="12" cy="13.4" r="3.4"/>',
  image: '<rect x="3" y="4.4" width="18" height="15.2" rx="2.4"/><circle cx="8.4" cy="9.6" r="1.6"/><path d="m3.6 17 5-4.6 3.6 3.2 3-2.6 5.2 4.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.4"/><path d="M12 7.6h.01"/>'
};
function icon(name, cls) {
  var g = ICONS[name] || ICONS.card;
  return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + g + '</svg>';
}

/* v6: 명함 사진 자리는 원색 아바타 대신 흰/연회색 종이 톤의 미니 명함으로 표시한다 */
function initials(name) {
  var s = String(name || '').trim();
  if (!s) return '?';
  return s.slice(0, 1).toUpperCase();
}

/* ------------------------------ 토스트 ------------------------------ */
function toast(msg, isErr) {
  var el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.className = 'show' + (isErr ? ' err' : '');
  if (TOAST_TIMER) clearTimeout(TOAST_TIMER);
  TOAST_TIMER = setTimeout(function () { el.classList.remove('show'); }, 2600);
}

/* ------------------------------ 뷰 전환 ------------------------------ */
function switchView(name) {
  if (['cards', 'scan', 'groups', 'settings'].indexOf(name) < 0) name = 'cards';
  if (name !== 'groups') UI.groupEditMode = false;
  UI.view = name;
  $$('.view').forEach(function (v) { v.hidden = true; });
  var v = $('#view-' + name);
  if (v) v.hidden = false;
  $$('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-view') === name); });
  if (name === 'cards') renderCards();
  else if (name === 'scan') renderScan();
  else if (name === 'groups') renderGroups();
  else if (name === 'settings') renderSettingsView();
  try { window.scrollTo(0, 0); } catch (e) { }
}

/* 하단 '명함첩' 탭 · 상단 '명함첩' 로고를 누르면 그룹 필터·검색어를 비우고
   열려 있는 시트를 닫아 처음 화면(전체 N)으로 되돌린다.
   (그룹 탭에서 특정 그룹을 눌러 들어오는 goToGroup 경로는 이 함수를 쓰지 않는다) */
function goCardsHome() {
  UI.group = 'all';
  UI.q = '';
  var q = $('#q'); if (q) q.value = '';
  var qClear = $('#qClear'); if (qClear) qClear.hidden = true;
  var sheet = $('#sheet'); if (sheet && !sheet.hidden) closeDetail();
  var editor = $('#editor'); if (editor && !editor.hidden) closeEditor();
  var myEditor = $('#myEditor'); if (myEditor && !myEditor.hidden) closeMyEditor();
  var picker = $('#photoPicker'); if (picker && !picker.hidden) closePhotoPicker();
  var qr = $('#qrModal'); if (qr && !qr.hidden) closeMyQr();
  var share = $('#shareModal'); if (share && !share.hidden) closeShareSheet();
  var cm = $('#cropModal'); if (cm && !cm.hidden) closeCropModal(true);
  switchView('cards');
  try { window.scrollTo(0, 0); } catch (e) { }
  renderCards();
}

/* ------------------------------ 동기화 상태 UI ------------------------------ */
function updateSyncUI() {
  var tok = hasToken();
  var banner = $('#localBanner');
  if (banner) banner.hidden = tok;
  var st = $('#topStatus'), txt = $('#topStatusText');
  if (st && txt) {
    st.classList.remove('on', 'err', 'busy');
    if (!tok) { txt.textContent = '기기 저장'; }
    else if (SYNC.busy) { st.classList.add('busy'); txt.textContent = '동기화 중…'; }
    else if (SYNC.status === 'error') { st.classList.add('err'); txt.textContent = '동기화 오류'; }
    else if (SYNC.status === 'pending') { st.classList.add('busy'); txt.textContent = '저장 대기'; }
    else if (SYNC.status === 'synced') { st.classList.add('on'); txt.textContent = '동기화됨'; }
    else { st.classList.add('on'); txt.textContent = '연결됨'; }
  }
  renderSettingsStatus();
  renderEngineStatus();
}

/* ------------------------------ 명함첩 ------------------------------ */
function renderCards() {
  renderMyCard();
  if (UI.group !== 'all' && !STATE.groups.some(function (g) { return g.id === UI.group; })) UI.group = 'all';
  var activeG = UI.group !== 'all' ? groupById(UI.group) : null;
  var gf = $('#groupFilter');
  if (gf) {
    if (activeG) {
      gf.setAttribute('aria-pressed', 'true');
      gf.setAttribute('aria-label', activeG.name + ' 그룹 필터 — 탭하면 전체 보기');
      gf.innerHTML = '<span class="gname">' + esc(activeG.name) + '</span><span class="n">' + groupCount(activeG.id) + '</span><span class="x" aria-hidden="true">×</span>';
    } else {
      gf.setAttribute('aria-pressed', 'false');
      gf.setAttribute('aria-label', '전체 명함 보기');
      gf.innerHTML = '전체<span class="n">' + STATE.cards.length + '</span>';
    }
  }
  var sortSel = $('#sortSel');
  if (sortSel && sortSel.value !== UI.sort) sortSel.value = UI.sort;
  var list = visibleCards({ q: UI.q, group: UI.group, sort: UI.sort });
  var wrap = $('#cardList');
  var empty = $('#listEmpty');
  if (!wrap) return;
  if (!list.length) {
    wrap.innerHTML = '';
    if (empty) {
      empty.hidden = false;
      if (!STATE.cards.length) {
        $('#emptyTitle').textContent = '아직 명함이 없습니다';
        $('#emptyDesc').innerHTML = '명함을 촬영하면 이름·회사·전화번호를<br>자동으로 읽어 정리해 드립니다.';
        $('#emptyActions').hidden = false;
      } else {
        $('#emptyTitle').textContent = '조건에 맞는 명함이 없습니다';
        $('#emptyDesc').textContent = '검색어나 그룹 필터를 바꿔 보세요.';
        $('#emptyActions').hidden = true;
      }
    }
    return;
  }
  if (empty) empty.hidden = true;
  wrap.innerHTML = list.map(cardRowHtml).join('');
  hydrateThumbs();
}
function cardRowHtml(c) {
  var path = c.front || '';
  var cached = path ? imgGet(path) : '';
  var thumb = cached
    ? '<img src="' + esc(cached) + '" alt="">'
    : '<div class="avatar">' + esc(initials(c.name || c.company)) + '</div>';
  var meta = [c.dept, groupName(c.groupId)].filter(Boolean).join(' · ');
  /* v6: 정보(왼쪽) → 명함 사진(오른쪽, 9:5 명함 비율) 순서 */
  return '<article class="bcard" data-id="' + esc(c.id) + '" data-open="' + esc(c.id) + '" role="button" tabindex="0" aria-label="' + esc((c.name || '명함') + ' 상세 보기') + '">' +
    '<div class="bc-main">' +
    '<div class="bc-name-row"><span class="bc-name">' + esc(c.name || '(이름 없음)') + '</span>' +
    (c.title ? '<span class="bc-title">' + esc(c.title) + '</span>' : '') + '</div>' +
    (c.company ? '<div class="bc-company">' + esc(c.company) + '</div>' : '') +
    '<div class="bc-meta">' + esc(meta) + '</div>' +
    '</div>' +
    '<div class="bc-thumb ' + (cached ? 'has-img' : 'is-empty') + '"' + (path && !cached ? ' data-img="' + esc(path) + '"' : '') + '>' + thumb + '</div>' +
    '</article>';
}
function hydrateThumbs() {
  $$('.bc-thumb[data-img]').forEach(function (el) {
    var path = el.getAttribute('data-img');
    if (!path || !hasToken()) return;
    ensureImage(path).then(function (url) {
      if (!url || !el.isConnected) return;
      el.removeAttribute('data-img');
      el.classList.remove('is-empty'); el.classList.add('has-img');
      el.innerHTML = '<img src="' + esc(url) + '" alt="">';
    });
  });
  $$('.detail-photo img[data-img]').forEach(function (el) { });
}

/* ------------------------------ 스캔 ------------------------------ */
function renderScan() {
  var line = $('#ocrEngineLine');
  if (line) {
    var g = keyOf('gemini'), q = keyOf('groq');
    line.textContent = '인식 엔진: ' + (g ? 'Gemini Vision 우선' : q ? 'Groq Vision 우선' : '로컬 OCR (Tesseract)');
  }
  var wrap = $('#scanQueueWrap'), list = $('#scanQueue');
  if (!wrap || !list) return;
  if (!SCAN.queue.length) { wrap.hidden = true; list.innerHTML = ''; return; }
  wrap.hidden = false;
  list.innerHTML = SCAN.queue.map(function (it, i) {
    var label = { pending: '대기', processing: '인식 중', review: '확인 필요', saved: '저장됨', error: '인식 실패' }[it.status] || it.status;
    var title = (it.fields && it.fields.name) || (it.status === 'error' ? '직접 입력 필요' : (it.fields && it.fields.company) || ('명함 ' + (i + 1)));
    var sub = it.status === 'error' ? (it.error || '인식 실패') : (it.label || it.step || '');
    var actions = '';
    if (it.status === 'review' || it.status === 'error') actions = '<button class="btn-sm btn-soft" data-qopen="' + i + '" type="button">' + (it.status === 'error' ? '직접 입력' : '확인·편집') + '</button>';
    else if (it.status === 'saved' && it.savedId && getCard(it.savedId)) actions = '<button class="btn-sm" data-qview="' + i + '" type="button">보기</button>';
    return '<div class="q-item">' +
      '<div class="q-thumb">' + (it.saveFront ? '<img src="' + esc(it.saveFront) + '" alt="">' : '') + '</div>' +
      '<div class="q-main"><div class="q-name">' + esc(title) + '</div><div class="q-sub">' + esc(sub) + '</div></div>' +
      '<span class="q-badge ' + esc(it.status) + '">' + label + '</span>' + actions + '</div>';
  }).join('');
}
function setScanProgress(show, text, pct) {
  var box = $('#scanProgress');
  if (!box) return;
  box.hidden = !show;
  if (text) $('#scanProgressText').textContent = text;
  if (pct != null) $('#scanProgressBar').style.width = Math.max(4, Math.min(100, pct)) + '%';
}

function pushScanItem(ph) {
  SCAN.queue.push({
    id: uid('q'), status: 'pending', ocrFront: ph.ocr, saveFront: ph.save, backOcr: '', backSave: '',
    fields: emptyFields(), label: '', engine: '', errors: []
  });
}
function pushScanError(err) {
  SCAN.queue.push({
    id: uid('q'), status: 'error', error: (err && err.message) || '사진을 불러오지 못했습니다',
    fields: emptyFields(), label: '', engine: '', errors: []
  });
}

/* v7: 스캔 탭 — 한 장이면 「명함 영역 자르기」 모달을 거쳐 원근 보정한 9:5 명함만 인식.
   여러 장(갤러리 다중 선택)은 장마다 자동 감지·원근 보정 후 바로 인식하고,
   감지에 실패한 사진은 원본 그대로 진행한다. */
function handleFiles(fileList) {
  var files = Array.prototype.slice.call(fileList || []);
  if (!files.length) return;
  switchView('scan');
  if (files.length === 1) {
    cropThenPrepare(files[0], function (ph) {
      pushScanItem(ph);
      renderScan();
      processQueue();
    });
    return;
  }
  setScanProgress(true, '명함 영역을 자동으로 맞추는 중…', 4);
  var chain = Promise.resolve();
  files.forEach(function (file) {
    chain = chain.then(function () {
      return fileToDataUrl(file).then(function (raw) {
        return CropCard.detectCardQuad(raw).then(function (det) {
          /* 이미 사진 전체가 명함인 경우(면적 85% 이상)는 워프하지 않고 원본 그대로 */
          if (det && det.found && (det.quadArea || 0) < 0.85) {
            return CropCard.warpCardQuad(raw, det.quad).then(function (w) {
              return prepareSavedPhoto(w.dataUrl);
            }).catch(function () { return preparePhoto(file); });
          }
          return preparePhoto(file);
        });
      }).then(function (ph) {
        pushScanItem(ph);
        renderScan();
      }).catch(function (err) {
        pushScanError(err);
        renderScan();
      });
    });
  });
  chain.then(function () { setScanProgress(false); renderScan(); processQueue(); });
}

function processQueue() {
  if (SCAN.busy) return;
  var next = SCAN.queue.filter(function (it) { return it.status === 'pending'; })[0];
  if (!next) { setScanProgress(false); return; }
  SCAN.busy = true;
  next.status = 'processing'; next.step = '명함을 읽는 중…';
  renderScan();
  setScanProgress(true, next.step, 8);
  var wait = SCAN.lastApiAt ? (1500 - (Date.now() - SCAN.lastApiAt)) : 0;
  var gate = wait > 0 ? sleep(wait).then(function () { setScanProgress(true, '잠시 뒤 다음 명함을 읽습니다…', 6); }) : Promise.resolve();
  gate.then(function () {
    return recognizeCard(next.ocrFront, next.backOcr, function (text, pct) {
      next.step = text;
      setScanProgress(true, text, pct || 30);
    });
  }).then(function (res) {
    next.fields = res.fields; next.engine = res.engine; next.label = res.label; next.errors = res.errors || [];
    next.status = 'review'; next.step = '';
  }).catch(function (e) {
    next.status = 'error';
    next.error = (e && e.errors && e.errors.length) ? e.errors[e.errors.length - 1] : ((e && e.message) || '인식 실패');
    next.errors = (e && e.errors) || [];
    next.fields = emptyFields();
  }).then(function () {
    SCAN.lastApiAt = Date.now();
    SCAN.busy = false;
    setScanProgress(false);
    renderScan();
    if (!EDIT && (next.status === 'review' || next.status === 'error')) openEditorForDraft(next);
    if (SCAN.queue.some(function (it) { return it.status === 'pending'; })) processQueue();
  });
}
function rerunScanQueue() {
  SCAN.queue.forEach(function (it) { if (it.status === 'saved') return; it.status = 'pending'; it.fields = emptyFields(); it.label = ''; it.error = ''; });
  renderScan(); processQueue();
}

/* =========================================================================
   편집 · 확인 시트
   ========================================================================= */
function pickFields(c) {
  return {
    name: c.name || '', company: c.company || '', dept: c.dept || '', title: c.title || '',
    mobile: c.mobile || '', tel: c.tel || '', fax: c.fax || '', email: c.email || '',
    website: c.website || '', address: c.address || '', memo: c.memo || ''
  };
}
function openEditorForDraft(draft) {
  openEditor({ mode: 'scan', draft: draft });
}
function openEditor(opts) {
  opts = opts || {};
  var mode = opts.mode || 'manual';
  var card = (mode === 'edit') ? (opts.card || getCard(opts.cardId)) : null;
  if (mode === 'edit' && !card) return;
  var draft = opts.draft || null;
  var fields = emptyFields();
  var front = '', back = '', ocrFront = '', ocrBack = '', engine = '', label = '', errors = [];
  var notice = '', noticeWarn = false;
  var groupId = 'etc', metDate = '', metPlace = '';
  if (mode === 'edit') {
    fields = pickFields(card);
    front = card.front ? (imgGet(card.front) || '') : '';
    back = card.back ? (imgGet(card.back) || '') : '';
    engine = 'edit'; groupId = card.groupId || 'etc'; metDate = card.metDate || ''; metPlace = card.metPlace || '';
    /* 상세 시트에서 새 사진을 올려 OCR한 경우 — 새 사진과 최신 인식값을 채우되 기존 값은 보존 */
    if (opts.photoUpdate) {
      var pu = opts.photoUpdate;
      if (pu.side === 'back') { back = pu.save; ocrBack = pu.ocr || ''; }
      else { front = pu.save; ocrFront = pu.ocr || ''; }
      if (opts.recognizedFields) {
        ['name', 'company', 'dept', 'title', 'mobile', 'tel', 'fax', 'email', 'website', 'address'].forEach(function (k) {
          var nv = String((opts.recognizedFields && opts.recognizedFields[k]) || '').trim();
          if (nv) fields[k] = nv;
        });
        if (opts.engine) { engine = opts.engine; label = opts.label || ''; }
        errors = opts.errors || [];
        notice = opts.notice || '';
        noticeWarn = !!opts.noticeWarn;
      } else {
        errors = opts.errors || [];
        notice = opts.notice || '';
        noticeWarn = true;
      }
    }
    if (card.front && !front && hasToken()) {
      ensureImage(card.front).then(function (u) { if (u && EDIT && EDIT.cardId === card.id && !EDIT.front) { EDIT.front = u; renderEditor(); } });
    }
    if (card.back && !back && hasToken()) {
      ensureImage(card.back).then(function (u) { if (u && EDIT && EDIT.cardId === card.id && !EDIT.back) { EDIT.back = u; renderEditor(); } });
    }
  } else if (mode === 'scan' && draft) {
    fields = Object.assign(emptyFields(), draft.fields || {});
    front = draft.saveFront || ''; back = draft.backSave || '';
    ocrFront = draft.ocrFront || ''; ocrBack = draft.backOcr || '';
    engine = draft.engine || ''; label = draft.label || ''; errors = draft.errors || [];
  }
  EDIT = {
    mode: mode, cardId: card ? card.id : null, queueId: draft ? draft.id : null,
    fields: fields, front: front, back: back, ocrFront: ocrFront, ocrBack: ocrBack,
    engine: engine, label: label, errors: errors, groupId: normalizeGroupId(groupId),
    metDate: metDate, metPlace: metPlace, busy: false, ocrRunning: false,
    notice: notice, noticeWarn: noticeWarn
  };
  renderEditor();
  $('#editor').hidden = false;
}
function closeEditor() {
  $('#editor').hidden = true;
  EDIT = null;
}

function edFieldHtml(key, label, val, opt) {
  opt = opt || {};
  var cls = 'fld' + (opt.full ? ' full' : '');
  var input;
  if (key === 'memo') {
    input = '<textarea id="ed_' + key + '" placeholder="' + esc(opt.placeholder || '') + '" maxlength="1000">' + esc(val) + '</textarea>';
  } else {
    input = '<input id="ed_' + key + '" type="' + (opt.type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(opt.placeholder || '') + '"' +
      (opt.inputmode ? ' inputmode="' + opt.inputmode + '"' : '') +
      (opt.maxlength ? ' maxlength="' + opt.maxlength + '"' : '') + ' autocomplete="off"' + (opt.capitalize ? '' : ' autocapitalize="off"') + '>';
  }
  return '<div class="' + cls + '"><label for="ed_' + key + '">' + label + (opt.req ? ' <span class="req">*</span>' : '') + '</label>' + input + '</div>';
}
function edGroupOptions(selected) {
  return STATE.groups.map(function (g) {
    return '<option value="' + esc(g.id) + '"' + (g.id === selected ? ' selected' : '') + '>' + esc(g.name) + '</option>';
  }).join('');
}
function renderEditor() {
  if (!EDIT) return;
  var e = EDIT;
  var panel = $('#editorPanel');
  if (!panel) return;
  var title = e.mode === 'scan' ? '명함 확인' : e.mode === 'edit' ? '명함 수정' : '명함 직접 입력';
  var queueLine = '';
  if (e.mode === 'scan' && SCAN.queue.length > 1) {
    var idx = -1;
    SCAN.queue.forEach(function (it, i) { if (it.id === e.queueId) idx = i; });
    if (idx >= 0) queueLine = '<div class="ed-queue-line">' + (idx + 1) + ' / ' + SCAN.queue.length + '번째 명함 · 저장하면 다음 명함으로 넘어갑니다</div>';
  }
  var frontHtml;
  if (e.front) {
    frontHtml = '<img src="' + esc(e.front) + '" alt="앞면" data-edzoom="front">' +
      (e.mode !== 'edit' ? '<button class="photo-x" id="edFrontRemove" type="button" aria-label="앞면 사진 빼기">✕</button>' : '') +
      '<span class="photo-tag">앞면</span>';
  } else {
    frontHtml = '<button class="add-back" id="edAddFront" type="button">' + icon('plus', 'ic-sm') + '앞면 사진 추가</button>';
  }
  var backHtml;
  if (e.back) {
    backHtml = '<img src="' + esc(e.back) + '" alt="뒷면" data-edzoom="back"><button class="photo-x" id="edBackRemove" type="button" aria-label="뒷면 사진 빼기">✕</button><span class="photo-tag">뒷면</span>';
  } else {
    backHtml = '<button class="add-back" id="edAddBack" type="button">' + icon('plus', 'ic-sm') + '뒷면 사진 추가</button>';
  }
  var engineChip = '';
  if (e.ocrRunning) engineChip = '<span class="chip-engine warn"><span class="spinner" style="width:12px;height:12px;border-width:1.8px"></span>인식 중…</span>';
  else if (e.engine === 'gemini') engineChip = '<span class="chip-engine">' + icon('check', 'ic-sm') + esc(e.label || 'Gemini Vision 인식') + '</span>';
  else if (e.engine === 'groq-vision' || e.engine === 'groq-text') engineChip = '<span class="chip-engine">' + icon('check', 'ic-sm') + esc(e.label || 'Groq 인식') + '</span>';
  else if (e.engine === 'tesseract') engineChip = '<span class="chip-engine">' + icon('check', 'ic-sm') + esc(e.label || '로컬 OCR (Tesseract)') + '</span>';
  else if (e.mode === 'edit') engineChip = '<span class="chip-engine" style="background:var(--panel2);color:var(--muted);border-color:var(--line)">직접 수정</span>';
  else if (e.mode === 'manual') engineChip = '<span class="chip-engine" style="background:var(--panel2);color:var(--muted);border-color:var(--line)">직접 입력</span>';
  var errHtml = '';
  if (e.errors && e.errors.length) errHtml = '<span class="chip-engine err">AI 대체: ' + esc(e.errors[e.errors.length - 1]) + '</span>';
  var noticeHtml = e.notice ? '<div class="ed-notice' + (e.noticeWarn ? ' warn' : '') + '">' + icon(e.noticeWarn ? 'info' : 'check', 'ic-sm') + '<span>' + esc(e.notice) + '</span></div>' : '';

  var f = e.fields;
  var formHtml =
    edFieldHtml('name', '이름', f.name, { req: true, placeholder: '홍길동', maxlength: 60 }) +
    edFieldHtml('title', '직책', f.title, { placeholder: '팀장', maxlength: 60 }) +
    edFieldHtml('company', '회사', f.company, { full: true, placeholder: '회사명', maxlength: 120 }) +
    edFieldHtml('dept', '부서', f.dept, { placeholder: '부서·팀', maxlength: 80 }) +
    '<div class="fld"><label for="ed_group">그룹</label><select id="ed_group">' + edGroupOptions(e.groupId) + '</select></div>' +
    edFieldHtml('mobile', '휴대폰', f.mobile, { placeholder: '010-0000-0000', inputmode: 'tel', maxlength: 40 }) +
    edFieldHtml('tel', '유선전화', f.tel, { placeholder: '02-000-0000', inputmode: 'tel', maxlength: 40 }) +
    edFieldHtml('fax', '팩스', f.fax, { placeholder: '', inputmode: 'tel', maxlength: 40 }) +
    edFieldHtml('metDate', '만난 날짜', e.metDate, { type: 'date' }) +
    edFieldHtml('email', '이메일', f.email, { full: true, type: 'email', placeholder: 'name@company.com', inputmode: 'email', maxlength: 120 }) +
    edFieldHtml('website', '웹사이트', f.website, { placeholder: 'https://', inputmode: 'url', maxlength: 200 }) +
    edFieldHtml('metPlace', '만난 장소', e.metPlace, { placeholder: '예: COEX 3층', maxlength: 120 }) +
    edFieldHtml('address', '주소', f.address, { full: true, placeholder: '도로명 주소', maxlength: 240 }) +
    edFieldHtml('memo', '메모', f.memo, { full: true, placeholder: '기억할 내용을 적어 두세요', maxlength: 1000 });

  panel.innerHTML =
    '<div class="sheet-head">' +
    '<button class="icon-btn" id="edClose" type="button" aria-label="닫기">' + icon('close') + '</button>' +
    '<h2>' + title + '</h2>' +
    '<button class="btn-primary" id="edSaveTop" type="button" style="height:38px;padding:0 15px;font-size:13.5px;border-radius:11px">저장</button>' +
    '</div>' +
    '<div class="sheet-body">' +
    queueLine +
    noticeHtml +
    '<div class="ed-photos">' +
    '<div class="ed-photo">' + frontHtml + '</div>' +
    '<div class="ed-photo">' + backHtml + '</div>' +
    '</div>' +
    '<div class="ed-meta">' + engineChip + errHtml + (e.ocrFront || e.front ? '<button class="btn-sm" id="edRetry" type="button" style="margin-left:auto">' + icon('sync', 'ic-sm') + ' 다시 인식</button>' : '') + '</div>' +
    '<div class="dup-warn" id="edDupWarn" hidden></div>' +
    '<form class="ed-form" id="edForm" autocomplete="off" onsubmit="return false">' + formHtml + '</form>' +
    '<div style="height:14px"></div>' +
    '</div>' +
    '<div class="sheet-foot">' +
    (e.mode === 'edit' ? '<button class="btn-ghost btn-danger" id="edDelete" type="button" style="height:46px;padding:0 14px">삭제</button>' : '') +
    '<button class="btn-primary" id="edSave" type="button">' + (e.mode === 'scan' && SCAN.queue.filter(function (it) { return it.status === 'review'; }).length > 1 ? '저장하고 다음 명함' : '저장하기') + '</button>' +
    '</div>';

  /* 이벤트 */
  $('#edClose').onclick = function () { closeEditor(); };
  $('#edSave').onclick = saveEditor;
  $('#edSaveTop').onclick = saveEditor;
  var delBtn = $('#edDelete');
  if (delBtn) delBtn.onclick = function () {
    var c = getCard(e.cardId);
    if (!c) return;
    if (!confirm('「' + (c.name || '이름 없음') + '」 명함을 삭제할까요?\n삭제한 명함은 되돌릴 수 없습니다.')) return;
    deleteCard(c);
  };
  var retry = $('#edRetry');
  if (retry) retry.onclick = rerunOcrForEditor;
  var addBack = $('#edAddBack');
  if (addBack) addBack.onclick = function () { PICK_TARGET = 'back'; $('#fileBack').value = ''; $('#fileBack').click(); };
  var addFront = $('#edAddFront');
  if (addFront) addFront.onclick = function () { PICK_TARGET = 'front'; $('#fileBack').value = ''; $('#fileBack').click(); };
  var backRemove = $('#edBackRemove');
  if (backRemove) backRemove.onclick = function () { e.back = ''; e.ocrBack = ''; renderEditor(); };
  var frontRemove = $('#edFrontRemove');
  if (frontRemove) frontRemove.onclick = function () { e.front = ''; e.ocrFront = ''; renderEditor(); };
  $$('[data-edzoom]', panel).forEach(function (img) {
    img.onclick = function () { openZoom(img.src); };
  });
  ['mobile', 'tel', 'fax', 'email'].forEach(function (k) {
    var el = $('#ed_' + k);
    if (el) el.addEventListener('input', updateDupWarn);
  });
  var gsel = $('#ed_group');
  if (gsel) gsel.addEventListener('change', function () { e.groupId = gsel.value; });
  var mdate = $('#ed_metDate');
  if (mdate) mdate.addEventListener('change', function () { e.metDate = mdate.value; });
  updateDupWarn();
}

function readEditorForm() {
  if (!EDIT) return;
  var f = EDIT.fields;
  ['name', 'company', 'dept', 'title', 'mobile', 'tel', 'fax', 'email', 'website', 'address', 'memo'].forEach(function (k) {
    var el = $('#ed_' + k);
    if (el) f[k] = String(el.value || '').trim();
  });
  var g = $('#ed_group'); if (g) EDIT.groupId = g.value;
  var d = $('#ed_metDate'); if (d) EDIT.metDate = d.value;
  var p = $('#ed_metPlace'); if (p) EDIT.metPlace = String(p.value || '').trim();
}
function editorDraftFields() {
  /* 폼에 아직 입력 중인 값도 중복 검사에 반영 */
  var f = Object.assign({}, EDIT.fields);
  ['mobile', 'tel', 'fax', 'email'].forEach(function (k) {
    var el = $('#ed_' + k);
    if (el) f[k] = String(el.value || '').trim();
  });
  return f;
}
function updateDupWarn() {
  var box = $('#edDupWarn');
  if (!box || !EDIT) return;
  var dups = findDuplicates(editorDraftFields(), EDIT.mode === 'edit' ? EDIT.cardId : null);
  if (!dups.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = '⚠ 이미 등록된 명함과 ' + dups.map(function (d) {
    return '<b>' + esc(d.reasons.join('·')) + '</b>가 같습니다 — ' + esc(d.card.name || '(이름 없음)') + (d.card.company ? ' (' + esc(d.card.company) + ')' : '');
  }).join(' / ') + '. 같은 명함이면 저장을 멈춰 주세요.';
}

function applyEditorImages(card, isNew) {
  var e = EDIT;
  if (e.front) {
    var fp = imagePathFor(card.id, 'front');
    if (imgGet(fp) !== e.front) {
      imgPut(fp, e.front);
      card.front = fp; queueAdd(fp);
    } else if (!card.front) card.front = fp;
  } else if (isNew) {
    card.front = '';
  }
  if (e.back) {
    var bp = imagePathFor(card.id, 'back');
    if (imgGet(bp) !== e.back) {
      imgPut(bp, e.back);
      card.back = bp; queueAdd(bp);
    } else if (!card.back) card.back = bp;
  } else if (!isNew) {
    /* 수정 중 뒷면을 뺀 경우 */
    if (card.back && EDIT.mode === 'edit') {
      var old = card.back;
      card.back = '';
      imgDel(old);
      IMG_QUEUE = IMG_QUEUE.filter(function (p) { return p !== old; }); queueSave();
      if (hasToken()) { try { ghDeleteContents(GH.dir + old, 'business-cards: 명함 이미지 삭제'); } catch (err) { } }
    }
  } else card.back = '';
}

function saveEditor() {
  if (!EDIT || EDIT.busy) return;
  readEditorForm();
  var f = EDIT.fields;
  if (!f.name) {
    toast('이름을 입력해 주세요', true);
    var nel = $('#ed_name'); if (nel) nel.focus();
    return;
  }
  EDIT.busy = true;
  var now = Date.now();
  if (EDIT.mode === 'edit') {
    var c = getCard(EDIT.cardId);
    if (!c) { closeEditor(); return; }
    var clean = pickFields(f);
    Object.assign(c, clean, { groupId: normalizeGroupId(EDIT.groupId), metDate: EDIT.metDate || '', metPlace: EDIT.metPlace || '', updatedAt: now });
    applyEditorImages(c, false);
    saveState(); scheduleSync();
    closeEditor(); renderAll();
    toast('명함을 수정했습니다');
    return;
  }
  var id = uid('c');
  var card = Object.assign({
    id: id, groupId: normalizeGroupId(EDIT.groupId), metDate: EDIT.metDate || '', metPlace: EDIT.metPlace || '',
    front: '', back: '', createdAt: now, updatedAt: now
  }, pickFields(f));
  applyEditorImages(card, true);
  STATE.cards.unshift(card);
  saveState();
  if (hasToken() && !CFG.autoSync) { SYNC.status = 'pending'; }
  scheduleSync();
  EDIT.busy = false;
  var qid = EDIT.queueId;
  if (qid) {
    SCAN.queue.forEach(function (it) {
      if (it.id === qid) { it.status = 'saved'; it.savedId = id; it.fields = pickFields(card); }
    });
  }
  closeEditor();
  renderAll();
  toast('명함을 저장했습니다');
  if (qid) continueScanQueue();
}

function continueScanQueue() {
  var next = null;
  SCAN.queue.forEach(function (it) {
    if (!next && (it.status === 'review' || it.status === 'error')) next = it;
  });
  if (next) { openEditorForDraft(next); return; }
  if (SCAN.queue.some(function (it) { return it.status === 'pending' || it.status === 'processing'; })) return;
  var saved = SCAN.queue.filter(function (it) { return it.status === 'saved'; }).length;
  var failed = SCAN.queue.filter(function (it) { return it.status === 'error'; }).length;
  if (!failed) {
    toast('스캔한 ' + saved + '장을 모두 저장했습니다');
    SCAN.queue = []; renderScan();
    switchView('cards');
  }
}

/* ---- 편집 중 사진 선택 / 다시 인식 ---- */
function onPickedPhoto(file) {
  if (!EDIT || !file) return;
  var target = PICK_TARGET;
  cropThenPrepare(file, function (ph) {
    if (!EDIT) return;
    if (target === 'front') { EDIT.front = ph.save; EDIT.ocrFront = ph.ocr; EDIT.mode = EDIT.mode === 'manual' ? 'scan' : EDIT.mode; }
    else { EDIT.back = ph.save; EDIT.ocrBack = ph.ocr; }
    if (EDIT.ocrFront) rerunOcrForEditor();
    else renderEditor();
  });
}

function rerunOcrForEditor() {
  if (!EDIT || EDIT.ocrRunning) return;
  var e = EDIT;
  e.ocrRunning = true; renderEditor();
  var prep;
  if (e.ocrFront) prep = Promise.resolve();
  else if (e.front) prep = prepareSavedPhoto(e.front).then(function (p) { e.ocrFront = p.ocr; });
  else prep = Promise.reject(new Error('사진이 없습니다'));
  prep.then(function () {
    return recognizeCard(e.ocrFront, e.ocrBack || '', function (text) {
      var box = $('#scanProgress');
      /* 편집 시트 안에서는 엔진 칩으로만 표시 */
      var chip = document.querySelector('#editorPanel .chip-engine');
      if (chip) chip.innerHTML = '<span class="spinner" style="width:12px;height:12px;border-width:1.8px"></span>' + esc(text);
    });
  }).then(function (res) {
    if (EDIT !== e) return;
    e.fields = Object.assign(emptyFields(), res.fields);
    e.engine = res.engine; e.label = res.label; e.errors = res.errors || [];
    e.ocrRunning = false;
    renderEditor();
    toast('다시 인식했습니다 (' + (res.label || res.engine) + ')');
  }).catch(function (err) {
    if (EDIT !== e) return;
    e.ocrRunning = false;
    e.errors = [err && err.message ? err.message : '인식 실패'];
    renderEditor();
    toast('인식하지 못했습니다 — 사진을 다시 찍거나 직접 입력해 주세요', true);
  });
}

/* =========================================================================
   상세 시트
   ========================================================================= */
function getCard(id) {
  return STATE.cards.filter(function (c) { return c.id === id; })[0] || null;
}
function openDetail(id) {
  var c = getCard(id);
  if (!c) return;
  UI.detailId = id;
  UI.detailSide = (c.back && !c.front) ? 'back' : 'front';
  renderDetail();
  $('#sheet').hidden = false;
}
function closeDetail() {
  $('#sheet').hidden = true;
  UI.detailId = null;
}
function webHref(u) {
  var s = String(u || '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : ('https://' + s);
}
function mapHref(addr) {
  return 'https://map.naver.com/p/search/' + encodeURIComponent(addr || '');
}
function actHtml(cls, href, ic, label, enabled) {
  var dis = enabled ? '' : ' disabled';
  if (href) return '<a class="act' + dis + '" href="' + (enabled ? esc(href) : '#') + '" target="_blank" rel="noopener">' + '<span class="aic">' + icon(ic) + '</span>' + label + '</a>';
  return '<button class="act' + dis + '" type="button"' + (enabled ? '' : ' disabled') + ' data-act="' + cls + '">' + '<span class="aic">' + icon(ic) + '</span>' + label + '</button>';
}
/* 상세 시트 상단 큰 원형 버튼(전화·문자·메일) — 흰색 선형 아이콘(stroke-width 2) */
var QA_ICONS = {
  phone: ICONS.phone,
  sms: '<path d="M4 5.6h16a1.6 1.6 0 0 1 1.6 1.6v8.2a1.6 1.6 0 0 1-1.6 1.6H10l-4.4 3.4V17H4a1.6 1.6 0 0 1-1.6-1.6V7.2A1.6 1.6 0 0 1 4 5.6Z"/><path d="M7.8 9.4h8.4"/><path d="M7.8 12.6h5.4"/>',
  mail: ICONS.mail
};
function qaCircle(name) {
  var g = QA_ICONS[name] || '';
  return '<span class="qa-circle"><svg class="qa-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + g + '</svg></span>';
}
function quickActionsHtml(c) {
  var telNum = digitsOnly(c.mobile || c.tel);
  var smsNum = digitsOnly(c.mobile);
  var telOnlyNoMobile = !smsNum && !!digitsOnly(c.tel);
  var email = String(c.email || '').trim();
  var telBtn = telNum
    ? '<a class="qa" href="tel:' + telNum + '" aria-label="전화 걸기">' + qaCircle('phone') + '<span class="qa-label">전화</span></a>'
    : '<button class="qa is-off" type="button" aria-disabled="true" aria-label="전화 (번호 없음)">' + qaCircle('phone') + '<span class="qa-label">전화</span></button>';
  var smsBtn;
  if (smsNum) smsBtn = '<a class="qa" href="sms:' + smsNum + '" aria-label="문자 보내기">' + qaCircle('sms') + '<span class="qa-label">문자</span></a>';
  else if (telOnlyNoMobile) smsBtn = '<button class="qa is-off is-hint" type="button" data-quick="sms-nomobile" aria-disabled="true" aria-label="문자 (휴대폰 번호 없음)">' + qaCircle('sms') + '<span class="qa-label">문자</span></button>';
  else smsBtn = '<button class="qa is-off" type="button" aria-disabled="true" aria-label="문자 (번호 없음)">' + qaCircle('sms') + '<span class="qa-label">문자</span></button>';
  var mailBtn = email
    ? '<a class="qa" href="mailto:' + esc(email) + '" aria-label="메일 보내기">' + qaCircle('mail') + '<span class="qa-label">메일</span></a>'
    : '<button class="qa is-off" type="button" aria-disabled="true" aria-label="메일 (주소 없음)">' + qaCircle('mail') + '<span class="qa-label">메일</span></button>';
  return '<div class="detail-quick-actions" role="group" aria-label="빠른 연락">' + telBtn + smsBtn + mailBtn + '</div>';
}
function renderDetail() {
  var c = getCard(UI.detailId);
  if (!c) { closeDetail(); return; }
  var panel = $('#sheetPanel');
  if (!panel) return;
  var side = UI.detailSide === 'back' && c.back ? 'back' : 'front';
  UI.detailSide = side;
  var path = side === 'back' ? c.back : c.front;
  var dataUrl = path ? imgGet(path) : '';
  var hasBoth = !!(c.front && c.back);
  var photoHtml;
  var busyHere = !!(PHOTO_BUSY && PHOTO_BUSY.cardId === c.id);
  var isEmptyPhoto = !busyHere && !dataUrl;
  if (busyHere) {
    photoHtml = '<div class="photo-loading"><span class="spinner"></span><span class="photo-loading-txt">' + esc(PHOTO_BUSY.step || '명함 인식 중…') + '</span></div>';
  } else if (dataUrl) {
    photoHtml = '<img id="detailImg" src="' + esc(dataUrl) + '" alt="명함 사진">' +
      '<button type="button" class="photo-change" id="detailPhotoChange" aria-label="명함 사진 변경">' + icon('camera', 'ic-sm') + '사진 변경</button>';
  } else if (path) {
    photoHtml = '<span class="card-face"><span class="ph-avatar">' + esc(initials(c.name || c.company)) + '</span></span>';
  } else {
    /* 사진이 없는 명함 — 빈 자리를 탭하면 카메라 촬영 / 사진첩 선택으로 명함을 새로 올려 최신 정보로 갱신 */
    photoHtml = '<button type="button" class="photo-drop" id="detailPhotoAdd" aria-label="명함 사진 찍기 또는 올리기">' +
      '<span class="ph-avatar">' + esc(initials(c.name || c.company)) + '</span>' +
      '<span class="photo-add-pill">' + icon('camera', 'ic-sm') + '명함 사진 찍기 · 올리기</span>' +
      '</button>';
  }
  var web = webHref(c.website);

  var rows = [];
  function row(k, v) { if (v) rows.push('<div class="info-row"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'); }
  if (c.mobile) row('휴대폰', '<a href="tel:' + digitsOnly(c.mobile) + '">' + esc(c.mobile) + '</a>');
  if (c.tel) row('유선전화', '<a href="tel:' + digitsOnly(c.tel) + '">' + esc(c.tel) + '</a>');
  if (c.fax) row('팩스', esc(c.fax));
  if (c.email) row('이메일', '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>');
  if (c.website) row('웹사이트', '<a href="' + esc(web) + '" target="_blank" rel="noopener">' + esc(c.website) + '</a>');
  if (c.address) row('주소', esc(c.address) + ' <button type="button" class="mini-copy" data-act="copyaddr">복사</button>');
  if (c.metDate) row('만난 날짜', esc(c.metDate));
  if (c.metPlace) row('만난 장소', esc(c.metPlace));
  if (c.memo) row('메모', '<span class="pre">' + esc(c.memo) + '</span>');
  row('등록일', esc(new Date(c.createdAt || Date.now()).toLocaleDateString('ko-KR')));

  panel.innerHTML =
    '<div class="sheet-head">' +
    '<button class="icon-btn" id="detailClose" type="button" aria-label="닫기">' + icon('close') + '</button>' +
    '<h2>명함 상세</h2>' +
    '<button class="icon-btn" id="detailEditTop" type="button" aria-label="수정">' + icon('edit') + '</button>' +
    '</div>' +
    '<div class="sheet-body">' +
    '<div class="detail-photo' + (isEmptyPhoto ? ' is-empty' : '') + '" id="detailPhoto">' + photoHtml + '</div>' +
    '<div class="photo-bar">' +
    (hasBoth ? '<div class="ph-tabs"><button type="button" class="ph-tab' + (side === 'front' ? ' active' : '') + '" data-side="front">앞면</button><button type="button" class="ph-tab' + (side === 'back' ? ' active' : '') + '" data-side="back">뒷면</button></div>'
      : '<span class="pb-label">' + (path ? ((path && hasToken() && !dataUrl) ? '사진 불러오는 중…' : '명함 사진') : '사진 없음') + '</span>') +
    (dataUrl ? '<span class="zoom-hint">탭하면 크게 보기</span>' : '<span></span>') +
    '</div>' +
    '<div class="detail-top">' +
    '<div class="nm-row"><h3>' + esc(c.name || '(이름 없음)') + '</h3>' + (c.title ? '<span class="tt">' + esc(c.title) + '</span>' : '') + '</div>' +
    ((c.company || c.dept) ? '<div class="co">' + esc([c.company, c.dept].filter(Boolean).join(' · ')) + '</div>' : '') +
    quickActionsHtml(c) +
    '<div class="badges"><span class="dbadge">' + esc(groupName(c.groupId)) + '</span>' +
    (c.metDate ? '<span class="dbadge gray">만남 ' + esc(c.metDate) + '</span>' : '') +
    (c.metPlace ? '<span class="dbadge gray">' + esc(c.metPlace) + '</span>' : '') + '</div>' +
    '</div>' +
    '<div class="action-grid">' +
    '<a class="act' + (c.address ? '' : ' disabled') + '" href="' + (c.address ? esc(mapHref(c.address)) : '#') + '" target="_blank" rel="noopener"><span class="aic">' + icon('mapPin') + '</span>지도</a>' +
    '<a class="act' + (web ? '' : ' disabled') + '" href="' + (web ? esc(web) : '#') + '" target="_blank" rel="noopener"><span class="aic">' + icon('globe') + '</span>웹사이트</a>' +
    '<button class="act' + (c.address ? '' : ' disabled') + '" type="button" data-act="copyaddr"' + (c.address ? '' : ' disabled') + '><span class="aic">' + icon('copy') + '</span>주소 복사</button>' +
    '<button class="act" type="button" data-act="savevcf"><span class="aic">' + icon('download') + '</span>연락처 저장</button>' +
    '</div>' +
    '<div class="info-list">' + rows.join('') + '</div>' +
    '<div class="detail-manage">' +
    '<select id="detailGroup" aria-label="그룹 변경">' + edGroupOptions(c.groupId) + '</select>' +
    '<button class="btn-sm btn-soft" id="detailEditBottom" type="button">수정</button>' +
    '<button class="btn-sm btn-danger" id="detailDelete" type="button">삭제</button>' +
    '</div>' +
    '</div>';

  $('#detailClose').onclick = closeDetail;
  var editFn = function () { var id = c.id; closeDetail(); openEditor({ mode: 'edit', cardId: id }); };
  $('#detailEditTop').onclick = editFn;
  $('#detailEditBottom').onclick = editFn;
  $('#detailDelete').onclick = function () {
    if (!confirm('「' + (c.name || '이름 없음') + '」 명함을 삭제할까요?\n삭제한 명함은 되돌릴 수 없습니다.')) return;
    deleteCard(c);
  };
  var sel = $('#detailGroup');
  if (sel) sel.onchange = function () {
    c.groupId = normalizeGroupId(sel.value); c.updatedAt = Date.now();
    saveState(); scheduleSync();
    renderCards(); renderGroups(); renderDetail();
    toast('그룹을 「' + groupName(c.groupId) + '」로 바꿨습니다');
  };
  $$('.ph-tab', panel).forEach(function (t) {
    t.onclick = function () { UI.detailSide = t.getAttribute('data-side'); renderDetail(); };
  });
  var img = $('#detailImg');
  if (img) img.onclick = function () { openZoom(img.src); };
  var pAdd = $('#detailPhotoAdd');
  if (pAdd) pAdd.onclick = function () { openPhotoPicker({ context: 'detail', cardId: c.id, side: side }); };
  var pChg = $('#detailPhotoChange');
  if (pChg) pChg.onclick = function (ev) { ev.stopPropagation(); openPhotoPicker({ context: 'detail', cardId: c.id, side: side }); };
  $$('[data-act="copyaddr"]', panel).forEach(function (b) { b.onclick = function () { copyText(c.address); }; });
  $$('.qa.is-hint', panel).forEach(function (b) {
    b.onclick = function () { toast('휴대폰 번호가 없어 문자를 보낼 수 없습니다'); };
  });
  $$('.qa.is-off:not(.is-hint)', panel).forEach(function (b) {
    b.onclick = function (ev) { ev.preventDefault(); };
  });
  $$('[data-act="savevcf"]', panel).forEach(function (b) {
    b.onclick = function () {
      downloadFile((c.name || '명함').replace(/[\\/:*?"<>|]/g, '_') + '.vcf', vCardOf(c), 'text/vcard;charset=utf-8');
      toast('연락처 파일(.vcf)을 저장했습니다');
    };
  });
  if (!dataUrl && path && hasToken()) {
    ensureImage(path).then(function (url) {
      if (url && UI.detailId === c.id && UI.detailSide === side && !$('#sheet').hidden) renderDetail();
    });
  }
}

function copyText(text) {
  var t = String(text || '');
  if (!t) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(function () { toast('주소를 복사했습니다'); }, function () { fallbackCopy(t); });
  } else fallbackCopy(t);
}
function fallbackCopy(t) {
  try {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    toast('주소를 복사했습니다');
  } catch (e) { toast('복사하지 못했습니다', true); }
}

function deleteCard(c) {
  if (!c) return;
  STATE.cards = STATE.cards.filter(function (x) { return x.id !== c.id; });
  saveState();
  ['front', 'back'].forEach(function (k) {
    if (!c[k]) return;
    var p = c[k];
    imgDel(p);
    IMG_QUEUE = IMG_QUEUE.filter(function (x) { return x !== p; });
    if (hasToken()) {
      try { ghDeleteContents(GH.dir + p, 'business-cards: 명함 이미지 삭제').catch(function () { }); } catch (e) { }
    }
  });
  queueSave();
  scheduleSync();
  if (UI.detailId === c.id) closeDetail();
  if (EDIT && EDIT.mode === 'edit' && EDIT.cardId === c.id) closeEditor();
  renderAll();
  toast('명함을 삭제했습니다');
}

/* ------------------------------ 이미지 확대 ------------------------------ */
function openZoom(src) {
  if (!src) return;
  var img = $('#zoomImg');
  img.src = src; img.classList.remove('zoomed');
  $('#zoom').hidden = false;
}
function closeZoom() {
  $('#zoom').hidden = true;
  $('#zoomImg').removeAttribute('src');
}

/* =========================================================================
   그룹 · 내보내기
   ========================================================================= */
function applyGroupEditUI() {
  var btn = $('#btnGroupEdit');
  if (btn) {
    btn.classList.toggle('active', !!UI.groupEditMode);
    btn.setAttribute('aria-pressed', UI.groupEditMode ? 'true' : 'false');
    btn.setAttribute('aria-label', UI.groupEditMode ? '그룹 수정·삭제 완료' : '그룹 수정·삭제');
    btn.innerHTML = UI.groupEditMode ? icon('check', 'ic-sm') + '<span>완료</span>' : icon('edit', 'ic-sm');
  }
  var hint = $('#groupHint');
  if (hint) hint.textContent = UI.groupEditMode ? '그룹 이름을 바꾸거나 그룹을 삭제할 수 있습니다.' : '그룹을 누르면 그 그룹의 명함만 모아 봅니다.';
  var box = $('#view-groups');
  if (box) box.classList.toggle('edit-mode', !!UI.groupEditMode);
}
function renderGroups() {
  var list = $('#groupList');
  if (!list) return;
  applyGroupEditUI();
  list.innerHTML = STATE.groups.map(function (g) {
    var n = groupCount(g.id);
    var actions = UI.groupEditMode
      ? '<div class="g-actions">' +
        '<button class="btn-sm" type="button" data-grename="' + esc(g.id) + '" aria-label="' + esc(g.name) + ' 이름 변경">' + icon('edit', 'ic-sm') + '<span>수정</span></button>' +
        (g.builtin
          ? '<button class="btn-sm" type="button" disabled aria-disabled="true" aria-label="기본 그룹은 삭제할 수 없습니다">' + icon('trash', 'ic-sm') + '<span>삭제</span></button>'
          : '<button class="btn-sm btn-danger" type="button" data-gdel="' + esc(g.id) + '" aria-label="' + esc(g.name) + ' 삭제">' + icon('trash', 'ic-sm') + '<span>삭제</span></button>') +
        '</div>'
      : '<span class="g-chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg></span>';
    return '<div class="g-row' + (UI.groupEditMode ? ' editing' : '') + '" data-gid="' + esc(g.id) + '">' +
      '<button class="g-open" type="button" data-gopen="' + esc(g.id) + '"' + (UI.groupEditMode ? ' aria-disabled="true" tabindex="-1"' : '') + ' aria-label="' + esc(g.name) + ' 그룹 명함 ' + n + '장 보기">' +
      '<div class="g-ico">' + icon('folder') + '</div>' +
      '<div class="g-info"><div class="g-name">' + esc(g.name) + (g.builtin ? ' <span class="g-tag">기본</span>' : '') + '</div>' +
      '<div class="g-sub">명함 ' + n + '장</div></div></button>' +
      actions + '</div>';
  }).join('');
}
function addGroup() {
  var input = $('#newGroupName');
  var name = String(input.value || '').trim();
  if (!name) { toast('새 그룹 이름을 입력해 주세요', true); input.focus(); return; }
  if (STATE.groups.some(function (g) { return g.name === name; })) { toast('이미 같은 이름의 그룹이 있습니다', true); return; }
  STATE.groups.push({ id: uid('g'), name: name.slice(0, 24), builtin: false });
  input.value = '';
  saveState(); scheduleSync();
  renderGroups(); renderCards();
  toast('「' + name + '」 그룹을 추가했습니다');
}
function renameGroup(id) {
  var g = groupById(id);
  if (!g) return;
  var v = prompt('그룹 이름을 바꿔 주세요', g.name);
  if (v == null) return;
  v = String(v).trim().slice(0, 24);
  if (!v) { toast('이름을 입력해 주세요', true); return; }
  if (STATE.groups.some(function (x) { return x.id !== id && x.name === v; })) { toast('이미 같은 이름의 그룹이 있습니다', true); return; }
  g.name = v;
  saveState(); scheduleSync();
  renderAll();
  toast('그룹 이름을 바꿨습니다');
}
function deleteGroup(id) {
  var g = groupById(id);
  if (!g || g.builtin) return;
  var n = groupCount(id);
  if (!confirm('「' + g.name + '」 그룹을 삭제할까요?\n이 그룹의 명함 ' + n + '장은 「기타」로 이동합니다.')) return;
  STATE.cards.forEach(function (c) { if (c.groupId === id) c.groupId = 'etc'; });
  STATE.groups = STATE.groups.filter(function (x) { return x.id !== id; });
  if (UI.group === id) UI.group = 'all';
  saveState(); scheduleSync();
  renderAll();
  toast('그룹을 삭제했습니다');
}
function exportCsv() {
  if (!STATE.cards.length) { toast('내보낼 명함이 없습니다', true); return; }
  downloadFile('명함첩_' + dateStamp() + '.csv', csvOf(), 'text/csv;charset=utf-8');
  toast('CSV 파일을 저장했습니다 (' + STATE.cards.length + '장)');
}
function exportVcf() {
  if (!STATE.cards.length) { toast('내보낼 명함이 없습니다', true); return; }
  downloadFile('명함첩_' + dateStamp() + '.vcf', allVCard(), 'text/vcard;charset=utf-8');
  toast('vCard 파일을 저장했습니다 (' + STATE.cards.length + '장)');
}

/* =========================================================================
   설정
   ========================================================================= */
function fmtClock(ts) {
  if (!ts) return '';
  var d = new Date(ts);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function renderSettingsStatus() {
  var row = $('#ghStatusRow');
  if (!row) return;
  var txt = $('#ghStatusText');
  var tok = hasToken();
  row.classList.toggle('on', tok);
  if (tok) {
    txt.textContent = '연결됨 · sogic8-web/pickle-workspace' + (SYNC.busy ? ' (동기화 중…)' : '');
    $('#btnTokenClear').hidden = false;
    $('#ghTokenInput').placeholder = '연결됨 · 바꾸려면 새 토큰을 붙여넣기';
  } else {
    txt.textContent = '미연결 · 이 기기에만 임시 저장';
    $('#btnTokenClear').hidden = true;
    $('#ghTokenInput').placeholder = 'ghp_...';
  }
  var info = $('#syncInfo');
  if (info) {
    if (tok) {
      var parts = [];
      if (SYNC.lastSyncAt) parts.push('마지막 동기화 ' + fmtClock(SYNC.lastSyncAt));
      parts.push('명함 ' + STATE.cards.length + '장');
      parts.push('이미지 업로드 대기 ' + IMG_QUEUE.length + '개');
      if (SYNC.status === 'error' && SYNC.error) parts.push('오류: ' + SYNC.error);
      parts.push('저장 경로 pickle-workspace/business-cards/state.json');
      info.textContent = parts.join(' · ');
    } else {
      info.textContent = '토큰을 연결하면 명함 목록은 sogic8-web/pickle-workspace · business-cards/state.json, 명함 사진은 business-cards/images/ 에만 저장됩니다. 공개 저장소에는 개인정보를 저장하지 않습니다.';
    }
  }
  var chk = $('#autoSyncChk');
  if (chk) chk.checked = !!CFG.autoSync;
}
function renderEngineStatus() {
  var badgeText = $('#engineBadgeText');
  if (!badgeText) return;
  var g = keyOf('gemini'), q = keyOf('groq');
  var gm = String(CFG.models.gemini || '').trim() || AI.geminiDefault;
  var plan = g ? ('Gemini Vision 우선' + (q ? ' → Groq → 로컬 OCR' : ' → 로컬 OCR')) : q ? 'Groq Vision/Text 우선 → 로컬 OCR' : '로컬 OCR (Tesseract · kor+eng)';
  badgeText.textContent = 'OCR 우선 엔진: ' + plan;
  var tag = $('#engineBadgeTag');
  if (tag) tag.textContent = g ? 'Gemini 연결됨' : q ? 'Groq 연결됨' : '키 없이 동작';
  var steps = $('#engineSteps');
  if (steps) {
    steps.innerHTML = [
      { n: 1, on: !!g, t: 'Gemini Vision' + (g ? ' · ' + gm + ' (thinkingBudget 0 · 45초)' : ' · 키 없음') },
      { n: 2, on: !!q, t: 'Groq Vision / OCR 정리' + (q ? ' · 모델 자동 탐색' : ' · 키 없음') },
      { n: 3, on: true, t: '로컬 OCR (Tesseract kor+eng) — 항상 대체 동작' }
    ].map(function (s) {
      return '<div class="engine-step' + (s.on ? ' on' : '') + '"><span class="num">' + s.n + '</span><span>' + esc(s.t) + '</span></div>';
    }).join('');
  }
}
function renderSettingsView() {
  var a = document.activeElement;
  var gi = $('#geminiKeyInput'), gr = $('#groqKeyInput');
  if (gi && a !== gi) gi.value = keyOf('gemini');
  if (gr && a !== gr) gr.value = keyOf('groq');
  renderSettingsStatus();
  renderEngineStatus();
}
function setFieldMsg(sel, cls, text) {
  var el = $(sel);
  if (!el) return;
  el.className = 'field-msg' + (cls ? ' ' + cls : '');
  el.textContent = text || '';
}

function onSaveToken() {
  var input = $('#ghTokenInput');
  var t = String(input.value || '').trim();
  if (!t) { setFieldMsg('#ghTokenMsg', 'err', 'GitHub 토큰을 입력해 주세요'); return; }
  if (/^gsk_/.test(t)) { setFieldMsg('#ghTokenMsg', 'err', 'Groq API 키(gsk_)가 GitHub 토큰 칸에 입력됐습니다 — 아래 Groq API 키 칸에 넣어 주세요'); return; }
  if (/^AIza/.test(t)) { setFieldMsg('#ghTokenMsg', 'err', 'Gemini API 키(AIza…)가 GitHub 토큰 칸에 입력됐습니다 — 아래 Gemini API 키 칸에 넣어 주세요'); return; }
  if (!/^(ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)/.test(t)) { setFieldMsg('#ghTokenMsg', 'err', 'GitHub 토큰은 ghp_ 또는 github_pat_ 로 시작합니다'); return; }
  setFieldMsg('#ghTokenMsg', '', '토큰 확인 중…');
  verifyGithubToken(t).then(function (r) {
    if (!r.ok) { setFieldMsg('#ghTokenMsg', 'err', r.error); return; }
    lsSet(LS.token, t);
    input.value = '';
    setFieldMsg('#ghTokenMsg', 'ok', '✓ GitHub 토큰을 연결했습니다');
    toast('GitHub 토큰을 연결했습니다');
    SYNC.status = 'idle';
    updateSyncUI();
    return pullSharedKeys(false).then(function () {
      renderEngineStatus();
      return pullState(true);
    }).then(function () { renderAll(); });
  });
}
function onClearToken() {
  if (!hasToken()) return;
  if (!confirm('이 기기의 피클 앱에서 GitHub 토큰을 해제할까요?\n(명함은 이 기기에 그대로 남고, 동기화만 멈춥니다)')) return;
  lsDel(LS.token);
  SYNC.status = 'local'; SYNC.error = '';
  updateSyncUI();
  renderSettingsView();
  setFieldMsg('#ghTokenMsg', 'warn', '연결을 해제했습니다 — 이 기기에만 저장됩니다');
  toast('GitHub 토큰 연결을 해제했습니다');
}
function onGeminiTest() {
  var key = String($('#geminiKeyInput').value || '').trim();
  if (/^ghp_|^github_pat_/.test(key)) { setFieldMsg('#geminiMsg', 'err', 'GitHub 토큰(ghp_)이 Gemini 키 칸에 입력됐습니다 — 위 GitHub 토큰 칸에 넣어 주세요'); return; }
  if (/^gsk_/.test(key)) { setFieldMsg('#geminiMsg', 'err', 'Groq API 키(gsk_)입니다 — 아래 Groq API 키 칸에 넣어 주세요'); return; }
  if (!key) { setFieldMsg('#geminiMsg', 'err', 'Gemini API 키를 입력해 주세요'); return; }
  if (!/^AIza/.test(key)) { setFieldMsg('#geminiMsg', 'err', 'Gemini API 키는 보통 AIza로 시작합니다 — 키를 다시 확인해 주세요'); return; }
  setFieldMsg('#geminiMsg', '', '연결 테스트 중… (최대 10초)');
  var btn = $('#btnGeminiTest'); if (btn) btn.disabled = true;
  testGeminiKey(key).then(function (r) {
    if (btn) btn.disabled = false;
    if (r.ok) {
      setFieldMsg('#geminiMsg', 'ok', r.message + ' · 키를 저장했습니다');
      saveApiKeyEverywhere('gemini', key);
    } else {
      if (r.status === 429 || r.status === 204 || r.status >= 500 || !r.status) {
        saveApiKeyEverywhere('gemini', key);
        setFieldMsg('#geminiMsg', 'warn', r.message + ' · 키 형식은 정상이라 저장했습니다');
      } else {
        setFieldMsg('#geminiMsg', 'err', r.message);
      }
    }
    renderEngineStatus();
  });
}
function onGroqTest() {
  var key = String($('#groqKeyInput').value || '').trim();
  if (/^ghp_|^github_pat_/.test(key)) { setFieldMsg('#groqMsg', 'err', 'GitHub 토큰(ghp_)이 Groq 키 칸에 입력됐습니다 — 위 GitHub 토큰 칸에 넣어 주세요'); return; }
  if (/^AIza/.test(key)) { setFieldMsg('#groqMsg', 'err', 'Gemini API 키(AIza…)입니다 — 위 Gemini API 키 칸에 넣어 주세요'); return; }
  if (!key) { setFieldMsg('#groqMsg', 'err', 'Groq API 키를 입력해 주세요'); return; }
  if (!/^gsk_/.test(key)) { setFieldMsg('#groqMsg', 'err', 'Groq API 키는 gsk_ 로 시작합니다 — 키를 다시 확인해 주세요'); return; }
  setFieldMsg('#groqMsg', '', '연결 테스트 중… (최대 10초)');
  var btn = $('#btnGroqTest'); if (btn) btn.disabled = true;
  testGroqKey(key).then(function (r) {
    if (btn) btn.disabled = false;
    if (r.ok) {
      setFieldMsg('#groqMsg', 'ok', r.message + ' · 키를 저장했습니다');
      saveApiKeyEverywhere('groq', key);
    } else {
      if (r.status === 429 || r.status === 204 || r.status >= 500 || !r.status) {
        saveApiKeyEverywhere('groq', key);
        setFieldMsg('#groqMsg', 'warn', r.message + ' · 키 형식은 정상이라 저장했습니다');
      } else {
        setFieldMsg('#groqMsg', 'err', r.message);
      }
    }
    renderEngineStatus();
  });
}

/* ------------------------------ 콜백 ------------------------------ */
function onRemoteApplied(manual) {
  renderAll();
}
function onKeysUpdated() {
  renderSettingsView();
  renderEngineStatus();
}

/* =========================================================================
   명함 사진 촬영·업로드 (상세 시트 빈 사진 자리 / 내 명함 공통)
   ========================================================================= */
function openPhotoPicker(ctx) {
  PHOTO_PICK = ctx || null;
  var el = $('#photoPicker');
  if (el) el.hidden = false;
}
function closePhotoPicker() {
  var el = $('#photoPicker');
  if (el) el.hidden = true;
}
function pickPhotoFrom(kind) {
  if (!PHOTO_PICK) return;
  closePhotoPicker();
  /* 사용자 제스처를 유지한 채 숨김 input 을 직접 클릭 */
  var inp = kind === 'camera' ? $('#filePickCam') : $('#filePickGal');
  if (!inp) return;
  inp.value = '';
  inp.click();
}
function onPickedPhotoFile(file) {
  var pick = PHOTO_PICK;
  if (!pick || !file) return;
  PHOTO_PICK = null;
  if (pick.context === 'my') { onPickedMyPhoto(file, pick.side || 'front'); return; }
  onPickedDetailPhoto(file, pick);
}
function onPickedDetailPhoto(file, pick) {
  var c = getCard(pick.cardId);
  if (!c) return;
  var side = pick.side === 'back' ? 'back' : 'front';
  /* v7: 상세 시트 빈 사진 자리·사진 변경 — 자르기 모달에서 원근 보정한 사진으로 기존 OCR·저장 흐름 진행 */
  cropThenPrepare(file, function (ph) {
    var cur = getCard(pick.cardId);
    if (!cur) return;
    runDetailPhotoPrepared(cur, side, ph);
  });
}
function runDetailPhotoPrepared(c, side, ph) {
  PHOTO_BUSY = { cardId: c.id, side: side, step: '명함 인식 중…' };
  if (UI.detailId === c.id) renderDetail();
  var backOcrP = Promise.resolve('');
  if (side === 'front' && c.back) {
    var bimg = imgGet(c.back);
    if (bimg) backOcrP = prepareSavedPhoto(bimg).then(function (p) { return p.ocr; }).catch(function () { return ''; });
  }
  backOcrP.then(function (backOcr) {
    if (!PHOTO_BUSY) return null;
    PHOTO_BUSY.step = '명함 인식 중…';
    if (UI.detailId === c.id) renderDetail();
    return recognizeCard(ph.ocr, backOcr, function () {
      /* 로딩 문구는 「명함 인식 중…」로 유지 */
      if (!PHOTO_BUSY) return;
      PHOTO_BUSY.step = '명함 인식 중…';
    }).then(function (res) { return { ok: true, res: res, ph: ph }; },
      function (err) { return { ok: false, err: err, ph: ph }; });
  }).then(function (out) {
    PHOTO_BUSY = null;
    if (!out) return;
    var cur = getCard(c.id);
    if (!cur) { if (UI.detailId === c.id) renderDetail(); return; }
    if ($('#sheet').hidden) return;   /* 처리 중 상세를 닫았으면 열지 않음 */
    var photoUpdate = { side: side, save: out.ph.save, ocr: out.ph.ocr };
    if (out.ok) {
      var res = out.res;
      openEditor({
        mode: 'edit', cardId: c.id, photoUpdate: photoUpdate,
        recognizedFields: res.fields, engine: res.engine, label: res.label, errors: res.errors || [],
        notice: '명함에서 읽은 최신 정보로 채웠습니다 (' + (res.label || res.engine) + '). 확인 후 저장해 주세요.'
      });
    } else {
      var msg = (out.err && out.err.message) ? out.err.message : '인식 실패';
      openEditor({
        mode: 'edit', cardId: c.id, photoUpdate: photoUpdate,
        recognizedFields: null, errors: [msg],
        notice: '사진에서 명함 정보를 읽지 못했습니다. 사진은 새로 올렸으니 직접 확인·수정해 주세요.'
      });
      toast('명함 정보를 읽지 못했습니다 — 사진은 유지했으니 직접 수정해 주세요', true);
    }
    if (UI.detailId === c.id) renderDetail();
  }).catch(function () {
    PHOTO_BUSY = null;
    if (UI.detailId === c.id) renderDetail();
    toast('사진을 불러오지 못했습니다', true);
  });
}

/* =========================================================================
   내 명함(본인) — 홈 카드 · 등록/수정 시트 · QR 교환 · 전달
   ========================================================================= */
function renderMyCard() {
  var box = $('#myCardBox');
  if (!box) return;
  var c = STATE.myCard;
  if (!c) {
    box.innerHTML =
      '<section class="my-card is-empty" aria-label="내 명함">' +
      '<div class="mc-head"><span class="mc-kicker">' + icon('card', 'ic-sm') + '내 명함</span></div>' +
      '<div class="mc-empty">' +
      '<div class="mc-empty-ic">' + icon('card') + '</div>' +
      '<div class="mc-empty-txt"><b>아직 내 명함이 없어요</b><p>내 명함을 등록하면 QR·공유로 바로 전달할 수 있어요</p></div>' +
      '</div>' +
      '<div class="mc-actions single"><button class="mc-btn black" type="button" data-mc="new">' + icon('plus') + '내 명함 등록</button></div>' +
      '</section>';
    return;
  }
  var role = [c.title, c.dept].filter(Boolean).join(' / ');
  var cached = c.front ? imgGet(c.front) : '';
  var thumb = cached
    ? '<img src="' + esc(cached) + '" alt="내 명함 사진">'
    : (c.front ? icon('card') : icon('camera', 'ic-sm') + '<span>사진 추가</span>');
  box.innerHTML =
    '<section class="my-card" aria-label="내 명함">' +
    '<div class="mc-head"><span class="mc-kicker">' + icon('card', 'ic-sm') + '내 명함</span>' +
    '<button class="mc-edit" type="button" data-mc="edit">수정</button></div>' +
    '<div class="mc-body" data-mc="edit" role="button" tabindex="0" aria-label="내 명함 수정">' +
    '<div class="mc-info">' +
    '<div class="mc-name-row"><span class="mc-name">' + esc(c.name || '(이름 없음)') + '</span><span class="mc-me">본인</span></div>' +
    (role ? '<div class="mc-role">' + esc(role) + '</div>' : '') +
    (c.company ? '<div class="mc-co">' + esc(c.company) + '</div>' : '') +
    '</div>' +
    '<div class="mc-thumb' + (!c.front ? ' is-empty' : '') + '"' +
    (!c.front ? ' data-mc="photo" role="button" tabindex="0" aria-label="내 명함 사진 추가"' : '') +
    (c.front && !cached ? ' data-mcimg="' + esc(c.front) + '"' : '') + '>' + thumb + '</div>' +
    '</div>' +
    '<div class="mc-actions">' +
    '<button class="mc-btn black" type="button" data-mc="qr">' + icon('qr') + 'QR로 교환</button>' +
    '<button class="mc-btn line" type="button" data-mc="share">' + icon('share') + '내 명함 전달</button>' +
    '</div>' +
    '</section>';
  var th = box.querySelector('[data-mcimg]');
  if (th && hasToken()) {
    var path = th.getAttribute('data-mcimg');
    ensureImage(path).then(function (url) {
      if (url && document.body.contains(th)) {
        th.removeAttribute('data-mcimg');
        th.innerHTML = '<img src="' + esc(url) + '" alt="내 명함 사진">';
      }
    });
  }
}

/* ---- 내 명함 등록/수정 시트 ---- */
function openMyEditor() {
  var c = STATE.myCard;
  var fields = c ? pickFields(c) : emptyFields();
  var front = c && c.front ? (imgGet(c.front) || '') : '';
  var back = c && c.back ? (imgGet(c.back) || '') : '';
  MYED = {
    fields: fields, front: front, back: back, ocrFront: '', ocrBack: '',
    engine: c ? 'edit' : '', label: '', errors: [], ocrRunning: false, busy: false
  };
  if (c && c.front && !front && hasToken()) {
    ensureImage(c.front).then(function (u) {
      if (u && MYED && STATE.myCard && STATE.myCard.front === c.front && !MYED.front) { MYED.front = u; renderMyEditor(); }
    });
  }
  if (c && c.back && !back && hasToken()) {
    ensureImage(c.back).then(function (u) {
      if (u && MYED && STATE.myCard && STATE.myCard.back === c.back && !MYED.back) { MYED.back = u; renderMyEditor(); }
    });
  }
  renderMyEditor();
  $('#myEditor').hidden = false;
}
function closeMyEditor() {
  var el = $('#myEditor'); if (el) el.hidden = true;
  MYED = null;
}
function myFieldHtml(key, label, val, opt) {
  opt = opt || {};
  var cls = 'fld' + (opt.full ? ' full' : '');
  var input;
  if (key === 'memo') {
    input = '<textarea id="my_' + key + '" placeholder="' + esc(opt.placeholder || '') + '" maxlength="1000">' + esc(val) + '</textarea>';
  } else {
    input = '<input id="my_' + key + '" type="' + (opt.type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(opt.placeholder || '') + '"' +
      (opt.inputmode ? ' inputmode="' + opt.inputmode + '"' : '') +
      (opt.maxlength ? ' maxlength="' + opt.maxlength + '"' : '') + ' autocomplete="off" autocapitalize="off">';
  }
  return '<div class="' + cls + '"><label for="my_' + key + '">' + label + (opt.req ? ' <span class="req">*</span>' : '') + '</label>' + input + '</div>';
}
function myEngineChip(e) {
  if (e.ocrRunning) return '<span class="chip-engine warn"><span class="spinner" style="width:12px;height:12px;border-width:1.8px"></span>사진에서 읽는 중…</span>';
  if (e.engine === 'gemini' || e.engine === 'groq-vision' || e.engine === 'groq-text' || e.engine === 'tesseract') {
    return '<span class="chip-engine">' + icon('check', 'ic-sm') + esc(e.label || '사진에서 읽음') + '</span>';
  }
  if (e.engine === 'edit') return '<span class="chip-engine" style="background:var(--panel2);color:var(--muted);border-color:var(--line)">등록된 내 명함</span>';
  return '<span class="chip-engine" style="background:var(--panel2);color:var(--muted);border-color:var(--line)">직접 입력</span>';
}
function renderMyEditor() {
  if (!MYED) return;
  var e = MYED;
  var panel = $('#myEditorPanel');
  if (!panel) return;
  var frontHtml, backHtml;
  if (e.front) {
    frontHtml = '<img src="' + esc(e.front) + '" alt="앞면" data-myzoom="front"><button class="photo-x" id="myFrontRemove" type="button" aria-label="앞면 사진 빼기">✕</button><span class="photo-tag">앞면</span>';
  } else {
    frontHtml = '<button class="add-back" id="myAddFront" type="button">' + icon('plus', 'ic-sm') + '앞면 사진 추가</button>';
  }
  if (e.back) {
    backHtml = '<img src="' + esc(e.back) + '" alt="뒷면" data-myzoom="back"><button class="photo-x" id="myBackRemove" type="button" aria-label="뒷면 사진 빼기">✕</button><span class="photo-tag">뒷면</span>';
  } else {
    backHtml = '<button class="add-back" id="myAddBack" type="button">' + icon('plus', 'ic-sm') + '뒷면 사진 추가</button>';
  }
  var errHtml = (e.errors && e.errors.length) ? '<span class="chip-engine err">AI 대체: ' + esc(e.errors[e.errors.length - 1]) + '</span>' : '';
  var noticeHtml = e.notice ? '<div class="ed-notice' + (e.noticeWarn ? ' warn' : '') + '">' + icon(e.noticeWarn ? 'info' : 'check', 'ic-sm') + '<span>' + esc(e.notice) + '</span></div>' : '';
  var f = e.fields;
  var formHtml =
    myFieldHtml('name', '이름', f.name, { req: true, placeholder: '홍길동', maxlength: 60 }) +
    myFieldHtml('title', '직함', f.title, { placeholder: '주무관', maxlength: 60 }) +
    myFieldHtml('company', '회사', f.company, { full: true, placeholder: '회사·기관명', maxlength: 120 }) +
    myFieldHtml('dept', '부서', f.dept, { placeholder: '부서·팀', maxlength: 80 }) +
    myFieldHtml('mobile', '휴대폰', f.mobile, { placeholder: '010-0000-0000', inputmode: 'tel', maxlength: 40 }) +
    myFieldHtml('tel', '유선전화', f.tel, { placeholder: '02-000-0000', inputmode: 'tel', maxlength: 40 }) +
    myFieldHtml('fax', '팩스', f.fax, { placeholder: '', inputmode: 'tel', maxlength: 40 }) +
    myFieldHtml('email', '이메일', f.email, { full: true, type: 'email', placeholder: 'name@company.com', inputmode: 'email', maxlength: 120 }) +
    myFieldHtml('website', '웹사이트', f.website, { placeholder: 'https://', inputmode: 'url', maxlength: 200 }) +
    myFieldHtml('address', '주소', f.address, { full: true, placeholder: '도로명 주소', maxlength: 240 }) +
    myFieldHtml('memo', '메모', f.memo, { full: true, placeholder: '함께 전달할 메모 (선택)', maxlength: 1000 });
  var hasCard = !!STATE.myCard;
  panel.innerHTML =
    '<div class="sheet-head">' +
    '<button class="icon-btn" id="myClose" type="button" aria-label="닫기">' + icon('close') + '</button>' +
    '<h2>내 명함 ' + (hasCard ? '수정' : '등록') + '</h2>' +
    '<button class="btn-primary" id="mySaveTop" type="button" style="height:38px;padding:0 15px;font-size:13.5px;border-radius:11px">저장</button>' +
    '</div>' +
    '<div class="sheet-body">' +
    noticeHtml +
    '<div class="ed-photos">' +
    '<div class="ed-photo">' + frontHtml + '</div>' +
    '<div class="ed-photo">' + backHtml + '</div>' +
    '</div>' +
    '<div class="ed-meta">' + myEngineChip(e) + errHtml + (e.front ? '<button class="btn-sm" id="myRetry" type="button" style="margin-left:auto">' + icon('sync', 'ic-sm') + ' 다시 인식</button>' : '') + '</div>' +
    '<form class="ed-form" id="myForm" autocomplete="off" onsubmit="return false">' + formHtml + '</form>' +
    '<p class="small" style="padding:0 16px">내 명함 정보는 이 기기와 비공개 저장소(pickle-workspace)에만 저장되며, 공개 사이트에는 올라가지 않습니다.</p>' +
    '<div style="height:14px"></div>' +
    '</div>' +
    '<div class="sheet-foot">' +
    '<button class="btn-primary" id="mySave" type="button">' + (hasCard ? '수정 저장' : '내 명함 등록') + '</button>' +
    '</div>';
  $('#myClose').onclick = closeMyEditor;
  $('#mySave').onclick = saveMyEditor;
  $('#mySaveTop').onclick = saveMyEditor;
  var retry = $('#myRetry'); if (retry) retry.onclick = rerunMyOcr;
  var addFront = $('#myAddFront');
  if (addFront) addFront.onclick = function () { openPhotoPicker({ context: 'my', side: 'front' }); };
  var addBack = $('#myAddBack');
  if (addBack) addBack.onclick = function () { openPhotoPicker({ context: 'my', side: 'back' }); };
  var frontRemove = $('#myFrontRemove');
  if (frontRemove) frontRemove.onclick = function () { if (!MYED) return; MYED.front = ''; MYED.ocrFront = ''; renderMyEditor(); };
  var backRemove = $('#myBackRemove');
  if (backRemove) backRemove.onclick = function () { if (!MYED) return; MYED.back = ''; MYED.ocrBack = ''; renderMyEditor(); };
  $$('[data-myzoom]', panel).forEach(function (im) { im.onclick = function () { openZoom(im.src); }; });
}
function readMyEditorForm() {
  if (!MYED) return;
  var f = MYED.fields;
  ['name', 'company', 'dept', 'title', 'mobile', 'tel', 'fax', 'email', 'website', 'address', 'memo'].forEach(function (k) {
    var el = $('#my_' + k);
    if (el) f[k] = String(el.value || '').trim();
  });
}
function onPickedMyPhoto(file, side) {
  if (!file) return;
  var target = side || 'front';
  if (!MYED) {
    /* 홈의 내 명함 빈 사진 자리에서 바로 촬영·업로드한 경우 */
    openMyEditor();
    if (!MYED) return;
  }
  /* v7: 내 명함 등록/수정 시트 사진도 자르기 모달에서 원근 보정 후 OCR */
  cropThenPrepare(file, function (ph) {
    if (!MYED) return;
    if (target === 'back') { MYED.back = ph.save; MYED.ocrBack = ph.ocr; renderMyEditor(); return; }
    MYED.front = ph.save; MYED.ocrFront = ph.ocr;
    rerunMyOcr();
  });
}
function rerunMyOcr() {
  if (!MYED || MYED.ocrRunning) return;
  var e = MYED;
  readMyEditorForm();
  e.ocrRunning = true; e.notice = ''; e.noticeWarn = false; renderMyEditor();
  var prep;
  if (e.ocrFront) prep = Promise.resolve();
  else if (e.front) prep = prepareSavedPhoto(e.front).then(function (p) { e.ocrFront = p.ocr; e.front = p.save; });
  else prep = Promise.reject(new Error('사진이 없습니다'));
  prep.then(function () {
    return recognizeCard(e.ocrFront, e.ocrBack || '', function (text) {
      var chip = document.querySelector('#myEditorPanel .chip-engine');
      if (chip) chip.innerHTML = '<span class="spinner" style="width:12px;height:12px;border-width:1.8px"></span>' + esc(text);
    });
  }).then(function (res) {
    if (MYED !== e) return;
    /* 인식된 비어 있지 않은 필드만 최신값으로 덮어쓰고, 빈 값은 기존 값 유지 */
    var merged = Object.assign({}, e.fields);
    var rec = res.fields || {};
    ['name', 'company', 'dept', 'title', 'mobile', 'tel', 'fax', 'email', 'website', 'address'].forEach(function (k) {
      var nv = String(rec[k] || '').trim();
      if (nv) merged[k] = nv;
    });
    e.fields = merged;
    e.engine = res.engine; e.label = res.label; e.errors = res.errors || [];
    e.ocrRunning = false;
    e.notice = '명함에서 읽은 최신 정보로 채웠습니다 (' + (res.label || res.engine) + '). 확인 후 저장해 주세요.';
    e.noticeWarn = false;
    renderMyEditor();
    toast('명함 사진에서 정보를 읽었습니다 (' + (res.label || res.engine) + ')');
  }).catch(function (err) {
    if (MYED !== e) return;
    e.ocrRunning = false;
    e.errors = [err && err.message ? err.message : '인식 실패'];
    e.notice = '사진에서 명함 정보를 읽지 못했습니다. 사진은 새로 올렸으니 직접 확인·수정해 주세요.';
    e.noticeWarn = true;
    renderMyEditor();
    toast('인식하지 못했습니다 — 사진은 유지했으니 직접 수정해 주세요', true);
  });
}
function applyMyCardImageField(side) {
  var path = imagePathFor(MYCARD_ID, side);
  var cur = MYED[side] || '';
  var prev = (STATE.myCard && STATE.myCard[side]) || '';
  if (cur) {
    var changed = imgGet(path) !== cur;
    if (changed && !imgPut(path, cur)) return prev || '';
    if (changed || prev !== path) queueAdd(path);
    if (prev && prev !== path) {
      /* 기존 경로가 다르면 옛 이미지 정리 */
      imgDel(prev);
      IMG_QUEUE = IMG_QUEUE.filter(function (p) { return p !== prev; });
      queueSave();
      if (hasToken()) { try { ghDeleteContents(GH.dir + prev, 'business-cards: 명함 이미지 삭제').catch(function () { }); } catch (err) { } }
    }
    return path;
  }
  if (prev) {
    imgDel(prev);
    IMG_QUEUE = IMG_QUEUE.filter(function (p) { return p !== prev; });
    queueSave();
    if (hasToken()) { try { ghDeleteContents(GH.dir + prev, 'business-cards: 명함 이미지 삭제').catch(function () { }); } catch (err) { } }
  }
  return '';
}
function saveMyEditor() {
  if (!MYED || MYED.busy) return;
  readMyEditorForm();
  var f = MYED.fields;
  if (!f.name) {
    toast('이름을 입력해 주세요', true);
    var nel = $('#my_name'); if (nel) nel.focus();
    return;
  }
  MYED.busy = true;
  var front = applyMyCardImageField('front');
  var back = applyMyCardImageField('back');
  var m = Object.assign({ name: '', company: '', dept: '', title: '', mobile: '', tel: '', fax: '', email: '', website: '', address: '', memo: '' },
    pickFields(f), { front: front, back: back, updatedAt: Date.now() });
  STATE.myCard = sanitizeMyCard(m);
  saveState();
  scheduleSync();
  MYED.busy = false;
  closeMyEditor();
  renderAll();
  toast(STATE.myCard ? '내 명함을 저장했습니다' : '내 명함을 삭제했습니다');
}

/* ---- QR로 교환 (로컬에서 QR 생성 · 외부 전송 없음) ---- */
function buildMyQrSvg(text) {
  if (typeof qrcode !== 'function' || !text) return '';
  try {
    if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs['UTF-8']) qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    var qr = qrcode(0, 'M');
    qr.addData(text, 'Byte');
    qr.make();
    return qr.createSvgTag({ cellSize: 8, margin: 32, alt: '내 명함 연락처 QR 코드', title: '내 명함 QR' });
  } catch (e) { return ''; }
}
function openMyQr() {
  if (!STATE.myCard) { openMyEditor(); return; }
  renderMyQr();
  var modal = $('#qrModal'); if (modal) modal.hidden = false;
}
function closeMyQr() {
  var modal = $('#qrModal'); if (modal) modal.hidden = true;
}
function renderMyQr() {
  var c = STATE.myCard;
  if (!c) return;
  var panel = $('#qrPanel'); if (!panel) return;
  var svg = buildMyQrSvg(myCardQrText());
  var role = [c.title, c.dept].filter(Boolean).join(' / ');
  var line = [role, c.company].filter(Boolean).join(' · ');
  panel.innerHTML =
    '<button class="icon-btn qr-close" id="qrClose" type="button" aria-label="닫기">' + icon('close') + '</button>' +
    '<h2 class="qr-title">내 명함 QR</h2>' +
    '<p class="qr-sub">상대방이 휴대폰 카메라로 스캔하면 연락처가 바로 저장됩니다</p>' +
    '<div class="qr-who"><div class="nm">' + esc(c.name || '') + '</div>' +
    (line ? '<div class="ln">' + esc(line) + '</div>' : '') + '</div>' +
    '<div class="qr-box" id="qrBox">' + (svg || '<p class="qr-fail">QR을 만들지 못했습니다</p>') + '</div>' +
    '<p class="qr-hint">QR은 이 기기 안에서만 만들어요 — 연락처 정보가 외부로 전송되지 않습니다.</p>' +
    '<div class="qr-btns">' +
    '<button class="btn-primary" id="qrSaveVcf" type="button">' + icon('download') + '연락처 파일(.vcf) 저장</button>' +
    '<button class="btn-ghost" id="qrEdit" type="button">' + icon('edit') + '정보 수정</button>' +
    '</div>';
  $('#qrClose').onclick = closeMyQr;
  $('#qrSaveVcf').onclick = function () {
    downloadFile(myCardVcfFileName(c), vCardOf(c), 'text/vcard;charset=utf-8');
    toast('내 명함 연락처 파일(.vcf)을 저장했습니다');
  };
  $('#qrEdit').onclick = function () { closeMyQr(); openMyEditor(); };
}

/* ---- 내 명함 전달 (Web Share API → 파일/텍스트, 미지원 시 공유 시트) ---- */
function copyPlainText(t) {
  return new Promise(function (resolve) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { resolve(true); }, function () { resolve(fallbackCopyPlain(t)); });
    } else resolve(fallbackCopyPlain(t));
  });
}
function fallbackCopyPlain(t) {
  try {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch (e) { return false; }
}
/* =========================================================================
   내 명함 전달 시트 (v9)
   — 카톡·문자 등 앱 공유 창에는 앞면 명함 사진(image/jpeg 단일 파일) + 연락처
     텍스트만 넘긴다(.vcf 혼합 금지). 시트를 여는 순간 frontJpgFile 을 미리
     준비(prefetch)해 navigator.share 호출 때 await 로 user activation 이
     만료되지 않게 한다.
   ========================================================================= */
function shareFileSafeName(c) {
  return String((c && c.name) || '내명함').replace(/[\\/:*?"<>|]/g, '_').trim() || '내명함';
}
function sharePhotoFileName(c) { return '명함_' + shareFileSafeName(c) + '.jpg'; }

/* data URL → Blob (동기) — 시트를 여는 즉시 File 을 만들기 위해 */
function shareDataUrlToBlobSync(dataUrl) {
  try {
    var s = String(dataUrl || '');
    var i = s.indexOf(',');
    if (i < 0) return null;
    var head = s.slice(0, i), body = s.slice(i + 1);
    var mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    if (head.indexOf(';base64') < 0) return new Blob([decodeURIComponent(body)], { type: mime });
    var bin = atob(body), len = bin.length, arr = new Uint8Array(len);
    for (var k = 0; k < len; k++) arr[k] = bin.charCodeAt(k);
    return new Blob([arr], { type: mime });
  } catch (e) { return null; }
}
/* 앞면 명함 사진 data URL — 기기 캐시(localStorage) 우선, 없으면 비공개 저장소(ensureImage)에서 받는다 */
function resolveShareFrontDataUrl(c) {
  if (!c || !c.front) return Promise.resolve('');
  var local = imgGet(c.front);
  if (local) return Promise.resolve(local);
  if (typeof hasToken === 'function' && hasToken()) return ensureImage(c.front);
  return Promise.resolve('');
}
/* 앞면 명함 사진 Blob — 캐시든 비공개 GitHub 저장소든 최종적으로 image/jpeg Blob 으로 */
function getFrontBlob(c, dataUrl) {
  c = c || STATE.myCard;
  var srcP = dataUrl ? Promise.resolve(dataUrl) : resolveShareFrontDataUrl(c);
  return srcP.then(function (du) {
    if (!du) return null;
    var blob = shareDataUrlToBlobSync(du);
    if (!blob) return null;
    if (blob.type === 'image/jpeg') return blob;
    /* JPEG 가 아니면 캔버스로 JPEG 재인코딩 */
    return blobToDataUrl(blob).then(function (raw) { return resizeDataUrl(raw, 2000, 0.92); })
      .then(function (jpegUrl) { return shareDataUrlToBlobSync(jpegUrl); });
  }).catch(function () { return null; });
}
/* frontJpgFile — File([blob], '명함_<이름>.jpg', { type: 'image/jpeg' }) */
function getFrontShareFile(c, dataUrl) {
  c = c || STATE.myCard;
  return getFrontBlob(c, dataUrl).then(function (blob) {
    if (!blob) return null;
    try { return new File([blob], sharePhotoFileName(c), { type: 'image/jpeg' }); }
    catch (e) { return null; }
  }).catch(function () { return null; });
}
function shareSyncFileFromDataUrl(c, dataUrl) {
  var blob = shareDataUrlToBlobSync(dataUrl);
  if (!blob || blob.type !== 'image/jpeg') return null;
  try { return new File([blob], sharePhotoFileName(c), { type: 'image/jpeg' }); }
  catch (e) { return null; }
}
function shareFrontHtml() {
  var s = SHARE;
  if (s && s.dataUrl) {
    return '<div class="share-front" id="shareFront"><img src="' + esc(s.dataUrl) + '" alt="내 명함 앞면 명함" id="shareFrontImg"></div>';
  }
  if (s && s.loading) {
    return '<div class="share-front is-loading" id="shareFront"><span class="spinner"></span><span>앞면 명함 사진을 불러오는 중…</span></div>';
  }
  return '<div class="share-front is-empty" id="shareFront">' +
    '<div class="share-empty-ic">' + icon('image') + '</div>' +
    '<b>앞면 명함 사진이 없습니다</b>' +
    '<span>앞면 명함 사진을 등록하면 사진과 함께 전달됩니다</span>' +
    '<button class="share-add-photo" id="shareAddPhoto" type="button" data-share-act="addphoto">' + icon('plus', 'ic-sm') + '사진 추가</button>' +
    '</div>';
}
function renderShareSheet() {
  var c = STATE.myCard, s = SHARE;
  var panel = $('#sharePanel'); if (!panel || !c || !s) return;
  var text = s.text || myCardSummaryText(c);
  var smsHref = 'sms:?&body=' + encodeURIComponent(text || '');
  var hasPhoto = !!s.dataUrl;
  panel.innerHTML =
    '<div class="sheet-head">' +
    '<h2>내 명함 전달</h2>' +
    '<button class="icon-btn" id="shareClose" type="button" data-share-act="close" aria-label="닫기">' + icon('close') + '</button>' +
    '</div>' +
    '<div class="sheet-body share-body">' +
    '<div class="share-preview">' + shareFrontHtml() +
    '<div class="share-text" id="shareText">' + esc(text) + '</div>' +
    '</div>' +
    '<div class="share-actions">' +
    '<button class="share-primary" id="sharePhotoBtn" type="button" data-share-act="photo">' + icon('share') + '카톡·앱으로 사진 전달</button>' +
    '<div class="share-sms-label">' + icon('message', 'ic-sm') + '문자로 보내기 (SMS)</div>' +
    '<div class="share-row">' +
    '<a class="share-btn" id="shareSms" data-share-act="sms" href="' + esc(smsHref) + '">' + icon('message', 'ic-sm') + '문자로 열기 (텍스트)</a>' +
    '<button class="share-btn" id="shareSaveImg" type="button" data-share-act="saveimg"' + (hasPhoto ? '' : ' disabled') + '>' + icon('download', 'ic-sm') + '사진 저장</button>' +
    '</div>' +
    '<p class="share-hint">' + icon('info', 'ic-sm') + '<span>사진을 문자로 보낼 땐 위 <b>카톡·앱으로 사진 전달</b> → 공유 창에서 <b>메시지</b>를 선택하세요.</span></p>' +
    '<div class="share-row">' +
    '<button class="share-btn" id="shareCopy" type="button" data-share-act="copy">' + icon('copy', 'ic-sm') + '문구 복사</button>' +
    '<button class="share-btn" id="shareVcf" type="button" data-share-act="vcf">' + icon('download', 'ic-sm') + '연락처 파일 (.vcf)</button>' +
    '</div>' +
    '</div>' +
    '</div>';
}
function openShareSheet() {
  var c = STATE.myCard;
  if (!c) { openMyEditor(); return; }
  var panel = $('#sharePanel'); if (!panel) return;
  var gen = ++SHARE_GEN;
  var text = myCardSummaryText(c);
  var local = c.front ? imgGet(c.front) : '';
  var file = local ? shareSyncFileFromDataUrl(c, local) : null;
  SHARE = { gen: gen, c: c, text: text, dataUrl: local || '', loading: !!c.front && !local, file: file };
  renderShareSheet();
  var modal = $('#shareModal'); if (modal) modal.hidden = false;
  if (c.front && (!local || !file)) {
    /* 기기 캐시에 없거나 JPEG 가 아니라면 시트를 여는 즉시 미리 준비(prefetch) */
    resolveShareFrontDataUrl(c).then(function (du) {
      if (!SHARE || SHARE.gen !== gen) return null;
      return getFrontShareFile(c, du).then(function (f) {
        if (!SHARE || SHARE.gen !== gen) return;
        SHARE.dataUrl = du || '';
        SHARE.file = f;
        SHARE.loading = false;
        renderShareSheet();
      });
    }).catch(function () {
      if (SHARE && SHARE.gen === gen) { SHARE.loading = false; renderShareSheet(); }
    });
  }
}
function closeShareSheet() {
  var modal = $('#shareModal'); if (modal) modal.hidden = true;
  SHARE_GEN++;
  SHARE = null;
}
function shareTitleOf(c) { return '내 명함' + (c && c.name ? ' - ' + c.name : ''); }
function sharePhotoToApps() {
  var c = STATE.myCard; if (!c) return;
  var s = SHARE;
  var text = (s && s.text) || myCardSummaryText(c);
  var title = shareTitleOf(c);
  if (s && s.loading) { toast('앞면 명함 사진을 불러오는 중입니다. 잠시 후 다시 눌러 주세요', true); return; }
  var file = s && s.file;
  if (file && navigator.share) {
    var canFiles = false;
    if (typeof navigator.canShare === 'function') {
      try { canFiles = navigator.canShare({ files: [file] }); } catch (e) { canFiles = false; }
    }
    if (canFiles) {
      /* 안드로이드·삼성 브라우저·카카오톡: image/jpeg 단일 파일 + 텍스트 조합만 넘긴다 */
      try {
        navigator.share({ files: [file], title: title, text: text }).then(function () {
          toast('내 명함을 공유했습니다');
        }, function (err) {
          if (err && err.name === 'AbortError') return;
          toast('공유 창을 열지 못했습니다', true);
        });
      } catch (e) { toast('공유 창을 열지 못했습니다', true); }
      return;
    }
  }
  if (navigator.share) {
    try {
      navigator.share({ title: title, text: text }).then(function () {
        toast(file ? '이 브라우저는 사진 공유를 지원하지 않아 텍스트로 공유했습니다' : '내 명함 정보를 텍스트로 공유했습니다');
      }, function (err) {
        if (err && err.name === 'AbortError') return;
        toast('공유 창을 열지 못했습니다', true);
      });
    } catch (e) { toast('공유 창을 열지 못했습니다', true); }
    return;
  }
  /* Web Share API 미지원 — 사진 저장 + 문구 복사 폴백 */
  var saved = false;
  if (file) { downloadFile(sharePhotoFileName(c), file, 'image/jpeg'); saved = true; }
  copyPlainText(text).then(function (ok) {
    if (saved) toast('공유 창을 지원하지 않아 사진을 저장하고 문구를 복사했습니다');
    else toast(ok ? '공유 창을 지원하지 않아 문구를 복사했습니다' : '공유 창을 지원하지 않습니다 — 문구 복사·사진 저장을 눌러 주세요', !ok);
  });
}
function saveSharePhoto() {
  var c = STATE.myCard; if (!c) return;
  var s = SHARE;
  var file = s && s.file;
  if (!file && s && s.dataUrl) file = shareSyncFileFromDataUrl(c, s.dataUrl);
  if (!file) { toast('앞면 명함 사진이 없습니다 — 사진 추가를 눌러 등록해 주세요', true); return; }
  downloadFile(sharePhotoFileName(c), file, 'image/jpeg');
  toast('앞면 명함 사진을 저장했습니다');
}
function copyShareText() {
  var c = STATE.myCard; if (!c) return;
  var text = (SHARE && SHARE.text) || myCardSummaryText(c);
  copyPlainText(text).then(function (ok) { toast(ok ? '내 명함 문구를 복사했습니다' : '복사하지 못했습니다', !ok); });
}
function downloadShareVcf() {
  var c = STATE.myCard; if (!c) return;
  downloadFile(myCardVcfFileName(c), vCardOf(c), 'text/vcard;charset=utf-8');
  toast('내 명함 연락처 파일(.vcf)을 저장했습니다');
}
function addSharePhoto() {
  var c = STATE.myCard; if (!c) return;
  closeShareSheet();
  openPhotoPicker({ context: 'my', side: 'front' });
}
function onShareAction(act, el) {
  if (act === 'close') { closeShareSheet(); return; }
  if (act === 'photo') { sharePhotoToApps(); return; }
  if (act === 'sms') { toast('문자 앱이 열립니다 — 사진은 위 카톡·앱으로 사진 전달 → 메시지로 보내세요'); return; }
  if (act === 'saveimg') { saveSharePhoto(); return; }
  if (act === 'copy') { copyShareText(); return; }
  if (act === 'vcf') { downloadShareVcf(); return; }
  if (act === 'addphoto') { addSharePhoto(); return; }
}
function shareMyCard() { openShareSheet(); }

/* =========================================================================
   명함 영역 자르기 모달 (v7)
   — 촬영·선택한 사진을 자동 감지(또는 사용자가 모서리를 조정)한 뒤
     원근 보정한 9:5 명함 JPEG 만 기존 OCR·저장 흐름으로 넘긴다.
   ========================================================================= */
function cropThenPrepare(file, onPrepared, opts) {
  opts = opts || {};
  fileToDataUrl(file).then(function (dataUrl) {
    openCropModal(dataUrl, {
      onApply: function (croppedUrl) {
        /* 워프 결과(1080×600)는 그대로 OCR 로, 저장용은 기존과 같이 960px JPEG 0.78 로 */
        return resizeDataUrl(croppedUrl, 960, 0.78).then(function (save) {
          return onPrepared({ ocr: croppedUrl, save: save });
        });
      },
      onFull: function () {
        /* 전체 사용 — 자르기 건너뛰고 원본 사진 그대로 */
        return preparePhoto(file).then(onPrepared);
      }
    });
  }).catch(function () {
    toast('사진을 불러오지 못했습니다', true);
    if (opts.onError) opts.onError();
  });
}
function setCropStatus(text) {
  var el = $('#cropStatus');
  if (el) el.textContent = text || '';
}
function openCropModal(dataUrl, handlers) {
  handlers = handlers || {};
  var modal = $('#cropModal');
  if (!modal || typeof CropCard === 'undefined') {
    if (handlers.onFull) {
      try {
        var p0 = handlers.onFull();
        if (p0 && p0.catch) p0.catch(function () { toast('사진을 불러오지 못했습니다', true); });
      } catch (e) { }
    }
    return;
  }
  CROP = { srcUrl: dataUrl, img: null, quad: null, found: false, handlers: handlers, busy: false, drag: null, layout: null };
  var btn = $('#cropApply');
  if (btn) { btn.disabled = true; btn.textContent = '이 영역으로 인식·저장'; }
  var loading = $('#cropLoading');
  if (loading) loading.hidden = false;
  setCropStatus('명함 영역을 찾는 중…');
  modal.hidden = false;
  CropCard.loadImage(dataUrl).then(function (img) {
    if (!CROP) return null;
    CROP.img = img;
    layoutCropCanvas();
    return CropCard.detectCardQuad(img).then(function (det) {
      if (!CROP) return;
      CROP.quad = det.quad;
      CROP.found = !!det.found;
      if (loading) loading.hidden = true;
      if (btn) btn.disabled = false;
      setCropStatus(CROP.found ? '명함을 찾았습니다 — 모서리를 끌어 미세 조정하세요' : '자동 감지 실패 — 네 모서리를 명함에 맞춰 주세요');
      layoutCropCanvas();
      drawCrop();
    });
  }).catch(function () {
    if (loading) loading.hidden = true;
    if (CROP) closeCropModal(false);
    toast('사진을 불러오지 못했습니다', true);
  });
}
function closeCropModal(cancel) {
  var modal = $('#cropModal');
  var h = CROP && CROP.handlers;
  CROP = null;
  if (modal) modal.hidden = true;
  var btn = $('#cropApply');
  if (btn) { btn.disabled = false; btn.textContent = '이 영역으로 인식·저장'; }
  if (cancel && h && h.onCancel) { try { h.onCancel(); } catch (e) { } }
}
function layoutCropCanvas() {
  if (!CROP || !CROP.img) return;
  var stage = $('#cropStage'), canvas = $('#cropCanvas');
  if (!stage || !canvas) return;
  var cw = Math.max(220, stage.clientWidth || 380), ch = Math.max(180, stage.clientHeight || 420);
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  var iw = CROP.img.naturalWidth || CROP.img.width, ih = CROP.img.naturalHeight || CROP.img.height;
  var pad = CROP_PAD;
  var availW = Math.max(40, cw - pad * 2), availH = Math.max(40, ch - pad * 2);
  var sc = Math.min(availW / iw, availH / ih);
  var dw = iw * sc, dh = ih * sc;
  var ox = (cw - dw) / 2, oy = (ch - dh) / 2;
  CROP.layout = { cw: cw, ch: ch, dpr: dpr, ox: ox, oy: oy, dw: dw, dh: dh };
}
function cropPointToScreen(p) {
  var L = CROP.layout;
  return { x: L.ox + p.x * L.dw, y: L.oy + p.y * L.dh };
}
function drawCrop() {
  if (!CROP || !CROP.img || !CROP.layout || !CROP.quad) return;
  var canvas = $('#cropCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d'), L = CROP.layout, i;
  ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  ctx.clearRect(0, 0, L.cw, L.ch);
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, L.cw, L.ch);
  /* 원본 사진 */
  ctx.drawImage(CROP.img, L.ox, L.oy, L.dw, L.dh);
  var pts = CROP.quad.map(cropPointToScreen);
  /* 선택 영역 바깥 어두운 마스크 */
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.ox, L.oy, L.dw, L.dh);
  ctx.moveTo(pts[0].x, pts[0].y);
  for (i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(4,10,24,.66)';
  ctx.fill('evenodd');
  /* 선택 영역 살짝 강조 */
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(77,141,255,.08)';
  ctx.fill();
  ctx.restore();
  /* 테두리: 흰색 외곽 + 파란 선 */
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = '#2f6bff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  /* 꼼지점 핸들 — 히트 반경 26px(지름 52px)로 엄지 터치도 쉬움 */
  for (i = 0; i < 4; i++) {
    var p = pts[i];
    ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(47,107,255,.24)'; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 3.4; ctx.strokeStyle = '#2f6bff'; ctx.stroke();
  }
  ctx.restore();
}
function cropEventPoint(ev) {
  var canvas = $('#cropCanvas'), r = canvas.getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}
function cropHitTest(pt) {
  if (!CROP || !CROP.quad) return -1;
  var best = -1, bestD = CROP_HANDLE_HIT;
  for (var i = 0; i < 4; i++) {
    var s = cropPointToScreen(CROP.quad[i]);
    var d = Math.hypot(pt.x - s.x, pt.y - s.y);
    if (d <= bestD) { bestD = d; best = i; }
  }
  return best;
}
function cropPointInQuad(pt) {
  var pts = CROP.quad.map(cropPointToScreen), inside = false;
  for (var i = 0, j = 3; i < 4; j = i++) {
    var xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
    if (((yi > pt.y) !== (yj > pt.y)) && (pt.x < (xj - xi) * (pt.y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function onCropPointerDown(ev) {
  if (!CROP || CROP.busy || !CROP.layout || !CROP.quad) return;
  var pt = cropEventPoint(ev);
  var hit = cropHitTest(pt);
  if (hit >= 0) {
    CROP.drag = { type: 'corner', index: hit, pointerId: ev.pointerId };
  } else if (cropPointInQuad(pt)) {
    CROP.drag = { type: 'move', pointerId: ev.pointerId, start: pt, orig: CROP.quad.map(function (p) { return { x: p.x, y: p.y }; }) };
  } else return;
  ev.preventDefault();
  try { $('#cropCanvas').setPointerCapture(ev.pointerId); } catch (e) { }
}
function onCropPointerMove(ev) {
  if (!CROP || !CROP.drag || ev.pointerId !== CROP.drag.pointerId || !CROP.layout) return;
  ev.preventDefault();
  var pt = cropEventPoint(ev), L = CROP.layout;
  var nx = Math.max(0, Math.min(1, (pt.x - L.ox) / L.dw));
  var ny = Math.max(0, Math.min(1, (pt.y - L.oy) / L.dh));
  if (CROP.drag.type === 'corner') {
    CROP.quad[CROP.drag.index] = { x: nx, y: ny };
  } else {
    var dx = (pt.x - CROP.drag.start.x) / L.dw;
    var dy = (pt.y - CROP.drag.start.y) / L.dh;
    var q = CROP.drag.orig.map(function (p) { return { x: p.x + dx, y: p.y + dy }; });
    var minX = Math.min(q[0].x, q[1].x, q[2].x, q[3].x), maxX = Math.max(q[0].x, q[1].x, q[2].x, q[3].x);
    var minY = Math.min(q[0].y, q[1].y, q[2].y, q[3].y), maxY = Math.max(q[0].y, q[1].y, q[2].y, q[3].y);
    var sx = 0, sy = 0;
    if (minX < 0) sx = -minX; else if (maxX > 1) sx = 1 - maxX;
    if (minY < 0) sy = -minY; else if (maxY > 1) sy = 1 - maxY;
    if (sx || sy) q = q.map(function (p) { return { x: p.x + sx, y: p.y + sy }; });
    CROP.quad = q;
  }
  drawCrop();
}
function onCropPointerUp(ev) {
  if (!CROP || !CROP.drag || ev.pointerId !== CROP.drag.pointerId) return;
  CROP.drag = null;
  try { $('#cropCanvas').releasePointerCapture(ev.pointerId); } catch (e) { }
}
function cropAutoFit() {
  if (!CROP || CROP.busy || !CROP.img) return;
  var img = CROP.img;
  setCropStatus('명함 영역을 다시 찾는 중…');
  CropCard.detectCardQuad(img).then(function (det) {
    if (!CROP || CROP.img !== img) return;
    CROP.quad = det.quad;
    CROP.found = !!det.found;
    drawCrop();
    setCropStatus(CROP.found ? '명함을 찾았습니다 — 모서리를 끌어 미세 조정하세요' : '자동 감지 실패 — 네 모서리를 명함에 맞춰 주세요');
  }).catch(function () { if (CROP) setCropStatus('자동 감지하지 못했습니다 — 모서리를 직접 맞춰 주세요'); });
}
function cropRotate90() {
  if (!CROP || CROP.busy || !CROP.img) return;
  CROP.busy = true;
  var prevQuad = CROP.quad ? CropCard.rotateQuad90(CROP.quad) : null;
  var rot;
  try { rot = CropCard.rotate90(CROP.img); } catch (e) { CROP.busy = false; toast('사진을 회전하지 못했습니다', true); return; }
  CROP.srcUrl = rot.dataUrl;
  CropCard.loadImage(rot.dataUrl).then(function (img2) {
    if (!CROP) return null;
    CROP.img = img2;
    if (prevQuad) { CROP.quad = prevQuad; drawCrop(); }
    layoutCropCanvas();
    if (prevQuad) drawCrop();
    return CropCard.detectCardQuad(img2).then(function (det) {
      if (!CROP) return;
      if (det && det.found) { CROP.quad = det.quad; CROP.found = true; }
      else if (!CROP.quad) { CROP.quad = det.quad; CROP.found = false; }
      CROP.busy = false;
      drawCrop();
      setCropStatus(CROP.found ? '90° 회전했습니다 — 모서리를 확인하세요' : '90° 회전했습니다 — 네 모서리를 명함에 맞춰 주세요');
    });
  }).catch(function () {
    if (CROP) { CROP.busy = false; toast('사진을 회전하지 못했습니다', true); }
  });
}
function cropUseFull() {
  if (!CROP || CROP.busy) return;
  var h = CROP.handlers || {};
  closeCropModal(false);
  if (h.onFull) {
    try {
      var p = h.onFull();
      if (p && p.catch) p.catch(function () { toast('사진을 불러오지 못했습니다', true); });
    } catch (e) { }
  }
}
function cropApply() {
  if (!CROP || CROP.busy || !CROP.img || !CROP.quad) return;
  CROP.busy = true;
  var btn = $('#cropApply');
  if (btn) { btn.disabled = true; btn.textContent = '명함을 반듯하게 펴는 중…'; }
  setCropStatus('선택한 영역을 9:5 명함으로 보정하는 중…');
  var img = CROP.img, quad = CROP.quad.map(function (p) { return { x: p.x, y: p.y }; });
  setTimeout(function () {
    if (!CROP) return;
    var res = null;
    try { res = CropCard.warpImage(img, quad); } catch (e) { res = null; }
    if (!res || !res.dataUrl) {
      CROP.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = '이 영역으로 인식·저장'; }
      setCropStatus('영역을 펴지 못했습니다 — 모서리를 다시 맞춰 주세요');
      toast('명함 영역을 변환하지 못했습니다', true);
      return;
    }
    var h = CROP.handlers || {};
    closeCropModal(false);
    if (h.onApply) {
      try {
        var p = h.onApply(res.dataUrl);
        if (p && p.catch) p.catch(function () { toast('사진을 준비하지 못했습니다', true); });
      } catch (e) { }
    }
  }, 30);
}

/* =========================================================================
   전체 렌더 · 이벤트 · 부팅
   ========================================================================= */
function renderAll() {
  updateSyncUI();
  renderCards();
  renderScan();
  renderGroups();
  renderSettingsView();
  if (UI.detailId && !$('#sheet').hidden) renderDetail();
}

function bindEvents() {
  /* 탭 — 하단 '명함첩' 탭은 초기 화면(전체 N)으로 되돌린다 */
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      var v = t.getAttribute('data-view');
      if (v === 'cards') goCardsHome();
      else switchView(v);
    });
  });
  /* 상단 헤더 '명함첩' 로고·타이틀 — 눌러도 초기 화면으로 */
  var brand = $('#brandHome');
  if (brand) {
    brand.addEventListener('click', goCardsHome);
    brand.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault(); goCardsHome();
    });
  }
  var top = $('#topStatus'); if (top) top.addEventListener('click', function () { switchView('settings'); });
  var go = $('#btnGoSettings'); if (go) go.addEventListener('click', function () { switchView('settings'); });

  /* 명함첩 */
  var q = $('#q'), qClear = $('#qClear');
  if (q) q.addEventListener('input', function () {
    UI.q = q.value;
    if (qClear) qClear.hidden = !q.value;
    renderCards();
  });
  if (qClear) qClear.addEventListener('click', function () { q.value = ''; UI.q = ''; qClear.hidden = true; renderCards(); q.focus(); });
  var gf = $('#groupFilter');
  if (gf) gf.addEventListener('click', function () {
    if (UI.group === 'all') return;
    UI.group = 'all';
    renderCards();
  });
  var sortSel = $('#sortSel');
  if (sortSel) sortSel.addEventListener('change', function () {
    UI.sort = sortSel.value; STATE.ui.sort = UI.sort; saveState(false);
    renderCards();
  });
  var addM = $('#btnAddManual'); if (addM) addM.addEventListener('click', function () { openEditor({ mode: 'manual' }); });
  var em = $('#btnEmptyManual'); if (em) em.addEventListener('click', function () { openEditor({ mode: 'manual' }); });
  var es = $('#btnEmptyScan'); if (es) es.addEventListener('click', function () { switchView('scan'); });
  var list = $('#cardList');
  if (list) {
    list.addEventListener('click', function (ev) {
      var open = ev.target.closest('[data-open]');
      if (open) { openDetail(open.getAttribute('data-open')); return; }
    });
    list.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var open = ev.target.closest('[data-open]');
      if (open) { ev.preventDefault(); openDetail(open.getAttribute('data-open')); }
    });
  }

  /* 내 명함 카드 */
  var mcBox = $('#myCardBox');
  if (mcBox) {
    mcBox.addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-mc]');
      if (!el) return;
      var act = el.getAttribute('data-mc');
      if (act === 'new' || act === 'edit') openMyEditor();
      else if (act === 'photo') openPhotoPicker({ context: 'my', side: 'front' });
      else if (act === 'qr') openMyQr();
      else if (act === 'share') shareMyCard();
    });
    mcBox.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var el = ev.target.closest('.mc-body[data-mc]');
      if (!el) return;
      ev.preventDefault(); openMyEditor();
    });
  }
  /* 명함 사진 촬영 · 업로드 선택 시트 */
  var pkCam = $('#pickCamera'); if (pkCam) pkCam.addEventListener('click', function () { pickPhotoFrom('camera'); });
  var pkGal = $('#pickGallery'); if (pkGal) pkGal.addEventListener('click', function () { pickPhotoFrom('gallery'); });
  var pkClose = $('#pickerClose'); if (pkClose) pkClose.addEventListener('click', closePhotoPicker);
  var pk = $('#photoPicker');
  if (pk) pk.addEventListener('click', function (ev) { if (ev.target === pk) closePhotoPicker(); });
  var fPickCam = $('#filePickCam');
  if (fPickCam) fPickCam.addEventListener('change', function () { var fs = fPickCam.files; if (fs && fs[0]) onPickedPhotoFile(fs[0]); fPickCam.value = ''; });
  var fPickGal = $('#filePickGal');
  if (fPickGal) fPickGal.addEventListener('change', function () { var fs = fPickGal.files; if (fs && fs[0]) onPickedPhotoFile(fs[0]); fPickGal.value = ''; });

  /* 스캔 */
  var cam = $('#btnCamera'), gal = $('#btnGallery'), fCam = $('#fileCam'), fGal = $('#fileGal'), fBack = $('#fileBack');
  if (cam) cam.addEventListener('click', function () { fCam.value = ''; fCam.click(); });
  if (gal) gal.addEventListener('click', function () { fGal.value = ''; fGal.click(); });
  if (fCam) fCam.addEventListener('change', function () { var fs = fCam.files; if (fs && fs.length) handleFiles(fs); fCam.value = ''; });
  if (fGal) fGal.addEventListener('change', function () { var fs = fGal.files; if (fs && fs.length) handleFiles(fs); fGal.value = ''; });
  if (fBack) fBack.addEventListener('change', function () { var fs = fBack.files; if (fs && fs[0]) onPickedPhoto(fs[0]); fBack.value = ''; });
  var sq = $('#scanQueue');
  if (sq) sq.addEventListener('click', function (ev) {
    var o = ev.target.closest('[data-qopen]');
    if (o) {
      var it = SCAN.queue[Number(o.getAttribute('data-qopen'))];
      if (it) openEditorForDraft(it);
      return;
    }
    var v = ev.target.closest('[data-qview]');
    if (v) {
      var it2 = SCAN.queue[Number(v.getAttribute('data-qview'))];
      if (it2 && it2.savedId) { switchView('cards'); setTimeout(function () { openDetail(it2.savedId); }, 30); }
    }
  });

  /* 그룹 */
  var bg = $('#btnAddGroup'); if (bg) bg.addEventListener('click', addGroup);
  var ng = $('#newGroupName'); if (ng) ng.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addGroup(); } });
  var ge = $('#btnGroupEdit'); if (ge) ge.addEventListener('click', function () { UI.groupEditMode = !UI.groupEditMode; renderGroups(); });
  var gl = $('#groupList');
  if (gl) gl.addEventListener('click', function (ev) {
    var r = ev.target.closest('[data-grename]');
    if (r) { renameGroup(r.getAttribute('data-grename')); return; }
    var d = ev.target.closest('[data-gdel]');
    if (d) { deleteGroup(d.getAttribute('data-gdel')); return; }
    var o = ev.target.closest('[data-gopen]');
    if (o) {
      if (UI.groupEditMode) return;
      var gid = o.getAttribute('data-gopen');
      var g = groupById(gid);
      if (!g) return;
      UI.group = gid;
      switchView('cards');
      toast('「' + g.name + '」 그룹 명함 ' + groupCount(gid) + '장');
    }
  });
  var ec = $('#btnExportCsv'); if (ec) ec.addEventListener('click', exportCsv);
  var evf = $('#btnExportVcf'); if (evf) evf.addEventListener('click', exportVcf);

  /* 설정 */
  var bs = $('#btnSaveToken'); if (bs) bs.addEventListener('click', onSaveToken);
  var bc = $('#btnTokenClear'); if (bc) bc.addEventListener('click', onClearToken);
  var sn = $('#btnSyncNow'); if (sn) sn.addEventListener('click', function () {
    if (!hasToken()) { setFieldMsg('#ghTokenMsg', 'err', 'GitHub 토큰을 먼저 연결해 주세요'); return; }
    setFieldMsg('#ghTokenMsg', '', '동기화 중…');
    manualSync().then(function (r) {
      if (r && r.ok) setFieldMsg('#ghTokenMsg', 'ok', '✓ 동기화 완료');
      else if (r && r.error) setFieldMsg('#ghTokenMsg', 'err', '동기화 실패 — ' + r.error);
      renderSettingsView();
      renderAll();
    });
  });
  var ac = $('#autoSyncChk'); if (ac) ac.addEventListener('change', function () {
    CFG.autoSync = !!ac.checked; saveCfg();
    toast(CFG.autoSync ? '자동 저장을 켰습니다' : '자동 저장을 껐습니다 — [지금 동기화]로 직접 저장하세요');
    if (CFG.autoSync && SYNC.status === 'pending') scheduleSync();
  });
  var gt = $('#btnGeminiTest'); if (gt) gt.addEventListener('click', onGeminiTest);
  var qt = $('#btnGroqTest'); if (qt) qt.addEventListener('click', onGroqTest);
  var gki = $('#geminiKeyInput');
  if (gki) gki.addEventListener('input', function () {
    var v = gki.value.trim();
    if (/^ghp_|^github_pat_/.test(v)) setFieldMsg('#geminiMsg', 'warn', 'GitHub 토큰이 입력됐습니다 — 위 GitHub 토큰 칸에 넣어 주세요');
    else if (/^gsk_/.test(v)) setFieldMsg('#geminiMsg', 'warn', 'Groq 키(gsk_)가 입력됐습니다 — 아래 Groq 키 칸에 넣어 주세요');
    else setFieldMsg('#geminiMsg', '', '');
  });
  var gqi = $('#groqKeyInput');
  if (gqi) gqi.addEventListener('input', function () {
    var v = gqi.value.trim();
    if (/^ghp_|^github_pat_/.test(v)) setFieldMsg('#groqMsg', 'warn', 'GitHub 토큰이 입력됐습니다 — 위 GitHub 토큰 칸에 넣어 주세요');
    else if (/^AIza/.test(v)) setFieldMsg('#groqMsg', 'warn', 'Gemini 키(AIza…)가 입력됐습니다 — 위 Gemini 키 칸에 넣어 주세요');
    else setFieldMsg('#groqMsg', '', '');
  });
  var gti = $('#ghTokenInput');
  if (gti) gti.addEventListener('input', function () {
    var v = gti.value.trim();
    if (/^gsk_/.test(v)) setFieldMsg('#ghTokenMsg', 'warn', 'Groq API 키가 입력됐습니다 — 아래 Groq API 키 칸에 넣어 주세요');
    else if (/^AIza/.test(v)) setFieldMsg('#ghTokenMsg', 'warn', 'Gemini API 키가 입력됐습니다 — 아래 Gemini API 키 칸에 넣어 주세요');
    else setFieldMsg('#ghTokenMsg', '', '');
  });

  /* 시트 닫기 */
  var sheet = $('#sheet');
  if (sheet) sheet.addEventListener('click', function (ev) { if (ev.target === sheet) closeDetail(); });
  var editor = $('#editor');
  if (editor) editor.addEventListener('click', function (ev) { if (ev.target === editor) closeEditor(); });
  var myEditor = $('#myEditor');
  if (myEditor) myEditor.addEventListener('click', function (ev) { if (ev.target === myEditor) closeMyEditor(); });
  var qrModal = $('#qrModal');
  if (qrModal) qrModal.addEventListener('click', function (ev) { if (ev.target === qrModal) closeMyQr(); });
  var shareModal = $('#shareModal');
  if (shareModal) shareModal.addEventListener('click', function (ev) { if (ev.target === shareModal) closeShareSheet(); });
  var sharePanel = $('#sharePanel');
  if (sharePanel) sharePanel.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-share-act]');
    if (el) onShareAction(el.getAttribute('data-share-act'), el);
  });
  var zc = $('#zoomClose'); if (zc) zc.addEventListener('click', closeZoom);
  var zi = $('#zoomImg'); if (zi) zi.addEventListener('click', function () { zi.classList.toggle('zoomed'); });
  var zm = $('#zoom'); if (zm) zm.addEventListener('click', function (ev) { if (ev.target === zm) closeZoom(); });

  /* v7: 명함 영역 자르기 모달 */
  var cropCanvas = $('#cropCanvas');
  if (cropCanvas) {
    cropCanvas.addEventListener('pointerdown', onCropPointerDown);
    cropCanvas.addEventListener('pointermove', onCropPointerMove);
    cropCanvas.addEventListener('pointerup', onCropPointerUp);
    cropCanvas.addEventListener('pointercancel', onCropPointerUp);
  }
  var cClose = $('#cropClose'); if (cClose) cClose.addEventListener('click', function () { closeCropModal(true); });
  var cAuto = $('#cropAuto'); if (cAuto) cAuto.addEventListener('click', cropAutoFit);
  var cRot = $('#cropRotate'); if (cRot) cRot.addEventListener('click', cropRotate90);
  var cFull = $('#cropFull'); if (cFull) cFull.addEventListener('click', cropUseFull);
  var cApply = $('#cropApply'); if (cApply) cApply.addEventListener('click', cropApply);
  window.addEventListener('resize', function () {
    var m = $('#cropModal');
    if (CROP && m && !m.hidden) { layoutCropCanvas(); drawCrop(); }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    var cmod = $('#cropModal');
    if (cmod && !cmod.hidden) { closeCropModal(true); return; }
    if (!$('#zoom').hidden) { closeZoom(); return; }
    if (!$('#photoPicker').hidden) { closePhotoPicker(); return; }
    if (!$('#qrModal').hidden) { closeMyQr(); return; }
    if (!$('#shareModal').hidden) { closeShareSheet(); return; }
    if (!$('#myEditor').hidden) { closeMyEditor(); return; }
    if (!$('#editor').hidden) { closeEditor(); return; }
    if (!$('#sheet').hidden) closeDetail();
  });
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  var ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!ok) return;
  try {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () { });
  } catch (e) { }
}

var BOOTED = false;
function boot() {
  if (BOOTED) return;
  BOOTED = true;
  initCore();
  UI.sort = (STATE.ui && STATE.ui.sort) || 'recent';
  bindEvents();
  renderAll();
  registerSW();
  if (hasToken()) {
    SYNC.status = 'idle';
    updateSyncUI();
    pullSharedKeys(true).then(function () {
      renderEngineStatus();
      return pullState(false);
    }).then(function () { renderAll(); });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
