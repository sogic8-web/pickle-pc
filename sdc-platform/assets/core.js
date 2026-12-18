/* =========================================================================
   SDC 통합 업무관리 플랫폼 — core.js
   공통 상수·유틸·아이콘·모달·마크다운·로컬 저장·비공개 저장소(GitHub) 동기화
   ========================================================================= */
'use strict';

var VERSION = '1.0.0';
var TOKEN_KEY = 'picklePc.token.v1';            /* 다른 피클 PC 앱과 공유하는 GitHub PAT */
var LS_DATA = 'sdcPlatform.v1.data';
var LS_KEYS = 'sdcPlatform.v1.keys';            /* 이 앱의 AI 키 {groq} — GitHub 토큰과 분리 */
var LS_DIRTY = 'sdcPlatform.v1.dirty';
var GH = { owner:'sogic8-web', repo:'pickle-workspace', branch:'main', path:'sdc-platform/state.json', keys:'shared/api-keys.json' };
var SCHEMA = 'pickle.sdc-platform.v1';
var GROQ_DEFAULT = 'openai/gpt-oss-120b';
var GROQ_FALLBACK = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'qwen/qwen3-32b'];

var STATUSES = ['예정', '진행중', '완료', '지연', '보류'];
var IMPORTANCES = ['상', '중', '하'];
var REPEATS = ['없음', '매월', '분기', '매년'];
var KPI_CATS = ['성과관리 시행계획', '정부업무평가', '특정평가', '적극행정', '자체지표'];
var KPI_PERIODS = ['월간', '분기', '연간'];
var DOC_TYPES = ['사업계획서', '보고서', '계약서', '회의록', '법률자문', '성과증빙', '기타'];
var SCHED_KINDS = ['보고', '회의', '행사', '마감'];
var DIR_STATUS = ['대기', '진행중', '완료'];
var TL_STATUS = ['완료', '진행중', '예정'];
var FIELD_COLORS = ['#1E3A8A', '#0E7490', '#15803D', '#B91C1C', '#7C3AED', '#0369A1', '#475569', '#C2410C', '#64748B', '#B45309', '#9D174D', '#0F766E'];
var FIELD_ICONS = ['🎯', '📊', '💰', '🏛️', '🤝', '👥', '🛡️', '📣', '🗂️', '📅', '📁', '💡', '🔎', '⚙️', '🧭', '🚀'];
var AI_TYPES = [
  { id:'brief',  name:'일일·주간·월간 업무보고', desc:'기간별 추진 실적·일정·임박·지연 업무를 자동 취합' },
  { id:'result', name:'주요 추진성과 및 문제점 요약', desc:'분야·사업별 성과, 우수 실적, 이슈·문제점 중심 요약' },
  { id:'delay',  name:'지연업무 및 후속 조치사항 분석', desc:'지연 원인·지연일수·담당별 현황과 후속 조치 제안' },
  { id:'exec',   name:'간부회의 보고자료 초안', desc:'핵심 요약 → 사업 현황 → 예산·성과 → 협조·건의 순' },
  { id:'perf',   name:'성과 및 예산 실적보고서', desc:'성과지표 달성률, 예산 집행·확정 내역, 분석·향후 계획' }
];

/* ------------------------------ 상태 ------------------------------ */
var DB = null;
var UI = {
  view: 'dash',
  taskView: 'tree',            /* tree | calendar | gantt */
  calMode: 'month',            /* year | quarter | month | week */
  calCursor: null,             /* ISO date anchor */
  calSelectedDay: null,
  ganttRange: 'all',
  fField: 'all', fStatus: 'all', fImp: 'all', fDue: 'all', fSort: 'due', fQuery: '',
  collapsed: {},
  kpiCat: 'all', kpiAgg: 'month', kpiQuery: '',
  budgetYear: null, budgetSeries: '', budgetField: 'all',
  docType: 'all', docQuery: '',
  aiType: 'brief', aiBriefPeriod: 'weekly', aiText: '', aiTitle: '', aiEngine: '', aiLoading: false, aiError: '',
  search: '',
  settingsNote: ''
};
var CFG = { groq: '' };
var SYNC = { state: 'local', msg: '', at: 0 };
var BUSY = false, PUSH_TIMER = null, BOOTED = false;

