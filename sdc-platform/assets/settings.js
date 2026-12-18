/* =========================================================================
   SDC 통합 업무관리 플랫폼 — settings.js
   백업·복구 · 엑셀(XLSX/CSV) · 키·동기화 설정 · 시스템 안내 · 통합검색 · 이벤트 · 부팅
   ========================================================================= */
'use strict';

/* =========================================================================
   8. 백업 · 설정 · 안내
   ========================================================================= */
function viewSettings(){
  var st = stats();
  var tok = token();
  var gk = (CFG && CFG.groq) || '';
  var last = DB.updatedAt ? fmtTime(DB.updatedAt) : '-';

  var html = '<div class="page-head"><div><h2><span class="ph-ic">' + ico('gear', 19) + '</span>백업 · 설정 · 안내</h2><p class="page-sub">데이터 백업·복구, 엑셀 내보내기·가져오기, 비공개 저장소 동기화와 AI 키 설정, 시스템 구현 범위를 안내합니다.</p></div></div>';

  html += '<div class="set-grid">';

  /* 백업·복구 */
  html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('download', 16) + '</span>백업 · 복구</h3><span class="card-sub">JSON 전체 백업</span></div>' +
    '<div class="set-row"><span class="k">현재 데이터</span><span class="v">업무 ' + st.total + '건 · 사업 ' + col('projects').length + '개 · 성과지표 ' + col('kpis').length + '개 · 예산 ' + col('budgets').length + '개 · 자료 ' + col('docs').length + '건 · 보고서 ' + col('reports').length + '건</span></div>' +
    '<div class="set-row"><span class="k">마지막 수정</span><span class="v">' + esc(last) + '</span></div>' +
    '<div class="row wrap mt12" style="gap:8px"><button class="btn" data-act="export-json">' + ico('download', 15) + ' JSON 내보내기</button>' +
    '<label class="btn" for="importJsonInput" role="button" tabindex="0">' + ico('upload', 15) + ' JSON 가져오기(복구)</label><input type="file" id="importJsonInput" accept=".json,application/json" hidden>' +
    '<button class="btn danger" data-act="reset-data">' + ico('refresh', 15) + ' 초기 예시 데이터로 리셋</button></div>' +
    '<div class="note mt12">JSON 파일은 업무·성과·예산·자료·일정·지시사항·보고서를 모두 담은 <b>전체 백업본</b>입니다. 복구(가져오기)는 현재 데이터를 백업 파일 내용으로 되돌립니다. 공개 사이트에는 어떤 개인정보도 저장되지 않으며, 데이터는 이 브라우저와 비공개 저장소에만 존재합니다.</div></div>';

  /* 엑셀 */
  html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('file', 16) + '</span>엑셀(XLSX) · CSV 내보내기 · 가져오기</h3><span class="card-sub">SheetJS 내장</span></div>' +
    '<div class="set-row"><span class="k">엑셀 내보내기</span><span class="v"><button class="btn" data-act="export-xlsx">' + ico('download', 15) + ' XLSX 통합문서 내보내기</button> <span class="tiny muted">요약·업무분야·사업·업무·마일스톤·성과지표·예산·예산월별·자료·보고일정·지시사항·예산일정 12개 시트</span></span></div>' +
    '<div class="set-row"><span class="k">CSV 내보내기</span><span class="v"><div class="key-input"><select class="field-select" id="csvSheet" style="flex:1;min-width:130px">' +
      [['업무', '업무'], ['사업', '사업'], ['성과지표', '성과지표'], ['예산', '예산'], ['자료', '자료'], ['보고일정', '보고 일정'], ['지시사항', '지시사항']].map(function(x){ return opt(x[0], x[1] + ' CSV', '업무'); }).join('') + '</select><button class="btn" data-act="export-csv">CSV 저장</button></div></span></div>' +
    '<div class="set-row"><span class="k">엑셀 · CSV 가져오기</span><span class="v"><label class="btn" for="importExcelInput" role="button" tabindex="0">' + ico('upload', 15) + ' 파일 선택(.xlsx · .csv)</label><input type="file" id="importExcelInput" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></span></div>' +
    '<div class="note mt12">내보낸 엑셀·CSV의 머리글(업무명·지표명·항목명·자료명 등)을 기준으로 시트를 자동 판별해 <b>신규 추가 · 기존 항목(ID 일치) 갱신</b>으로 가져옵니다. 가져오기 전 미리보기 확인 창이 뜹니다. CSV는 UTF-8(BOM)로 저장되어 엑셀에서 한글이 깨지지 않습니다.</div></div>';

  /* 동기화 */
  html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('cloud', 16) + '</span>비공개 저장소 동기화 (GitHub)</h3><span class="badge ' + (tok ? 'green' : 'gray') + ' dot">' + (tok ? '연결됨' : '연결 안 됨') + '</span></div>' +
    '<div class="set-row"><span class="k">저장 경로</span><span class="v">sogic8-web/pickle-workspace · <b>sdc-platform/state.json</b></span></div>' +
    '<div class="set-row"><span class="k">연결 상태</span><span class="v">' + (tok ? 'GitHub 토큰 연결됨 (' + esc(maskKey(tok)) + ') · ' + (SYNC.state === 'error' ? '동기화 오류: ' + esc(SYNC.msg) : '변경 시 자동 동기화') : '토큰 없음 — 이 브라우저(localStorage)에만 저장됩니다.') + '</span></div>' +
    '<div class="set-row"><span class="k">GitHub 토큰</span><span class="v"><div class="key-input"><input type="password" id="ghTokenInput" placeholder="ghp_… 또는 github_pat_… (picklePc.token.v1)" autocomplete="off"><button class="btn primary" data-act="save-token">연결</button></div><div class="tiny muted" style="margin-top:4px">토큰은 다른 피클 PC 앱과 공유하는 <b>picklePc.token.v1</b>에 저장되며, pickle-workspace 저장소에 쓰기 권한(Contents: Read and write)이 필요합니다.</div></span></div>' +
    '<div class="row wrap mt12"><button class="btn" data-act="sync-now">' + ico('refresh', 15) + ' 지금 동기화 (불러오기 → 병합 → 저장)</button><button class="btn ghost" data-act="test-token">연결 확인</button></div>' +
    '<div class="note mt12">업데이트할 때마다 이 기기의 localStorage에 먼저 저장되고, 1.2초 뒤 토큰이 있으면 비공개 저장소에 자동 저장됩니다. 다른 기기의 변경분과는 <b>항목별 수정 시각 최신 우선 · 삭제 기록(Tombstone)</b> 기준으로 병합합니다.</div></div>';

  /* AI 키 */
  html += '<div class="card"><div class="card-h"><h3><span class="ch-ic">' + ico('spark', 16) + '</span>AI API 키 (Groq)</h3><span class="badge ' + (gk ? 'green' : 'gray') + ' dot">' + (gk ? '설정됨' : '미설정') + '</span></div>' +
    '<div class="set-row"><span class="k">현재 키</span><span class="v">' + (gk ? esc(maskKey(gk)) + ' <span class="tiny muted">(이 기기에만 저장 · 공개 저장소에 없음)</span>' : '설정되지 않음 — 로컬 엔진은 키 없이도 동작합니다.') + '</span></div>' +
    '<div class="set-row"><span class="k">Groq API 키</span><span class="v"><div class="key-input"><input type="password" id="groqKeyInput" placeholder="gsk_… (Groq API 키 — GitHub 토큰 칸과 다릅니다)" autocomplete="off"><button class="btn primary" data-act="save-groq-key">저장</button></div><div class="tiny muted" style="margin-top:4px">GitHub 토큰이 연결되어 있으면 비공개 저장소의 <b>shared/api-keys.json</b>에 기존 키(gemini·openai·genesis 등)를 지우지 않고 groq 키만 <b>병합 저장</b>합니다.</div></span></div>' +
    '<div class="row wrap mt12"><button class="btn" data-act="load-shared-keys">' + ico('cloud', 15) + ' 공용 키 파일에서 불러오기</button>' + (gk ? '<button class="btn danger" data-act="clear-groq-key">이 기기에서 키 지우기</button>' : '') + '</div>' +
    '<div class="note mt12">기본 모델은 <b>openai/gpt-oss-120b</b>이며, 404가 나면 <b>/openai/v1/models</b>로 사용 가능한 모델을 자동 탐색하고, 빈 응답(204)이 오면 <b>llama-3.3-70b-versatile</b> 등 비추론 모델로 자동 폴백합니다. Groq가 실패해도 로컬 엔진 초안은 그대로 남습니다.</div></div>';

  /* 시스템 안내 표 */
  var rows = [
    ['데이터 저장', '이 브라우저 localStorage 즉시 저장 + 비공개 저장소(pickle-workspace/sdc-platform/state.json) 읽기·쓰기 동기화', '중앙 DB 서버, 다중 사용자 실시간 동시편집, 변경 이력(버전관리)·감사로그'],
    ['접근 통제', '비밀번호(0007) 잠금(세션 유지) + 피클 런처(#hub-launch) 자동 통과. 정적 페이지 특성상 가림 장치', '담당자별 RBAC 권한(분야·사업별 열람/편집/승인), 기관 SSO·통합인증, 2단계 인증'],
    ['업무·일정', '분야→사업→업무→마일스톤 계층, 정기업무 반복, 계층형·캘린더(연/분기/월/주)·간트차트, D-7/지연 자동 감지', '인앱 실시간 알림 외 이메일·알림톡·온나라 알림 발송, 반복 업무 자동 생성(스케줄러)'],
    ['성과·예산', '성과지표 달성률 자동 산출·기간별 집계, 예산 잔액·집행률 자동 계산, 월별·분기별 집행 차트, 편성·심의 타임라인', '예산회계·e호조 등 재정시스템 연계 자동 동기화, 성과평가 시스템 연계'],
    ['자료 관리', '자료 메타데이터·버전·최종본·연결 업무 관리, 승인된 내부 저장소(온나라·내부망·드라이브) 링크 등록, 통합검색', '첨부파일 원문 보관(스토리지), 온나라·기관 드라이브 연계·권한 상속, 문서 미리보기'],
    ['AI 업무지원', '5종 보고서 데이터 자동 취합(로컬 엔진, 키 불필요) + Groq API 윤문·심층 분석, 모델 자동 탐색·폴백, 복사·.md 다운로드', '폐쇄망 기관 LLM 연계, HWPX·한글 보고서 서식 자동 생성, 보고서 결재·배포 연동'],
    ['백업·엑셀', 'JSON 전체 백업·복구, XLSX(12시트)·CSV 내보내기·가져오기, 초기 예시 데이터 리셋', '정기 자동 백업, 부서·사업별 엑셀 양식 매핑, 대용량 데이터 페이지 분할 처리'],
    ['계정·키', 'GitHub PAT(picklePc.token.v1)과 Groq 키(gsk_) 입력 칸 분리, 공용 키 파일 병합 저장', '조직 단위 API 키 관리(관리자 발급·회수), 사용량·과금 모니터링']
  ];
  html += '</div>'; /* set-grid 끝 */

  html += '<div class="chart-card mt16"><div class="card-h"><h3><span class="ch-ic">' + ico('shield', 16) + '</span>현재 실제 구현된 기능 vs 공동관리·서버 확장 시 추가 개발 필요 기능</h3></div>' +
    '<div class="note" style="margin-bottom:12px"><b>현재 버전(v' + VERSION + ')</b>은 정적 웹앱(GitHub Pages) + 비공개 저장소 동기화 구조로, 한 사람이 여러 기기에서 쓰는 <b>개인·총괄 관리용</b>으로 바로 사용할 수 있습니다. 여러 담당자가 같은 데이터를 동시에 편집하는 <b>공동관리</b>에는 아래 오른쪽 항목의 추가 개발이 필요합니다.</div>' +
    '<div class="tbl-wrap"><table class="tbl sys-table"><thead><tr><th>기능 영역</th><th>현재 이 버전에 구현됨 <span class="badge green">구현됨</span></th><th>공동관리 · 서버 확장 시 추가 개발 필요 <span class="badge gray">추가 개발</span></th></tr></thead><tbody>';
  rows.forEach(function(r){ html += '<tr><td>' + esc(r[0]) + '</td><td class="st-now">' + esc(r[1]) + '</td><td class="st-next">' + esc(r[2]) + '</td></tr>'; });
  html += '</tbody></table></div></div>';

  html += '<div class="chart-card mt16"><div class="card-h"><h3><span class="ch-ic">' + ico('info', 16) + '</span>앱 정보</h3></div><div class="set-row"><span class="k">버전</span><span class="v">SDC 통합 업무관리 플랫폼 v' + VERSION + ' <span class="muted">(스키마 ' + esc(SCHEMA) + ')</span></span></div>' +
    '<div class="set-row"><span class="k">저장 위치</span><span class="v">localStorage <code>sdcPlatform.v1.data</code> · 비공개 저장소 <code>' + GH.owner + '/' + GH.repo + '/' + GH.path + '</code></span></div>' +
    '<div class="set-row"><span class="k">공개 코드 원칙</span><span class="v">공개 저장소(pickle-pc/sdc-platform)에는 대외비 내부문서 원문·개인정보·토큰을 넣지 않습니다. 초기 예시 데이터는 2027년 SDC 사업 이해를 돕기 위한 <b>가상 예시</b>입니다.</span></div></div>';

  return html;
}

