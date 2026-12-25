/* =========================================================================
   여행 보드 · views.js
   화면 렌더링 · 모달 · 여행/일정/비용/준비물 편집 UI
   ========================================================================= */
'use strict';

var TABS = [
  { v:'home',  emo:'🏠', label:'홈' },
  { v:'plan',  emo:'🗓️', label:'일정' },
  { v:'cost',  emo:'💰', label:'비용' },
  { v:'check', emo:'✅', label:'준비물' },
  { v:'files', emo:'📎', label:'자료함' },
  { v:'ai',    emo:'✨', label:'AI 추천' }
];

/* ------------------------------ 토스트 ------------------------------ */
function toast(msg, type){
  var box = $('#toasts'); if(!box) return;
  var el = document.createElement('div');
  el.className = 'toast ' + (type || '');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(function(){ el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); }, 260); }, 2800);
}

/* ------------------------------ 탭 · 헤더 ------------------------------ */
function tabBadge(v, trip){
  if(!trip) return '';
  if(v === 'plan') return trip.items.length ? String(trip.items.length) : '';
  if(v === 'cost'){ var n = (trip.costs || []).filter(function(c){ return c.included !== false; }).length; return n ? String(n) : ''; }
  if(v === 'check'){ var s = checkStats(trip); return s.total ? s.done + '/' + s.total : ''; }
  if(v === 'files') return (trip.files || []).length ? String(trip.files.length) : '';
  return '';
}
function renderTabs(){
  var box = $('#tabs'); if(!box) return;
  var trip = getTrip();
  box.innerHTML = TABS.map(function(t){
    var b = tabBadge(t.v, trip);
    return '<button class="tab' + (UI.view === t.v ? ' active' : '') + '" type="button" data-act="nav" data-view="' + t.v + '"' + (UI.view === t.v ? ' aria-current="page"' : '') + '>' +
      '<span class="t-emo" aria-hidden="true">' + t.emo + '</span>' + t.label + (b ? '<span class="t-badge">' + esc(b) + '</span>' : '') + '</button>';
  }).join('');
}
function renderHeader(){
  var trip = getTrip();
  var n = $('#tripBtnName'), s = $('#tripBtnSub');
  if(n) n.textContent = trip ? trip.name : '여행을 만들어 보세요';
  if(s){
    if(!trip) s.textContent = '새 여행에서 시작';
    else{
      var nd = nightsDays(trip);
      var bits = [];
      if(trip.destination) bits.push(trip.destination + (trip.country ? ' · ' + trip.country : ''));
      if(trip.startDate) bits.push(fmtDateShort(trip.startDate) + (trip.endDate ? ' ~ ' + fmtDateShort(trip.endDate) : ''));
      bits.push(nd.nights + '박 ' + nd.days + '일 · ' + trip.people + '명');
      s.textContent = bits.join(' · ');
    }
  }
  renderSyncChip();
}
function renderAll(){
  renderHeader();
  renderTabs();
  renderView();
  if(MODAL && MODAL.kind === 'tripMenu') renderModal();
}
/* 화면 상단 안내 배너 — 문서 추출로 새 여행이 만들어졌을 때 등을 사용자 동작으로 지울 때까지 남깁니다 */
function noticeHtml(){
  var n = UI.notice;
  if(!n || !n.html) return '';
  var cls = n.cls === 'ok' ? 'ok' : n.cls === 'err' ? 'err' : 'info';
  var ico = cls === 'ok' ? '✅' : cls === 'err' ? '⚠️' : 'ℹ️';
  return '<div class="app-notice ' + cls + '" role="status" data-notice="1">' +
    '<span class="an-ico" aria-hidden="true">' + ico + '</span>' +
    '<div class="grow an-tx">' + n.html + '</div>' +
    '<button class="an-x" type="button" data-act="notice-close" aria-label="안내 닫기">✕</button></div>';
}
function renderView(){
  var app = $('#app'); if(!app) return;
  if(typeof shareModeActive === 'function' && shareModeActive()){ if(typeof renderSharePage === 'function') renderSharePage(); return; }
  var trip = getTrip();
  if(!trip){ app.innerHTML = viewOnboarding(); return; }
  var html = '';
  switch(UI.view){
    case 'plan': html = viewPlan(trip); break;
    case 'cost': html = viewCost(trip); break;
    case 'check': html = viewCheck(trip); break;
    case 'files': html = viewFiles(trip); break;
    case 'ai': html = viewAi(trip); break;
    default: html = viewHome(trip);
  }
  app.innerHTML = '<div class="page">' + noticeHtml() + (typeof autoPhotoHtml === 'function' ? autoPhotoHtml() : '') + html + '</div>';
  if(UI.view === 'files' && typeof hydrateThumbs === 'function') hydrateThumbs();
  if(typeof hydrateItemPhotoThumbs === 'function') hydrateItemPhotoThumbs();
  if(UI.view === 'cost') wireConverter();
  var ae = $('#aiStatusBox'); /* noop */
}
function goView(v, opt){
  if(TABS.every(function(t){ return t.v !== v; })) v = 'home';
  UI.view = v;
  if(opt && opt.day != null) UI.dayFilter = opt.day;
  renderTabs(); renderView();
  try{ window.scrollTo({ top:0, behavior:'auto' }); }catch(e){ window.scrollTo(0, 0); }
}

/* ------------------------------ 온보딩 ------------------------------ */
function viewOnboarding(){
  return '<div class="stack">' +
    '<section class="hero"><div class="hero-in"><div class="hero-main">' +
      '<div class="hero-kicker"><span class="hero-pill">🧳 TRAVEL BOARD</span><span class="hero-pill green">AI 코스 추천</span></div>' +
      '<h1>여행 준비, 한 장의 보드로 끝내요</h1>' +
      '<p class="hero-sub">일정 타임라인 · 식당 메뉴 · 필수 비용 · 준비물 체크리스트 · 자료 업로드까지 한 곳에서. 여행지와 기간만 정하면 AI가 코스와 준비물을 추천해 드립니다.</p>' +
    '</div><div class="hero-side"><div class="hero-actions">' +
      '<button class="btn white big" type="button" data-act="trip-new">＋ 새 여행 만들기</button>' +
      '<button class="btn ghost big" type="button" data-act="trip-sample">🧳 샘플 여행 불러오기</button>' +
    '</div></div></div></section>' +
    '<div class="stat-grid">' +
      '<div class="stat"><div class="s-top"><span class="s-ico">🗓️</span>일정</div><div class="s-val">타임라인</div><div class="s-sub">일차별 시간·장소·이동수단·비용</div></div>' +
      '<div class="stat emerald"><div class="s-top"><span class="s-ico">🍽️</span>식당·카페</div><div class="s-val">메뉴 등록</div><div class="s-sub">메뉴명·가격·수량·메모</div></div>' +
      '<div class="stat navy"><div class="s-top"><span class="s-ico">💰</span>필수 비용</div><div class="s-val">8종 기본</div><div class="s-sub">항공·로밍·보험·숙박·예비비</div></div>' +
      '<div class="stat amber"><div class="s-top"><span class="s-ico">📎</span>자료</div><div class="s-val">자동 추출</div><div class="s-sub">이미지·엑셀·HWPX·DOCX·PDF</div></div>' +
    '</div>' +
    '<div class="card"><div class="sec-head"><h3>이렇게 시작해요</h3><span class="cap">API 키 없이도 기본 기능은 모두 동작합니다</span></div>' +
      '<div class="stack" style="gap:10px">' +
      '<div class="row wrap"><span class="badge navy">1</span><span class="small"><b>새 여행 만들기</b> — 여행명·여행지·인원·기간·통화를 입력하면 필수 비용과 기본 준비물이 자동으로 세팅됩니다.</span></div>' +
      '<div class="row wrap"><span class="badge navy">2</span><span class="small"><b>일정·비용·준비물 채우기</b> — 직접 입력하거나, 받은 문서·이미지를 자료함에 올려 AI로 일정을 추출해 보세요.</span></div>' +
      '<div class="row wrap"><span class="badge navy">3</span><span class="small"><b>AI 추천 받기</b> — 설정에서 Groq(무료) 또는 Gemini API 키를 연결하면 장소·기간에 맞는 코스와 준비물을 추천합니다.</span></div>' +
      '</div>' +
      '<div class="row wrap" style="margin-top:14px"><button class="btn primary" type="button" data-act="trip-new">＋ 새 여행 만들기</button>' +
      '<button class="btn ghost" type="button" data-act="trip-sample">🧳 샘플 여행(이시가키 2박 3일) 불러오기</button>' +
      '<button class="btn ghost" type="button" data-act="open-settings">⚙️ AI·동기화 설정</button></div>' +
    '</div>' +
  '</div>';
}

/* ------------------------------ 홈 ------------------------------ */
function viewHome(trip){
  var nd = nightsDays(trip);
  var dd = ddayInfo(trip);
  var tt = tripTotals(trip);
  var cs = checkStats(trip);
  var bd = costBreakdown(trip);
  var styleTxt = tripStyleText(trip);
  var dateTxt = trip.startDate ? (fmtDateFull(trip.startDate) + (trip.endDate ? ' ~ ' + fmtDateFull(trip.endDate) : '')) : '날짜 미정';
  var loc = [trip.destination, trip.country].filter(Boolean).join(', ') || '여행지 미정';

  var h = '';
  h += '<div class="stack">';
  /* 히어로 */
  h += '<section class="hero"><div class="hero-in">' +
    '<div class="hero-main">' +
      '<div class="hero-kicker">' +
        '<span class="hero-pill green">📍 ' + esc(loc) + '</span>' +
        (styleTxt ? '<span class="hero-pill">✨ ' + esc(styleTxt) + '</span>' : '') +
        '<span class="hero-pill">👥 ' + trip.people + '명</span>' +
      '</div>' +
      '<h1>' + esc(trip.name) + '</h1>' +
      '<div class="hero-sub"><span>🗓️ <b>' + esc(dateTxt) + '</b></span><span><b>' + nd.nights + '박 ' + nd.days + '일</b></span>' +
        (trip.memo ? '<span>📝 ' + esc(trip.memo) + '</span>' : '') + '</div>' +
    '</div>' +
    '<div class="hero-side">' +
      '<div class="dday">' + esc(dd.label) + '<small>' + esc(dd.sub) + '</small></div>' +
      '<div class="hero-actions">' +
        '<button class="btn white" type="button" data-act="item-add">＋ 일정 추가</button>' +
        '<button class="btn ghost" type="button" data-act="nav" data-view="ai">✨ AI 추천</button>' +
        '<button class="btn ghost" type="button" data-act="trip-share" data-id="' + esc(trip.id) + '">📤 공유</button>' +
        '<button class="btn ghost" type="button" data-act="trip-edit" data-id="' + esc(trip.id) + '">✏️ 여행 정보</button>' +
      '</div>' +
    '</div>' +
  '</div></section>';

  /* 통계 */
  h += '<div class="stat-grid">' +
    '<div class="stat"><div class="s-top"><span class="s-ico">💳</span>총 예상 비용</div><div class="s-val">' + fmtWon(tt.total) + '</div><div class="s-sub">필수 ' + fmtWonShort(tt.essential) + ' + 현장 ' + fmtWonShort(tt.schedule) + '</div></div>' +
    '<div class="stat emerald"><div class="s-top"><span class="s-ico">👥</span>1인당 비용</div><div class="s-val">' + fmtWon(tt.perPerson) + '</div><div class="s-sub">' + trip.people + '명 기준 · 환율 1 ' + esc(trip.currency) + ' = ' + fmtRate(trip.rate) + '원</div></div>' +
    '<div class="stat navy"><div class="s-top"><span class="s-ico">🗓️</span>일정</div><div class="s-val">' + trip.items.length + '<span class="unit">개 항목</span></div><div class="s-sub">' + nd.nights + '박 ' + nd.days + '일 · 식당·카페 ' + trip.items.filter(function(it){ return it.cat === '식당' || it.cat === '카페'; }).length + '곳</div></div>' +
    '<div class="stat amber"><div class="s-top"><span class="s-ico">✅</span>준비물 완료</div><div class="s-val">' + cs.pct + '<span class="unit">%</span></div><div class="s-sub">' + cs.done + ' / ' + cs.total + '개 완료</div></div>' +
  '</div>';

  /* 본문 그리드 */
  h += '<div class="home-grid">';
  /* 왼쪽 */
  h += '<div class="stack">';
  h += '<div class="card"><div class="sec-head"><h3>💰 비용 한눈에</h3><span class="cap">' + (bd.rows.length ? '항목별 비중' : '') + '</span><span class="right"><button class="link-btn" type="button" data-act="nav" data-view="cost">자세히 →</button></span></div>';
  if(bd.total <= 0){
    h += '<p class="small muted">아직 비용이 없습니다. <b>비용</b> 탭에서 필수 비용 금액을 입력하거나 일정에 비용을 넣어 보세요.</p>';
  } else {
    h += '<div class="stackbar">' + bd.rows.map(function(r){ return '<span style="width:' + r.pct + '%;background:' + r.color + '" title="' + esc(r.name) + ' ' + r.pct + '%"></span>'; }).join('') + '</div>';
    h += '<div class="bars">' + bd.rows.slice(0, 6).map(function(r){
      return '<div class="bar-row"><span class="bl">' + esc(r.name) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + Math.max(2, r.pct) + '%;background:' + r.color + ';display:block"></span></span><span class="bv">' + fmtWon(r.amount) + '<small>' + r.pct + '%</small></span></div>';
    }).join('') + '</div>';
  }
  h += '</div>';

  /* 다가오는 일정 */
  h += '<div class="card"><div class="sec-head"><h3>🗓️ 여행 일정 미리보기</h3><span class="right"><button class="link-btn" type="button" data-act="nav" data-view="plan">전체 일정 →</button></span></div>';
  if(!trip.items.length){
    h += '<div class="empty" style="padding:24px 16px"><span class="e-emo">🗺️</span><h4>아직 일정이 없어요</h4><p>직접 추가하거나, 여행지·기간을 바탕으로 AI 추천을 받아 보세요.</p><div class="e-actions"><button class="btn primary sm" type="button" data-act="item-add">＋ 일정 추가</button><button class="btn soft sm" type="button" data-act="ai-rec-quick">✨ AI 추천 받기</button></div></div>';
  } else {
    var preview = trip.items.slice().sort(function(a, b){ return a.day - b.day || String(a.time || '99:99').localeCompare(String(b.time || '99:99')); }).slice(0, 6);
    h += '<div class="stack" style="gap:7px">' + preview.map(function(it){
      return '<button type="button" class="sheet-trip" style="padding:8px 10px" data-act="jump-day" data-day="' + it.day + '">' +
        '<span class="st-ico" style="width:32px;height:32px;border-radius:10px;font-size:15px;background:linear-gradient(140deg,#1c4f8a,#0ea5e9)">' + (CAT_ICON[it.cat] || '📍') + '</span>' +
        '<span class="st-tx"><b>' + esc((it.time ? it.time + ' · ' : '') + it.title) + '</b><small>' + it.day + '일차' + (it.time ? ' ' + esc(it.time) : '') + ' · ' + esc(it.cat) + (it.place ? ' · ' + esc(it.place) : '') + '</small></span>' +
        (itemKRW(trip, it) > 0 ? '<span class="tl-cost">' + fmtWon(itemKRW(trip, it)) + '</span>' : '') +
      '</button>';
    }).join('') + '</div>';
  }
  h += '</div>';
  h += '</div>'; /* /왼쪽 */

  /* 오른쪽 */
  h += '<div class="stack">';
  h += '<div class="card"><div class="sec-head"><h3>✅ 준비물 진행률</h3><span class="right"><button class="link-btn" type="button" data-act="nav" data-view="check">체크리스트 →</button></span></div>';
  h += '<div class="row" style="gap:14px;align-items:center">' + ringSvg(cs.pct, 86) + '<div class="grow"><div class="b" style="font-size:15px">' + cs.done + ' / ' + cs.total + ' 완료</div><div class="small muted">' + (cs.total ? (cs.pct >= 100 ? '모든 준비를 마쳤어요! 🎉' : '남은 준비물 ' + (cs.total - cs.done) + '개') : '준비물을 추가해 보세요') + '</div></div></div>';
  if(cs.total){
    h += '<div class="cat-prog" style="margin-top:12px">' + CHECK_CATS.map(function(c){
      var st = cs.byCat[c] || { total:0, done:0 }; if(!st.total) return '';
      var p = Math.round(st.done / st.total * 100);
      return '<div class="cp-row"><span class="name">' + CHECK_CAT_ICON[c] + ' ' + esc(c) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + p + '%;background:linear-gradient(90deg,#10b981,#0ea5e9);display:block"></span></span><span class="val">' + st.done + '/' + st.total + '</span></div>';
    }).join('') + '</div>';
  }
  h += '</div>';

  h += '<div class="card"><div class="sec-head"><h3>🧳 여행 정보</h3><span class="right"><button class="link-btn" type="button" data-act="trip-edit" data-id="' + esc(trip.id) + '">수정 →</button></span></div>' +
    '<div class="stack" style="gap:7px" class="small">' +
      '<div class="row small"><span class="muted" style="width:74px;flex:0 0 auto">여행지</span><b class="grow">' + esc(loc) + '</b></div>' +
      '<div class="row small"><span class="muted" style="width:74px;flex:0 0 auto">기간</span><b class="grow">' + esc(dateTxt) + ' · ' + nd.nights + '박 ' + nd.days + '일</b></div>' +
      '<div class="row small"><span class="muted" style="width:74px;flex:0 0 auto">인원</span><b class="grow">' + trip.people + '명</b></div>' +
      '<div class="row small"><span class="muted" style="width:74px;flex:0 0 auto">기준 통화</span><b class="grow">' + esc(trip.currency) + ' (' + esc(CUR_NAME[trip.currency] || '') + ') · 1 ' + esc(trip.currency) + ' = ' + fmtRate(trip.rate) + '원</b></div>' +
      (styleTxt ? '<div class="row small"><span class="muted" style="width:74px;flex:0 0 auto">스타일</span><b class="grow">' + esc(styleTxt) + '</b></div>' : '') +
    '</div>' +
    '<div class="row wrap" style="margin-top:12px"><button class="btn soft sm" type="button" data-act="nav" data-view="ai">✨ AI 여행 자동 추천</button><button class="btn ghost sm" type="button" data-act="nav" data-view="files">📎 자료 올리기</button></div>' +
  '</div>';
  h += '</div>'; /* /오른쪽 */
  h += '</div>'; /* /home-grid */
  h += '</div>';
  return h;
}
function ringSvg(pct, size){
  pct = clamp(pct, 0, 100); size = size || 86;
  var r = 37, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
  return '<div class="ring-wrap" style="width:' + size + 'px;height:' + size + 'px">' +
    '<svg viewBox="0 0 86 86" style="width:' + size + 'px;height:' + size + 'px">' +
      '<defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10b981"/><stop offset="1" stop-color="#0ea5e9"/></linearGradient></defs>' +
      '<circle class="ring-bg" cx="43" cy="43" r="' + r + '"/>' +
      '<circle class="ring-fg" cx="43" cy="43" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
    '</svg><div class="ring-tx">' + pct + '%</div></div>';
}

