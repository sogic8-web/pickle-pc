/* =========================================================================
   관심종목 매매관리 — ui.js
   화면 1(관심목록) · 화면 2(종목 상세 5탭) · 시트(목록/검색/정렬/설정) · 동기화 표시
   ========================================================================= */
'use strict';

function svgWrap(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }
var ICO = {
  search: svgWrap('<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4.5 4.5"/>'),
  sort: svgWrap('<path d="M4 7h16"/><path d="M7 12h10"/><path d="M10 17h4"/>'),
  edit: svgWrap('<path d="M4 20l4.4-1 10.2-10.2a2.1 2.1 0 0 0-3-3L5.4 16 4 20Z"/><path d="m14 7.4 2.6 2.6"/>'),
  sliders: svgWrap('<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>'),
  refresh: svgWrap('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4.5V10h-5.5"/>'),
  caret: svgWrap('<path d="m6 9 6 6 6-6"/>'),
  back: svgWrap('<path d="m15 5-7 7 7 7"/>'),
  star: svgWrap('<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8L12 3.6Z"/>'),
  starOn: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8L12 3.6Z"/></svg>',
  trash: svgWrap('<path d="M4.5 7h15"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7l.8 12.2h9.4L17.5 7"/><path d="M10 11v5"/><path d="M14 11v5"/>'),
  move: svgWrap('<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.3h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z"/>'),
  plus: svgWrap('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  close: svgWrap('<path d="m6 6 12 12"/><path d="M18 6 6 18"/>'),
  check: svgWrap('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  cloud: svgWrap('<path d="M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 9.3 4.4 4.4 0 0 0 7 18Z"/>'),
  up: svgWrap('<path d="m6 15 6-6 6 6"/>'),
  down: svgWrap('<path d="m6 9 6 6 6-6"/>'),
  grip: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>',
  bulb: svgWrap('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.7 10.7c.7.6 1.2 1.4 1.2 2.3h5c0-.9.5-1.7 1.2-2.3A6 6 0 0 0 12 3Z"/>')
};

/* ---------------- 토스트 · 확인 대화상자 ---------------- */
var TOAST_T = null;
function showToast(msg) {
  var el = $('#toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  if (TOAST_T) clearTimeout(TOAST_T);
  TOAST_T = setTimeout(function () { el.classList.remove('show'); }, 2600);
}
var CONFIRM_CB = null;
function openConfirm(title, msg, okLabel, cb, danger) {
  $('#confirmTitle').textContent = title;
  $('#confirmMsg').textContent = msg;
  $('#confirmOk').textContent = okLabel || '확인';
  $('#confirmOk').className = 'btn-primary' + (danger ? ' danger' : '');
  CONFIRM_CB = cb;
  $('#confirmBack').hidden = false;
}
function closeConfirm() { $('#confirmBack').hidden = true; CONFIRM_CB = null; }

/* ---------------- 동기화 상태 표시 ---------------- */
function timeAgo(ts) {
  if (!ts) return '아직';
  var d = Date.now() - ts;
  if (d < 45000) return '방금 전';
  if (d < 3600000) return Math.max(1, Math.round(d / 60000)) + '분 전';
  if (d < 86400000) return Math.round(d / 3600000) + '시간 전';
  var k = new Date(ts + 9 * 3600 * 1000);
  return (k.getUTCMonth() + 1) + '월 ' + k.getUTCDate() + '일 ' + pad2(k.getUTCHours()) + ':' + pad2(k.getUTCMinutes());
}
function syncStatusInfo() {
  if (!syncToken()) return { cls: 'local', text: '토큰 없음 · 이 기기에만 저장', short: '로컬' };
  if (SYNC.status === 'synced') return { cls: 'ok', text: '동기화됨 · ' + timeAgo(SYNC.lastSyncAt || SYNC_META.lastSyncAt), short: '동기화' };
  if (SYNC.status === 'pending') return { cls: 'wait', text: '동기화 대기 중…', short: '대기' };
  if (SYNC.status === 'syncing') return { cls: 'wait', text: '동기화 중…', short: '동기화 중' };
  if (SYNC.status === 'error') return { cls: 'err', text: '오류 — ' + (SYNC.error || '동기화 실패'), short: '오류' };
  if (SYNC.status === 'ready') return { cls: 'wait', text: '동기화 확인 중…', short: '확인 중' };
  return { cls: 'wait', text: '동기화 준비됨', short: '준비' };
}
function updateSyncUI() {
  var mini = $('#syncMini');
  if (mini) {
    if (!syncToken()) { mini.hidden = true; }
    else {
      var si = syncStatusInfo();
      mini.hidden = false;
      mini.className = 'sync-mini ' + si.cls;
      mini.innerHTML = ICO.cloud + '<span>' + esc(si.short) + '</span>';
      mini.title = si.text;
    }
  }
  var sl = $('.sync-line');
  if (sl) sl.textContent = syncStatusInfo().text;
  var gr = $('#ghTestRes');
  if (gr && gr.getAttribute('data-sync') === '1') {
    gr.textContent = syncStatusInfo().text + (SYNC_META.lastPushAt ? ' · 마지막 업로드 ' + timeAgo(SYNC_META.lastPushAt) : '');
    gr.className = 'res ' + (SYNC.status === 'error' ? 'err' : (SYNC.status === 'synced' ? 'ok' : ''));
  }
}
function onRemoteApplied() {
  if (VIEW.sheet) closeSheet();
  renderAll();
  if (typeof wsSyncMode === 'function') wsSyncMode();
  if (typeof fetchAutoTrader === 'function' && autoLinkEnabled()) fetchAutoTrader(false);
}
function onAutoHoldingsUpdated(manual) {
  var sig = autoSignature();
  var changed = sig !== AUTO._sig;
  AUTO._sig = sig;
  if (!changed && !manual) { if (typeof schedulePoll === 'function') schedulePoll(); return; }
  if (VIEW.sheet === 'lists') renderSheet();
  renderAll();
  var codes = watchedCodes();
  var need = codes.filter(function (c) { return !QUOTES[c]; });
  if (!kisConfigured()) {
    codes.forEach(function (c) { if (!QUOTES[c]) QUOTES[c] = sampleQuote(c); });
  } else if (need.length) {
    refreshAll('auto-link');
  }
  if (typeof schedulePoll === 'function') schedulePoll();
  if (manual && VIEW.screen === 'list') renderListTop();
}

/* =========================================================================
   화면 1 — 관심종목 목록
   ========================================================================= */
function qSorted(list) { return list ? list.items.slice() : []; }
function sortedListItems(list) {
  var items = list ? list.items.slice() : [];
  var sort = STATE.ui.sort;
  if (sort === 'name') {
    items.sort(function (a, b) { return stockName(a.code, a.name).localeCompare(stockName(b.code, b.name), 'ko'); });
  } else if (sort === 'change') {
    items.sort(function (a, b) {
      var qa = QUOTES[a.code], qb = QUOTES[b.code];
      /* 보합(0%)을 -999로 취급하지 않도록 0을 그대로 쓴다 */
      var ca = qa ? (Number(qa.changePct) || 0) : -1e9, cb = qb ? (Number(qb.changePct) || 0) : -1e9;
      return cb - ca;
    });
  } else if (sort === 'profit') {
    items.sort(function (a, b) {
      var ha = holdingView(a.code, list.id), hb = holdingView(b.code, list.id);
      return (hb ? hb.pct : -Infinity) - (ha ? ha.pct : -Infinity);
    });
  }
  return items;
}
function currentListIndex() {
  for (var i = 0; i < STATE.lists.length; i++) if (STATE.lists[i].id === STATE.activeListId) return i;
  return 0;
}
function renderListPager() {
  var p = $('#listPager'); if (!p) return;
  var lists = STATE.lists || [];
  if (lists.length < 2) { p.hidden = true; return; }
  p.hidden = false;
  var cur = currentListIndex();
  var dots = $('#pgDots'), label = $('#pgLabel');
  if (dots) {
    dots.innerHTML = lists.map(function (l, i) {
      return '<button type="button" class="pg-dot' + (i === cur ? ' on' : '') + '" data-act="list-goto" data-idx="' + i + '" role="tab" aria-selected="' + (i === cur ? 'true' : 'false') + '" aria-label="' + (i + 1) + '번째 관심목록 ' + esc(l.name) + '" title="' + esc(l.name) + '"></button>';
    }).join('');
  }
  if (label) label.textContent = (cur + 1) + ' / ' + lists.length;
}
function effectivePollSec() {
  var sec = Number(STATE.ui.refreshSec);
  if (sec === -1) return 5;
  return sec > 0 ? sec : 0;
}
function wsStatusTitle() {
  if (WS.state === 'on') {
    return '한국투자증권 WebSocket 실시간 체결·호가 (' + (SET.kis.mode === 'live' ? ('실전 · ' + kisMarketLabel(kisMarketCode()) + ' ' + wsTradeTrId() + '/' + wsAskTrId()) : '모의 · KRX 전용 H0STCNT0/H0STASP0') + ')' +
      (WS.limitNoted ? ' · 관심목록 ' + itemsCountActive() + '종목 중 앞 ' + WS_TRADE_LIMIT + '종목만 구독' : '') +
      (WS.stale ? ' · 데이터 없음 — 5초 자동 갱신 병행' : '');
  }
  return (WS.lastError ? 'WS ' + WS.lastError : 'WS 연결 대기') + ' — 5초 자동 갱신으로 동작';
}
function renderListTop() {
  var list = activeList();
  if (!list) return;
  renderListPager();
  $('#listTitleText').innerHTML = esc(list.name) + (list.linkedStrategy ? ' <span class="lk-badge">실전 연동</span>' : '') + ' <span class="cnt">(' + list.items.length + ')</span>';
  var lk = list.linkedStrategy || '';
  if (lk) {
    var titleBtn = $('#btnListTitle');
    if (titleBtn) titleBtn.title = '자동매매(' + linkedStrategyLabel(lk) + ') 보유 종목 — 자동으로 갱신됩니다';
  }
  var be = $('#btnEdit');
  if (be) {
    be.hidden = !!lk;
    be.classList.toggle('on', !!VIEW.editMode);
    be.innerHTML = VIEW.editMode ? '<span class="txt">완료</span>' : ICO.edit;
    be.title = VIEW.editMode ? '편집 완료' : '편집 (삭제·다른 목록으로 이동)';
  }
  var eb = $('#editBanner'); if (eb) eb.hidden = !VIEW.editMode || !!lk;
  var b = $('#badgeSource');
  if (b) {
    if (wsIsLive()) {
      b.className = 'pill live ws';
      b.innerHTML = '<span class="bolt">⚡</span> WS 실시간';
      b.title = wsStatusTitle();
    } else if (kisConfigured() && POLL.source === 'kis') {
      var sec = effectivePollSec();
      b.className = 'pill live';
      b.innerHTML = '<i class="dot"></i>실시간 KIS' + (sec > 0 ? ' (' + sec + '초)' : '');
      b.title = (SET.kis.mode === 'live' ? '실전' : '모의') + ' 중계기 연결됨' + (wsModeSelected() ? ' · ' + wsStatusTitle() : '');
    }
    else if (kisConfigured() && POLL.source === 'error') { b.className = 'pill err'; b.innerHTML = '<i class="dot"></i>연결 오류 · 샘플'; b.title = POLL.error || 'KIS 오류'; }
    else { b.className = 'pill sample'; b.innerHTML = '<i class="dot"></i>샘플 시세'; b.title = 'KIS를 연결하면 실시간 시세로 바뀝니다'; }
  }
  $$('#refreshChips button').forEach(function (btn) {
    btn.classList.toggle('on', Number(btn.getAttribute('data-sec')) === Number(STATE.ui.refreshSec));
  });
  var lu = $('#lastUpdate');
  if (lu) {
    lu.textContent = POLL.lastAt ? nowHM().slice(0, 5) : '--:--';
    lu.title = POLL.lastAt ? ('마지막 갱신 ' + nowHM()) : '갱신 대기';
  }
  updateSyncUI();
}
function miniBarHTML(q) {
  if (!q) return '<div class="rbar"><div class="bar-track"></div></div>';
  var lo = q.low, hi = q.high;
  if (!(hi > lo)) { hi = Math.max(q.price || 1, q.open || 1) * 1.001; lo = Math.min(q.price || 1, q.open || 1) * 0.999 || 1; }
  var span = hi - lo;
  var open = clamp(q.open || q.price, lo, hi), close = clamp(q.price, lo, hi);
  var left = (Math.min(open, close) - lo) / span * 100;
  var width = Math.max(3, Math.abs(close - open) / span * 100);
  var pos = (close - lo) / span * 100;
  var cls = dirClass(q.changePct);
  return '<div class="rbar" title="시가 ' + fmt(q.open) + ' · 고가 ' + fmt(q.high) + ' · 저가 ' + fmt(q.low) + '">' +
    '<div class="bar-track"><div class="bar-fill ' + cls + '" style="left:' + left.toFixed(1) + '%;width:' + width.toFixed(1) + '%"></div>' +
    '<div class="bar-cur" style="left:' + clamp(pos, 2, 98).toFixed(1) + '%"></div></div></div>';
}
function rowHTML(item, idx, total) {
  var code = item.code;
  var q = QUOTES[code];
  var name = stockName(code, item.name);
  var mk = (q && q.market) || stockMarket(code);
  var cls = q ? dirClass(q.changePct) : 'flat';
  var rowList = activeList();
  var h = holdingView(code, rowList ? rowList.id : '');
  var hcls = h ? dirClass(h.pnl) : '';
  var holdHtml = h
    ? '<div class="rhold"><span class="hqty">' + fmt(h.qty) + '주</span><span class="hpct ' + hcls + '">' + fmtPct(h.pct, 2) + '%</span><span class="hpnl ' + hcls + '">' + fmtWon(h.pnl) + '</span></div>'
    : '<div class="rhold"></div>';
  if (VIEW.editMode) {
    var isFirst = idx === 0, isLast = (total != null && idx === total - 1);
    return '<div class="row editing" data-code="' + code + '">' +
      '<div class="row-edit">' +
        '<button type="button" class="drag-handle" aria-label="' + esc(name) + ' 순서 변경 — 드래그" title="드래그해서 순서 변경">' + ICO.grip + '</button>' +
        '<div class="row-edit-main">' +
          '<div class="row-top">' +
            '<div class="rname"><span class="nm">' + esc(name) + '</span><span class="mk ' + mk.toLowerCase() + '">' + esc(mk) + '</span></div>' +
            miniBarHTML(q) +
            '<div class="rprice ' + cls + '">' + (q ? fmt(q.price) : '—') + '</div>' +
          '</div>' +
          '<div class="row-bot">' + holdHtml +
            '<div class="row-actions">' +
              '<button type="button" class="btn-sm icon" data-act="row-up" data-code="' + code + '" aria-label="' + esc(name) + ' 위로 이동" title="위로"' + (isFirst ? ' disabled' : '') + '>' + ICO.up + '</button>' +
              '<button type="button" class="btn-sm icon" data-act="row-down" data-code="' + code + '" aria-label="' + esc(name) + ' 아래로 이동" title="아래로"' + (isLast ? ' disabled' : '') + '>' + ICO.down + '</button>' +
              '<button type="button" class="btn-sm" data-act="row-move" data-code="' + code + '">' + ICO.move + '<span>이동</span></button>' +
              '<button type="button" class="btn-sm danger" data-act="row-del" data-code="' + code + '">' + ICO.trash + '<span>삭제</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div></div>';
  }
  return '<div class="row" data-act="open-stock" data-code="' + code + '" role="button" tabindex="0">' +
    '<div class="row-top">' +
      '<div class="rname"><span class="nm">' + esc(name) + '</span><span class="mk ' + mk.toLowerCase() + '">' + esc(mk) + '</span></div>' +
      miniBarHTML(q) +
      '<div class="rprice ' + cls + '">' + (q ? fmt(q.price) : '—') + '</div>' +
    '</div>' +
    '<div class="row-bot">' + holdHtml +
      '<div class="rsub">' +
        '<span class="rvol">' + (q ? fmt(q.vol) : '') + '</span>' +
        '<span class="rchg ' + cls + '">' + (q ? fmt(Math.abs(q.change)) : '') + '</span>' +
        '<span class="rpct ' + cls + '">' + (q ? fmtPct(Math.abs(q.changePct), 2) : '') + '</span>' +
      '</div>' +
    '</div></div>';
}
function renderListRows() {
  var host = $('#listRows'); if (!host) return;
  /* 드래그·스와이프 중에는 시세 갱신으로 행을 다시 그리지 않는다(드래그 중인 노드·터치 캡처 보존) */
  if ((typeof DRAG !== 'undefined' && DRAG.active) || (typeof SWIPE !== 'undefined' && SWIPE.horiz)) return;
  var list = activeList();
  if (!list || !list.items.length) {
    var lk0 = list && list.linkedStrategy;
    if (lk0) {
      var lab = linkedStrategyLabel(lk0), sub, title;
      if (!autoLinkEnabled()) { title = '자동매매(' + lab + ') 보유 종목이 없습니다'; sub = 'GitHub 토큰을 연결하면 자동매매 보유 종목을 불러옵니다.'; }
      else if (AUTO.loading) { title = '자동매매(' + lab + ') 보유 종목이 없습니다'; sub = '자동매매 보유 종목을 불러오는 중…'; }
      else if (AUTO.error) { title = '자동매매(' + lab + ') 보유 종목이 없습니다'; sub = '자동매매 기록을 불러오지 못했습니다 (' + esc(AUTO.error) + ') — 새로고침을 눌러 다시 시도하세요.'; }
      else if (!AUTO.loaded) { title = '자동매매(' + lab + ') 보유 종목이 없습니다'; sub = '자동매매 보유 종목을 확인하는 중…'; }
      else if (AUTO.livePos === 'missing') { title = '실전 보유 데이터 대기 중'; sub = '자동매매(auto-trader)를 한 번 열어 잔고를 불러오면 자동 반영됩니다.'; }
      else { title = '자동매매(' + lab + ') 보유 종목이 없습니다'; sub = '자동매매(' + lab + ')에서 매수한 종목이 생기면 여기에 자동으로 표시됩니다. 새로고침·동기화 때 최신 보유로 갱신됩니다.'; }
      host.innerHTML = '<div class="empty linked-empty">' +
        '<div class="empty-ico">' + (lk0 === 'safe' ? '🛡️' : '🔥') + '</div>' +
        '<div class="empty-t">' + title + '</div>' +
        '<div class="empty-s">' + sub + '</div>' +
        '<button class="btn-ghost" data-act="refresh-now">자동매매 보유 불러오기</button>' +
        '</div>';
      return;
    }
    host.innerHTML = '<div class="empty">' +
      '<div class="empty-ico">' + ICO.search + '</div>' +
      '<div class="empty-t">이 관심목록이 비어 있습니다</div>' +
      '<div class="empty-s">종목을 검색하거나 6자리 종목코드로 추가해 보세요.</div>' +
      '<button class="btn-primary narrow" data-act="open-search">' + ICO.plus + ' 종목 추가</button>' +
      '</div>';
    return;
  }
  if (list.linkedStrategy && VIEW.editMode) VIEW.editMode = false;
  var items = sortedListItems(list);
  host.innerHTML = items.map(function (it, i) { return rowHTML(it, i, items.length); }).join('');
}
function sumTotals() {
  var l = activeList();
  if (!l) return { buy: 0, eval: 0, pnl: 0, pct: 0, held: 0 };
  return getListSummary(l.id);
}
function renderSumBar() {
  var t = sumTotals();
  var rp = $('#sumRetPct'), pn = $('#sumPnl'), sb = $('#sumBuy'), se = $('#sumEval');
  if (!rp) return;
  var cls = t.buy > 0 ? dirClass(t.pnl) : 'muted';
  rp.textContent = fmtPct(t.pct, 2) + ' %'; rp.className = 'sl-num ' + cls;
  pn.textContent = t.buy > 0 ? fmtWon(t.pnl) : '0'; pn.className = 'sl-num ' + cls;
  sb.textContent = fmt(Math.round(t.buy)); sb.className = 'sl-num2';
  se.textContent = fmt(Math.round(t.eval)); se.className = 'sl-num2';
  var scope = $('#sumScope'); if (scope) scope.textContent = t.held > 0 ? ('보유 ' + t.held + '종목') : '보유 없음';
  var tag = $('#sumTag');
  if (tag) {
    var al = activeList(), lk = al && al.linkedStrategy;
    tag.textContent = lk ? (lk === 'safe' ? '안전' : '위험') : '통합';
    tag.title = lk ? ('자동매매(' + linkedStrategyLabel(lk) + ') 보유 기준') : '현재 관심목록의 보유종목 기준';
  }
}

/* =========================================================================
   화면 2 — 종목 상세 (호가 · 일별 · 차트 · 체결 · 매매)
   ========================================================================= */
function renderDetail() { renderDetailTop(); renderQuoteHead(); renderTabs(); renderDetailBody(); }
function renderDetailTop() {
  var code = VIEW.detailCode; if (!code) return;
  var sn = $('#switchName'); if (sn) sn.textContent = stockName(code);
  var fav = $('#btnFav');
  if (fav) {
    var inList = !!(activeList() && activeList().items.some(function (it) { return it.code === code; }));
    fav.innerHTML = inList ? ICO.starOn : ICO.star;
    fav.classList.toggle('on', inList);
    fav.title = inList ? '현재 관심목록에서 빼기' : '현재 관심목록에 추가';
    fav.hidden = !!VIEW.detailLinked;
  }
  var dmv = $('[data-act="detail-move"]');
  if (dmv) dmv.hidden = !!VIEW.detailLinked;
}
function renderTabs() {
  $$('#detailTabs .tab').forEach(function (b) {
    var on = b.getAttribute('data-tab') === VIEW.detailTab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
function sparklinePoints(code, q) {
  if (q.src === 'kis' && TICKS[code] && TICKS[code].rows && TICKS[code].rows.length > 2) {
    return TICKS[code].rows.slice().reverse().map(function (r) { return r.price; });
  }
  var step = Math.floor(Date.now() / 5000);
  var rnd = mulberry32(hashStr('spark:' + code + ':' + step));
  var n = 40, pts = [];
  var start = q.open || q.prevClose || q.price;
  var hi = q.high || q.price, lo = q.low || q.price;
  for (var i = 0; i < n - 1; i++) {
    var t = i / (n - 1);
    var base = start + (q.price - start) * t;
    var noise = (rnd() - 0.5) * Math.max(1, hi - lo) * 0.55;
    pts.push(clamp(base + noise, lo, hi));
  }
  pts.push(q.price);
  return pts;
}
function sparklineHTML(code, q) {
  if (!q) return '';
  var pts = sparklinePoints(code, q);
  if (!pts.length) return '';
  var min = Math.min.apply(null, pts), max = Math.max.apply(null, pts);
  if (max - min < 0.0001) { max += 1; min -= 1; }
  var W = 124, H = 44, pad = 4;
  var coords = pts.map(function (v, i) {
    var x = pad + (W - pad * 2) * (i / Math.max(1, pts.length - 1));
    var y = pad + (H - pad * 2) * (1 - (v - min) / (max - min));
    return [x, y];
  });
  var line = coords.map(function (c) { return c[0].toFixed(1) + ',' + c[1].toFixed(1); }).join(' ');
  var area = pad + ',' + (H - pad) + ' ' + line + ' ' + (W - pad) + ',' + (H - pad);
  var cls = dirClass(q.changePct);
  var col = q.changePct > 0 ? '#f04452' : (q.changePct < 0 ? '#3b82f6' : '#9aa6ba');
  var last = coords[coords.length - 1];
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" class="spark ' + cls + '" aria-hidden="true">' +
    '<polygon points="' + area + '" fill="' + col + '" opacity="0.16"></polygon>' +
    '<polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"></polyline>' +
    '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.2" fill="' + col + '"></circle>' +
    '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + (H - pad) + '" y2="' + (H - pad) + '" stroke="#2a3448" stroke-dasharray="2 3" stroke-width="1"></line>' +
    '</svg>';
}
function renderQuoteHead() {
  var host = $('#quoteHead'); if (!host) return;
  var code = VIEW.detailCode; if (!code) return;
  var q = QUOTES[code];
  var name = stockName(code);
  if (!q) {
    host.innerHTML = '<div class="qh-loading"><span class="nm">' + esc(name) + '</span><span class="spinner"></span></div>';
    return;
  }
  var cls = dirClass(q.changePct);
  var ms = marketState();
  host.innerHTML =
    '<div class="qh-top">' +
      '<div class="qh-tags">' + (VIEW.detailLinked ? '<span class="lk-tag">' + (VIEW.detailLinked === 'safe' ? '🛡️' : '🔥') + ' 자동매매 ' + linkedStrategyLabel(VIEW.detailLinked) + ' 보유</span>' : '') + '<span class="tag">' + esc(q.market || stockMarket(code)) + '</span><span class="tag mono">' + esc(code) + '</span><span class="tag state ' + ms.code + '"><i></i>' + ms.label + '</span></div>' +
      '<div class="qh-spark">' + sparklineHTML(code, q) + '</div>' +
    '</div>' +
    '<div class="qh-mid">' +
      '<div>' +
        '<div class="qh-price ' + cls + '">' + fmt(q.price) + '</div>' +
        '<div class="qh-chg ' + cls + '"><span>' + arrow(q.change) + ' ' + fmt(Math.abs(q.change)) + '</span><span>' + (q.change > 0 ? '+' : '') + fmtPct(q.changePct) + '%</span></div>' +
      '</div>' +
      '<div class="qh-right">' +
        '<div>시총 <strong>' + fmtMc(q.marketCapEok) + '</strong></div>' +
        '<div>전일 <strong>' + fmt(q.prevClose) + '</strong></div>' +
      '</div>' +
    '</div>' +
    '<div class="qh-stats">' +
      '<div><span>시가</span><b>' + fmt(q.open) + '</b></div>' +
      '<div><span>고가</span><b class="hi">' + fmt(q.high) + '</b></div>' +
      '<div><span>저가</span><b class="lo">' + fmt(q.low) + '</b></div>' +
      '<div><span>거래량</span><b>' + fmt(q.vol) + '</b></div>' +
    '</div>';
}
function renderDetailBody() {
  var host = $('#detailBody'); if (!host) return;
  var code = VIEW.detailCode; if (!code) { host.innerHTML = ''; return; }
  var tab = VIEW.detailTab;
  if (tab === 'orderbook') host.innerHTML = orderbookHTML(code);
  else if (tab === 'daily') host.innerHTML = dailyHTML(code);
  else if (tab === 'chart') host.innerHTML = chartHTML(code);
  else if (tab === 'ticks') host.innerHTML = ticksHTML(code);
  else host.innerHTML = tradeHTML(code);
}
function afterDetailData(code, kind) {
  if (VIEW.screen !== 'detail' || VIEW.detailCode !== code) return;
  if (kind === 'orderbook') {
    var ob = ORDERBOOKS[code];
    if (ob && ob.o2 && QUOTES[code]) {
      if (ob.o2.hgpr > 0) QUOTES[code].high = ob.o2.hgpr;
      if (ob.o2.lwpr > 0) QUOTES[code].low = ob.o2.lwpr;
      if (ob.o2.oprc > 0) QUOTES[code].open = ob.o2.oprc;
    }
    if (VIEW.detailTab === 'orderbook') { renderQuoteHead(); renderDetailBody(); }
  } else if (kind === 'ticks') {
    /* 호가 탭 우측의 최근 체결 틱·미니 흐름도 체결 데이터가 갱신되면 다시 그린다 */
    if (VIEW.detailTab === 'ticks' || VIEW.detailTab === 'orderbook') renderDetailBody();
    renderQuoteHead();
  } else if (kind === 'daily') {
    if (VIEW.detailTab === 'daily' && VIEW.dailySub === 'daily') renderDetailBody();
  } else if (kind === 'investor') {
    if (VIEW.detailTab === 'daily' && VIEW.dailySub === 'investor') renderDetailBody();
  } else if (kind === 'chart') {
    if (VIEW.detailTab === 'chart') renderDetailBody();
  }
}
function onQuotesUpdated(reason) {
  if (VIEW.screen === 'list') { renderListTop(); renderListRows(); renderSumBar(); }
  else if (VIEW.screen === 'detail') {
    renderQuoteHead();
    if (VIEW.detailTab === 'orderbook' || VIEW.detailTab === 'ticks') renderDetailBody();
    else if (VIEW.detailTab === 'trade') updateTradeLive();
  }
  updateSyncUI();
}

/* ---------------- WebSocket 실시간 부분 갱신 ---------------- */
function updateMarketBadge() {
  var el = document.querySelector('#quoteHead .tag.state');
  if (!el) return;
  var ms = marketState();
  var cls = 'tag state ' + ms.code;
  if (el.className !== cls) el.className = cls;
  var html = '<i></i>' + esc(ms.label);
  if (el.innerHTML !== html) el.innerHTML = html;
}
function updateLastUpdateLabel() {
  var lu = $('#lastUpdate');
  if (!lu) return;
  lu.textContent = POLL.lastAt ? nowHM().slice(0, 5) : '--:--';
  lu.title = POLL.lastAt ? ('마지막 갱신 ' + nowHM() + (WS.state === 'on' ? ' · WS 실시간' : '')) : '갱신 대기';
  updateMarketBadge();
}
function updateWsUI() {
  if (VIEW.screen === 'list') renderListTop();
  else updateLastUpdateLabel();
}
function updateRowLive(code, dir) {
  var host = $('#listRows'); if (!host) return;
  var row = host.querySelector('.row[data-code="' + code + '"]');
  if (!row) return;
  var q = QUOTES[code]; if (!q) return;
  var cls = dirClass(q.changePct);
  var pe = row.querySelector('.rprice');
  if (pe) { pe.textContent = fmt(q.price); pe.className = 'rprice ' + cls; }
  var ve = row.querySelector('.rvol'); if (ve) ve.textContent = fmt(q.vol);
  var ce = row.querySelector('.rchg'); if (ce) { ce.textContent = fmt(Math.abs(q.change)); ce.className = 'rchg ' + cls; }
  var pce = row.querySelector('.rpct'); if (pce) { pce.textContent = fmtPct(Math.abs(q.changePct), 2); pce.className = 'rpct ' + cls; }
  var bar = row.querySelector('.rbar'); if (bar) bar.outerHTML = miniBarHTML(q);
  var hold = row.querySelector('.rhold');
  if (hold) {
    var h = holdingView(code, STATE.activeListId);
    if (h) {
      var hcls = dirClass(h.pnl);
      hold.innerHTML = '<span class="hqty">' + fmt(h.qty) + '주</span><span class="hpct ' + hcls + '">' + fmtPct(h.pct, 2) + '%</span><span class="hpnl ' + hcls + '">' + fmtWon(h.pnl) + '</span>';
    }
  }
  renderSumBar();
  updateLastUpdateLabel();
}
function updateQuoteHeadLive(code, dir) {
  if (VIEW.screen !== 'detail' || VIEW.detailCode !== code) return;
  var host = $('#quoteHead'); if (!host) return;
  var q = QUOTES[code]; if (!q) return;
  if (!host.querySelector('.qh-price')) { renderQuoteHead(); return; }
  var cls = dirClass(q.changePct);
  var pr = host.querySelector('.qh-price');
  pr.textContent = fmt(q.price); pr.className = 'qh-price ' + cls;
  var ch = host.querySelector('.qh-chg');
  if (ch) {
    ch.className = 'qh-chg ' + cls;
    ch.innerHTML = '<span>' + arrow(q.change) + ' ' + fmt(Math.abs(q.change)) + '</span><span>' + (q.change > 0 ? '+' : '') + fmtPct(q.changePct) + '%</span>';
  }
  var stats = host.querySelectorAll('.qh-stats b');
  if (stats && stats.length >= 4) {
    stats[0].textContent = fmt(q.open); stats[1].textContent = fmt(q.high); stats[2].textContent = fmt(q.low); stats[3].textContent = fmt(q.vol);
  }
  var right = host.querySelector('.qh-right');
  if (right) right.innerHTML = '<div>시총 <strong>' + fmtMc(q.marketCapEok) + '</strong></div><div>전일 <strong>' + fmt(q.prevClose) + '</strong></div>';
  var sp = host.querySelector('.qh-spark'); if (sp) sp.innerHTML = sparklineHTML(code, q);
}
function wsOnTradeTick(code, dir) {
  updateLastUpdateLabel();
  if (VIEW.screen === 'list') { updateRowLive(code, dir); return; }
  if (VIEW.detailCode !== code) return;
  updateQuoteHeadLive(code, dir);
  if (VIEW.detailTab === 'orderbook' || VIEW.detailTab === 'ticks') {
    var host = $('#detailBody');
    if (host) {
      host.innerHTML = VIEW.detailTab === 'orderbook' ? orderbookHTML(code) : ticksHTML(code);
    }
  } else if (VIEW.detailTab === 'trade') {
    if (VIEW.tradeSub === 'hold') renderDetailBody();
    else updateTradeLive();
  }
}
function wsOnAskTick(code, dir) {
  updateLastUpdateLabel();
  if (VIEW.screen !== 'detail' || VIEW.detailCode !== code) return;
  if (VIEW.detailTab === 'orderbook') {
    var host = $('#detailBody'); if (!host) return;
    host.innerHTML = orderbookHTML(code);
  } else if (VIEW.detailTab === 'ticks') {
    var host2 = $('#detailBody'); if (host2) host2.innerHTML = ticksHTML(code);
  }
}

/* ---------------- 호가 탭 ---------------- */
function orderbookHTML(code) {
  var q = QUOTES[code];
  if (!q) return '<div class="loading">시세를 불러오는 중…</div>';
  var ob = ORDERBOOKS[code];
  if (!ob) return '<div class="loading">호가를 불러오는 중…<br><span class="spin"></span></div>';
  if ((!ob.asks || !ob.asks.length) && (!ob.bids || !ob.bids.length)) {
    return '<div class="loading">표시할 호가가 없습니다 — 장 마감 후이거나 호가 정보가 비어 있습니다.<br><button class="btn-ghost" data-act="reload-ob">다시 불러오기</button></div>';
  }
  var asks = (ob.asks || []).slice().sort(function (a, b) { return b.p - a.p; });
  var bids = (ob.bids || []).slice().sort(function (a, b) { return b.p - a.p; });
  var maxQ = 1;
  asks.forEach(function (a) { if (a.q > maxQ) maxQ = a.q; });
  bids.forEach(function (b) { if (b.q > maxQ) maxQ = b.q; });
  var prev = q.prevClose || q.price;
  function pctOf(p) { return prev ? (p - prev) / prev * 100 : 0; }
  var askRows = asks.map(function (a) {
    var c = dirClass(a.p - prev);
    var w = Math.max(4, a.q / maxQ * 100);
    return '<div class="ob-row ask"><div class="ob-qty"><i style="width:' + w.toFixed(1) + '%"></i><span>' + fmt(a.q) + '</span></div>' +
      '<div class="ob-pr ' + c + '">' + fmt(a.p) + '</div><div class="ob-pct ' + c + '">' + fmtPct(pctOf(a.p)) + '</div></div>';
  }).join('');
  var bidRows = bids.map(function (b) {
    var c = dirClass(b.p - prev);
    var w = Math.max(4, b.q / maxQ * 100);
    return '<div class="ob-row bid"><div class="ob-pr ' + c + '">' + fmt(b.p) + '</div><div class="ob-pct ' + c + '">' + fmtPct(pctOf(b.p)) + '</div>' +
      '<div class="ob-qty"><i style="width:' + w.toFixed(1) + '%"></i><span>' + fmt(b.q) + '</span></div></div>';
  }).join('');
  var ccur = dirClass(q.changePct);
  var ticks = (TICKS[code] && TICKS[code].rows) || [];
  var recent = ticks.slice(0, 5);
  var strength = q.strength;
  if (strength == null && ticks[0]) strength = ticks[0].strength;
  var sideTicks = recent.map(function (t) {
    return '<div class="ob-tick"><span class="' + dirClass(t.price - prev) + '">' + fmt(t.price) + '</span><span class="vk">' + fmt(t.vol) + '</span></div>';
  }).join('');
  var ta = ob.totalAsk || 0, tb = ob.totalBid || 0, tot = ta + tb || 1;
  var pa = ta / tot * 100, pb = 100 - pa;
  var diff = ta - tb;
  return '<div class="ob-wrap">' +
    '<div class="ob-main">' + askRows +
      '<div class="ob-cur ' + ccur + '"><span>' + fmt(q.price) + '</span><span class="cur-pct">' + fmtPct(q.changePct) + '</span></div>' +
      bidRows + '</div>' +
    '<aside class="ob-right">' +
      '<div class="ob-kv"><span>고가</span><b class="up">' + fmt(q.high) + '</b></div>' +
      '<div class="ob-kv"><span>저가</span><b class="down">' + fmt(q.low) + '</b></div>' +
      '<div class="ob-kv"><span>거래량</span><b>' + fmt(q.vol) + '</b></div>' +
      '<div class="ob-kv"><span>거래대금</span><b>' + fmtTrValue(q.trValue) + '</b></div>' +
      '<div class="ob-kv"><span>체결강도</span><b class="' + (strength != null && strength >= 100 ? 'up' : 'down') + '">' + (strength != null ? fmtPct(strength) + '%' : '—') + '</b></div>' +
      '<div class="ob-tickhead"><span>체결가</span><span>체결량</span></div>' + (sideTicks || '<div class="ob-tick empty">최근 체결 없음</div>') +
    '</aside>' +
  '</div>' +
  '<div class="ob-sum">' +
    '<div class="ob-sum-top"><span>매도잔량 <b>' + fmt(ta) + '</b></span><span class="mid ' + (diff >= 0 ? 'down' : 'up') + '">' + (diff >= 0 ? '매도 +' + fmt(diff) : '매수 +' + fmt(-diff)) + '</span><span><b>' + fmt(tb) + '</b> 매수잔량</span></div>' +
    '<div class="ob-ratio"><i class="ask" style="width:' + pa.toFixed(1) + '%">' + pa.toFixed(1) + '%</i><i class="bid" style="width:' + pb.toFixed(1) + '%">' + pb.toFixed(1) + '%</i></div>' +
  '</div>';
}

/* ---------------- 일별 탭 ---------------- */
function signedQty(v) { v = Math.round(Number(v) || 0); if (v === 0) return '0'; return (v > 0 ? '+' : '') + fmt(v); }
function dailyHTML(code) {
  var sub = VIEW.dailySub;
  var h = '<div class="subtabs"><button data-act="daily-sub" data-sub="daily" class="' + (sub === 'daily' ? 'on' : '') + '">일별시세</button>' +
    '<button data-act="daily-sub" data-sub="investor" class="' + (sub === 'investor' ? 'on' : '') + '">투자자</button></div>';
  if (sub === 'daily') {
    var d = DAILY[code];
    var bars = d && d.bars;
    if (!bars) return h + '<div class="loading">일별 시세를 불러오는 중…<br><span class="spin"></span></div>';
    if (!bars.length) return h + '<div class="loading">일별 시세 데이터가 없습니다.</div>';
    var rows = bars.slice().reverse().slice(0, 80);
    var body = rows.map(function (b) {
      var c = dirClass(b.diff);
      return '<tr><td>' + ymdDash(b.d) + '</td><td class="' + c + '">' + fmt(b.c) + '</td>' +
        '<td class="' + c + '">' + (c === 'flat' ? '0' : arrow(b.diff) + ' ' + fmt(Math.abs(b.diff))) + '</td>' +
        '<td class="' + c + '">' + fmtPct(Math.abs(b.pct)) + '%</td><td class="vol">' + fmt(b.v) + '</td></tr>';
    }).join('');
    return h + '<table class="tbl daily-tbl"><colgroup><col style="width:18%"><col style="width:21%"><col style="width:23%"><col style="width:18%"><col style="width:20%"></colgroup>' +
      '<thead><tr><th>일자</th><th>종가</th><th>전일대비</th><th>등락률</th><th>거래량</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<div class="tbl-note">최근 ' + rows.length + '거래일 · 단위: 원·주</div>';
  }
  var inv = INVESTOR[code];
  if (!inv || !inv.rows) return h + '<div class="loading">투자자별 매매동향을 불러오는 중…<br><span class="spin"></span></div>';
  if (!inv.rows.length) return h + '<div class="loading">투자자 데이터가 없습니다.</div>';
  var body2 = inv.rows.map(function (r) {
    return '<tr><td>' + ymdDash(r.d) + '</td><td>' + fmt(r.c) + '</td>' +
      '<td class="' + dirClass(r.prsn) + '">' + signedQty(r.prsn) + '</td>' +
      '<td class="' + dirClass(r.frgn) + '">' + signedQty(r.frgn) + '</td>' +
      '<td class="' + dirClass(r.orgn) + '">' + signedQty(r.orgn) + '</td></tr>';
  }).join('');
  return h + '<table class="tbl inv-tbl"><colgroup><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup>' +
    '<thead><tr><th>일자</th><th>종가</th><th>개인</th><th>외국인</th><th>기관</th></tr></thead><tbody>' + body2 + '</tbody></table>' +
    '<div class="tbl-note">개인·외국인·기관 순매수 수량(주) · 당일 확정 수치는 장 종료 후 제공됩니다.</div>';
}

/* ---------------- 차트 탭 ---------------- */
function maSeries(bars, period) {
  var out = new Array(bars.length), sum = 0;
  for (var i = 0; i < bars.length; i++) {
    sum += bars[i].c;
    if (i >= period) sum -= bars[i - period].c;
    out[i] = i >= period - 1 ? sum / period : null;
  }
  return out;
}
function chartHTML(code) {
  var c = CHART[code];
  var bars = c && c.bars;
  if (!bars || !bars.length) return '<div class="loading">차트 데이터를 불러오는 중…<br><span class="spin"></span></div>';
  var nMap = { '1M': 22, '3M': 66, '6M': 130 };
  var n = nMap[VIEW.chartRange] || 66;
  var startIdx = Math.max(0, bars.length - n);
  var slice = bars.slice(startIdx);
  var ma5 = maSeries(bars, 5), ma20 = maSeries(bars, 20), ma60 = maSeries(bars, 60);
  var host = $('#detailBody');
  var W = Math.max(280, Math.min(820, ((host && host.clientWidth) || 362) - 8));
  var H = 336, padT = 10, padB = 22, padR = 50, padL = 4, volH = 52, gap = 10;
  var priceH = H - padT - padB - volH - gap;
  var minP = Infinity, maxP = -Infinity, maxV = 0, sumMin = Infinity, sumMax = -Infinity;
  for (var i = startIdx; i < bars.length; i++) {
    var b = bars[i];
    if (b.l < minP) minP = b.l; if (b.h > maxP) maxP = b.h; if (b.v > maxV) maxV = b.v;
    if (b.l < sumMin) sumMin = b.l; if (b.h > sumMax) sumMax = b.h;
    var arrs = [ma5[i], ma20[i], ma60[i]];
    for (var m = 0; m < 3; m++) { var v = arrs[m]; if (v != null) { if (v < minP) minP = v; if (v > maxP) maxP = v; } }
  }
  if (!(maxP > minP)) { maxP = (maxP || 1) * 1.01; minP = (minP || 1) * 0.99; }
  var padRg = (maxP - minP) * 0.04 || maxP * 0.01 || 1;
  minP -= padRg; maxP += padRg;
  var step = (W - padL - padR) / slice.length;
  var cw = Math.max(2, Math.min(12, step * 0.62));
  function X(idx) { return padL + idx * step + step / 2; }
  function Y(p) { return padT + (maxP - p) / (maxP - minP) * priceH; }
  var volTop = padT + priceH + gap;
  function YV(v) { return H - padB - (maxV > 0 ? v / maxV * volH : 0); }
  var parts = [];
  for (var g = 0; g <= 4; g++) {
    var gp = minP + (maxP - minP) * g / 4, gy = Y(gp);
    parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" stroke="#1e2637" stroke-dasharray="3 3" stroke-width="1"/>');
    parts.push('<text x="' + (W - 4) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="#7f8a9e">' + fmt(gp) + '</text>');
  }
  parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + volTop.toFixed(1) + '" y2="' + volTop.toFixed(1) + '" stroke="#1e2637" stroke-width="1"/>');
  for (var j = 0; j < slice.length; j++) {
    var bb = slice[j], x = X(j), up = bb.c >= bb.o;
    var col = up ? '#f04452' : '#3b82f6';
    var yO = Y(bb.o), yC = Y(bb.c), yH = Y(bb.h), yL = Y(bb.l);
    parts.push('<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + yH.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="1"/>');
    var top = Math.min(yO, yC), hh = Math.max(1, Math.abs(yC - yO));
    parts.push('<rect x="' + (x - cw / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + hh.toFixed(1) + '" fill="' + col + '" rx="0.6"/>');
    var vy = YV(bb.v);
    parts.push('<rect x="' + (x - cw / 2).toFixed(1) + '" y="' + vy.toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + (H - padB - vy).toFixed(1) + '" fill="' + col + '" opacity="0.42"/>');
  }
  var maDefs = [[ma5, '#f5b942', '5'], [ma20, '#ff7ad9', '20'], [ma60, '#4cc9f0', '60']];
  var lastVals = { '5': null, '20': null, '60': null };
  maDefs.forEach(function (md) {
    var arr = md[0], pts = [];
    for (var k = startIdx; k < bars.length; k++) {
      if (arr[k] != null) pts.push(X(k - startIdx).toFixed(1) + ',' + Y(arr[k]).toFixed(1));
      if (k === bars.length - 1 && arr[k] != null) lastVals[md[2]] = arr[k];
    }
    if (pts.length > 1) parts.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + md[1] + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>');
  });
  [0, Math.floor(slice.length / 2), slice.length - 1].forEach(function (idx, k) {
    var x = X(idx), anchor = k === 0 ? 'start' : (k === 2 ? 'end' : 'middle');
    parts.push('<text x="' + x.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + anchor + '" font-size="10" fill="#7f8a9e">' + ymdDash(slice[idx].d) + '</text>');
  });
  var lastC = bars[bars.length - 1].c;
  var baseC = startIdx > 0 ? bars[startIdx - 1].c : (bars[startIdx].o || bars[startIdx].c);
  var ret = baseC ? (lastC - baseC) / baseC * 100 : 0;
  var svg = '<svg class="chart-svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="일봉 캔들 차트">' + parts.join('') + '</svg>';
  var ranges = [['1M', '1개월'], ['3M', '3개월'], ['6M', '6개월']].map(function (r) {
    return '<button data-act="range" data-range="' + r[0] + '" class="' + (VIEW.chartRange === r[0] ? 'on' : '') + '">' + r[1] + '</button>';
  }).join('');
  function maTxt(v) { return v == null ? '—' : fmt(Math.round(v)); }
  return '<div class="chart-ctl"><div class="ranges">' + ranges + '</div>' +
    '<span class="chart-ret ' + dirClass(ret) + '">' + (VIEW.chartRange === '1M' ? '1개월' : VIEW.chartRange === '3M' ? '3개월' : '6개월') + ' ' + fmtSignedPct(ret) + '</span></div>' +
    '<div class="ma-legend"><span><i style="background:#f5b942"></i>MA5 ' + maTxt(lastVals['5']) + '</span>' +
    '<span><i style="background:#ff7ad9"></i>MA20 ' + maTxt(lastVals['20']) + '</span>' +
    '<span><i style="background:#4cc9f0"></i>MA60 ' + maTxt(lastVals['60']) + '</span></div>' +
    '<div class="chart-box">' + svg + '</div>' +
    '<div class="chart-foot">최근 ' + slice.length + '거래일 · 최고 ' + fmt(sumMax) + ' · 최저 ' + fmt(sumMin) + ' · 아래 막대는 거래량</div>';
}

/* ---------------- 체결 탭 ---------------- */
function ticksHTML(code) {
  var t = TICKS[code];
  if (!t || !t.rows) return '<div class="loading">체결 내역을 불러오는 중…<br><span class="spin"></span></div>';
  if (!t.rows.length) return '<div class="loading">표시할 체결 내역이 없습니다.</div>';
  var q = QUOTES[code] || {};
  var prev = q.prevClose || 0;
  var rows = t.rows.map(function (r) {
    var c = dirClass(prev ? (r.price - prev) : r.diff);
    var sc = (Number(r.strength) >= 100) ? 'up' : 'down';
    return '<div class="tk-row"><span class="tk-t">' + hmsLabel(r.t) + '</span><span class="tk-pr ' + c + '">' + fmt(r.price) + '</span>' +
      '<span class="tk-vol">' + fmt(r.vol) + '</span><span class="tk-str ' + sc + '">' + fmtPct(r.strength) + '%</span></div>';
  }).join('');
  var top = t.rows[0];
  return '<div class="tick-top">최근 체결 ' + t.rows.length + '건 · 현재 체결강도 <b class="' + (Number(top.strength) >= 100 ? 'up' : 'down') + '">' + fmtPct(top.strength) + '%</b></div>' +
    '<div class="tk-head"><span>체결시간</span><span>체결가</span><span>체결량</span><span>체결강도</span></div>' + rows;
}

/* ---------------- 매매 탭 ----------------
   매매정보는 지금 상세를 연 관심목록(listId) 전용이다 — 같은 종목코드라도 목록마다 보유·평단·실현손익·내역이 완전히 분리된다. */
function detailListId() {
  if (VIEW.detailLinked) return '';
  var dl = listById(VIEW.detailListId);
  if (dl && !dl.linkedStrategy) return dl.id;
  return firstManualListId();
}
function tradeHTML(code) {
  var q = QUOTES[code];
  var linked = VIEW.detailLinked;
  var dlistId = detailListId();
  var h = getHoldSafe(code, dlistId);
  var hv = holdingView(code, linked ? '' : dlistId);
  var sub = VIEW.tradeSub;
  /* 자동매매 연동 목록에서 연 종목 상세 — 보유현황은 auto-trader 기준(수동 매매 입력은 1·2번 목록에서) */
  if (linked && (sub === 'buy' || sub === 'sell')) { sub = 'hold'; VIEW.tradeSub = 'hold'; }
  var name = stockName(code);
  var priceVal = q ? q.price : '';
  var subs = linked
    ? [['hold', '보유현황'], ['trades', '매매내역'], ['realized', '실현손익']]
    : [['buy', '매수'], ['sell', '매도'], ['hold', '보유현황'], ['trades', '매매내역'], ['realized', '실현손익']];
  var html = '<div class="trade-tabs">' + subs.map(function (s) {
    return '<button data-act="trade-sub" data-sub="' + s[0] + '" class="' + (sub === s[0] ? 'on' : '') + '">' + s[1] + '</button>';
  }).join('') + '</div>';
  if (linked) {
    html += '<div class="link-note">' + (linked === 'safe' ? '🛡️' : '🔥') + ' 자동매매(' + linkedStrategyLabel(linked) + ') 보유 기준입니다 · 보유수량·매입단가는 auto-trader/state.json의 실전 계좌(live.positions)에서 자동 반영되며, 관심목록 1·2의 수동 매매기록은 그대로 유지됩니다.</div>';
  } else {
    var dlistName = listNameById(dlistId) || '관심목록';
    html += '<div class="list-note">🗂️ <b>' + esc(dlistName) + '</b> 관심목록 전용 매매정보입니다 <span class="dim">· 같은 종목이라도 다른 관심목록과 분리됩니다</span></div>';
  }
  html += '<div class="trade-head">' +
    '<div class="th-col"><span>종목</span><b>' + esc(name) + ' <small>(' + esc(code) + ')</small></b></div>' +
    '<div class="th-col right"><span>현재가</span><b data-live="price" class="price-live ' + (q ? dirClass(q.changePct) : '') + '">' + (q ? fmt(q.price) : '—') + '</b></div>' +
    '</div>';

  if (sub === 'buy') {
    html += '<div class="trade-sec-title">지금 보유내역</div>' +
      '<div class="trade-card">' +
        '<div class="frow"><label>수량</label><div class="ro-val">' + fmt(h.qty) + '주</div></div>' +
        '<div class="frow"><label>매수단가</label><div class="ro-val">' + (h.qty > 0 ? fmtPrice2(h.avg) : '0') + '</div></div>' +
        '<div class="frow"><label>매수금액</label><div class="ro-val">' + fmt(Math.round(h.qty * h.avg)) + '</div></div>' +
      '</div>' +
      '<div class="trade-sec-title">매수 정보 입력</div>' +
      '<div class="trade-card">' +
        '<div class="frow"><label for="buyQty">수량</label><input id="buyQty" type="number" inputmode="numeric" min="1" step="1" placeholder="0" autocomplete="off"><span class="unit">주</span></div>' +
        '<div class="frow"><label for="buyPrice">단가</label><input id="buyPrice" type="number" inputmode="numeric" min="1" step="1" value="' + priceVal + '" autocomplete="off"><span class="unit">원</span></div>' +
        '<div class="frow"><label for="buyDate">날짜</label><input id="buyDate" type="date" value="' + kstTodayStr() + '"></div>' +
        '<div class="frow"><label for="buyMemo">메모</label><input id="buyMemo" type="text" maxlength="40" placeholder="분할 매수 1차" autocomplete="off"></div>' +
      '</div>' +
      '<div class="fhint" id="buyPreview">수량과 단가를 입력하면 저장 후 평균 단가가 자동 계산됩니다.</div>' +
      '<button class="btn-primary" data-act="save-buy">매수 저장</button>';
  } else if (sub === 'sell') {
    var canSell = h.qty > 0;
    html += '<div class="trade-sec-title">지금 보유내역</div>' +
      '<div class="trade-card">' +
        '<div class="frow"><label>수량</label><div class="ro-val">' + fmt(h.qty) + '주</div></div>' +
        '<div class="frow"><label>매수단가</label><div class="ro-val">' + (h.qty > 0 ? fmtPrice2(h.avg) : '0') + '</div></div>' +
        '<div class="frow"><label>매수금액</label><div class="ro-val">' + fmt(Math.round(h.qty * h.avg)) + '</div></div>' +
      '</div>' +
      (canSell ? '' : '<div class="empty-box small">보유 중인 수량이 없어 매도할 수 없습니다.</div>') +
      '<div class="trade-sec-title">매도 정보 입력</div>' +
      '<div class="trade-card">' +
        '<div class="frow"><label for="sellQty">수량</label><input id="sellQty" type="number" inputmode="numeric" min="1" step="1" placeholder="0" autocomplete="off"' + (canSell ? '' : ' disabled') + '><button type="button" class="btn-mini" data-act="sell-all"' + (canSell ? '' : ' disabled') + '>전량</button><span class="unit">주</span></div>' +
        '<div class="frow"><label for="sellPrice">단가</label><input id="sellPrice" type="number" inputmode="numeric" min="1" step="1" value="' + priceVal + '" autocomplete="off"' + (canSell ? '' : ' disabled') + '><span class="unit">원</span></div>' +
        '<div class="frow"><label for="sellFee">수수료</label><input id="sellFee" type="number" inputmode="numeric" min="0" step="1" placeholder="0" autocomplete="off"' + (canSell ? '' : ' disabled') + '><span class="unit">원</span></div>' +
        '<div class="frow"><label for="sellTax">세금</label><input id="sellTax" type="number" inputmode="numeric" min="0" step="1" placeholder="0" autocomplete="off"' + (canSell ? '' : ' disabled') + '><span class="unit">원</span></div>' +
        '<div class="frow"><label for="sellDate">날짜</label><input id="sellDate" type="date" value="' + kstTodayStr() + '"' + (canSell ? '' : ' disabled') + '></div>' +
        '<div class="frow"><label for="sellMemo">메모</label><input id="sellMemo" type="text" maxlength="40" placeholder="목표가 도달 매도" autocomplete="off"' + (canSell ? '' : ' disabled') + '></div>' +
      '</div>' +
      '<div class="fhint" id="sellPreview">' + (canSell ? '보유 ' + fmt(h.qty) + '주 · 평균 단가 ' + fmtPrice2(h.avg) : '보유 중인 수량이 없습니다.') + '</div>' +
      '<div class="mini-actions"><button type="button" class="btn-mini" data-act="sell-fill-fee"' + (canSell ? '' : ' disabled') + '>기본 수수료(0.015%)·세금(0.18%) 자동 입력</button></div>' +
      '<button class="btn-primary sell" data-act="save-sell"' + (canSell ? '' : ' disabled') + '>매도 저장</button>';
  } else if (sub === 'hold') {
    if (!hv) {
      html += linked
        ? '<div class="empty-box">자동매매(' + linkedStrategyLabel(linked) + ') 보유 중인 수량이 없습니다.</div>'
        : '<div class="empty-box">보유 중인 수량이 없습니다.<br><span>매수 탭에서 매수 정보를 입력하면 보유현황이 자동 계산됩니다.</span></div>';
    } else {
      var hc = dirClass(hv.pnl);
      html += '<div class="trade-card">' +
        '<div class="frow"><label>보유수량</label><div class="ro-val">' + fmt(hv.qty) + '주</div></div>' +
        '<div class="frow"><label>매수단가</label><div class="ro-val">' + fmtPrice2(hv.avg) + '</div></div>' +
        '<div class="frow"><label>매수금액</label><div class="ro-val">' + fmt(hv.buyAmt) + '</div></div>' +
        '<div class="frow"><label>현재가</label><div class="ro-val ' + dirClass((q || {}).changePct) + '">' + fmt(hv.price) + '</div></div>' +
        '<div class="frow"><label>평가금액</label><div class="ro-val">' + fmt(hv.evalAmt) + '</div></div>' +
        '<div class="frow"><label>평가손익</label><div class="ro-val ' + hc + '">' + fmtWon(hv.pnl) + '</div></div>' +
        '<div class="frow"><label>수익률</label><div class="ro-val ' + hc + '">' + (hv.pct > 0 ? '+' : '') + fmtPct(hv.pct) + '%</div></div>' +
      '</div>' +
      '<div class="tbl-note">단위: 원' + (linked ? ' · 자동매매 실전 연동' + (AUTO.at ? ' · ' + timeAgo(AUTO.at) + ' 불러옴' : '') : '') + '</div>';
    }
  } else if (sub === 'trades') {
    var trs = STATE.trades.filter(function (t) { return t.listId === dlistId && t.code === code; }).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (Number(b.at) || 0) - (Number(a.at) || 0);
    });
    if (!trs.length) {
      html += '<div class="empty-box">매매 기록이 없습니다.<br><span>매수·매도 탭에서 기록을 남기면 여기에 쌓입니다.</span></div>';
    } else {
      html += '<div class="tl-list">' + trs.map(function (t) {
        var side = t.side === 'buy' ? '<span class="side buy">매수</span>' : '<span class="side sell">매도</span>';
        var amt = t.qty * t.price;
        return '<div class="tl-item"><div class="tl-top">' + side + '<span class="tl-date">' + esc(t.date) + '</span>' +
          '<span class="tl-amt">' + fmt(t.qty) + '주 × ' + fmt(t.price) + '</span>' +
          '<button class="tl-del" data-act="del-trade" data-id="' + esc(t.id) + '" title="이 기록 삭제" aria-label="이 기록 삭제">' + ICO.close + '</button></div>' +
          '<div class="tl-meta">' + fmt(amt) + (t.fee ? ' · 수수료 ' + fmt(t.fee) : '') + (t.tax ? ' · 세금 ' + fmt(t.tax) : '') + (t.memo ? ' · ' + esc(t.memo) : '') + '</div></div>';
      }).join('') + '</div>' +
        '<button class="btn-ghost danger wide" data-act="reset-trades" data-code="' + code + '">이 종목 매매내역 초기화</button>';
    }
  } else {
    var recs = getListRealized(dlistId, code).slice().reverse();
    if (!recs.length) {
      html += '<div class="empty-box">아직 매도(실현) 기록이 없습니다.<br><span>매도 탭에서 매도 정보를 입력하면 실현손익이 기록됩니다.</span></div>';
    } else {
      var total = 0;
      recs.forEach(function (r) { total += r.pnl; });
      html += '<div class="real-total"><span>총 실현손익</span><b class="' + dirClass(total) + '">' + fmtWon(total) + '</b><small>' + recs.length + '건</small></div>' +
        '<div class="real-list">' + recs.map(function (r) {
          var rc = dirClass(r.pnl);
          return '<div class="real-item"><div class="rl-top"><span class="rl-date">' + esc(r.date) + '</span><span class="rl-qty">' + fmt(r.qty) + '주 @ ' + fmt(r.price) + '</span>' +
            '<b class="' + rc + '">' + fmtWon(r.pnl) + ' <small>(' + (r.pct > 0 ? '+' : '') + fmtPct(r.pct) + '%)</small></b></div>' +
            '<div class="rl-meta">평균단가 ' + fmtPrice2(r.avg) + ' · 매도금액 ' + fmt(r.amount) + ((r.fee || r.tax) ? ' · 비용 ' + fmt(r.fee + r.tax) : '') + (r.memo ? ' · ' + esc(r.memo) : '') + '</div></div>';
        }).join('') + '</div>';
    }
  }
  return html;
}
function updateTradeLive() {
  if (VIEW.screen !== 'detail' || VIEW.detailTab !== 'trade') return;
  var code = VIEW.detailCode, q = QUOTES[code];
  if (!q) return;
  $$('[data-live="price"]').forEach(function (n) {
    n.textContent = fmt(q.price);
    n.className = 'price-live ' + dirClass(q.changePct);
  });
  if (VIEW.tradeSub === 'hold') { /* 보유현황의 현재가·평가손익은 다음 갱신에 반영 */ }
}
function updateTradePreview() {
  if (VIEW.screen !== 'detail') return;
  var code = VIEW.detailCode;
  var h = getHoldSafe(code, detailListId());
  var el = document.getElementById('buyPreview');
  if (el) {
    var qtyEl = document.getElementById('buyQty'), prEl = document.getElementById('buyPrice');
    var qty = Math.floor(num(qtyEl && qtyEl.value)), price = num(prEl && prEl.value);
    if (qty > 0 && price > 0) {
      var nq = h.qty + qty, navg = (h.qty * h.avg + qty * price) / nq;
      el.className = 'fhint';
      el.innerHTML = '저장 후 예상: <b>보유 ' + fmt(nq) + '주</b> · <b>평균 단가 ' + fmtPrice2(navg) + '</b>' +
        (h.qty > 0 ? ' <span class="dim">(기존 ' + fmt(h.qty) + '주 · 평균 ' + fmtPrice2(h.avg) + ')</span>' : '');
    } else if (el.getAttribute('data-err') !== '1') {
      el.className = 'fhint';
      el.textContent = '수량과 단가를 입력하면 저장 후 평균 단가가 자동 계산됩니다.';
    }
  }
  var el2 = document.getElementById('sellPreview');
  if (el2) {
    var sq = Math.floor(num((document.getElementById('sellQty') || {}).value));
    var sp = num((document.getElementById('sellPrice') || {}).value);
    var fee = num((document.getElementById('sellFee') || {}).value);
    var tax = num((document.getElementById('sellTax') || {}).value);
    if (h.qty <= 0) { el2.className = 'fhint'; el2.textContent = '보유 중인 수량이 없습니다.'; }
    else if (sq > 0 && sp > 0) {
      var net = (sp - h.avg) * sq - fee - tax;
      var cost = h.avg * sq;
      var pct = cost > 0 ? net / cost * 100 : 0;
      el2.className = 'fhint';
      el2.innerHTML = '예상 실현손익: <b class="' + dirClass(net) + '">' + fmtWon(net) + ' (' + (net > 0 ? '+' : '') + fmtPct(pct) + '%)</b> · 보유 ' + fmt(Math.max(0, h.qty - sq)) + '주' +
        (sq > h.qty ? ' · <span class="up">보유수량(' + fmt(h.qty) + '주)보다 많습니다</span>' : '');
    } else if (el2.getAttribute('data-err') !== '1') {
      el2.className = 'fhint';
      el2.textContent = '보유 ' + fmt(h.qty) + '주 · 평균 단가 ' + fmtPrice2(h.avg);
    }
  }
  updateTradeLive();
}
function afterTradeMutation(msg) {
  recomputeHoldings();
  markDirty();
  renderAll();
  if (msg) showToast(msg);
}
function saveTrade(side) {
  var code = VIEW.detailCode; if (!code) return;
  if (VIEW.detailLinked) { showToast('자동매매 연동 종목은 관심목록 1·2에서 매매 기록을 남겨 주세요'); return; }
  var dlistId = detailListId();
  var dlistName = listNameById(dlistId);
  var name = stockName(code);
  var h = getHoldSafe(code, dlistId);
  if (side === 'buy') {
    var qty = Math.floor(num(($('#buyQty') || {}).value));
    var price = num(($('#buyPrice') || {}).value);
    var date = ($('#buyDate') || {}).value || kstTodayStr();
    var memo = (($('#buyMemo') || {}).value || '').trim();
    var bp = $('#buyPreview');
    if (!(qty > 0)) { showToast('매수 수량을 1주 이상 입력하세요'); if (bp) { bp.className = 'fhint err'; bp.textContent = '수량을 1주 이상 입력하세요.'; bp.setAttribute('data-err', '1'); } return; }
    if (!(price > 0)) { showToast('매수 단가를 입력하세요'); if (bp) { bp.className = 'fhint err'; bp.textContent = '단가를 입력하세요.'; bp.setAttribute('data-err', '1'); } return; }
    STATE.trades.push({ id: newId('t'), listId: dlistId, code: code, name: name, side: 'buy', qty: qty, price: price, fee: 0, tax: 0, date: date, memo: memo, at: Date.now() });
    afterTradeMutation('매수 저장 · ' + name + ' ' + fmt(qty) + '주 @ ' + fmt(price) + (dlistName ? ' · ' + dlistName : ''));
  } else {
    var sqty = Math.floor(num(($('#sellQty') || {}).value));
    var sprice = num(($('#sellPrice') || {}).value);
    var fee = num(($('#sellFee') || {}).value);
    var tax = num(($('#sellTax') || {}).value);
    var sdate = ($('#sellDate') || {}).value || kstTodayStr();
    var smemo = (($('#sellMemo') || {}).value || '').trim();
    var sp = $('#sellPreview');
    if (!(h.qty > 0)) { showToast('보유 중인 수량이 없어 매도할 수 없습니다'); return; }
    if (!(sqty > 0)) { showToast('매도 수량을 1주 이상 입력하세요'); if (sp) { sp.className = 'fhint err'; sp.textContent = '수량을 1주 이상 입력하세요.'; sp.setAttribute('data-err', '1'); } return; }
    if (sqty > h.qty) { showToast('보유수량(' + fmt(h.qty) + '주)보다 많이 매도할 수 없습니다'); if (sp) { sp.className = 'fhint err'; sp.innerHTML = '보유수량(' + fmt(h.qty) + '주)보다 많이 매도할 수 없습니다.'; sp.setAttribute('data-err', '1'); } return; }
    if (!(sprice > 0)) { showToast('매도 단가를 입력하세요'); if (sp) { sp.className = 'fhint err'; sp.textContent = '단가를 입력하세요.'; sp.setAttribute('data-err', '1'); } return; }
    var id = newId('t');
    STATE.trades.push({ id: id, listId: dlistId, code: code, name: name, side: 'sell', qty: sqty, price: sprice, fee: fee, tax: tax, date: sdate, memo: smemo, at: Date.now() });
    recomputeHoldings();
    var rec = null;
    var rlist = getListHold(dlistId).realized;
    for (var i = 0; i < rlist.length; i++) if (rlist[i].id === id) rec = rlist[i];
    markDirty(); renderAll();
    showToast('매도 저장 · ' + name + ' ' + fmt(sqty) + '주 · 실현손익 ' + (rec ? fmtWon(rec.pnl) : '0'));
  }
}
function deleteTrade(id) {
  openConfirm('매매 기록 삭제', '이 매매 기록을 삭제할까요? 보유수량·평균단가·실현손익이 다시 계산됩니다.', '삭제', function () {
    STATE.trades = STATE.trades.filter(function (t) { return t.id !== id; });
    afterTradeMutation('매매 기록을 삭제했습니다');
  }, true);
}
function resetTrades(code) {
  var listId = detailListId();
  var lname = listNameById(listId) || '이 관심목록';
  openConfirm('매매내역 초기화', "'" + lname + "'의 " + stockName(code) + ' 매매 기록을 모두 지울까요? 이 관심목록의 보유수량과 실현손익만 사라지고 다른 관심목록의 기록은 유지됩니다.', '초기화', function () {
    STATE.trades = STATE.trades.filter(function (t) { return !(t.listId === listId && t.code === code); });
    afterTradeMutation(stockName(code) + ' 매매내역을 초기화했습니다');
  }, true);
}

/* =========================================================================
   시트(바텀시트) — 관심목록 관리 · 검색 · 정렬 · 이동 · 빠른 전환 · 설정
   ========================================================================= */
function sheetHead(title) {
  return '<div class="sheet-head"><h3>' + title + '</h3><button class="ibtn" data-act="close-sheet" aria-label="닫기">' + ICO.close + '</button></div>';
}
function openSheet(name, arg) {
  VIEW.sheet = name; VIEW.sheetArg = arg || null;
  if (name !== 'lists') VIEW.listEditId = null;
  renderSheet();
  var sb = $('#sheetBack'); if (sb) sb.hidden = false;
  document.body.classList.add('sheet-open');
}
function closeSheet() {
  var was = VIEW.sheet;
  VIEW.sheet = ''; VIEW.sheetArg = null; VIEW.listEditId = null;
  var sb = $('#sheetBack'); if (sb) sb.hidden = true;
  document.body.classList.remove('sheet-open');
  if (was === 'settings') {
    /* 저장하지 않은 테스트용 임시값은 버린다 */
    loadSettings(); KIS.token = ''; KIS.tokenKey = '';
    if (VIEW.screen === 'list') renderListTop();
  }
}
function renderSheet() {
  var host = $('#sheet'); if (!host || !VIEW.sheet) return;
  var html = '';
  if (VIEW.sheet === 'lists') html = sheetListsHTML();
  else if (VIEW.sheet === 'search') html = sheetSearchHTML();
  else if (VIEW.sheet === 'sort') html = sheetSortHTML();
  else if (VIEW.sheet === 'move') html = sheetMoveHTML(VIEW.sheetArg);
  else if (VIEW.sheet === 'switch') html = sheetSwitchHTML();
  else if (VIEW.sheet === 'settings') html = sheetSettingsHTML();
  host.innerHTML = html;
  if (VIEW.sheet === 'lists' && VIEW.listEditId) {
    var inp = $('#lmRename');
    if (inp) setTimeout(function () { inp.focus(); inp.select(); }, 30);
  }
  if (VIEW.sheet === 'search') {
    renderSearchResults();
    var si = $('#searchInput');
    if (si) setTimeout(function () { try { si.focus(); } catch (e) { } }, 30);
  }
  host.scrollTop = 0;
}

function sheetListsHTML() {
  var h = sheetHead('관심목록 관리');
  h += '<div class="lm-list">';
  STATE.lists.forEach(function (l, idx) {
    var editing = VIEW.listEditId === l.id;
    if (editing) {
      h += '<div class="lm-row on editing"><input class="inp lm-inp" id="lmRename" value="' + esc(l.name) + '" maxlength="24" autocomplete="off">' +
        '<button class="btn-mini primary" data-act="list-rename-ok" data-id="' + l.id + '">저장</button>' +
        '<button class="btn-mini" data-act="list-rename-cancel">취소</button></div>';
    } else {
      var lkL = l.linkedStrategy || '';
      h += '<div class="lm-row' + (l.id === STATE.activeListId ? ' on' : '') + (lkL ? ' linked' : '') + '" data-id="' + l.id + '">' +
        '<button type="button" class="lm-handle' + (lkL ? ' off' : '') + '" aria-label="' + esc(l.name) + ' 순서 변경 — 드래그" title="' + (lkL ? '자동매매 연동 목록은 순서가 고정됩니다' : '드래그해서 관심목록 순서 변경') + '"' + (lkL ? ' disabled' : '') + '>' + ICO.grip + '</button>' +
        '<button class="lm-pick" data-act="list-select" data-id="' + l.id + '"><span class="lm-name">' + esc(l.name) + (lkL ? ' <span class="lk-badge">' + (lkL === 'safe' ? '🛡️ 실전 안전형' : '🔥 실전 위험형') + '</span>' : '') + '</span>' +
        '<span class="lm-cnt">' + l.items.length + '종목</span>' + (l.id === STATE.activeListId ? '<span class="lm-check">' + ICO.check + '</span>' : '') + '</button>' +
        '<button class="ibtn sm" data-act="list-rename" data-id="' + l.id + '" title="이름 변경" aria-label="이름 변경">' + ICO.edit + '</button>' +
        '<button class="ibtn sm" data-act="list-up" data-id="' + l.id + '" title="위로" aria-label="위로"' + (idx === 0 || lkL ? ' disabled' : '') + '>' + ICO.up + '</button>' +
        '<button class="ibtn sm" data-act="list-down" data-id="' + l.id + '" title="아래로" aria-label="아래로"' + (idx === STATE.lists.length - 1 || lkL ? ' disabled' : '') + '>' + ICO.down + '</button>' +
        '<button class="ibtn sm danger" data-act="list-delete" data-id="' + l.id + '" title="삭제" aria-label="삭제"' + (lkL ? ' disabled' : '') + '>' + ICO.trash + '</button>' +
        '</div>';
    }
  });
  h += '</div>';
  h += '<div class="lm-new"><input class="inp" id="newListName" placeholder="새 관심목록 이름 (예: 배당주·반도체)" maxlength="24" autocomplete="off">' +
    '<button class="btn-ghost" data-act="list-add">' + ICO.plus + ' 새 관심목록 추가</button></div>';
  h += '<div class="sheet-foot"><span class="sync-line">' + esc(syncStatusInfo().text) + '</span>' +
    '<button class="btn-ghost" data-act="open-settings">' + ICO.cloud + ' 연결·동기화 설정</button></div>';
  return h;
}

function sheetSearchHTML() {
  return '<div class="sheet-head"><h3>종목 검색·추가</h3><button class="ibtn" data-act="close-sheet" aria-label="닫기">' + ICO.close + '</button></div>' +
    '<div class="search-box"><span class="sq">' + ICO.search + '</span><input id="searchInput" class="inp" placeholder="종목명 또는 6자리 종목코드 (예: NAVER, 005930)" autocomplete="off" spellcheck="false" value="' + esc(VIEW.searchQ) + '"></div>' +
    '<div class="search-meta" id="searchMeta"></div>' +
    '<div id="searchResults" class="sr-list"></div>';
}
var POPULAR_CODES = ['005930', '000660', '035420', '035720', '373220', '005380', '000270', '068270', '128940', '207940', '105560', '012450', '051910', '006400', '068760', '376300', '323410', '377300', '042660', '011070'];
function searchMatches(q) {
  var norm = q.toLowerCase().replace(/\s+/g, '');
  var qd = q.replace(/\s+/g, '');
  var out = [];
  DICT.forEach(function (it) {
    var nm = it.name.toLowerCase().replace(/\s+/g, '');
    if (!norm || nm.indexOf(norm) >= 0 || (qd && it.code.indexOf(qd) === 0)) out.push(it);
  });
  out.sort(function (a, b) {
    if (!norm) return b.mc - a.mc;
    var an = a.name.toLowerCase().replace(/\s+/g, ''), bn = b.name.toLowerCase().replace(/\s+/g, '');
    var sa = an.indexOf(norm) === 0 ? 0 : (an.indexOf(norm) > 0 ? 1 : 2);
    var sb = bn.indexOf(norm) === 0 ? 0 : (bn.indexOf(norm) > 0 ? 1 : 2);
    if (sa !== sb) return sa - sb;
    return b.mc - a.mc;
  });
  return out.slice(0, 60);
}
function btnAddHTML(code, inList) {
  if (inList) return '<span class="added">추가됨 ' + ICO.check + '</span>';
  return '<button class="btn-add" data-act="stock-add" data-code="' + code + '">' + ICO.plus + ' 추가</button>';
}
function renderSearchResults() {
  var host = $('#searchResults'); if (!host) return;
  var q = (VIEW.searchQ || '').trim();
  var list = activeList();
  var qd = q.replace(/\s+/g, '');
  var code6 = /^\d{6}$/.test(qd) ? qd : '';
  var meta = $('#searchMeta');
  var rows = [];
  if (code6) {
    var known = DICT_BY_CODE[code6];
    var inList = list.items.some(function (it) { return it.code === code6; });
    rows.push('<div class="sr sr-code"><div><div class="sr-name">' + (known ? esc(known.name) : '종목코드 ' + code6) + '</div>' +
      '<div class="sr-sub">' + code6 + (known ? ' · ' + known.market : ' · 내장 목록에 없는 코드') + (kisConfigured() ? ' · KIS에서 종목명을 확인해 추가' : ' · 샘플 이름으로 추가') + '</div></div>' +
      (inList ? '<span class="added">추가됨 ' + ICO.check + '</span>' : '<button class="btn-add" data-act="add-code" data-code="' + code6 + '">' + ICO.plus + ' ' + (kisConfigured() ? 'KIS 조회 후 추가' : '코드로 추가') + '</button>') +
      '</div>');
  }
  var matches = q ? searchMatches(q) : POPULAR_CODES.map(function (c) {
    var d = DICT_BY_CODE[c];
    return d || { code: c, name: stockName(c), market: stockMarket(c), mc: 0 };
  });
  matches.forEach(function (it) {
    if (code6 && it.code === code6) return;
    var qq = QUOTES[it.code];
    var has = list.items.some(function (x) { return x.code === it.code; });
    rows.push('<div class="sr"><div><div class="sr-name">' + esc(it.name) + '</div>' +
      '<div class="sr-sub">' + it.code + ' · ' + (it.market || 'KOSPI') + (qq ? ' · ' + fmt(qq.price) : '') + '</div></div>' +
      btnAddHTML(it.code, has) + '</div>');
  });
  if (!rows.length) rows.push('<div class="sr-empty">검색 결과가 없습니다. 6자리 종목코드를 직접 넣으면 조회해서 추가할 수 있습니다.</div>');
  if (meta) meta.textContent = q ? ("'" + q + "' 검색 결과 " + matches.length + '개' + (code6 ? ' · 코드 직접 조회 포함' : '')) : ('주요 종목 · 내장 종목 ' + DICT.length + '개 (종목명·코드 검색)');
  host.innerHTML = rows.join('');
}
function addStock(code, nameOverride) {
  var list = activeList(); if (!list) return;
  if (list.linkedStrategy) { showToast('자동매매 연동 목록은 자동으로 채워집니다 — 일반 관심목록에 추가하세요'); return; }
  if (list.items.some(function (it) { return it.code === code; })) { showToast('이미 이 관심목록에 있습니다'); return; }
  list.items.push({ code: code, name: nameOverride || stockName(code) });
  markDirty(); renderAll(); renderSearchResults();
  showToast("'" + list.name + "'에 " + stockName(code, nameOverride) + ' 추가');
  refreshAll('stock-add');
}
function addByCode(code) {
  var list = activeList(); if (!list) return;
  if (list.linkedStrategy) { showToast('자동매매 연동 목록은 자동으로 채워집니다 — 일반 관심목록에 추가하세요'); return; }
  if (list.items.some(function (it) { return it.code === code; })) { showToast('이미 이 관심목록에 있습니다'); return; }
  if (kisConfigured()) {
    var btn = $('#searchResults [data-act="add-code"]');
    if (btn) { btn.disabled = true; btn.textContent = '조회 중…'; }
    fetchQuoteKis(code).then(function (q) {
      var nm = q.name || ('종목 ' + code);
      NAME_OVERRIDE[code] = nm; QUOTES[code] = q;
      addStock(code, nm);
    }, function (err) {
      showToast('종목 조회 실패 — ' + ((err && err.message) || err));
      if (btn) { btn.disabled = false; btn.innerHTML = ICO.plus + ' KIS 조회 후 추가'; }
    });
  } else {
    addStock(code, '종목 ' + code);
  }
}
function sheetSortHTML() {
  var labels = { 'default': '기본순 (내가 정한 순서)', 'change': '등락률순', 'profit': '수익률순 (보유 종목 우선)', 'name': '종목명순' };
  var h = sheetHead('정렬');
  h += '<div class="sort-list">' + ['default', 'change', 'profit', 'name'].map(function (k) {
    return '<button class="sort-row' + (STATE.ui.sort === k ? ' on' : '') + '" data-act="set-sort" data-sort="' + k + '"><span>' + labels[k] + '</span>' + (STATE.ui.sort === k ? ICO.check : '') + '</button>';
  }).join('') + '</div>';
  return h;
}
function sheetMoveHTML(code) {
  var cur = activeList();
  var h = sheetHead('다른 관심목록으로 이동');
  h += '<div class="move-target">' + esc(stockName(code)) + ' <small>(' + esc(code) + ')</small> <span class="dim">← ' + esc(cur ? cur.name : '') + '</span></div>';
  var others = STATE.lists.filter(function (l) { return l.id !== cur.id && !l.linkedStrategy; });
  if (!others.length) {
    h += '<div class="empty-box small">다른 관심목록이 없습니다.<br>먼저 [관심목록 관리]에서 새 목록을 추가하세요.</div>';
    h += '<div class="sheet-foot"><button class="btn-ghost" data-act="open-list-menu">관심목록 관리 열기</button></div>';
  } else {
    h += '<div class="lm-list">' + others.map(function (l) {
      var has = l.items.some(function (it) { return it.code === code; });
      return '<button class="lm-row pick" data-act="move-to" data-id="' + l.id + '" data-code="' + code + '"><span class="lm-pick"><span class="lm-name">' + esc(l.name) + '</span><span class="lm-cnt">' + l.items.length + '종목' + (has ? ' · 이미 있음' : '') + '</span></span>' + ICO.move + '</button>';
    }).join('') + '</div>';
  }
  return h;
}
function sheetSwitchHTML() {
  var list = activeList();
  var cur = VIEW.detailCode;
  var items = list ? list.items.slice() : [];
  var h = sheetHead('종목 빠른 전환 <small class="dim">' + esc(list ? list.name : '') + '</small>');
  if (!items.length) h += '<div class="empty-box small">현재 관심목록이 비어 있습니다.</div>';
  else h += '<div class="switch-list">' + items.map(function (it) {
    var q = QUOTES[it.code];
    var on = it.code === cur;
    return '<button class="sw-row' + (on ? ' on' : '') + '" data-act="switch-stock" data-code="' + it.code + '"><span class="sw-name">' + esc(stockName(it.code, it.name)) + '</span>' +
      '<span class="sw-pr ' + (q ? dirClass(q.changePct) : '') + '">' + (q ? fmt(q.price) : '—') + '</span></button>';
  }).join('') + '</div>';
  return h;
}

/* ---------------- 관심목록 관리 · 페이지 전환 · 순서 조절 동작 ---------------- */
var LIST_SLIDE_T = null;
var DRAG = { active: false, el: null, handle: null, pointerId: null, startY: 0, lastY: 0, moved: false, timer: null };
var LDRAG = { active: false, el: null, handle: null, pointerId: null, startY: 0, lastY: 0, moved: false, timer: null };
var SWIPE = { active: false, pointerId: null, startX: 0, startY: 0, dx: 0, dy: 0, horiz: false };
var SUPPRESS_CLICK_UNTIL = 0;

function setActiveList(id, opts) {
  if (!STATE.lists.some(function (l) { return l.id === id; })) return false;
  opts = opts || {};
  STATE.activeListId = id; VIEW.editMode = false;
  recomputeHoldings();
  markDirty();
  if (!opts.keepSheet) closeSheet();
  renderAll();
  refreshAll('list-switch');
  var al = activeList();
  if (al && al.linkedStrategy && autoLinkEnabled() && Date.now() - AUTO.at > 15000) fetchAutoTrader(false);
  if (opts.scroll !== false) window.scrollTo(0, 0);
  return true;
}
function resetRowsMotion() {
  var host = $('#listRows'); if (!host) return;
  host.classList.remove('swiping', 'slide-next', 'slide-prev');
  host.style.transition = 'none';
  host.style.transform = '';
  host.style.opacity = '';
  void host.offsetWidth;
  host.style.transition = '';
}
function applyListSwitch(idx, dir, opts) {
  opts = opts || {};
  var list = STATE.lists[idx]; if (!list) return false;
  resetRowsMotion();
  var ok = setActiveList(list.id, { scroll: opts.scroll !== false });
  if (!ok) return false;
  var host = $('#listRows');
  if (host) {
    if (LIST_SLIDE_T) clearTimeout(LIST_SLIDE_T);
    host.classList.add(dir >= 0 ? 'slide-next' : 'slide-prev');
    LIST_SLIDE_T = setTimeout(function () {
      host.classList.remove('slide-next', 'slide-prev'); LIST_SLIDE_T = null;
    }, 260);
  }
  if (opts.toast !== false) showToast('관심목록 ' + (idx + 1) + '/' + STATE.lists.length + ' · ' + list.name);
  return true;
}
/* 왼쪽 스와이프(다음) = dir +1, 오른쪽 스와이프(이전) = dir -1 · 끝에서는 처음/끝으로 순환 */
function switchListByOffset(dir, opts) {
  if (!STATE.lists || STATE.lists.length < 2) return false;
  var n = STATE.lists.length;
  var cur = currentListIndex();
  var j = ((cur + dir) % n + n) % n;
  if (j === cur) return false;
  return applyListSwitch(j, dir >= 0 ? 1 : -1, opts);
}
function switchListByIndex(idx) {
  if (!STATE.lists || STATE.lists.length < 2) return false;
  var n = STATE.lists.length;
  idx = ((idx % n) + n) % n;
  var cur = currentListIndex();
  if (idx === cur) return false;
  return applyListSwitch(idx, idx > cur ? 1 : -1);
}
function selectList(id) {
  if (!STATE.lists.some(function (l) { return l.id === id; })) return;
  resetRowsMotion();
  setActiveList(id);
}
function addNewList() {
  var inp = $('#newListName');
  var name = ((inp && inp.value) || '').trim() || ('관심목록' + (STATE.lists.length + 1));
  if (STATE.lists.some(function (l) { return l.name === name; })) { showToast('같은 이름의 관심목록이 이미 있습니다'); return; }
  var id = newId('l');
  STATE.lists.push({ id: id, name: name.slice(0, 24), items: [] });
  STATE.lists = ensureLinkedLists(STATE.lists);
  STATE.activeListId = id; VIEW.editMode = false;
  recomputeHoldings();
  markDirty(); renderAll(); renderSheet();
  showToast("'" + name + "' 관심목록을 만들었습니다");
  refreshAll('list-add');
}
function renameListOk() {
  var id = VIEW.listEditId;
  var inp = $('#lmRename');
  var name = ((inp && inp.value) || '').trim();
  if (!name) { showToast('이름을 입력하세요'); return; }
  var l = STATE.lists.filter(function (x) { return x.id === id; })[0];
  if (!l) return;
  l.name = name.slice(0, 24); VIEW.listEditId = null;
  markDirty(); renderAll(); renderSheet();
}
function deleteList(id) {
  var l = STATE.lists.filter(function (x) { return x.id === id; })[0]; if (!l) return;
  if (l.linkedStrategy) { showToast('자동매매 연동 목록은 삭제할 수 없습니다'); return; }
  if (STATE.lists.filter(function (x) { return !x.linkedStrategy; }).length <= 1) { showToast('관심목록은 최소 1개가 필요합니다'); return; }
  openConfirm('관심목록 삭제', "'" + l.name + "' (" + l.items.length + '종목)을 삭제할까요? 이 관심목록의 매매기록도 함께 삭제되며, 다른 관심목록의 매매기록은 그대로 남습니다.', '삭제', function () {
    STATE.lists = STATE.lists.filter(function (x) { return x.id !== id; });
    STATE.trades = STATE.trades.filter(function (t) { return t.listId !== id; });
    STATE.lists = ensureLinkedLists(STATE.lists);
    if (!STATE.lists.some(function (x) { return x.id === STATE.activeListId; })) STATE.activeListId = STATE.lists[0].id;
    if (VIEW.listEditId === id) VIEW.listEditId = null;
    recomputeHoldings();
    markDirty(); renderAll(); if (VIEW.sheet === 'lists') renderSheet();
    showToast("'" + l.name + "' 관심목록을 삭제했습니다");
    refreshAll('list-del');
  }, true);
}
function moveList(id, dir) {
  var idx = -1;
  for (var i = 0; i < STATE.lists.length; i++) if (STATE.lists[i].id === id) idx = i;
  var j = idx + dir;
  if (idx < 0 || j < 0 || j >= STATE.lists.length) return;
  if (STATE.lists[idx].linkedStrategy || STATE.lists[j].linkedStrategy) { showToast('자동매매 연동 목록은 3·4번에 고정됩니다'); return; }
  var tmp = STATE.lists[idx]; STATE.lists[idx] = STATE.lists[j]; STATE.lists[j] = tmp;
  STATE.lists = ensureLinkedLists(STATE.lists);
  var sheetEl = $('#sheet'); var st = sheetEl ? sheetEl.scrollTop : 0;
  markDirty(); renderAll(); renderSheet();
  if (sheetEl) sheetEl.scrollTop = st;
  showToast('관심목록 순서를 바꿨습니다 (' + (j + 1) + '/' + STATE.lists.length + ')');
}
function removeFromActive(code) {
  var list = activeList(); if (!list) return;
  if (list.linkedStrategy) { showToast('자동매매 연동 목록은 자동으로 관리됩니다'); return; }
  list.items = list.items.filter(function (it) { return it.code !== code; });
  markDirty(); renderAll(); showToast(stockName(code) + '을(를) ' + list.name + '에서 뺐습니다');
  refreshAll('row-del');
}
function moveStockTo(code, targetId) {
  var src = activeList();
  var target = STATE.lists.filter(function (l) { return l.id === targetId; })[0];
  if (!src || !target) return;
  if (src.linkedStrategy || target.linkedStrategy) { showToast('자동매매 연동 목록에는 종목을 옮겨 담을 수 없습니다'); return; }
  src.items = src.items.filter(function (it) { return it.code !== code; });
  if (!target.items.some(function (it) { return it.code === code; })) target.items.push({ code: code, name: stockName(code) });
  markDirty(); closeSheet(); renderAll(); refreshAll('move');
  showToast(stockName(code) + ' → ' + target.name + '으로 옮겼습니다');
}

/* ---------------- 종목 순서 조절 — ↑↓ 버튼 · 드래그(터치·마우스) ---------------- */
function ensureManualOrder() {
  if (STATE.ui && STATE.ui.sort !== 'default') { STATE.ui.sort = 'default'; return true; }
  return false;
}
function moveStockOrder(code, dir) {
  var list = activeList(); if (!list) return;
  var idx = -1;
  for (var i = 0; i < list.items.length; i++) if (list.items[i].code === code) idx = i;
  var j = idx + dir;
  if (idx < 0 || j < 0 || j >= list.items.length) return;
  var it = list.items.splice(idx, 1)[0];
  list.items.splice(j, 0, it);
  var switched = ensureManualOrder();
  markDirty(); renderListTop(); renderListRows(); renderSumBar();
  showToast(stockName(code) + ' ' + (dir < 0 ? '위로' : '아래로') + ' 이동 (' + (j + 1) + '/' + list.items.length + ')' + (switched ? ' · 기본순으로 전환' : ''));
  var btn = document.querySelector('#listRows [data-act="row-' + (dir < 0 ? 'up' : 'down') + '"][data-code="' + code + '"]');
  if (btn && btn.disabled) btn = document.querySelector('#listRows [data-act="row-' + (dir < 0 ? 'down' : 'up') + '"][data-code="' + code + '"]');
  if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) { } }
}
function autoScrollForDrag(clientY, scroller) {
  var edge = 70;
  if (scroller) {
    var r = scroller.getBoundingClientRect();
    if (clientY < r.top + edge) scroller.scrollTop -= Math.max(4, (r.top + edge - clientY) / 3);
    else if (clientY > r.bottom - edge) scroller.scrollTop += Math.max(4, (clientY - (r.bottom - edge)) / 3);
  } else {
    var vh = window.innerHeight || 800;
    if (clientY < edge + 60) window.scrollBy(0, -Math.max(4, (edge + 60 - clientY) / 3));
    else if (clientY > vh - edge) window.scrollBy(0, Math.max(4, (clientY - (vh - edge)) / 3));
  }
}
function stockDragMoveAt(y) {
  var el = DRAG.el; if (!el || !el.parentNode) return;
  var host = el.parentNode, guard = 0, moved = true;
  while (moved && guard++ < 80) {
    moved = false;
    var rows = $$('#listRows .row');
    var cur = rows.indexOf(el);
    if (cur < 0) break;
    var prev = rows[cur - 1], next = rows[cur + 1];
    if (prev && y < prev.getBoundingClientRect().top + prev.offsetHeight * 0.5) { host.insertBefore(el, prev); moved = true; continue; }
    if (next && y > next.getBoundingClientRect().top + next.offsetHeight * 0.5) { host.insertBefore(el, next.nextSibling); moved = true; continue; }
  }
}
function startStockDrag(e, handle) {
  var el = handle.closest('.row'); if (!el) return;
  DRAG.active = true; DRAG.el = el; DRAG.handle = handle; DRAG.pointerId = e.pointerId;
  DRAG.startY = e.clientY; DRAG.lastY = e.clientY; DRAG.moved = false;
  try { handle.setPointerCapture(e.pointerId); } catch (err) { }
  el.classList.add('dragging');
  document.body.classList.add('row-dragging');
  if (DRAG.timer) clearInterval(DRAG.timer);
  DRAG.timer = setInterval(function () {
    if (!DRAG.active) return;
    autoScrollForDrag(DRAG.lastY, null);
    stockDragMoveAt(DRAG.lastY);
  }, 70);
}
function moveStockDrag(e) {
  if (e.cancelable) e.preventDefault();
  DRAG.lastY = e.clientY;
  if (Math.abs(e.clientY - DRAG.startY) > 6) DRAG.moved = true;
  autoScrollForDrag(DRAG.lastY, null);
  stockDragMoveAt(DRAG.lastY);
}
function endStockDrag(e) {
  if (DRAG.timer) { clearInterval(DRAG.timer); DRAG.timer = null; }
  var el = DRAG.el, moved = DRAG.moved, handle = DRAG.handle, pid = DRAG.pointerId;
  DRAG.active = false; DRAG.el = null; DRAG.handle = null; DRAG.pointerId = null; DRAG.moved = false;
  try { if (handle && handle.releasePointerCapture) handle.releasePointerCapture(pid); } catch (err) { }
  if (el) el.classList.remove('dragging');
  document.body.classList.remove('row-dragging');
  if (!moved) return;
  SUPPRESS_CLICK_UNTIL = Date.now() + 250;
  var list = activeList(); if (!list || list.linkedStrategy) { renderListRows(); return; }
  var order = $$('#listRows .row').map(function (r) { return r.getAttribute('data-code'); });
  var byCode = {}; list.items.forEach(function (it) { byCode[it.code] = it; });
  var next = [];
  order.forEach(function (c) { if (byCode[c] && next.indexOf(byCode[c]) < 0) next.push(byCode[c]); });
  list.items.forEach(function (it) { if (next.indexOf(it) < 0) next.push(it); });
  var changed = next.some(function (it, i) { return !list.items[i] || list.items[i].code !== it.code; });
  if (!changed) { renderListRows(); return; }
  list.items = next;
  var switched = ensureManualOrder();
  markDirty(); renderListTop(); renderListRows(); renderSumBar();
  showToast(switched ? '순서를 저장했습니다 · 기본순으로 전환' : '종목 순서를 저장했습니다');
}

/* ---------------- 관심목록 페이지 순서 드래그(관심목록 관리 시트) ---------------- */
function listDragMoveAt(y) {
  var el = LDRAG.el; if (!el || !el.parentNode) return;
  var host = el.parentNode, guard = 0, moved = true;
  while (moved && guard++ < 60) {
    moved = false;
    var rows = $$('.lm-row[data-id]', host);
    var cur = rows.indexOf(el);
    if (cur < 0) break;
    var prev = rows[cur - 1], next = rows[cur + 1];
    if (prev && y < prev.getBoundingClientRect().top + prev.offsetHeight * 0.45) { host.insertBefore(el, prev); moved = true; continue; }
    if (next && y > next.getBoundingClientRect().top + next.offsetHeight * 0.55) { host.insertBefore(el, next.nextSibling); moved = true; continue; }
  }
}
function startListDrag(e, handle) {
  var el = handle.closest('.lm-row');
  if (!el || !el.getAttribute('data-id') || STATE.lists.length < 2) return;
  if (handle.disabled || el.classList.contains('linked')) return;
  LDRAG.active = true; LDRAG.el = el; LDRAG.handle = handle; LDRAG.pointerId = e.pointerId;
  LDRAG.startY = e.clientY; LDRAG.lastY = e.clientY; LDRAG.moved = false;
  try { handle.setPointerCapture(e.pointerId); } catch (err) { }
  el.classList.add('dragging');
  document.body.classList.add('row-dragging');
  if (LDRAG.timer) clearInterval(LDRAG.timer);
  LDRAG.timer = setInterval(function () {
    if (!LDRAG.active) return;
    autoScrollForDrag(LDRAG.lastY, $('#sheet'));
    listDragMoveAt(LDRAG.lastY);
  }, 70);
}
function moveListDrag(e) {
  if (e.cancelable) e.preventDefault();
  LDRAG.lastY = e.clientY;
  if (Math.abs(e.clientY - LDRAG.startY) > 6) LDRAG.moved = true;
  autoScrollForDrag(LDRAG.lastY, $('#sheet'));
  listDragMoveAt(LDRAG.lastY);
}
function endListDrag(e) {
  if (LDRAG.timer) { clearInterval(LDRAG.timer); LDRAG.timer = null; }
  var el = LDRAG.el, moved = LDRAG.moved, handle = LDRAG.handle, pid = LDRAG.pointerId;
  LDRAG.active = false; LDRAG.el = null; LDRAG.handle = null; LDRAG.pointerId = null; LDRAG.moved = false;
  try { if (handle && handle.releasePointerCapture) handle.releasePointerCapture(pid); } catch (err) { }
  if (el) el.classList.remove('dragging');
  document.body.classList.remove('row-dragging');
  if (!moved) return;
  SUPPRESS_CLICK_UNTIL = Date.now() + 250;
  var ids = $$('#sheet .lm-row[data-id]').map(function (r) { return r.getAttribute('data-id'); });
  var byId = {}; STATE.lists.forEach(function (l) { byId[l.id] = l; });
  var next = [];
  ids.forEach(function (id) { if (byId[id] && next.indexOf(byId[id]) < 0) next.push(byId[id]); });
  STATE.lists.forEach(function (l) { if (next.indexOf(l) < 0) next.push(l); });
  if (next.length !== STATE.lists.length) { renderSheet(); return; }
  var changed = next.some(function (l, i) { return STATE.lists[i].id !== l.id; });
  if (!changed) { renderSheet(); return; }
  STATE.lists = ensureLinkedLists(next);
  var sheetEl = $('#sheet'); var st = sheetEl ? sheetEl.scrollTop : 0;
  markDirty(); renderSheet();
  if (sheetEl) sheetEl.scrollTop = st;
  renderAll();
  showToast('관심목록 순서를 저장했습니다');
}

/* ---------------- 목록 본문 좌우 스와이프 ---------------- */
function listSwipeBlocked() {
  if (VIEW.screen !== 'list' || VIEW.editMode) return true;
  if (DRAG.active || LDRAG.active) return true;
  if (VIEW.sheet || !$('#sheetBack').hidden || !$('#confirmBack').hidden) return true;
  return false;
}
function onGlobalPointerDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (VIEW.screen !== 'list') return;
  var t = e.target;
  /* 1) 편집 모드 — 종목 드래그 핸들 */
  var sh = t && t.closest ? t.closest('#listRows .drag-handle') : null;
  if (sh && VIEW.editMode && !VIEW.sheet) {
    if (DRAG.active || LDRAG.active) return;
    if (e.cancelable) e.preventDefault();
    startStockDrag(e, sh);
    return;
  }
  /* 2) 관심목록 관리 시트 — 목록 드래그 핸들 */
  var lh = t && t.closest ? t.closest('#sheet .lm-handle') : null;
  if (lh && VIEW.sheet === 'lists' && !VIEW.listEditId) {
    if (DRAG.active || LDRAG.active) return;
    if (e.cancelable) e.preventDefault();
    startListDrag(e, lh);
    return;
  }
  /* 3) 목록 본문 좌우 스와이프(터치·펜) — 데스크톱 마우스는 ‹ › 버튼 */
  if (e.pointerType === 'mouse') return;
  if (listSwipeBlocked()) return;
  if (!STATE.lists || STATE.lists.length < 2) return;
  if (!t || !t.closest || !t.closest('#listRows')) return;
  if (t.closest('button, a, input, textarea, select')) return;
  SWIPE.active = true; SWIPE.pointerId = e.pointerId;
  SWIPE.startX = e.clientX; SWIPE.startY = e.clientY;
  SWIPE.dx = 0; SWIPE.dy = 0; SWIPE.horiz = false;
}
function onGlobalPointerMove(e) {
  if (DRAG.active && e.pointerId === DRAG.pointerId) { moveStockDrag(e); return; }
  if (LDRAG.active && e.pointerId === LDRAG.pointerId) { moveListDrag(e); return; }
  if (!SWIPE.active || e.pointerId !== SWIPE.pointerId) return;
  var dx = e.clientX - SWIPE.startX, dy = e.clientY - SWIPE.startY;
  SWIPE.dx = dx; SWIPE.dy = dy;
  if (!SWIPE.horiz) {
    if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
    if (Math.abs(dx) > Math.abs(dy) * 1.2) {
      SWIPE.horiz = true;
      var h0 = $('#listRows');
      if (h0) { h0.classList.add('swiping'); h0.style.transition = 'none'; h0.style.transform = 'translateX(0px)'; }
    } else {
      SWIPE.active = false; return;
    }
  }
  if (e.cancelable) e.preventDefault();
  var host = $('#listRows');
  if (host) {
    var tx = clamp(dx * 0.45, -64, 64);
    host.style.transform = 'translateX(' + tx.toFixed(1) + 'px)';
    host.style.opacity = String(1 - Math.min(0.35, Math.abs(dx) / 500));
  }
}
function onGlobalPointerUp(e) {
  if (DRAG.active && e.pointerId === DRAG.pointerId) { endStockDrag(e); return; }
  if (LDRAG.active && e.pointerId === LDRAG.pointerId) { endListDrag(e); return; }
  if (!SWIPE.active || e.pointerId !== SWIPE.pointerId) return;
  var wasHoriz = SWIPE.horiz;
  var dx = (typeof e.clientX === 'number' && e.clientX) ? (e.clientX - SWIPE.startX) : SWIPE.dx;
  var dy = (typeof e.clientY === 'number' && e.clientY) ? (e.clientY - SWIPE.startY) : SWIPE.dy;
  SWIPE.active = false; SWIPE.horiz = false; SWIPE.pointerId = null; SWIPE.dx = 0; SWIPE.dy = 0;
  if (!wasHoriz) return;
  SUPPRESS_CLICK_UNTIL = Date.now() + 400;
  var host = $('#listRows'); if (!host) return;
  var swipeOk = e.type !== 'pointercancel' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4;
  if (swipeOk && STATE.lists.length >= 2) {
    switchListByOffset(dx < 0 ? 1 : -1);
  } else {
    /* 임계값 미달 — 제자리 복귀 */
    host.classList.remove('swiping');
    host.style.transition = 'transform .16s ease-out, opacity .16s ease-out';
    host.style.transform = ''; host.style.opacity = '';
    setTimeout(function () { host.style.transition = ''; }, 220);
  }
}

/* =========================================================================
   설정 시트 — KIS 중계 연결 · GitHub 동기화 · auto-trader 설정 가져오기
   ========================================================================= */
function sheetSettingsHTML() {
  var kisOn = kisConfigured();
  var tk = syncToken();
  var mk = kisMarketSetting();
  var h = '<div class="sheet-head"><h3>연결 설정</h3><button class="ibtn" data-act="close-sheet" aria-label="닫기">' + ICO.close + '</button></div>';
  h += '<div class="set-sec">' +
    '<h4>' + ICO.bulb + ' 시세 연결 — 한국투자증권 KIS <span class="badge-mini ' + (kisOn ? 'live' : 'sample') + '">' + (kisOn ? '설정됨' : '샘플 시세') + '</span></h4>' +
    '<div class="set-field"><label for="setRelay">중계기 주소 (Cloudflare Worker)</label><input id="setRelay" class="inp" type="url" value="' + esc(SET.kis.relay) + '" placeholder="https://kis-relay.sogic8.workers.dev" autocomplete="off" spellcheck="false"></div>' +
    '<div class="set-field"><label>투자 모드</label><div class="seg" id="setMode">' +
      '<button type="button" data-act="set-mode" data-mode="paper" class="' + (SET.kis.mode === 'paper' ? 'on' : '') + '">모의투자</button>' +
      '<button type="button" data-act="set-mode" data-mode="live" class="' + (SET.kis.mode === 'live' ? 'on' : '') + '">실전투자</button>' +
    '</div></div>' +
    '<div class="set-field"><label>시장 구분 (실전투자) · 기본 통합(KRX+NXT, 권장)</label><div class="seg" id="setMkt">' +
      '<button type="button" data-act="set-mkt" data-mkt="UN" class="' + (mk === 'UN' ? 'on' : '') + '" title="통합(KRX+NXT, 권장) — 프리마켓·애프터마켓 포함">통합(KRX+NXT)</button>' +
      '<button type="button" data-act="set-mkt" data-mkt="J" class="' + (mk === 'J' ? 'on' : '') + '">KRX 전용</button>' +
      '<button type="button" data-act="set-mkt" data-mkt="NX" class="' + (mk === 'NX' ? 'on' : '') + '">NXT 전용</button>' +
    '</div></div>' +
    '<div class="set-field"><label for="setAppKey">App Key</label><input id="setAppKey" class="inp" type="text" value="' + esc(SET.kis.appKey) + '" placeholder="한국투자증권 개발자센터 앱키" autocomplete="off" spellcheck="false"></div>' +
    '<div class="set-field"><label for="setAppSecret">App Secret</label><div class="inp-row"><input id="setAppSecret" class="inp" type="password" value="' + esc(SET.kis.appSecret) + '" placeholder="앱시크릿" autocomplete="off" spellcheck="false"><button type="button" class="btn-mini" data-act="toggle-secret">보기</button></div></div>' +
    '<div class="set-actions"><button class="btn-ghost" data-act="kis-test">KIS 연결 테스트</button><button class="btn-ghost" data-act="import-at">auto-trader 설정 불러오기</button></div>' +
    '<div class="res" id="kisTestRes">중계기 → KIS 인증 → 시세 조회 순으로 확인합니다.</div>' +
    '<p class="set-note">🔒 App Key·Secret은 이 기기 브라우저(localStorage)에만 저장됩니다. 공개 저장소·동기화 파일에는 담지 않습니다. 시세 조회만 하며 주문 기능은 없습니다.</p>' +
    '<p class="set-note">⚡ <b>실시간(WS)</b>은 중계기 Worker v4(kis-relay-v4.js)가 필요합니다 — 중계기가 아직 v3이면 자동으로 5초 REST 갱신으로 안전하게 동작합니다.</p>' +
    '<p class="set-note">🌅 실전투자에서는 기본 <b>통합(KRX+NXT, UN)</b> 시세로 프리마켓(08:00~08:50)·애프터마켓(15:40~20:00)까지 받습니다. NXT 미거래 종목은 자동으로 KRX(J)로 폴백합니다. 모의투자는 KRX 전용으로 동작합니다.</p>' +
  '</div>';
  h += '<div class="set-sec">' +
    '<h4>' + ICO.cloud + ' GitHub 동기화 <span class="badge-mini ' + (tk ? 'live' : 'sample') + '">' + (tk ? '토큰 있음' : '토큰 없음') + '</span></h4>' +
    '<div class="set-field"><label for="setGhToken">GitHub 토큰 (pickle-workspace Contents 읽기·쓰기)</label>' +
      '<div class="inp-row"><input id="setGhToken" class="inp" type="password" value="' + esc(SET.sync.token) + '" placeholder="ghp_… / github_pat_… (비우면 공유 토큰)" autocomplete="off" spellcheck="false"><button type="button" class="btn-mini" data-act="use-shared-token">공유 토큰</button></div></div>' +
    '<div class="kv-line"><span>저장 위치</span><b>sogic8-web/pickle-workspace · stock-watch/state.json</b></div>' +
    '<div class="set-actions"><button class="btn-ghost" data-act="gh-test">GitHub 연결 테스트</button><button class="btn-ghost" data-act="sync-now">지금 동기화</button><button class="btn-ghost" data-act="sync-pull">원격에서 불러오기</button></div>' +
    '<div class="res" id="ghTestRes" data-sync="1">' + esc(syncStatusInfo().text) + '</div>' +
    '<p class="set-note">관심목록(페이지)·매매기록·정렬 설정만 비공개 저장소에 동기화합니다. KIS 키·토큰은 이 기기에만 남습니다.</p>' +
    '<p class="set-note">🤖 관심목록 3번(안전형 보유)·4번(위험형 보유)은 같은 저장소의 auto-trader/state.json 중 <b>실전 계좌 보유(live.positions)</b>를 읽어 보유 종목·수량·매입단가를 자동으로 채웁니다. 1·2번 목록의 수동 매매기록은 건드리지 않습니다.</p>' +
  '</div>';
  h += '<div class="set-sec danger-sec"><h4>데이터</h4>' +
    '<button class="btn-ghost danger" data-act="reset-all">관심종목·매매기록 전체 초기화</button></div>';
  h += '<div class="sheet-foot sticky-foot"><button class="btn-ghost" data-act="close-sheet">닫기</button><button class="btn-primary" data-act="settings-save">저장하고 적용</button></div>';
  return h;
}
function segModeValue() {
  var on = $('#setMode .on');
  return (on && on.getAttribute('data-mode')) || 'paper';
}
function segMktValue() {
  var on = $('#setMkt .on');
  return (on && on.getAttribute('data-mkt')) || 'UN';
}
function onKisTest() {
  var res = $('#kisTestRes'); if (!res) return;
  var relay = (($('#setRelay') || {}).value || '').trim() || DEFAULT_RELAY;
  var appKey = (($('#setAppKey') || {}).value || '').trim();
  var appSecret = (($('#setAppSecret') || {}).value || '').trim();
  var mode = segModeValue();
  var mkt = segMktValue();
  if (!appKey || !appSecret) { res.className = 'res err'; res.textContent = 'App Key와 App Secret을 입력하세요.'; return; }
  res.className = 'res'; res.textContent = '확인 중…';
  var backup = SET.kis;
  SET.kis = { mode: mode, mkt: mkt, relay: relay, appKey: appKey, appSecret: appSecret };
  KIS.token = ''; KIS.tokenKey = ''; KIS.cooldown = 0;
  var lines = [];
  var health = null;
  fetchRelayHealth(relay).then(function (h) {
    if (!h.ok) throw new Error('중계기 — ' + h.error);
    health = h;
    lines.push('① 중계기 정상 (' + (h.service || 'kis-relay') + ' · ' + ((h.hosts || []).join('/') || 'live/paper') + ')');
    res.textContent = lines.join('\n') + '\n② KIS 인증 확인 중…';
    return kisToken(true);
  }).then(function () {
    lines.push('② KIS 접근토큰 발급 정상');
    res.textContent = lines.join('\n') + '\n③ 시세 조회 확인 중…';
    return fetchQuoteKis('005930');
  }).then(function (q) {
    lines.push('③ 시세 정상 — ' + (q.name || '삼성전자') + ' ' + fmt(q.price) + ' (' + (q.changePct > 0 ? '+' : '') + fmtPct(q.changePct) + '%)');
    lines.push(health && health.ws ? '④ 중계기 WebSocket 실시간(v4) 지원' : '④ 중계기 WebSocket(v4) 미지원 — 실시간(WS) 선택 시 5초 자동 갱신으로 동작');
    res.className = 'res ok'; res.textContent = lines.join('\n');
  }).catch(function (err) {
    lines.push('✗ ' + ((err && err.message) || String(err)));
    res.className = 'res err'; res.textContent = lines.join('\n');
  }).then(function () {
    SET.kis = backup; KIS.token = ''; KIS.tokenKey = ''; KIS.cooldown = 0;
  });
}
function onGhTest() {
  var res = $('#ghTestRes'); if (!res) return;
  res.setAttribute('data-sync', '0');
  res.className = 'res'; res.textContent = '확인 중…';
  var tok = (($('#setGhToken') || {}).value || '').trim();
  var backup = SET.sync.token;
  SET.sync.token = tok;
  ghRepoTouch().then(function (r) {
    if (r.status === 200) {
      res.textContent = '저장소 접근 정상 (sogic8-web/pickle-workspace)\nstate.json 확인 중…';
      return ghContents('GET').then(function (c) {
        SET.sync.token = backup;
        if (c.status === 200) { res.className = 'res ok'; res.textContent = '저장소 연결 정상 · stock-watch/state.json 있음 (' + ((c.json && c.json.size) || 0) + 'B)'; }
        else if (c.status === 404) { res.className = 'res ok'; res.textContent = '저장소 연결 정상 · state.json은 아직 없습니다 (첫 동기화 때 만듭니다)'; }
        else { res.className = 'res err'; res.textContent = '저장소는 연결되지만 파일 확인 실패 — ' + syncErrText(c.status, c.json); }
      });
    }
    SET.sync.token = backup;
    res.className = 'res err';
    if (r.status === 401) res.textContent = '토큰이 올바르지 않거나 만료되었습니다';
    else if (r.status === 404) res.textContent = '저장소를 찾을 수 없습니다 — 토큰에 pickle-workspace 접근 권한(Contents 읽기·쓰기)이 있는지 확인하세요';
    else if (r.status === 403) res.textContent = '토큰 권한이 부족합니다 (pickle-workspace Contents 읽기·쓰기 필요)';
    else res.textContent = 'GitHub 연결 실패 — HTTP ' + r.status;
  });
}
function onUseSharedToken() {
  var t = sharedToken();
  var res = $('#ghTestRes');
  var inp = $('#setGhToken');
  if (!t) { if (res) { res.setAttribute('data-sync', '0'); res.className = 'res err'; res.textContent = '공유 토큰(picklePc.token.v1)이 없습니다 — 피클 PC 설정에서 토큰을 먼저 연결하세요.'; } return; }
  if (inp) inp.value = t;
  if (res) { res.setAttribute('data-sync', '0'); res.className = 'res ok'; res.textContent = '피클 PC·자동매매와 공유 중인 토큰을 채웠습니다 — [저장하고 적용]을 누르면 이 앱에도 보관됩니다.'; }
}
function onImportAt() {
  var res = $('#kisTestRes'); if (!res) return;
  var acc = readJSON('kisTrader.v3.account');
  var rl = readJSON('kisTrader.v3.relay');
  if (!acc || !acc.appKey) {
    res.className = 'res err'; res.textContent = 'auto-trader에 저장된 KIS 설정이 없습니다 — 자동매매 앱에서 클라우드 중계·앱키를 먼저 연결하세요.';
    return;
  }
  if ($('#setAppKey')) $('#setAppKey').value = acc.appKey || '';
  if ($('#setAppSecret')) $('#setAppSecret').value = acc.appSecret || '';
  if ($('#setRelay')) $('#setRelay').value = (rl && rl.url) ? rl.url : DEFAULT_RELAY;
  var mode = acc.mode === 'live' ? 'live' : 'paper';
  $$('#setMode button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === mode); });
  res.className = 'res ok';
  res.textContent = 'auto-trader 설정을 불러왔습니다 (' + (mode === 'live' ? '실전' : '모의') + ' · ' + ((rl && rl.url) || DEFAULT_RELAY) + '). [KIS 연결 테스트]로 확인한 뒤 저장하세요.';
}
function onSyncNow() {
  var inp = $('#setGhToken');
  if (inp) { SET.sync.token = inp.value.trim(); saveSettings(); }
  if (!syncToken()) { showToast('GitHub 토큰을 먼저 입력하세요'); return; }
  pushRemote(true);
  fetchAutoTrader(true);
}
function onSyncPull() {
  var inp = $('#setGhToken');
  if (inp) { SET.sync.token = inp.value.trim(); saveSettings(); }
  if (!syncToken()) { showToast('GitHub 토큰을 먼저 입력하세요'); return; }
  pullRemote({ manual: true, force: true }).then(function () { fetchAutoTrader(false); });
}
function onSettingsSave() {
  var relay = (($('#setRelay') || {}).value || '').trim() || DEFAULT_RELAY;
  var mode = segModeValue();
  var mkt = segMktValue();
  var appKey = (($('#setAppKey') || {}).value || '').trim();
  var appSecret = (($('#setAppSecret') || {}).value || '').trim();
  var tok = (($('#setGhToken') || {}).value || '').trim();
  SET.kis = { mode: mode, mkt: mkt, relay: relay, appKey: appKey, appSecret: appSecret };
  SET.sync.token = tok;
  saveSettings();
  KIS.token = ''; KIS.tokenKey = ''; KIS.cooldown = 0;
  WS.approval = ''; WS.approvalExp = 0; WS.approvalKey = '';
  mktClearFallback();
  wsStop(true);
  closeSheet();
  if (autoLinkEnabled()) {
    STATE.lists = ensureLinkedLists(STATE.lists);
    if (!STATE.lists.some(function (l) { return l.id === STATE.activeListId; })) STATE.activeListId = STATE.lists[0].id;
    STATE.updatedAt = Date.now(); saveState();
  }
  POLL.source = kisConfigured() ? POLL.source : 'sample';
  renderAll();
  refreshAll('settings');
  if (autoLinkEnabled()) {
    fetchAutoTrader(false);
    pullRemote({ silent: true });
  }
  if (kisConfigured() && wsModeSelected()) wsStart(false);
  schedulePoll();
  showToast(kisConfigured() ? '설정을 저장했습니다 — 실시간 시세로 연결합니다' : '설정을 저장했습니다 (샘플 시세)');
}
function onResetAll() {
  openConfirm('전체 초기화', '관심목록·매매기록·설정을 처음 상태로 되돌릴까요? 비공개 저장소에 동기화된 기록도 다음 동기화 때 덮어씁니다.', '초기화', function () {
    wsStop(true);
    STATE = defaultState(); STATE.updatedAt = Date.now();
    if (autoLinkEnabled()) STATE.lists = ensureLinkedLists(STATE.lists);
    recomputeHoldings(); saveState();
    VIEW.editMode = false; VIEW.detailCode = null; VIEW.screen = 'list'; VIEW.detailLinked = ''; VIEW.detailListId = '';
    closeSheet(); renderAll(); refreshAll('reset'); markDirty();
    if (kisConfigured() && wsModeSelected()) wsStart(false);
    if (autoLinkEnabled()) fetchAutoTrader(false);
    showToast('관심종목·매매기록을 초기화했습니다');
  }, true);
}

/* =========================================================================
   화면 전환 · 동작 · 이벤트 · 부팅
   ========================================================================= */
function renderAll() {
  var detail = VIEW.screen === 'detail' && !!VIEW.detailCode;
  if (!detail) VIEW.screen = 'list';
  document.body.classList.toggle('detail', detail);
  var sl = $('#screenList'), sd = $('#screenDetail');
  if (sl) sl.hidden = detail;
  if (sd) sd.hidden = !detail;
  if (detail) renderDetail(); else renderList();
  if (typeof wsSyncSubscriptions === 'function' && WS.state === 'on') wsSyncSubscriptions();
  updateSyncUI();
}
function renderList() { renderListTop(); renderListRows(); renderSumBar(); }
function openDetail(code, optListId) {
  if (VIEW.screen === 'list') {
    VIEW.listScroll = window.scrollY || 0;
    var al = activeList();
    VIEW.detailLinked = (al && al.linkedStrategy) || '';
    VIEW.detailListId = (al && !al.linkedStrategy) ? al.id : '';
  }
  if (optListId) {
    var ol = listById(optListId);
    if (ol) {
      VIEW.detailListId = ol.linkedStrategy ? '' : ol.id;
      VIEW.detailLinked = ol.linkedStrategy || '';
    }
  }
  if (VIEW.detailLinked) VIEW.detailListId = '';
  else if (!listById(VIEW.detailListId)) VIEW.detailListId = firstManualListId();
  VIEW.screen = 'detail'; VIEW.detailCode = code; VIEW.detailTab = 'orderbook';
  VIEW.dailySub = 'daily'; VIEW.tradeSub = VIEW.detailLinked ? 'hold' : 'buy'; VIEW.editMode = false;
  recomputeHoldings();
  window.scrollTo(0, 0);
  renderAll();
  loadDetailData(code, 'orderbook', true);
  loadDetailData(code, 'ticks', false);
  if (!QUOTES[code]) refreshAll('detail');
  schedulePoll();
}
function goBackToList() {
  VIEW.screen = 'list'; VIEW.detailCode = null; VIEW.detailLinked = ''; VIEW.detailListId = '';
  recomputeHoldings();
  renderAll(); refreshAll('back'); schedulePoll();
  setTimeout(function () { window.scrollTo(0, VIEW.listScroll || 0); }, 0);
}
function switchDetailTab(tab) {
  VIEW.detailTab = tab; renderTabs();
  var code = VIEW.detailCode; if (!code) return;
  if (tab === 'orderbook') { renderDetailBody(); loadDetailData(code, 'orderbook', kisConfigured()); }
  else if (tab === 'daily') { renderDetailBody(); loadDetailData(code, VIEW.dailySub === 'investor' ? 'investor' : 'daily', false); }
  else if (tab === 'chart') { renderDetailBody(); loadDetailData(code, 'chart', false); }
  else if (tab === 'ticks') { renderDetailBody(); loadDetailData(code, 'ticks', false); }
  else { renderDetailBody(); updateTradePreview(); }
}
function switchDailySub(sub) {
  VIEW.dailySub = sub; renderDetailBody();
  loadDetailData(VIEW.detailCode, sub === 'investor' ? 'investor' : 'daily', false);
}
function toggleFav() {
  var code = VIEW.detailCode, list = activeList();
  if (!list || !code) return;
  if (VIEW.detailLinked || list.linkedStrategy) { showToast('자동매매 연동 목록은 자동으로 관리됩니다'); return; }
  if (list.items.some(function (it) { return it.code === code; })) {
    removeFromActive(code);
  } else {
    list.items.push({ code: code, name: stockName(code) });
    markDirty(); renderAll(); showToast(list.name + '에 ' + stockName(code) + ' 추가');
    refreshAll('fav-add');
  }
}
function confirmRemoveStock(code) {
  var list = activeList();
  if (list && list.linkedStrategy) { showToast('자동매매 연동 목록은 자동으로 관리됩니다'); return; }
  openConfirm('관심종목 삭제', stockName(code) + '을(를) ' + list.name + '에서 뺄까요? 매매기록은 종목별로 남습니다.', '삭제', function () { removeFromActive(code); }, true);
}
function toggleEdit() {
  var al = activeList();
  if (al && al.linkedStrategy) { showToast('자동매매 연동 목록은 자동으로 관리됩니다 — 편집할 수 없습니다'); return; }
  VIEW.editMode = !VIEW.editMode;
  var switched = false;
  if (VIEW.editMode) {
    /* 편집 중에는 내가 정한 순서(items 배열 순서)로 표시 — 정렬이 기본이 아니면 기본으로 전환 */
    switched = ensureManualOrder();
    if (switched) markDirty();
  }
  renderListTop(); renderListRows();
  if (VIEW.editMode) {
    showToast(switched
      ? '편집 모드 — 기본순(내가 정한 순서)으로 전환했습니다 · 드래그·↑↓로 순서 변경'
      : '편집 모드 — 드래그 핸들이나 ↑↓로 순서를 바꾸고, [이동]·[삭제]할 수 있습니다');
  }
}
function setSort(k) {
  if (['default', 'change', 'profit', 'name'].indexOf(k) < 0) return;
  STATE.ui.sort = k; markDirty(); closeSheet();
  if (VIEW.editMode && k !== 'default') { VIEW.editMode = false; renderListTop(); }
  if (VIEW.screen === 'list') renderListRows();
  showToast('정렬: ' + { 'default': '기본순(내가 정한 순서)', 'change': '등락률순', 'profit': '수익률순', 'name': '종목명순' }[k]);
}
function setRefreshSec(sec) {
  sec = Number(sec);
  if ([-1, 5, 10, 30, 0].indexOf(sec) < 0) return;
  STATE.ui.refreshSec = sec; markDirty(); renderListTop();
  if (sec === -1) {
    if (kisConfigured()) {
      WS.retry = 0;
      wsSyncMode();
      refreshAll('refresh-sec');
      schedulePoll();
      showToast(wsIsLive() ? '실시간(WS) — WebSocket 실시간 체결·호가로 갱신합니다' : '실시간(WS) — 연결되면 0.1초 실시간, 연결 전에는 5초 자동 갱신');
    } else {
      wsStop(true);
      schedulePoll();
      showToast('실시간(WS) — KIS를 연결하면 WebSocket 실시간으로 바뀝니다 (지금은 샘플 5초)');
    }
  } else {
    wsStop(true);
    schedulePoll();
    if (sec > 0) { refreshAll('refresh-sec'); showToast(sec + '초마다 자동 갱신합니다'); }
    else showToast('수동 갱신 모드 — 새로고침 버튼으로 갱신합니다');
  }
}
function manualRefresh() {
  if (autoLinkEnabled()) fetchAutoTrader(false);
  if (POLL.busy) return;
  refreshAll('manual').then(function () { schedulePoll(); showToast('시세를 새로 갱신했습니다'); });
}
function schedulePoll() {
  var sec = Number(STATE.ui.refreshSec);
  if (sec === -1) {
    if (wsIsLive()) sec = 0;   /* WS 실시간이 갱신을 담당 — REST 폴링 중지 */
    else sec = 5;              /* WS 미지원·끊김·무데이터(장 마감) → 5초 REST 자동 폴백 */
  } else if (!(sec > 0)) sec = 0;
  if (sec <= 0) {
    if (POLL.timer) { clearTimeout(POLL.timer); POLL.timer = null; POLL.timerSec = 0; }
    return;
  }
  /* 같은 주기의 예약이 이미 있으면 유지 — 재연결 시도·UI 갱신이 폴링을 계속 미루지 않도록 */
  if (POLL.timer && POLL.timerSec === sec) return;
  if (POLL.timer) clearTimeout(POLL.timer);
  POLL.timerSec = sec;
  POLL.timer = setTimeout(function () {
    POLL.timer = null; POLL.timerSec = 0;
    refreshAll('auto').then(schedulePoll, schedulePoll);
  }, sec * 1000);
}

var ACTIONS = {
  'open-list-menu': function () { openSheet('lists'); },
  'open-search': function () { VIEW.searchQ = ''; openSheet('search'); },
  'open-sort': function () { openSheet('sort'); },
  'toggle-edit': function () { toggleEdit(); },
  'edit-done': function () { toggleEdit(); },
  'open-settings': function () { openSheet('settings'); },
  'close-sheet': function () { closeSheet(); },
  'set-sec': function (t) { setRefreshSec(t.getAttribute('data-sec')); },
  'refresh-now': function () { manualRefresh(); },
  'open-stock': function (t) { openDetail(t.getAttribute('data-code')); },
  'row-del': function (t) { confirmRemoveStock(t.getAttribute('data-code')); },
  'row-move': function (t) { openSheet('move', t.getAttribute('data-code')); },
  'row-up': function (t) { moveStockOrder(t.getAttribute('data-code'), -1); },
  'row-down': function (t) { moveStockOrder(t.getAttribute('data-code'), 1); },
  'list-prev': function () { switchListByOffset(-1); },
  'list-next': function () { switchListByOffset(1); },
  'list-goto': function (t) { switchListByIndex(Number(t.getAttribute('data-idx'))); },
  'list-select': function (t) { selectList(t.getAttribute('data-id')); },
  'list-rename': function (t) { VIEW.listEditId = t.getAttribute('data-id'); renderSheet(); },
  'list-rename-ok': function () { renameListOk(); },
  'list-rename-cancel': function () { VIEW.listEditId = null; renderSheet(); },
  'list-up': function (t) { moveList(t.getAttribute('data-id'), -1); },
  'list-down': function (t) { moveList(t.getAttribute('data-id'), 1); },
  'list-delete': function (t) { deleteList(t.getAttribute('data-id')); },
  'list-add': function () { addNewList(); },
  'stock-add': function (t) { addStock(t.getAttribute('data-code')); },
  'add-code': function (t) { addByCode(t.getAttribute('data-code')); },
  'set-sort': function (t) { setSort(t.getAttribute('data-sort')); },
  'move-to': function (t) { moveStockTo(t.getAttribute('data-code'), t.getAttribute('data-id')); },
  'switch-stock': function (t) { var c = t.getAttribute('data-code'); closeSheet(); openDetail(c); },
  'back': function () { goBackToList(); },
  'open-switch': function () { openSheet('switch'); },
  'toggle-fav': function () { toggleFav(); },
  'detail-move': function () { openSheet('move', VIEW.detailCode); },
  'detail-tab': function (t) { switchDetailTab(t.getAttribute('data-tab')); },
  'daily-sub': function (t) { switchDailySub(t.getAttribute('data-sub')); },
  'trade-sub': function (t) { VIEW.tradeSub = t.getAttribute('data-sub'); renderDetailBody(); if (VIEW.tradeSub === 'buy' || VIEW.tradeSub === 'sell') updateTradePreview(); },
  'range': function (t) { VIEW.chartRange = t.getAttribute('data-range'); renderDetailBody(); },
  'reload-ob': function () { loadDetailData(VIEW.detailCode, 'orderbook', true).then(function () { renderDetailBody(); }); },
  'save-buy': function () { saveTrade('buy'); },
  'save-sell': function () { saveTrade('sell'); },
  'sell-all': function () {
    var h = getHold(VIEW.detailCode, detailListId()), el = document.getElementById('sellQty');
    if (h && el) { el.value = h.qty; updateTradePreview(); }
  },
  'sell-fill-fee': function () {
    var sq = Math.floor(num(($('#sellQty') || {}).value)), sp = num(($('#sellPrice') || {}).value);
    if (!(sq > 0 && sp > 0)) { showToast('수량과 단가를 먼저 입력하세요'); return; }
    var amt = sq * sp;
    if ($('#sellFee')) $('#sellFee').value = Math.round(amt * 0.00015);
    if ($('#sellTax')) $('#sellTax').value = Math.round(amt * 0.0018);
    updateTradePreview();
  },
  'del-trade': function (t) { deleteTrade(t.getAttribute('data-id')); },
  'reset-trades': function (t) { resetTrades(t.getAttribute('data-code')); },
  'set-mode': function (t) { $$('#setMode button').forEach(function (b) { b.classList.toggle('on', b === t); }); },
  'set-mkt': function (t) { $$('#setMkt button').forEach(function (b) { b.classList.toggle('on', b === t); }); },
  'toggle-secret': function (t) {
    var i = $('#setAppSecret'); if (!i) return;
    var show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.textContent = show ? '숨기기' : '보기';
  },
  'kis-test': function () { onKisTest(); },
  'import-at': function () { onImportAt(); },
  'use-shared-token': function () { onUseSharedToken(); },
  'gh-test': function () { onGhTest(); },
  'sync-now': function () { onSyncNow(); },
  'sync-pull': function () { onSyncPull(); },
  'reset-all': function () { onResetAll(); },
  'settings-save': function () { onSettingsSave(); }
};

function bindGlobalEvents() {
  document.addEventListener('click', function (e) {
    /* 스와이프·드래그 직후에는 같은 제스처로 생기는 유령 클릭(행 상세 열기 등)만 무시 — 상단 버튼은 바로 누를 수 있다 */
    if (Date.now() < SUPPRESS_CLICK_UNTIL && e.target && e.target.closest && e.target.closest('#listRows, .lm-list')) { e.preventDefault(); e.stopPropagation(); return; }
    var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    if (t.disabled) return;
    var act = t.getAttribute('data-act');
    var fn = ACTIONS[act];
    if (!fn) return;
    e.preventDefault();
    fn(t, e);
  });
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el || !el.id) return;
    if (el.id === 'searchInput') { VIEW.searchQ = el.value; renderSearchResults(); return; }
    if (el.id === 'buyQty' || el.id === 'buyPrice' || el.id === 'buyDate' || el.id === 'buyMemo' ||
      el.id === 'sellQty' || el.id === 'sellPrice' || el.id === 'sellFee' || el.id === 'sellTax' || el.id === 'sellDate' || el.id === 'sellMemo') {
      updateTradePreview();
    }
  });
  document.addEventListener('keydown', function (e) {
    var el = e.target;
    if (e.key === 'Enter' && el && el.id) {
      if (el.id === 'searchInput') {
        e.preventDefault();
        var q = (VIEW.searchQ || '').trim().replace(/\s+/g, '');
        if (/^\d{6}$/.test(q)) {
          var list = activeList();
          if (list && !list.items.some(function (it) { return it.code === q; })) addByCode(q);
        } else {
          var first = $('#searchResults [data-act="stock-add"]');
          if (first) first.click();
        }
      } else if (el.id === 'newListName') { e.preventDefault(); addNewList(); }
      else if (el.id === 'lmRename') { e.preventDefault(); renameListOk(); }
    }
    if (e.key === 'Escape') {
      if (!$('#confirmBack').hidden) closeConfirm();
      else if (VIEW.sheet) closeSheet();
    }
  });
  document.addEventListener('pointerdown', onGlobalPointerDown, { passive: false });
  document.addEventListener('pointermove', onGlobalPointerMove, { passive: false });
  document.addEventListener('pointerup', onGlobalPointerUp);
  document.addEventListener('pointercancel', onGlobalPointerUp);
  var sb = $('#sheetBack'); if (sb) sb.addEventListener('click', function (e) { if (e.target === sb) closeSheet(); });
  var cb = $('#confirmBack'); if (cb) cb.addEventListener('click', function (e) { if (e.target === cb) closeConfirm(); });
  var cc = $('#confirmCancel'); if (cc) cc.addEventListener('click', closeConfirm);
  var co = $('#confirmOk'); if (co) co.addEventListener('click', function () { var fn = CONFIRM_CB; closeConfirm(); if (fn) fn(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (wsModeSelected() && kisConfigured() && WS.state === 'off' && !WS.connecting) wsStart(false);
    if (!wsIsLive()) refreshAll('focus');
    if (autoLinkEnabled() && Date.now() - AUTO.at > 30000) fetchAutoTrader(false);
    schedulePoll();
  });
}
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  function reg() { navigator.serviceWorker.register('./sw.js').catch(function () { }); }
  if (document.readyState === 'complete') reg();
  else window.addEventListener('load', reg);
}
function boot() {
  loadSettings(); loadState(); recomputeHoldings();
  saveState();
  if (!kisConfigured()) {
    watchedCodes().forEach(function (c) { if (!QUOTES[c]) QUOTES[c] = sampleQuote(c); });
    POLL.source = 'sample'; POLL.lastAt = Date.now();
  } else {
    POLL.source = 'sample';
  }
  renderAll();
  bindGlobalEvents();
  registerSW();
  if (wsModeSelected() && kisConfigured()) wsStart(false);
  refreshAll('boot').then(function () { schedulePoll(); }, function () { schedulePoll(); });
  bootSync();
  if (autoLinkEnabled()) fetchAutoTrader(false);
  setInterval(function () {
    if (document.hidden) return;
    if (autoLinkEnabled()) fetchAutoTrader(false);
    if (VIEW.screen === 'detail') updateMarketBadge();
  }, 60000);
  setInterval(function () { if (!document.hidden) updateMarketBadge(); }, 15000);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
