/* =========================================================================
   SDC 통합 업무관리 플랫폼 — ai.js
   AI 업무지원: 5종 보고서 자동 취합(로컬 엔진) + Groq API 윤문·심층 분석
   ========================================================================= */
'use strict';

/* ------------------------------ 보고서 데이터 헬퍼 ------------------------------ */
function mdTable(headers, rows){
  var out = '| ' + headers.join(' | ') + ' |\n| ' + headers.map(function(){ return '---'; }).join(' | ') + ' |\n';
  rows.forEach(function(r){ out += '| ' + r.map(function(c){ return String(c == null ? '' : c).replace(/\|/g, '/').replace(/\n/g, ' '); }).join(' | ') + ' |\n'; });
  return out;
}
function briefScope(period){
  var today = todayISO(), td = parseISO(today), dow = td.getDay();
  if(period === 'daily') return { label:'일일', title: fmtFullDate(today) + ' 일일', start: today, end: today, rangeTxt: fmtKo(today) };
  if(period === 'weekly'){
    var mon = addDaysISO(today, dow === 0 ? -6 : 1 - dow), sun = addDaysISO(mon, 6);
    var dt = parseISO(mon); var wk = Math.ceil((dt.getDate() + new Date(dt.getFullYear(), dt.getMonth(), 1).getDay()) / 7);
    return { label:'주간', title: dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월 ' + wk + '주차 주간', start: mon, end: sun, rangeTxt: fmtKo(mon) + ' ~ ' + fmtKo(sun) };
  }
  var first = isoDate(new Date(td.getFullYear(), td.getMonth(), 1)), last = isoDate(new Date(td.getFullYear(), td.getMonth() + 1, 0));
  return { label:'월간', title: td.getFullYear() + '년 ' + (td.getMonth() + 1) + '월 월간', start: first, end: last, rangeTxt: fmtKo(first) + ' ~ ' + fmtKo(last) };
}
function inScope(t, sc){ return t && t.start && t.due && t.start <= sc.end && t.due >= sc.start; }
function dueTxt(t){
  var di = dueInfo(t);
  if(di.kind === 'over') return '지연 D+' + di.days;
  if(di.kind === 'soon') return 'D-' + di.d + ' (임박)';
  if(di.kind === 'done') return '완료';
  if(di.kind === 'hold') return '보류';
  return di.d != null ? 'D-' + di.d : '';
}
function reportHead(title, sub){
  return '# ' + title + '\n\n> ' + (DB.profile.org || '국가데이터처') + ' ' + (DB.profile.dept || '통계데이터센터') + ' | 작성: ' + (DB.profile.owner || '윤기준 총괄사무관') + ' | 작성일: ' + fmtKo(todayISO()) + (sub ? ' | ' + sub : '') + '\n';
}
function topIssues(ts, n){
  return ts.filter(function(t){ return String(t.issues || '').trim(); }).slice(0, n || 6);
}
function upcomingSchedules(n, fromISO){
  var from = fromISO || todayISO();
  return col('schedules').filter(function(s){ return !s.done && s.date >= from; }).sort(function(a, b){ return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); }).slice(0, n || 6);
}
function milestoneText(p){
  var ms = (p.milestones || []).slice().sort(function(a, b){ return String(a.date).localeCompare(String(b.date)); });
  var next = ms.find(function(m){ return !m.done && m.date && m.date >= todayISO(); }) || ms.find(function(m){ return !m.done; });
  return next ? next.title + ' (' + fmtKo(next.date) + ')' : (ms.length ? '전체 완료' : '-');
}
function overdueList(){ return col('tasks').filter(isOverdue).sort(function(a, b){ return String(a.due).localeCompare(String(b.due)); }); }
function soonList(){ return col('tasks').filter(isSoon).sort(function(a, b){ return String(a.due).localeCompare(String(b.due)); }); }