/* =========================================================================
   JSON 백업 · 복구
   ========================================================================= */
function exportJson(){
  downloadText('SDC_업무관리_백업_' + stampNow() + '.json', JSON.stringify(DB, null, 2), 'application/json');
  toast('JSON 전체 백업 파일을 내려받았습니다.', 'ok');
}
function handleJsonImport(file){
  var reader = new FileReader();
  reader.onload = function(){
    var parsed = null;
    try{ parsed = JSON.parse(String(reader.result || '')); }catch(e){ toast('JSON 파일을 읽지 못했습니다 (형식 오류).', 'err'); return; }
    if(!parsed || !Array.isArray(parsed.tasks) && !Array.isArray(parsed.fields)){ toast('SDC 업무관리 백업 파일이 아닙니다.', 'err'); return; }
    var nd = normDB(parsed);
    confirmModal({
      title:'JSON 백업 복구', danger:true, submitLabel:'복구(덮어쓰기)',
      html:'백업 파일의 내용으로 현재 데이터를 <b>덮어씁니다</b>.<br>• 업무 ' + nd.tasks.length + '건 · 사업 ' + nd.projects.length + '개 · 성과지표 ' + nd.kpis.length + '개 · 예산 ' + nd.budgets.length + '개 · 자료 ' + nd.docs.length + '건<br>• 현재 데이터: 업무 ' + col('tasks').length + '건 · 사업 ' + col('projects').length + '개 · 성과지표 ' + col('kpis').length + '개<br><span class="muted">복구 전에 현재 데이터를 JSON으로 먼저 내보내 두는 것을 권장합니다.</span>',
      onConfirm: function(){
        DB = nd; saveLocal(true); markDirty(); schedulePush(); UI.collapsed = {}; UI.calSelectedDay = null;
        renderAll(); toast('백업 파일에서 복구했습니다.', 'ok');
      }
    });
  };
  reader.readAsText(file, 'utf-8');
}

/* =========================================================================
   엑셀(XLSX) · CSV 내보내기 · 가져오기
   ========================================================================= */