/* ------------------------------ 유틸 ------------------------------ */
function $(s, r){ return (r || document).querySelector(s); }
function $$(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]; }); }
function pad2(n){ return n < 10 ? '0' + n : '' + n; }
function uid(pfx){ return (pfx || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function nowMs(){ return Date.now(); }
function isoDate(x){ return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate()); }
function todayISO(){ var x = new Date(); x.setHours(0, 0, 0, 0); return isoDate(x); }
function parseISO(s){ if(!s) return null; var p = String(s).slice(0, 10).split('-'); if(p.length !== 3) return null; var d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d.getTime()) ? null : d; }
function diffDays(aISO, bISO){ var a = parseISO(aISO), b = parseISO(bISO); if(!a || !b) return null; return Math.round((b - a) / 86400000); }
function addDaysISO(iso, n){ var d = parseISO(iso) || new Date(); d.setDate(d.getDate() + n); return isoDate(d); }
var DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
var DOW_SHORT = ['일', '월', '화', '수', '목', '금', '토'];
function fmtKo(iso){ var d = parseISO(iso); if(!d) return '-'; return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }
function fmtKoShort(iso){ var d = parseISO(iso); if(!d) return '-'; return (d.getMonth() + 1) + '.' + d.getDate(); }
function fmtKoDow(iso){ var d = parseISO(iso); if(!d) return ''; return (d.getMonth() + 1) + '.' + d.getDate() + '(' + DOW_KO[d.getDay()] + ')'; }
function fmtFullDate(iso){ var d = parseISO(iso); if(!d) return ''; return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DOW_KO[d.getDay()] + '요일'; }
function fmtTime(ts){
  if(!ts) return '';
  var d = new Date(ts), t = new Date();
  var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  if(d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate()) return '오늘 ' + hm;
  if(d.getFullYear() === t.getFullYear()) return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + hm;
  return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate();
}
function fmtNum(v){
  var n = Number(v) || 0;
  return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
}
function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function store(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
function read(k){ try{ var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; }catch(e){ return null; } }
function drop(k){ try{ localStorage.removeItem(k); }catch(e){} }
function b64e(str){ return btoa(unescape(encodeURIComponent(String(str)))); }
function b64d(b64){ var s = String(b64 || '').replace(/\s/g, ''); try{ return decodeURIComponent(escape(atob(s))); }catch(e){ try{ return atob(s); }catch(e2){ return ''; } } }
function isHttpUrl(u){ return /^https?:\/\//i.test(String(u || '').trim()); }
function safeUrl(u){ var s = String(u || '').trim(); return isHttpUrl(s) ? s : ''; }

/* ------------------------------ 아이콘 ------------------------------ */
var ICONS = {
  dash:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  layers:'<path d="M12 3.5 20.5 8 12 12.5 3.5 8 12 3.5Z"/><path d="M3.5 12 12 16.5 20.5 12"/><path d="M3.5 16 12 20.5 20.5 16"/>',
  task:'<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m7.5 12.2 3 3 6-6.4"/>',
  target:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  wallet:'<rect x="3" y="5.5" width="18" height="13.5" rx="3"/><path d="M3 10h18"/><path d="M16.5 14.5h1.6"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  spark:'<path d="m12 3 1.9 4.7L18.5 9.6l-4.6 1.9L12 16.2l-1.9-4.7L5.5 9.6l4.6-1.9L12 3Z"/><path d="m18.6 15 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 6.5 3 3"/>',
  trash:'<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7 7.5 20h9L17.5 7"/><path d="M10 11v5M14 11v5"/>',
  copy:'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  download:'<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>',
  upload:'<path d="M12 16V5"/><path d="m7.5 9 4.5-4.5L16.5 9"/><path d="M4.5 19.5h15"/>',
  calendar:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.6"/><path d="M3.5 10h17"/><path d="M8 3v4M16 3v4"/>',
  gantt:'<path d="M4 6h9M7 12h11M10 18h8"/><path d="M4 3.5v17"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15L6 16.5Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  alert:'<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.1" r=".6" fill="currentColor"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  link:'<path d="M10.4 13.6a4 4 0 0 0 5.7 0l2.4-2.4a4 4 0 0 0-5.7-5.7l-1.3 1.3"/><path d="M13.6 10.4a4 4 0 0 0-5.7 0l-2.4 2.4a4 4 0 0 0 5.7 5.7l1.3-1.3"/>',
  external:'<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  menu:'<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  chevL:'<path d="m14.5 6-6 6 6 6"/>',
  chevR:'<path d="m9.5 6 6 6-6 6"/>',
  chevD:'<path d="m6 9.5 6 6 6-6"/>',
  arrowR:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  file:'<path d="M6.5 3.5h7l4.5 4.5v12a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 20V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M13.5 3.5V8H18"/>',
  sliders:'<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>',
  cloud:'<path d="M7.5 18.5h9.6a4 4 0 0 0 .7-7.9A5.6 5.6 0 0 0 7.1 9.4a4.6 4.6 0 0 0 .4 9.1Z"/>',
  shield:'<path d="M12 3.5 19 6v5.5c0 4.3-2.9 7.4-7 9-4.1-1.6-7-4.7-7-9V6l7-2.5Z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  flag:'<path d="M5.5 21V4.5"/><path d="M5.5 5h11l-2.2 3.6L16.5 12h-11"/>',
  info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".7" fill="currentColor"/>',
  history:'<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.6"/><path d="M4 4.5v4.2h4.2"/><path d="M12 8v4.5l3 1.8"/>'
};
function ico(name, size){
  var s = size || 18;
  return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>';
}
function fillIcons(root){
  $$('[data-ic]', root || document).forEach(function(el){
    if(el.getAttribute('data-ic-done') === '1') return;
    el.innerHTML = ico(el.getAttribute('data-ic'), 18);
    el.setAttribute('data-ic-done', '1');
  });
}

/* ------------------------------ 토스트 / 모달 ------------------------------ */
var toastTimer = null;
function toast(msg, type){
  var el = $('#toast'); if(!el) return;
  el.textContent = msg;
  el.className = 'toast show' + (type === 'err' ? ' err' : type === 'ok' ? ' ok' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ el.classList.remove('show'); }, type === 'err' ? 3800 : 2400);
}

var MODAL = { onSubmit: null, onDelete: null, onReady: null };
function openModal(opt){
  var root = $('#modalRoot');
  var foot = '';
  if(opt.foot !== false){
    foot = '<div class="modal-f">' +
      (opt.onDelete ? '<button type="button" class="btn danger sm mf-left" id="modalDeleteBtn">' + ico('trash', 14) + ' 삭제</button>' : '<span class="mf-left">' + (opt.footNote || '') + '</span>') +
      '<button type="button" class="btn" data-modal-close>' + esc(opt.cancelLabel || '취소') + '</button>' +
      '<button type="submit" class="btn primary" id="modalSubmitBtn">' + esc(opt.submitLabel || '저장') + '</button></div>';
  }
  root.innerHTML = '<div class="modal-back" data-modal-back>' +
    '<div class="modal ' + (opt.size || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opt.title) + '">' +
      '<div class="modal-h"><h3>' + esc(opt.title) + '</h3><button type="button" class="icon-btn" data-modal-close aria-label="닫기">' + ico('x', 18) + '</button></div>' +
      '<form id="modalForm" autocomplete="off" novalidate><div class="modal-b">' + (opt.body || '') + '</div>' + foot + '</form>' +
    '</div></div>';
  document.body.style.overflow = 'hidden';
  MODAL.onSubmit = opt.onSubmit || null;
  MODAL.onDelete = opt.onDelete || null;
  var form = $('#modalForm');
  form.addEventListener('submit', function(e){
    e.preventDefault();
    if(MODAL.onSubmit){
      var r = MODAL.onSubmit(form);
      if(r !== false) closeModal();
    }
  });
  var del = $('#modalDeleteBtn');
  if(del) del.addEventListener('click', function(){ if(MODAL.onDelete) MODAL.onDelete(); });
  var first = form.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=range]), select, textarea');
  if(first){ setTimeout(function(){ if(window.innerWidth > 720){ try{ first.focus({ preventScroll:true }); }catch(e){} } }, 60); }
  if(opt.onReady) opt.onReady(form);
}
function closeModal(){
  var root = $('#modalRoot');
  if(root) root.innerHTML = '';
  document.body.style.overflow = '';
  MODAL.onSubmit = null; MODAL.onDelete = null; MODAL.onReady = null;
}
function confirmModal(opt){
  openModal({
    title: opt.title || '확인', size: 'sm',
    body: '<div style="font-size:13.5px;line-height:1.7;padding:2px 0 10px">' + (opt.html || esc(opt.message || '')) + '</div>',
    submitLabel: opt.submitLabel || '확인', cancelLabel: opt.cancelLabel || '취소',
    onSubmit: function(){ if(opt.onConfirm) opt.onConfirm(); return true; }
  });
  var btn = $('#modalSubmitBtn'); if(btn && opt.danger){ btn.classList.remove('primary'); btn.classList.add('danger'); btn.style.background = '#B91C1C'; btn.style.color = '#fff'; }
}
function fv(form, name){ var el = form.querySelector('[name="' + name + '"]'); return el ? String(el.value || '').trim() : ''; }
function fn(form, name){ var v = parseFloat(String(fv(form, name)).replace(/,/g, '')); return isNaN(v) ? 0 : v; }
function fc(form, name){ var el = form.querySelector('[name="' + name + '"]'); return !!(el && el.checked); }

