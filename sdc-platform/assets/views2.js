/* =========================================================================
   SDC 통합 업무관리 플랫폼 — views2.js
   성과관리 · 예산관리 · 관련 자료 관리
   ========================================================================= */
'use strict';

/* =========================================================================
   4. 성과관리
   ========================================================================= */
function kpiFiltered(){
  var q = (UI.kpiQuery || '').trim().toLowerCase();
  return col('kpis').filter(function(k){
    if(UI.kpiCat !== 'all' && k.category !== UI.kpiCat) return false;
    if(q){
      var hay = [k.name, k.category, k.owner, k.unit, k.evidence, k.note, projectName(k.projectId), taskTitle(k.taskId)].join(' ').toLowerCase();
      if(hay.indexOf(q) < 0) return false;
    }
    return true;
  }).sort(function(a, b){ return kpiRate(b) - kpiRate(a); });
}
function kpiAggSeries(){
  var mode = UI.kpiAgg || 'month';
  var cy = new Date().getFullYear();
  var map = {};
  col('kpis').forEach(function(k){
    if(!k.evalDate) return;
    var y = k.evalDate.slice(0, 4), m = parseInt(k.evalDate.slice(5, 7), 10);
    var key, label;
    if(mode === 'month'){ key = y + '-' + pad2(m); label = (y !== String(cy) ? y.slice(2) + '.' : '') + m + '월'; }
    else if(mode === 'quarter'){ var q = Math.ceil(m / 3); key = y + '-Q' + q; label = (y !== String(cy) ? y.slice(2) + '.' : '') + q + '분기'; }
    else { key = y; label = y + '년'; }
    if(!map[key]) map[key] = { key:key, label:label, count:0, sum:0, achieved:0, under:0, best:null, bestRate:-1 };
    var r = kpiRate(k);
    var g = map[key]; g.count++; g.sum += r; if(r >= 100) g.achieved++; else g.under++;
    if(r > g.bestRate){ g.bestRate = r; g.best = k.name; }
  });
  return Object.keys(map).sort().map(function(k){ var g = map[k]; g.avg = Math.round(g.sum / g.count * 10) / 10; return g; });
}
function viewKpi(){
  var ks = col('kpis');
  var rates = ks.map(kpiRate);
  var avg = rates.length ? Math.round(rates.reduce(function(a, b){ return a + b; }, 0) / rates.length * 10) / 10 : 0;
  var ach = rates.filter(function(r){ return r >= 100; }).length;
  var under80 = rates.filter(function(r){ return r < 80; }).length;
  var vis = kpiFiltered();

  var html = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('target', 19) + '</span>성과관리</h2><p class="page-sub">성과지표의 목표·실적을 관리하고 달성률을 자동 산출합니다. 평가구분별·기간별 집계와 증빙자료 연결을 지원합니다.</p></div>' +
    '<div class="head-actions"><button class="btn primary" data-act="add-kpi">' + ico('plus', 15) + ' 성과지표 등록</button></div></div>';

  html += '<div class="sum-grid">' +
    '<div class="sum-card accent"><div class="sum-lb">평균 달성률</div><div class="sum-val">' + avg + '<small>%</small></div><div class="sum-sub">지표 ' + ks.length + '개 · 목표달성 ' + ach + ' · 80% 미만 ' + under80 + '</div></div>' +
    '<div class="sum-card"><div class="sum-lb">성과관리 시행계획</div><div class="sum-val">' + ks.filter(function(k){ return k.category === '성과관리 시행계획'; }).length + '<small>개</small></div><div class="sum-sub">평균 달성률 ' + avgOfCat('성과관리 시행계획') + '%</div></div>' +
    '<div class="sum-card"><div class="sum-lb">정부업무평가</div><div class="sum-val">' + ks.filter(function(k){ return k.category === '정부업무평가'; }).length + '<small>개</small></div><div class="sum-sub">평균 달성률 ' + avgOfCat('정부업무평가') + '%</div></div>' +
    '<div class="sum-card"><div class="sum-lb">특정평가 · 적극행정 · 자체지표</div><div class="sum-val">' + ks.filter(function(k){ return ['특정평가', '적극행정', '자체지표'].indexOf(k.category) >= 0; }).length + '<small>개</small></div><div class="sum-sub">목표 미달 ' + ks.filter(function(k){ return kpiRate(k) < 100; }).length + '개</div></div>' +
    '</div>';

  html += '<div class="kpi-cat-bar chips">' +
    '<button class="chip' + (UI.kpiCat === 'all' ? ' on' : '') + '" data-act="kpi-cat" data-v="all">전체 <span class="cnt">' + ks.length + '</span></button>' +
    KPI_CATS.map(function(c){ var n = ks.filter(function(k){ return k.category === c; }).length; return '<button class="chip' + (UI.kpiCat === c ? ' on' : '') + '" data-act="kpi-cat" data-v="' + esc(c) + '">' + esc(c) + ' <span class="cnt">' + n + '</span></button>'; }).join('') +
    '<div class="spacer"></div><label class="search-mini"><input type="search" data-inp="kpiQuery" value="' + esc(UI.kpiQuery) + '" placeholder="지표명·담당자 검색" aria-label="성과지표 검색"></label></div>';

  html += '<div class="tbl-wrap resp"><table class="tbl"><thead><tr><th>성과지표</th><th>평가구분</th><th class="num">목표치</th><th class="num">실적</th><th>단위</th><th>달성률</th><th>평가 일정</th><th>관련 업무 · 증빙자료</th><th></th></tr></thead><tbody>';
  if(!vis.length){
    html += '<tr class="empty-row"><td colspan="9">조건에 맞는 성과지표가 없습니다. 「성과지표 등록」으로 추가해 보세요.</td></tr>';
  }
  vis.forEach(function(k){
    var r = kpiRate(k); var rk = rateClass(r);
    html += '<tr><td class="c-main"><div class="t-title">' + esc(k.name) + '</div><div class="t-sub">' + esc(k.owner || '-') + (k.note ? ' · ' + esc(k.note) : '') + '</div></td>' +
      '<td data-label="평가구분"><span class="badge ' + (k.category === '정부업무평가' ? 'blue' : k.category === '특정평가' ? 'violet' : k.category === '적극행정' ? 'teal' : k.category === '자체지표' ? 'gray' : 'sky') + '">' + esc(k.category) + '</span></td>' +
      '<td class="num" data-label="목표치">' + fmtNum(k.target) + '</td><td class="num" data-label="실적">' + fmtNum(k.actual) + '</td><td data-label="단위">' + esc(k.unit || '') + '</td>' +
      '<td data-label="달성률"><div class="rate-cell">' + pbar(Math.min(r, 100), r >= 100 ? 'green' : r >= 80 ? 'amber' : 'red') + '<span class="rate-num ' + rk + '">' + r + '%</span></div></td>' +
      '<td data-label="평가 일정"><div class="nowrap">' + fmtKo(k.evalDate || '') + '</div><div class="t-sub">' + esc(k.period || '') + '</div></td>' +
      '<td data-label="관련 업무·증빙"><div class="t-sub" style="color:var(--ink-2)">' + esc(projectName(k.projectId) || '-') + '</div><div class="t-sub">' + (k.taskId ? esc(taskTitle(k.taskId) || '-') : '-') + (k.evidence ? ' · ' + esc(k.evidence) : '') + '</div></td>' +
      '<td class="t-acts"><button class="icon-btn" data-act="edit-kpi" data-id="' + k.id + '" title="수정">' + ico('edit', 15) + '</button><button class="icon-btn" data-act="del-kpi" data-id="' + k.id + '" title="삭제" style="color:#B91C1C">' + ico('trash', 15) + '</button></td></tr>';
  });
  html += '</tbody></table></div>';

  /* 자동 집계 */
  var ser = kpiAggSeries();
  html += '<div class="chart-card mt16"><div class="card-h"><h3><span class="ch-ic">' + ico('dash', 16) + '</span>성과 자동 집계 <span class="card-sub" style="font-weight:600">· 평가 일정 기준</span></h3>' +
    '<div class="seg">' + [['month', '월별'], ['quarter', '분기별'], ['year', '연간']].map(function(x){ return '<button class="' + (UI.kpiAgg === x[0] ? 'on' : '') + '" data-act="kpi-agg" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
  if(!ser.length){
    html += '<div class="empty">집계할 성과지표가 없습니다.</div>';
  } else {
    html += '<div class="tbl-wrap" style="border:0"><table class="tbl"><thead><tr><th>기간</th><th class="num">지표 수</th><th class="num">평균 달성률</th><th class="num">목표달성(≥100%)</th><th class="num">미달</th><th>최고 달성 지표</th></tr></thead><tbody>';
    ser.forEach(function(g){
      var rk = rateClass(g.avg);
      html += '<tr><td class="t-title">' + esc(g.label) + '</td><td class="num">' + g.count + '개</td><td class="num"><span class="rate-num ' + rk + '" style="min-width:0">' + g.avg + '%</span></td><td class="num">' + g.achieved + '개</td><td class="num">' + g.under + '개</td><td class="t-sub">' + esc(g.best || '-') + ' <span class="muted">(' + g.bestRate + '%)</span></td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<div class="mt12">' + svgColumns(ser.map(function(g){ return { label:g.label, value:g.avg, color: g.avg >= 100 ? '#15803D' : g.avg >= 80 ? '#B45309' : '#B91C1C', sub: g.count + '개 지표' }; }), { unit:'%', width:760, height:210, barMax:46, showValue:true, valueSuffix:'%', aria:'기간별 평균 달성률' }) + '</div>';
    html += '<div class="note mt8">달성률 = 실적 ÷ 목표치 × 100(지표별)의 기간 평균입니다. 평가 일정(평가일)의 월·분기·연도로 자동 묶이며, 지표를 추가·수정하면 즉시 다시 집계됩니다.</div>';
  }
  html += '</div>';
  return html;
}
function avgOfCat(cat){
  var ks = col('kpis').filter(function(k){ return k.category === cat; });
  if(!ks.length) return 0;
  return Math.round(ks.reduce(function(a, k){ return a + kpiRate(k); }, 0) / ks.length * 10) / 10;
}
function kpiModal(k){
  var isNew = !k;
  var cur = k || { id:'', name:'', category: KPI_CATS[0], target:'', actual:'', unit:'%', evalDate: todayISO(), period:'분기', owner:'윤기준', projectId:'', taskId:'', evidence:'', note:'' };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>지표명 <span class="req">*</span></label><input class="field-input" name="name" value="' + esc(cur.name) + '" placeholder="예: SDC 통합포털 월간 방문자 수" maxlength="120"></div>' +
    '<div class="fg"><label>평가구분 <span class="req">*</span></label><select class="field-select" name="category">' + KPI_CATS.map(function(c){ return opt(c, c, cur.category); }).join('') + '</select></div>' +
    '<div class="fg"><label>집계 주기</label><select class="field-select" name="period">' + KPI_PERIODS.map(function(c){ return opt(c, c, cur.period); }).join('') + '</select></div>' +
    '<div class="fg"><label>목표치 <span class="req">*</span></label><input class="field-input" type="number" step="any" name="target" value="' + esc(cur.target) + '" placeholder="예: 40000"></div>' +
    '<div class="fg"><label>실적 <span class="req">*</span></label><input class="field-input" type="number" step="any" name="actual" value="' + esc(cur.actual) + '" placeholder="예: 36800"></div>' +
    '<div class="fg"><label>단위</label><input class="field-input" name="unit" value="' + esc(cur.unit) + '" placeholder="명 / 건 / % / 점"></div>' +
    '<div class="fg"><label>평가 일정(평가일) <span class="req">*</span></label><input class="field-input" type="date" name="evalDate" value="' + esc(cur.evalDate || todayISO()) + '"></div>' +
    '<div class="fg"><label>담당자</label><input class="field-input" name="owner" value="' + esc(cur.owner || '') + '"></div>' +
    '<div class="fg"><label>관련 사업</label><select class="field-select" name="projectId">' + projectOptions(cur.projectId) + '</select></div>' +
    '<div class="fg"><label>관련 업무</label><select class="field-select" name="taskId">' + taskOptions(cur.taskId) + '</select></div>' +
    '<div class="fg"><label>증빙자료</label><input class="field-input" name="evidence" value="' + esc(cur.evidence || '') + '" placeholder="예: 온나라 · 2026년 11월 운영통계"></div>' +
    '<div class="fg span2"><label>비고</label><input class="field-input" name="note" value="' + esc(cur.note || '') + '" placeholder="산출 근거·참고사항"></div>' +
    '</div><div class="note mt12" id="kpiRateHint">달성률은 저장 후 <b>실적 ÷ 목표치 × 100</b>으로 자동 산출됩니다.</div>';
  openModal({
    title: isNew ? '성과지표 등록' : '성과지표 수정', size:'lg', body: body, submitLabel: isNew ? '등록' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); deleteKpi(k.id); },
    onReady: function(form){
      function upd(){
        var tg = parseFloat(form.querySelector('[name=target]').value), ac = parseFloat(form.querySelector('[name=actual]').value);
        var hint = form.querySelector('#kpiRateHint');
        if(tg > 0 && !isNaN(ac)) hint.innerHTML = '달성률 미리보기: <b>' + (Math.round(ac / tg * 1000) / 10) + '%</b> (' + fmtNum(ac) + ' ÷ ' + fmtNum(tg) + ' × 100)';
      }
      form.querySelector('[name=target]').addEventListener('input', upd);
      form.querySelector('[name=actual]').addEventListener('input', upd);
    },
    onSubmit: function(form){
      var name = fv(form, 'name'); if(!name){ toast('지표명을 입력해 주세요.', 'err'); return false; }
      var target = fn(form, 'target'); if(!(target > 0)){ toast('목표치는 0보다 커야 합니다.', 'err'); return false; }
      if(fv(form, 'actual') === ''){ toast('실적을 입력해 주세요.', 'err'); return false; }
      var obj = { name:name, category: fv(form, 'category'), target:target, actual: fn(form, 'actual'), unit: fv(form, 'unit'), evalDate: fv(form, 'evalDate') || todayISO(), period: fv(form, 'period') || '분기', owner: fv(form, 'owner'), projectId: fv(form, 'projectId') || '', taskId: fv(form, 'taskId') || '', evidence: fv(form, 'evidence'), note: fv(form, 'note'), updatedAt: nowMs() };
      if(isNew){ obj.id = uid('k'); DB.kpis.push(obj); } else { var k2 = kpiById(k.id); if(k2) Object.assign(k2, obj); }
      commit(); toast(isNew ? '성과지표를 등록했습니다.' : '성과지표를 수정했습니다.', 'ok'); return true;
    }
  });
}
function deleteKpi(id){
  var k = kpiById(id); if(!k) return;
  confirmModal({ title:'성과지표 삭제', danger:true, submitLabel:'삭제', html:'<b>' + esc(k.name) + '</b> 지표를 삭제할까요?', onConfirm: function(){ tombstone('kpis', id); commit(); toast('성과지표를 삭제했습니다.', 'ok'); } });
}

/* =========================================================================
   5. 예산관리
   ========================================================================= */
function budgetYear(){ return UI.budgetYear || currentYear(); }
function budgetRows(){ var y = budgetYear(); return col('budgets').filter(function(b){ return +b.year === y; }); }
function budgetSeriesFor(year, series){
  var arr = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  col('budgets').filter(function(b){ return +b.year === year; }).forEach(function(b){
    var m = series === 'plan' ? (b.plan || {}) : (b.monthly || {});
    for(var i = 1; i <= 12; i++){ arr[i - 1] += (+m[year + '-' + pad2(i)] || 0); }
  });
  return arr;
}
function viewBudget(){
  var y = budgetYear(), cy = currentYear(), ny = nextYear();
  var rows = budgetRows();
  var sum = { request:0, confirmed:0, allocated:0, contracted:0, spent:0 };
  rows.forEach(function(b){ ['request', 'confirmed', 'allocated', 'contracted', 'spent'].forEach(function(f){ sum[f] += (+b[f] || 0); }); });
  var left = sum.confirmed - sum.spent;
  var rate = sum.confirmed ? Math.round(sum.spent / sum.confirmed * 1000) / 10 : 0;

  var html = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('wallet', 19) + '</span>예산관리</h2><p class="page-sub">연도별·사업별 예산(요구·확정·배정·계약·집행)을 관리하고 잔액·집행률을 자동 계산합니다. 단위: 백만원</p></div>' +
    '<div class="head-actions"><div class="seg">' +
      '<button class="' + (y === cy ? 'on' : '') + '" data-act="budget-year" data-v="' + cy + '">' + cy + '년 <span class="muted" style="font-weight:600">(당해)</span></button>' +
      '<button class="' + (y === ny ? 'on' : '') + '" data-act="budget-year" data-v="' + ny + '">' + ny + '년 <span class="muted" style="font-weight:600">(차년)</span></button>' +
    '</div><button class="btn primary" data-act="add-budget">' + ico('plus', 15) + ' 예산 등록</button></div></div>';

  html += '<div class="sum-grid">' +
    '<div class="sum-card"><div class="sum-lb">확정액</div><div class="sum-val">' + fmtNum(sum.confirmed) + '<small>백만원</small></div><div class="sum-sub">요구액 ' + fmtNum(sum.request) + '백만원 · ' + rows.length + '개 항목</div></div>' +
    '<div class="sum-card"><div class="sum-lb">배정액</div><div class="sum-val">' + fmtNum(sum.allocated) + '<small>백만원</small></div><div class="sum-sub">계약액 ' + fmtNum(sum.contracted) + '백만원 · 집행액 ' + fmtNum(sum.spent) + '백만원</div></div>' +
    '<div class="sum-card"><div class="sum-lb">잔액 <span class="tiny muted">(확정 − 집행)</span></div><div class="sum-val">' + fmtNum(left) + '<small>백만원</small></div><div class="sum-sub">배정 잔액 ' + fmtNum(sum.allocated - sum.spent) + '백만원</div></div>' +
    '<div class="sum-card accent"><div class="sum-lb">예산 집행률 (' + y + '년)</div><div class="sum-val">' + rate + '<small>%</small></div><div class="sum-sub">집행 ' + fmtNum(sum.spent) + ' / 확정 ' + fmtNum(sum.confirmed) + '백만원</div></div>' +
    '</div>';

  html += '<div class="tbl-wrap resp"><table class="tbl"><thead><tr><th>사업 · 항목</th><th>분야</th><th class="num">요구액</th><th class="num">확정액</th><th class="num">배정액</th><th class="num">계약액</th><th class="num">집행액</th><th class="num">잔액</th><th>집행률</th><th>근거 · 보고자료</th><th></th></tr></thead><tbody>';
  if(!rows.length) html += '<tr class="empty-row"><td colspan="11">' + y + '년 예산이 등록되지 않았습니다. 「예산 등록」으로 추가해 보세요.</td></tr>';
  rows.forEach(function(b){
    var bl = (+b.confirmed || 0) - (+b.spent || 0);
    var br = (+b.confirmed ? (+b.spent || 0) / +b.confirmed * 100 : 0);
    br = Math.round(br * 10) / 10;
    var url = safeUrl(b.basisUrl);
    html += '<tr><td class="c-main"><div class="t-title">' + esc(b.name) + '</div><div class="t-sub">' + esc(projectName(b.projectId) || '연결 사업 없음') + (b.note ? ' · ' + esc(b.note) : '') + '</div></td>' +
      '<td data-label="분야">' + fieldChip(b.fieldId) + '</td>' +
      '<td class="num" data-label="요구액">' + fmtNum(b.request) + '</td><td class="num" data-label="확정액"><b>' + fmtNum(b.confirmed) + '</b></td>' +
      '<td class="num" data-label="배정액">' + fmtNum(b.allocated) + '</td><td class="num" data-label="계약액">' + fmtNum(b.contracted) + '</td><td class="num" data-label="집행액">' + fmtNum(b.spent) + '</td>' +
      '<td class="num" data-label="잔액">' + fmtNum(bl) + '</td>' +
      '<td data-label="집행률"><div class="rate-cell">' + pbar(Math.min(br, 100), br >= 90 ? 'green' : br >= 50 ? '' : 'amber') + '<span class="rate-num ' + (br >= 90 ? 'ok' : br >= 50 ? '' : 'warn') + '">' + br + '%</span></div></td>' +
      '<td data-label="근거·보고자료">' + (url ? '<a class="link-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(b.basisUrl) + '</a>' : '<span class="meta-tag">' + esc(b.basisUrl || '-') + '</span>') + '</td>' +
      '<td class="t-acts"><button class="icon-btn" data-act="edit-budget" data-id="' + b.id + '" title="수정">' + ico('edit', 15) + '</button><button class="icon-btn" data-act="del-budget" data-id="' + b.id + '" title="삭제" style="color:#B91C1C">' + ico('trash', 15) + '</button></td></tr>';
  });
  html += '</tbody>';
  if(rows.length){
    html += '<tfoot><tr><td colspan="2">합계</td><td class="num">' + fmtNum(sum.request) + '</td><td class="num">' + fmtNum(sum.confirmed) + '</td><td class="num">' + fmtNum(sum.allocated) + '</td><td class="num">' + fmtNum(sum.contracted) + '</td><td class="num">' + fmtNum(sum.spent) + '</td><td class="num">' + fmtNum(left) + '</td><td colspan="3">집행률 ' + rate + '%</td></tr></tfoot>';
  }
  html += '</table></div>';

  /* 월별·분기별 집행 현황 */
  var actualTot = budgetSeriesFor(y, 'actual').reduce(function(a, b){ return a + b; }, 0);
  var planTot = budgetSeriesFor(y, 'plan').reduce(function(a, b){ return a + b; }, 0);
  var series = UI.budgetSeries || (actualTot > 0 ? 'actual' : 'plan');
  if(series === 'actual' && actualTot <= 0) series = 'plan';
  var arr = budgetSeriesFor(y, series);
  var t12 = arr.reduce(function(a, b){ return a + b; }, 0);
  var q = [0, 1, 2, 3].map(function(qi){ return arr[qi * 3] + arr[qi * 3 + 1] + arr[qi * 3 + 2]; });
  var isPlan = series === 'plan';
  html += '<div class="chart-card mt16"><div class="card-h"><h3><span class="ch-ic">' + ico('chart', 16) + '</span>월별 · 분기별 예산 집행 현황 <span class="card-sub" style="font-weight:600">· ' + y + '년 · ' + rows.length + '개 항목 합계 (백만원)</span></h3>' +
    '<div class="seg"><button class="' + (!isPlan ? 'on' : '') + '" data-act="budget-series" data-v="actual">집행 실적</button><button class="' + (isPlan ? 'on' : '') + '" data-act="budget-series" data-v="plan">집행 계획</button></div></div>';
  if(t12 <= 0){
    html += '<div class="empty"><b>등록된 ' + y + '년 예산 집행 데이터가 없습니다.</b>예산을 등록하거나 「집행 계획」을 확인해 보세요.</div>';
  } else {
    html += svgColumns(arr.map(function(v, i){ return { label: (i + 1) + '월', value:v, color: isPlan ? '#2B4C9B' : '#1E3A8A' }; }), { width:900, height:230, unit:'', aria: y + '년 월별 예산 ' + (isPlan ? '집행 계획' : '집행 실적') });
    html += '<div class="row small muted" style="margin-top:2px">' + (isPlan ? '확정 예산의 월별 집행계획(배분) 금액입니다. 실제 집행 실적이 발생하면 「집행 실적」으로 확인할 수 있습니다.' : '월별 실제 집행액 합계입니다.') + '</div>';
    html += '<div class="tbl-wrap mt12" style="border:0"><table class="tbl"><thead><tr><th>구분</th>' + arr.map(function(_, i){ return '<th class="num">' + (i + 1) + '월</th>'; }).join('') + '<th class="num">합계</th></tr></thead><tbody>' +
      '<tr><td class="t-title">월별</td>' + arr.map(function(v){ return '<td class="num">' + (v ? fmtNum(v) : '<span class="muted">-</span>') + '</td>'; }).join('') + '<td class="num"><b>' + fmtNum(t12) + '</b></td></tr>' +
      '</tbody></table></div>';
    html += '<div class="tbl-wrap mt8" style="border:0"><table class="tbl"><thead><tr><th>구분</th><th class="num">1분기</th><th class="num">2분기</th><th class="num">3분기</th><th class="num">4분기</th><th class="num">합계</th><th class="num">확정 대비 비중</th></tr></thead><tbody>' +
      '<tr><td class="t-title">분기별</td>' + q.map(function(v){ return '<td class="num">' + fmtNum(v) + '</td>'; }).join('') + '<td class="num"><b>' + fmtNum(t12) + '</b></td><td class="num">' + (sum.confirmed ? Math.round(t12 / sum.confirmed * 1000) / 10 : 0) + '%</td></tr>' +
      '</tbody></table></div>';
  }
  html += '</div>';

  /* 예산편성·국회 심의 일정 타임라인 */
  var tls = col('budgetTimeline').slice().sort(function(a, b){ return String(a.date).localeCompare(String(b.date)); });
  html += '<div class="chart-card mt16"><div class="card-h"><h3><span class="ch-ic">' + ico('calendar', 16) + '</span>차년도 예산편성 및 국회 심의 일정</h3><button class="ch-more" data-act="add-timeline">+ 일정 추가</button></div>';
  if(!tls.length) html += '<div class="empty">등록된 예산 편성·심의 일정이 없습니다.</div>';
  else {
    html += '<div class="timeline">';
    tls.forEach(function(t){
      var cls = t.status === '완료' ? 'done' : t.status === '진행중' ? 'active' : '';
      html += '<div class="tl-item ' + cls + '"><div class="tl-dot"></div><div class="tl-card" role="button" tabindex="0" data-act="edit-timeline" data-id="' + t.id + '" style="cursor:pointer"><div class="tl-date">' + fmtKo(t.date) + '</div><div class="tl-title">' + esc(t.title) + '</div><span class="badge ' + (t.status === '완료' ? 'teal' : t.status === '진행중' ? 'blue' : 'gray') + ' dot">' + esc(t.status) + '</span>' + (t.phase ? ' <span class="meta-tag">' + esc(t.phase) + '</span>' : '') + (t.note ? '<div class="tl-note">' + esc(t.note) + '</div>' : '') + '</div></div>';
    });
    html += '</div>';
  }
  html += '</div>';
  return html;
}
function budgetModal(b){
  var isNew = !b;
  var cur = b || { id:'', year: budgetYear(), fieldId: '', projectId:'', name:'', request:0, confirmed:0, allocated:0, contracted:0, spent:0, basisUrl:'', note:'' };
  var years = [currentYear(), nextYear()];
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>사업 · 항목명 <span class="req">*</span></label><input class="field-input" name="name" value="' + esc(cur.name) + '" placeholder="예: 2027년 에이전틱 AI 고도화 — SW 개발" maxlength="120"></div>' +
    '<div class="fg"><label>회계연도</label><select class="field-select" name="year">' + years.map(function(y){ return opt(y, y + '년', cur.year); }).join('') + '</select></div>' +
    '<div class="fg"><label>업무 분야</label><select class="field-select" name="fieldId">' + fieldOptions(cur.fieldId) + '</select></div>' +
    '<div class="fg span2"><label>연결 사업</label><select class="field-select" name="projectId">' + projectOptions(cur.projectId) + '</select></div>' +
    '<div class="form-sec">예산 금액 <small>단위: 백만원</small></div>' +
    '<div class="fg"><label>요구액</label><input class="field-input" type="number" step="any" name="request" value="' + (+cur.request || 0) + '"></div>' +
    '<div class="fg"><label>확정액</label><input class="field-input" type="number" step="any" name="confirmed" value="' + (+cur.confirmed || 0) + '"></div>' +
    '<div class="fg"><label>배정액</label><input class="field-input" type="number" step="any" name="allocated" value="' + (+cur.allocated || 0) + '"></div>' +
    '<div class="fg"><label>계약액</label><input class="field-input" type="number" step="any" name="contracted" value="' + (+cur.contracted || 0) + '"></div>' +
    '<div class="fg"><label>집행액</label><input class="field-input" type="number" step="any" name="spent" value="' + (+cur.spent || 0) + '"></div>' +
    '<div class="fg"><label>잔액 · 집행률 <span class="muted" style="font-weight:600">(자동)</span></label><div class="field-input" id="budHint" style="display:flex;align-items:center;background:#F8FAFC;color:#64748B;font-weight:700;font-size:12.5px">확정 − 집행 / 확정 대비 집행률</div></div>' +
    '<div class="fg span2"><label>근거 · 보고자료</label><input class="field-input" name="basisUrl" value="' + esc(cur.basisUrl || '') + '" placeholder="온나라 문서번호 또는 https:// 링크"></div>' +
    '<div class="fg span2"><label>비고</label><input class="field-input" name="note" value="' + esc(cur.note || '') + '" placeholder="예: 1,043.6 FP · 5개 과업"></div>' +
    '</div>';
  openModal({
    title: isNew ? '예산 등록' : '예산 수정', size:'lg', body: body, submitLabel: isNew ? '등록' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); deleteBudget(b.id); },
    onReady: function(form){
      function upd(){
        var c = parseFloat(form.querySelector('[name=confirmed]').value) || 0, s = parseFloat(form.querySelector('[name=spent]').value) || 0;
        form.querySelector('#budHint').textContent = '잔액 ' + fmtNum(c - s) + ' · 집행률 ' + (c ? Math.round(s / c * 1000) / 10 : 0) + '%';
      }
      form.querySelector('[name=confirmed]').addEventListener('input', upd);
      form.querySelector('[name=spent]').addEventListener('input', upd);
      upd();
    },
    onSubmit: function(form){
      var name = fv(form, 'name'); if(!name){ toast('사업·항목명을 입력해 주세요.', 'err'); return false; }
      var obj = { year: parseInt(fv(form, 'year'), 10) || budgetYear(), fieldId: fv(form, 'fieldId'), projectId: fv(form, 'projectId') || '', name:name,
        request: fn(form, 'request'), confirmed: fn(form, 'confirmed'), allocated: fn(form, 'allocated'), contracted: fn(form, 'contracted'), spent: fn(form, 'spent'),
        basisUrl: fv(form, 'basisUrl'), note: fv(form, 'note'), updatedAt: nowMs() };
      if(isNew){
        obj.id = uid('b'); obj.monthly = {}; obj.plan = {};
        if(obj.year !== cy0()) { obj.monthly = {}; }
        DB.budgets.push(obj);
      } else {
        var b2 = budgetById(b.id); if(!b2) return true;
        var keepM = b2.monthly || {}, keepP = b2.plan || {};
        Object.assign(b2, obj);
        if(+b2.year === +b.year){ b2.monthly = keepM; b2.plan = keepP; } else { b2.monthly = {}; }
      }
      commit(); toast(isNew ? '예산을 등록했습니다.' : '예산을 수정했습니다.', 'ok'); return true;
    }
  });
  function cy0(){ return currentYear(); }
}
function deleteBudget(id){
  var b = budgetById(id); if(!b) return;
  confirmModal({ title:'예산 삭제', danger:true, submitLabel:'삭제', html:'<b>' + esc(b.name) + '</b> 예산 항목을 삭제할까요?', onConfirm: function(){ tombstone('budgets', id); commit(); toast('예산 항목을 삭제했습니다.', 'ok'); } });
}
function timelineModal(t){
  var isNew = !t;
  var cur = t || { id:'', date: todayISO(), title:'', phase:'편성', status:'예정', note:'' };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>일정명 <span class="req">*</span></label><input class="field-input" name="title" value="' + esc(cur.title) + '" placeholder="예: 2027년 예산 배정 요구(1분기)"></div>' +
    '<div class="fg"><label>날짜</label><input class="field-input" type="date" name="date" value="' + esc(cur.date) + '"></div>' +
    '<div class="fg"><label>단계</label><input class="field-input" name="phase" value="' + esc(cur.phase || '') + '" placeholder="예: 편성 / 배정 / 국회 심의"></div>' +
    '<div class="fg"><label>상태</label><select class="field-select" name="status">' + TL_STATUS.map(function(s){ return opt(s, s, cur.status); }).join('') + '</select></div>' +
    '<div class="fg"><label>비고</label><input class="field-input" name="note" value="' + esc(cur.note || '') + '"></div>' +
    '</div>';
  openModal({
    title: isNew ? '예산 일정 추가' : '예산 일정 수정', body: body, submitLabel: isNew ? '추가' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); confirmModal({ title:'일정 삭제', danger:true, submitLabel:'삭제', message:'이 예산 일정을 삭제할까요?', onConfirm: function(){ tombstone('budgetTimeline', t.id); commit(); toast('예산 일정을 삭제했습니다.', 'ok'); } }); },
    onSubmit: function(form){
      var title = fv(form, 'title'); if(!title){ toast('일정명을 입력해 주세요.', 'err'); return false; }
      var obj = { date: fv(form, 'date') || todayISO(), title:title, phase: fv(form, 'phase'), status: fv(form, 'status') || '예정', note: fv(form, 'note'), updatedAt: nowMs() };
      if(isNew){ obj.id = uid('bt'); DB.budgetTimeline.push(obj); } else { var t2 = col('budgetTimeline').find(function(x){ return x.id === t.id; }); if(t2) Object.assign(t2, obj); }
      commit(); toast(isNew ? '예산 일정을 추가했습니다.' : '예산 일정을 수정했습니다.', 'ok'); return true;
    }
  });
}