/* ------------------------------ 일정 ------------------------------ */
function tripDayCount(trip){
  var nd = nightsDays(trip), maxDay = 1;
  (trip.items || []).forEach(function(it){ if(it.day > maxDay) maxDay = it.day; });
  return Math.max(nd.days, maxDay);
}
function itemsOfDay(trip, day){
  var out = [];
  trip.items.forEach(function(it, i){ if(it.day === day) out.push({ it:it, idx:i }); });
  return out.sort(function(a, b){ return a.idx - b.idx; }).map(function(x){ return x.it; });
}
function viewPlan(trip){
  var days = tripDayCount(trip);
  if(UI.dayFilter !== 'all' && (+UI.dayFilter < 1 || +UI.dayFilter > days)) UI.dayFilter = 'all';
  var h = '<div class="stack">';
  h += '<div class="card pad-sm" style="position:sticky;top:var(--sticky-top,96px);z-index:20">' +
    '<div class="toolbar">' +
      '<div class="day-tabs grow">' +
        '<button type="button" class="chip' + (UI.dayFilter === 'all' ? ' active' : '') + '" data-act="day-tab" data-day="all">전체 보기</button>' +
        (function(){ var o = ''; for(var d = 1; d <= days; d++){ var iso = dateOfDay(trip, d); var cnt = itemsOfDay(trip, d).length; o += '<button type="button" class="chip' + (String(UI.dayFilter) === String(d) ? ' active' : '') + '" data-act="day-tab" data-day="' + d + '">' + d + '일차' + (iso ? ' ' + fmtDateShort(iso) : '') + (cnt ? ' <span class="cnt">' + cnt + '</span>' : '') + '</button>'; } return o; })() +
      '</div>' +
      '<button class="btn primary sm" type="button" data-act="item-add">＋ 일정 추가</button>' +
    '</div></div>';

  if(!trip.items.length){
    h += '<div class="empty"><span class="e-emo">🗓️</span><h4>아직 일정이 비어 있어요</h4>' +
      '<p>장소·시간·이동수단·비용을 직접 추가하거나, 예약 확인서·일정표 파일을 올려 AI로 한 번에 추출해 보세요.</p>' +
      '<div class="e-actions"><button class="btn primary" type="button" data-act="item-add">＋ 일정 추가</button>' +
      '<button class="btn sky" type="button" data-act="ai-rec-quick">✨ AI로 코스 추천받기</button>' +
      '<button class="btn ghost" type="button" data-act="nav" data-view="files">📎 자료 올려 자동 추출</button></div></div>';
    h += '</div>';
    return h;
  }

  var list = UI.dayFilter === 'all' ? (function(){ var a = []; for(var d = 1; d <= days; d++) a.push(d); return a; })() : [ +UI.dayFilter ];
  list.forEach(function(day){
    var items = itemsOfDay(trip, day);
    var iso = dateOfDay(trip, day);
    var sum = items.reduce(function(a, it){ return a + itemKRW(trip, it); }, 0);
    h += '<div class="day-group">' +
      '<div class="day-head"><span class="day-num">' + day + '일차</span>' +
        (iso ? '<span class="day-date">' + fmtDateShort(iso) + '</span>' : '') +
        '<span class="day-theme">' + (items.length ? items.length + '개 일정' : '일정 없음') + '</span>' +
        (sum > 0 ? '<span class="day-sum">현장 비용 ' + fmtWon(sum) + '</span>' : '') +
      '</div>';
    if(items.length){
      h += '<div class="tl">' + items.map(function(it){ return timelineItemHtml(trip, it); }).join('') + '</div>';
    }
    h += '<button type="button" class="add-dash" style="margin-top:10px" data-act="item-add" data-day="' + day + '">＋ ' + day + '일차에 일정 추가</button>' +
    '</div>';
  });
  h += '</div>';
  return h;
}
function mapLinks(trip, it, small){
  var q = [trip.destination, it.country || '', it.place || it.title].filter(Boolean).join(' ').trim();
  if(!q) return '';
  var enc = encodeURIComponent(q);
  return '<span class="row" style="gap:4px;display:inline-flex">' +
    '<a class="maplink g" href="https://www.google.com/maps/search/?api=1&query=' + enc + '" target="_blank" rel="noopener">🗺️ 구글맵</a>' +
    '<a class="maplink n" href="https://map.naver.com/p/search/' + enc + '" target="_blank" rel="noopener">🟢 네이버지도</a>' +
  '</span>';
}
function timelineItemHtml(trip, it){
  var krw = itemKRW(trip, it);
  var cur = it.cur || trip.currency;
  var isFood = it.cat === '식당' || it.cat === '카페';
  var meta = [];
  if(it.transport) meta.push('<span class="m">' + (TRANSPORT_ICON[it.transport] || '🧭') + ' <b>' + esc(it.transport) + '</b>' + (it.transportNote ? ' · ' + esc(it.transportNote) : '') + '</span>');
  else if(it.transportNote) meta.push('<span class="m">🧭 ' + esc(it.transportNote) + '</span>');
  if(it.cost > 0) meta.push('<span class="tl-cost">' + fmtCur(it.cost, cur) + (cur !== 'KRW' ? ' <small>≈ ' + fmtWon(krw) + '</small>' : '') + '</span>');
  var menuHtml = '';
  if(isFood || (it.menu && it.menu.length)){
    menuHtml = '<div class="menu-box"><div class="mh">🍽️ 메뉴 <span class="muted" style="font-weight:600">' + (it.menu && it.menu.length ? it.menu.length + '개' : '등록 없음') + '</span>' +
      '<span style="margin-left:auto"><button type="button" class="link-btn" data-act="item-menu" data-id="' + esc(it.id) + '">' + ((it.menu && it.menu.length) ? '메뉴 수정' : '＋ 메뉴 등록') + '</button></span></div>';
    if(it.menu && it.menu.length){
      menuHtml += it.menu.map(function(m){
        var line = (m.price || 0) * (m.qty || 1);
        var krwLine = Math.round(toKRW(line, cur, trip));
        return '<div class="menu-row menu-row-wrap"><span class="mn">' + esc(m.name) + '</span>' +
          (m.qty > 1 ? '<span class="mq">×' + m.qty + '</span>' : '') +
          (line > 0 ? '<span class="mp">' + fmtCur(line, cur) + (cur !== 'KRW' ? ' <small>≈ ' + fmtWon(krwLine) + '</small>' : '') + '</span>' : '') +
          (m.note ? '<span class="mnote">' + esc(m.note) + '</span>' : '') + '</div>';
      }).join('');
    }
    menuHtml += '</div>';
  }
  return '<div class="tl-item" data-cat="' + esc(it.cat) + '" data-id="' + esc(it.id) + '">' +
    '<div class="tl-top">' +
      (it.time ? '<span class="tl-time">' + esc(it.time) + '</span>' : '') +
      '<span class="cat-badge" data-cat="' + esc(it.cat) + '">' + (CAT_ICON[it.cat] || '📍') + ' ' + esc(it.cat) + '</span>' +
      '<span class="tl-title grow">' + esc(it.title) + '</span>' +
      '<span class="tl-actions">' +
        '<button class="iconbtn" type="button" title="위로 이동" aria-label="위로 이동" data-act="item-up" data-id="' + esc(it.id) + '">▲</button>' +
        '<button class="iconbtn" type="button" title="아래로 이동" aria-label="아래로 이동" data-act="item-down" data-id="' + esc(it.id) + '">▼</button>' +
        '<button class="iconbtn" type="button" title="수정" aria-label="수정" data-act="item-edit" data-id="' + esc(it.id) + '">✏️</button>' +
        '<button class="iconbtn del" type="button" title="삭제" aria-label="삭제" data-act="item-del" data-id="' + esc(it.id) + '">🗑</button>' +
      '</span>' +
    '</div>' +
    (it.place && it.place !== it.title ? '<div class="tl-meta"><span class="tl-place">📍 ' + esc(it.place) + '</span>' + mapLinks(trip, it) + '</div>' : '<div class="tl-meta"><span class="tl-place">📍 ' + esc(it.place || it.title) + '</span>' + mapLinks(trip, it) + '</div>') +
    (meta.length ? '<div class="tl-meta">' + meta.join('') + '</div>' : '') +
    (it.memo ? '<div class="tl-memo">' + esc(it.memo) + '</div>' : '') +
    menuHtml +
    itemPhotoStripHtml(it) +
  '</div>';
}
function itemPhotoStripHtml(it){
  var photos = it.photos || [];
  if(!photos.length) return '';
  return '<div class="tl-photos" aria-label="일정 사진 ' + photos.length + '장">' + photos.map(function(p){
    return '<button type="button" class="tl-photo" data-act="item-photo-view" data-item="' + esc(it.id) + '" data-id="' + esc(p.id) + '" title="' + esc(p.name || '일정 사진') + '" aria-label="' + esc(p.name || '일정 사진') + ' 크게 보기">' +
      '<img data-photo-id="' + esc(p.id) + '" alt="' + esc(p.name || '일정 사진') + '">' +
      '<span class="ph-fallback" aria-hidden="true">🖼️</span></button>';
  }).join('') + '</div>';
}

