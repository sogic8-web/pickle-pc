/* =========================================================================
   여행 보드 · core.js
   상태·저장·GitHub 동기화·공통 유틸·기본 데이터
   이 파일에는 사용자의 개인정보가 들어 있지 않습니다.
   ========================================================================= */
'use strict';

var APP = 'pickle.travel-board.v1';
var VERSION = '1.2.7';
var TOKEN_KEY = 'picklePc.token.v1';
var LS_STATE = 'travelBoard.v1.state';
var LS_CFG = 'travelBoard.v1.cfg';
var GH = {
  owner: 'sogic8-web', repo: 'pickle-workspace', branch: 'main',
  statePath: 'travel-board/state.json', keysPath: 'shared/api-keys.json'
};

var CURRENCIES = ['KRW', 'JPY', 'USD', 'EUR', 'CNY', 'TWD', 'THB', 'VND', 'SGD', 'GBP', 'AUD', 'HKD', 'PHP', 'MYR'];
var CUR_SYMBOL = { KRW:'₩', JPY:'¥', USD:'$', EUR:'€', CNY:'¥', TWD:'NT$', THB:'฿', VND:'₫', SGD:'S$', GBP:'£', AUD:'A$', HKD:'HK$', PHP:'₱', MYR:'RM' };
var CUR_NAME = { KRW:'대한민국 원', JPY:'일본 엔', USD:'미국 달러', EUR:'유로', CNY:'중국 위안', TWD:'대만 달러', THB:'태국 바트', VND:'베트남 동', SGD:'싱가포르 달러', GBP:'영국 파운드', AUD:'호주 달러', HKD:'홍콩 달러', PHP:'필리핀 페소', MYR:'말레이시아 링깃' };
/* 참고 환율(1 외화 = ? 원). 언제든 직접 수정할 수 있습니다. */
var RATES = { KRW:1, JPY:9.2, USD:1380, EUR:1500, CNY:190, TWD:43, THB:40, VND:0.055, SGD:1030, GBP:1750, AUD:900, HKD:177, PHP:24, MYR:310 };

var CATS = ['관광', '식당', '카페', '숙소', '이동', '쇼핑', '기타'];
var CAT_ICON = { '관광':'📸', '식당':'🍽️', '카페':'☕', '숙소':'🏨', '이동':'🚕', '쇼핑':'🛍️', '기타':'📍' };
var TRANSPORTS = ['도보', '렌터카', '택시', '버스', '전철·지하철', '기차', '항공', '페리·선박', '자전거', '기타'];
var TRANSPORT_ICON = { '도보':'🚶', '렌터카':'🚗', '택시':'🚕', '버스':'🚌', '전철·지하철':'🚇', '기차':'🚆', '항공':'✈️', '페리·선박':'⛴️', '자전거':'🚲', '기타':'🧭' };
var CHECK_CATS = ['여권·서류', '의류·날씨', '전자·통신', '상비약·세면', '결제·현지'];
var CHECK_CAT_ICON = { '여권·서류':'🛂', '의류·날씨':'🧥', '전자·통신':'🔌', '상비약·세면':'💊', '결제·현지':'💳' };

var COST_PRESETS = [
  { key:'flight',   icon:'✈️', label:'항공권(왕복)',              group:'항공',      hint:'국내선 10~25만 · 국제선 40~150만 원' },
  { key:'roaming',  icon:'📶', label:'로밍 / eSIM / 유심',        group:'통신',      hint:'eSIM 1~5만 · 로밍 3~10만 원' },
  { key:'supplies', icon:'🛍️', label:'준비물품 구매',             group:'준비물',    hint:'여행용품·의류 3~20만 원' },
  { key:'insurance',icon:'🛡️', label:'여행자보험',                group:'보험',      hint:'1~3만 원(1주 기준)' },
  { key:'hotel',    icon:'🏨', label:'숙박비',                    group:'숙박',      hint:'1박당 8~30만 원' },
  { key:'local',    icon:'🚇', label:'현지 교통패스 / 렌터카',     group:'교통·이동', hint:'패스 2~5만 · 렌터카 1일 5~15만 원' },
  { key:'airport',  icon:'🅿️', label:'공항 이동 / 주차',          group:'교통·이동', hint:'리무진·택시·공항 주차' },
  { key:'reserve',  icon:'💰', label:'비상·예비비',               group:'예비비',    hint:'총 예상비의 5~10%' }
];
var COST_GROUPS = ['항공', '숙박', '교통·이동', '식비', '관광', '쇼핑', '통신', '보험', '준비물', '예비비', '기타'];
var GROUP_COLOR = { '항공':'#2563eb', '숙박':'#7c5cff', '교통·이동':'#0ea5e9', '식비':'#f97316', '관광':'#10b981', '쇼핑':'#db2777', '통신':'#06b6d4', '보험':'#64748b', '준비물':'#d97706', '예비비':'#94a3b8', '기타':'#a8b3c2' };

var CHECK_PRESETS = {
  '여권·서류': ['여권 유효기간 6개월 이상 확인', '항공권·탑승권(모바일) 저장', '숙소 예약 확인서', '여행자보험 증권', '비자·입국 서류(필요 시)', '신분증·운전면허증'],
  '의류·날씨': ['날씨에 맞는 옷(일교차 대비 겉옷)', '편한 신발', '속옷·양말 여유분', '수영복·래시가드(해변)', '우산·우비', '모자·선글라스'],
  '전자·통신': ['보조배터리(기내 휴대)', '충전기·케이블', '멀티탭·변환 플러그', 'eSIM·유심 준비/개통', '카메라·메모리카드', '이어폰'],
  '상비약·세면': ['상비약(소화제·진통제·지사제)', '반창고·연고', '칫솔·치약·세면도구', '자외선차단제', '물티슈·손소독제', '마스크'],
  '결제·현지': ['신용카드 2장 이상', '현지 통화 환전', '교통카드·패스 구입', '유심핀·지갑', '번역·지도 앱 오프라인 저장', '여행 일정 캡처']
};