/* =========================================================================
   6. 관련 자료 관리
   ========================================================================= */
function docFiltered(){
  var q = (UI.docQuery || '').trim().toLowerCase();
  return col('docs').filter(function(d){
    if(UI.docType !== 'all' && d.type !== UI.docType) return false;
    if(q){
      var hay = [d.title, d.type, d.author, d.version, d.note, d.url, projectName(d.projectId), taskTitle(d.taskId)].join(' ').toLowerCase();
      if(hay.indexOf(q) < 0) return false;
    }
    return true;
  }).sort(function(a, b){ return String(b.date || '').localeCompare(String(a.date || '')); });
}
function viewDocs(){
  var all = col('docs');
  var vis = docFiltered();
  var finals = all.filter(function(d){ return d.final; }).length;
  var html = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('folder', 19) + '</span>관련 자료 관리</h2><p class="page-sub">사업계획서·보고서·계약서·회의록·법률자문·성과증빙 등을 버전·최종본 여부와 함께 관리하고 통합검색합니다.</p></div>' +
    '<div class="head-actions"><button class="btn primary" data-act="add-doc">' + ico('plus', 15) + ' 자료 등록</button></div></div>';

  html += '<div class="note mt8" style="margin-bottom:14px"><b>보관 원칙</b> — 외부 저장이 제한되는 업무자료는 승인된 내부 저장소(<b>온나라 · 내부망 · 드라이브</b> 등)의 링크 또는 문서번호로 관리합니다. 파일 원본은 이 사이트에 저장하지 않으며, 자료명·버전·최종본 여부·연결 업무 등 메타데이터로 통합검색합니다.</div>';

  html += '<div class="stat-inline"><span>전체 자료 <b>' + all.length + '</b>건</span><span>최종본 <b>' + finals + '</b>건</span><span>초안·개정 중 <b>' + (all.length - finals) + '</b>건</span></div>';

  html += '<div class="kpi-cat-bar chips">' +
    '<button class="chip' + (UI.docType === 'all' ? ' on' : '') + '" data-act="doc-type" data-v="all">전체 <span class="cnt">' + all.length + '</span></button>' +
    DOC_TYPES.map(function(t){ var n = all.filter(function(d){ return d.type === t; }).length; return '<button class="chip' + (UI.docType === t ? ' on' : '') + '" data-act="doc-type" data-v="' + esc(t) + '">' + esc(t) + ' <span class="cnt">' + n + '</span></button>'; }).join('') +
    '<div class="spacer"></div><label class="search-mini"><input type="search" data-inp="docQuery" value="' + esc(UI.docQuery) + '" placeholder="자료명·파일명·작성자 검색" aria-label="자료 검색"></label></div>';

  html += '<div class="tbl-wrap resp"><table class="tbl"><thead><tr><th>자료명</th><th>유형</th><th>버전</th><th>최종본</th><th>작성일</th><th>작성자</th><th>연결 업무</th><th>내부 저장소 링크 · 문서번호</th><th></th></tr></thead><tbody>';
  if(!vis.length) html += '<tr class="empty-row"><td colspan="9">조건에 맞는 자료가 없습니다. 「자료 등록」으로 추가해 보세요.</td></tr>';
  vis.forEach(function(d){
    var url = safeUrl(d.url);
    html += '<tr><td class="c-main"><div class="t-title">' + esc(d.title) + '</div><div class="t-sub">' + esc(d.note || '') + '</div></td>' +
      '<td data-label="유형"><span class="badge ' + (d.type === '사업계획서' ? 'blue' : d.type === '보고서' ? 'sky' : d.type === '계약서' ? 'violet' : d.type === '회의록' ? 'gray' : d.type === '법률자문' ? 'amber' : d.type === '성과증빙' ? 'teal' : 'gray') + '">' + esc(d.type) + '</span></td>' +
      '<td data-label="버전">' + esc(d.version || 'v1.0') + '</td>' +
      '<td data-label="최종본">' + (d.final ? '<span class="badge green dot">최종본</span>' : '<span class="badge gray">초안·개정</span>') + '</td>' +
      '<td data-label="작성일" class="nowrap">' + fmtKo(d.date || '') + '</td><td data-label="작성자">' + esc(d.author || '-') + '</td>' +
      '<td data-label="연결 업무"><div class="t-sub" style="color:var(--ink-2)">' + esc(projectName(d.projectId) || '-') + '</div>' + (d.taskId ? '<div class="t-sub">' + esc(taskTitle(d.taskId) || '') + '</div>' : '') + '</td>' +
      '<td data-label="링크·문서번호">' + (url ? '<a class="link-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + ico('external', 12) + ' 링크 열기</a>' : '<span class="meta-tag">' + esc(d.url || '-') + '</span>') + '</td>' +
      '<td class="t-acts"><button class="icon-btn" data-act="edit-doc" data-id="' + d.id + '" title="수정">' + ico('edit', 15) + '</button><button class="icon-btn" data-act="del-doc" data-id="' + d.id + '" title="삭제" style="color:#B91C1C">' + ico('trash', 15) + '</button></td></tr>';
  });
  html += '</tbody></table></div>';
  return html;
}
function docModal(d){
  var isNew = !d;
  var cur = d || { id:'', title:'', type:'보고서', date: todayISO(), author:'윤기준', version:'v1.0', final:false, projectId:'', taskId:'', url:'', note:'' };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>자료명(파일명) <span class="req">*</span></label><input class="field-input" name="title" value="' + esc(cur.title) + '" placeholder="예: 2027년 SDC 에이전틱 AI 고도화 사업계획서(안)" maxlength="140"></div>' +
    '<div class="fg"><label>유형 <span class="req">*</span></label><select class="field-select" name="type">' + DOC_TYPES.map(function(t){ return opt(t, t, cur.type); }).join('') + '</select></div>' +
    '<div class="fg"><label>버전</label><input class="field-input" name="version" value="' + esc(cur.version || 'v1.0') + '" placeholder="예: v1.0"></div>' +
    '<div class="fg"><label>작성일</label><input class="field-input" type="date" name="date" value="' + esc(cur.date || todayISO()) + '"></div>' +
    '<div class="fg"><label>작성자</label><input class="field-input" name="author" value="' + esc(cur.author || '') + '"></div>' +
    '<div class="fg"><label>연결 사업</label><select class="field-select" name="projectId">' + projectOptions(cur.projectId) + '</select></div>' +
    '<div class="fg"><label>연결 업무</label><select class="field-select" name="taskId">' + taskOptions(cur.taskId) + '</select></div>' +
    '<div class="fg span2"><label class="switch"><input type="checkbox" name="final"' + (cur.final ? ' checked' : '') + '><span class="sw"></span>최종본으로 지정</label></div>' +
    '<div class="fg span2"><label>승인된 내부 저장소 링크(URL) 또는 문서번호</label><input class="field-input" name="url" value="' + esc(cur.url || '') + '" placeholder="https://… 링크 또는 온나라 문서번호(예: 온나라 · 문서번호 SDC-2027-0412)"><div class="hint">외부에 공개된 URL은 넣지 마세요. 내부 저장소 주소·문서번호만 기록합니다.</div></div>' +
    '<div class="fg span2"><label>비고(메타데이터)</label><textarea class="field-textarea" name="note" placeholder="문서번호, 쪽수, 보존기간, 주요 내용 등">' + esc(cur.note || '') + '</textarea></div>' +
    '</div>';
  openModal({
    title: isNew ? '자료 등록' : '자료 수정', size:'lg', body: body, submitLabel: isNew ? '등록' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); deleteDoc(d.id); },
    onSubmit: function(form){
      var title = fv(form, 'title'); if(!title){ toast('자료명을 입력해 주세요.', 'err'); return false; }
      var obj = { title:title, type: fv(form, 'type') || '기타', date: fv(form, 'date') || todayISO(), author: fv(form, 'author'), version: fv(form, 'version') || 'v1.0', final: fc(form, 'final'), projectId: fv(form, 'projectId') || '', taskId: fv(form, 'taskId') || '', url: fv(form, 'url'), note: fv(form, 'note'), updatedAt: nowMs() };
      if(isNew){ obj.id = uid('d'); DB.docs.push(obj); } else { var d2 = docById(d.id); if(d2) Object.assign(d2, obj); }
      commit(); toast(isNew ? '자료를 등록했습니다.' : '자료를 수정했습니다.', 'ok'); return true;
    }
  });
}
function deleteDoc(id){
  var d = docById(id); if(!d) return;
  confirmModal({ title:'자료 삭제', danger:true, submitLabel:'삭제', html:'<b>' + esc(d.title) + '</b> 자료를 목록에서 삭제할까요?<br><span class="muted">내부 저장소의 원본 파일은 삭제되지 않습니다.</span>', onConfirm: function(){ tombstone('docs', id); commit(); toast('자료를 삭제했습니다.', 'ok'); } });
}
