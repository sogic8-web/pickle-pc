/* =========================================================================
   SDC 통합 업무관리 플랫폼 — views.js
   종합 대시보드 · 업무 분야 관리 · 업무/일정 관리(계층형·캘린더·간트)
   ========================================================================= */
'use strict';

var VIEW_TITLES = { dash:'종합 대시보드', fields:'업무 분야 관리', tasks:'업무·일정 관리', kpi:'성과관리', budget:'예산관리', docs:'관련 자료 관리', ai:'AI 업무지원', settings:'백업·설정·안내' };

function renderAll(){ renderSidebarState(); renderView(); }
function renderSidebarState(){
  $$('.sb-item').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-view') === UI.view); });
  $$('.tab-item').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-view') === UI.view); });
  var badge = $('#navAlertBadge');
  if(badge){
    var st = stats(); var n = st.soon.length + st.over.length;
    if(n){ badge.hidden = false; badge.textContent = String(n); } else badge.hidden = true;
  }
  var tt = $('#tbTitle'); if(tt) tt.textContent = VIEW_TITLES[UI.view] || 'SDC 업무관리';
  updateSyncUI();
}
function navigate(view){
  UI.view = view;
  document.body.classList.remove('drawer');
  renderSidebarState();
  renderView();
  try{ window.scrollTo({ top:0, behavior:'instant' }); }catch(e){ window.scrollTo(0, 0); }
}
function renderView(){
  var el = $('#view'); if(!el || !DB) return;
  var html = '';
  switch(UI.view){
    case 'dash': html = viewDash(); break;
    case 'fields': html = viewFields(); break;
    case 'tasks': html = viewTasks(); break;
    case 'kpi': html = viewKpi(); break;
    case 'budget': html = viewBudget(); break;
    case 'docs': html = viewDocs(); break;
    case 'ai': html = viewAi(); break;
    case 'settings': html = viewSettings(); break;
    default: html = viewDash();
  }
  el.innerHTML = html;
  fillIcons(el);
  bindViewEvents(el);
}
function bindViewEvents(el){
  /* 동적 마일스톤 행 추가 버튼 등 모달 내부 핸들러는 onReady 에서 연결 */
}
function opt(v, label, cur){ return '<option value="' + esc(v) + '"' + (String(cur == null ? '' : cur) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
function fieldOptions(cur){ return opt('', '미분류', cur) + sortedFields().map(function(f){ return opt(f.id, (f.icon || '') + ' ' + f.name, cur); }).join(''); }
function projectOptions(cur){ return opt('', '(상위 사업 없음 — 분야 직속)', cur) + col('projects').map(function(p){ return opt(p.id, p.name, cur); }).join(''); }
function taskOptions(cur){ return opt('', '(연결 없음)', cur) + col('tasks').map(function(t){ return opt(t.id, t.title, cur); }).join(''); }
function emptyBox(title, sub){
  return '<div class="empty"><div class="empty-ic">' + ico('info', 20) + '</div><b>' + esc(title) + '</b>' + (sub ? esc(sub) : '') + '</div>';
}

/* =========================================================================
   1. 종합 대시보드
   ========================================================================= */
function viewDash(){
  var st = stats();
  var today = todayISO();
  var td = parseISO(today);
  var dow = td.getDay();
  var monday = addDaysISO(today, dow === 0 ? -6 : 1 - dow);
  var weekEnd = addDaysISO(monday, 6);
  var ts = col('tasks');

  /* 오늘의 업무 */
  var todays = ts.filter(function(t){
    if(!isOpen(t)) return false;
    if(t.due === today || t.start === today) return true;
    if(t.start && t.start <= today && t.due >= today && t.importance === '상' && (diffDays(today, t.due) || 0) <= 3) return true;
    return false;
  }).sort(function(a, b){ return String(a.due).localeCompare(String(b.due)); }).slice(0, 6);

  /* 이번 주 업무 */
  var thisWeek = ts.filter(function(t){ return isOpen(t) && t.due > today && t.due <= weekEnd; })
    .sort(function(a, b){ return String(a.due).localeCompare(String(b.due)); }).slice(0, 7);

  /* 기한 임박·지연 */
  var alertList = st.over.slice().sort(function(a, b){ return String(a.due).localeCompare(String(b.due)); })
    .concat(st.soon.slice().sort(function(a, b){ return String(a.due).localeCompare(String(b.due)); })).slice(0, 10);

  /* 분야별 분포 */
  var segs = sortedFields().map(function(f){ return { label:f.name, color:f.color, value:ts.filter(function(t){ return t.fieldId === f.id; }).length }; });
  var unf = ts.filter(function(t){ return !fieldById(t.fieldId); }).length;
  if(unf) segs.push({ label:'미분류', color:'#94A3B8', value:unf });
  var segsNZ = segs.filter(function(s){ return s.value > 0; });
  var totalT = segs.reduce(function(a, b){ return a + b.value; }, 0) || 1;

  /* 주요 보고 일정 */
  var scheds = col('schedules').filter(function(s){ return !s.done && s.date >= today; }).sort(function(a, b){ return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); }).slice(0, 7);
  /* 간부 지시사항 */
  var dirs = col('directives').slice().sort(function(a, b){
    var w = { '대기':0, '진행중':1, '완료':2 };
    var d = (w[a.status] || 0) - (w[b.status] || 0); if(d) return d;
    return String(a.due || '9999').localeCompare(String(b.due || '9999'));
  });

  var html = '';
  html += '<div class="dash-hero"><div><h2>종합 대시보드</h2><div class="dash-date">' + fmtFullDate(today) + ' 기준 · ' + esc(DB.profile.org) + ' ' + esc(DB.profile.dept) + '</div></div>' +
    '<div class="head-actions"><button class="btn" data-act="nav" data-view="tasks"><span data-ic="task"></span>업무·일정 관리</button><button class="btn primary" data-act="add-task"><span data-ic="plus"></span>업무 등록</button></div></div>';

  /* KPI */
  html += '<div class="grid g-kpi">';
  html += '<div class="kpi-card" style="--kc:#1E3A8A;--kbg:#EEF3FC"><div class="kpi-top"><span class="kpi-lb">전체 사업·업무 추진율</span><span class="kpi-ic">' + ico('task', 17) + '</span></div>' +
    '<div class="kpi-val">' + st.avgProgress + '<small>%</small></div><div class="kpi-sub">사업 ' + col('projects').length + ' · 업무 ' + st.total + '건 · 완료 ' + st.done + '건</div><div class="kpi-bar">' + pbar(st.avgProgress) + '</div></div>';
  html += '<div class="kpi-card" style="--kc:#0D9488;--kbg:#E6F7F4"><div class="kpi-top"><span class="kpi-lb">성과 달성률</span><span class="kpi-ic">' + ico('target', 17) + '</span></div>' +
    '<div class="kpi-val">' + st.avgRate + '<small>%</small></div><div class="kpi-sub">지표 ' + st.kpiCount + '개 · 목표달성 ' + st.achieved + ' · 90% 미만 ' + col('kpis').filter(function(k){ return kpiRate(k) < 90; }).length + '</div><div class="kpi-bar">' + pbar(Math.min(st.avgRate, 100), st.avgRate >= 100 ? 'teal' : 'amber') + '</div></div>';
  html += '<div class="kpi-card" style="--kc:#15803D;--kbg:#E8F6EC"><div class="kpi-top"><span class="kpi-lb">예산 집행률 (' + st.budgetYear + '년)</span><span class="kpi-ic">' + ico('wallet', 17) + '</span></div>' +
    '<div class="kpi-val">' + st.bRate + '<small>%</small></div><div class="kpi-sub">확정 ' + fmtNum(st.bConf) + '백만원 · 집행 ' + fmtNum(st.bSpent) + '백만원</div><div class="kpi-bar">' + pbar(st.bRate, 'green') + '</div></div>';
  html += '<div class="kpi-card" style="--kc:#DC2626;--kbg:#FEE2E2"><div class="kpi-top"><span class="kpi-lb">기한 임박(D-7) · 지연</span><span class="kpi-ic">' + ico('alert', 17) + '</span></div>' +
    '<div class="kpi-val">' + (st.soon.length + st.over.length) + '<small>건</small></div><div class="kpi-sub"><span class="badge due">임박 ' + st.soon.length + '</span> <span class="badge over">지연 ' + st.over.length + '</span></div>' +
    '<div class="kpi-bar"><div class="row" style="gap:4px"><div class="pbar amber" style="flex:' + Math.max(st.soon.length, 1) + '"><i style="width:100%"></i></div><div class="pbar red" style="flex:' + Math.max(st.over.length, 1) + '"><i style="width:100%"></i></div></div></div></div>';
  html += '</div>';

  /* 알림 바 */
  if(st.over.length || st.soon.length){
    html += '<div class="alert-bar mt16"><span class="ab-ic">' + ico('bell', 18) + '</span><span>기한 임박 <b>' + st.soon.length + '건</b>, 지연 <b>' + st.over.length + '건</b> 업무가 있습니다. 오늘 처리할 업무를 확인해 주세요.</span>' +
      '<button class="btn sm" data-act="goto-due" data-due="over">지연 업무 보기</button><button class="btn sm" data-act="goto-due" data-due="soon">임박 업무 보기</button></div>';
  } else {
    html += '<div class="alert-bar ok mt16"><span class="ab-ic">' + ico('check', 18) + '</span><span>기한 임박·지연 업무가 없습니다. 모든 업무가 일정대로 추진 중입니다.</span></div>';
  }

  /* 대시보드 그리드 */
  html += '<div class="dash-grid mt16">';

  /* 기한 임박·지연 업무 */
  html += '<div class="card c7"><div class="card-h"><h3><span class="ch-ic">' + ico('alert', 17) + '</span>기한 임박 · 지연 업무</h3><button class="ch-more" data-act="nav" data-view="tasks">전체 보기 →</button></div>';
  if(!alertList.length){ html += '<div class="w-empty">기한 임박·지연 업무가 없습니다.</div>'; }
  else {
    html += '<div class="w-list">';
    alertList.forEach(function(t){
      html += '<div class="w-item"><div class="w-main" role="button" tabindex="0" data-act="edit-task" data-id="' + t.id + '" style="cursor:pointer"><div class="w-title">' + esc(t.title) + '</div>' +
        '<div class="w-meta">' + statusBadge(t) + fieldDot(t.fieldId) + '<span>' + esc(fieldName(t.fieldId)) + '</span>' + (t.projectId ? '<span>· ' + esc(projectName(t.projectId)) + '</span>' : '') + '<span>· ' + esc(t.owner || '-') + ' · 마감 ' + fmtKoShort(t.due) + '</span></div></div>' +
        '<div class="w-side"><div class="quick-edit"><button class="qe-btn" data-act="quick-task" data-id="' + t.id + '" title="상태·진행률 바로 수정">' + ico('sliders', 13) + '</button><button class="qe-btn" data-act="edit-task" data-id="' + t.id + '" title="업무 수정">' + ico('edit', 13) + '</button></div></div></div>';
    });
    html += '</div>';
  }
  html += '</div>';

  /* 주요 사업별 진행률 */
  html += '<div class="card c5"><div class="card-h"><h3><span class="ch-ic">' + ico('flag', 17) + '</span>주요 사업별 진행률</h3><span class="card-sub">' + col('projects').length + '개 사업</span></div><div class="proj-prog">';
  col('projects').forEach(function(p){
    var pr = projectProgress(p.id), cnt = tasksOfProject(p.id).length;
    var cls = pr >= 100 ? 'green' : pr >= 60 ? '' : pr >= 30 ? 'amber' : 'red';
    html += '<div class="pp-row" role="button" tabindex="0" data-act="goto-project" data-id="' + p.id + '" style="cursor:pointer"><div class="pp-top">' + fieldDot(p.fieldId) + '<span class="pp-name">' + esc(p.name) + '</span><span class="pp-pct">' + pr + '%</span></div>' +
      pbar(pr, cls) + '<div class="pp-sub"><span>' + esc(fieldName(p.fieldId)) + ' · 업무 ' + cnt + '건</span><span>' + fmtKoShort(p.start) + ' ~ ' + fmtKoShort(p.end) + '</span></div></div>';
  });
  html += '</div></div>';

  /* 오늘의 업무 */
  html += '<div class="card c6"><div class="card-h"><h3><span class="ch-ic">' + ico('clock', 17) + '</span>오늘의 업무</h3><span class="card-sub">' + fmtKoDow(today) + ' · ' + todays.length + '건</span></div>';
  if(!todays.length){ html += '<div class="w-empty">오늘 마감·착수하는 업무가 없습니다.</div>'; }
  else {
    html += '<div class="w-list">';
    todays.forEach(function(t){
      html += '<div class="w-item"><div class="w-main" role="button" tabindex="0" data-act="edit-task" data-id="' + t.id + '" style="cursor:pointer"><div class="w-title">' + esc(t.title) + '</div><div class="w-meta">' + statusBadge(t) + fieldDot(t.fieldId) + '<span>' + esc(fieldName(t.fieldId)) + '</span><span>· ' + esc(t.owner || '-') + '</span></div></div>' +
        '<div class="w-side"><div class="pb-row" style="width:86px">' + pbar(t.progress, t.progress >= 100 ? 'green' : '') + '<span class="pb-num">' + (Number(t.progress) || 0) + '%</span></div><button class="qe-btn" data-act="quick-task" data-id="' + t.id + '" title="상태·진행률 바로 수정">' + ico('sliders', 13) + '</button></div></div>';
    });
    html += '</div>';
  }
  html += '</div>';

  /* 이번 주 업무 */
  html += '<div class="card c6"><div class="card-h"><h3><span class="ch-ic">' + ico('calendar', 17) + '</span>이번 주 업무</h3><span class="card-sub">' + fmtKoShort(monday) + ' ~ ' + fmtKoShort(weekEnd) + ' · ' + thisWeek.length + '건</span></div>';
  if(!thisWeek.length){ html += '<div class="w-empty">이번 주 남은 기한의 업무가 없습니다.</div>'; }
  else {
    html += '<div class="w-list">';
    thisWeek.forEach(function(t){
      html += '<div class="w-item"><div class="w-main" role="button" tabindex="0" data-act="edit-task" data-id="' + t.id + '" style="cursor:pointer"><div class="w-title">' + esc(t.title) + '</div><div class="w-meta">' + statusBadge(t) + fieldDot(t.fieldId) + '<span>' + esc(fieldName(t.fieldId)) + '</span><span>· ' + esc(t.owner || '-') + '</span></div></div>' +
        '<div class="w-side"><span class="w-day">' + fmtKoDow(t.due) + '</span></div></div>';
    });
    html += '</div>';
  }
  html += '</div>';

  /* 분야별 분포 */
  html += '<div class="card c5"><div class="card-h"><h3><span class="ch-ic">' + ico('layers', 17) + '</span>분야별 업무 분포</h3><button class="ch-more" data-act="nav" data-view="fields">분야 관리 →</button></div>';
  if(!segsNZ.length){ html += '<div class="w-empty">표시할 업무가 없습니다.</div>'; }
  else {
    html += '<div class="donut-wrap"><div class="donut-svg">' + svgDonut(segsNZ, 168) + '</div><div class="donut-legend">';
    segsNZ.forEach(function(sg){
      var pct = Math.round(sg.value / totalT * 100);
      html += '<div class="dl-item"><span class="fdot" style="background:' + esc(sg.color) + '"></span><span class="dl-name">' + esc(sg.label) + '</span><span class="dl-cnt">' + sg.value + '</span><span class="dl-pct">' + pct + '%</span></div>';
    });
    html += '</div></div>';
  }
  html += '</div>';

  /* 주요 보고 일정 */
  html += '<div class="card c7"><div class="card-h"><h3><span class="ch-ic">' + ico('calendar', 17) + '</span>주요 보고 일정</h3><button class="ch-more" data-act="add-schedule">+ 일정 추가</button></div>';
  if(!scheds.length){ html += '<div class="w-empty">예정된 보고 일정이 없습니다.</div>'; }
  else {
    scheds.forEach(function(s){
      var dd = diffDays(today, s.date);
      var dt = parseISO(s.date);
      var dday = dd === 0 ? '오늘' : dd > 0 ? 'D-' + dd : 'D+' + (-dd);
      html += '<div class="sched-item" role="button" tabindex="0" data-act="edit-schedule" data-id="' + s.id + '" style="cursor:pointer"><div class="sched-date"><b>' + (dt ? dt.getDate() : '-') + '</b><span>' + (dt ? (dt.getMonth() + 1) + '월' : '') + '</span></div>' +
        '<div class="sched-body"><div class="sched-title">' + esc(s.title) + '</div><div class="sched-meta"><span class="badge ' + (s.kind === '보고' ? 'blue' : s.kind === '회의' ? 'violet' : s.kind === '행사' ? 'teal' : 'amber') + '">' + esc(s.kind || '보고') + '</span><span>' + esc(s.date) + ' ' + esc(s.time || '') + '</span><span>· ' + esc(s.place || '') + '</span></div></div>' +
        '<div class="w-side"><span class="w-day">' + dday + '</span></div></div>';
    });
  }
  html += '</div>';

  /* 간부 지시사항 */
  html += '<div class="card c12"><div class="card-h"><h3><span class="ch-ic">' + ico('flag', 17) + '</span>간부 지시사항</h3><button class="ch-more" data-act="add-directive">+ 지시사항 추가</button></div>';
  if(!dirs.length){ html += '<div class="w-empty">등록된 간부 지시사항이 없습니다.</div>'; }
  else {
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:2px 18px">';
    dirs.forEach(function(g){
      var di = g.due ? diffDays(today, g.due) : null;
      var dueTxt = g.due ? ('기한 ' + fmtKoShort(g.due) + (g.status !== '완료' && di != null ? (di < 0 ? ' (D+' + (-di) + ')' : di === 0 ? ' (오늘)' : ' (D-' + di + ')') : '')) : '';
      html += '<div class="dir-item" role="button" tabindex="0" data-act="edit-directive" data-id="' + g.id + '" style="cursor:pointer"><div class="dir-body"><div class="dir-text">' + esc(g.text) + '</div><div class="dir-meta">' +
        '<span class="badge ' + (g.status === '완료' ? 'teal' : g.status === '진행중' ? 'blue' : 'amber') + ' dot">' + esc(g.status) + '</span><span>' + esc(g.source) + ' · ' + fmtKoShort(g.date) + '</span><span>· ' + esc(g.owner || '-') + '</span>' + (dueTxt ? '<span class="' + (di != null && di < 0 && g.status !== '완료' ? 'badge red' : '') + '">' + esc(dueTxt) + '</span>' : '') + '</div></div></div>';
    });
    html += '</div>';
  }
  html += '</div>';

  html += '</div>';
  return html;
}

/* =========================================================================
   2. 업무 분야 관리
   ========================================================================= */
function viewFields(){
  var fs = sortedFields();
  var ts = col('tasks'), ps = col('projects');
  var html = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('layers', 19) + '</span>업무 분야 관리</h2><p class="page-sub">SDC 업무를 9대 분야로 나눠 관리합니다. 분야의 이름·색상·아이콘·설명을 자유롭게 추가·수정·삭제할 수 있습니다.</p></div>' +
    '<div class="head-actions"><button class="btn primary" data-act="add-field"><span data-ic="plus"></span>분야 추가</button></div></div>';
  if(!fs.length){ html += '<div class="card">' + emptyBox('등록된 업무 분야가 없습니다', '「분야 추가」로 첫 번째 업무 분야를 만들어 보세요.') + '</div>'; return html; }
  html += '<div class="field-grid">';
  fs.forEach(function(f){
    var pc = ps.filter(function(p){ return p.fieldId === f.id; });
    var tc = ts.filter(function(t){ return t.fieldId === f.id; });
    var avg = tc.length ? Math.round(tc.reduce(function(a, t){ return a + (Number(t.progress) || 0); }, 0) / tc.length) : 0;
    html += '<div class="field-card"><div class="fc-top" style="background:' + esc(f.color) + '"></div><div class="fc-body">' +
      '<div class="fc-icon" style="background:' + esc(f.color) + '1A">' + esc(f.icon || '📁') + '</div>' +
      '<div class="fc-main"><div class="fc-name">' + esc(f.name) + '</div><div class="fc-desc">' + esc(f.desc || '설명이 없습니다.') + '</div>' +
      '<div class="fc-stats"><span class="fc-stat">사업 ' + pc.length + '</span><span class="fc-stat">업무 ' + tc.length + '</span><span class="fc-stat">평균 추진율 ' + avg + '%</span></div></div></div>' +
      '<div class="fc-foot"><div class="pb-row" style="flex:1;max-width:150px">' + pbar(avg, avg >= 100 ? 'green' : avg >= 60 ? '' : avg >= 30 ? 'amber' : 'red') + '<span class="pb-num">' + avg + '%</span></div>' +
      '<div class="row" style="gap:2px"><button class="icon-btn" data-act="edit-field" data-id="' + f.id + '" title="분야 수정">' + ico('edit', 16) + '</button><button class="icon-btn" data-act="del-field" data-id="' + f.id + '" title="분야 삭제" style="color:#B91C1C">' + ico('trash', 16) + '</button></div></div></div>';
  });
  html += '</div>';
  html += '<div class="note mt16">분야를 삭제하면 소속 사업·업무는 지워지지 않고 <b>「미분류」</b>로 이동합니다. 분야별 색상은 대시보드 분포 차트·캘린더·간트차트에 그대로 반영됩니다.</div>';
  return html;
}

function fieldModal(f){
  var isNew = !f;
  var cur = f || { id:'', name:'', color:FIELD_COLORS[0], icon:FIELD_ICONS[0], desc:'' };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>분야명 <span class="req">*</span></label><input class="field-input" name="name" value="' + esc(cur.name) + '" placeholder="예: 주요 사업 및 마일스톤 관리" maxlength="60"></div>' +
    '<div class="fg span2"><label>색상</label><div class="color-row" id="colorRow">' + FIELD_COLORS.map(function(c){ return '<button type="button" class="color-sw' + (c === cur.color ? ' on' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="색상 ' + c + '"></button>'; }).join('') + '</div><input type="hidden" name="color" value="' + esc(cur.color) + '"></div>' +
    '<div class="fg span2"><label>아이콘</label><div class="icon-row" id="iconRow">' + FIELD_ICONS.map(function(ic){ return '<button type="button" class="icon-sw' + (ic === cur.icon ? ' on' : '') + '" data-icon="' + ic + '">' + ic + '</button>'; }).join('') + '</div><input type="hidden" name="icon" value="' + esc(cur.icon) + '"></div>' +
    '<div class="fg span2"><label>설명</label><textarea class="field-textarea" name="desc" placeholder="이 분야에서 다루는 업무 범위" maxlength="200">' + esc(cur.desc || '') + '</textarea></div>' +
    '</div>';
  openModal({
    title: isNew ? '업무 분야 추가' : '업무 분야 수정', body: body, submitLabel: isNew ? '추가' : '저장',
    onReady: function(form){
      $$('#colorRow .color-sw', form).forEach(function(b){ b.addEventListener('click', function(){ $$('#colorRow .color-sw', form).forEach(function(x){ x.classList.remove('on'); }); b.classList.add('on'); form.querySelector('[name=color]').value = b.dataset.color; }); });
      $$('#iconRow .icon-sw', form).forEach(function(b){ b.addEventListener('click', function(){ $$('#iconRow .icon-sw', form).forEach(function(x){ x.classList.remove('on'); }); b.classList.add('on'); form.querySelector('[name=icon]').value = b.dataset.icon; }); });
    },
    onSubmit: function(form){
      var name = fv(form, 'name');
      if(!name){ toast('분야명을 입력해 주세요.', 'err'); return false; }
      if(isNew){
        var maxOrder = col('fields').reduce(function(a, x){ return Math.max(a, +x.order || 0); }, 0);
        DB.fields.push({ id: uid('f'), name:name, color: fv(form, 'color') || FIELD_COLORS[0], icon: fv(form, 'icon') || FIELD_ICONS[0], desc: fv(form, 'desc'), order: maxOrder + 1, updatedAt: nowMs() });
      } else {
        var f2 = fieldById(f.id); if(!f2) return true;
        f2.name = name; f2.color = fv(form, 'color') || f2.color; f2.icon = fv(form, 'icon') || f2.icon; f2.desc = fv(form, 'desc'); f2.updatedAt = nowMs();
      }
      commit(); toast(isNew ? '업무 분야를 추가했습니다.' : '업무 분야를 수정했습니다.', 'ok'); return true;
    }
  });
}
function deleteField(id){
  var f = fieldById(id); if(!f) return;
  var pc = col('projects').filter(function(p){ return p.fieldId === id; }).length;
  var tc = col('tasks').filter(function(t){ return t.fieldId === id; }).length;
  confirmModal({
    title:'업무 분야 삭제', danger:true, submitLabel:'삭제',
    html:'<b>' + esc(f.name) + '</b> 분야를 삭제합니다.<br>소속 사업 ' + pc + '건·업무 ' + tc + '건은 삭제되지 않고 <b>「미분류」</b>로 이동합니다.',
    onConfirm: function(){
      col('projects').forEach(function(p){ if(p.fieldId === id){ p.fieldId = ''; p.updatedAt = nowMs(); } });
      col('tasks').forEach(function(t){ if(t.fieldId === id){ t.fieldId = ''; t.updatedAt = nowMs(); } });
      col('budgets').forEach(function(b){ if(b.fieldId === id){ b.fieldId = ''; b.updatedAt = nowMs(); } });
      tombstone('fields', id);
      commit(); toast('업무 분야를 삭제했습니다.', 'ok');
    }
  });
}

/* =========================================================================
   3. 업무·일정 관리 — 계층형 목록 / 캘린더 / 간트차트
   ========================================================================= */
function viewTasks(){
  var head = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('task', 19) + '</span>업무·일정 관리</h2><p class="page-sub">업무 분야 → 사업 → 세부 업무 → 마일스톤의 계층 구조로 관리하고, 캘린더·간트차트로 일정을 확인합니다.</p></div>' +
    '<div class="head-actions"><div class="seg" role="tablist" aria-label="보기 전환">' +
      '<button class="' + (UI.taskView === 'tree' ? 'on' : '') + '" data-act="task-view" data-v="tree">계층형 목록</button>' +
      '<button class="' + (UI.taskView === 'calendar' ? 'on' : '') + '" data-act="task-view" data-v="calendar">캘린더</button>' +
      '<button class="' + (UI.taskView === 'gantt' ? 'on' : '') + '" data-act="task-view" data-v="gantt">간트차트</button></div>' +
      '<button class="btn" data-act="add-project">' + ico('plus', 15) + ' 사업 등록</button>' +
      '<button class="btn primary" data-act="add-task">' + ico('plus', 15) + ' 업무 등록</button></div></div>';
  var body = UI.taskView === 'calendar' ? tasksCalendarHtml() : UI.taskView === 'gantt' ? tasksGanttHtml() : tasksTreeHtml();
  return head + body;
}

function filteredTasks(){
  var ts = col('tasks').slice();
  var q = (UI.fQuery || '').trim().toLowerCase();
  ts = ts.filter(function(t){
    if(UI.fField !== 'all'){ if(UI.fField === '__none'){ if(fieldById(t.fieldId)) return false; } else if(t.fieldId !== UI.fField) return false; }
    if(UI.fImp !== 'all' && t.importance !== UI.fImp) return false;
    if(UI.fStatus !== 'all'){
      if(UI.fStatus === '지연'){ if(!isOverdue(t) && t.status !== '지연') return false; }
      else if(UI.fStatus === '완료'){ if(t.status !== '완료') return false; }
      else if(UI.fStatus === '진행중'){ if(!isOpen(t) || t.status === '예정' || isOverdue(t)) return false; }
      else if(t.status !== UI.fStatus) return false;
    }
    if(UI.fDue !== 'all'){
      if(UI.fDue === 'soon' && !isSoon(t)) return false;
      if(UI.fDue === 'over' && !isOverdue(t)) return false;
      if(UI.fDue === 'week'){ var dd = diffDays(todayISO(), t.due); if(dd == null || dd < 0 || dd > 7 || !isOpen(t)) return false; }
    }
    if(q){
      var hay = [t.title, t.owner, t.issues, t.plan, fieldName(t.fieldId), projectName(t.projectId)].join(' ').toLowerCase();
      if(hay.indexOf(q) < 0) return false;
    }
    return true;
  });
  var impW = { '상':0, '중':1, '하':2 };
  ts.sort(function(a, b){
    if(UI.fSort === 'imp'){ var d = (impW[a.importance] || 1) - (impW[b.importance] || 1); if(d) return d; return String(a.due).localeCompare(String(b.due)); }
    if(UI.fSort === 'prog') return (Number(a.progress) || 0) - (Number(b.progress) || 0);
    if(UI.fSort === 'recent') return (+b.updatedAt || 0) - (+a.updatedAt || 0);
    return String(a.due || '9999').localeCompare(String(b.due || '9999'));
  });
  return ts;
}

function taskRowHtml(t){
  return '<div class="task-row" data-tid="' + t.id + '"><div class="task-main"><div class="task-title">' + esc(t.title) + (t.repeat && t.repeat !== '없음' ? ' <span class="badge violet" style="margin-left:4px">' + esc(t.repeat) + ' 정기</span>' : '') + '</div>' +
    '<div class="task-meta">' + impBadge(t.importance) + statusBadge(t) + '<span>' + esc(t.owner || '담당 미지정') + '</span><span>' + fmtKoShort(t.start) + ' ~ ' + fmtKoShort(t.due) + '</span>' + (t.issues ? '<span title="' + esc(t.issues) + '" style="color:#B45309;font-weight:700">⚠ 이슈</span>' : '') + '</div></div>' +
    '<div class="task-side"><div class="task-prog">' + pbarRow(t.progress, t.status === '완료' ? 'green' : isOverdue(t) ? 'red' : Number(t.progress) >= 60 ? '' : 'amber') + '</div>' +
    '<div class="task-acts"><button class="icon-btn" data-act="quick-task" data-id="' + t.id + '" title="상태·진행률 바로 수정">' + ico('sliders', 15) + '</button><button class="icon-btn" data-act="edit-task" data-id="' + t.id + '" title="업무 수정">' + ico('edit', 15) + '</button><button class="icon-btn" data-act="del-task" data-id="' + t.id + '" title="업무 삭제" style="color:#B91C1C">' + ico('trash', 15) + '</button></div></div></div>';
}

function tasksTreeHtml(){
  var all = col('tasks');
  var st = stats();
  var vis = filteredTasks();
  var filterActive = UI.fField !== 'all' || UI.fStatus !== 'all' || UI.fImp !== 'all' || UI.fDue !== 'all' || !!UI.fQuery;
  var html = '';

  html += '<div class="toolbar">' +
    '<select class="sel" data-chg="fField" aria-label="분야 필터">' + opt('all', '전체 분야', UI.fField) + sortedFields().map(function(f){ return opt(f.id, (f.icon || '') + ' ' + f.name, UI.fField); }).join('') + opt('__none', '미분류', UI.fField) + '</select>' +
    '<select class="sel" data-chg="fStatus" aria-label="상태 필터">' + ['all'].concat(STATUSES).map(function(s){ return opt(s, s === 'all' ? '전체 상태' : s, UI.fStatus); }).join('') + '</select>' +
    '<select class="sel" data-chg="fImp" aria-label="중요도 필터">' + opt('all', '전체 중요도', UI.fImp) + IMPORTANCES.map(function(s){ return opt(s, '중요도 ' + s, UI.fImp); }).join('') + '</select>' +
    '<select class="sel" data-chg="fSort" aria-label="정렬">' + [['due', '마감일순'], ['imp', '중요도순'], ['prog', '추진율 낮은순'], ['recent', '최근 수정순']].map(function(x){ return opt(x[0], x[1], UI.fSort); }).join('') + '</select>' +
    '<label class="search-mini"><input type="search" data-inp="fQuery" value="' + esc(UI.fQuery) + '" placeholder="업무명·담당자 검색" aria-label="업무 검색"></label>' +
    '<div class="spacer"></div><div class="chips">' +
      '<button class="chip' + (UI.fDue === 'all' ? ' on' : '') + '" data-act="set-due" data-v="all">전체 <span class="cnt">' + st.total + '</span></button>' +
      '<button class="chip amber' + (UI.fDue === 'soon' ? ' on' : '') + '" data-act="set-due" data-v="soon">기한 임박 D-7 <span class="cnt">' + st.soon.length + '</span></button>' +
      '<button class="chip rose' + (UI.fDue === 'over' ? ' on' : '') + '" data-act="set-due" data-v="over">지연 <span class="cnt">' + st.over.length + '</span></button>' +
      '<button class="chip' + (UI.fStatus === '완료' ? ' on' : '') + '" data-act="set-status" data-v="완료">완료 <span class="cnt">' + st.done + '</span></button>' +
    '</div></div>';

  if(filterActive){
    html += '<div class="row wrap" style="margin-bottom:12px"><span class="muted small">조건에 맞는 업무 <b>' + vis.length + '건</b></span><button class="btn xs" data-act="clear-task-filter">필터 초기화</button></div>';
  }

  function visibleTaskRow(t){ return taskRowHtml(t); }
  function projectBlock(p, list){
    var collapsed = !!UI.collapsed[p.id];
    var pr = projectProgress(p.id); var cls = pr >= 100 ? 'green' : pr >= 60 ? '' : pr >= 30 ? 'amber' : 'red';
    var pst = projectStatus(p.id);
    var h = '<div class="proj-block' + (collapsed ? ' collapsed' : '') + '" data-pid="' + p.id + '">' +
      '<div class="proj-head"><button class="proj-toggle" data-act="toggle-proj" data-id="' + p.id + '" aria-label="접기·펼치기">' + ico('chevD', 15) + '</button>' +
      '<div style="min-width:0;flex:1"><div class="proj-name">' + esc(p.name) + '</div><div class="proj-meta">' + statusBadgePlain(pst) + impBadge(p.importance) + '<span>' + esc(p.owner || '-') + '</span><span>' + fmtKo(p.start) + ' ~ ' + fmtKo(p.end) + '</span><span>업무 ' + tasksOfProject(p.id).length + '건</span></div></div>' +
      '<div class="proj-prog-inline">' + pbar(pr, cls) + '<span class="pb-num">' + pr + '%</span></div>' +
      '<div class="proj-acts"><button class="btn xs" data-act="add-task" data-project="' + p.id + '" data-field="' + esc(p.fieldId || '') + '">' + ico('plus', 12) + ' 세부 업무</button><button class="icon-btn" data-act="edit-project" data-id="' + p.id + '" title="사업 수정">' + ico('edit', 15) + '</button><button class="icon-btn" data-act="del-project" data-id="' + p.id + '" title="사업 삭제" style="color:#B91C1C">' + ico('trash', 15) + '</button></div></div>';
    if(p.milestones && p.milestones.length){
      h += '<div class="proj-bar"><span class="proj-bar-lb">◆ 마일스톤</span>' + p.milestones.map(function(m){
        var od = !m.done && m.date && diffDays(todayISO(), m.date) < 0;
        return '<span class="ms-chip ' + (m.done ? 'done' : od ? 'over' : '') + '" title="' + esc(m.title + ' · ' + fmtKo(m.date)) + '"><span class="dia">◆</span>' + esc(m.title) + ' <span class="muted">' + fmtKoShort(m.date) + '</span></span>';
      }).join('') + '</div>';
    }
    h += '<div class="proj-body">';
    if(list.length){ list.forEach(function(t){ h += visibleTaskRow(t); }); }
    else if(!tasksOfProject(p.id).length){ h += '<div class="empty" style="padding:14px"><span class="small">이 사업에 등록된 세부 업무가 아직 없습니다. 「+ 세부 업무」로 추가해 보세요.</span></div>'; }
    else { h += '<div class="empty" style="padding:14px"><span class="small">현재 필터 조건에 맞는 세부 업무가 없습니다.</span></div>'; }
    h += '</div></div>';
    return h;
  }

  var order = sortedFields().slice();
  order.push(null); /* 미분류 */
  var rendered = 0;
  order.forEach(function(f){
    var fid = f ? f.id : '';
    var pool = vis.filter(function(t){ return f ? t.fieldId === fid : !fieldById(t.fieldId); });
    var projects = f ? col('projects').filter(function(p){ return p.fieldId === fid; }) : col('projects').filter(function(p){ return !fieldById(p.fieldId); });
    if(!f && !pool.length && !projects.length) return;
    if(f && !pool.length && !projects.length && filterActive) return;
    if(f && filterActive && !pool.length) return;
    html += '<div class="tree-field"><div class="tf-head"><span class="tf-ic" style="background:' + (f ? esc(f.color) + '1F' : '#F1F5F9') + '">' + (f ? esc(f.icon || '📁') : '📁') + '</span>' +
      '<span class="tf-name">' + esc(f ? f.name : '미분류') + '</span><span class="tf-cnt">사업 ' + projects.length + ' · 업무 ' + pool.length + '</span><span class="tf-line"></span>' +
      '<button class="btn xs" data-act="add-task" data-field="' + fid + '">' + ico('plus', 12) + ' 업무 추가</button></div>';
    if(!projects.length && !pool.length){
      html += '<div class="proj-block"><div class="empty" style="padding:18px"><b>등록된 사업·업무가 없습니다</b>이 분야에 사업이나 업무를 추가해 보세요.</div></div>';
    }
    projects.forEach(function(p){ rendered++; html += projectBlock(p, pool.filter(function(t){ return t.projectId === p.id; })); });
    var loose = pool.filter(function(t){ return !t.projectId || !projectById(t.projectId); });
    if(loose.length){
      html += '<div class="proj-block"><div class="proj-body"><div class="loose-label">분야 직속 업무</div>';
      loose.forEach(function(t){ html += visibleTaskRow(t); });
      html += '</div></div>';
    }
    html += '</div>';
  });
  if(!rendered && !vis.length && !col('tasks').length){ html += '<div class="card">' + emptyBox('등록된 업무가 없습니다', '「업무 등록」으로 첫 업무를 만들어 보세요.') + '</div>'; }
  return html;
}

/* ------------------------------ 캘린더 ------------------------------ */
function eventsByDate(){
  var map = {};
  col('tasks').forEach(function(t){
    if(!t.due) return;
    (map[t.due] = map[t.due] || []).push({ kind:'task', id:t.id, title:t.title, color: t.status === '완료' ? '#94A3B8' : (isOverdue(t) ? '#DC2626' : fieldColor(t.fieldId)), cls: t.status === '완료' ? 'done' : isOverdue(t) ? 'over' : '', task:t });
  });
  col('schedules').forEach(function(s){
    if(!s.date) return;
    (map[s.date] = map[s.date] || []).push({ kind:'sched', id:s.id, title:(s.time ? s.time + ' ' : '') + s.title, cls:'sched', color:'#64748B', sched:s });
  });
  Object.keys(map).forEach(function(k){ map[k].sort(function(a, b){ return (a.kind === 'sched' ? 0 : 1) - (b.kind === 'sched' ? 0 : 1); }); });
  return map;
}
function monthMatrix(year, month){
  var first = new Date(year, month, 1);
  var start = new Date(year, month, 1 - first.getDay());
  var out = [];
  for(var i = 0; i < 42; i++){ var d = new Date(start); d.setDate(start.getDate() + i); out.push(isoDate(d)); }
  return out;
}
function evButtons(evs, date, limit){
  var html = '', shown = evs.slice(0, limit || 3);
  shown.forEach(function(ev){
    var act = ev.kind === 'task' ? 'edit-task' : 'edit-schedule';
    html += '<button class="cal-ev ' + ev.cls + '" style="--c:' + ev.color + '" data-act="' + act + '" data-id="' + ev.id + '" title="' + esc(ev.title) + '">' + esc(ev.title) + '</button>';
  });
  if(limit && evs.length > limit){ var extra = evs.length - limit; html += '<button class="cal-more" data-act="cal-day" data-date="' + date + '">+' + extra + (window.innerWidth <= 720 ? '' : '개 더보기') + '</button>'; }
  return html;
}
function miniMonthHtml(y, m, evMap, opt){
  opt = opt || {};
  var mat = monthMatrix(y, m), today = todayISO();
  var count = 0; Object.keys(evMap).forEach(function(k){ if(k.slice(0, 7) === y + '-' + pad2(m + 1)) count += evMap[k].filter(function(e){ return e.kind === 'task'; }).length; });
  var h = '<div class="mini-month"><div class="mm-head">' + (opt.linkMonth === false ? '<b>' + y + '년 ' + (m + 1) + '월</b>' : '<button class="mm-head-link" data-act="cal-month" data-ym="' + y + '-' + pad2(m + 1) + '" style="border:0;background:transparent;padding:0;cursor:pointer"><b>' + y + '.' + (m + 1) + '</b></button>') +
    '<span>업무 ' + count + '건</span></div><div class="mm-grid">' + DOW_SHORT.map(function(d){ return '<div class="mm-dow">' + d + '</div>'; }).join('');
  mat.forEach(function(date){
    var d = parseISO(date); var out = d.getMonth() !== m; var evs = evMap[date] || [];
    var hasTask = evs.some(function(e){ return e.kind === 'task'; });
    var hasOver = evs.some(function(e){ return e.cls === 'over'; });
    var cls = 'mm-day' + (out ? ' out' : '') + (date === today ? ' today' : '') + (hasTask ? ' has' : '');
    if(date === today) cls = 'mm-day today' + (hasTask ? ' has' : '');
    h += '<button class="' + cls + '" data-act="cal-day" data-date="' + date + '" data-gomonth="' + date.slice(0, 7) + '" title="' + fmtKo(date) + ' · ' + evs.length + '건">' + d.getDate() + (hasTask ? '<span class="mm-dots">' + evs.slice(0, 3).map(function(e){ return '<i class="' + (e.cls === 'over' ? 'red' : '') + '" style="background:' + (e.cls === 'over' ? '' : e.color) + '"></i>'; }).join('') + '</span>' : '') + '</button>';
  });
  h += '</div>';
  if(opt.list){
    var evs = [];
    Object.keys(evMap).sort().forEach(function(k){ if(k.slice(0, 7) === y + '-' + pad2(m + 1)) evMap[k].forEach(function(e){ evs.push({ date:k, ev:e }); }); });
    if(evs.length){
      h += '<div class="mm-list">' + evs.slice(0, 5).map(function(x){ return '<div class="mm-li"><span>' + fmtKoShort(x.date) + '</span><i class="fdot" style="background:' + x.ev.color + '"></i><b>' + esc(x.ev.title) + '</b></div>'; }).join('') + (evs.length > 5 ? '<div class="mm-li"><span></span><b class="muted">외 ' + (evs.length - 5) + '건</b></div>' : '') + '</div>';
    }
  }
  h += '</div>';
  return h;
}
function tasksCalendarHtml(){
  var evMap = eventsByDate();
  var today = todayISO();
  if(!UI.calCursor) UI.calCursor = today;
  var cur = parseISO(UI.calCursor) || parseISO(today);
  var y = cur.getFullYear(), m = cur.getMonth();
  var label = '', grid = '', navUnit = 'month';

  if(UI.calMode === 'month'){
    label = y + '년 ' + (m + 1) + '월';
    var mat = monthMatrix(y, m);
    grid = '<div class="cal-grid-wrap"><div class="cal-dow">' + DOW_KO.map(function(d, i){ return '<div class="' + (i === 0 ? 'sun' : i === 6 ? 'sat' : '') + '">' + d + '</div>'; }).join('') + '</div><div class="cal-grid">';
    mat.forEach(function(date){
      var d = parseISO(date); var out = d.getMonth() !== m; var evs = evMap[date] || []; var dow = d.getDay();
      grid += '<div class="cal-cell' + (out ? ' out' : '') + (date === today ? ' today' : '') + (dow === 0 ? ' sun' : dow === 6 ? ' sat' : '') + '"><button class="cal-dnum" data-act="cal-day" data-date="' + date + '" style="border:0;background:' + (date === today ? '' : 'transparent') + ';cursor:pointer">' + d.getDate() + '</button>' + evButtons(evs, date, 3) + '</div>';
    });
    grid += '</div></div>';
  } else if(UI.calMode === 'week'){
    navUnit = 'week';
    var startW = addDaysISO(UI.calCursor, -cur.getDay());
    var endW = addDaysISO(startW, 6);
    label = fmtKo(startW) + ' ~ ' + fmtKo(endW);
    grid = '<div class="cal-grid-wrap"><div class="week-grid">';
    for(var i = 0; i < 7; i++){
      var date = addDaysISO(startW, i); var d = parseISO(date); var evs = evMap[date] || [];
      grid += '<div class="week-col' + (date === today ? ' today' : '') + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '"><div class="week-head"><b>' + d.getDate() + '</b><span>' + DOW_KO[i] + '요일</span></div>' + (evs.length ? evButtons(evs, date, 20) : '<div class="tiny muted center" style="padding:10px 0">일정 없음</div>') + '</div>';
    }
    grid += '</div></div>';
  } else if(UI.calMode === 'quarter'){
    navUnit = 'quarter';
    var q = Math.floor(m / 3);
    label = y + '년 ' + (q + 1) + '분기';
    var months = [q * 3, q * 3 + 1, q * 3 + 2];
    grid = '<div class="month-sections">' + months.map(function(mm){ return miniMonthHtml(y, mm, evMap, { linkMonth:true, list:true }); }).join('') + '</div>';
  } else {
    navUnit = 'year';
    label = y + '년';
    var h2 = '<div class="year-grid">';
    for(var mm2 = 0; mm2 < 12; mm2++) h2 += miniMonthHtml(y, mm2, evMap, { linkMonth:true, list:false });
    h2 += '</div>';
    grid = h2;
  }

  var html = '<div class="cal-head"><div class="seg">' + [['year', '연간'], ['quarter', '분기'], ['month', '월간'], ['week', '주간']].map(function(x){ return '<button class="' + (UI.calMode === x[0] ? 'on' : '') + '" data-act="cal-mode" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<div class="cal-nav"><button class="icon-btn" data-act="cal-nav" data-v="-1" aria-label="이전">' + ico('chevL', 16) + '</button><button class="icon-btn" data-act="cal-nav" data-v="1" aria-label="다음">' + ico('chevR', 16) + '</button></div>' +
    '<div class="cal-label">' + label + '</div><button class="btn sm" data-act="cal-today">오늘</button>' +
    '<div class="spacer"></div><div class="row small muted" style="gap:10px;flex-wrap:wrap"><span class="row" style="gap:4px"><i class="fdot" style="background:#1E3A8A"></i>업무(마감일)</span><span class="row" style="gap:4px"><span class="badge outline" style="height:14px;padding:0 4px"></span>보고 일정</span><span class="row" style="gap:4px"><i class="fdot" style="background:#DC2626"></i>지연</span></div></div>';

  html += grid;

  if(UI.calSelectedDay && (UI.calMode === 'month' || UI.calMode === 'week')){
    var sel = UI.calSelectedDay; var sevs = evMap[sel] || [];
    html += '<div class="card cal-day-panel"><div class="card-h"><h3>' + ico('calendar', 16) + ' ' + fmtFullDate(sel) + ' 일정</h3><div class="row"><button class="btn xs" data-act="add-task" data-start="' + sel + '" data-due="' + sel + '">+ 이 날 업무 추가</button><button class="icon-btn" data-act="cal-day-close" aria-label="닫기">' + ico('x', 15) + '</button></div></div>';
    if(!sevs.length) html += '<div class="w-empty">등록된 업무·일정이 없습니다.</div>';
    else sevs.forEach(function(ev){
      var act = ev.kind === 'task' ? 'edit-task' : 'edit-schedule';
      html += '<div class="day-ev-row"><i class="fdot" style="background:' + ev.color + '"></i><div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:700">' + esc(ev.title) + '</div>' + (ev.kind === 'task' ? '<div class="task-meta">' + statusBadge(ev.task) + impBadge(ev.task.importance) + '<span>' + esc(fieldName(ev.task.fieldId)) + '</span><span>· ' + esc(ev.task.owner || '-') + '</span></div>' : '<div class="task-meta"><span class="badge outline">' + esc(ev.sched.kind || '일정') + '</span><span>' + esc(ev.sched.place || '') + '</span></div>') + '</div><button class="btn xs" data-act="' + act + '" data-id="' + ev.id + '">수정</button></div>';
    });
    html += '</div>';
  }
  return html;
}

/* ------------------------------ 간트차트 ------------------------------ */
function ganttRange(){
  var today = todayISO();
  var allDates = [];
  col('projects').forEach(function(p){ if(p.start) allDates.push(p.start); if(p.end) allDates.push(p.end); });
  col('tasks').forEach(function(t){ if(t.start) allDates.push(t.start); if(t.due) allDates.push(t.due); });
  allDates.sort();
  var minD = allDates[0] || today, maxD = allDates[allDates.length - 1] || today;
  var r = UI.ganttRange;
  if(r === 'year'){ var y = nextYear(); return { start: y + '-01-01', end: y + '-12-31' }; }
  if(r === '90') return { start: addDaysISO(today, -30), end: addDaysISO(today, 59) };
  if(r === '6m') return { start: today, end: addDaysISO(today, 180) };
  return { start: addDaysISO(minD, -3), end: addDaysISO(maxD, 3) };
}
function tasksGanttHtml(){
  var range = ganttRange();
  var start = range.start, end = range.end;
  var totalDays = Math.max(1, (diffDays(start, end) || 1) + 1);
  var unit = totalDays <= 45 ? 'day' : totalDays <= 240 ? 'week' : 'month';
  var cols = [];
  if(unit === 'day'){
    for(var i = 0; i < totalDays; i++){ var d = addDaysISO(start, i); cols.push({ start:d, end:d, label: fmtKoShort(d), title: fmtFullDate(d) }); }
  } else if(unit === 'week'){
    var ws = start; ws = addDaysISO(ws, -parseISO(ws).getDay());
    while(ws <= end){ var we = addDaysISO(ws, 6); cols.push({ start:ws < start ? start : ws, end:we > end ? end : we, label: fmtKoShort(ws), title: fmtKo(ws) + ' 주' }); ws = addDaysISO(ws, 7); }
  } else {
    var cur = parseISO(start); var cy = cur.getFullYear(), cm = cur.getMonth();
    var eD = parseISO(end);
    while(cy < eD.getFullYear() || (cy === eD.getFullYear() && cm <= eD.getMonth())){
      var cs = new Date(cy, cm, 1), ce = new Date(cy, cm + 1, 0);
      var sISO = isoDate(cs) < start ? start : isoDate(cs), eISO = isoDate(ce) > end ? end : isoDate(ce);
      cols.push({ start:sISO, end:eISO, label: (cy === parseISO(start).getFullYear() ? (cm + 1) + '월' : (String(cy).slice(2) + '.' + (cm + 1))), title: cy + '년 ' + (cm + 1) + '월' });
      cm++; if(cm > 11){ cm = 0; cy++; }
    }
  }
  function pos(dateISO){
    return clamp((diffDays(start, dateISO) || 0) / totalDays * 100, 0, 100);
  }
  function bar(s, e, prog, cls, act, id, tip, isProj){
    if(!s || !e) return '';
    var cs = s < start ? start : s, ce = e > end ? end : e;
    if(ce < start || cs > end) return '';
    var l = pos(cs), r = pos(addDaysISO(ce, 1));
    var w = Math.max(1.2, r - l);
    return '<button class="gantt-bar ' + (isProj ? 'proj-bar ' : '') + (cls || '') + '" style="left:' + l.toFixed(2) + '%;width:' + w.toFixed(2) + '%;--bc:' + (isProj ? '#1E3A8A' : '') + '" data-act="' + act + '" data-id="' + id + '" title="' + esc(tip) + '"><i style="width:' + clamp(prog, 0, 100) + '%"></i></button>';
  }
  var today = todayISO();
  var todayPos = (today >= start && today <= end) ? pos(today) : null;
  var gridLines = '<div class="g-grid">' + cols.map(function(){ return '<i></i>'; }).join('') + '</div>';

  var rows = '';
  var ps = col('projects').slice().sort(function(a, b){
    var fa = sortedFields().findIndex(function(f){ return f.id === a.fieldId; }), fb = sortedFields().findIndex(function(f){ return f.id === b.fieldId; });
    return fa - fb;
  });
  var shownCount = 0;
  ps.forEach(function(p){
    var pt = tasksOfProject(p.id).slice().sort(function(a, b){ return String(a.start).localeCompare(String(b.start)); });
    var pVis = (p.end >= start && p.start <= end) || pt.some(function(t){ return t.due >= start && t.start <= end; });
    if(!pVis) return;
    shownCount++;
    var pr = projectProgress(p.id);
    rows += '<div class="gantt-row proj"><div class="g-left">' + fieldDot(p.fieldId) + '<span class="g-name" title="' + esc(p.name) + '">' + esc(p.name) + '</span><span class="g-pct">' + pr + '%</span></div><div class="gantt-lane">' + gridLines +
      bar(p.start, p.end, pr, '', 'edit-project', p.id, p.name + ' · ' + fmtKo(p.start) + '~' + fmtKo(p.end) + ' (' + pr + '%)', true) +
      (p.milestones || []).map(function(m){ if(!m.date || m.date < start || m.date > end) return ''; return '<span class="g-ms' + (m.done ? ' done' : '') + '" style="left:' + pos(m.date).toFixed(2) + '%" data-act="edit-project" data-id="' + p.id + '" title="◆ ' + esc(m.title) + ' · ' + fmtKo(m.date) + '"></span>'; }).join('') +
      '</div></div>';
    pt.forEach(function(t){
      if(t.due < start || t.start > end) return;
      var cls = t.status === '완료' ? 'done' : isOverdue(t) ? 'over' : t.status === '보류' ? 'hold' : t.status === '예정' ? 'todo' : '';
      var di = dueInfo(t); var dtxt = di.kind === 'over' ? ' (지연 D+' + di.days + ')' : di.kind === 'soon' ? ' (D-' + di.d + ')' : '';
      rows += '<div class="gantt-row"><div class="g-left"><span class="g-dot" style="width:6px;height:6px;border-radius:50%;background:' + (cls === 'over' ? '#DC2626' : '#94A3B8') + ';flex:none"></span><span class="g-name" title="' + esc(t.title) + '">' + esc(t.title) + '</span><span class="g-pct">' + (Number(t.progress) || 0) + '%</span></div><div class="gantt-lane">' + gridLines +
        bar(t.start, t.due, t.progress, cls, 'edit-task', t.id, t.title + ' · ' + fmtKo(t.start) + '~' + fmtKo(t.due) + ' (' + (Number(t.progress) || 0) + '%)' + dtxt, false) + '</div></div>';
    });
  });
  /* 사업에 연결되지 않은 업무 */
  var loose = col('tasks').filter(function(t){ return !t.projectId || !projectById(t.projectId); }).filter(function(t){ return !(t.due < start || t.start > end); });
  if(loose.length){
    rows += '<div class="gantt-row proj"><div class="g-left"><span class="g-name">분야 직속 업무</span></div><div class="gantt-lane">' + gridLines + '</div></div>';
    loose.forEach(function(t){
      var cls = t.status === '완료' ? 'done' : isOverdue(t) ? 'over' : t.status === '보류' ? 'hold' : t.status === '예정' ? 'todo' : '';
      rows += '<div class="gantt-row"><div class="g-left"><span class="g-name" title="' + esc(t.title) + '">' + esc(t.title) + '</span><span class="g-pct">' + (Number(t.progress) || 0) + '%</span></div><div class="gantt-lane">' + gridLines + bar(t.start, t.due, t.progress, cls, 'edit-task', t.id, t.title + ' · ' + fmtKo(t.start) + '~' + fmtKo(t.due), false) + '</div></div>';
    });
  }

  var html = '<div class="toolbar"><div class="seg">' + [['all', '전체 기간'], ['year', nextYear() + '년'], ['90', '최근 90일'], ['6m', '향후 6개월']].map(function(x){ return '<button class="' + (UI.ganttRange === x[0] ? 'on' : '') + '" data-act="gantt-range" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<span class="muted small">' + fmtKo(start) + ' ~ ' + fmtKo(end) + ' · ' + (unit === 'day' ? '일간' : unit === 'week' ? '주간' : '월간') + ' 축 · 사업 ' + shownCount + '개</span></div>';
  html += '<div class="gantt-wrap"><div class="gantt-scroll"><div class="gantt-inner">' +
    '<div class="gantt-head"><div class="g-left">사업 · 세부 업무</div><div class="gantt-cols">' + cols.map(function(c){ return '<div class="gantt-col" title="' + esc(c.title) + '">' + esc(c.label) + '</div>'; }).join('') + '</div></div>' +
    '<div class="gantt-body">' + (rows || '<div class="empty">선택한 기간에 표시할 사업·업무가 없습니다.</div>') +
      (todayPos != null ? '<div class="g-today" style="left:calc(236px + (100% - 236px) * ' + (todayPos / 100).toFixed(4) + ')"><span>오늘 ' + fmtKoShort(today) + '</span></div>' : '') +
    '</div></div></div>' +
    '<div class="gantt-legend"><span><i class="lg-bar" style="background:#1E3A8A"></i>사업</span><span><i class="lg-bar" style="background:#2B4C9B"></i>진행중</span><span><i class="lg-bar" style="background:#16A34A"></i>완료</span><span><i class="lg-bar" style="background:#DC2626"></i>지연</span><span><i class="lg-bar" style="background:#64748B"></i>예정</span><span><i class="lg-bar" style="background:#D97706"></i>보류</span><span><i class="lg-dia"></i>마일스톤</span><span><i style="display:inline-block;width:0;height:12px;border-left:2px dashed #DC2626"></i>오늘</span></div></div>';
  return html;
}

/* =========================================================================
   업무·사업 모달
   ========================================================================= */
function taskModal(task, defaults){
  defaults = defaults || {};
  var isNew = !task;
  var cur = task || { id:'', title:'', fieldId: defaults.fieldId || (sortedFields()[0] ? sortedFields()[0].id : ''), projectId: defaults.projectId || '', owner:'윤기준', start: defaults.start || todayISO(), due: defaults.due || addDaysISO(todayISO(), 7), importance:'중', status:'예정', progress:0, repeat:'없음', issues:'', plan:'' };
  function projOpts(fid, curPid){
    return opt('', '(상위 사업 없음 — 분야 직속)', curPid) + col('projects').filter(function(p){ return !fid || p.fieldId === fid; }).map(function(p){ return opt(p.id, p.name, curPid); }).join('');
  }
  var body = '<div class="form-grid">' +
    '<div class="fg span3"><label>업무명 <span class="req">*</span></label><input class="field-input" name="title" value="' + esc(cur.title) + '" placeholder="예: 2027년 1분기 예산 배정 요구" maxlength="140"></div>' +
    '<div class="fg"><label>업무 분야 <span class="req">*</span></label><select class="field-select" name="fieldId">' + fieldOptions(cur.fieldId) + '</select></div>' +
    '<div class="fg"><label>상위 사업</label><select class="field-select" name="projectId" id="tProjectSel">' + projOpts(cur.fieldId, cur.projectId) + '</select></div>' +
    '<div class="fg"><label>담당자</label><input class="field-input" name="owner" value="' + esc(cur.owner) + '" placeholder="예: 윤기준 / SDC 운영팀"></div>' +
    '<div class="fg"><label>정기업무 반복</label><select class="field-select" name="repeat">' + REPEATS.map(function(r){ return opt(r, r, cur.repeat); }).join('') + '</select></div>' +
    '<div class="fg"><label>시작일</label><input class="field-input" type="date" name="start" value="' + esc(cur.start) + '"></div>' +
    '<div class="fg"><label>완료예정일 <span class="req">*</span></label><input class="field-input" type="date" name="due" value="' + esc(cur.due) + '"></div>' +
    '<div class="fg"><label>중요도</label><select class="field-select" name="importance">' + IMPORTANCES.map(function(r){ return opt(r, r, cur.importance); }).join('') + '</select></div>' +
    '<div class="fg"><label>진행상태</label><select class="field-select" name="status">' + STATUSES.map(function(r){ return opt(r, r, cur.status); }).join('') + '</select></div>' +
    '<div class="fg span3"><label>추진율 <span class="muted" style="font-weight:600">(0~100%)</span></label><div class="inp-row"><input type="range" min="0" max="100" step="5" value="' + (Number(cur.progress) || 0) + '" id="tProgRange"><input type="number" name="progress" min="0" max="100" value="' + (Number(cur.progress) || 0) + '" id="tProgNum"></div></div>' +
    '<div class="fg span3"><label>문제점 · 이슈</label><textarea class="field-textarea" name="issues" placeholder="추진 중 문제점, 병목, 협의가 필요한 사항">' + esc(cur.issues || '') + '</textarea></div>' +
    '<div class="fg span3"><label>향후 계획</label><textarea class="field-textarea" name="plan" placeholder="다음 단계 일정·조치 계획">' + esc(cur.plan || '') + '</textarea></div>' +
    '</div>';
  openModal({
    title: isNew ? '업무 등록' : '업무 수정', size:'lg', body: body, submitLabel: isNew ? '업무 등록' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); deleteTask(task.id); },
    onReady: function(form){
      var sel = form.querySelector('[name=fieldId]');
      var psel = form.querySelector('#tProjectSel');
      sel.addEventListener('change', function(){
        var fid = sel.value, curP = psel.value;
        psel.innerHTML = projOpts(fid, '');
        if(curP && col('projects').some(function(p){ return p.id === curP && p.fieldId === fid; })) psel.value = curP;
      });
      var r = form.querySelector('#tProgRange'), n = form.querySelector('#tProgNum');
      r.addEventListener('input', function(){ n.value = r.value; });
      n.addEventListener('input', function(){ r.value = clamp(parseInt(n.value || '0', 10) || 0, 0, 100); });
    },
    onSubmit: function(form){
      var title = fv(form, 'title'); if(!title){ toast('업무명을 입력해 주세요.', 'err'); return false; }
      var due = fv(form, 'due'); if(!due){ toast('완료예정일을 입력해 주세요.', 'err'); return false; }
      var start = fv(form, 'start') || due;
      if(start > due){ toast('시작일이 완료예정일보다 늦습니다.', 'err'); return false; }
      var obj = { title:title, fieldId: fv(form, 'fieldId'), projectId: fv(form, 'projectId') || '', owner: fv(form, 'owner'), start:start, due:due,
        importance: fv(form, 'importance') || '중', status: fv(form, 'status') || '예정', progress: clamp(parseInt(fv(form, 'progress') || '0', 10) || 0, 0, 100),
        repeat: fv(form, 'repeat') || '없음', issues: fv(form, 'issues'), plan: fv(form, 'plan'), updatedAt: nowMs() };
      if(obj.status === '완료') obj.progress = 100;
      if(isNew){ obj.id = uid('t'); DB.tasks.push(obj); }
      else { var t2 = taskById(task.id); if(!t2) return true; Object.assign(t2, obj); }
      commit(); toast(isNew ? '업무를 등록했습니다.' : '업무를 수정했습니다.', 'ok'); return true;
    }
  });
}
function deleteTask(id){
  var t = taskById(id); if(!t) return;
  confirmModal({
    title:'업무 삭제', danger:true, submitLabel:'삭제',
    html:'<b>' + esc(t.title) + '</b> 업무를 삭제합니다. 이 작업은 되돌릴 수 없습니다.',
    onConfirm: function(){ tombstone('tasks', id); commit(); toast('업무를 삭제했습니다.', 'ok'); }
  });
}
function quickTaskModal(id){
  var t = taskById(id); if(!t) return;
  var body = '<div class="note" style="margin-bottom:12px"><b>' + esc(t.title) + '</b><br><span class="muted">' + esc(fieldName(t.fieldId)) + (t.projectId ? ' · ' + esc(projectName(t.projectId)) : '') + ' · 담당 ' + esc(t.owner || '-') + ' · 마감 ' + fmtKo(t.due) + '</span></div>' +
    '<div class="form-grid">' +
    '<div class="fg"><label>진행상태</label><select class="field-select" name="status">' + STATUSES.map(function(r){ return opt(r, r, t.status); }).join('') + '</select></div>' +
    '<div class="fg"><label>추진율 (0~100%)</label><div class="inp-row"><input type="range" min="0" max="100" step="5" value="' + (Number(t.progress) || 0) + '" id="qProgRange"><input type="number" name="progress" min="0" max="100" value="' + (Number(t.progress) || 0) + '" id="qProgNum"></div></div>' +
    '<div class="fg span2"><label>문제점 · 이슈</label><textarea class="field-textarea" name="issues">' + esc(t.issues || '') + '</textarea></div>' +
    '<div class="fg span2"><label>향후 계획</label><textarea class="field-textarea" name="plan">' + esc(t.plan || '') + '</textarea></div>' +
    '</div>';
  openModal({
    title:'상태 · 추진율 바로 수정', size:'', body: body, submitLabel:'반영',
    onReady: function(form){
      var r = form.querySelector('#qProgRange'), n = form.querySelector('#qProgNum');
      r.addEventListener('input', function(){ n.value = r.value; });
      n.addEventListener('input', function(){ r.value = clamp(parseInt(n.value || '0', 10) || 0, 0, 100); });
      form.querySelector('[name=status]').addEventListener('change', function(e){ if(e.target.value === '완료'){ r.value = 100; n.value = 100; } });
    },
    onSubmit: function(form){
      t.status = fv(form, 'status') || t.status;
      t.progress = clamp(parseInt(fv(form, 'progress') || '0', 10) || 0, 0, 100);
      if(t.status === '완료') t.progress = 100;
      t.issues = fv(form, 'issues'); t.plan = fv(form, 'plan'); t.updatedAt = nowMs();
      commit(); toast('업무 상태를 반영했습니다.', 'ok'); return true;
    }
  });
}
function projectModal(project, defaults){
  defaults = defaults || {};
  var isNew = !project;
  var cur = project || { id:'', name:'', fieldId: defaults.fieldId || (sortedFields()[0] ? sortedFields()[0].id : ''), owner:'', start: todayISO(), end: addDaysISO(todayISO(), 30), importance:'상', desc:'', milestones:[], issues:'', plan:'' };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>사업명 <span class="req">*</span></label><input class="field-input" name="name" value="' + esc(cur.name) + '" placeholder="예: 2027년 에이전틱 AI 고도화 사업" maxlength="140"></div>' +
    '<div class="fg"><label>업무 분야 <span class="req">*</span></label><select class="field-select" name="fieldId">' + fieldOptions(cur.fieldId) + '</select></div>' +
    '<div class="fg"><label>총괄 담당</label><input class="field-input" name="owner" value="' + esc(cur.owner || '') + '" placeholder="예: 윤기준"></div>' +
    '<div class="fg"><label>사업 시작일</label><input class="field-input" type="date" name="start" value="' + esc(cur.start) + '"></div>' +
    '<div class="fg"><label>사업 종료일</label><input class="field-input" type="date" name="end" value="' + esc(cur.end) + '"></div>' +
    '<div class="fg"><label>중요도</label><select class="field-select" name="importance">' + IMPORTANCES.map(function(r){ return opt(r, r, cur.importance); }).join('') + '</select></div>' +
    '<div class="fg"><label>추진율 <span class="muted" style="font-weight:600">(자동)</span></label><div class="field-input" style="display:flex;align-items:center;background:#F8FAFC;color:#64748B;font-weight:700">' + (isNew ? '세부 업무 추진율 평균으로 자동 계산' : projectProgress(cur.id) + '% (세부 업무 평균)') + '</div></div>' +
    '<div class="fg span2"><label>사업 설명</label><textarea class="field-textarea" name="desc" placeholder="사업 목적·범위·주요 내용">' + esc(cur.desc || '') + '</textarea></div>' +
    '<div class="fg span2"><label>마일스톤 <span class="muted" style="font-weight:600">(간트차트 ◆ · 캘린더에 표시)</span></label><div id="msEditor">' +
      (cur.milestones || []).map(function(m){ return msRowHtml(m); }).join('') + '</div><div><button type="button" class="btn sm" id="msAddBtn">' + ico('plus', 13) + ' 마일스톤 추가</button></div></div>' +
    '<div class="fg span2"><label>문제점 · 이슈</label><textarea class="field-textarea" name="issues">' + esc(cur.issues || '') + '</textarea></div>' +
    '<div class="fg span2"><label>향후 계획</label><textarea class="field-textarea" name="plan">' + esc(cur.plan || '') + '</textarea></div>' +
    '</div>';
  function msRowHtml(m){
    m = m || { title:'', date:'', done:false };
    return '<div class="ms-edit-row"><input type="checkbox" class="ms-done"' + (m.done ? ' checked' : '') + ' title="완료"><input type="text" class="ms-title" placeholder="마일스톤명" value="' + esc(m.title) + '"><input type="date" class="ms-date" value="' + esc(m.date) + '"><button type="button" class="icon-btn ms-del" title="삭제" style="width:30px;height:30px;color:#B91C1C">' + ico('trash', 14) + '</button></div>';
  }
  openModal({
    title: isNew ? '사업 등록' : '사업 수정', size:'lg', body: body, submitLabel: isNew ? '사업 등록' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); deleteProject(project.id); },
    onReady: function(form){
      $('#msAddBtn').addEventListener('click', function(){ $('#msEditor').insertAdjacentHTML('beforeend', msRowHtml()); });
      $('#msEditor').addEventListener('click', function(e){ var b = e.target.closest('.ms-del'); if(b) b.closest('.ms-edit-row').remove(); });
    },
    onSubmit: function(form){
      var name = fv(form, 'name'); if(!name){ toast('사업명을 입력해 주세요.', 'err'); return false; }
      var mss = [];
      $$('#msEditor .ms-edit-row').forEach(function(row, i){
        var title = row.querySelector('.ms-title').value.trim(), date = row.querySelector('.ms-date').value;
        if(title || date) mss.push({ id: (project && project.milestones && project.milestones[i] && project.milestones[i].id) || uid('ms'), title: title || '마일스톤', date: date || '', done: row.querySelector('.ms-done').checked });
      });
      var obj = { name:name, fieldId: fv(form, 'fieldId'), owner: fv(form, 'owner'), start: fv(form, 'start'), end: fv(form, 'end'), importance: fv(form, 'importance') || '상', desc: fv(form, 'desc'), milestones: mss, issues: fv(form, 'issues'), plan: fv(form, 'plan'), updatedAt: nowMs() };
      if(obj.start && obj.end && obj.start > obj.end){ toast('사업 시작일이 종료일보다 늦습니다.', 'err'); return false; }
      if(isNew){ obj.id = uid('p'); DB.projects.push(obj); }
      else { var p2 = projectById(project.id); if(!p2) return true; Object.assign(p2, obj); }
      commit(); toast(isNew ? '사업을 등록했습니다.' : '사업을 수정했습니다.', 'ok'); return true;
    }
  });
}
function deleteProject(id){
  var p = projectById(id); if(!p) return;
  var tc = tasksOfProject(id).length;
  confirmModal({
    title:'사업 삭제', danger:true, submitLabel:'삭제',
    html:'<b>' + esc(p.name) + '</b> 사업을 삭제합니다.<br>소속 세부 업무 ' + tc + '건은 삭제되지 않고 <b>「분야 직속 업무」</b>로 남습니다.',
    onConfirm: function(){
      col('tasks').forEach(function(t){ if(t.projectId === id){ t.projectId = ''; t.updatedAt = nowMs(); } });
      tombstone('projects', id);
      commit(); toast('사업을 삭제했습니다.', 'ok');
    }
  });
}

/* ------------------------------ 보고 일정 / 지시사항 모달 ------------------------------ */
function scheduleModal(s){
  var isNew = !s;
  var cur = s || { id:'', date: todayISO(), time:'10:00', title:'', kind:'보고', place:'', done:false };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>일정명 <span class="req">*</span></label><input class="field-input" name="title" value="' + esc(cur.title) + '" placeholder="예: 주간 업무보고 제출"></div>' +
    '<div class="fg"><label>날짜</label><input class="field-input" type="date" name="date" value="' + esc(cur.date) + '"></div>' +
    '<div class="fg"><label>시간</label><input class="field-input" type="time" name="time" value="' + esc(cur.time || '') + '"></div>' +
    '<div class="fg"><label>구분</label><select class="field-select" name="kind">' + SCHED_KINDS.map(function(k){ return opt(k, k, cur.kind); }).join('') + '</select></div>' +
    '<div class="fg"><label>장소</label><input class="field-input" name="place" value="' + esc(cur.place || '') + '" placeholder="예: 과무실"></div>' +
    '<div class="fg span2"><label class="switch"><input type="checkbox" name="done"' + (cur.done ? ' checked' : '') + '><span class="sw"></span>완료된 일정</label></div>' +
    '</div>';
  openModal({
    title: isNew ? '주요 보고 일정 추가' : '주요 보고 일정 수정', body: body, submitLabel: isNew ? '추가' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); confirmModal({ title:'일정 삭제', danger:true, submitLabel:'삭제', message:'이 일정을 삭제할까요?', onConfirm: function(){ tombstone('schedules', s.id); commit(); toast('일정을 삭제했습니다.', 'ok'); } }); },
    onSubmit: function(form){
      var title = fv(form, 'title'); if(!title){ toast('일정명을 입력해 주세요.', 'err'); return false; }
      var obj = { title:title, date: fv(form, 'date') || todayISO(), time: fv(form, 'time'), kind: fv(form, 'kind') || '보고', place: fv(form, 'place'), done: fc(form, 'done'), updatedAt: nowMs() };
      if(isNew){ obj.id = uid('s'); DB.schedules.push(obj); } else { var s2 = col('schedules').find(function(x){ return x.id === s.id; }); if(s2) Object.assign(s2, obj); }
      commit(); toast(isNew ? '일정을 추가했습니다.' : '일정을 수정했습니다.', 'ok'); return true;
    }
  });
}
function directiveModal(g){
  var isNew = !g;
  var cur = g || { id:'', date: todayISO(), source:'확대간부회의', text:'', owner:'윤기준', due: addDaysISO(todayISO(), 7), status:'대기', note:'' };
  var body = '<div class="form-grid">' +
    '<div class="fg span2"><label>지시사항 <span class="req">*</span></label><textarea class="field-textarea" name="text" placeholder="예: 2027년 1월 대국민 서비스 개시에 차질이 없도록 점검 일정 관리">' + esc(cur.text) + '</textarea></div>' +
    '<div class="fg"><label>지시 출처</label><input class="field-input" name="source" value="' + esc(cur.source) + '" placeholder="예: 확대간부회의 / 국장님"></div>' +
    '<div class="fg"><label>지시일</label><input class="field-input" type="date" name="date" value="' + esc(cur.date) + '"></div>' +
    '<div class="fg"><label>담당</label><input class="field-input" name="owner" value="' + esc(cur.owner) + '"></div>' +
    '<div class="fg"><label>처리 기한</label><input class="field-input" type="date" name="due" value="' + esc(cur.due) + '"></div>' +
    '<div class="fg"><label>처리 상태</label><select class="field-select" name="status">' + DIR_STATUS.map(function(k){ return opt(k, k, cur.status); }).join('') + '</select></div>' +
    '<div class="fg span2"><label>진행 메모</label><input class="field-input" name="note" value="' + esc(cur.note || '') + '" placeholder="처리 경과·비고"></div>' +
    '</div>';
  openModal({
    title: isNew ? '간부 지시사항 추가' : '간부 지시사항 수정', body: body, submitLabel: isNew ? '추가' : '저장',
    onDelete: isNew ? null : function(){ closeModal(); confirmModal({ title:'지시사항 삭제', danger:true, submitLabel:'삭제', message:'이 지시사항을 삭제할까요?', onConfirm: function(){ tombstone('directives', g.id); commit(); toast('지시사항을 삭제했습니다.', 'ok'); } }); },
    onSubmit: function(form){
      var text = fv(form, 'text'); if(!text){ toast('지시사항 내용을 입력해 주세요.', 'err'); return false; }
      var obj = { text:text, source: fv(form, 'source'), date: fv(form, 'date') || todayISO(), owner: fv(form, 'owner'), due: fv(form, 'due'), status: fv(form, 'status') || '대기', note: fv(form, 'note'), updatedAt: nowMs() };
      if(isNew){ obj.id = uid('g'); DB.directives.push(obj); } else { var g2 = col('directives').find(function(x){ return x.id === g.id; }); if(g2) Object.assign(g2, obj); }
      commit(); toast(isNew ? '지시사항을 추가했습니다.' : '지시사항을 수정했습니다.', 'ok'); return true;
    }
  });
}