var STYLES = ['힐링·휴양', '맛집 탐방', '가족 여행', '가성비', '액티비티', '문화·역사', '자연·풍경', '쇼핑', '카페 투어', '야경·밤거리'];
var TRANSPORT_MODES = ['렌터카', '대중교통·택시', '도보·혼합'];
var LODGING_STYLES = ['가성비 시내', '리조트·휴양', '자유'];
var DAYTIME_PATTERNS = ['오전 도착 · 오후 출발', '오후 도착 · 오전 출발', '오후 도착 · 저녁 출발', '미정'];
var COMPANION_TYPES = ['성인만', '아이 동반', '부모님 동반', '혼자'];
var BOOKING_STATES = ['미정(추천 필요)', '항공만 예약', '항공·숙소 확정'];

/* ------------------------------ 상태 ------------------------------ */
var ST = { version:1, app:APP, updatedAt:0, activeTripId:null, trips:[], deleted:[] };
var CFG = { engine:'groq', keys:{ groq:'', gemini:'' }, models:{ groq:'', gemini:'' }, token:'', keysUpdatedAt:'' };
var UI = { view:'home', dayFilter:'all', recStyles:[], recBusy:false, recStatus:null, extractBusy:null, extractProgress:null, extractStatus:{}, notice:null, uploads:[], booted:false, autoPhotoOn:true, autoPhoto:null };
var SYNC = { state:'off', msg:'', at:0, tokenSource:'' };
var MODAL = null;
var PUSH_TIMER = null, KEYS_PUSH_TIMER = null;
var THUMB_URLS = {};