function buildExportSheets(){
  var st = stats();
  var cy = currentYear(), ny = nextYear();
  var sheets = [];
  /* 요약 */
  sheets.push({ name:'요약', aoa:[
    ['SDC 통합 업무관리 플랫폼 — 데이터 요약'], ['내보낸 시각', new Date().toLocaleString('ko-KR')],
    ['기관', DB.profile.org + ' ' + DB.profile.dept], ['작성', DB.profile.owner],
    [], ['항목', '값'],
    ['전체 업무', st.total], ['완료 업무', st.done], ['기한 임박(D-7)', st.soon.length], ['지연 업무', st.over.length],
    ['평균 추진율(%)', st.avgProgress], ['사업 수', col('projects').length], ['업무 분야 수', col('fields').length],
    ['성과지표 수', st.kpiCount], ['평균 달성률(%)', st.avgRate], ['목표달성 지표', st.achieved],
    [cy + '년 예산 확정액(백만원)', st.bConf], [cy + '년 예산 집행액(백만원)', st.bSpent], [cy + '년 예산 집행률(%)', st.bRate],
    ['관련 자료 수', col('docs').length]
  ], cols:[34, 30] });
  /* 업무분야 */
  sheets.push({ name:'업무분야', aoa:[['분야명', '색상', '아이콘', '설명', '사업 수', '업무 수']].concat(
    sortedFields().map(function(f){ return [f.name, f.color, f.icon, f.desc || '', col('projects').filter(function(p){ return p.fieldId === f.id; }).length, col('tasks').filter(function(t){ return t.fieldId === f.id; }).length]; })
  ), cols:[28, 10, 8, 46, 8, 8] });
  /* 사업 */
  sheets.push({ name:'사업', aoa:[['사업명', '분야', '담당자', '시작일', '종료일', '중요도', '상태(자동)', '추진율(자동,%)', '설명', '마일스톤']].concat(
    col('projects').map(function(p){
      return [p.name, fieldName(p.fieldId), p.owner || '', p.start || '', p.end || '', p.importance || '', projectStatus(p.id), projectProgress(p.id), p.desc || '',
        (p.milestones || []).map(function(m){ return '◆ ' + m.title + '(' + (m.date || '') + (m.done ? ', 완료' : '') + ')'; }).join(' / ')];
    })
  ), cols:[40, 26, 16, 12, 12, 8, 10, 12, 40, 44] });
  /* 업무 */
  sheets.push({ name:'업무', aoa:[['ID', '업무명', '분야', '상위 사업', '담당자', '시작일', '완료예정일', '중요도', '진행상태', '추진율(%)', '정기업무 반복', '기한상태', '문제점·이슈', '향후 계획']].concat(
    col('tasks').map(function(t){ return [t.id, t.title, fieldName(t.fieldId), projectName(t.projectId), t.owner || '', t.start || '', t.due || '', t.importance || '', t.status || '', Number(t.progress) || 0, t.repeat || '없음', dueTxt(t), t.issues || '', t.plan || '']; })
  ), cols:[10, 46, 24, 36, 14, 12, 12, 8, 10, 9, 12, 12, 36, 36] });
  /* 마일스톤 */
  var msa = [['사업명', '분야', '마일스톤', '일자', '완료 여부', '기한상태']];
  col('projects').forEach(function(p){ (p.milestones || []).forEach(function(m){ msa.push([p.name, fieldName(p.fieldId), m.title, m.date || '', m.done ? '완료' : '미완료', !m.done && m.date && diffDays(todayISO(), m.date) < 0 ? '기한 경과' : '']); }); });
  sheets.push({ name:'마일스톤', aoa:msa, cols:[40, 24, 28, 12, 10, 10] });
  /* 성과지표 */
  sheets.push({ name:'성과지표', aoa:[['ID', '지표명', '평가구분', '목표치', '실적', '단위', '달성률(%)', '평가일정', '집계주기', '담당자', '관련 사업', '관련 업무', '증빙자료', '비고']].concat(
    col('kpis').map(function(k){ return [k.id, k.name, k.category, k.target, k.actual, k.unit || '', kpiRate(k), k.evalDate || '', k.period || '', k.owner || '', projectName(k.projectId), taskTitle(k.taskId), k.evidence || '', k.note || '']; })
  ), cols:[10, 38, 16, 10, 10, 8, 10, 12, 9, 14, 36, 36, 28, 24] });
  /* 예산 */
  sheets.push({ name:'예산', aoa:[['ID', '연도', '분야', '연결 사업', '항목명', '요구액', '확정액', '배정액', '계약액', '집행액', '잔액', '집행률(%)', '근거·보고자료', '비고']].concat(
    col('budgets').map(function(b){ return [b.id, b.year, fieldName(b.fieldId), projectName(b.projectId), b.name, +b.request || 0, +b.confirmed || 0, +b.allocated || 0, +b.contracted || 0, +b.spent || 0, (+b.confirmed || 0) - (+b.spent || 0), (+b.confirmed ? Math.round((+b.spent || 0) / +b.confirmed * 1000) / 10 : 0), b.basisUrl || '', b.note || '']; })
  ), cols:[10, 8, 24, 34, 40, 10, 10, 10, 10, 10, 10, 10, 30, 20] });
  /* 예산월별 */
  var ma = [['연도', '구분'].concat([1,2,3,4,5,6,7,8,9,10,11,12].map(function(m){ return m + '월'; })).concat(['합계'])];
  [cy, ny].forEach(function(y){
    ['actual', 'plan'].forEach(function(sr){
      var arr = budgetSeriesFor(y, sr); var tot = arr.reduce(function(a, b){ return a + b; }, 0);
      if(tot > 0) ma.push([y, sr === 'actual' ? '집행 실적' : '집행 계획'].concat(arr).concat([tot]));
    });
  });
  sheets.push({ name:'예산월별', aoa:ma, cols:[8, 10].concat([8,8,8,8,8,8,8,8,8,8,8,8,10]) });
  /* 자료 */
  sheets.push({ name:'자료', aoa:[['ID', '자료명', '유형', '작성일', '작성자', '버전', '최종본', '연결 사업', '연결 업무', '링크·문서번호', '비고']].concat(
    col('docs').map(function(d){ return [d.id, d.title, d.type, d.date || '', d.author || '', d.version || '', d.final ? '최종본' : '초안', projectName(d.projectId), taskTitle(d.taskId), d.url || '', d.note || '']; })
  ), cols:[10, 46, 12, 12, 12, 8, 8, 34, 34, 32, 30] });
  /* 보고일정 */
  sheets.push({ name:'보고일정', aoa:[['ID', '일자', '시간', '구분', '제목', '장소', '완료']].concat(
    col('schedules').slice().sort(function(a, b){ return String(a.date).localeCompare(String(b.date)); }).map(function(s){ return [s.id, s.date, s.time || '', s.kind || '', s.title, s.place || '', s.done ? '완료' : '예정']; })
  ), cols:[10, 12, 8, 8, 44, 18, 8] });
  /* 지시사항 */
  sheets.push({ name:'지시사항', aoa:[['ID', '일자', '출처', '지시내용', '담당', '기한', '상태', '비고']].concat(
    col('directives').map(function(g){ return [g.id, g.date || '', g.source || '', g.text, g.owner || '', g.due || '', g.status || '', g.note || '']; })
  ), cols:[10, 12, 14, 56, 14, 12, 8, 26] });
  /* 예산일정 */
  sheets.push({ name:'예산일정', aoa:[['ID', '일자', '단계', '제목', '상태', '비고']].concat(
    col('budgetTimeline').slice().sort(function(a, b){ return String(a.date).localeCompare(String(b.date)); }).map(function(t){ return [t.id, t.date, t.phase || '', t.title, t.status || '', t.note || '']; })
  ), cols:[10, 12, 12, 40, 8, 30] });
  return sheets;
}
function exportXlsx(){
  if(typeof XLSX === 'undefined'){ toast('엑셀 라이브러리를 불러오지 못했습니다.', 'err'); return; }
  try{
    var wb = XLSX.utils.book_new();
    buildExportSheets().forEach(function(sh){
      var ws = XLSX.utils.aoa_to_sheet(sh.aoa);
      if(sh.cols) ws['!cols'] = sh.cols.map(function(w){ return { wch:w }; });
      XLSX.utils.book_append_sheet(wb, ws, sh.name);
    });
    var out = XLSX.write(wb, { bookType:'xlsx', type:'array' });
    var blob = new Blob([out], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var url = URL.createObjectURL(blob); var a = document.createElement('a');
    a.href = url; a.download = 'SDC_업무관리_' + stampNow() + '.xlsx'; document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 400);
    toast('엑셀(XLSX) 통합문서를 내려받았습니다. (12개 시트)', 'ok');
  }catch(e){ toast('엑셀 내보내기 실패: ' + (e.message || e), 'err'); }
}
function csvEscape(v){
  var s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCsv(){
  var sel = $('#csvSheet'); var name = sel ? sel.value : '업무';
  var sh = buildExportSheets().find(function(x){ return x.name === name; });
  if(!sh){ toast('내보낼 시트를 찾지 못했습니다.', 'err'); return; }
  var csv = '\ufeff' + sh.aoa.map(function(r){ return r.map(csvEscape).join(','); }).join('\r\n');
  downloadText('SDC_' + name + '_' + stampNow() + '.csv', csv, 'text/csv');
  toast(name + ' CSV 파일을 내려받았습니다.', 'ok');
}
function txt(v){ return String(v == null ? '' : v).trim(); }
function toNum(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[,%원명건개점회백만원₩\s]/g, '')); return isNaN(n) ? 0 : n; }
function toBool(v){ return /^(y|yes|true|1|완료|최종|최종본|예)$/i.test(txt(v)); }
function toDateISO(v){
  var s = txt(v); if(!s) return '';
  var m = s.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/);
  if(m) return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
  var d = new Date(s);
  if(!isNaN(d.getTime())) return isoDate(d);
  return '';
}
function findFieldByName(name){
  name = txt(name); if(!name || name === '미분류') return '';
  var f = sortedFields().find(function(x){ return x.name === name; });
  if(f) return f.id;
  var id = uid('f');
  var maxOrder = col('fields').reduce(function(a, x){ return Math.max(a, +x.order || 0); }, 0);
  DB.fields.push({ id:id, name:name, color: FIELD_COLORS[col('fields').length % FIELD_COLORS.length], icon:'📁', desc:'엑셀 가져오기로 추가된 분야', order:maxOrder + 1, updatedAt: nowMs() });
  return id;
}
function findOrCreateProjectByName(name, fieldId){
  name = txt(name); if(!name) return '';
  var p = col('projects').find(function(x){ return x.name === name; });
  if(p) return p.id;
  var id = uid('p');
  DB.projects.push({ id:id, fieldId: fieldId || '', name:name, owner:'', start:'', end:'', importance:'중', desc:'엑셀 가져오기로 추가된 사업', milestones:[], issues:'', plan:'', updatedAt: nowMs() });
  return id;
}
function parseWorkbook(wb){
  var plan = { fields:[], projects:[], tasks:[], kpis:[], budgets:[], docs:[], directives:[], schedules:[], budgetTimeline:[] };
  var detail = [];
  wb.SheetNames.forEach(function(sn){
    var aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header:1, defval:'', raw:false });
    if(!aoa.length) return;
    var hi = -1;
    for(var i = 0; i < Math.min(aoa.length, 5); i++){
      var row = aoa[i].map(txt);
      if(row.some(function(c){ return /업무명|지표명|항목명|사업명|분야명|자료명|지시내용|제목/.test(c); })){ hi = i; break; }
    }
    if(hi < 0) return;
    var headers = aoa[hi].map(txt);
    var H = {}; headers.forEach(function(h, idx){ if(h) H[h] = idx; });
    var rows = aoa.slice(hi + 1).filter(function(r){ return r.some(function(c){ return txt(c) !== ''; }); });
    function get(r, keys){ for(var k = 0; k < keys.length; k++){ var idx = -1; keys[k].split('|').forEach(function(kk){ if(H[kk] != null && idx < 0) idx = H[kk]; }); if(idx >= 0) return r[idx]; } return ''; }
    var key = null;
    if(H['지표명'] != null) key = 'kpis';
    else if(H['항목명'] != null || (H['확정액'] != null && H['집행액'] != null)) key = 'budgets';
    else if(H['업무명'] != null) key = 'tasks';
    else if(H['사업명'] != null) key = 'projects';
    else if(H['분야명'] != null) key = 'fields';
    else if(H['자료명'] != null) key = 'docs';
    else if(H['지시내용'] != null) key = 'directives';
    else if(H['장소'] != null && H['제목'] != null) key = 'schedules';
    else if(H['단계'] != null && H['제목'] != null) key = 'budgetTimeline';
    if(!key) return;
    /* '마일스톤' 시트는 사업명 열이 있지만 사업 목록이 아니므로 건너뛴다 */
    if(/마일스톤/.test(sn) || H['완료 여부'] != null) return;
    rows.forEach(function(r){
      var rec = null;
      if(key === 'fields'){ var nm = txt(get(r, ['분야명'])); if(!nm) return; rec = { id: uid('f'), name:nm, color: /^#[0-9a-f]{6}$/i.test(txt(get(r, ['색상']))) ? txt(get(r, ['색상'])) : FIELD_COLORS[plan.fields.length % FIELD_COLORS.length], icon: txt(get(r, ['아이콘'])) || '📁', desc: txt(get(r, ['설명'])), order: 100 + plan.fields.length, updatedAt: nowMs() }; }
      if(key === 'projects'){ var nm2 = txt(get(r, ['사업명'])); if(!nm2) return; rec = { id: uid('p'), name:nm2, fieldId: findFieldByName(get(r, ['분야'])), owner: txt(get(r, ['담당자'])), start: toDateISO(get(r, ['시작일'])), end: toDateISO(get(r, ['종료일'])), importance: ['상','중','하'].indexOf(txt(get(r, ['중요도']))) >= 0 ? txt(get(r, ['중요도'])) : '중', desc: txt(get(r, ['설명'])), milestones: [], issues:'', plan:'', updatedAt: nowMs() }; }
      if(key === 'tasks'){
        var tt = txt(get(r, ['업무명'])); if(!tt) return;
        var fid = findFieldByName(get(r, ['분야']));
        var pid = findOrCreateProjectByName(get(r, ['상위 사업', '사업']), fid);
        var st = txt(get(r, ['진행상태', '상태'])); if(STATUSES.indexOf(st) < 0) st = '예정';
        var id0 = txt(get(r, ['ID']));
        rec = { _id: id0, id: id0 || uid('t'), title: tt, fieldId: fid, projectId: pid, owner: txt(get(r, ['담당자'])), start: toDateISO(get(r, ['시작일'])) || toDateISO(get(r, ['완료예정일'])), due: toDateISO(get(r, ['완료예정일', '마감일'])), importance: ['상','중','하'].indexOf(txt(get(r, ['중요도']))) >= 0 ? txt(get(r, ['중요도'])) : '중', status: st, progress: clamp(toNum(get(r, ['추진율(%)', '추진율'])), 0, 100), repeat: REPEATS.indexOf(txt(get(r, ['정기업무 반복', '정기업무']))) >= 0 ? txt(get(r, ['정기업무 반복', '정기업무'])) : '없음', issues: txt(get(r, ['문제점·이슈', '문제점'])), plan: txt(get(r, ['향후 계획', '향후계획'])), updatedAt: nowMs() };
      }
      if(key === 'kpis'){
        var kn = txt(get(r, ['지표명'])); if(!kn) return;
        var kc = txt(get(r, ['평가구분'])); if(KPI_CATS.indexOf(kc) < 0) kc = KPI_CATS[0];
        var kp = txt(get(r, ['집계주기'])); if(KPI_PERIODS.indexOf(kp) < 0) kp = '분기';
        var idk = txt(get(r, ['ID']));
        rec = { _id: idk, id: idk || uid('k'), name:kn, category:kc, target: toNum(get(r, ['목표치'])), actual: toNum(get(r, ['실적'])), unit: txt(get(r, ['단위'])), evalDate: toDateISO(get(r, ['평가일정', '평가일'])) || todayISO(), period:kp, owner: txt(get(r, ['담당자'])), projectId: (function(){ var pn = txt(get(r, ['관련 사업'])); var p = col('projects').find(function(x){ return x.name === pn; }); return p ? p.id : ''; })(), taskId: (function(){ var tn = txt(get(r, ['관련 업무'])); var t = col('tasks').find(function(x){ return x.title === tn; }); return t ? t.id : ''; })(), evidence: txt(get(r, ['증빙자료'])), note: txt(get(r, ['비고'])), updatedAt: nowMs() };
      }
      if(key === 'budgets'){
        var bn = txt(get(r, ['항목명', '사업·항목', '사업명'])); if(!bn) return;
        var idb = txt(get(r, ['ID']));
        var pn2 = txt(get(r, ['연결 사업', '사업'])); var p2 = col('projects').find(function(x){ return x.name === pn2; });
        rec = { _id: idb, id: idb || uid('b'), year: parseInt(txt(get(r, ['연도'])), 10) || budgetYear(), fieldId: findFieldByName(get(r, ['분야'])), projectId: p2 ? p2.id : '', name:bn, request: toNum(get(r, ['요구액'])), confirmed: toNum(get(r, ['확정액'])), allocated: toNum(get(r, ['배정액'])), contracted: toNum(get(r, ['계약액'])), spent: toNum(get(r, ['집행액'])), monthly:{}, plan:{}, basisUrl: txt(get(r, ['근거·보고자료', '근거', '보고자료'])), note: txt(get(r, ['비고'])), updatedAt: nowMs() };
      }
      if(key === 'docs'){
        var dn = txt(get(r, ['자료명'])); if(!dn) return;
        var idc = txt(get(r, ['ID']));
        var dtp = txt(get(r, ['유형'])); if(DOC_TYPES.indexOf(dtp) < 0) dtp = '기타';
        var pn3 = txt(get(r, ['연결 사업'])); var p3 = col('projects').find(function(x){ return x.name === pn3; });
        var tn3 = txt(get(r, ['연결 업무'])); var t3 = col('tasks').find(function(x){ return x.title === tn3; });
        rec = { _id: idc, id: idc || uid('d'), title:dn, type:dtp, date: toDateISO(get(r, ['작성일'])) || todayISO(), author: txt(get(r, ['작성자'])), version: txt(get(r, ['버전'])) || 'v1.0', final: toBool(get(r, ['최종본'])), projectId: p3 ? p3.id : '', taskId: t3 ? t3.id : '', url: txt(get(r, ['링크·문서번호', '링크'])), note: txt(get(r, ['비고'])), updatedAt: nowMs() };
      }
      if(key === 'directives'){
        var gt = txt(get(r, ['지시내용'])); if(!gt) return;
        var gid = txt(get(r, ['ID']));
        var gs = txt(get(r, ['상태'])); if(DIR_STATUS.indexOf(gs) < 0) gs = '대기';
        rec = { _id: gid, id: gid || uid('g'), date: toDateISO(get(r, ['일자'])) || todayISO(), source: txt(get(r, ['출처'])), text:gt, owner: txt(get(r, ['담당'])), due: toDateISO(get(r, ['기한'])), status: gs, note: txt(get(r, ['비고'])), updatedAt: nowMs() };
      }
      if(key === 'schedules'){
        var st2 = txt(get(r, ['제목'])); if(!st2) return;
        var sid = txt(get(r, ['ID']));
        rec = { _id: sid, id: sid || uid('s'), date: toDateISO(get(r, ['일자'])) || todayISO(), time: txt(get(r, ['시간'])), kind: txt(get(r, ['구분'])) || '보고', title: st2, place: txt(get(r, ['장소'])), done: /완료|y|true/i.test(txt(get(r, ['완료']))), updatedAt: nowMs() };
      }
      if(key === 'budgetTimeline'){
        var bt = txt(get(r, ['제목'])); if(!bt) return;
        var bid = txt(get(r, ['ID']));
        var bs = txt(get(r, ['상태'])); if(TL_STATUS.indexOf(bs) < 0) bs = '예정';
        rec = { _id: bid, id: bid || uid('bt'), date: toDateISO(get(r, ['일자'])) || todayISO(), phase: txt(get(r, ['단계'])), title: bt, status: bs, note: txt(get(r, ['비고'])), updatedAt: nowMs() };
      }
      if(rec){ delete rec._id_; plan[key].push(rec); }
    });
    detail.push(sn + ' → ' + key + ' ' + plan[key].length + '건');
  });
  return { plan: plan, detail: detail };
}
function resolveImportIds(plan){
  /* fields·projects·tasks 는 먼저 반영해 다른 시트의 이름 참조를 해결한다 */
  ['projects', 'tasks', 'kpis', 'budgets', 'docs', 'directives', 'schedules', 'budgetTimeline'].forEach(function(cn){ (plan[cn] || []).forEach(function(rec){ if(rec._id) delete rec._id; }); });
}
async function handleExcelImport(file){
  if(typeof XLSX === 'undefined'){ toast('엑셀 라이브러리를 불러오지 못했습니다.', 'err'); return; }
  try{
    var buf = await file.arrayBuffer();
    var wb = XLSX.read(buf, { type:'array', cellDates:false });
    var parsed = parseWorkbook(wb);
    var plan = parsed.plan;
    var counts = Object.keys(plan).map(function(k){ return { k:k, n: plan[k].length }; }).filter(function(x){ return x.n > 0; });
    if(!counts.length){ toast('가져올 수 있는 시트(업무·성과지표·예산·자료 등)를 찾지 못했습니다.', 'err'); return; }
    var labelMap = { fields:'업무분야', projects:'사업', tasks:'업무', kpis:'성과지표', budgets:'예산', docs:'자료', directives:'지시사항', schedules:'보고일정', budgetTimeline:'예산일정' };
    var summary = counts.map(function(x){ return '• ' + labelMap[x.k] + ' ' + x.n + '건'; }).join('<br>');
    confirmModal({
      title:'엑셀 · CSV 가져오기 미리보기', submitLabel:'가져오기',
      html:'<b>' + esc(file.name) + '</b> 파일에서 다음 데이터를 찾았습니다.<br><div style="margin:8px 0">' + summary + '</div>기존 항목 중 <b>ID(또는 분야·사업명)가 같은 항목은 갱신</b>하고, 나머지는 <b>새로 추가</b>합니다. 분야·사업 이름이 목록에 없으면 새로 만들어 연결합니다.' + (parsed.detail.length ? '<div class="tiny muted" style="margin-top:8px">시트 판별: ' + esc(parsed.detail.join(' · ')) + '</div>' : ''),
      onConfirm: function(){
        var added = 0, updated = 0;
        ['fields', 'projects', 'tasks', 'kpis', 'budgets', 'docs', 'directives', 'schedules', 'budgetTimeline'].forEach(function(cn){
          (plan[cn] || []).forEach(function(rec){
            var exist = col(cn).find(function(x){ return x.id === rec.id; });
            /* 업무분야·사업은 내보낸 표에 ID 열이 없으므로 같은 이름이 이미 있으면 새로 만들지 않고 갱신한다 */
            if(!exist && (cn === 'fields' || cn === 'projects')) exist = col(cn).find(function(x){ return x.name === rec.name; });
            if(exist){
              if(cn === 'fields'){ delete rec.order; rec.id = exist.id; }
              if(cn === 'projects'){ rec.milestones = exist.milestones || rec.milestones || []; rec.id = exist.id; }
              if(cn === 'budgets'){ rec.monthly = exist.monthly || {}; rec.plan = exist.plan || {}; }
              Object.assign(exist, rec); updated++;
            }
            else { DB[cn].push(rec); added++; }
          });
        });
        commit(); toast('엑셀·CSV에서 ' + added + '건 추가, ' + updated + '건 갱신했습니다.', 'ok');
      }
    });
  }catch(e){ toast('파일을 읽지 못했습니다: ' + (e.message || e), 'err'); }
}