/* ------------------------------ 마크다운 → HTML ------------------------------ */
function mdInline(s){
  var t = esc(s);
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return t;
}
function mdToHtml(md){
  var lines = String(md || '').replace(/\r/g, '').split('\n');
  var out = [], i = 0, listType = null;
  function closeList(){ if(listType){ out.push('</' + listType + '>'); listType = null; } }
  while(i < lines.length){
    var line = lines[i];
    if(/^\s*$/.test(line)){ closeList(); i++; continue; }
    var hm = line.match(/^(#{1,4})\s+(.*)$/);
    if(hm){ closeList(); var lv = Math.min(hm[1].length, 4); out.push('<h' + lv + '>' + mdInline(hm[2]) + '</h' + lv + '>'); i++; continue; }
    if(/^\s*(---|\*\*\*)\s*$/.test(line)){ closeList(); out.push('<hr>'); i++; continue; }
    if(/^\s*>\s?/.test(line)){ closeList(); out.push('<blockquote>' + mdInline(line.replace(/^\s*>\s?/, '')) + '</blockquote>'); i++; continue; }
    if(/^\s*\|.*\|\s*$/.test(line)){
      closeList();
      var rows = [];
      while(i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])){ rows.push(lines[i]); i++; }
      var html = '<table>';
      rows.forEach(function(r, ri){
        var cells = r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function(c){ return c.trim(); });
        if(ri === 1 && cells.every(function(c){ return /^:?-{2,}:?$/.test(c); })) return;
        var tag = ri === 0 ? 'th' : 'td';
        html += '<tr>' + cells.map(function(c){ return '<' + tag + '>' + mdInline(c) + '</' + tag + '>'; }).join('') + '</tr>';
      });
      html += '</table>';
      out.push(html);
      continue;
    }
    var lm = line.match(/^(\s*)[-*•]\s+(.*)$/);
    if(lm){ if(listType !== 'ul'){ closeList(); out.push('<ul>'); listType = 'ul'; } out.push('<li>' + mdInline(lm[2]) + '</li>'); i++; continue; }
    var om = line.match(/^(\s*)\d+[.)]\s+(.*)$/);
    if(om){ if(listType !== 'ol'){ closeList(); out.push('<ol>'); listType = 'ol'; } out.push('<li>' + mdInline(om[2]) + '</li>'); i++; continue; }
    closeList();
    out.push('<p>' + mdInline(line) + '</p>');
    i++;
  }
  closeList();
  return out.join('\n');
}