/* ------------------------------ ① 일일·주간·월간 업무보고 ------------------------------ */
function repBrief(period){
  var sc = briefScope(period || 'weekly');
  var st = stats();
  var ts = col('tasks');
  var scope = ts.filter(function(t){ return inScope(t, sc); });
  var done = scope.filter(function(t){ return t.status === '완료'; });
  var active = scope.filter(function(t){ return isOpen(t); });
  var over = overdueList(), soon = soonList();
  var fields = sortedFields();
  var md = reportHead(sc.title + ' 업무보고 (초안)', '기간 ' + sc.rangeTxt);
  md += '\n## Ⅰ. 총괄 현황\n';
  md += '- 전체 업무 **' + st.total + '건** 중 완료 ' + st.done + '건 · 평균 추진율 **' + st.avgProgress + '%**\n';
  md += '- ' + sc.label + ' 대상 업무 **' + scope.length + '건** (완료 ' + done.length + '건, 추진 중 ' + active.length + '건)\n';
  md += '- 기한 임박(D-7) **' + soon.length + '건** · 지연 **' + over.length + '건**\n';
  md += '- 성과 달성률 **' + st.avgRate + '%** (' + st.kpiCount + '개 지표, 목표달성 ' + st.achieved + '개) · ' + st.budgetYear + '년 예산 집행률 **' + st.bRate + '%**\n';

  md += '\n## Ⅱ. ' + sc.label + ' 핵심 추진 사항\n';
  var groupsHtml = '';
  fields.forEach(function(f){
    var list = scope.filter(function(t){ return t.fieldId === f.id && (t.status === '완료' || (Number(t.progress) || 0) >= 50 || isOverdue(t) || isSoon(t)); })
      .sort(function(a, b){ return (Number(b.progress) || 0) - (Number(a.progress) || 0); });
    if(!list.length) return;
    groupsHtml += '\n### ' + (f.icon || '') + ' ' + f.name + '\n';
    list.slice(0, 6).forEach(function(t){
      groupsHtml += '- **' + t.title + '** — 추진율 ' + (Number(t.progress) || 0) + '% · ' + (t.owner || '-') + ' · 마감 ' + fmtKoShort(t.due) + ' (' + dueTxt(t) + ')' + (t.plan ? ' / ' + t.plan : '') + '\n';
    });
  });
  md += groupsHtml || '- 기간 내 추진 중인 핵심 업무가 없습니다.\n';

  md += '\n## Ⅲ. 주요 일정 및 회의\n';
  var sch = col('schedules').filter(function(s){ return s.date >= sc.start && s.date <= sc.end; }).sort(function(a, b){ return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
  if(sch.length) sch.forEach(function(s){ md += '- ' + fmtKoDow(s.date) + (s.time ? ' ' + s.time : '') + ' **' + s.title + '** (' + (s.kind || '일정') + (s.place ? ', ' + s.place : '') + ')' + (s.done ? ' — 완료' : '') + '\n'; });
  else md += '- 기간 내 등록된 보고·회의 일정이 없습니다.\n';

  md += '\n## Ⅳ. 기한 임박 · 지연 업무\n';
  var alertT = over.concat(soon).slice(0, 10);
  if(alertT.length){
    md += mdTable(['구분', '업무명', '분야', '담당', '마감', '추진율'], alertT.map(function(t){ return [isOverdue(t) ? '지연' : '임박', t.title, fieldName(t.fieldId), t.owner || '-', fmtKo(t.due), (Number(t.progress) || 0) + '%']; }));
  } else md += '- 기한 임박·지연 업무가 없습니다.\n';

  md += '\n## Ⅴ. 문제점 및 건의사항\n';
  var iss = topIssues(scope.length ? scope : ts, 5);
  if(iss.length) iss.forEach(function(t){ md += '- **' + t.title + '** (' + (t.owner || '-') + ', ' + dueTxt(t) + '): ' + t.issues + '\n'; });
  else md += '- 특이 문제점은 보고되지 않았습니다.\n';

  md += '\n## Ⅵ. 향후 계획\n';
  var plans = active.filter(function(t){ return String(t.plan || '').trim(); }).slice(0, 6);
  if(plans.length) plans.forEach(function(t){ md += '- ' + fmtKoShort(t.due) + ' **' + t.title + '** — ' + t.plan + '\n'; });
  else md += '- 차주 주요 일정에 맞춰 추진 일정을 재점검할 계획입니다.\n';
  return { title: sc.title + ' 업무보고', md: md };
}

/* ------------------------------ ② 주요 추진성과 및 문제점 요약 ------------------------------ */
function repResult(){
  var st = stats();
  var ts = col('tasks'), ks = col('kpis');
  var md = reportHead('주요 추진성과 및 문제점 요약 (초안)', '2027년 SDC 주요 사업 기준');
  md += '\n## Ⅰ. 핵심 요약\n';
  md += '- 전체 업무 **' + st.total + '건** 중 완료 ' + st.done + '건(완료율 ' + (st.total ? Math.round(st.done / st.total * 100) : 0) + '%), 평균 추진율 **' + st.avgProgress + '%**\n';
  md += '- 주요 사업 ' + col('projects').length + '개 · 성과지표 ' + st.kpiCount + '개(평균 달성률 **' + st.avgRate + '%**, 목표달성 ' + st.achieved + '개)\n';
  md += '- ' + st.budgetYear + '년 예산 확정 ' + fmtNum(st.bConf) + '백만원 · 집행 ' + fmtNum(st.bSpent) + '백만원(집행률 **' + st.bRate + '%**)\n';

  md += '\n## Ⅱ. 분야별 주요 추진 성과\n';
  sortedFields().forEach(function(f){
    var fts = ts.filter(function(t){ return t.fieldId === f.id; });
    if(!fts.length) return;
    var top = fts.slice().sort(function(a, b){ return (Number(b.progress) || 0) - (Number(a.progress) || 0) || (b.status === '완료') - (a.status === '완료'); }).slice(0, 3);
    md += '\n### ' + (f.icon || '') + ' ' + f.name + ' (업무 ' + fts.length + '건)\n';
    top.forEach(function(t){
      md += '- **' + t.title + '** — 추진율 ' + (Number(t.progress) || 0) + '% · ' + (t.projectId ? projectName(t.projectId) : '분야 직속') + ' · ' + (t.owner || '-') + (t.status === '완료' ? ' · 완료' : '') + '\n';
    });
  });

  md += '\n## Ⅲ. 성과지표 달성 현황 (상위·하위)\n';
  var sorted = ks.slice().sort(function(a, b){ return kpiRate(b) - kpiRate(a); });
  var topK = sorted.slice(0, 5), lowK = sorted.slice(-5).reverse();
  md += '**달성 우수 지표**\n\n' + mdTable(['지표', '평가구분', '목표', '실적', '달성률'], topK.map(function(k){ return [k.name, k.category, fmtNum(k.target) + (k.unit || ''), fmtNum(k.actual) + (k.unit || ''), kpiRate(k) + '%']; }));
  md += '\n**달성 부진 지표**\n\n' + mdTable(['지표', '평가구분', '목표', '실적', '달성률'], lowK.map(function(k){ return [k.name, k.category, fmtNum(k.target) + (k.unit || ''), fmtNum(k.actual) + (k.unit || ''), kpiRate(k) + '%']; }));

  md += '\n## Ⅳ. 문제점 및 애로사항\n';
  var iss = topIssues(ts, 6);
  if(iss.length) iss.forEach(function(t){ md += '- **' + t.title + '** (' + fieldName(t.fieldId) + ', ' + (t.owner || '-') + '): ' + t.issues + '\n'; });
  var underK = ks.filter(function(k){ return kpiRate(k) < 80; });
  underK.forEach(function(k){ md += '- 성과지표 **' + k.name + '** 달성률 ' + kpiRate(k) + '% (목표 ' + fmtNum(k.target) + (k.unit || '') + ', 실적 ' + fmtNum(k.actual) + (k.unit || '') + ') — 하반기 만회 대책 필요\n'; });
  if(!iss.length && !underK.length) md += '- 보고된 문제점이 없습니다.\n';

  md += '\n## Ⅴ. 향후 계획\n';
  col('projects').slice(0, 5).forEach(function(p){
    md += '- **' + p.name + '** — 다음 마일스톤: ' + milestoneText(p) + ' / 추진율 ' + projectProgress(p.id) + '%\n';
  });
  return { title: '주요 추진성과 및 문제점 요약', md: md };
}

/* ------------------------------ ③ 지연업무 및 후속 조치사항 분석 ------------------------------ */
function repDelay(){
  var over = overdueList(), soon = soonList();
  var ts = col('tasks');
  var avgDelay = over.length ? Math.round(over.reduce(function(a, t){ return a + (dueInfo(t).days || 0); }, 0) / over.length * 10) / 10 : 0;
  var worst = over.slice().sort(function(a, b){ return (dueInfo(b).days || 0) - (dueInfo(a).days || 0); })[0];
  var md = reportHead('지연업무 및 후속 조치사항 분석 (초안)', '기준일 ' + fmtKo(todayISO()));
  md += '\n## Ⅰ. 지연 업무 현황 요약\n';
  md += '- 지연 업무 **' + over.length + '건** · 기한 임박(D-7) **' + soon.length + '건**\n';
  md += '- 평균 지연일 **' + avgDelay + '일**' + (worst ? ' · 최장 지연: **' + worst.title + '** (D+' + dueInfo(worst).days + ', ' + (worst.owner || '-') + ')' : '') + '\n';
  var byField = {};
  over.forEach(function(t){ var k = fieldName(t.fieldId); byField[k] = (byField[k] || 0) + 1; });
  md += '- 분야별: ' + (Object.keys(byField).map(function(k){ return k + ' ' + byField[k] + '건'; }).join(', ') || '없음') + '\n';

  md += '\n## Ⅱ. 지연 업무 상세\n';
  if(over.length){
    md += mdTable(['업무명', '분야', '담당', '마감일', '지연', '추진율'], over.map(function(t){ return [t.title, fieldName(t.fieldId), t.owner || '-', fmtKo(t.due), 'D+' + dueInfo(t).days, (Number(t.progress) || 0) + '%']; }));
    md += '\n### 업무별 원인 및 후속 조치\n';
    over.forEach(function(t){
      var d = dueInfo(t).days || 0;
      md += '- **' + t.title + '** (D+' + d + ', 담당 ' + (t.owner || '미지정') + ')\n';
      md += '  - 원인: ' + (String(t.issues || '').trim() || '원인 미기재 — 담당자 확인 필요') + '\n';
      md += '  - 후속 조치: ' + (String(t.plan || '').trim() || (d >= 3 ? '지연 원인을 즉시 점검하고 금일 중 추진 일정을 재수립할 것' : '금일 중 추진율을 갱신하고 마감을 준수할 것')) + '\n';
    });
  } else md += '- 현재 지연 업무가 없습니다.\n';

  md += '\n## Ⅲ. 기한 임박(D-7) 업무\n';
  if(soon.length) md += mdTable(['업무명', '분야', '담당', '마감일', 'D-day', '추진율'], soon.map(function(t){ return [t.title, fieldName(t.fieldId), t.owner || '-', fmtKo(t.due), 'D-' + dueInfo(t).d, (Number(t.progress) || 0) + '%']; }));
  else md += '- 기한 임박 업무가 없습니다.\n';

  md += '\n## Ⅳ. 지연 원인 유형 분석\n';
  var cats = { '외부 회신·기관 협의 대기': 0, '자료·증빙 보완': 0, '내부 확인·부서 협의': 0, '원인 미기재': 0 };
  over.forEach(function(t){
    var s = String(t.issues || '');
    if(!s.trim()) cats['원인 미기재']++;
    else if(/회신|외부|자문|협의|질의/.test(s)) cats['외부 회신·기관 협의 대기']++;
    else if(/증빙|자료|수치|로그|확인서|근거/.test(s)) cats['자료·증빙 보완']++;
    else cats['내부 확인·부서 협의']++;
  });
  Object.keys(cats).forEach(function(k){ md += '- ' + k + ': **' + cats[k] + '건**\n'; });

  md += '\n## Ⅴ. 후속 조치 제안\n';
  var i = 1;
  var noIssue = over.filter(function(t){ return !String(t.issues || '').trim(); });
  if(noIssue.length) md += (i++) + '. 원인·조치계획이 비어 있는 지연 업무 **' + noIssue.length + '건**은 담당자에게 금일 중 입력을 요청합니다. (' + noIssue.slice(0, 4).map(function(t){ return t.title; }).join(', ') + ')\n';
  var d3 = over.filter(function(t){ return (dueInfo(t).days || 0) >= 3; });
  if(d3.length) md += (i++) + '. 3일 이상 지연 업무 **' + d3.length + '건**은 간부회의 보고 시 별도 보고하고, 담당별 회복 일정을 확인합니다.\n';
  if(soon.length) md += (i++) + '. 기한 임박 **' + soon.length + '건**은 마감 전일까지 추진율 90% 이상 달성을 목표로 관리합니다.\n';
  var lateDir = col('directives').filter(function(g){ return g.status !== '완료' && g.due && diffDays(g.due, todayISO()) > 0; });
  if(lateDir.length) md += (i++) + '. 기한이 지난 간부 지시사항 **' + lateDir.length + '건**(' + lateDir.map(function(g){ return g.source + ': ' + g.text.slice(0, 26) + '…'; }).join(' / ') + ')의 처리 현황을 점검합니다.\n';
  md += (i++) + '. 차주 주간 업무보고에 지연 업무 처리 결과를 반영하고, 재발 방지를 위해 원인 유형별 개선대책을 함께 보고합니다.\n';

  md += '\n## Ⅵ. 미이행 간부 지시사항\n';
  var dirs = col('directives').filter(function(g){ return g.status !== '완료'; }).sort(function(a, b){ return String(a.due || '9999').localeCompare(String(b.due || '9999')); });
  if(dirs.length) md += mdTable(['출처', '지시사항', '담당', '기한', '상태'], dirs.map(function(g){ var dd = g.due ? diffDays(todayISO(), g.due) : null; return [g.source, g.text, g.owner || '-', fmtKo(g.due) + (dd != null && dd < 0 ? ' (D+' + (-dd) + ')' : ''), g.status]; }));
  else md += '- 미이행 지시사항이 없습니다.\n';
  return { title: '지연업무 및 후속 조치사항 분석', md: md };
}

/* ------------------------------ ④ 간부회의 보고자료 초안 ------------------------------ */
function repExec(){
  var st = stats();
  var ps = col('projects').slice().sort(function(a, b){ return projectProgress(b.id) - projectProgress(a.id); });
  var md = reportHead('확대간부회의 보고자료 (초안)', 'SDC 업무 추진 현황');
  md += '\n## Ⅰ. 핵심 요약\n';
  md += '- 2027년 주요 사업 ' + ps.length + '개 추진 중, 전체 업무 평균 추진율 **' + st.avgProgress + '%** (완료 ' + st.done + '/' + st.total + '건)\n';
  md += '- 기한 임박 ' + st.soon.length + '건 · 지연 ' + st.over.length + '건 — 12월 4주차 집중 관리 필요\n';
  md += '- 성과 달성률 ' + st.avgRate + '% · ' + st.budgetYear + '년 예산 집행률 ' + st.bRate + '% · ' + nextYear() + '년 예산 확정 ' + fmtNum(col('budgets').filter(function(b){ return +b.year === nextYear(); }).reduce(function(a, b){ return a + (+b.confirmed || 0); }, 0)) + '백만원\n';

  md += '\n## Ⅱ. 2027년 주요 사업 추진 현황\n';
  md += mdTable(['사업명', '분야', '추진율', '업무', '다음 마일스톤'], ps.map(function(p){ return [p.name, fieldName(p.fieldId), projectProgress(p.id) + '%', tasksOfProject(p.id).length + '건', milestoneText(p)]; }));

  md += '\n## Ⅲ. 예산·성과 현황\n';
  md += '- **' + st.budgetYear + '년 예산**: 확정 ' + fmtNum(st.bConf) + '백만원 / 배정 ' + fmtNum(st.bAlloc) + '백만원 / 집행 ' + fmtNum(st.bSpent) + '백만원 → 집행률 **' + st.bRate + '%**, 잔액 ' + fmtNum(st.bLeft) + '백만원\n';
  var b27 = col('budgets').filter(function(b){ return +b.year === nextYear(); });
  if(b27.length){
    md += '- **' + nextYear() + '년 예산**: 확정 ' + fmtNum(b27.reduce(function(a, b){ return a + (+b.confirmed || 0); }, 0)) + '백만원 (' + b27.length + '개 항목)' + (b27.some(function(b){ return /에이전틱 AI.*SW/.test(b.name); }) ? ' — 에이전틱 AI 고도화 사업 16억 원 포함' : '') + '\n';
  }
  md += '- **성과지표**: ' + st.kpiCount + '개 지표 평균 달성률 ' + st.avgRate + '% (목표달성 ' + st.achieved + '개, 미달 ' + st.kpiUnder + '개)\n';

  md += '\n## Ⅳ. 현안 및 문제점\n';
  var iss = topIssues(col('tasks'), 5);
  iss.forEach(function(t){ md += '- **' + t.title + '** (' + (t.owner || '-') + ', ' + dueTxt(t) + '): ' + t.issues + '\n'; });
  if(!iss.length) md += '- 특이 현안 없음\n';

  md += '\n## Ⅴ. 협조 · 건의사항\n';
  var k = 1;
  var delays = overdueList();
  if(delays.length) md += k++ + '. 지연 업무 ' + delays.length + '건에 대한 부서별 협조 및 조치계획 확인을 요청드립니다.\n';
  var dirs = col('directives').filter(function(g){ return g.status !== '완료'; });
  if(dirs.length) md += k++ + '. 간부 지시사항 ' + dirs.length + '건의 처리상황을 점검 중이며, 관련 부서의 회신 협조를 요청드립니다.\n';
  md += k++ + '. 1월 대국민 서비스 개시 및 민간위탁 시행에 차질이 없도록 유관 부서의 적극적인 협조를 요청드립니다.\n';

  md += '\n## Ⅵ. 향후 주요 일정\n';
  upcomingSchedules(6).forEach(function(s){ md += '- ' + fmtKoDow(s.date) + (s.time ? ' ' + s.time : '') + ' **' + s.title + '** (' + (s.kind || '일정') + ')\n'; });
  return { title: '간부회의 보고자료 초안', md: md };
}

/* ------------------------------ ⑤ 성과 및 예산 실적보고서 ------------------------------ */
function repPerf(){
  var ks = col('kpis'), st = stats();
  var cy = currentYear(), ny = nextYear();
  var md = reportHead('성과 및 예산 실적보고서 (초안)', cy + '년 실적 · ' + ny + '년 계획 기준');
  md += '\n## Ⅰ. 개요\n';
  md += '- 성과지표 **' + ks.length + '개**, 평균 달성률 **' + st.avgRate + '%**, 목표달성 ' + st.achieved + '개 · 미달 ' + st.kpiUnder + '개\n';
  md += '- ' + cy + '년 예산 확정 ' + fmtNum(st.bConf) + '백만원 중 집행 ' + fmtNum(st.bSpent) + '백만원 (집행률 **' + st.bRate + '%**, 잔액 ' + fmtNum(st.bLeft) + '백만원)\n';

  md += '\n## Ⅱ. 성과지표 달성 현황\n';
  md += '### 평가구분별 요약\n\n' + mdTable(['평가구분', '지표 수', '평균 달성률', '목표달성', '미달'], KPI_CATS.map(function(c){
    var arr = ks.filter(function(k){ return k.category === c; });
    var avg = arr.length ? Math.round(arr.reduce(function(a, k){ return a + kpiRate(k); }, 0) / arr.length * 10) / 10 : 0;
    return [c, arr.length + '개', avg + '%', arr.filter(function(k){ return kpiRate(k) >= 100; }).length + '개', arr.filter(function(k){ return kpiRate(k) < 100; }).length + '개'];
  }));
  md += '\n### 지표별 상세\n\n' + mdTable(['지표', '평가구분', '목표', '실적', '달성률', '평가일정'], ks.slice().sort(function(a, b){ return kpiRate(b) - kpiRate(a); }).map(function(k){ return [k.name, k.category, fmtNum(k.target) + (k.unit || ''), fmtNum(k.actual) + (k.unit || ''), kpiRate(k) + '%', fmtKo(k.evalDate || '')]; }));

  md += '\n## Ⅲ. ' + cy + '년 예산 편성·집행 현황\n';
  var b1 = col('budgets').filter(function(b){ return +b.year === cy; });
  md += mdTable(['사업·항목', '요구액', '확정액', '배정액', '계약액', '집행액', '잔액', '집행률'], b1.map(function(b){ return [b.name, fmtNum(b.request), fmtNum(b.confirmed), fmtNum(b.allocated), fmtNum(b.contracted), fmtNum(b.spent), fmtNum((+b.confirmed || 0) - (+b.spent || 0)), ((+b.confirmed ? (+b.spent || 0) / +b.confirmed * 100 : 0).toFixed(1)) + '%']; }).concat([['**합계**', fmtNum(b1.reduce(function(a, b){ return a + (+b.request || 0); }, 0)), fmtNum(st.bConf), fmtNum(st.bAlloc), fmtNum(b1.reduce(function(a, b){ return a + (+b.contracted || 0); }, 0)), fmtNum(st.bSpent), fmtNum(st.bLeft), st.bRate + '%']]));

  md += '\n## Ⅳ. ' + ny + '년 예산 확정 현황\n';
  var b2 = col('budgets').filter(function(b){ return +b.year === ny; });
  if(b2.length){
    md += mdTable(['사업·항목', '확정액', '1분기 배정', '비고'], b2.map(function(b){ return [b.name, fmtNum(b.confirmed), fmtNum(b.allocated), b.note || '']; }).concat([['**합계**', fmtNum(b2.reduce(function(a, b){ return a + (+b.confirmed || 0); }, 0)), fmtNum(b2.reduce(function(a, b){ return a + (+b.allocated || 0); }, 0)), '']]));
  } else md += '- 등록된 ' + ny + '년 예산이 없습니다.\n';

  md += '\n## Ⅴ. 분석 및 시사점\n';
  var lowB = b1.slice().sort(function(a, b){ return (a.confirmed ? a.spent / a.confirmed : 0) - (b.confirmed ? b.spent / b.confirmed : 0); })[0];
  if(lowB) md += '- ' + cy + '년 예산 집행률이 가장 낮은 항목은 **' + lowB.name + '** (' + (lowB.confirmed ? (lowB.spent / lowB.confirmed * 100).toFixed(1) : 0) + '%) — 연내 집행 가능액 점검 및 불용 최소화 필요\n';
  var lowK = ks.slice().sort(function(a, b){ return kpiRate(a) - kpiRate(b); })[0];
  if(lowK) md += '- 달성률이 가장 낮은 지표는 **' + lowK.name + '** (' + kpiRate(lowK) + '%, 목표 ' + fmtNum(lowK.target) + (lowK.unit || '') + ') — 원인 분석과 만회 계획 수립 필요\n';
  md += '- 목표 달성 지표 ' + st.achieved + '개(' + (st.kpiCount ? Math.round(st.achieved / st.kpiCount * 100) : 0) + '%) — 우수 지표는 우수사례·적극행정 사례로 연계 가능\n';

  md += '\n## Ⅵ. 향후 계획\n';
  col('budgetTimeline').filter(function(t){ return t.status !== '완료'; }).sort(function(a, b){ return String(a.date).localeCompare(String(b.date)); }).slice(0, 5).forEach(function(t){ md += '- ' + fmtKo(t.date) + ' **' + t.title + '** (' + t.status + ')\n'; });
  md += '- 분기별 성과 실적 점검회의를 통해 미달 지표를 집중 관리하겠습니다.\n';
  return { title: '성과 및 예산 실적보고서', md: md };
}

function buildReport(type, opts){
  opts = opts || {};
  if(type === 'result') return repResult();
  if(type === 'delay') return repDelay();
  if(type === 'exec') return repExec();
  if(type === 'perf') return repPerf();
  return repBrief(opts.period || 'weekly');
}
function aiTypeName(id){ var t = AI_TYPES.find(function(x){ return x.id === id; }); return t ? t.name : id; }

/* ------------------------------ 화면 ------------------------------ */
function viewAi(){
  var type = UI.aiType || 'brief';
  var engineOpt = UI.aiEngineOpt || 'local';
  var hasKey = !!(CFG && CFG.groq);
  var html = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('spark', 19) + '</span>AI 업무지원</h2><p class="page-sub">플랫폼에 저장된 실제 업무·성과·예산·지연 데이터를 자동 취합해 5종 보고서 초안을 만들고, Groq AI로 윤문·심층 분석합니다.</p></div></div>';
  html += '<div class="ai-layout">';

  /* 좌측: 유형 선택 + 옵션 + 최근 보고서 */
  html += '<div class="stack">';
  html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('file', 16) + '</span>보고서 유형</h3><span class="card-sub">5종</span></div><div class="ai-type">';
  AI_TYPES.forEach(function(t, i){
    html += '<button class="ai-type-card' + (type === t.id ? ' on' : '') + '" data-act="ai-type" data-v="' + t.id + '"><span class="ai-num">' + (i + 1) + '</span><span><span class="ai-tc-b">' + esc(t.name) + '</span><span class="ai-tc-d">' + esc(t.desc) + '</span></span></button>';
  });
  html += '</div></div>';

  html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('sliders', 16) + '</span>생성 옵션</h3></div><div class="ai-opts">';
  if(type === 'brief'){
    html += '<div class="fg"><label>보고 기간</label><select class="field-select" id="aiPeriod">' + [['daily', '일일 — 오늘(' + fmtKo(todayISO()) + ')'], ['weekly', '주간 — 이번 주'], ['monthly', '월간 — 이번 달']].map(function(x){ return opt(x[0], x[1], UI.aiBriefPeriod || 'weekly'); }).join('') + '</select></div>';
  }
  html += '<div class="fg"><label>생성 엔진</label><select class="field-select" id="aiEngine">' +
    opt('local', '로컬 엔진 — API 키 불필요(데이터 자동 취합)', engineOpt) +
    opt('groq', 'Groq AI 윤문·심층 분석' + (hasKey ? ' (키 연결됨)' : ' (키 필요)'), engineOpt) + '</select>' +
    '<div class="hint">' + (hasKey ? 'Groq API 키가 이 기기에 설정되어 있습니다. ' + esc(maskKey(CFG.groq)) : 'Groq 키(gsk_…)가 없어도 로컬 엔진으로 바로 구조화된 초안이 생성됩니다. 키는 「백업·설정·안내」에서 입력합니다.') + '</div></div>';
  html += '<button class="btn primary lg block" id="aiGenerateBtn" data-act="ai-generate"' + (UI.aiLoading ? ' disabled' : '') + '>' + (UI.aiLoading ? '보고서 작성 중…' : ico('spark', 17) + ' 보고서 초안 생성') + '</button>';
  html += '<div class="tiny muted">데이터는 브라우저 안에서만 취합되며, Groq를 선택한 경우에만 초안과 요약 데이터가 Groq API로 전송됩니다.</div>';
  html += '</div></div>';

  var rep = col('reports');
  if(rep.length){
    html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('history', 16) + '</span>저장된 보고서</h3><span class="card-sub">' + rep.length + '건</span></div><div class="ai-hist">';
    rep.slice(0, 8).forEach(function(r){
      html += '<div class="ai-hist-item" role="button" tabindex="0" data-act="ai-load" data-id="' + r.id + '" style="cursor:pointer"><b>' + esc(r.title) + '</b><span>' + fmtTime(r.createdAt) + '</span><button class="icon-btn" data-act="ai-del" data-id="' + r.id + '" title="삭제" style="width:26px;height:26px;color:#B91C1C">' + ico('trash', 13) + '</button></div>';
    });
    html += '</div></div>';
  }
  html += '</div>';

  /* 우측: 결과 */
  html += '<div class="ai-out"><div class="ai-out-h"><b>' + esc(UI.aiTitle || '보고서 초안') + '</b>' + (UI.aiEngine ? '<span class="badge blue">' + esc(UI.aiEngine) + '</span>' : '') + '<div class="spacer"></div>' +
    '<button class="btn sm" data-act="ai-copy"' + (UI.aiText ? '' : ' disabled') + '>' + ico('copy', 13) + ' 복사</button>' +
    '<button class="btn sm" data-act="ai-download"' + (UI.aiText ? '' : ' disabled') + '>' + ico('download', 13) + ' .md 다운로드</button>' +
    '<button class="btn sm primary" data-act="ai-save"' + (UI.aiText ? '' : ' disabled') + '>' + ico('check', 13) + ' 저장</button></div>';
  html += '<div class="ai-out-body" id="aiOutBody">';
  if(UI.aiLoading){
    html += '<div class="ai-loading"><div class="spinner"></div>저장된 업무·성과·예산 데이터를 취합해 보고서 초안을 작성하고 있습니다…</div>';
  } else if(UI.aiText){
    if(UI.aiError) html += '<div class="note warn" style="margin-bottom:12px"><b>알림</b> — ' + esc(UI.aiError) + ' 아래는 로컬 엔진으로 생성한 초안입니다.</div>';
    html += mdToHtml(UI.aiText);
  } else {
    html += '<div class="ai-empty"><div class="empty-ic">' + ico('spark', 26) + '</div><b style="display:block;font-size:15px;color:var(--ink-2);margin-bottom:6px">보고서 유형을 고르고 「보고서 초안 생성」을 눌러 주세요</b>현재 플랫폼에 저장된 업무 ' + col('tasks').length + '건 · 성과지표 ' + col('kpis').length + '건 · 예산 ' + col('budgets').length + '건 · 자료 ' + col('docs').length + '건을 자동으로 취합합니다.<br>API 키 없이도 로컬 엔진으로 즉시 초안이 만들어집니다.</div>';
  }
  html += '</div></div>';

  html += '</div>';
  return html;
}

/* ------------------------------ 생성 / 저장 / 복사 / 다운로드 ------------------------------ */
var AI_SYSTEM = '당신은 대한민국 국가데이터처 통계데이터센터(SDC) 총괄사무관을 보좌하는 보고서 작성 전문 보좌관입니다. ' +
  '반드시 공공기관 보고서에 맞는 격식 있고 간결한 문어체(개조식·명사형 종결)로 작성하십시오. ' +
  '제공된 자동 취합 데이터와 로컬 초안에 있는 수치·업무명·담당·날짜를 사실 그대로 활용하고, 데이터에 없는 사실이나 수치를 지어내지 마십시오. ' +
  '핵심을 먼저 쓰고, 항목 간 논리적 순서를 갖추고, 문제점에는 반드시 후속 조치·향후 계획을 붙이십시오. 결과는 마크다운(#, ##, ###, 표, 목록)으로만 출력하십시오.';

async function generateReport(){
  if(UI.aiLoading) return;
  var type = UI.aiType || 'brief';
  var periodEl = $('#aiPeriod'); var engEl = $('#aiEngine');
  if(periodEl) UI.aiBriefPeriod = periodEl.value;
  if(engEl) UI.aiEngineOpt = engEl.value;
  var engine = UI.aiEngineOpt || 'local';
  var local = buildReport(type, { period: UI.aiBriefPeriod || 'weekly' });
  UI.aiTitle = local.title; UI.aiText = local.md; UI.aiEngine = '로컬 엔진 · 데이터 자동취합'; UI.aiError = '';
  if(engine !== 'groq'){ renderView(); toast('보고서 초안을 생성했습니다. (로컬 엔진)', 'ok'); return; }
  UI.aiLoading = true; renderView();
  try{
    var key = await resolveGroqKey();
    if(!key) throw new Error('Groq API 키(gsk_…)가 설정되어 있지 않습니다. 「백업·설정·안내」 화면의 AI API 키 칸에 입력해 주세요.');
    var userMsg = '아래는 SDC 통합 업무관리 플랫폼이 실제 저장 데이터에서 자동 취합해 만든 "' + aiTypeName(type) + '" 로컬 초안입니다.\n' +
      '이 초안과 데이터를 바탕으로, 빠진 핵심을 보강하고 문장을 자연스러운 공공기관 보고서 문체로 윤문하며, 문제점→후속조치→향후계획의 흐름이 분명하도록 심층 분석한 최종 보고서 초안을 마크다운으로 작성하십시오. 수치는 바꾸지 마십시오.\n\n---\n' + local.md;
    var out = await groqComplete(key, [ { role:'system', content: AI_SYSTEM }, { role:'user', content: userMsg } ], 3200);
    UI.aiText = String(out.text || '').replace(/^```(?:markdown|md)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
    UI.aiEngine = 'Groq · ' + out.model;
    UI.aiError = '';
  }catch(e){
    var msg = e && e.status === 401 ? 'Groq API 키가 올바르지 않습니다 (401). 키를 확인해 주세요.'
      : e && e.status === 429 ? 'Groq 요청 한도를 초과했습니다 (429). 잠시 후 다시 시도해 주세요.'
      : (e && e.message) || String(e);
    UI.aiError = 'Groq 호출 실패: ' + msg;
    UI.aiEngine = '로컬 엔진 · 데이터 자동취합';
  }finally{
    UI.aiLoading = false; renderView();
  }
}

/* ------------------------------ Groq 호출 (모델 자동 탐색·빈 응답 폴백) ------------------------------ */
async function groqChatOnce(key, model, messages, maxTokens){
  var r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer ' + key },
    body: JSON.stringify({ model: model, messages: messages, temperature: 0.4, max_tokens: maxTokens || 2800 })
  });
  if(r.status === 204) return { empty: true, model: model };
  var j = null; try{ j = await r.json(); }catch(e){}
  if(!r.ok){
    var err = new Error((j && j.error && j.error.message) || ('Groq ' + r.status));
    err.status = r.status; throw err;
  }
  var c = j && j.choices && j.choices[0];
  var content = (c && c.message && c.message.content) || '';
  if(!String(content).trim()) return { empty: true, model: model };
  return { text: String(content).trim(), model: model };
}
async function groqModels(key){
  try{
    var r = await fetch('https://api.groq.com/openai/v1/models', { headers: { 'Authorization': 'Bearer ' + key } });
    if(!r.ok) return [];
    var j = await r.json();
    return (j && j.data ? j.data : []).map(function(x){ return x.id; }).filter(Boolean);
  }catch(e){ return []; }
}
function pickGroqModels(available){
  var pref = [GROQ_DEFAULT, 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant', 'qwen/qwen3-32b', 'moonshotai/kimi-k2-instruct', 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'];
  var bad = /whisper|tts|guard|embed|playai|allam|prompt/i;
  var ok = available.filter(function(m){ return !bad.test(m); });
  var out = [];
  pref.forEach(function(p){ if(ok.indexOf(p) >= 0 && out.indexOf(p) < 0) out.push(p); });
  ok.forEach(function(m){ if(out.indexOf(m) < 0 && !/reasoning|r1/i.test(m)) out.push(m); });
  ok.forEach(function(m){ if(out.indexOf(m) < 0) out.push(m); });
  return out;
}
async function groqComplete(key, messages, maxTokens){
  var candidates = [GROQ_DEFAULT].concat(GROQ_FALLBACK.slice());
  var tried = {}, lastErr = null;
  for(var round = 0; round < 3; round++){
    var pending = candidates.filter(function(m){ return !tried[m]; });
    if(!pending.length) break;
    for(var i = 0; i < pending.length; i++){
      var model = pending[i]; tried[model] = true;
      try{
        var r = await groqChatOnce(key, model, messages, maxTokens);
        if(!r.empty) return { text: r.text, model: model, tried: Object.keys(tried) };
        lastErr = new Error('모델 ' + model + ' 이(가) 빈 응답(204)을 반환했습니다');
      }catch(e){
        lastErr = e;
        if(e.status === 401 || e.status === 429) throw e;
        if(e.status === 404 || e.status === 400 || e.status === 422 || e.status >= 500) continue;
        throw e;
      }
    }
    /* 404/빈 응답이 이어지면 /openai/v1/models 로 사용 가능한 모델을 자동 탐색해 후보에 추가 */
    var avail = await groqModels(key);
    var disc = pickGroqModels(avail);
    disc.forEach(function(m){ if(candidates.indexOf(m) < 0) candidates.push(m); });
    if(!disc.length) break;
  }
  throw lastErr || new Error('Groq 응답을 받지 못했습니다');
}

/* ------------------------------ 복사 · 다운로드 · 저장 ------------------------------ */
function aiCopy(){
  if(!UI.aiText) return;
  var text = UI.aiText;
  function fallback(){
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); toast('보고서 초안을 클립보드에 복사했습니다.', 'ok'); }catch(e){ toast('복사하지 못했습니다. 직접 선택해 복사해 주세요.', 'err'); }
    ta.remove();
  }
  if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(text).then(function(){ toast('보고서 초안을 클립보드에 복사했습니다.', 'ok'); }, fallback); }
  else fallback();
}
function downloadText(filename, text, mime){
  var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 400);
}
function stampNow(){ var d = new Date(); return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '_' + pad2(d.getHours()) + pad2(d.getMinutes()); }
function aiDownload(){
  if(!UI.aiText) return;
  downloadText('SDC_' + (UI.aiTitle || '보고서').replace(/[\\/:*?"<>| ]+/g, '_') + '_' + stampNow() + '.md', UI.aiText, 'text/markdown');
  toast('.md 파일로 내려받았습니다.', 'ok');
}
function aiSave(){
  if(!UI.aiText) return;
  var id = uid('r');
  DB.reports.unshift({ id: id, type: UI.aiType, title: UI.aiTitle || '보고서 초안', createdAt: nowMs(), engine: UI.aiEngine || '', content: UI.aiText });
  DB.reports = DB.reports.slice(0, 30);
  commit(); toast('보고서를 저장했습니다. (비공개 저장소에도 동기화)', 'ok');
}