/* =========================================================================
   토큰 · 키 설정 핸들러
   ========================================================================= */
async function saveTokenFromInput(){
  var inp = $('#ghTokenInput'); if(!inp) return;
  var v = String(inp.value || '').trim();
  if(!v){ toast('GitHub 토큰을 입력해 주세요.', 'err'); return; }
  if(/^gsk_/i.test(v)){ toast('이 값은 Groq API 키(gsk_…)입니다. 아래 「AI API 키(Groq)」 칸에 넣어 주세요.', 'err'); return; }
  if(!/^(ghp_|github_pat_|gho_|ghu_|ghs_)/i.test(v)){ toast('GitHub 토큰(ghp_… 또는 github_pat_…) 형식이 아닙니다.', 'err'); return; }
  setToken(v); inp.value = '';
  toast('GitHub 토큰을 연결했습니다. 비공개 저장소와 동기화합니다.', 'ok');
  await syncNow();
}
async function testToken(){
  if(!token()){ toast('먼저 GitHub 토큰을 연결해 주세요.', 'err'); return; }
  try{
    var j = await ghJson('/repos/' + GH.owner + '/' + GH.repo);
    if(j.__404){ toast('비공개 저장소를 찾을 수 없습니다 (404) — 토큰 권한을 확인해 주세요.', 'err'); return; }
    toast('연결 확인: ' + (j.full_name || (GH.owner + '/' + GH.repo)) + ' · ' + (j.private ? '비공개 저장소' : '공개 저장소') + (j.permissions && j.permissions.push ? ' · 쓰기 권한 있음' : ' · 쓰기 권한 없음'), 'ok');
  }catch(e){ toast('연결 확인 실패: ' + errText(e), 'err'); }
}
async function saveGroqFromInput(){
  var inp = $('#groqKeyInput'); if(!inp) return;
  var v = String(inp.value || '').trim();
  if(!v){ toast('Groq API 키를 입력해 주세요.', 'err'); return; }
  if(/^(ghp_|github_pat_)/i.test(v)){ toast('이 값은 GitHub 토큰(ghp_…)입니다. 위 「비공개 저장소 동기화」 칸에 넣어 주세요.', 'err'); return; }
  if(!/^gsk_/i.test(v)){ toast('Groq API 키는 gsk_로 시작합니다. 다시 확인해 주세요.', 'err'); return; }
  CFG.groq = v; saveCfg(); inp.value = '';
  var msg = 'Groq API 키를 이 기기에 저장했습니다.';
  if(token()){
    try{ var r = await pushSharedGroq(v); if(r && r.pushed) msg += ' 공용 키 파일(shared/api-keys.json)에도 기존 키를 유지한 채 병합 저장했습니다.'; }
    catch(e){ msg += ' (공용 키 파일 병합 실패: ' + errText(e) + ')'; }
  }
  toast(msg, 'ok'); renderView();
}
function clearGroqKey(){
  CFG.groq = ''; saveCfg(); REMOTE_KEYS = null;
  toast('이 기기에서 Groq API 키를 지웠습니다.', 'ok'); renderView();
}
async function loadSharedFromRemote(){
  if(!token()){ toast('공용 키 파일을 읽으려면 GitHub 토큰을 먼저 연결해 주세요.', 'err'); return; }
  try{
    var k = await loadSharedKeys(true);
    if(k && k.keys && k.keys.groq){ CFG.groq = k.keys.groq; saveCfg(); toast('공용 키 파일에서 Groq 키를 불러왔습니다 (' + (k.updatedAt || '') + ').', 'ok'); renderView(); }
    else toast('공용 키 파일에 Groq 키가 들어 있지 않습니다.', 'err');
  }catch(e){ toast('공용 키 불러오기 실패: ' + errText(e), 'err'); }
}