/* ------------------------------ SVG 차트 헬퍼 ------------------------------ */
function svgDonut(segs, size){
  var s = size || 168, r = 60, c = 2 * Math.PI * r, cx = s / 2, cy = s / 2;
  var total = segs.reduce(function(a, b){ return a + b.value; }, 0) || 1;
  var off = 0, html = '<svg viewBox="0 0 ' + s + ' ' + s + '" role="img" aria-label="분포 차트">';
  html += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#EEF2F7" stroke-width="22"/>';
  segs.forEach(function(sg){
    if(!sg.value) return;
    var len = c * sg.value / total;
    html += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + esc(sg.color) + '" stroke-width="22" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" stroke-linecap="butt"/>';
    off += len;
  });
  html += '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#0F172A">' + total + '</text>';
  html += '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B">전체 항목</text>';
  html += '</svg>';
  return html;
}
function svgColumns(items, opt){
  /* items: [{label, value, color, sub}] — 세로 막대 + 눈금 */
  opt = opt || {};
  var w = opt.width || 720, h = opt.height || 220, padL = 44, padR = 10, padT = 16, padB = 34;
  var max = Math.max.apply(null, items.map(function(x){ return x.value; }).concat([opt.minMax || 1]));
  var niceMax = niceCeil(max);
  var plotW = w - padL - padR, plotH = h - padT - padB;
  var n = items.length || 1, step = plotW / n, bw = Math.min(opt.barMax || 34, step * 0.58);
  var html = '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(opt.aria || '막대 차트') + '">';
  for(var g = 0; g <= 4; g++){
    var gy = padT + plotH - plotH * g / 4, gv = niceMax * g / 4;
    html += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="#E8EDF5" stroke-width="1"/>';
    html += '<text x="' + (padL - 6) + '" y="' + (gy + 3.5) + '" text-anchor="end" font-size="10" fill="#94A3B8">' + fmtShortNum(gv) + (opt.unit || '') + '</text>';
  }
  items.forEach(function(it, i){
    var bh = niceMax ? (it.value / niceMax) * plotH : 0;
    var x = padL + step * i + (step - bw) / 2, y = padT + plotH - bh;
    html += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(bh, 1).toFixed(1) + '" rx="4" fill="' + esc(it.color || '#1E3A8A') + '"><title>' + esc(it.label + ' · ' + fmtNum(it.value) + (opt.unit || '')) + '</title></rect>';
    if(opt.showValue && it.value){
      html += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">' + fmtShortNum(it.value) + (opt.valueSuffix || '') + '</text>';
    }
    html += '<text x="' + (padL + step * i + step / 2).toFixed(1) + '" y="' + (h - 12) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B">' + esc(it.label) + '</text>';
    if(it.sub) html += '<text x="' + (padL + step * i + step / 2).toFixed(1) + '" y="' + (h - 1) + '" text-anchor="middle" font-size="9" fill="#94A3B8">' + esc(it.sub) + '</text>';
  });
  html += '</svg>';
  return html;
}
function niceCeil(v){
  if(!v || v <= 0) return 1;
  var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
  var n = v / p;
  var m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * p;
}
function fmtShortNum(v){
  var n = Number(v) || 0;
  if(Math.abs(n) >= 10000) return (n / 10000).toFixed(n % 10000 === 0 ? 0 : 1) + '만';
  if(Math.abs(n) >= 1000) return n.toLocaleString('ko-KR', { maximumFractionDigits: 0 });
  return n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
}

