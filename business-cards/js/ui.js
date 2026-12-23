/* =========================================================================
   명함첩 · ui.js
   명함첩 목록(초성 검색·그룹·정렬) · 스캔/확인 폼 · 상세 시트 · 그룹/내보내기 · 설정
   ========================================================================= */
'use strict';

var UI = { view: 'cards', q: '', group: 'all', sort: 'recent', detailId: null, detailSide: 'front' };
var EDIT = null;        /* 편집/확인 중인 명함 {mode, cardId, queueId, fields, front, back, ocrFront, ocrBack, engine, label, errors, groupId, metDate, metPlace, busy} */
var SCAN = { queue: [], busy: false, lastApiAt: 0 };
var PICK_TARGET = 'back';
var TOAST_TIMER = null;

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
  user: '<circle cx="12" cy="8.4" r="3.4"/><path d="M5.4 19.2c.8-3 3.2-4.8 6.6-4.8s5.8 1.8 6.6 4.8"/>'
};
function icon(name, cls) {
  var g = ICONS[name] || ICONS.card;
  return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + g + '</svg>';
}

var AVATAR_COLORS = ['#1e40af', '#0f766e', '#6d28d9', '#b45309', '#be123c', '#0369a1', '#15803d', '#4338ca'];
function avatarBg(name) {
  var s = String(name || '?'), h = 0;
  for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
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
  var chips = [{ id: 'all', name: '전체', count: STATE.cards.length }].concat(STATE.groups.map(function (g) {
    return { id: g.id, name: g.name, count: groupCount(g.id) };
  }));
  if (UI.group !== 'all' && !STATE.groups.some(function (g) { return g.id === UI.group; })) UI.group = 'all';
  var chipsEl = $('#groupChips');
  if (chipsEl) {
    chipsEl.innerHTML = chips.map(function (c) {
      return '<button type="button" class="chip' + (UI.group === c.id ? ' active' : '') + '" data-group="' + esc(c.id) + '">' +
        esc(c.name) + '<span class="n">' + c.count + '</span></button>';
    }).join('');
  }
  var sortSel = $('#sortSel');
  if (sortSel && sortSel.value !== UI.sort) sortSel.value = UI.sort;
  var list = visibleCards({ q: UI.q, group: UI.group, sort: UI.sort });
  var cnt = $('#listCount');
  if (cnt) cnt.textContent = list.length + '장' + (list.length !== STATE.cards.length ? ' / 전체 ' + STATE.cards.length + '장' : '');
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
  var phone = c.mobile || c.tel || '';
  var d = digitsOnly(phone);
  var thumb = cached
    ? '<img src="' + esc(cached) + '" alt="">'
    : '<div class="avatar" style="background:' + avatarBg(c.name || c.company) + '">' + esc(initials(c.name || c.company)) + '</div>';
  var meta = [c.dept, groupName(c.groupId)].filter(Boolean).join(' · ');
  return '<article class="bcard" data-id="' + esc(c.id) + '">' +
    '<div class="bc-thumb"' + (path && !cached ? ' data-img="' + esc(path) + '"' : '') + '>' + thumb + '</div>' +
    '<div class="bc-main" data-open="' + esc(c.id) + '" role="button" tabindex="0">' +
    '<div class="bc-name-row"><span class="bc-name">' + esc(c.name || '(이름 없음)') + '</span>' +
    (c.title ? '<span class="bc-title">' + esc(c.title) + '</span>' : '') + '</div>' +
    (c.company ? '<div class="bc-company">' + esc(c.company) + '</div>' : '') +
    '<div class="bc-meta">' + esc(meta) + '</div>' +
    '</div>' +
    '<div class="bc-actions">' +
    '<a class="bc-ibtn' + (d ? '' : ' disabled') + '" href="' + (d ? 'tel:' + d : '#') + '" aria-label="전화">' + icon('phone') + '</a>' +
    '<a class="bc-ibtn sms' + (d ? '' : ' disabled') + '" href="' + (d ? 'sms:' + d : '#') + '" aria-label="문자">' + icon('message') + '</a>' +
    '</div></article>';
}
function hydrateThumbs() {
  $$('.bc-thumb[data-img]').forEach(function (el) {
    var path = el.getAttribute('data-img');
    if (!path || !hasToken()) return;
    ensureImage(path).then(function (url) {
      if (!url || !el.isConnected) return;
      el.removeAttribute('data-img');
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

function handleFiles(fileList) {
  var files = Array.prototype.slice.call(fileList || []);
  if (!files.length) return;
  switchView('scan');
  var chain = Promise.resolve();
  files.forEach(function (file) {
    chain = chain.then(function () {
      return preparePhoto(file).then(function (ph) {
        SCAN.queue.push({
          id: uid('q'), status: 'pending', ocrFront: ph.ocr, saveFront: ph.save, backOcr: '', backSave: '',
          fields: emptyFields(), label: '', engine: '', errors: []
        });
      }).catch(function () {
        SCAN.queue.push({ id: uid('q'), status: 'error', error: '사진을 불러오지 못했습니다', fields: emptyFields(), label: '', engine: '', errors: [] });
      });
    });
  });
  chain.then(function () { renderScan(); processQueue(); });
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
  var groupId = 'etc', metDate = '', metPlace = '';
  if (mode === 'edit') {
    fields = pickFields(card);
    front = card.front ? (imgGet(card.front) || '') : '';
    back = card.back ? (imgGet(card.back) || '') : '';
    engine = 'edit'; groupId = card.groupId || 'etc'; metDate = card.metDate || ''; metPlace = card.metPlace || '';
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
    metDate: metDate, metPlace: metPlace, busy: false, ocrRunning: false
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
  preparePhoto(file).then(function (ph) {
    if (target === 'front') { EDIT.front = ph.save; EDIT.ocrFront = ph.ocr; EDIT.mode = EDIT.mode === 'manual' ? 'scan' : EDIT.mode; }
    else { EDIT.back = ph.save; EDIT.ocrBack = ph.ocr; }
    if (EDIT.ocrFront) rerunOcrForEditor();
    else renderEditor();
  }).catch(function () { toast('사진을 불러오지 못했습니다', true); });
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
  if (dataUrl) photoHtml = '<img id="detailImg" src="' + esc(dataUrl) + '" alt="명함 사진">';
  else if (path && hasToken()) photoHtml = '<div class="ph-avatar" style="background:' + avatarBg(c.name) + '">' + esc(initials(c.name || c.company)) + '</div>';
  else photoHtml = '<div class="ph-avatar" style="background:' + avatarBg(c.name) + '">' + esc(initials(c.name || c.company)) + '</div>';
  var phone = c.mobile || c.tel || '';
  var telHref = digitsOnly(phone) ? 'tel:' + digitsOnly(phone) : '';
  var smsHref = digitsOnly(phone) ? 'sms:' + digitsOnly(phone) : '';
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
    '<div class="detail-photo" id="detailPhoto">' + photoHtml + '</div>' +
    '<div class="photo-bar">' +
    (hasBoth ? '<div class="ph-tabs"><button type="button" class="ph-tab' + (side === 'front' ? ' active' : '') + '" data-side="front">앞면</button><button type="button" class="ph-tab' + (side === 'back' ? ' active' : '') + '" data-side="back">뒷면</button></div>'
      : '<span class="pb-label">' + (path ? ((path && hasToken() && !dataUrl) ? '사진 불러오는 중…' : '명함 사진') : '사진 없음') + '</span>') +
    (dataUrl ? '<span class="zoom-hint">탭하면 크게 보기</span>' : '<span></span>') +
    '</div>' +
    '<div class="detail-top">' +
    '<div class="nm-row"><h3>' + esc(c.name || '(이름 없음)') + '</h3>' + (c.title ? '<span class="tt">' + esc(c.title) + '</span>' : '') + '</div>' +
    ((c.company || c.dept) ? '<div class="co">' + esc([c.company, c.dept].filter(Boolean).join(' · ')) + '</div>' : '') +
    '<div class="badges"><span class="dbadge">' + esc(groupName(c.groupId)) + '</span>' +
    (c.metDate ? '<span class="dbadge gray">만남 ' + esc(c.metDate) + '</span>' : '') +
    (c.metPlace ? '<span class="dbadge gray">' + esc(c.metPlace) + '</span>' : '') + '</div>' +
    '</div>' +
    '<div class="action-grid">' +
    '<a class="act' + (telHref ? '' : ' disabled') + '" href="' + (telHref || '#') + '"><span class="aic">' + icon('phone') + '</span>전화</a>' +
    '<a class="act' + (smsHref ? '' : ' disabled') + '" href="' + (smsHref || '#') + '"><span class="aic">' + icon('message') + '</span>문자</a>' +
    '<a class="act' + (c.email ? '' : ' disabled') + '" href="' + (c.email ? 'mailto:' + esc(c.email) : '#') + '"><span class="aic">' + icon('mail') + '</span>이메일</a>' +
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
  $$('[data-act="copyaddr"]', panel).forEach(function (b) { b.onclick = function () { copyText(c.address); }; });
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
function renderGroups() {
  var list = $('#groupList');
  if (!list) return;
  list.innerHTML = STATE.groups.map(function (g) {
    var n = groupCount(g.id);
    return '<div class="g-row" data-gid="' + esc(g.id) + '">' +
      '<div class="g-ico">' + icon('folder') + '</div>' +
      '<div class="g-info"><div class="g-name">' + esc(g.name) + (g.builtin ? ' <span class="g-tag">기본</span>' : '') + '</div>' +
      '<div class="g-sub">명함 ' + n + '장</div></div>' +
      '<div class="g-actions">' +
      '<button class="btn-sm" type="button" data-grename="' + esc(g.id) + '" aria-label="이름 변경">' + icon('edit', 'ic-sm') + '</button>' +
      (g.builtin ? '' : '<button class="btn-sm btn-danger" type="button" data-gdel="' + esc(g.id) + '" aria-label="그룹 삭제">' + icon('trash', 'ic-sm') + '</button>') +
      '</div></div>';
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
  /* 탭 */
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { switchView(t.getAttribute('data-view')); });
  });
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
  var chips = $('#groupChips');
  if (chips) chips.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-group]');
    if (!b) return;
    UI.group = b.getAttribute('data-group');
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
  var gl = $('#groupList');
  if (gl) gl.addEventListener('click', function (ev) {
    var r = ev.target.closest('[data-grename]');
    if (r) { renameGroup(r.getAttribute('data-grename')); return; }
    var d = ev.target.closest('[data-gdel]');
    if (d) deleteGroup(d.getAttribute('data-gdel'));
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
  var zc = $('#zoomClose'); if (zc) zc.addEventListener('click', closeZoom);
  var zi = $('#zoomImg'); if (zi) zi.addEventListener('click', function () { zi.classList.toggle('zoomed'); });
  var zm = $('#zoom'); if (zm) zm.addEventListener('click', function (ev) { if (ev.target === zm) closeZoom(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (!$('#zoom').hidden) { closeZoom(); return; }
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