/* =========================================================================
   통합검색 (업무·사업·성과·예산·자료·일정·지시사항)
   ========================================================================= */
function searchResults(q){
  q = String(q || '').trim().toLowerCase();
  if(!q) return [];
  function hit(vals){ return vals.join(' ').toLowerCase().indexOf(q) >= 0; }
  var groups = [];
  var tasks = col('tasks').filter(function(t){ return hit([t.title, t.owner || '', t.issues || '', t.plan || '', fieldName(t.fieldId), projectName(t.projectId)]); });
  if(tasks.length) groups.push({ key:'task', label:'업무', items: tasks.map(function(t){ return { id:t.id, title:t.title, sub: fieldName(t.fieldId) + ' · ' + (t.owner || '-') + ' · 마감 ' + fmtKoShort(t.due) + ' · ' + dueTxt(t), badge: statusBadge(t) }; }) });
  var projects = col('projects').filter(function(p){ return hit([p.name, p.owner || '', p.desc || '', fieldName(p.fieldId)]); });
  if(projects.length) groups.push({ key:'project', label:'사업', items: projects.map(function(p){ return { id:p.id, title:p.name, sub: fieldName(p.fieldId) + ' · ' + (p.owner || '-') + ' · 추진율 ' + projectProgress(p.id) + '%', badge: statusBadgePlain(projectStatus(p.id)) }; }) });
  var kpis = col('kpis').filter(function(k){ return hit([k.name, k.category, k.owner || '', k.evidence || '', k.note || '', projectName(k.projectId)]); });
  if(kpis.length) groups.push({ key:'kpi', label:'성과지표', items: kpis.map(function(k){ return { id:k.id, title:k.name, sub: k.category + ' · 목표 ' + fmtNum(k.target) + (k.unit || '') + ' · 실적 ' + fmtNum(k.actual) + (k.unit || '') , badge: '<span class="badge blue">' + kpiRate(k) + '%</span>' }; }) });
  var budgets = col('budgets').filter(function(b){ return hit([b.name, b.year, b.note || '', b.basisUrl || '', projectName(b.projectId), fieldName(b.fieldId)]); });
  if(budgets.length) groups.push({ key:'budget', label:'예산', items: budgets.map(function(b){ return { id:b.id, title:b.name, sub: b.year + '년 · 확정 ' + fmtNum(b.confirmed) + '백만원 · 집행 ' + fmtNum(b.spent) + '백만원', badge: '<span class="badge green">' + (b.confirmed ? Math.round(b.spent / b.confirmed * 1000) / 10 : 0) + '%</span>' }; }) });
  var docs = col('docs').filter(function(d){ return hit([d.title, d.type, d.author || '', d.note || '', d.url || '', d.version || '', projectName(d.projectId), taskTitle(d.taskId)]); });
  if(docs.length) groups.push({ key:'doc', label:'관련 자료', items: docs.map(function(d){ return { id:d.id, title:d.title, sub: d.type + ' · ' + (d.version || '') + ' · ' + (d.author || '-') + ' · ' + fmtKo(d.date || ''), badge: d.final ? '<span class="badge green">최종본</span>' : '<span class="badge gray">초안</span>' }; }) });
  var scheds = col('schedules').filter(function(s){ return hit([s.title, s.place || '', s.kind || '']); });
  if(scheds.length) groups.push({ key:'schedule', label:'보고 일정', items: scheds.map(function(s){ return { id:s.id, title:s.title, sub: fmtKo(s.date) + ' ' + (s.time || '') + ' · ' + (s.kind || '') + ' · ' + (s.place || ''), badge:'' }; }) });
  var dirs = col('directives').filter(function(g){ return hit([g.text, g.source || '', g.owner || '', g.note || '']); });
  if(dirs.length) groups.push({ key:'directive', label:'간부 지시사항', items: dirs.map(function(g){ return { id:g.id, title:g.text, sub: g.source + ' · ' + fmtKo(g.date || '') + ' · ' + (g.owner || '-') + ' · 기한 ' + fmtKo(g.due || ''), badge: statusBadgePlain(g.status) }; }) });
  return groups;
}
function renderSearchPanel(){
  var panel = $('#searchPanel'); if(!panel) return;
  var q = String(UI.search || '').trim();
  var clr = $('#searchClear'); if(clr) clr.hidden = !q;
  if(!q){ panel.hidden = true; panel.innerHTML = ''; return; }
  var groups = searchResults(q);
  if(!groups.length){
    panel.innerHTML = '<div class="sp-empty"><b>「' + esc(q) + '」</b>에 맞는 업무·사업·성과·예산·자료가 없습니다.</div>';
  } else {
    var html = '';
    groups.forEach(function(g){
      html += '<div class="sp-group"><div class="sp-group-t">' + esc(g.label) + ' <span>' + g.items.length + '건</span></div>';
      g.items.slice(0, 5).forEach(function(it){
        html += '<button class="sp-item" data-act="search-open" data-type="' + g.key + '" data-id="' + esc(it.id) + '"><main><b>' + esc(it.title) + '</b><small>' + esc(it.sub) + '</small></main>' + (it.badge || '') + '</button>';
      });
      if(g.items.length > 5) html += '<div class="tiny muted" style="padding:2px 8px 4px">외 ' + (g.items.length - 5) + '건</div>';
      html += '</div>';
    });
    html += '<div class="sp-hint">결과를 누르면 해당 모듈에서 항목을 바로 엽니다.</div>';
    panel.innerHTML = html;
  }
  panel.hidden = false;
}
function hideSearch(){ var p = $('#searchPanel'); if(p) p.hidden = true; }
function openSearchResult(type, id){
  hideSearch();
  var inp = $('#globalSearch'); if(inp) inp.blur();
  if(type === 'task'){ var t = taskById(id); if(!t) return; UI.view = 'tasks'; UI.taskView = 'tree'; renderSidebarState(); renderView(); taskModal(t); }
  else if(type === 'project'){ var p = projectById(id); if(!p) return; UI.view = 'tasks'; UI.taskView = 'tree'; renderSidebarState(); renderView(); projectModal(p); }
  else if(type === 'kpi'){ var k = kpiById(id); if(!k) return; navigate('kpi'); kpiModal(k); }
  else if(type === 'budget'){ var b = budgetById(id); if(!b) return; UI.budgetYear = +b.year; UI.budgetSeries = ''; navigate('budget'); budgetModal(b); }
  else if(type === 'doc'){ var d = docById(id); if(!d) return; navigate('docs'); docModal(d); }
  else if(type === 'schedule'){ var s = col('schedules').find(function(x){ return x.id === id; }); if(!s) return; navigate('dash'); scheduleModal(s); }
  else if(type === 'directive'){ var g = col('directives').find(function(x){ return x.id === id; }); if(!g) return; navigate('dash'); directiveModal(g); }
}