/* ------------------------------ 데이터 파생 ------------------------------ */
function col(name){ return (DB && Array.isArray(DB[name])) ? DB[name] : []; }
function fieldById(id){ return col('fields').find(function(f){ return f.id === id; }) || null; }
function fieldColor(id){ var f = fieldById(id); return f ? f.color : '#94A3B8'; }
function fieldName(id){ var f = fieldById(id); return f ? f.name : '미분류'; }
function fieldIcon(id){ var f = fieldById(id); return f ? (f.icon || '📁') : '📁'; }
function fieldChip(id){
  var f = fieldById(id);
  if(!f) return '<span class="fchip"><span class="fdot" style="background:#94A3B8"></span>미분류</span>';
  return '<span class="fchip"><span class="emoji">' + esc(f.icon || '📁') + '</span>' + esc(f.name) + '</span>';
}
function fieldDot(id){ return '<span class="fdot" style="background:' + esc(fieldColor(id)) + '"></span>'; }
function projectById(id){ return col('projects').find(function(p){ return p.id === id; }) || null; }
function taskById(id){ return col('tasks').find(function(t){ return t.id === id; }) || null; }
function kpiById(id){ return col('kpis').find(function(k){ return k.id === id; }) || null; }
function budgetById(id){ return col('budgets').find(function(b){ return b.id === id; }) || null; }
function docById(id){ return col('docs').find(function(d){ return d.id === id; }) || null; }
function projectName(id){ var p = projectById(id); return p ? p.name : ''; }
function taskTitle(id){ var t = taskById(id); return t ? t.title : ''; }
function sortedFields(){ return col('fields').slice().sort(function(a, b){ return (a.order || 99) - (b.order || 99); }); }
function tasksOfProject(pid){ return col('tasks').filter(function(t){ return t.projectId === pid; }); }
function projectProgress(pid){
  var ts = tasksOfProject(pid);
  if(!ts.length) return 0;
  return Math.round(ts.reduce(function(a, t){ return a + (Number(t.progress) || 0); }, 0) / ts.length);
}
function projectStatus(pid){
  var p = projectById(pid); if(!p) return '예정';
  var ts = tasksOfProject(pid);
  var pr = projectProgress(pid);
  if(ts.length && pr >= 100) return '완료';
  if(ts.some(function(t){ return isOverdue(t); }) || (p.end && diffDays(todayISO(), p.end) < 0 && pr < 100)) return '지연';
  if(ts.some(function(t){ return (Number(t.progress) || 0) > 0 || isSoon(t) || (t.start && t.start <= todayISO() && isOpen(t)); })) return '진행중';
  if(p.start && diffDays(todayISO(), p.start) > 0) return '예정';
  return '진행중';
}
function dueInfo(t){
  if(!t) return { kind:'ok' };
  if(t.status === '완료') return { kind:'done' };
  if(t.status === '보류') return { kind:'hold' };
  var dd = diffDays(todayISO(), t.due);
  if(dd === null) return { kind:'ok' };
  if(dd < 0) return { kind:'over', days: -dd, d: dd };
  if(dd <= 7) return { kind:'soon', d: dd, days: dd };
  return { kind:'ok', d: dd, days: dd };
}
function isOverdue(t){ return dueInfo(t).kind === 'over'; }
function isSoon(t){ return dueInfo(t).kind === 'soon'; }
function isOpen(t){ return t.status !== '완료' && t.status !== '보류'; }
function statusBadge(t){
  var di = dueInfo(t);
  if(di.kind === 'done') return '<span class="badge teal dot">완료</span>';
  if(di.kind === 'hold') return '<span class="badge amber dot">보류</span>';
  if(di.kind === 'over') return '<span class="badge over">지연 D+' + di.days + '</span>';
  if(di.kind === 'soon') return '<span class="badge due">D-' + di.d + '</span>';
  if(t.status === '지연') return '<span class="badge red dot">지연</span>';
  if(t.status === '예정') return '<span class="badge gray dot">예정</span>';
  return '<span class="badge blue dot">진행중</span>';
}
function dueBadge(t){
  var di = dueInfo(t);
  if(di.kind === 'done') return '';
  if(di.kind === 'over') return '<span class="badge over">D+' + di.days + '</span>';
  if(di.kind === 'soon') return '<span class="badge due">D-' + di.d + '</span>';
  if(di.d != null) return '<span class="badge gray">D-' + di.d + '</span>';
  return '';
}
function impBadge(imp){
  var cls = imp === '상' ? 'red' : imp === '중' ? 'amber' : 'gray';
  return '<span class="badge ' + cls + '">' + esc(imp || '중') + '</span>';
}
function statusBadgePlain(st){
  var cls = st === '완료' ? 'teal' : st === '진행중' ? 'blue' : st === '지연' ? 'red' : st === '보류' ? 'amber' : 'gray';
  return '<span class="badge ' + cls + ' dot">' + esc(st) + '</span>';
}
function pbar(pct, cls){
  var p = clamp(Number(pct) || 0, 0, 100);
  return '<div class="pbar ' + (cls || '') + '"><i style="width:' + p + '%"></i></div>';
}
function pbarRow(pct, cls){
  var p = Math.round(Number(pct) || 0);
  var c = cls || (p >= 100 ? 'green' : p >= 60 ? '' : p >= 30 ? 'amber' : 'red');
  return '<div class="pb-row">' + pbar(p, c) + '<span class="pb-num">' + p + '%</span></div>';
}
function kpiRate(k){ var tg = Number(k.target) || 0; return tg ? Math.round((Number(k.actual) || 0) / tg * 1000) / 10 : 0; }
function rateClass(r){ return r >= 100 ? 'ok' : r >= 80 ? 'warn' : 'low'; }

/* 통계 집계 */
function stats(){
  var ts = col('tasks');
  var open = ts.filter(isOpen);
  var over = ts.filter(isOverdue);
  var soon = ts.filter(isSoon);
  var done = ts.filter(function(t){ return t.status === '완료'; });
  var avgProgress = ts.length ? Math.round(ts.reduce(function(a, t){ return a + (Number(t.progress) || 0); }, 0) / ts.length) : 0;
  var ks = col('kpis');
  var rates = ks.map(kpiRate);
  var avgRate = rates.length ? Math.round(rates.reduce(function(a, b){ return a + b; }, 0) / rates.length * 10) / 10 : 0;
  var achieved = rates.filter(function(r){ return r >= 100; }).length;
  var y = currentYear();
  var bs = col('budgets').filter(function(b){ return +b.year === y; });
  var bConf = bs.reduce(function(a, b){ return a + (+b.confirmed || 0); }, 0);
  var bSpent = bs.reduce(function(a, b){ return a + (+b.spent || 0); }, 0);
  var bAlloc = bs.reduce(function(a, b){ return a + (+b.allocated || 0); }, 0);
  var bPlan = bs.reduce(function(a, b){ return a + (+b.plan || 0); }, 0);
  var bRate = bConf ? Math.round(bSpent / bConf * 1000) / 10 : 0;
  return { total: ts.length, done: done.length, open: open.length, over: over, soon: soon, avgProgress: avgProgress,
    kpiCount: ks.length, avgRate: avgRate, achieved: achieved, kpiUnder: rates.length - achieved,
    budgetYear: y, bConf: bConf, bSpent: bSpent, bAlloc: bAlloc, bLeft: bConf - bSpent, bRate: bRate };
}
function currentYear(){ var p = DB && DB.profile && +DB.profile.year; return p ? p - 1 : new Date().getFullYear(); }
function nextYear(){ var p = DB && DB.profile && +DB.profile.year; return p ? p : new Date().getFullYear() + 1; }