/* ------------------------------ 유틸 ------------------------------ */
function $(s, r){ return (r || document).querySelector(s); }
function $$(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]; }); }
function uid(p){ return (p || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function now(){ return Date.now(); }
function pad2(n){ n = String(n); return n.length < 2 ? '0' + n : n; }
function clamp(n, a, b){ n = +n || 0; return Math.min(b, Math.max(a, n)); }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function store(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
function read(k){ try{ var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; }catch(e){ return null; } }
function drop(k){ try{ localStorage.removeItem(k); }catch(e){} }
function NF(n){ try{ return new Intl.NumberFormat('ko-KR').format(Math.round(+n || 0)); }catch(e){ return String(Math.round(+n || 0)); } }
function fmtRate(v){ v = +v || 0; try{ return new Intl.NumberFormat('ko-KR', { maximumFractionDigits:4 }).format(v); }catch(e){ return String(v); } }
function fmtWon(n){ var v = Math.round(+n || 0); return (v < 0 ? '-' : '') + '₩' + NF(Math.abs(v)); }
function fmtWonSigned(n){ var v = Math.round(+n || 0); return (v < 0 ? '-' : '₩') + NF(Math.abs(v)); }
function fmtCur(n, cur){
  cur = cur || 'KRW'; var v = Math.round(+n || 0);
  if(cur === 'KRW') return fmtWon(v);
  return (CUR_SYMBOL[cur] || cur + ' ') + NF(Math.abs(v));
}
function fmtMoneyShort(n){ n = Math.round(+n || 0); var a = Math.abs(n);
  if(a >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
  if(a >= 10000) { var man = n / 10000; return (Math.abs(man) >= 100 ? Math.round(man) : Math.round(man * 10) / 10) + '만'; }
  return NF(n);
}
function fmtWonShort(n){ n = Math.round(+n || 0); if(Math.abs(n) >= 10000) return fmtMoneyShort(n) + '원'; return '₩' + NF(n); }
function fmtSize(b){ b = +b || 0; if(b < 1024) return b + ' B'; if(b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB'; return (b / 1024 / 1024).toFixed(1) + ' MB'; }
function fmtWhen(ms){ if(!ms) return ''; var d = new Date(ms), t = new Date();
  var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  if(d.toDateString() === t.toDateString()) return '오늘 ' + hm;
  if(d.getFullYear() === t.getFullYear()) return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + hm;
  return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate() + ' ' + hm;
}

/* ------------------------------ 날짜 ------------------------------ */
var WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
function parseISO(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); if(!m) return null; return new Date(+m[1], +m[2] - 1, +m[3]); }
function toISO(d){ return d ? d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) : ''; }
function todayISO(){ return toISO(new Date()); }
function addDaysISO(iso, n){ var d = parseISO(iso); if(!d) return ''; d.setDate(d.getDate() + (+n || 0)); return toISO(d); }
function fmtDateFull(iso){ var d = parseISO(iso); if(!d) return ''; return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' (' + WD_KO[d.getDay()] + ')'; }
function fmtDateShort(iso){ var d = parseISO(iso); if(!d) return ''; return (d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' (' + WD_KO[d.getDay()] + ')'; }
function dateOfDay(trip, day){
  var d = parseISO(trip.startDate); if(!d) return '';
  d.setDate(d.getDate() + (clamp(day, 1, 999) - 1)); return toISO(d);
}
function nightsDays(trip){
  var a = parseISO(trip.startDate), b = parseISO(trip.endDate);
  if(a && b && b >= a){ var n = Math.round((b - a) / 86400000); return { nights:n, days:n + 1 }; }
  var maxDay = 1; (trip.items || []).forEach(function(it){ if(+it.day > maxDay) maxDay = +it.day; });
  return { nights:Math.max(0, maxDay - 1), days:maxDay };
}
/* -------- 월·일수 선택(항공권 가성비 날짜 추천) 모드 -------- */
function flexMonthLabel(ym){
  var m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  return m ? (+m[1]) + '년 ' + (+m[2]) + '월' : String(ym || '');
}
function flexMonthList(){
  var out = [], d = new Date(); d.setDate(1);
  for(var i = 0; i < 12; i++){
    var y = d.getFullYear(), m = d.getMonth() + 1;
    out.push({ value: y + '-' + pad2(m), label: y + '년 ' + m + '월' });
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}
function flexMonthOptions(cur){
  var list = flexMonthList();
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(cur || '')) && !list.some(function(o){ return o.value === cur; })){
    list.unshift({ value: cur, label: flexMonthLabel(cur) });
  }
  return list;
}
function flexMonthOf(trip){
  var list = flexMonthList();
  var has = function(v){ return list.some(function(o){ return o.value === v; }); };
  if(trip && trip.flexMonth && has(trip.flexMonth)) return trip.flexMonth;
  if(trip && /^\d{4}-\d{2}/.test(trip.startDate || '')){ var sm = trip.startDate.slice(0, 7); if(has(sm)) return sm; }
  return list[0].value;
}
function flexNightsOf(trip){
  if(trip && trip.flexNights != null && isFinite(+trip.flexNights)) return clamp(Math.round(+trip.flexNights), 0, 30);
  var nd = trip ? nightsDays(trip) : { nights:0 };
  if(nd.nights > 0 && nd.nights <= 30) return nd.nights;
  return 2;
}
function ddayInfo(trip){
  var s = parseISO(trip.startDate), e = parseISO(trip.endDate), t = new Date(); t.setHours(0, 0, 0, 0);
  if(!s) return { label:'일정 미정', sub:'날짜를 입력하세요', cls:'' };
  var d = Math.round((s - t) / 86400000);
  if(d > 0) return { label:'D-' + d, sub:'출발까지', cls:'' };
  if(d === 0) return { label:'D-DAY', sub:'오늘 출발!', cls:'green' };
  if(e && t <= e){ var n = Math.round((t - s) / 86400000) + 1; return { label:'여행 중', sub:n + '일차', cls:'green' }; }
  return { label:'다녀옴', sub:(e ? fmtDateShort(toISO(e)) : '여행 완료'), cls:'' };
}

/* ------------------------------ 정규화 ------------------------------ */
function normMenuRow(m){
  if(!m || typeof m !== 'object') return null;
  var name = String(m.name == null ? '' : m.name).trim();
  if(!name) return null;
  return { id: m.id || uid('mn'), name:name, price: Math.max(0, num(m.price)), qty: Math.max(1, Math.round(num(m.qty) || 1)), note: String(m.note == null ? '' : m.note).trim() };
}
function normPhoto(x){
  if(!x || typeof x !== 'object') return null;
  var id = String(x.id == null ? '' : x.id).trim();
  if(!id) return null;
  return { id: id, name: String(x.name == null ? '사진' : x.name).trim().slice(0, 200) || '사진', addedAt: +x.addedAt || now() };
}
function normItem(x){
  if(!x || typeof x !== 'object') return null;
  var cat = String(x.cat == null ? '' : x.cat).trim();
  if(CATS.indexOf(cat) < 0) cat = '기타';
  var menu = (Array.isArray(x.menu) ? x.menu : []).map(normMenuRow).filter(Boolean);
  var photos = (Array.isArray(x.photos) ? x.photos : []).map(normPhoto).filter(Boolean);
  var title = String(x.title == null ? '' : x.title).trim();
  var place = String(x.place == null ? '' : x.place).trim();
  if(!title && !place) return null;
  return {
    id: x.id || uid('it'),
    day: Math.max(1, Math.round(num(x.day) || 1)),
    time: /^\d{1,2}:\d{2}$/.test(String(x.time || '')) ? String(x.time).padStart(5, '0') : String(x.time == null ? '' : x.time).trim(),
    cat: cat,
    title: title || place,
    place: place,
    placeQuery: String(x.placeQuery == null ? '' : x.placeQuery).trim().slice(0, 120),
    transport: String(x.transport == null ? '' : x.transport).trim(),
    transportNote: String(x.transportNote == null ? '' : x.transportNote).trim(),
    cost: Math.max(0, num(x.cost)),
    cur: CURRENCIES.indexOf(x.cur) >= 0 ? x.cur : '',
    memo: String(x.memo == null ? '' : x.memo).trim(),
    menu: menu,
    photos: photos
  };
}
function normCost(x){
  if(!x || typeof x !== 'object') return null;
  var label = String(x.label == null ? '' : x.label).trim();
  if(!label) return null;
  var group = String(x.group == null ? '' : x.group).trim();
  if(COST_GROUPS.indexOf(group) < 0) group = '기타';
  return {
    id: x.id || uid('cost'),
    key: String(x.key || '').trim(),
    icon: String(x.icon || '💳').slice(0, 4) || '💳',
    label: label,
    group: group,
    hint: String(x.hint == null ? '' : x.hint),
    amount: Math.max(0, num(x.amount)),
    included: x.included !== false,
    status: x.status === '결제완료' ? '결제완료' : '예정',
    memo: String(x.memo == null ? '' : x.memo).trim()
  };
}
function normCheck(x){
  if(!x || typeof x !== 'object') return null;
  var text = String(x.text == null ? '' : x.text).trim();
  if(!text) return null;
  var cat = String(x.cat == null ? '' : x.cat).trim();
  if(CHECK_CATS.indexOf(cat) < 0) cat = '여권·서류';
  return { id: x.id || uid('ck'), cat: cat, text: text, done: x.done === true };
}
function normFile(x){
  if(!x || typeof x !== 'object') return null;
  var name = String(x.name == null ? '' : x.name).trim();
  if(!name) return null;
  return {
    id: x.id || uid('f'), name: name, size: Math.max(0, num(x.size)),
    kind: String(x.kind || 'other'), mime: String(x.mime || ''),
    addedAt: +x.addedAt || now(), textLen: Math.max(0, Math.round(num(x.textLen))),
    status: String(x.status || ''), note: String(x.note || '')
  };
}
function normTrip(x){
  if(!x || typeof x !== 'object') return null;
  var cur = CURRENCIES.indexOf(x.currency) >= 0 ? x.currency : 'KRW';
  var t = {
    id: x.id || uid('trip'),
    name: String(x.name == null ? '' : x.name).trim() || '이름 없는 여행',
    destination: String(x.destination == null ? '' : x.destination).trim(),
    country: String(x.country == null ? '' : x.country).trim(),
    people: clamp(Math.round(num(x.people) || 1), 1, 99),
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(x.startDate || '') ? x.startDate : '',
    endDate: /^\d{4}-\d{2}-\d{2}$/.test(x.endDate || '') ? x.endDate : '',
    dateMode: x.dateMode === 'flex' ? 'flex' : 'fixed',
    flexMonth: /^\d{4}-(0[1-9]|1[0-2])$/.test(String(x.flexMonth || '')) ? String(x.flexMonth) : '',
    flexNights: (x.flexNights !== undefined && x.flexNights !== null && x.flexNights !== '' && isFinite(+x.flexNights)) ? clamp(Math.round(+x.flexNights), 0, 30) : null,
    currency: cur,
    rate: num(x.rate) > 0 ? num(x.rate) : (RATES[cur] || 1),
    style: (Array.isArray(x.style) ? x.style : []).map(function(s){ return String(s || '').trim(); }).filter(Boolean),
    customStyle: String(x.customStyle == null ? '' : x.customStyle).trim(),
    transportMode: String(x.transportMode == null ? '' : x.transportMode).trim(),
    lodgingStyle: String(x.lodgingStyle == null ? '' : x.lodgingStyle).trim(),
    dayTimes: String(x.dayTimes == null ? '' : x.dayTimes).trim(),
    companions: String(x.companions == null ? '' : x.companions).trim(),
    bookingStatus: String(x.bookingStatus == null ? '' : x.bookingStatus).trim(),
    memo: String(x.memo == null ? '' : x.memo).trim(),
    items: (Array.isArray(x.items) ? x.items : []).map(normItem).filter(Boolean),
    costs: (Array.isArray(x.costs) ? x.costs : []).map(normCost).filter(Boolean),
    checklist: (Array.isArray(x.checklist) ? x.checklist : []).map(normCheck).filter(Boolean),
    files: (Array.isArray(x.files) ? x.files : []).map(normFile).filter(Boolean),
    createdAt: +x.createdAt || now(), updatedAt: +x.updatedAt || 0
  };
  return t;
}
function normState(x){
  var out = { version:1, app:APP, updatedAt:0, activeTripId:null, trips:[], deleted:[] };
  if(!x || typeof x !== 'object') return out;
  out.trips = (Array.isArray(x.trips) ? x.trips : []).map(normTrip).filter(Boolean);
  out.deleted = (Array.isArray(x.deleted) ? x.deleted : []).filter(function(d){ return d && d.id; })
    .map(function(d){ return { id: String(d.id), at: +d.at || 0 }; });
  out.activeTripId = x.activeTripId || (out.trips[0] ? out.trips[0].id : null);
  out.updatedAt = +x.updatedAt || 0;
  return out;
}

/* ------------------------------ 여행 기본값 ------------------------------ */
function defaultCosts(){
  return COST_PRESETS.map(function(p){
    return { id: uid('cost'), key:p.key, icon:p.icon, label:p.label, group:p.group, hint:p.hint, amount:0, included:true, status:'예정', memo:'' };
  });
}
function defaultChecklist(){
  var out = [];
  CHECK_CATS.forEach(function(cat){
    (CHECK_PRESETS[cat] || []).forEach(function(text){
      out.push({ id: uid('ck'), cat: cat, text: text, done:false });
    });
  });
  return out;
}
function buildTrip(d){
  d = d || {};
  var cur = CURRENCIES.indexOf(d.currency) >= 0 ? d.currency : 'KRW';
  var t = normTrip({
    id: d.id || uid('trip'),
    name: d.name || '새 여행',
    destination: d.destination || '', country: d.country || '',
    people: d.people || 1, startDate: d.startDate || '', endDate: d.endDate || '',
    dateMode: d.dateMode || 'fixed', flexMonth: d.flexMonth || '', flexNights: (d.flexNights != null ? d.flexNights : null),
    currency: cur, rate: d.rate || RATES[cur] || 1,
    style: d.style || [], customStyle: d.customStyle || '', transportMode: d.transportMode || '', lodgingStyle: d.lodgingStyle || '', dayTimes: d.dayTimes || '', companions: d.companions || '', bookingStatus: d.bookingStatus || '', memo: d.memo || '',
    costs: d.costs || defaultCosts(),
    checklist: d.checklist || defaultChecklist(),
    items: d.items || [], files: d.files || [],
    createdAt: now(), updatedAt: now()
  });
  return t;
}
function getTrip(){
  if(!ST.trips.length) return null;
  var t = ST.trips.filter(function(x){ return x.id === ST.activeTripId; })[0];
  if(!t){ t = ST.trips[0]; ST.activeTripId = t.id; }
  return t;
}
function tripById(id){ return ST.trips.filter(function(t){ return t.id === id; })[0] || null; }

/* ------------------------------ 저장 ------------------------------ */
function statePayload(){
  return { version:1, app:APP, updatedAt: ST.updatedAt || now(), activeTripId: ST.activeTripId, trips: ST.trips, deleted: ST.deleted };
}
function saveLocal(){
  var ok = store(LS_STATE, statePayload());
  if(!ok) toast('이 브라우저 저장 공간이 부족해 저장하지 못했습니다. 자료함의 큰 파일을 정리해 주세요.', 'err');
  return ok;
}
function touch(){
  ST.updatedAt = now();
  var t = getTrip(); if(t) t.updatedAt = ST.updatedAt;
  saveLocal();
  schedulePush();
}
function touchTrip(trip){
  ST.updatedAt = now();
  if(trip) trip.updatedAt = ST.updatedAt;
  saveLocal();
  schedulePush();
}
function saveCfg(){ store(LS_CFG, CFG); }
function loadLocal(){
  var s = read(LS_STATE);
  if(s) ST = normState(s);
}
function loadCfg(skipSave){
  var c = read(LS_CFG);
  if(c && typeof c === 'object'){
    CFG.engine = c.engine === 'gemini' ? 'gemini' : 'groq';
    CFG.keys = { groq: String((c.keys && c.keys.groq) || '').trim(), gemini: String((c.keys && c.keys.gemini) || '').trim() };
    CFG.models = { groq: String((c.models && c.models.groq) || '').trim(), gemini: String((c.models && c.models.gemini) || '').trim() };
    CFG.token = String(c.token || '').trim();
    CFG.keysUpdatedAt = String(c.keysUpdatedAt || '');
    /* 예전 기본 모델 gemini-4-hydrogen은 503·지연이 잦아 비우고 빠른 Flash 기본 모델(gemini-3.8-flash)로 옮깁니다 */
    if(!skipSave && CFG.models.gemini === 'gemini-4-hydrogen'){ CFG.models.gemini = ''; saveCfg(); }
  }
}

/* ------------------------------ GitHub 동기화 ------------------------------ */
function tokenFromPc(){ try{ return String(localStorage.getItem(TOKEN_KEY) || '').trim(); }catch(e){ return ''; } }
function ghToken(){ return String(CFG.token || '').trim() || tokenFromPc(); }
function setSync(state, msg){
  SYNC.state = state; SYNC.msg = msg || '';
  if(state === 'ok') SYNC.at = now();
  renderSyncChip();
}
function renderSyncChip(){
  var chip = $('#syncChip'), lbl = $('#syncLbl');
  if(!chip || !lbl) return;
  chip.className = 'sync-chip ' + (SYNC.state === 'ok' ? 'on' : SYNC.state === 'busy' ? 'busy' : SYNC.state === 'error' ? 'err' : 'off');
  var text = SYNC.state === 'ok' ? (SYNC.at ? '동기화 ' + fmtWhen(SYNC.at).replace('오늘 ', '') : '동기화됨')
           : SYNC.state === 'busy' ? '동기화 중…'
           : SYNC.state === 'error' ? '동기화 실패'
           : SYNC.state === 'local' ? '이 기기에만 저장'
           : '연결 안 됨';
  lbl.textContent = text;
  chip.title = SYNC.msg || ('GitHub 비공개 저장소 동기화 · ' + text);
  if(typeof updateSettingsSyncView === 'function') updateSettingsSyncView();
}
function b64enc(str){ return btoa(unescape(encodeURIComponent(str))); }
function b64dec(b64){
  var s = String(b64 || '').replace(/\s/g, '');
  try{ return decodeURIComponent(escape(atob(s))); }catch(e){ try{ return atob(s); }catch(e2){ return ''; } }
}
function fetchT(url, opts, ms){
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = setTimeout(function(){ if(ctrl) ctrl.abort(); }, ms || 25000);
  var init = Object.assign({}, opts || {});
  if(ctrl) init.signal = ctrl.signal;
  return fetch(url, init).then(function(r){ clearTimeout(timer); return r; }, function(e){ clearTimeout(timer); throw e; });
}
function ghApi(path, opt){
  var tok = ghToken();
  if(!tok) return Promise.reject(new Error('GitHub 토큰이 없습니다. 설정에서 연결해 주세요.'));
  var headers = { Accept:'application/vnd.github+json', Authorization:'Bearer ' + tok };
  var init = Object.assign({}, opt || {});
  init.headers = Object.assign(headers, (opt && opt.headers) || {});
  return fetchT('https://api.github.com' + path, init, 25000);
}
function ghContentPath(p){ return '/repos/' + GH.owner + '/' + GH.repo + '/contents/' + p; }
function ghGetFile(path){
  return ghApi(ghContentPath(path) + '?ref=' + GH.branch + '&t=' + now(), {}, 20000).then(function(res){
    return res.text().then(function(txt){
      if(res.status === 404) return { absent:true, sha:null, text:'', json:null };
      if(!res.ok){
        var msg = ''; try{ msg = JSON.parse(txt).message || ''; }catch(e){}
        var err = new Error('GitHub ' + res.status + (msg ? ' · ' + msg : '')); err.status = res.status; throw err;
      }
      var body = {}; try{ body = JSON.parse(txt); }catch(e){ throw new Error('저장소 응답을 읽지 못했습니다.'); }
      var text = b64dec(body.content || '');
      var json = null; try{ json = JSON.parse(text); }catch(e){}
      return { absent:false, sha: body.sha || null, text: text, json: json };
    });
  });
}
function ghPutFile(path, text, message, sha){
  var payload = { message: message, content: b64enc(text), branch: GH.branch };
  if(sha) payload.sha = sha;
  return ghApi(ghContentPath(path), {
    method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload)
  }, 30000).then(function(res){
    return res.text().then(function(txt){
      if(res.ok) return { ok:true };
      var msg = ''; try{ msg = JSON.parse(txt).message || ''; }catch(e){}
      var err = new Error('GitHub ' + res.status + (msg ? ' · ' + msg : '')); err.status = res.status; throw err;
    });
  });
}
function mergeStates(local, remote){
  var out = normState(local);
  if(!remote) return out;
  var map = {};
  out.trips.forEach(function(t){ map[t.id] = t; });
  (remote.trips || []).forEach(function(rt){
    var lt = map[rt.id];
    if(!lt || (+rt.updatedAt || 0) > (+lt.updatedAt || 0)) map[rt.id] = rt;
  });
  var del = {};
  (out.deleted || []).concat(remote.deleted || []).forEach(function(d){
    if(!d || !d.id) return;
    if(!del[d.id] || del[d.id] < (+d.at || 0)) del[d.id] = +d.at || 0;
  });
  out.trips = Object.keys(map).map(function(k){ return map[k]; })
    .filter(function(t){ return !(del[t.id] && (+t.updatedAt || 0) <= del[t.id]); })
    .sort(function(a, b){ return (+a.createdAt || 0) - (+b.createdAt || 0); });
  out.deleted = Object.keys(del).map(function(id){ return { id:id, at:del[id] }; });
  var r = normState(remote);
  out.updatedAt = Math.max(+out.updatedAt || 0, +r.updatedAt || 0);
  if((+r.updatedAt || 0) >= (+out.updatedAt || 0) && r.activeTripId && out.trips.some(function(t){ return t.id === r.activeTripId; })) out.activeTripId = r.activeTripId;
  if(!out.activeTripId || !out.trips.some(function(t){ return t.id === out.activeTripId; })) out.activeTripId = out.trips[0] ? out.trips[0].id : null;
  return out;
}
function schedulePush(){
  if(!ghToken()){ setSync('local', '토큰이 없어 이 브라우저에만 저장됩니다'); return; }
  clearTimeout(PUSH_TIMER);
  PUSH_TIMER = setTimeout(function(){ pushState(true); }, 1200);
}
function pushState(silent){
  if(!ghToken()){ setSync('local', '토큰이 없어 이 브라우저에만 저장됩니다'); return Promise.resolve(false); }
  if(!silent) setSync('busy', '저장소에 올리는 중…');
  return ghGetFile(GH.statePath).then(function(cur){
    var remote = cur.json ? normState(cur.json) : null;
    var merged = remote ? mergeStates(ST, remote) : normState(statePayload());
    ST = merged; ST.updatedAt = now();
    if(getTrip && ST.trips.length) { /* active 보정 */ }
    var text = JSON.stringify({ version:1, app:APP, updatedAt: ST.updatedAt, activeTripId: ST.activeTripId, trips: ST.trips, deleted: ST.deleted }, null, 1);
    if(text.length > 4.5 * 1024 * 1024) throw new Error('데이터가 너무 커서 동기화하지 못했습니다.');
    return ghPutFile(GH.statePath, text, 'travel-board: 여행 보드 동기화 — ' + ST.trips.length + '개 여행', cur.sha).then(function(){
      saveLocal(); setSync('ok'); if(!silent) toast('비공개 저장소와 동기화했습니다.', 'ok');
      return true;
    });
  }).catch(function(e){
    if(e && e.status === 409){
      return ghGetFile(GH.statePath).then(function(cur2){
        var text = JSON.stringify(statePayload(), null, 1);
        return ghPutFile(GH.statePath, text, 'travel-board: 여행 보드 동기화', cur2.sha).then(function(){ setSync('ok'); return true; });
      });
    }
    setSync('error', e && e.message || '동기화 실패');
    if(!silent) toast(ghErrText(e), 'err');
    return false;
  });
}
function pullState(silent){
  if(!ghToken()){ setSync('local', '토큰이 없어 이 브라우저에만 저장됩니다'); return Promise.resolve(false); }
  if(!silent) setSync('busy', '저장소에서 불러오는 중…');
  return ghGetFile(GH.statePath).then(function(res){
    if(res.absent){ setSync('local', '저장소에 아직 여행 데이터가 없습니다'); return false; }
    if(!res.json) throw new Error('저장소 state.json 형식을 읽지 못했습니다.');
    var remote = normState(res.json);
    var merged = mergeStates(ST, remote);
    var changed = JSON.stringify(normState(statePayload()).trips) !== JSON.stringify(merged.trips) || ST.activeTripId !== merged.activeTripId;
    ST = merged; saveLocal();
    setSync('ok');
    if(changed){ renderAll(); if(!silent) toast('저장소에서 여행 정보를 불러왔습니다.', 'ok'); }
    return changed;
  }).catch(function(e){
    setSync('error', e && e.message || '동기화 실패');
    if(!silent) toast(ghErrText(e), 'err');
    return false;
  });
}
function ghErrText(e){
  if(!e) return '알 수 없는 오류가 발생했습니다.';
  if(e.name === 'AbortError') return 'GitHub 응답이 늦어 연결을 끊었습니다. 잠시 후 다시 시도해 주세요.';
  if(e.status === 401) return 'GitHub 토큰이 올바르지 않거나 만료됐습니다(401). 설정에서 새 토큰을 넣어 주세요.';
  if(e.status === 403) return '토큰 권한이 부족합니다(403). 비공개 저장소 pickle-workspace의 Contents 읽기·쓰기 권한을 확인해 주세요.';
  if(e.status === 404) return '저장소나 파일을 찾을 수 없습니다(404). 토큰에 sogic8-web/pickle-workspace 저장소가 포함됐는지 확인해 주세요.';
  if(e.status === 409) return '저장소 충돌이 있었습니다(409). 잠시 뒤 다시 시도해 주세요.';
  if(!e.status) return 'GitHub에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
  return e.message || 'GitHub 요청에 실패했습니다.';
}
async function bootSync(){
  if(!ghToken()){ setSync('local', '토큰이 없으면 이 브라우저에만 저장됩니다'); return; }
  setSync('busy', '저장소 확인 중…');
  try{
    var res = await ghGetFile(GH.statePath);
    if(res.absent){
      if(ST.trips.length){ ST.updatedAt = now(); await pushState(true); }
      else setSync('ok');
      return;
    }
    var remote = res.json ? normState(res.json) : null;
    if(!remote){ setSync('error', '저장소 파일 형식 오류'); return; }
    var localTs = +ST.updatedAt || 0, remoteTs = +remote.updatedAt || 0;
    var merged = mergeStates(ST, remote);
    ST = merged; saveLocal();
    if(remoteTs > localTs || !ST.trips.length){
      renderAll();
    }
    if(localTs > remoteTs){
      await pushState(true);
    } else {
      setSync('ok');
    }
    /* API 키도 함께 불러오기 */
    if(typeof pullApiKeys === 'function') pullApiKeys(true);
  }catch(e){
    setSync('error', e && e.message || '동기화 실패');
  }
}

/* ------------------------------ 비용 계산 ------------------------------ */
function itemKRW(trip, it){ return Math.round(toKRW(it.cost, it.cur || trip.currency, trip)); }
function toKRW(amount, cur, trip){
  amount = +amount || 0; cur = cur || 'KRW';
  if(cur === 'KRW') return amount;
  if(!trip) return amount * (RATES[cur] || 1);
  if(cur === trip.currency && +trip.rate > 0) return amount * (+trip.rate);
  return amount * (RATES[cur] || 1);
}
function costKRW(c){ return +c.amount || 0; }
function groupOfItem(it){ return (it.cat === '식당' || it.cat === '카페') ? '식비' : (it.cat === '이동' ? '교통·이동' : (COST_GROUPS.indexOf(it.cat) >= 0 ? it.cat : '기타')); }
function tripTotals(trip){
  var essential = 0, schedule = 0, essentialPicked = 0, essentialCount = 0, paid = 0;
  (trip.costs || []).forEach(function(c){
    essentialCount++;
    if(c.included !== false){
      essentialPicked++; essential += costKRW(c);
      if(c.status === '결제완료') paid += costKRW(c);
    }
  });
  (trip.items || []).forEach(function(it){ schedule += itemKRW(trip, it); });
  var total = essential + schedule;
  return {
    essential: essential, schedule: schedule, total: total,
    perPerson: Math.round(total / Math.max(1, trip.people || 1)),
    essentialPicked: essentialPicked, essentialCount: essentialCount,
    paid: paid, unpaid: Math.max(0, essential - paid)
  };
}
function costBreakdown(trip){
  var map = {};
  function add(name, amt){
    amt = Math.round(amt);
    if(amt <= 0) return;
    if(!map[name]) map[name] = 0;
    map[name] += amt;
  }
  (trip.costs || []).forEach(function(c){ if(c.included !== false) add(c.group || '기타', costKRW(c)); });
  (trip.items || []).forEach(function(it){ add(groupOfItem(it), itemKRW(trip, it)); });
  var total = 0; Object.keys(map).forEach(function(k){ total += map[k]; });
  var arr = Object.keys(map).map(function(k){
    return { name:k, amount: map[k], color: GROUP_COLOR[k] || '#a8b3c2', pct: total > 0 ? Math.round(map[k] / total * 1000) / 10 : 0 };
  });
  arr.sort(function(a, b){ return b.amount - a.amount; });
  return { total: total, rows: arr };
}
function scheduleCostByCat(trip){
  var map = {};
  (trip.items || []).forEach(function(it){ var g = groupOfItem(it); var v = itemKRW(trip, it); if(v > 0) map[g] = (map[g] || 0) + v; });
  return COST_GROUPS.map(function(g){ return { name:g, amount: map[g] || 0, color: GROUP_COLOR[g] }; }).filter(function(r){ return r.amount > 0; })
    .sort(function(a, b){ return b.amount - a.amount; });
}
function checkStats(trip){
  var list = trip.checklist || [], done = 0;
  var byCat = {};
  CHECK_CATS.forEach(function(c){ byCat[c] = { total:0, done:0 }; });
  list.forEach(function(c){ if(!byCat[c.cat]) byCat[c.cat] = { total:0, done:0 }; byCat[c.cat].total++; if(c.done){ byCat[c.cat].done++; done++; } });
  return { total: list.length, done: done, pct: list.length ? Math.round(done / list.length * 100) : 0, byCat: byCat };
}
function tripStyleText(trip){
  var s = (trip.style || []).slice();
  if(trip.customStyle) s.push(trip.customStyle);
  return s.join(' · ');
}

/* ------------------------------ 샘플 여행 ------------------------------ */
function sampleTrip(){
  var start = addDaysISO(todayISO(), 30);
  var d1 = start, d2 = addDaysISO(start, 1), d3 = addDaysISO(start, 2);
  function dayOf(iso){ return iso === d1 ? 1 : iso === d2 ? 2 : 3; }
  function mk(iso, time, cat, title, place, transport, transportNote, cost, memo, menu){
    return normItem({ day: dayOf(iso), time: time, cat: cat, title: title, place: place, transport: transport, transportNote: transportNote, cost: cost, cur:'JPY', memo: memo || '', menu: menu || [] });
  }
  var items = [
    mk(d1, '08:00', '이동', '인천공항 출발 · 이시가키로', '인천국제공항 제1여객터미널', '항공', '직항 약 2시간 30분', 0, '탑승 2시간 전 도착 · 온라인 체크인 권장'),
    mk(d1, '12:30', '이동', '공항 → 시내 호텔 이동', '신이시가키 공항(南ぬ島石垣空港)', '버스', '공항 리무진 약 30분', 600, '편도 2인 기준 · 짐 보관 가능'),
    mk(d1, '14:00', '식당', '이시가키 소바 점심', '이시가키 소바 본점', '도보', '터미널에서 도보 5분', 3100, '점심 피크 12~13시 · 14시 이후 여유', [
      { name:'소키소바(세트)', price:1100, qty:2, note:'돼지고기 3매 들어간 대표 메뉴' },
      { name:'징기스칸 덮반', price:900, qty:1, note:'양고기·양파 볶음덮밥' }
    ]),
    mk(d1, '16:00', '관광', '오히라마치 상점가 산책', '오히라마치 상점가(유구루나몰)', '도보', '', 0, '수제 망고 아이스크림·기념품 구경'),
    mk(d1, '18:30', '식당', '석양 보며 저녁', '하우스 레스토랑 (만각교 근처)', '도보', '만각교 도보 3분', 3800, '일몰 시간에 맞춰 18:30 예약', [
      { name:'오키나와 아구 소바', price:1400, qty:1, note:'돼지고기 듬뿍' },
      { name:'고야 참푸루', price:1200, qty:1, note:'쓴맛 적은 편' },
      { name:'오리온 생맥주', price:600, qty:2, note:'' }
    ]),
    mk(d1, '20:00', '카페', '야식 카페 · 별 보기', '카페 무민 (시내)', '도보', '', 1300, '망고 파르페 인기', [
      { name:'망고 파르페', price:900, qty:1, note:'시즌 한정' },
      { name:'아이스 아메리카노', price:400, qty:1, note:'' }
    ]),
    mk(d1, '20:40', '숙소', '호텔 체크인 · 휴식', '이시가키 시내 비즈니스 호텔', '도보', '', 0, '조식 포함 · 3층 온천 이용 가능'),

    mk(d2, '08:30', '카페', '조식 후 카페 한 잔', '호텔 1층 카페', '도보', '', 0, '조식 07:00~09:30 · 오션뷰 창가 자리'),
    mk(d2, '09:30', '관광', '가비라만 전망대', '가비라만 전망대(川平湾)', '렌터카', '시내에서 약 25분 · 주차장 무료', 300, '유리배 산책 예약은 전날까지'),
    mk(d2, '11:00', '관광', '다마토리산 전망대', '다마토리산 전망대', '렌터카', '가비라만에서 15분', 0, '왕복 20분 산책로 · 편한 신발'),
    mk(d2, '12:30', '식당', '이시가키 소고기 점심', '이시가키 규점 (시내)', '렌터카', '다마토리산에서 20분', 5600, '점심 세트 2인', [
      { name:'이시가키 소고기 점심 세트', price:2300, qty:2, note:'소고기 구이 + 된장국 + 밥' },
      { name:'오키나와 소바', price:1000, qty:1, note:'사이드' }
    ]),
    mk(d2, '14:00', '관광', '스키바치 해변 산책', '스키바치 해변', '렌터카', '시내에서 20분', 0, '수온 12월에도 22도 · 수영은 짧게'),
    mk(d2, '16:30', '관광', '유구루섬 선셋 감상', '유구루섬 매화나무 아래', '렌터카', '다리로 연결 · 도보 10분', 0, '일몰 30분 전 도착 추천'),
    mk(d2, '19:30', '식당', '해산물 이자카야 저녁', '시내 해산물 이자카야', '도보', '', 6400, '예약 없이 19시 이전 입장 권장', [
      { name:'오키나와 해산물 모둠', price:2200, qty:1, note:'4종 모둠' },
      { name:'가리비 버터구이', price:1200, qty:1, note:'' },
      { name:'아와모리', price:500, qty:2, note:'오키나와 전통 술' },
      { name:'소바 볶음', price:1000, qty:1, note:'' }
    ]),

    mk(d3, '08:00', '카페', '호텔 조식 · 짐 정리', '호텔 조식당', '도보', '', 0, '체크아웃 11:00 · 짐은 프런트 보관'),
    mk(d3, '10:00', '관광', '시라호사 해변', '시라호사 해변', '렌터카', '시내에서 30분', 0, '하얀 모래사장 · 주차 30분 무료'),
    mk(d3, '12:00', '식당', '마지막 점심', '시라호사 해변 근처 카페 레스토랑', '렌터카', '', 3200, '테라스 자리 추천', [
      { name:'타코라이스', price:1200, qty:2, note:'오키나와 대표 음식' },
      { name:'망고 주스', price:400, qty:2, note:'생과일' }
    ]),
    mk(d3, '14:00', '쇼핑', '기념품 쇼핑', '유구루나몰', '렌터카', '공항 가는 길', 2500, '흑당·스낵·로컬 잡화'),
    mk(d3, '15:30', '이동', '공항으로 이동', '신이시가키 공항', '렌터카', '시내에서 30분 · 렌터카 반납', 0, '반납 30분 여유 · 주유 만땅'),
    mk(d3, '17:00', '이동', '이시가키 → 인천 도착', '신이시가키 공항', '항공', '약 2시간 30분', 0, '귀국 후 공항철도 이용')
  ];
  var costs = [
    { key:'flight', icon:'✈️', label:'항공권(왕복)', group:'항공', hint:'이시가키 직항 2인 기준', amount: 960000, included:true, status:'결제완료', memo:'항공사 앱 예약 · 수하물 20kg 포함' },
    { key:'roaming', icon:'📶', label:'로밍 / eSIM / 유심', group:'통신', hint:'eSIM 4일 5GB', amount: 32000, included:true, status:'예정', memo:'' },
    { key:'supplies', icon:'🛍️', label:'준비물품 구매', group:'준비물', hint:'방수팩·선크림·여행용품', amount: 45000, included:true, status:'예정', memo:'' },
    { key:'insurance', icon:'🛡️', label:'여행자보험', group:'보험', hint:'3일 국내 보험사', amount: 24000, included:true, status:'결제완료', memo:'' },
    { key:'hotel', icon:'🏨', label:'숙박비', group:'숙박', hint:'2박 · 조식 포함', amount: 420000, included:true, status:'결제완료', memo:'무료 취소 마감 D-7' },
    { key:'local', icon:'🚇', label:'현지 교통패스 / 렌터카', group:'교통·이동', hint:'렌터카 2일 + 주유', amount: 135000, included:true, status:'예정', memo:'' },
    { key:'airport', icon:'🅿️', label:'공항 이동 / 주차', group:'교통·이동', hint:'왕복 공항버스·택시', amount: 46000, included:true, status:'예정', memo:'' },
    { key:'reserve', icon:'💰', label:'비상·예비비', group:'예비비', hint:'예상 외 지출 대비', amount: 100000, included:true, status:'예정', memo:'' }
  ];
  var trip = normTrip({
    id: uid('trip'),
    name:'이시가키 힐링 2박 3일', destination:'이시가키', country:'일본', people:2,
    startDate:start, endDate:d3, currency:'JPY', rate:9.2,
    style:['힐링·휴양', '맛집 탐방', '자연·풍경'], customStyle:'', memo:'예시 여행입니다 — 자유롭게 수정하거나 새 여행을 만들어 보세요.',
    items: items, costs: costs, checklist: defaultChecklist(), files:[],
    createdAt: now(), updatedAt: now()
  });
  /* 샘플 준비물 일부는 완료 표시 */
  var doneTexts = ['여권 유효기간 6개월 이상 확인', '항공권·탑승권(모바일) 저장', '숙소 예약 확인서', '여행자보험 증권'];
  trip.checklist.forEach(function(c){ if(doneTexts.indexOf(c.text) >= 0) c.done = true; });
  ['선크림 SPF50+ (강한 자외선)', '방수팩·래시가드', '국제운전면허증(렌터카)', '오프라인 지도·번역 앱 저장'].forEach(function(text){
    trip.checklist.push({ id: uid('ck'), cat: text.indexOf('선크림') >= 0 || text.indexOf('방수팩') >= 0 ? '의류·날씨' : text.indexOf('운전면허') >= 0 ? '여권·서류' : '결제·현지', text: text, done:false });
  });
  return trip;
}