/* =========================================================================
   이벤트 위임
   ========================================================================= */
function applyChange(el){
  var chg = el.getAttribute('data-chg'); var v = el.value;
  if(chg === 'fField' || chg === 'fStatus' || chg === 'fImp' || chg === 'fSort'){ UI[chg] = v; renderView(); }
}
function onDocClick(e){
  var t = e.target;
  if(!(t && t.closest)) return;
  if(!t.closest('#tbSearchWrap')) hideSearch();
  if(t.classList && t.classList.contains('modal-back')){ closeModal(); return; }
  if(t.closest('[data-modal-close]')){ closeModal(); return; }
  if(t.id === 'scrim'){ document.body.classList.remove('drawer'); return; }
  if(t.closest('#menuBtn')){ document.body.classList.add('drawer'); return; }
  if(t.closest('#sbClose')){ document.body.classList.remove('drawer'); return; }

  var el = t.closest('[data-act]');
  if(!el){
    var navEl = t.closest('.sb-item[data-view], .tab-item[data-view]');
    if(navEl){ navigate(navEl.getAttribute('data-view')); return; }
    return;
  }
  var act = el.getAttribute('data-act'); var id = el.getAttribute('data-id'); var v = el.getAttribute('data-v');
  switch(act){
    case 'nav': navigate(el.getAttribute('data-view')); break;
    /* 대시보드 */
    case 'add-task': taskModal(null, { projectId: el.getAttribute('data-project') || '', fieldId: el.getAttribute('data-field') || '', start: el.getAttribute('data-start') || '', due: el.getAttribute('data-due') || '' }); break;
    case 'edit-task': { var t1 = taskById(id); if(t1) taskModal(t1); break; }
    case 'del-task': deleteTask(id); break;
    case 'quick-task': quickTaskModal(id); break;
    case 'add-project': projectModal(null); break;
    case 'edit-project': { var p1 = projectById(id); if(p1) projectModal(p1); break; }
    case 'del-project': deleteProject(id); break;
    case 'goto-project': UI.taskView = 'tree'; UI.fField = 'all'; UI.fStatus = 'all'; UI.fImp = 'all'; UI.fDue = 'all'; UI.fQuery = ''; navigate('tasks'); break;
    case 'goto-due': UI.taskView = 'tree'; UI.fDue = el.getAttribute('data-due'); UI.fStatus = 'all'; UI.fField = 'all'; UI.fImp = 'all'; UI.fQuery = ''; navigate('tasks'); break;
    case 'toggle-proj': UI.collapsed[id] = !UI.collapsed[id]; renderView(); break;
    case 'set-due': UI.fDue = v; UI.fStatus = 'all'; renderView(); break;
    case 'set-status': UI.fStatus = v; UI.fDue = 'all'; renderView(); break;
    case 'clear-task-filter': UI.fField = 'all'; UI.fStatus = 'all'; UI.fImp = 'all'; UI.fDue = 'all'; UI.fQuery = ''; UI.fSort = 'due'; renderView(); break;
    /* 분야 */
    case 'add-field': fieldModal(null); break;
    case 'edit-field': { var f1 = fieldById(id); if(f1) fieldModal(f1); break; }
    case 'del-field': deleteField(id); break;
    /* 업무 보기 */
    case 'task-view': UI.taskView = v; if(v === 'calendar' && !UI.calCursor) UI.calCursor = todayISO(); renderView(); break;
    case 'cal-mode': UI.calMode = v; UI.calSelectedDay = null; renderView(); break;
    case 'cal-nav': changeCal(v === '1' ? 1 : -1); break;
    case 'cal-today': UI.calCursor = todayISO(); UI.calSelectedDay = todayISO(); renderView(); break;
    case 'cal-day':
      if(el.getAttribute('data-gomonth') && (UI.calMode === 'year' || UI.calMode === 'quarter')){ UI.calCursor = el.getAttribute('data-date'); UI.calMode = 'month'; UI.calSelectedDay = el.getAttribute('data-date'); }
      else { UI.calSelectedDay = el.getAttribute('data-date'); }
      renderView(); break;
    case 'cal-month': UI.calCursor = el.getAttribute('data-ym') + '-01'; UI.calMode = 'month'; UI.calSelectedDay = null; renderView(); break;
    case 'cal-day-close': UI.calSelectedDay = null; renderView(); break;
    case 'gantt-range': UI.ganttRange = v; renderView(); break;
    /* 성과 */
    case 'add-kpi': kpiModal(null); break;
    case 'edit-kpi': { var k1 = kpiById(id); if(k1) kpiModal(k1); break; }
    case 'del-kpi': deleteKpi(id); break;
    case 'kpi-cat': UI.kpiCat = v; renderView(); break;
    case 'kpi-agg': UI.kpiAgg = v; renderView(); break;
    /* 예산 */
    case 'budget-year': UI.budgetYear = parseInt(v, 10); UI.budgetSeries = ''; renderView(); break;
    case 'budget-series': UI.budgetSeries = v; renderView(); break;
    case 'add-budget': budgetModal(null); break;
    case 'edit-budget': { var b1 = budgetById(id); if(b1) budgetModal(b1); break; }
    case 'del-budget': deleteBudget(id); break;
    case 'add-timeline': timelineModal(null); break;
    case 'edit-timeline': { var tl1 = col('budgetTimeline').find(function(x){ return x.id === id; }); if(tl1) timelineModal(tl1); break; }
    /* 자료 */
    case 'doc-type': UI.docType = v; renderView(); break;
    case 'add-doc': docModal(null); break;
    case 'edit-doc': { var d1 = docById(id); if(d1) docModal(d1); break; }
    case 'del-doc': deleteDoc(id); break;
    /* 일정·지시 */
    case 'add-schedule': scheduleModal(null); break;
    case 'edit-schedule': { var s1 = col('schedules').find(function(x){ return x.id === id; }); if(s1) scheduleModal(s1); break; }
    case 'add-directive': directiveModal(null); break;
    case 'edit-directive': { var g1 = col('directives').find(function(x){ return x.id === id; }); if(g1) directiveModal(g1); break; }
    /* AI */
    case 'ai-type': UI.aiType = v; UI.aiError = ''; renderView(); break;
    case 'ai-generate': generateReport(); break;
    case 'ai-copy': aiCopy(); break;
    case 'ai-download': aiDownload(); break;
    case 'ai-save': aiSave(); break;
    case 'ai-load': { var r1 = col('reports').find(function(x){ return x.id === id; }); if(r1){ UI.aiText = r1.content; UI.aiTitle = r1.title; UI.aiEngine = r1.engine || ''; UI.aiError = ''; UI.aiType = r1.type || UI.aiType; renderView(); } break; }
    case 'ai-del': e.stopPropagation(); confirmModal({ title:'보고서 삭제', danger:true, submitLabel:'삭제', message:'저장된 보고서를 삭제할까요?', onConfirm: function(){ tombstone('reports', id); commit(); toast('보고서를 삭제했습니다.', 'ok'); } }); break;
    /* 설정 */
    case 'export-json': exportJson(); break;
    case 'reset-data': resetExampleData(); break;
    case 'export-xlsx': exportXlsx(); break;
    case 'export-csv': exportCsv(); break;
    case 'save-token': saveTokenFromInput(); break;
    case 'test-token': testToken(); break;
    case 'sync-now': syncNow(); break;
    case 'save-groq-key': saveGroqFromInput(); break;
    case 'clear-groq-key': clearGroqKey(); break;
    case 'load-shared-keys': loadSharedFromRemote(); break;
    /* 검색 */
    case 'search-open': e.preventDefault(); openSearchResult(el.getAttribute('data-type'), id); break;
  }
}
function changeCal(dir){
  var cur = parseISO(UI.calCursor) || parseISO(todayISO());
  var y = cur.getFullYear(), m = cur.getMonth();
  if(UI.calMode === 'month'){ UI.calCursor = isoDate(new Date(y, m + dir, 1)); }
  else if(UI.calMode === 'week'){ UI.calCursor = addDaysISO(UI.calCursor, 7 * dir); }
  else if(UI.calMode === 'quarter'){ UI.calCursor = isoDate(new Date(y, m + 3 * dir, 1)); }
  else { UI.calCursor = isoDate(new Date(y + dir, m, 1)); }
  UI.calSelectedDay = null;
  renderView();
}
function wireGlobalEvents(){
  document.addEventListener('click', onDocClick);
  document.addEventListener('change', function(e){
    var t = e.target;
    if(t.id === 'importJsonInput' && t.files && t.files[0]){ handleJsonImport(t.files[0]); t.value = ''; return; }
    if(t.id === 'importExcelInput' && t.files && t.files[0]){ handleExcelImport(t.files[0]); t.value = ''; return; }
    var chg = t.closest('[data-chg]'); if(chg) applyChange(chg);
  });
  var deb = null;
  document.addEventListener('input', function(e){
    var t = e.target;
    if(t.id === 'globalSearch'){ UI.search = t.value; renderSearchPanel(); return; }
    var inp = t.closest('[data-inp]');
    if(inp){
      var key = inp.getAttribute('data-inp');
      clearTimeout(deb);
      deb = setTimeout(function(){
        UI[key] = inp.value;
        var pos = inp.selectionStart;
        renderView();
        var again = document.querySelector('[data-inp="' + key + '"]');
        if(again){ again.focus(); try{ again.setSelectionRange(pos, pos); }catch(e){} }
      }, 220);
    }
  });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape'){
      if($('#modalRoot') && $('#modalRoot').innerHTML){ closeModal(); return; }
      hideSearch(); if(document.body.classList.contains('drawer')) document.body.classList.remove('drawer');
    }
    if(e.key === 'Enter' && e.target && e.target.id === 'globalSearch'){
      var first = $('#searchPanel .sp-item');
      if(first){ e.preventDefault(); openSearchResult(first.getAttribute('data-type'), first.getAttribute('data-id')); }
    }
  });
  var sc = $('#syncChip'); if(sc) sc.addEventListener('click', function(){ navigate('settings'); });
  var sb = $('#sbSync'); if(sb) sb.addEventListener('click', function(){ navigate('settings'); });
  var qa = $('#quickAdd'); if(qa) qa.addEventListener('click', function(){ taskModal(null); });
  var qs = $('#searchClear'); if(qs) qs.addEventListener('click', function(){ var g = $('#globalSearch'); if(g){ g.value = ''; } UI.search = ''; renderSearchPanel(); if(g) g.focus(); });
}