/* ------------------------------ 비용 ------------------------------ */
function viewCost(trip){
  var tt = tripTotals(trip);
  var bd = costBreakdown(trip);
  var schedCat = scheduleCostByCat(trip);
  var h = '<div class="stack">';
  /* 요약 */
  h += '<div class="card"><div class="sec-head"><h3>💰 통합 비용 대시보드</h3><span class="cap">필수 비용 + 일정 현장 비용</span><span class="right"><button class="btn primary sm" type="button" data-act="cost-add">＋ 비용 항목</button></span></div>' +
    '<div class="cost-hero">' +
      '<div><div class="tiny muted b">총 여행 비용</div><div class="big-amt"><span class="won">₩</span>' + NF(tt.total) + '</div>' +
        '<div class="small muted" style="margin-top:4px">' + trip.people + '명 기준 1인당 <b style="color:var(--navy)">' + fmtWon(tt.perPerson) + '</b></div></div>' +
      '<div class="cost-split" style="flex:1 1 220px">' +
        '<div class="cs"><i style="background:#0ea5e9"></i>필수 비용 합계 <span class="tiny muted">(' + tt.essentialPicked + '/' + tt.essentialCount + ' 선택)</span><b>' + fmtWon(tt.essential) + '</b></div>' +
        '<div class="cs"><i style="background:#f97316"></i>일정 현장 비용 합계<b>' + fmtWon(tt.schedule) + '</b></div>' +
        '<div class="cs"><i style="background:#10b981"></i>결제 완료 <span class="tiny muted">/ 남은 예정</span><b>' + fmtWon(tt.paid) + ' <span class="muted">/ ' + fmtWon(tt.unpaid) + '</span></b></div>' +
      '</div>' +
    '</div>' +
    (bd.rows.length ? '<div style="margin-top:16px"><div class="stackbar">' + bd.rows.map(function(r){ return '<span style="width:' + r.pct + '%;background:' + r.color + '" title="' + esc(r.name) + ' ' + r.pct + '%"></span>'; }).join('') + '</div>' +
      '<div class="bars">' + bd.rows.map(function(r){
        return '<div class="bar-row"><span class="bl">' + esc(r.name) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + Math.max(2, r.pct) + '%;background:' + r.color + ';display:block"></span></span><span class="bv">' + fmtWon(r.amount) + '<small>' + r.pct + '%</small></span></div>';
      }).join('') + '</div></div>' : '') +
  '</div>';

  h += '<div class="split-2">';
  /* 필수 비용 목록 */
  h += '<div class="card"><div class="sec-head"><h3>🧾 필수 비용 <span class="tiny muted" style="font-weight:600">기본 8종 · 체크·수정 가능</span></h3></div>';
  if(!trip.costs.length){
    h += '<p class="small muted">필수 비용 항목이 없습니다. <b>＋ 비용 항목</b>으로 추가하세요.</p>';
  } else {
    h += trip.costs.map(function(c){
      return '<div class="cost-item' + (c.included === false ? ' off' : '') + '">' +
        '<label class="ci-check" title="포함/제외"><input type="checkbox" class="js-cost-inc" data-id="' + esc(c.id) + '"' + (c.included !== false ? ' checked' : '') + ' aria-label="' + esc(c.label) + ' 포함"><span></span></label>' +
        '<span class="ci-ico" aria-hidden="true">' + esc(c.icon || '💳') + '</span>' +
        '<div class="ci-body">' +
          '<div class="ci-top"><span class="ci-label">' + esc(c.label) + '</span><span class="badge gray">' + esc(c.group) + '</span>' +
            (c.status === '결제완료' ? '<span class="badge green">결제완료</span>' : '<span class="badge amber">예정</span>') +
            '<button class="iconbtn del right" type="button" title="삭제" aria-label="삭제" data-act="cost-del" data-id="' + esc(c.id) + '">🗑</button></div>' +
          (c.hint ? '<div class="ci-hint">' + esc(c.hint) + '</div>' : '') +
          '<div class="ci-fields">' +
            '<span class="money-in"><span class="cur-tag">₩</span><input type="text" inputmode="numeric" class="js-cost-amount" data-id="' + esc(c.id) + '" value="' + (c.amount ? NF(c.amount) : '') + '" placeholder="0" aria-label="' + esc(c.label) + ' 금액"></span>' +
            '<button type="button" class="paid-tog' + (c.status === '결제완료' ? ' paid' : '') + '" data-act="cost-status" data-id="' + esc(c.id) + '">' + (c.status === '결제완료' ? '✓ 결제완료' : '○ 예정') + '</button>' +
            '<button type="button" class="link-btn" data-act="cost-edit" data-id="' + esc(c.id) + '">이름·메모 수정</button>' +
          '</div>' +
          '<input type="text" class="text-in ci-memo js-cost-memo" data-id="' + esc(c.id) + '" value="' + esc(c.memo || '') + '" placeholder="메모 (결제처·예약번호·참고)" aria-label="' + esc(c.label) + ' 메모">' +
        '</div></div>';
    }).join('');
  }
  h += '<button type="button" class="add-dash" style="margin-top:8px" data-act="cost-add">＋ 다른 비용 항목 추가</button>';
  h += '</div>';

  /* 오른쪽: 환율 + 일정 비용 */
  h += '<div class="stack">';
  h += '<div class="conv-card"><div class="sec-head" style="margin-bottom:8px"><h3 style="font-size:14.5px">💱 환율 계산기</h3><span class="cap">1 ' + esc(trip.currency) + ' = ' + fmtRate(trip.rate) + '원</span></div>' +
    '<div class="conv-row"><span class="money-in" style="flex:1"><span class="cur-tag">' + esc(trip.currency) + '</span><input id="convCur" type="text" inputmode="decimal" placeholder="현지 금액" aria-label="현지 통화 금액"></span>' +
    '<span class="muted">→</span>' +
    '<span class="money-in" style="flex:1"><span class="cur-tag">₩</span><input id="convKrw" type="text" inputmode="numeric" placeholder="원화" aria-label="원화 금액"></span></div>' +
    '<div class="tiny muted" style="margin-top:7px">참고 환율로 자동 환산됩니다. 실제 환율과 다르면 <button type="button" class="link-btn" data-act="trip-edit" data-id="' + esc(trip.id) + '">여행 정보</button>에서 수정하세요.</div></div>';

  h += '<div class="card"><div class="sec-head"><h3>🗺️ 일정 현장 비용</h3><span class="cap">일정에 입력한 비용 합계</span></div>';
  if(!schedCat.length){
    h += '<p class="small muted">일정에 비용을 입력하면 여기에 카테고리별로 합산됩니다.</p>';
  } else {
    h += '<div class="bars" style="margin-bottom:12px">' + schedCat.map(function(r){
      var pct = tt.schedule > 0 ? Math.round(r.amount / tt.schedule * 100) : 0;
      return '<div class="bar-row"><span class="bl">' + esc(r.name) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + Math.max(2, pct) + '%;background:' + r.color + ';display:block"></span></span><span class="bv">' + fmtWon(r.amount) + '</span></div>';
    }).join('') + '</div>';
  }
  var schedItems = trip.items.filter(function(it){ return itemKRW(trip, it) > 0; }).sort(function(a, b){ return a.day - b.day || String(a.time || '').localeCompare(String(b.time || '')); });
  if(schedItems.length){
    h += '<div class="sched-cost-list">' + schedItems.map(function(it){
      return '<div class="sched-cost-row"><span class="sc-day">' + it.day + '일차</span><span class="sc-t">' + (CAT_ICON[it.cat] || '') + ' ' + esc(it.title) + '</span><span class="sc-v">' + fmtWon(itemKRW(trip, it)) + '</span></div>';
    }).join('') + '</div>' +
    '<div class="row" style="margin-top:10px;padding-top:9px;border-top:1px solid var(--line-2)"><b class="small">현장 비용 합계</b><b class="right">' + fmtWon(tt.schedule) + '</b></div>';
  }
  h += '</div>';
  h += '</div>'; /* /오른쪽 */
  h += '</div>'; /* /split */
  h += '</div>';
  return h;
}
function wireConverter(){
  var a = $('#convCur'), b = $('#convKrw'), trip = getTrip();
  if(!a || !b || !trip) return;
  a.addEventListener('input', function(){
    var v = num(a.value); b.value = v ? NF(Math.round(toKRW(v, trip.currency, trip))) : '';
  });
  b.addEventListener('input', function(){
    var v = num(b.value); var rate = toKRW(1, trip.currency, trip) || 1;
    a.value = v ? NF(Math.round(v / rate)) : '';
  });
}

/* ------------------------------ 준비물 ------------------------------ */
function viewCheck(trip){
  var cs = checkStats(trip);
  var h = '<div class="stack">';
  h += '<div class="card"><div class="progress-card">' + ringSvg(cs.pct, 86) +
    '<div style="flex:1 1 200px;min-width:0"><div class="b" style="font-size:17px">' + (cs.pct >= 100 && cs.total ? '준비 완료! 🎉' : '준비물 ' + cs.done + ' / ' + cs.total + ' 완료') + '</div>' +
      '<div class="small muted">' + (cs.total ? '남은 준비물 ' + (cs.total - cs.done) + '개 · 완료율 ' + cs.pct + '%' : '아직 준비물이 없습니다') + '</div>' +
      '<div class="row wrap" style="margin-top:9px"><button class="btn primary sm" type="button" data-act="check-add">＋ 준비물 추가</button>' +
      (cs.total - cs.done > 0 ? '<button class="btn ghost sm" type="button" data-act="check-all-done">모두 완료 표시</button>' : '') + '</div></div>' +
    '<div class="cat-prog">' + CHECK_CATS.map(function(c){
      var st = cs.byCat[c] || { total:0, done:0 }; var p = st.total ? Math.round(st.done / st.total * 100) : 0;
      return '<div class="cp-row"><span class="name">' + CHECK_CAT_ICON[c] + ' ' + esc(c) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + p + '%;background:linear-gradient(90deg,#10b981,#0ea5e9);display:block"></span></span><span class="val">' + st.done + '/' + st.total + '</span></div>';
    }).join('') + '</div></div></div>';

  CHECK_CATS.forEach(function(cat, ci){
    var list = trip.checklist.filter(function(c){ return c.cat === cat; });
    var done = list.filter(function(c){ return c.done; }).length;
    h += '<div class="card check-cat" data-cat="' + esc(cat) + '">' +
      '<div class="cc-head"><span class="cc-ico">' + CHECK_CAT_ICON[cat] + '</span><b>' + esc(cat) + '</b><span class="badge ' + (list.length && done === list.length ? 'green' : 'gray') + '">' + done + ' / ' + list.length + '</span></div>';
    h += list.length ? list.map(function(c){
        return '<div class="check-row' + (c.done ? ' done' : '') + '">' +
          '<label class="ci-check" title="완료"><input type="checkbox" class="js-check" data-id="' + esc(c.id) + '"' + (c.done ? ' checked' : '') + ' aria-label="' + esc(c.text) + ' 완료"><span></span></label>' +
          '<span class="ck-tx">' + esc(c.text) + '</span>' +
          '<span class="ck-actions"><button class="iconbtn" type="button" title="수정" aria-label="수정" data-act="check-edit" data-id="' + esc(c.id) + '">✏️</button>' +
          '<button class="iconbtn del" type="button" title="삭제" aria-label="삭제" data-act="check-del" data-id="' + esc(c.id) + '">🗑</button></span></div>';
      }).join('') : '<p class="small muted" style="padding:4px 10px 6px">이 분류의 준비물이 없습니다.</p>';
    h += '<div class="ck-add"><input type="text" class="text-in js-ck-quick" id="ckq' + ci + '" data-cat="' + esc(cat) + '" placeholder="' + esc(cat) + ' 준비물 추가 후 Enter" autocomplete="off"><button class="btn soft sm" type="button" data-act="check-quick-add" data-cat="' + esc(cat) + '">추가</button></div>' +
      '</div>';
  });
  h += '</div>';
  return h;
}

/* ------------------------------ 자료함 ------------------------------ */
var KIND_LABEL = { image:'이미지', xlsx:'엑셀', csv:'CSV', text:'텍스트', docx:'Word', hwpx:'아래한글(HWPX)', hwp:'아래한글(HWP)', pdf:'PDF', other:'파일' };
var KIND_EMOJI = { image:'🖼️', xlsx:'📊', csv:'📊', text:'📄', docx:'📄', hwpx:'📝', hwp:'📝', pdf:'📕', other:'📎' };
function viewFiles(trip){
  var files = (trip.files || []).slice().sort(function(a, b){ return (b.addedAt || 0) - (a.addedAt || 0); });
  var h = '<div class="stack">';
  h += '<div class="card"><div class="sec-head"><h3>📎 여행 자료함</h3><span class="cap">가족·동행과 받은 일정표, 예약 확인서, 지도 캡처를 올려 보세요</span></div>' +
    '<div class="dropzone" id="dropzone" role="button" tabindex="0" aria-label="파일 올리기">' +
      '<span class="dz-emo" aria-hidden="true">📤</span>' +
      '<b>파일을 여기에 끌어다 놓거나 눌러서 올리기</b>' +
      '<p>올린 파일은 이 브라우저 안에서 글자를 뽑아 미리보기하고, AI로 일정 항목까지 자동 추출할 수 있어요.</p>' +
      '<div class="dz-types"><span>🖼️ 이미지 JPG·PNG·WEBP</span><span>📊 엑셀 XLSX·XLS·CSV</span><span>📄 텍스트 TXT·MD</span><span>📝 아래한글 HWPX·HWP</span><span>📄 Word DOCX</span><span>📕 PDF</span></div>' +
    '</div>' +
    '<input type="file" id="fileInput" class="hidden" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.xlsx,.xls,.csv,.txt,.md,.markdown,.docx,.hwpx,.hwp,.pdf,image/*">' +
    '<div class="upload-queue" id="uploadQueue">' + renderUploadQueue() + '</div>' +
    (typeof autoPhotoToggleHtml === 'function' ? autoPhotoToggleHtml('filesAutoPhoto', autoPhotoSetting(), 'AI로 일정을 추출할 때 적용 · 위키백과·위키미디어 무료 API · 식당/이동 제외 · 나중에 교체·삭제 가능') : '') +
    '<div class="tiny muted" style="margin-top:10px">🔒 파일 원본은 <b>이 기기의 브라우저(IndexedDB)</b>에만 저장되고, 파일 목록과 추출한 텍스트는 비공개 저장소로 동기화됩니다. 다른 기기에서는 목록만 보이고 원본은 이 기기에서 다시 올려야 합니다.</div>' +
  '</div>';

  h += '<div class="card"><div class="sec-head"><h3>올린 자료 <span class="tiny muted" style="font-weight:600">' + files.length + '개</span></h3></div>';
  if(!files.length){
    h += '<div class="empty" style="padding:26px 16px"><span class="e-emo">📂</span><h4>아직 올린 자료가 없어요</h4><p>여행 일정표·항공권·숙소 확인서·식당 메뉴 사진을 올리면 텍스트를 뽑아 일정으로 바꿔 드립니다.</p></div>';
  } else {
    h += '<div class="stack" style="gap:10px">' + files.map(fileCardHtml).join('') + '</div>';
  }
  h += '</div></div>';
  return h;
}
function renderUploadQueue(){
  if(!UI.uploads.length) return '';
  return UI.uploads.map(function(u){
    return '<div class="up-row ' + (u.state === 'done' ? 'done' : u.state === 'err' ? 'err' : '') + '">' +
      (u.state === 'done' ? '<span aria-hidden="true">' + (u.state === 'done' ? '✅' : '') + '</span>' : u.state === 'err' ? '<span aria-hidden="true">⚠️</span>' : '<span class="spinner"></span>') +
      '<span class="grow">' + esc(u.name) + ' <span class="muted">· ' + esc(u.msg || '처리 중…') + '</span></span></div>';
  }).join('');
}
function extractStateHtml(f){
  var st = UI.extractStatus && UI.extractStatus[f.id];
  if(UI.extractBusy === f.id && UI.extractProgress && UI.extractProgress.id === f.id){
    var ptxt = (typeof extractProgressText === 'function') ? extractProgressText(UI.extractProgress) : 'AI 분석 중…';
    return '<div class="extract-state busy" data-extract-state="' + esc(f.id) + '" role="status"><span class="spinner" aria-hidden="true"></span><span class="es-tx">' + esc(ptxt) + '</span></div>';
  }
  if(st && st.text){
    return '<div class="extract-state ' + (st.state === 'ok' ? 'ok' : 'err') + '" data-extract-state="' + esc(f.id) + '" role="status">' + esc(st.text) + '</div>';
  }
  return '';
}
function fileCardHtml(f){
  var canExtract = f.textLen > 0 && f.kind !== 'hwp';
  var busy = UI.extractBusy === f.id;
  var statusBadge = f.kind === 'hwp' ? '<span class="badge amber">구형 HWP · 보관만</span>'
    : f.textLen > 0 ? '<span class="badge green">텍스트 ' + NF(f.textLen) + '자 추출</span>'
    : '<span class="badge gray">텍스트 없음</span>';
  var thumb = f.kind === 'image'
    ? '<div class="file-thumb" data-thumb="' + esc(f.id) + '"><span class="fi">🖼️</span></div>'
    : '<div class="file-thumb"><span class="file-ico-emoji">' + (KIND_EMOJI[f.kind] || '📎') + '</span></div>';
  return '<div class="file-card" data-file="' + esc(f.id) + '">' + thumb +
    '<div class="file-body">' +
      '<div class="file-name">' + esc(f.name) + '</div>' +
      '<div class="file-meta"><span class="badge navy">' + esc(KIND_LABEL[f.kind] || '파일') + '</span>' + statusBadge + '<span>' + fmtSize(f.size) + '</span><span>· ' + fmtWhen(f.addedAt) + '</span></div>' +
      (f.note ? '<div class="file-note">' + esc(f.note) + '</div>' : '') +
      '<div class="file-actions">' +
        '<button class="btn ghost xs" type="button" data-act="file-preview" data-id="' + esc(f.id) + '">👁️ 미리보기</button>' +
        '<button class="btn ghost xs" type="button" data-act="file-download" data-id="' + esc(f.id) + '">⬇️ 다운로드</button>' +
        (canExtract ? (busy ? '<button class="btn sky xs" type="button" disabled data-extract-btn="' + esc(f.id) + '"><span class="spinner"></span> 추출 중…</button>' : '<button class="btn sky xs" type="button" data-act="file-extract" data-id="' + esc(f.id) + '">✨ AI로 일정 추출</button>') : '') +
        '<button class="btn danger xs" type="button" data-act="file-del" data-id="' + esc(f.id) + '">삭제</button>' +
      '</div>' +
      extractStateHtml(f) +
    '</div></div>';
}