/* ------------------------------ 저장 / 시드 ------------------------------ */
function seedDB(){
  var s = (window.SDCSeed && window.SDCSeed.build) ? window.SDCSeed.build() : { version:1, app:SCHEMA, fields:[], projects:[], tasks:[], kpis:[], budgets:[], budgetTimeline:[], docs:[], schedules:[], directives:[], reports:[], deleted:{} };
  return normDB(s);
}
function normArr(a){ return Array.isArray(a) ? a : []; }
function normDB(x){
  var d = x && typeof x === 'object' ? x : {};
  var out = {
    version: 1, app: SCHEMA,
    updatedAt: +d.updatedAt || nowMs(),
    profile: d.profile && typeof d.profile === 'object' ? d.profile : { org:'국가데이터처', dept:'국가데이터기획협력과 · 통계데이터센터(SDC)', owner:'윤기준 총괄사무관', year:2027 },
    fields: normArr(d.fields).map(function(f, i){ return Object.assign({ updatedAt: nowMs() - i }, f); }),
    projects: normArr(d.projects).map(function(p){ p.milestones = normArr(p.milestones); return p; }),
    tasks: normArr(d.tasks), kpis: normArr(d.kpis), budgets: normArr(d.budgets),
    budgetTimeline: normArr(d.budgetTimeline), docs: normArr(d.docs),
    schedules: normArr(d.schedules), directives: normArr(d.directives),
    reports: normArr(d.reports).slice(0, 40),
    deleted: d.deleted && typeof d.deleted === 'object' ? d.deleted : {}
  };
  if(!out.profile.year) out.profile.year = 2027;
  out.tasks.forEach(function(t){ if(t.repeat == null) t.repeat = '없음'; if(t.issues == null) t.issues = ''; if(t.plan == null) t.plan = ''; });
  out.budgets.forEach(function(b){ if(!b.monthly) b.monthly = {}; if(!b.plan) b.plan = {}; });
  return out;
}
function saveLocal(silent){
  var ok = store(LS_DATA, DB);
  if(!ok && !silent) toast('브라우저 저장 공간이 부족해 저장하지 못했습니다.', 'err');
  return ok;
}
function loadLocal(){
  var d = read(LS_DATA);
  if(d && Array.isArray(d.tasks)){ DB = normDB(d); return true; }
  return false;
}
function markDirty(){ store(LS_DIRTY, { at: nowMs() }); }

/* 데이터 변경 후 공통 저장·재렌더 */
function commit(opt){
  opt = opt || {};
  DB.updatedAt = nowMs();
  saveLocal(true);
  markDirty();
  schedulePush();
  updateSyncUI();
  renderSidebarState();
  if(opt.render !== false) renderView();
}
function tombstone(collName, id){
  if(!DB.deleted) DB.deleted = {};
  if(!Array.isArray(DB.deleted[collName])) DB.deleted[collName] = [];
  DB.deleted[collName].push({ id: id, at: nowMs() });
  var arr = DB[collName];
  if(Array.isArray(arr)) DB[collName] = arr.filter(function(x){ return x.id !== id; });
}
function resetAllData(){
  var keepReports = [];
  DB = seedDB();
  saveLocal(true);
  markDirty();
  schedulePush();
  UI.collapsed = {}; UI.calSelectedDay = null;
  toast('초기 예시 데이터로 되돌렸습니다.', 'ok');
  renderAll();
}
function resetExampleData(){
  confirmModal({
    title:'초기 예시 데이터로 되돌리기', danger:true, submitLabel:'되돌리기',
    html:'입력·수정한 모든 업무·성과·예산·자료가 지워지고 <b>초기 예시 데이터(2027년 SDC 기준)</b>로 되돌아갑니다.<br><span class="muted">비공개 저장소에 연결되어 있으면 되돌린 내용이 동기화됩니다. 먼저 JSON 백업을 받아 두는 것을 권장합니다.</span>',
    onConfirm: function(){ resetAllData(); }
  });
}