/* =========================================================================
   잠금 화면 & 부팅
   ========================================================================= */
function bootApp(){
  if(BOOTED) return; BOOTED = true;
  loadCfg();
  var had = loadLocal();
  if(!had){ DB = seedDB(); saveLocal(true); markDirty(); }
  UI.calCursor = todayISO();
  UI.budgetYear = currentYear();
  UI.calMode = UI.calMode || 'month';
  wireGlobalEvents();
  fillIcons(document);
  renderAll();
  if(token()){ setSync('busy'); pullOnly(true); } else { setSync('local', '토큰이 없어 이 기기에만 저장됩니다'); }
}
function setupLock(){
  var app = $('#app');
  var form = $('#lockForm'), pw = $('#lockPw'), err = $('#lockErr'), card = $('#lockCard');
  function unlock(){
    try{ sessionStorage.setItem('sdcPlatform.auth.v1', '1'); }catch(e){}
    document.documentElement.classList.remove('locked');
    window.__SDC_LOCKED__ = false;
    if(app) app.setAttribute('aria-hidden', 'false');
    bootApp();
  }
  if(!window.__SDC_LOCKED__){ unlock(); return; }
  if(app) app.setAttribute('aria-hidden', 'true');
  function fail(){
    err.textContent = '비밀번호가 올바르지 않습니다. 다시 입력해 주세요.';
    if(card){ card.classList.remove('is-err'); void card.offsetWidth; card.classList.add('is-err'); }
    pw.value = ''; try{ pw.focus({ preventScroll:true }); }catch(e){ pw.focus(); }
  }
  if(form) form.addEventListener('submit', function(e){
    e.preventDefault();
    if(String(pw.value || '').trim() === '0007'){ err.textContent = ''; unlock(); return; }
    fail();
  });
  if(pw) pw.addEventListener('input', function(){
    var cleaned = String(pw.value || '').replace(/[^0-9]/g, '');
    if(cleaned !== pw.value) pw.value = cleaned;
    if(err && err.textContent){ err.textContent = ''; if(card) card.classList.remove('is-err'); }
  });
  setTimeout(function(){ try{ if(window.matchMedia('(min-width: 721px)').matches) pw.focus({ preventScroll:true }); }catch(e){} }, 120);
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupLock);
else setupLock();