/* ------------------------------ AI 화면 ------------------------------ */
function recChipsHtml(hiddenId, groupId, opts, cur){
  return '<div class="chips rec-chips" id="' + groupId + '">' + opts.map(function(o){
    var on = o === cur;
    return '<button type="button" class="chip' + (on ? ' active' : '') + '" data-act="rec-pick" data-hidden="' + hiddenId + '" data-val="' + esc(o) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(o) + '</button>';
  }).join('') + '</div><input type="hidden" id="' + hiddenId + '" value="' + esc(cur || '') + '">';
}
/* 일정 입력 방식: 📅 날짜 직접 지정 vs ✈️ 월·일수 선택(항공권 가성비 날짜 추천) */
function recDateModeHtml(trip, ndTxt){
  var mode = trip.dateMode === 'flex' ? 'flex' : 'fixed';
  var fm = flexMonthOf(trip), fn = flexNightsOf(trip);
  var months = flexMonthOptions(trip.flexMonth || fm);
  var flexBadge = fn + '박 ' + (fn + 1) + '일 · ' + flexMonthLabel(fm);
  var chipOpts = [1, 2, 3, 4, 5];
  return '<div class="fld full">' +
      '<span class="lbl">🗓️ 일정 입력 방식</span>' +
      '<div class="seg rec-date-seg" id="recDateMode" role="tablist" aria-label="일정 입력 방식">' +
        '<button type="button" class="' + (mode === 'fixed' ? 'active' : '') + '" data-act="rec-date-mode" data-mode="fixed" role="tab" aria-selected="' + (mode === 'fixed' ? 'true' : 'false') + '">📅 날짜 직접 지정</button>' +
        '<button type="button" class="' + (mode === 'flex' ? 'active' : '') + '" data-act="rec-date-mode" data-mode="flex" role="tab" aria-selected="' + (mode === 'flex' ? 'true' : 'false') + '">✈️ 월·일수 선택 (항공권 추천)</button>' +
      '</div>' +
      '<div class="hint" id="recDateModeHint">' + (mode === 'flex' ? '여행 월과 박수만 고르면 AI가 항공권·숙소 가격이 가장 유리한 출발~귀국 날짜를 추천해 드립니다.' : '출발일·도착일을 직접 지정합니다. 월과 일수만 골라 항공권 가성비 날짜를 추천받을 수도 있어요.') + '</div>' +
    '</div>' +
    '<div class="full' + (mode === 'fixed' ? '' : ' hidden') + '" id="recDateFixed">' +
      '<div class="form-grid">' +
        '<label class="fld"><span class="lbl">📅 출발일</span><input type="date" class="text-in" id="recStart" value="' + esc(trip.startDate) + '"></label>' +
        '<label class="fld"><span class="lbl">📅 도착일 (종료일)</span><input type="date" class="text-in" id="recEnd" value="' + esc(trip.endDate) + '"></label>' +
        '<div class="fld"><span class="lbl">🕒 기간</span><div style="padding:3px 0"><span class="badge green" id="recNights" style="font-size:12.5px;padding:7px 12px">' + esc(ndTxt) + '</span></div></div>' +
      '</div>' +
    '</div>' +
    '<div class="full' + (mode === 'flex' ? '' : ' hidden') + '" id="recDateFlex">' +
      '<div class="form-grid rec-flex-grid">' +
        '<label class="fld"><span class="lbl">📆 여행 월 <span class="tiny muted" style="font-weight:600">(향후 12개월)</span></span>' +
          '<select class="select-in" id="recFlexMonth" aria-label="여행 월">' + months.map(function(o){ return '<option value="' + o.value + '"' + (o.value === fm ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') + '</select></label>' +
        '<div class="fld"><span class="lbl">🛏️ 여행 일수 (박수) <span class="tiny muted" style="font-weight:600">(직접 입력 가능)</span></span>' +
          '<div class="input-group" style="max-width:170px"><input type="number" id="recFlexNightsNum" min="0" max="30" value="' + fn + '" inputmode="numeric" aria-label="여행 박수 직접 입력"><span class="suffix">박</span></div>' +
          '<div class="hint" id="recFlexNightsHint">' + fn + '박 ' + (fn + 1) + '일 여행</div>' +
        '</div>' +
      '</div>' +
      '<div class="chips rec-chips rec-flex-nights-chips" id="recFlexNightsChips">' + chipOpts.map(function(n){
        var on = +fn === n;
        return '<button type="button" class="chip' + (on ? ' active' : '') + '" data-act="rec-flex-nights" data-nights="' + n + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + n + '박 ' + (n + 1) + '일</button>';
      }).join('') + '</div>' +
      '<div class="rec-flex-badge-row"><span class="badge green" id="recFlexBadge" style="font-size:12.5px;padding:7px 12px">' + esc(flexBadge) + '</span><span class="tiny muted">이 조건으로 AI가 가성비 날짜를 골라 드려요</span></div>' +
      '<div class="hint">✨ AI 추천을 누르면 위 월 안에서 항공권·숙소 가격이 가장 유리한 <b>출발~귀국 날짜(1·2순위)</b>와 <b>1인 왕복 예상 항공권 시세</b>, 선정 이유를 함께 추천합니다. 실시간 발권 DB 조회가 아닌 AI 추정 시세예요.</div>' +
      (trip.startDate ? '<div class="hint">보드에 반영하기 전까지 현재 여행 날짜(' + esc(fmtDateShort(trip.startDate) + (trip.endDate ? ' ~ ' + fmtDateShort(trip.endDate) : '')) + ')는 그대로 유지됩니다.</div>' : '') +
    '</div>';
}
function viewAi(trip){
  var eng = (typeof activeEngine === 'function') ? activeEngine() : null;
  var engineLabel = eng ? (eng === 'groq' ? 'Groq' : 'Gemini') : null;
  var model = eng ? (((CFG.models && CFG.models[eng]) || (eng === 'groq' ? 'openai/gpt-oss-120b' : (typeof GEMINI_DEFAULT !== 'undefined' ? GEMINI_DEFAULT : 'gemini-3.8-flash')))) : '';
  var nd = nightsDays(trip);
  var hasRange = !!(trip.startDate && trip.endDate && trip.endDate >= trip.startDate);
  var ndTxt = hasRange ? (nd.nights + '박 ' + nd.days + '일') : '날짜를 선택하면 자동 계산';
  var h = '<div class="stack">';
  h += '<div class="ai-hero"><h2>✨ AI 여행 플래너</h2><p>여행지·기간·인원·스타일을 바탕으로 일차별 코스(식당 추천 메뉴 포함), 맞춤 준비물, 예상 비용 가이드를 한 번에 추천받아 보드를 채워 보세요.</p>' +
    '<div class="ai-steps"><div class="ai-step"><b>① 기본 정보 입력</b>여행지·날짜·인원·이동수단</div><div class="ai-step"><b>② AI 추천</b>코스·메뉴·준비물·비용</div><div class="ai-step"><b>③ 골라서 반영</b>미리보기 후 선택 추가</div></div></div>';

  /* 연결 상태 */
  if(engineLabel){
    h += '<div class="card pad-sm"><div class="row wrap"><span class="badge green">● ' + engineLabel + ' 연결 준비됨</span><span class="small muted">모델 ' + esc(model) + '</span>' +
      '<span class="right row" style="gap:6px"><button class="btn ghost sm" type="button" data-act="ai-test">🔌 AI 연결 테스트</button><button class="btn ghost sm" type="button" data-act="open-settings">⚙️ 설정</button></span></div>' +
      '<div id="aiTestOut" style="margin-top:8px"></div></div>';
  } else {
    h += '<div class="ai-status warn">🔑 <div class="grow">AI API 키가 아직 없습니다. <b>설정</b>에서 Groq(무료·카드 불필요) 또는 Gemini 키를 연결하면 자동 추천을 쓸 수 있어요. 키가 없어도 일정·비용·준비물·자료 보관은 모두 사용할 수 있습니다.</div><button class="btn ghost sm" type="button" data-act="open-settings">키 등록</button></div>';
  }

  /* 여행 기본 정보 — 여기서 바로 입력·수정하고 AI 추천을 누르면 현재 여행에도 저장됩니다 */
  h += '<div class="card" id="recTripCard"><div class="sec-head"><h3>📍 여행 기본 정보</h3><span class="cap">바꾸고 AI 추천을 누르면 여행 정보에도 저장됩니다</span></div>' +
    '<div class="form-grid">' +
      '<label class="fld"><span class="lbl">📍 여행지 (도시)</span><input type="text" class="text-in" id="recDest" value="' + esc(trip.destination) + '" placeholder="예: 이시가키" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">🌏 국가 <span class="tiny muted" style="font-weight:600">(선택)</span></span><input type="text" class="text-in" id="recCountry" value="' + esc(trip.country) + '" placeholder="예: 일본" autocomplete="off"></label>' +
      '<label class="fld full"><span class="lbl">✏️ 여행명 <span class="tiny muted" style="font-weight:600">(선택 · 비우면 여행지로 자동)</span></span><input type="text" class="text-in" id="recName" value="' + esc(trip.name) + '" placeholder="비우면 여행지 기반으로 자동" autocomplete="off"></label>' +
      recDateModeHtml(trip, ndTxt) +
      '<label class="fld"><span class="lbl">👥 인원</span><div class="input-group"><input type="number" id="recPeople" min="1" max="99" value="' + esc(trip.people || 1) + '" inputmode="numeric" aria-label="여행 인원"><span class="suffix">명</span></div></label>' +
      '<div class="fld full"><span class="lbl">🚗 주 이동수단</span>' + recChipsHtml('recTransport', 'recTransportChips', TRANSPORT_MODES, trip.transportMode || '') + '<div class="hint">선택하지 않으면 동선에 맞는 이동수단으로 추천합니다.</div></div>' +
      '<div class="fld full"><span class="lbl">🏨 숙소 스타일 <span class="tiny muted" style="font-weight:600">(선택)</span></span>' + recChipsHtml('recLodging', 'recLodgingChips', LODGING_STYLES, trip.lodgingStyle || '') + '</div>' +
      '<div class="fld full"><span class="lbl">🛫 첫날 / 마지막 날 시간대 <span class="tiny muted" style="font-weight:600">(선택)</span></span>' + recChipsHtml('recDayTimes', 'recDayTimesChips', DAYTIME_PATTERNS, trip.dayTimes || '') + '</div>' +
      '<div class="fld full"><span class="lbl">👪 동행 구성 <span class="tiny muted" style="font-weight:600">(선택)</span></span>' + recChipsHtml('recCompanions', 'recCompanionsChips', COMPANION_TYPES, trip.companions || '') + '</div>' +
      '<div class="fld full"><span class="lbl">🎫 항공·숙소 예약 여부 <span class="tiny muted" style="font-weight:600">(선택)</span></span>' + recChipsHtml('recBooking', 'recBookingChips', BOOKING_STATES, trip.bookingStatus || '') + '</div>' +
    '</div></div>';

  /* 추천 조건 폼 */
  h += '<div class="card"><div class="sec-head"><h3>🧭 어떤 여행을 추천받을까요?</h3><span class="cap">위 기본 정보 기준</span></div>' +
    '<div class="fld"><span class="lbl">여행 스타일 <span class="tiny muted" style="font-weight:600">(여러 개 선택 가능)</span></span>' +
      '<div class="chips style-chips">' + STYLES.map(function(s){
        return '<button type="button" class="chip' + (UI.recStyles.indexOf(s) >= 0 ? ' active' : '') + '" data-act="style-toggle" data-style="' + esc(s) + '" aria-pressed="' + (UI.recStyles.indexOf(s) >= 0 ? 'true' : 'false') + '">' + esc(s) + '</button>';
      }).join('') + '</div>' +
      '<input type="text" class="text-in" id="recCustomStyle" style="margin-top:8px" value="' + esc(trip.customStyle || '') + '" placeholder="직접 입력 (예: 아이와 가기 좋은 실내 위주, 2시간 이내 이동)">' +
    '</div>' +
    '<div class="form-grid">' +
      '<label class="fld"><span class="lbl">예산 성향</span><select class="select-in" id="recBudget"><option value="가성비">가성비 — 가격 대비 만족 중심</option><option value="보통" selected>보통 — 적당한 예산</option><option value="여유">여유 — 가격보다 경험 중심</option></select></label>' +
      '<label class="fld"><span class="lbl">일정 밀도</span><select class="select-in" id="recDensity"><option value="여유">여유 — 하루 3~4곳</option><option value="보통" selected>보통 — 하루 4~5곳</option><option value="빡빡">알찬 — 하루 6곳 이상</option></select></label>' +
      '<label class="fld full"><span class="lbl">꼭 넣고 싶은 것 / 피하고 싶은 것 <span class="tiny muted" style="font-weight:600">(선택)</span></span>' +
      '<textarea class="area-in" id="recExtra" rows="2" placeholder="예: 첫날은 무리하지 말고 숙소 근처에서, 아이 동반이라 이동은 짧게, 바다 위주로 보고 싶어요"></textarea></label>' +
    '</div>' +
    '<div id="recStatus"></div>' +
    '<div class="row wrap" style="margin-top:12px"><button class="btn primary big" id="recBtn" type="button" data-act="ai-rec">✨ AI 여행 자동 추천 받기</button>' +
      '<span class="tiny muted">키 없이도 아래 자료함의 파일에서 일정 텍스트를 꺼내 두고, 나중에 AI로 추출할 수 있어요.</span></div>' +
  '</div>';

  h += '<div class="card"><div class="sec-head"><h3>📎 이미 받은 일정표가 있나요?</h3></div>' +
    '<p class="small muted" style="margin-bottom:10px">이미지·엑셀·HWPX·DOCX·PDF를 <b>자료함</b>에 올리면 글자를 뽑아 일정 항목(일차·시간·장소·이동수단·비용·식당 메뉴)으로 자동 변환해 드립니다.</p>' +
    '<button class="btn soft" type="button" data-act="nav" data-view="files">📎 자료함 열기</button></div>';
  h += '</div>';
  /* 폼 상태 복원 */
  setTimeout(function(){
    var b = $('#recBudget'), d = $('#recDensity');
    if(b) b.value = UI.recBudget || '보통';
    if(d) d.value = UI.recDensity || '보통';
  }, 0);
  return h;
}

/* =========================================================================
   모달
   ========================================================================= */
function openModal(kind, data){
  MODAL = { kind: kind, data: data || {} };
  document.body.classList.add('has-modal');
  renderModal();
  document.body.style.overflow = 'hidden';
}
function closeModal(){
  /* 확인창·추출 미리보기처럼 이전 모달을 품고 있는 경우: 닫으면 이전 모달로 돌아갑니다 */
  if(MODAL && MODAL.data && MODAL.data.prev){
    MODAL = MODAL.data.prev; renderModal(); document.body.style.overflow = 'hidden'; return;
  }
  /* 일정 폼에서 새로 첨부했다가 저장하지 않고 닫은 사진은 정리합니다 */
  if(MODAL && MODAL.kind === 'itemForm' && MODAL.data && MODAL.data.newPhotoIds && MODAL.data.newPhotoIds.length){
    MODAL.data.newPhotoIds.slice().forEach(function(id){ if(typeof deletePhotoEverywhere === 'function') deletePhotoEverywhere(id); });
    MODAL.data.newPhotoIds = [];
  }
  MODAL = null;
  var r = $('#modalRoot'); if(r) r.innerHTML = '';
  document.body.style.overflow = '';
  document.body.classList.remove('has-modal');
  if(typeof updateSettingsSyncView === 'function') updateSettingsSyncView();
}
function askConfirm(title, message, okLabel, onOk, danger){
  var prev = MODAL;
  openModal('confirm', { title:title, message:message, okLabel:okLabel, onOk:onOk, danger:!!danger, prev:prev });
}
function modalConfirm(){
  var d = MODAL.data;
  return modalShell({ emo: d.danger ? '🗑️' : '❓', title: d.title || '확인', size:'sm',
    body:'<p class="small" style="white-space:pre-wrap;line-height:1.7">' + esc(d.message || '') + '</p>',
    foot:'<button class="btn ghost" type="button" data-act="modal-close">취소</button><button class="btn ' + (d.danger ? 'danger-solid' : 'primary') + '" type="button" data-act="confirm-ok">' + esc(d.okLabel || '확인') + '</button>' });
}
function modalShell(opt){
  opt = opt || {};
  return '<div class="modal-back" data-back="1"><div class="modal ' + (opt.size || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opt.title || '') + '">' +
    '<div class="modal-head">' + (opt.emo ? '<span class="m-emo" aria-hidden="true">' + opt.emo + '</span>' : '') +
      '<div class="grow"><h3>' + esc(opt.title || '') + '</h3>' + (opt.sub ? '<div class="m-sub">' + esc(opt.sub) + '</div>' : '') + '</div>' +
      '<button class="modal-x" type="button" data-act="modal-close" aria-label="닫기">✕</button></div>' +
    '<div class="modal-body">' + (opt.body || '') + '</div>' +
    (opt.foot != null ? '<div class="modal-foot">' + opt.foot + '</div>' : '') +
  '</div></div>';
}
function renderModal(){
  var root = $('#modalRoot'); if(!root) return;
  if(!MODAL){ root.innerHTML = ''; document.body.style.overflow = ''; return; }
  var html = '';
  try{
    switch(MODAL.kind){
      case 'tripForm': html = modalTripForm(); break;
      case 'tripMenu': html = modalTripMenu(); break;
      case 'itemForm': html = modalItemForm(); break;
      case 'costForm': html = modalCostForm(); break;
      case 'checkForm': html = modalCheckForm(); break;
      case 'settings': html = modalSettings(); break;
      case 'filePreview': html = modalFilePreview(); break;
      case 'aiPreview': html = (typeof modalAiPreview === 'function') ? modalAiPreview() : ''; break;
      case 'extractPreview': html = (typeof modalExtractPreview === 'function') ? modalExtractPreview() : ''; break;
      case 'imgView': html = modalImgView(); break;
      case 'share': html = (typeof modalShare === 'function') ? modalShare() : ''; break;
      case 'confirm': html = modalConfirm(); break;
      default: html = '';
    }
  }catch(e){
    html = modalShell({ title:'오류', emo:'⚠️', body:'<p class="small">' + esc(e.message || String(e)) + '</p>', foot:'<button class="btn ghost" type="button" data-act="modal-close">닫기</button>' });
  }
  root.innerHTML = html;
  if(MODAL && MODAL.kind === 'filePreview' && typeof fillFilePreview === 'function') fillFilePreview();
  if(MODAL && MODAL.kind === 'tripForm') wireTripFormDates();
  if(typeof hydrateItemPhotoThumbs === 'function') hydrateItemPhotoThumbs();
}

/* ------------------------------ 여행 목록 시트 ------------------------------ */
function openTripMenu(){ openModal('tripMenu', {}); }
function modalTripMenu(){
  var trips = ST.trips.slice().sort(function(a, b){ return (+b.createdAt || 0) - (+a.createdAt || 0); });
  var body = '<div class="sheet-list">' + trips.map(function(t){
    var nd = nightsDays(t);
    var active = t.id === ST.activeTripId;
    return '<div class="sheet-trip' + (active ? ' active' : '') + '" data-act="trip-switch" data-id="' + esc(t.id) + '" role="button" tabindex="0">' +
      '<span class="st-ico" aria-hidden="true">' + (active ? '📍' : '🧳') + '</span>' +
      '<span class="st-tx"><b>' + esc(t.name) + '</b><small>' + esc([t.destination, t.country].filter(Boolean).join(', ') || '여행지 미정') + ' · ' + (t.startDate ? fmtDateShort(t.startDate) + (t.endDate ? '~' + fmtDateShort(t.endDate) : '') + ' · ' : '') + nd.nights + '박 ' + nd.days + '일 · ' + t.people + '명' + (active ? ' · 현재' : '') + '</small></span>' +
      '<span class="st-act">' +
        '<button class="iconbtn" type="button" title="공유" aria-label="공유" data-act="trip-share" data-id="' + esc(t.id) + '">📤</button>' +
        '<button class="iconbtn" type="button" title="수정" aria-label="수정" data-act="trip-edit" data-id="' + esc(t.id) + '">✏️</button>' +
        '<button class="iconbtn" type="button" title="복제" aria-label="복제" data-act="trip-dup" data-id="' + esc(t.id) + '">⧉</button>' +
        '<button class="iconbtn del" type="button" title="삭제" aria-label="삭제" data-act="trip-del" data-id="' + esc(t.id) + '">🗑</button>' +
      '</span></div>';
  }).join('') + '</div>' +
  '<div class="row wrap" style="margin-top:12px">' +
    '<button class="btn primary" type="button" data-act="trip-new">＋ 새 여행 만들기</button>' +
    (trips.length < 3 ? '<button class="btn ghost" type="button" data-act="trip-sample">🧳 샘플 여행 불러오기</button>' : '') +
  '</div>' +
  '<p class="about" style="margin-top:10px">여행은 여러 개를 만들어 전환할 수 있어요. 여행 정보·일정·비용·준비물은 이 브라우저에 저장되고, 설정에서 GitHub 토큰을 연결하면 비공개 저장소로 안전하게 동기화됩니다.</p>';
  return modalShell({ emo:'🧳', title:'내 여행', sub:'여행 전환 · 수정 · 복제 · 삭제', body:body });
}

/* ------------------------------ 여행 정보 폼 ------------------------------ */
function openTripForm(opt){
  opt = opt || {};
  var mode = opt.mode || 'new';
  var src = opt.trip || null;
  var draft, initial = null;
  if(mode === 'edit' && src){
    draft = JSON.parse(JSON.stringify(src));
  } else if(mode === 'dup' && src){
    draft = JSON.parse(JSON.stringify(src));
    draft.id = uid('trip'); draft.name = src.name + ' (복제)'; draft.createdAt = now(); draft.updatedAt = now();
    draft.items = draft.items || []; draft.files = draft.files || [];
    draft.files = []; /* 파일 원본은 기기에만 있으므로 복제 목록은 비움 */
  } else {
    var t0 = todayISO(), t2 = addDaysISO(t0, 2);
    draft = {
      id: uid('trip'), name:'', destination:'', country:'', people:2, startDate: t0, endDate: t2,
      currency:'JPY', rate: RATES.JPY, style: UI.recStyles.slice(), customStyle:'', memo:'',
      items:[], costs: defaultCosts(), checklist: defaultChecklist(), files:[], createdAt: now(), updatedAt: now()
    };
    /* 처음 채워진 기본값 — 사용자가 직접 바꾼 칸만 '입력한 값'으로 구분하기 위해 기억 */
    initial = { name:'', destination:'', country:'', people:2, startDate: t0, endDate: t2, currency:'JPY', rate: RATES.JPY };
  }
  MODAL = { kind:'tripForm', data:{ mode: mode, draft: draft, initial: initial, import: mode === 'new' ? { state:'idle', pasted:'', fileSeq:0 } : null } };
  document.body.classList.add('has-modal');
  renderModal();
  document.body.style.overflow = 'hidden';
}
function wireTripFormDates(){
  var s = $('#tfStart'), e = $('#tfEnd'), c = $('#tfCur'), r = $('#tfRate');
  if(s) s.addEventListener('change', function(){
    if(e && (!e.value || e.value < s.value)){ if(s.value){ e.value = addDaysISO(s.value, 2); } }
    updateTripNights();
  });
  if(e) e.addEventListener('change', function(){
    if(s && s.value && e.value && e.value < s.value){ e.value = s.value; }
    updateTripNights();
  });
  if(c) c.addEventListener('change', function(){
    if(r && c.value !== 'KRW' && RATES[c.value]) r.value = RATES[c.value];
    if(c.value === 'KRW' && r) r.value = 1;
  });
}
function updateTripNights(){
  var s = $('#tfStart') ? $('#tfStart').value : '', e = $('#tfEnd') ? $('#tfEnd').value : '', out = $('#tfNights');
  if(!out) return;
  var a = parseISO(s), b = parseISO(e);
  if(a && b && b >= a){ var n = Math.round((b - a) / 86400000); out.textContent = n + '박 ' + (n + 1) + '일'; }
  else out.textContent = '날짜를 선택하면 자동 계산';
}
function syncTripFormDom(){
  if(!MODAL || MODAL.kind !== 'tripForm') return;
  var d = MODAL.data.draft, g = function(id){ var el = $('#' + id); return el ? el.value : ''; };
  d.name = g('tfName').trim(); d.destination = g('tfDest').trim(); d.country = g('tfCountry').trim();
  d.people = clamp(Math.round(num(g('tfPeople')) || 1), 1, 99);
  d.startDate = g('tfStart'); d.endDate = g('tfEnd');
  d.currency = CURRENCIES.indexOf(g('tfCur')) >= 0 ? g('tfCur') : 'KRW';
  d.rate = num(g('tfRate')) > 0 ? num(g('tfRate')) : (RATES[d.currency] || 1);
  d.customStyle = g('tfStyle').trim(); d.memo = g('tfMemo').trim();
}
function modalTripForm(){
  var m = MODAL.data, d = m.draft;
  var isEdit = m.mode === 'edit', isDup = m.mode === 'dup';
  var a = parseISO(d.startDate), b = parseISO(d.endDate);
  var ndTxt = (a && b && b >= a) ? (Math.round((b - a) / 86400000) + '박 ' + (Math.round((b - a) / 86400000) + 1) + '일') : '날짜를 선택하면 자동 계산';
  var body =
    '<div class="form-grid">' +
      '<label class="fld full"><span class="lbl">✏️ 여행명</span><input type="text" class="text-in" id="tfName" value="' + esc(d.name) + '" placeholder="예: 이시가키 힐링 2박 3일" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">📍 여행지 (도시)</span><input type="text" class="text-in" id="tfDest" value="' + esc(d.destination) + '" placeholder="예: 이시가키" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">🌏 국가</span><input type="text" class="text-in" id="tfCountry" value="' + esc(d.country) + '" placeholder="예: 일본" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">👥 여행 인원</span><div class="input-group"><input type="number" id="tfPeople" min="1" max="99" value="' + (d.people || 1) + '" inputmode="numeric"><span class="suffix">명</span></div></label>' +
      '<label class="fld"><span class="lbl">💱 기준 통화</span><select class="select-in" id="tfCur">' + CURRENCIES.map(function(c){ return '<option value="' + c + '"' + (c === d.currency ? ' selected' : '') + '>' + c + ' · ' + esc(CUR_NAME[c] || '') + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld"><span class="lbl">📅 출발일</span><input type="date" class="text-in" id="tfStart" value="' + esc(d.startDate) + '"></label>' +
      '<label class="fld"><span class="lbl">📅 종료일</span><input type="date" class="text-in" id="tfEnd" value="' + esc(d.endDate) + '"></label>' +
      '<div class="fld full"><span class="lbl">🕒 기간 <span class="badge green" id="tfNights">' + esc(ndTxt) + '</span></span></div>' +
      '<label class="fld"><span class="lbl">💵 환율 (1 ' + esc(d.currency) + ' = ? 원)</span><div class="input-group"><input type="number" id="tfRate" min="0" step="0.01" value="' + esc(d.rate) + '"><span class="suffix">원</span></div><div class="hint">기준 통화를 바꾸면 참고 환율이 자동으로 채워집니다. 언제든 수정하세요.</div></label>' +
      '<label class="fld"><span class="lbl">🎨 여행 스타일 (직접 입력)</span><input type="text" class="text-in" id="tfStyle" value="' + esc(d.customStyle) + '" placeholder="예: 아이와 가기 좋은 실내 위주" autocomplete="off"></label>' +
      '<label class="fld full"><span class="lbl">📝 메모</span><textarea class="area-in" id="tfMemo" rows="2" placeholder="여행 목적·동행·기념일 등">' + esc(d.memo) + '</textarea></label>' +
    '</div>' +
    (m.mode === 'new' ? tfImportCardHtml(m.import || {}) : '') +
    (m.mode === 'new' ? '<div class="tiny muted" style="margin-top:10px">새 여행에는 <b>필수 비용 8종</b>(항공권·로밍·준비물품·보험·숙박·교통패스·공항이동·예비비)과 <b>기본 준비물 체크리스트 30개</b>가 자동으로 채워집니다. 모두 수정·삭제할 수 있어요. 기본 정보를 비워 두고 <b>여행 만들기</b>만 눌러도 <b>새 여행</b>으로 만들어 나중에 보완할 수 있습니다.</div>' : '') +
    (isDup ? '<div class="tiny muted" style="margin-top:10px">일정·비용·준비물이 복제됩니다. 업로드한 파일 원본은 복제되지 않습니다.</div>' : '');
  var foot =
    (isEdit ? '<button class="btn danger" type="button" data-act="trip-del-modal">🗑 삭제</button>' : '') +
    '<span class="left-note"></span>' +
    '<button class="btn ghost" type="button" data-act="modal-close">취소</button>' +
    '<button class="btn primary" type="button" data-act="trip-save">' + (isEdit ? '저장' : isDup ? '복제 만들기' : '여행 만들기') + '</button>';
  return modalShell({ emo: isEdit ? '✏️' : isDup ? '⧉' : '🧳', title: isEdit ? '여행 정보 수정' : isDup ? '여행 복제' : '새 여행 만들기', sub: isEdit ? '여행명·장소·인원·기간을 입력하면 N박 M일이 자동 계산됩니다' : (isDup ? '복제된 일정·비용·준비물을 고칠 수 있어요' : '모두 비워 두고 만들어도 되고, 타 AI 일정표를 올려 한 번에 만들 수도 있어요'), body:body, foot:foot });
}
/* 타 AI 일정표로 바로 만들기 — 새 여행 만들기 모달 하단 카드 */
function tfImportFileInfoHtml(imp){
  if(!imp || !imp.state || imp.state === 'idle') return '';
  if(imp.state === 'parsing'){
    return '<div class="tf-imp-row"><span class="spinner"></span><span class="grow"><b>' + esc(imp.name || '파일') + '</b> <span class="muted">· ' + esc(imp.msg || '읽는 중…') + '</span></span></div>';
  }
  if(imp.state === 'ready'){
    var badge = imp.textLen > 0 ? '<span class="badge green">텍스트 ' + NF(imp.textLen) + '자 추출</span>'
      : (imp.kind === 'hwp' ? '<span class="badge amber">구형 HWP · 보관만</span>' : '<span class="badge gray">텍스트 없음</span>');
    return '<div class="tf-imp-row ok"><span aria-hidden="true">✅</span><span class="grow"><b>' + esc(imp.name) + '</b> <span class="muted">· ' + esc(KIND_LABEL[imp.kind] || '파일') + ' · ' + fmtSize(imp.size) + '</span><br>' + badge +
      (imp.note ? ' <span class="tiny" style="color:#9a4a0e">' + esc(imp.note) + '</span>' : '') + '</span>' +
      '<button class="btn ghost xs" type="button" data-act="trip-import-clear" aria-label="올린 파일 빼기">✕ 빼기</button></div>';
  }
  if(imp.state === 'err'){
    return '<div class="tf-imp-row err"><span aria-hidden="true">⚠️</span><span class="grow">' + esc((imp.name ? imp.name + ' · ' : '') + (imp.msg || '파일을 읽지 못했습니다.')) + '</span>' +
      '<button class="btn ghost xs" type="button" data-act="trip-import-clear" aria-label="실패한 파일 빼기">✕ 빼기</button></div>';
  }
  return '';
}
function tfImportStatusHtml(imp){
  if(!imp) return '';
  if(imp.busy) return '<div class="ai-status info"><span class="spinner"></span><span>' + esc(imp.busyMsg || 'AI가 일정을 정리하고 있어요…') + '</span></div>';
  if(imp.status && imp.status.html) return '<div class="ai-status ' + esc(imp.status.cls || 'info') + '">' + imp.status.html + '</div>';
  return '';
}
function tfImportCardHtml(imp){
  imp = imp || { state:'idle', pasted:'' };
  return '<div class="card pad-sm tf-import" id="tfImportBox">' +
    '<div class="sec-head" style="margin-bottom:4px"><h3 style="font-size:14px">📎 타 AI 일정표로 바로 만들기 <span class="badge gray" style="font-weight:700">선택</span></h3></div>' +
    '<p class="tiny muted" style="margin-bottom:8px">ChatGPT·Claude 등 다른 AI에서 받은 여행 일정표 파일이나 글을 올리면, 위 기본 정보를 비워 두어도 AI가 읽어 새 여행을 바로 만들어 줍니다. 만든 뒤에도 언제든 수정·보완할 수 있어요.</p>' +
    '<div class="tf-drop" id="tfImportDrop" role="button" tabindex="0" aria-label="일정표 파일 올리기">' +
      '<span class="dz-emo" aria-hidden="true">📤</span>' +
      '<b>일정표 파일 올리기</b>' +
      '<p>끌어다 놓거나 눌러서 선택 · 이미지는 글자 인식(OCR)</p>' +
      '<div class="dz-types"><span>📕 PDF</span><span>📄 DOCX</span><span>📝 HWPX</span><span>📊 XLSX·CSV</span><span>📄 TXT·MD</span><span>🖼️ 이미지</span></div>' +
    '</div>' +
    '<input type="file" id="tfImportInput" class="hidden" accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.xlsx,.xls,.csv,.txt,.md,.markdown,.docx,.hwpx,.hwp,.pdf,image/*">' +
    '<div id="tfImportFileInfo" class="tf-imp-info">' + tfImportFileInfoHtml(imp) + '</div>' +
    '<label class="fld" style="display:block;margin-top:10px"><span class="lbl">📋 또는 일정 글 붙여넣기</span>' +
      '<textarea class="area-in" id="tfImportText" rows="4" placeholder="ChatGPT·Claude 등에서 복사한 여행 일정표 글을 그대로 붙여넣으세요">' + esc(imp.pasted || '') + '</textarea></label>' +
    '<div id="tfImportStatus">' + tfImportStatusHtml(imp) + '</div>' +
    (typeof autoPhotoToggleHtml === 'function' ? autoPhotoToggleHtml('tfAutoPhoto', autoPhotoSetting()) : '') +
    '<button class="btn sky block" type="button" id="tfImportBtn" data-act="trip-import-ai"' + (imp.busy ? ' disabled' : '') + '>' + (imp.busy ? '<span class="spinner"></span> ' + esc(imp.busyMsg || 'AI가 일정을 정리하고 있어요…') : '✨ 올린 일정으로 바로 새 여행 만들기') + '</button>' +
    '<div class="tiny muted" style="margin-top:6px">위 여행명·여행지·날짜·인원을 직접 적었다면 그 값을 우선 반영하고, 비워 둔 칸은 올린 일정에서 자동으로 채웁니다. AI 키가 없으면 일단 초안 새 여행을 만들고 올린 자료를 자료함에 보관해 둡니다.</div>' +
  '</div>';
}
function saveTripForm(){
  syncTripFormDom();
  if(!MODAL) return;
  var m = MODAL.data, d = m.draft;
  if(d.endDate && d.startDate && d.endDate < d.startDate){ toast('종료일은 출발일보다 빠를 수 없습니다.', 'warn'); return; }
  var autoNamed = false;
  if(!d.name){
    var destNm = String(d.destination || '').trim();
    var spanN = (d.startDate && d.endDate && d.endDate >= d.startDate) ? Math.round((parseISO(d.endDate) - parseISO(d.startDate)) / 86400000) : 0;
    if(destNm) d.name = destNm + (spanN > 0 ? ' ' + spanN + '박 ' + (spanN + 1) + '일' : ' 여행');
    else d.name = '새 여행';
    autoNamed = true;
  }
  if(m.mode !== 'edit' && m.import){ var taImp = $('#tfImportText'); if(taImp) m.import.pasted = taImp.value; }
  if(m.mode === 'edit'){
    var idx = ST.trips.findIndex(function(t){ return t.id === d.id; });
    if(idx >= 0){
      var prev = ST.trips[idx];
      d.items = prev.items; d.checklist = prev.checklist; d.files = prev.files;
      d.costs = prev.costs; d.createdAt = prev.createdAt;
      d.updatedAt = now();
      ST.trips[idx] = normTrip(d);
    }
    toast('여행 정보를 저장했습니다.', 'ok');
  } else {
    var t = normTrip(d);
    if(!t.costs.length) t.costs = defaultCosts();
    if(!t.checklist.length) t.checklist = defaultChecklist();
    t.createdAt = now(); t.updatedAt = now();
    ST.trips.push(t);
    ST.activeTripId = t.id;
    toast(m.mode === 'dup' ? '여행을 복제했습니다.' : (autoNamed ? '기본 이름 "' + d.name + '"으로 새 여행을 만들었습니다. ✏️ 여행 정보에서 언제든 바꿀 수 있어요. 필수 비용과 기본 준비물도 준비됐어요.' : '새 여행을 만들었습니다. 필수 비용과 기본 준비물이 준비됐어요.'), 'ok');
  }
  ST.updatedAt = now();
  saveLocal(); schedulePush();
  if(MODAL && MODAL.data) MODAL.data.prev = null;
  closeModal();
  if(UI.view === 'home' || !getTrip()) { /* stay */ }
  renderAll();
  if(m.mode !== 'edit' && UI.view === 'home'){ /* already home */ }
}

/* ------------------------------ 일정 폼 ------------------------------ */
function emptyItem(day, cat){
  var trip = getTrip();
  return { id: uid('it'), day: day || 1, time:'', cat: cat || '관광', title:'', place:'', transport:'도보', transportNote:'', cost:0, cur: trip ? trip.currency : 'KRW', memo:'', menu:[], photos:[] };
}
function openItemForm(it, opt){
  opt = opt || {};
  var trip = getTrip(); if(!trip){ toast('먼저 여행을 만들어 주세요.', 'warn'); return; }
  var draft;
  if(it){
    draft = JSON.parse(JSON.stringify(it));
    draft.menu = (draft.menu || []).map(function(m){ return Object.assign({}, m); });
    draft.photos = (draft.photos || []).map(function(p){ return Object.assign({}, p); });
  } else {
    draft = emptyItem(opt.day || 1, opt.cat || '관광');
  }
  MODAL = { kind:'itemForm', data:{ draft: draft, isNew: !it, focusMenu: !!opt.focusMenu, originalPhotoIds: (it && it.photos ? it.photos : []).map(function(p){ return p.id; }), newPhotoIds: [], photoBusy: false } };
  document.body.classList.add('has-modal');
  renderModal();
  document.body.style.overflow = 'hidden';
}
function syncItemDraftDom(){
  if(!MODAL || MODAL.kind !== 'itemForm') return;
  var d = MODAL.data.draft, g = function(id){ var el = $('#' + id); return el ? el.value : ''; };
  d.day = Math.max(1, Math.round(num(g('ifDay')) || 1));
  d.time = g('ifTime');
  d.title = g('ifTitle').trim(); d.place = g('ifPlace').trim();
  d.transport = g('ifTransport'); d.transportNote = g('ifTransportNote').trim();
  d.cost = Math.max(0, num(g('ifCost'))); d.cur = CURRENCIES.indexOf(g('ifCur')) >= 0 ? g('ifCur') : d.cur;
  d.memo = g('ifMemo').trim();
  var rows = $$('#menuEditList .menu-edit-row');
  if(rows.length){
    d.menu = rows.map(function(row){
      var name = $('.me-name', row).value.trim(), price = Math.max(0, num($('.me-price', row).value)), qty = Math.max(1, Math.round(num($('.me-qty', row).value) || 1)), note = $('.me-note', row) ? $('.me-note', row).value.trim() : '';
      var id = row.getAttribute('data-mid') || uid('mn');
      return name || price ? { id:id, name: name || '메뉴', price:price, qty:qty, note:note } : null;
    }).filter(Boolean);
  }
}
function modalItemForm(){
  var d = MODAL.data.draft;
  var trip = getTrip();
  var days = Math.max(tripDayCount(trip), d.day, 7);
  var isFood = d.cat === '식당' || d.cat === '카페' || (d.menu && d.menu.length > 0);
  var body =
    '<div class="form-grid">' +
      '<label class="fld"><span class="lbl">📅 일차</span><select class="select-in" id="ifDay">' + (function(){ var o = ''; for(var i = 1; i <= days; i++){ var iso = dateOfDay(trip, i); o += '<option value="' + i + '"' + (i === d.day ? ' selected' : '') + '>' + i + '일차' + (iso ? ' · ' + fmtDateShort(iso) : '') + '</option>'; } return o; })() + '</select></label>' +
      '<label class="fld"><span class="lbl">🕒 시간</span><input type="time" class="text-in" id="ifTime" value="' + esc(d.time) + '"></label>' +
      '<div class="fld full"><span class="lbl">🏷️ 카테고리</span><div class="cat-pick">' + CATS.map(function(c){
        return '<button type="button" class="' + (d.cat === c ? 'active' : '') + '" data-act="item-cat" data-cat="' + c + '">' + CAT_ICON[c] + ' ' + c + '</button>';
      }).join('') + '</div></div>' +
      '<label class="fld full"><span class="lbl">📌 장소명 (일정 제목)</span><input type="text" class="text-in" id="ifTitle" value="' + esc(d.title) + '" placeholder="예: 가비라만 전망대" autocomplete="off"></label>' +
      '<label class="fld full"><span class="lbl">📍 주소·상호 (지도 검색용)</span><input type="text" class="text-in" id="ifPlace" value="' + esc(d.place) + '" placeholder="예: 가비라만 전망대(川平湾) · 비워 두면 장소명으로 검색" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">🚕 이동수단</span><select class="select-in" id="ifTransport">' + TRANSPORTS.map(function(t){ return '<option value="' + esc(t) + '"' + (t === d.transport ? ' selected' : '') + '>' + (TRANSPORT_ICON[t] || '') + ' ' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld"><span class="lbl">🧭 이동 시간·경로 메모</span><input type="text" class="text-in" id="ifTransportNote" value="' + esc(d.transportNote) + '" placeholder="예: 시내에서 25분 · 주차 무료" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">💳 비용</span><div class="input-group"><input type="text" inputmode="numeric" id="ifCost" value="' + (d.cost ? NF(d.cost) : '') + '" placeholder="0"><select class="select-in" id="ifCur" style="border:0;border-left:1px solid var(--line-2);border-radius:0;width:96px;padding:8px 24px 8px 10px">' + CURRENCIES.map(function(c){ return '<option value="' + c + '"' + (c === (d.cur || trip.currency) ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div><div class="hint">여행 기준 통화(' + esc(trip.currency) + ')로 자동 환산됩니다. 무료면 비워 두세요.</div></label>' +
      '<label class="fld"><span class="lbl">📝 메모</span><textarea class="area-in" id="ifMemo" rows="2" placeholder="예약 시간·팁·준비물">' + esc(d.memo) + '</textarea></label>' +
    '</div>' +
    (isFood ?
      '<div class="menu-edit" style="margin-top:12px"><div class="row" style="margin-bottom:8px"><b style="font-size:13.5px">🍽️ 메뉴 목록</b><span class="tiny muted">메뉴명·가격·수량·메모를 여러 개 등록할 수 있어요</span></div>' +
        '<div id="menuEditList">' + (d.menu.length ? d.menu.map(menuEditRowHtml).join('') : '<div class="menu-edit-empty">아직 등록한 메뉴가 없습니다. 아래 버튼으로 추가하세요.</div>') + '</div>' +
        '<button type="button" class="btn soft sm" data-act="item-menu-add">＋ 메뉴 추가</button></div>'
      : '<div class="tiny muted" style="margin-top:10px">💡 <b>식당·카페</b> 카테고리를 고르면 메뉴 목록을 등록할 수 있습니다.</div>') +
    itemPhotoEditorHtml(d) +
    (MODAL.data.focusMenu && isFood ? '' : '');
  var foot = '<button class="btn ghost" type="button" data-act="modal-close">취소</button>' +
    '<button class="btn primary" type="button" data-act="item-save">' + (MODAL.data.isNew ? '일정 추가' : '저장') + '</button>';
  return modalShell({ emo: CAT_ICON[d.cat] || '📍', title: MODAL.data.isNew ? '일정 추가' : '일정 수정', sub:'시간·장소·이동수단·비용을 입력하세요', body:body, foot:foot });
}
function itemPhotoEditorHtml(d){
  var photos = d.photos || [];
  var busy = !!(MODAL && MODAL.data && MODAL.data.photoBusy);
  var autoBusy = !!(MODAL && MODAL.data && MODAL.data.photoAutoBusy);
  var query = (typeof placePhotoQuery === 'function') ? placePhotoQuery(d) : '';
  var grid = photos.length ? photos.map(function(p){
    var nm = p.name || '일정 사진';
    return '<div class="ip-cell">' +
      '<img data-photo-id="' + esc(p.id) + '" alt="' + esc(nm) + '">' +
      '<span class="ph-fallback" aria-hidden="true">🖼️</span>' +
      '<button type="button" class="ip-del" data-act="item-photo-del" data-id="' + esc(p.id) + '" aria-label="' + esc(nm) + ' 삭제" title="사진 삭제">✕ 삭제</button>' +
    '</div>';
  }).join('') : '<div class="ip-empty">아직 첨부한 사진이 없어요. 가고 싶은 곳이나 다녀온 곳 사진을 여러 장 올려 보세요.</div>';
  return '<div class="photo-edit" id="ifPhotoBox">' +
    '<div class="row wrap photo-edit-head"><b style="font-size:13.5px">📷 사진 첨부</b>' +
      (photos.length ? '<span class="badge gray">' + photos.length + '장</span>' : '') +
      '<span class="tiny muted">긴 변 1000px · JPEG 78% 자동 압축 · 여러 장 선택 가능</span></div>' +
    '<div class="item-photo-grid" id="ifPhotoGrid">' + grid + '</div>' +
    '<input type="file" id="ifPhotoInput" class="hidden" accept="image/*" multiple>' +
    '<div class="row wrap photo-edit-actions">' +
      '<button type="button" class="btn soft sm" id="ifPhotoAddBtn" data-act="item-photo-add"' + (busy ? ' disabled' : '') + '>' +
        (busy ? '<span class="spinner"></span> 사진 압축 중…' : '＋ 사진 추가') + '</button>' +
      '<button type="button" class="btn ghost sm" id="ifPhotoAutoBtn" data-act="item-photo-auto"' + ((busy || autoBusy) ? ' disabled' : '') + ' title="위키백과·위키미디어에서 이 장소 사진을 찾아 첨부">' +
        (autoBusy ? '<span class="spinner"></span> 사진 찾는 중…' : '🔍 사진 자동 찾기') + '</button>' +
    '</div>' +
    '<div class="hint" id="ifPhotoQueryHint">🔎 사진 검색어: <b>' + esc(query || '(장소명을 입력하면 자동 검색)') + '</b> · 누를 때마다 다른 후보로 바뀝니다. 식당·카페도 직접 시도할 수 있어요.</div>' +
  '</div>';
}
async function handleItemPhotoFiles(fileList){
  if(!MODAL || MODAL.kind !== 'itemForm') return;
  var files = Array.prototype.slice.call(fileList || []).filter(function(f){
    return f && ((/^image\//i.test(f.type || '')) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name || ''));
  });
  if(!files.length){ toast('이미지 파일만 첨부할 수 있습니다.', 'warn'); return; }
  syncItemDraftDom();
  var data = MODAL.data;
  data.photoBusy = true;
  renderModal();
  var added = 0, failed = 0;
  for(var i = 0; i < files.length; i++){
    var file = files[i];
    try{
      if(file.size > 30 * 1024 * 1024) throw new Error('사진이 30MB를 넘습니다.');
      var img = await loadImageFromBlob(file);
      var blob = await canvasJpeg(img, 1000, 0.78);
      var pid = uid('ph');
      var meta = { id: pid, name: file.name || '사진', addedAt: now() };
      await idbPut({ id: pid, photoId: pid, name: meta.name, mime: 'image/jpeg', original: blob, preview: blob, addedAt: meta.addedAt });
      if(typeof rememberPhotoBlob === 'function') rememberPhotoBlob(pid, blob);
      if(!MODAL || MODAL.kind !== 'itemForm' || MODAL.data !== data){
        if(typeof deletePhotoEverywhere === 'function') deletePhotoEverywhere(pid);
        return;
      }
      data.draft.photos = data.draft.photos || [];
      data.draft.photos.push(meta);
      data.newPhotoIds.push(pid);
      added++;
      if(typeof queuePhotoRemoteUpload === 'function' && ghToken()) queuePhotoRemoteUpload(pid, blob);
    }catch(e){
      failed++;
      try{ console.warn('item photo attach failed', file && file.name, e); }catch(e2){}
    }
  }
  if(!MODAL || MODAL.kind !== 'itemForm' || MODAL.data !== data) return;
  syncItemDraftDom();
  data.photoBusy = false;
  renderModal();
  if(added) toast(added + '장의 사진을 첨부했습니다.' + (failed ? ' (' + failed + '장 실패)' : ''), 'ok');
  else if(failed) toast('사진을 첨부하지 못했습니다. 이미지 파일인지 확인해 주세요.', 'err');
}
function menuEditRowHtml(m, i){
  var trip = getTrip();
  return '<div class="menu-edit-row" data-mid="' + esc(m.id || uid('mn')) + '">' +
    '<input type="text" class="me-name" value="' + esc(m.name || '') + '" placeholder="메뉴명" aria-label="메뉴명">' +
    '<input type="text" inputmode="numeric" class="me-price" value="' + (m.price ? NF(m.price) : '') + '" placeholder="' + esc((trip && trip.currency) || 'KRW') + ' 가격" aria-label="가격">' +
    '<input type="number" class="me-qty" min="1" value="' + (m.qty || 1) + '" inputmode="numeric" placeholder="수량" aria-label="수량">' +
    '<button type="button" class="iconbtn del" data-act="item-menu-del" title="메뉴 삭제" aria-label="메뉴 삭제">✕</button>' +
    '<input type="text" class="me-note note" value="' + esc(m.note || '') + '" placeholder="추천 메모 (예: 인기 메뉴·맛·양)" aria-label="메모">' +
  '</div>';
}
function rerenderItemModal(){ renderModal(); }
function saveItemForm(){
  if(!MODAL) return;
  if(MODAL.data && MODAL.data.photoBusy){ toast('사진을 압축하는 중입니다. 잠시 후 저장해 주세요.', 'warn'); return; }
  syncItemDraftDom();
  var d = MODAL.data.draft;
  if(!d.title && !d.place){ toast('장소명을 입력해 주세요.', 'warn'); var el = $('#ifTitle'); if(el) el.focus(); return; }
  var trip = getTrip(); if(!trip) return;
  var it = normItem(d);
  var keep = {}; (it.photos || []).forEach(function(p){ keep[p.id] = 1; });
  var removed = (MODAL.data.originalPhotoIds || []).filter(function(id){ return !keep[id]; });
  MODAL.data.newPhotoIds = []; /* 저장된 새 사진은 닫기 정리 대상에서 제외 */
  if(MODAL.data.isNew){
    insertItemOrdered(trip, it);
    toast('일정을 추가했습니다.', 'ok');
  } else {
    var idx = trip.items.findIndex(function(x){ return x.id === it.id; });
    if(idx >= 0) trip.items[idx] = it; else insertItemOrdered(trip, it);
    toast('일정을 저장했습니다.', 'ok');
  }
  touchTrip(trip);
  closeModal();
  renderAll();
  removed.forEach(function(id){ if(typeof deletePhotoEverywhere === 'function') deletePhotoEverywhere(id); });
}
function insertItemOrdered(trip, item){
  var arr = trip.items, insertAt = -1, lastEarlier = -1;
  var t = item.time || '99:99';
  for(var i = 0; i < arr.length; i++){
    if(arr[i].day < item.day) lastEarlier = i;
    if(arr[i].day === item.day && insertAt < 0 && String(arr[i].time || '99:99') > t) insertAt = i;
  }
  if(insertAt < 0){
    /* 마지막 항목이 이 일차거나 그 이전 일차면 그 바로 뒤 */
    insertAt = lastEarlier + 1;
    for(var j = 0; j < arr.length; j++){ if(arr[j].day === item.day) insertAt = Math.max(insertAt, j + 1); }
  }
  arr.splice(insertAt, 0, item);
}

/* ------------------------------ 비용 폼 ------------------------------ */
function openCostForm(cost){
  var trip = getTrip(); if(!trip) return;
  var draft = cost ? JSON.parse(JSON.stringify(cost)) : { id: uid('cost'), key:'', icon:'💳', label:'', group:'기타', hint:'', amount:0, included:true, status:'예정', memo:'' };
  MODAL = { kind:'costForm', data:{ draft: draft, isNew: !cost } };
  document.body.classList.add('has-modal');
  renderModal(); document.body.style.overflow = 'hidden';
}
function modalCostForm(){
  var d = MODAL.data.draft;
  var body = '<div class="form-grid">' +
    '<label class="fld"><span class="lbl">🏷️ 항목 이름</span><input type="text" class="text-in" id="cfLabel" value="' + esc(d.label) + '" placeholder="예: 공항 라운지, 환전 수수료" autocomplete="off"></label>' +
    '<label class="fld"><span class="lbl">😀 아이콘</span><input type="text" class="text-in" id="cfIcon" value="' + esc(d.icon || '💳') + '" maxlength="4" placeholder="💳"></label>' +
    '<label class="fld"><span class="lbl">📂 분류</span><select class="select-in" id="cfGroup">' + COST_GROUPS.map(function(g){ return '<option value="' + esc(g) + '"' + (g === d.group ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select></label>' +
    '<label class="fld"><span class="lbl">💵 금액 (원)</span><div class="input-group"><span class="prefix">₩</span><input type="text" inputmode="numeric" id="cfAmount" value="' + (d.amount ? NF(d.amount) : '') + '" placeholder="0"></div></label>' +
    '<label class="fld"><span class="lbl">📝 메모</span><input type="text" class="text-in" id="cfMemo" value="' + esc(d.memo) + '" placeholder="결제처·예약번호·참고" autocomplete="off"></label>' +
    '<label class="fld"><span class="lbl">💡 안내 문구 (선택)</span><input type="text" class="text-in" id="cfHint" value="' + esc(d.hint) + '" placeholder="예: 1인 2만 원 × 4명" autocomplete="off"></label>' +
    '<label class="fld full"><span class="lbl">상태</span><select class="select-in" id="cfStatus"><option value="예정"' + (d.status !== '결제완료' ? ' selected' : '') + '>○ 예정</option><option value="결제완료"' + (d.status === '결제완료' ? ' selected' : '') + '>✓ 결제완료</option></select></label>' +
  '</div>';
  var foot = '<button class="btn ghost" type="button" data-act="modal-close">취소</button><button class="btn primary" type="button" data-act="cost-save">' + (MODAL.data.isNew ? '항목 추가' : '저장') + '</button>';
  return modalShell({ emo:'💰', title: MODAL.data.isNew ? '비용 항목 추가' : '비용 항목 수정', sub:'필수 비용 항목을 자유롭게 추가·수정할 수 있어요', body:body, foot:foot });
}
function saveCostForm(){
  if(!MODAL) return;
  var d = MODAL.data.draft, g = function(id){ var el = $('#' + id); return el ? el.value : ''; };
  d.label = g('cfLabel').trim(); d.icon = g('cfIcon').trim() || '💳'; d.group = g('cfGroup') || '기타';
  d.amount = Math.max(0, Math.round(num(g('cfAmount')))); d.memo = g('cfMemo').trim(); d.hint = g('cfHint').trim(); d.status = g('cfStatus') === '결제완료' ? '결제완료' : '예정';
  if(!d.label){ toast('항목 이름을 입력해 주세요.', 'warn'); var el = $('#cfLabel'); if(el) el.focus(); return; }
  var trip = getTrip(); if(!trip) return;
  if(MODAL.data.isNew){ d.id = uid('cost'); d.included = true; trip.costs.push(normCost(d)); toast('비용 항목을 추가했습니다.', 'ok'); }
  else { var idx = trip.costs.findIndex(function(c){ return c.id === d.id; }); if(idx >= 0) trip.costs[idx] = normCost(d); toast('비용 항목을 저장했습니다.', 'ok'); }
  touchTrip(trip); closeModal(); renderAll();
}

/* ------------------------------ 준비물 폼 ------------------------------ */
function openCheckForm(ck, cat){
  var d = ck ? JSON.parse(JSON.stringify(ck)) : { id: uid('ck'), cat: cat || '여권·서류', text:'', done:false };
  MODAL = { kind:'checkForm', data:{ draft:d, isNew: !ck } };
  document.body.classList.add('has-modal');
  renderModal(); document.body.style.overflow = 'hidden';
}
function modalCheckForm(){
  var d = MODAL.data.draft;
  var body = '<div class="form-grid">' +
    '<label class="fld full"><span class="lbl">📂 분류</span><select class="select-in" id="kfCat">' + CHECK_CATS.map(function(c){ return '<option value="' + esc(c) + '"' + (c === d.cat ? ' selected' : '') + '>' + CHECK_CAT_ICON[c] + ' ' + esc(c) + '</option>'; }).join('') + '</select></label>' +
    '<label class="fld full"><span class="lbl">✅ 준비물</span><input type="text" class="text-in" id="kfText" value="' + esc(d.text) + '" placeholder="예: 돼지코 변환 플러그" autocomplete="off"></label>' +
    '<label class="row small full" style="gap:8px"><input type="checkbox" id="kfDone" style="accent-color:#10b981;width:18px;height:18px"' + (d.done ? ' checked' : '') + '> 이미 준비 완료</label>' +
  '</div>';
  var foot = '<button class="btn ghost" type="button" data-act="modal-close">취소</button><button class="btn primary" type="button" data-act="check-save">' + (MODAL.data.isNew ? '추가' : '저장') + '</button>';
  return modalShell({ emo:'✅', title: MODAL.data.isNew ? '준비물 추가' : '준비물 수정', sub:'카테고리별로 정리해 두면 여행 전 챙기기 쉬워요', body:body, foot:foot });
}
function saveCheckForm(){
  if(!MODAL) return;
  var d = MODAL.data.draft;
  d.cat = $('#kfCat').value; d.text = $('#kfText').value.trim(); d.done = $('#kfDone').checked;
  if(!d.text){ toast('준비물 내용을 입력해 주세요.', 'warn'); $('#kfText').focus(); return; }
  var trip = getTrip(); if(!trip) return;
  if(MODAL.data.isNew){ trip.checklist.push(normCheck(d)); toast('준비물을 추가했습니다.', 'ok'); }
  else { var idx = trip.checklist.findIndex(function(c){ return c.id === d.id; }); if(idx >= 0) trip.checklist[idx] = normCheck(d); toast('준비물을 저장했습니다.', 'ok'); }
  touchTrip(trip); closeModal(); renderAll();
}

/* ------------------------------ 파일 미리보기 · 이미지 ------------------------------ */
function openFilePreview(id){
  MODAL = { kind:'filePreview', data:{ id:id, rec:null, missing:false, loading:true } };
  document.body.classList.add('has-modal');
  renderModal(); document.body.style.overflow = 'hidden';
}
function modalFilePreview(){
  var f = findFile(MODAL.data.id);
  if(!f) return modalShell({ title:'파일', emo:'📎', body:'<p class="small">파일 정보를 찾을 수 없습니다.</p>' });
  var body = '<div id="fpBody"><div class="row"><span class="spinner"></span><span class="small muted">파일을 여는 중…</span></div></div>';
  var foot = '<button class="btn ghost" type="button" data-act="file-download" data-id="' + esc(f.id) + '">⬇️ 다운로드</button>' +
    '<button class="btn primary" type="button" data-act="modal-close">닫기</button>';
  return modalShell({ emo: KIND_EMOJI[f.kind] || '📎', title: f.name, sub: (KIND_LABEL[f.kind] || '파일') + ' · ' + fmtSize(f.size) + (f.textLen ? ' · 텍스트 ' + NF(f.textLen) + '자' : ''), size:'lg', body:body, foot:foot });
}
function modalImgView(){
  var d = MODAL.data;
  return modalShell({ emo:'🖼️', title: d.title || '이미지', sub:d.sub || '', size:'lg',
    body:'<img class="img-view" src="' + esc(d.url) + '" alt="' + esc(d.title || '이미지') + '">',
    foot:'<button class="btn ghost" type="button" data-act="modal-close">닫기</button>' });
}

/* ------------------------------ 설정 모달 ------------------------------ */
function openSettings(){
  MODAL = { kind:'settings', data:{} };
  document.body.classList.add('has-modal');
  renderModal();
  document.body.style.overflow = 'hidden';
  updateSettingsSyncView();
}
function modalSettings(){
  var eng = CFG.engine === 'gemini' ? 'gemini' : 'groq';
  var key = CFG.keys[eng] || '';
  var model = CFG.models[eng] || '';
  var hasPcToken = !!tokenFromPc();
  var tok = ghToken();
  var body =
    '<div class="set-sec">' +
      '<h4>✨ AI 엔진</h4>' +
      '<div class="set-desc">AI 여행 추천·일정 자동 추출에 쓸 엔진입니다. Groq은 무료(카드 불필요), Gemini는 Google AI Studio 키를 씁니다. 키가 없어도 일정·비용·준비물·자료 보관은 모두 동작합니다.</div>' +
      '<div class="seg" style="margin-bottom:10px" role="tablist" aria-label="AI 엔진 선택">' +
        '<button type="button" class="' + (eng === 'groq' ? 'active' : '') + '" data-act="set-engine" data-engine="groq">⚡ Groq (무료)</button>' +
        '<button type="button" class="' + (eng === 'gemini' ? 'active' : '') + '" data-act="set-engine" data-engine="gemini">✦ Gemini</button>' +
      '</div>' +
      '<label class="fld"><span class="lbl">🔑 AI API 키 <span class="badge ' + (eng === 'groq' ? 'green' : 'navy') + '">' + eng + '</span></span>' +
        '<div class="key-field"><input type="password" id="setAiKey" value="' + esc(key) + '" placeholder="' + (eng === 'groq' ? 'gsk_로 시작하는 Groq API 키' : 'AIza로 시작하는 Gemini API 키') + '" autocomplete="off" spellcheck="false" aria-label="AI API 키">' +
        '<button type="button" class="eye" data-act="set-eye" data-target="setAiKey" aria-label="키 보기/숨기기">👁️</button></div>' +
        '<div class="hint">' + (eng === 'groq' ? 'console.groq.com/keys 에서 무료 발급 · <b>gsk_</b>로 시작' : 'aistudio.google.com/apikey 에서 발급 · <b>AIza</b>로 시작') + ' · GitHub 토큰(ghp_)은 아래 동기화 칸에 넣으세요.</div></label>' +
      '<label class="fld"><span class="lbl">🧠 모델 (비워 두면 자동)</span><input type="text" class="text-in" id="setAiModel" value="' + esc(model) + '" placeholder="' + (eng === 'groq' ? 'openai/gpt-oss-120b' : 'gemini-3.8-flash') + '" autocomplete="off" spellcheck="false"><div class="hint">' + (eng === 'gemini' ? '빠른 Flash 모델 우선 · Thinking 최소화(thinkingBudget 0). 404·429·503·타임아웃 시 자동 전환(10초 → 재시도 8초, 최대 4개 모델). 400이면 Thinking 설정을 빼고 즉시 다시 시도하고, 모든 모델이 429 무료 한도에 걸리면 안내합니다.' : '비워 두면 기본 모델을 쓰고, 404·빈 응답이 나면 쓸 수 있는 모델을 자동으로 찾습니다.') + '</div></label>' +
      '<div id="setAiStatus"></div>' +
      '<div class="set-actions"><button class="btn primary sm" type="button" data-act="set-save-ai">AI 키 저장</button>' +
        '<button class="btn ghost sm" type="button" data-act="set-test-ai">🔌 AI 연결 테스트</button>' +
        (key ? '<button class="btn danger sm" type="button" data-act="set-del-ai">키 삭제</button>' : '') + '</div>' +
    '</div>' +

    '<div class="set-sec">' +
      '<h4>☁️ GitHub 동기화</h4>' +
      '<div class="set-desc">비공개 저장소 <b>sogic8-web/pickle-workspace</b>의 <code>travel-board/state.json</code>에 여행 데이터를 저장해 폰·태블릿·PC에서 같은 내용을 씁니다. 여기 넣는 값은 <b>GitHub 토큰(ghp_ 또는 github_pat_)</b>입니다 — AI API 키와 다른 칸이에요.</div>' +
      '<label class="fld"><span class="lbl">🔐 GitHub 동기화 토큰' + (hasPcToken && !CFG.token ? ' <span class="badge green">피클 PC 토큰 자동 인식됨</span>' : '') + '</span>' +
        '<div class="key-field"><input type="password" id="setTok" value="" placeholder="' + (tok ? '저장됨 (' + esc(tok.slice(0, 4)) + '…' + esc(tok.slice(-4)) + ') — 바꿀 때만 새로 입력' : 'ghp_ 또는 github_pat_…') + '" autocomplete="off" spellcheck="false" aria-label="GitHub 동기화 토큰">' +
        '<button type="button" class="eye" data-act="set-eye" data-target="setTok" aria-label="토큰 보기/숨기기">👁️</button></div>' +
        '<div class="hint">pickle-workspace 저장소의 Contents 읽기·쓰기 권한이 필요합니다. 토큰은 이 브라우저와 비공개 저장소(shared/api-keys.json 아님) 밖으로 나가지 않습니다.</div></label>' +
      '<div id="setSyncStatus" class="set-status info">상태 확인 중…</div>' +
      '<div class="set-actions"><button class="btn primary sm" type="button" data-act="set-save-tok">토큰 저장 · 연결 확인</button>' +
        '<button class="btn ghost sm" type="button" data-act="set-sync-now">지금 동기화</button>' +
        (tok ? '<button class="btn danger sm" type="button" data-act="set-del-tok">토큰 삭제</button>' : '') + '</div>' +
    '</div>' +

    '<div class="set-sec">' +
      '<h4>🧳 데이터</h4>' +
      '<div class="set-desc">샘플 여행은 일반적인 예시(오키나와 이시가키 2박 3일)입니다. 모든 데이터는 이 브라우저에 먼저 저장되고, 토큰이 있으면 비공개 저장소와 동기화됩니다.</div>' +
      '<div class="set-actions"><button class="btn soft sm" type="button" data-act="trip-sample">🧳 샘플 여행 불러오기</button>' +
        '<button class="btn ghost sm" type="button" data-act="export-json">⬇️ 현재 여행 JSON 내보내기</button>' +
        '<button class="btn ghost sm" type="button" data-act="reset-all">전체 초기화</button></div>' +
    '</div>' +
    '<p class="about" style="margin-top:6px">여행 보드 v' + VERSION + ' · 공개 코드에는 개인정보가 없으며, 입력한 내용은 이 기기와(토큰 연결 시) 비공개 저장소에만 저장됩니다. AI API 키는 설계상 두 곳(이 브라우저 · shared/api-keys.json)에만 저장됩니다.</p>';
  return modalShell({ emo:'⚙️', title:'설정', sub:'AI 엔진 · GitHub 동기화 · 데이터', size:'lg', body:body,
    foot:'<span class="left-note">여기서 닫아도 저장된 값은 유지됩니다</span><button class="btn navy" type="button" data-act="modal-close">완료</button>' });
}
function updateSettingsSyncView(){
  var el = $('#setSyncStatus'); if(!el || !MODAL || MODAL.kind !== 'settings') return;
  var tok = ghToken();
  var hasPcToken = !!tokenFromPc();
  var cls = SYNC.state === 'ok' ? 'ok' : SYNC.state === 'error' ? 'err' : SYNC.state === 'local' ? 'info' : 'info';
  var text = '';
  if(!tok){ text = '아직 GitHub 토큰이 없습니다. 토큰 없이도 이 브라우저에 여행이 저장됩니다.' + (hasPcToken ? '' : ' 피클 PC에 등록한 토큰(picklePc.token.v1)이 있으면 자동으로 인식합니다.'); }
  else if(SYNC.state === 'ok') text = '✓ 연결됨 · 비공개 저장소 sogic8-web/pickle-workspace · 마지막 동기화 ' + (SYNC.at ? fmtWhen(SYNC.at) : '방금') + (SYNC.msg ? '<br><span class="tiny">' + esc(SYNC.msg) + '</span>' : '');
  else if(SYNC.state === 'busy') text = '⏳ ' + (SYNC.msg || '저장소와 동기화 중…');
  else if(SYNC.state === 'error') text = '⚠️ ' + (SYNC.msg || '동기화 실패') + '<br><span class="tiny">' + esc(ghErrText({ status: /· (\d{3})/.test(SYNC.msg || '') ? +RegExp.$1 : 0, message: SYNC.msg })) + '</span>';
  else text = (SYNC.msg || '연결 대기 중') + (tok ? ' · 지금 동기화를 눌러 확인하세요' : '');
  el.className = 'set-status ' + cls;
  el.innerHTML = text;
  var aiEl = $('#setAiStatus');
  if(aiEl && !aiEl.dataset.keep){ /* 유지 */ }
}
function settingsMsg(id, cls, html){
  var el = $('#' + id); if(!el) return;
  el.className = 'set-status ' + cls;
  el.innerHTML = html;
  if(id === 'setAiStatus') el.dataset.keep = '1';
}
function findFile(id){
  var trip = getTrip(); if(!trip) return null;
  return (trip.files || []).filter(function(f){ return f.id === id; })[0] || null;
}