/* ------------------------------ GitHub 비공개 저장소 동기화 ------------------------------ */
function token(){
  try{ return String(localStorage.getItem(TOKEN_KEY) || '').trim(); }catch(e){ return ''; }
}
function setToken(t){ try{ if(t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); }catch(e){} }
function maskKey(k){
  k = String(k || ''); if(!k) return '';
  if(k.length <= 10) return k.slice(0, 2) + '••••';
  return k.slice(0, 6) + '••••••' + k.slice(-4);
}
async function ghJson(path, opt){
  var tok = token();
  var headers = { Accept:'application/vnd.github+json' };
  if(tok) headers.Authorization = 'Bearer ' + tok;
  var init = Object.assign({}, opt || {});
  init.headers = Object.assign({}, headers, (opt && opt.headers) || {});
  var res = await fetch('https://api.github.com' + path, init);
  if(res.status === 404) return { __404:true, status:404 };
  var j = null;
  try{ j = await res.json(); }catch(e){}
  if(!res.ok){
    var e = new Error('GitHub ' + res.status + (j && j.message ? ' · ' + j.message : ''));
    e.status = res.status;
    throw e;
  }
  return j;
}
function errText(e){
  if(!e) return '알 수 없는 오류';
  if(e.status === 401) return '토큰이 만료되었거나 권한이 없습니다 (401)';
  if(e.status === 403) return '이 저장소에 쓸 권한이 없습니다 (403)';
  if(e.status === 404) return '비공개 저장소를 찾을 수 없습니다 (404) — 토큰 권한을 확인해 주세요';
  if(e.status === 409) return '저장소 파일이 방금 바뀌었습니다 (409) — 다시 시도해 주세요';
  return e.message || String(e);
}
var COLLS = ['fields', 'projects', 'tasks', 'kpis', 'budgets', 'budgetTimeline', 'docs', 'schedules', 'directives', 'reports'];
async function remoteState(){
  var j = await ghJson('/repos/' + GH.owner + '/' + GH.repo + '/contents/' + GH.path + '?ref=' + GH.branch + '&t=' + nowMs());
  if(j.__404) return { sha:null, state:null, absent:true };
  var txt = b64d(j.content || '');
  var st = null;
  try{ st = JSON.parse(txt); }catch(e){ throw new Error('저장소 파일을 읽지 못했습니다 (형식 오류)'); }
  return { sha:j.sha || null, state: normDB(st) };
}
function mergeDB(local, remote){
  var out = JSON.parse(JSON.stringify(normDB(local)));
  if(!remote) return out;
  remote = normDB(remote);
  var del = {};
  COLLS.forEach(function(cn){
    var map = {};
    (out.deleted && out.deleted[cn] || []).concat(remote.deleted && remote.deleted[cn] || []).forEach(function(d){
      if(!d || !d.id) return;
      del[cn + ':' + d.id] = Math.max(del[cn + ':' + d.id] || 0, +d.at || 0);
    });
    (out[cn] || []).forEach(function(it){ if(it && it.id) map[it.id] = it; });
    (remote[cn] || []).forEach(function(r){
      if(!r || !r.id) return;
      var l = map[r.id];
      if(!l || (+r.updatedAt || 0) > (+l.updatedAt || 0)) map[r.id] = r;
    });
    out[cn] = Object.keys(map).map(function(k){ return map[k]; }).filter(function(it){
      var at = del[cn + ':' + it.id];
      return !(at && (+it.updatedAt || 0) <= at);
    });
    out.deleted = out.deleted || {};
    out.deleted[cn] = Object.keys(del).filter(function(k){ return k.indexOf(cn + ':') === 0; }).map(function(k){ return { id: k.slice(cn.length + 1), at: del[k] }; });
  });
  if((+remote.updatedAt || 0) > (+local.updatedAt || 0)) out.profile = Object.assign({}, out.profile, remote.profile);
  if(remote.reports && out.reports){ out.reports = out.reports.sort(function(a, b){ return (+b.createdAt || 0) - (+a.createdAt || 0); }).slice(0, 40); }
  out.updatedAt = Math.max(+local.updatedAt || 0, +remote.updatedAt || 0);
  return out;
}
async function pushState(){
  if(!token()) throw new Error('토큰이 없습니다');
  var body = JSON.stringify(DB);
  if(body.length > 4 * 1024 * 1024) throw new Error('데이터가 너무 커서 동기화하지 못했습니다');
  var cur = await remoteState();
  var payload = {
    message: 'chore(sdc-platform): SDC 업무관리 동기화 — 업무 ' + col('tasks').length + '건 · 지표 ' + col('kpis').length + '건 · 예산 ' + col('budgets').length + '건',
    content: b64e(JSON.stringify(DB, null, 1)),
    branch: GH.branch
  };
  if(cur.sha) payload.sha = cur.sha;
  var path = '/repos/' + GH.owner + '/' + GH.repo + '/contents/' + GH.path;
  try{
    return await ghJson(path, { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
  }catch(e){
    if(e.status === 409){
      var again = await remoteState();
      if(again.sha) payload.sha = again.sha; else delete payload.sha;
      return await ghJson(path, { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
    }
    throw e;
  }
}
function setSync(state, msg){
  SYNC.state = state; SYNC.msg = msg || '';
  if(state === 'ok') SYNC.at = nowMs();
  updateSyncUI();
}
function updateSyncUI(){
  var text = SYNC.state === 'ok' ? (SYNC.at ? '동기화 ' + fmtTime(SYNC.at) : '동기화됨')
    : SYNC.state === 'busy' ? '동기화 중…'
    : SYNC.state === 'error' ? '동기화 실패'
    : SYNC.state === 'local' ? '이 기기에만 저장'
    : '연결 안 됨';
  var cls = SYNC.state === 'ok' ? ' on' : SYNC.state === 'busy' ? ' busy' : SYNC.state === 'error' ? ' err' : '';
  [['#syncChip', '#syncChipTxt'], ['#sbSync', '#sbSyncTxt']].forEach(function(pair){
    var el = $(pair[0]), tx = $(pair[1]);
    if(el) el.className = (el.id === 'syncChip' ? 'sync-chip' : 'sb-sync') + cls;
    if(tx) tx.textContent = text;
    if(el) el.title = SYNC.msg || text;
  });
}
function schedulePush(){
  if(!token()){ setSync('local', '토큰이 없어 이 기기에만 저장됩니다'); return; }
  clearTimeout(PUSH_TIMER);
  PUSH_TIMER = setTimeout(function(){ pushOnly(true); }, 1200);
}
async function pullOnly(silent){
  if(!token()){ if(!silent) toast('설정에서 GitHub 토큰을 먼저 연결해 주세요.', 'err'); setSync('local'); return false; }
  setSync('busy');
  try{
    var r = await remoteState();
    if(r.state){ DB = mergeDB(DB, r.state); saveLocal(true); }
    setSync('ok');
    renderAll();
    if(!silent) toast(r.state ? '비공개 저장소의 업무관리 데이터를 불러왔습니다.' : '저장소에 아직 파일이 없습니다. 변경하면 자동으로 만들어집니다.', 'ok');
    return true;
  }catch(e){
    setSync('error', errText(e));
    updateSyncUI();
    if(!silent) toast('불러오기 실패: ' + errText(e), 'err');
    return false;
  }
}
async function pushOnly(silent){
  if(!token()){ setSync('local'); return false; }
  if(BUSY) return false;
  BUSY = true;
  setSync('busy');
  try{
    await pushState();
    drop(LS_DIRTY);
    setSync('ok');
    if(!silent) toast('비공개 저장소(pickle-workspace/sdc-platform/state.json)에 저장했습니다.', 'ok');
    return true;
  }catch(e){
    setSync('error', errText(e));
    if(!silent) toast('저장 실패: ' + errText(e), 'err');
    return false;
  }finally{ BUSY = false; updateSyncUI(); }
}
async function syncNow(){
  if(!token()){ toast('설정에서 GitHub 토큰(ghp_…)을 먼저 연결해 주세요.', 'err'); return; }
  setSync('busy');
  try{
    var r = await remoteState();
    if(r.state){ DB = mergeDB(DB, r.state); saveLocal(true); }
    await pushState();
    drop(LS_DIRTY);
    setSync('ok');
    renderAll();
    toast('비공개 저장소와 동기화했습니다.', 'ok');
  }catch(e){
    setSync('error', errText(e));
    toast('동기화 실패: ' + errText(e), 'err');
  }
}

/* ------------------------------ AI 키 (Groq) ------------------------------ */
function loadCfg(){ var c = read(LS_KEYS); CFG = { groq: String((c && c.groq) || '').trim() }; }
function saveCfg(){ store(LS_KEYS, CFG); }
var REMOTE_KEYS = null, REMOTE_KEYS_AT = '', REMOTE_KEYS_SHA = '';
async function readKeysFile(){
  if(!token()) throw new Error('토큰 없음');
  var j = await ghJson('/repos/' + GH.owner + '/' + GH.repo + '/contents/' + GH.keys + '?ref=' + GH.branch + '&t=' + nowMs());
  if(j.__404) return { file:null, sha:null };
  if(!j.content) return { file:null, sha:j.sha || null };
  var file = null;
  try{ file = JSON.parse(b64d(j.content)); }catch(e){ throw new Error('키 파일을 읽지 못했습니다'); }
  return { file: file && typeof file === 'object' ? file : {}, sha: j.sha || null };
}
function decodeKeysFile(file){
  var enc = String((file && file.encoded) || '').toLowerCase() === 'base64';
  var out = { updatedAt: String((file && file.updatedAt) || ''), keys:{} };
  var k = (file && file.keys) || {};
  Object.keys(k).forEach(function(name){ var v = String(k[name] || '').trim(); out.keys[name] = v ? (enc ? b64d(v) : v) : ''; });
  return out;
}
async function loadSharedKeys(force){
  if(!token()) throw new Error('GitHub 토큰이 연결되어 있지 않습니다');
  if(REMOTE_KEYS && !force) return REMOTE_KEYS;
  var r = await readKeysFile();
  if(!r.file) throw new Error('공용 키 파일이 없습니다');
  REMOTE_KEYS = decodeKeysFile(r.file); REMOTE_KEYS_AT = REMOTE_KEYS.updatedAt; REMOTE_KEYS_SHA = r.sha || '';
  return REMOTE_KEYS;
}
/* 공용 키 파일은 항상 최신 파일을 읽어 groq 키만 바꿔 끼우고 다른 앱의 키는 그대로 둔다(병합 저장) */
async function pushSharedGroq(groqKey){
  if(!token() || !groqKey) return { pushed:false, noToken: true };
  var cur = await readKeysFile();
  var file = JSON.parse(JSON.stringify(cur.file || {}));
  var keys = Object.assign({}, (file && file.keys) || {});
  var enc = String(file.encoded || '').toLowerCase() === 'base64';
  if(!enc){
    Object.keys(keys).forEach(function(k){ var v = String(keys[k] || '').trim(); if(v) keys[k] = b64e(v); });
  }
  var stored = b64e(groqKey);
  var changed = false;
  if(keys.groq !== stored){ keys.groq = stored; changed = true; }
  if(!changed && cur.file && cur.file.keys) return { pushed:false, unchanged:true, updatedAt: String(file.updatedAt || '') };
  file.version = file.version || 1;
  file.encoded = 'base64';
  file.updatedAt = new Date().toISOString();
  file.keys = keys;
  var payload = { message: 'chore(shared): Groq API 키 병합 저장 (sdc-platform)', content: b64e(JSON.stringify(file, null, 1)), branch: GH.branch };
  if(cur.sha) payload.sha = cur.sha;
  var path = '/repos/' + GH.owner + '/' + GH.repo + '/contents/' + GH.keys;
  try{
    await ghJson(path, { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
  }catch(e){
    if(e.status === 409){
      var again = await readKeysFile();
      if(again.sha) payload.sha = again.sha; else delete payload.sha;
      await ghJson(path, { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
    }else throw e;
  }
  REMOTE_KEYS = null;
  return { pushed:true, updatedAt: file.updatedAt };
}
async function resolveGroqKey(){
  var k = String((CFG && CFG.groq) || '').trim();
  if(k) return k;
  try{
    var remote = await loadSharedKeys(false);
    if(remote && remote.keys && remote.keys.groq){ CFG.groq = remote.keys.groq; saveCfg(); return CFG.groq; }
  }catch(e){}
  return '';
}
