/* =========================================================================
   명함첩 (business-cards) · core.js
   상태 저장 · 검색(초성) · vCard/CSV · GitHub 비공개 저장소 동기화 · 공용 API 키 병합
   · 공개 저장소에는 개인정보를 두지 않는다. 실제 데이터는 기기 localStorage 와
     sogic8-web/pickle-workspace/business-cards/ 에만 저장한다.
   ========================================================================= */
'use strict';

var LS = {
  state: 'businessCards.state.v1',
  cfg: 'businessCards.cfg.v1',
  imgPrefix: 'businessCards.img.v1:',
  imgQueue: 'businessCards.imgQueue.v1',
  token: 'picklePc.token.v1'          /* 피클 PC·런처와 공유하는 GitHub 토큰 키 */
};

var GH = {
  owner: 'sogic8-web',
  repo: 'pickle-workspace',
  branch: 'main',
  statePath: 'business-cards/state.json',
  keysPath: 'shared/api-keys.json',
  dir: 'business-cards/'
};

var BUILTIN_GROUPS = [
  { id: 'work', name: '업무', builtin: true },
  { id: 'event', name: '학회·행사', builtin: true },
  { id: 'friends', name: '지인', builtin: true },
  { id: 'etc', name: '기타', builtin: true }
];

/* ------------------------------ 공용 도우미 ------------------------------ */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
}
function uid(prefix) {
  return (prefix || 'c') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function digitsOnly(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function nowIso() { return new Date().toISOString(); }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }

/* ------------------------------ 상태 ------------------------------ */
var STATE = null;
var CFG = null;
var IMG_QUEUE = [];
var SHARED_KEYS_META = null;   /* shared/api-keys.json 원본(최근 읽은 값) */

function defaultState() {
  return {
    schema: 'business-cards/state', version: 1, app: 'business-cards',
    updatedAt: 0, seq: 1,
    groups: BUILTIN_GROUPS.map(function (g) { return clone(g); }),
    cards: [],
    myCard: null,
    ui: { sort: 'recent' }
  };
}
function defaultCfg() {
  return { keys: { gemini: '', groq: '' }, keysUpdatedAt: '', autoSync: true, models: { gemini: '', groq: '' } };
}
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 300); }

function sanitizeCard(c) {
  if (!c || typeof c !== 'object') return null;
  var id = str(c.id, 60) || uid('c');
  return {
    id: id,
    name: str(c.name, 60), company: str(c.company, 120), dept: str(c.dept, 80), title: str(c.title, 60),
    mobile: str(c.mobile, 40), tel: str(c.tel, 40), fax: str(c.fax, 40),
    email: str(c.email, 120), website: str(c.website, 200), address: str(c.address, 240),
    memo: str(c.memo, 1000), groupId: str(c.groupId, 40) || 'etc',
    metDate: str(c.metDate, 20), metPlace: str(c.metPlace, 120),
    front: str(c.front, 120), back: str(c.back, 120),
    createdAt: Number(c.createdAt) || Date.now(), updatedAt: Number(c.updatedAt) || Date.now()
  };
}
/* 내 명함(본인) — 목록 cards 와 별도로 STATE.myCard 한 건만 보관 */
var MYCARD_ID = 'mycard';
function sanitizeMyCard(c) {
  if (!c || typeof c !== 'object') return null;
  var m = {
    name: str(c.name, 60), company: str(c.company, 120), dept: str(c.dept, 80), title: str(c.title, 60),
    mobile: str(c.mobile, 40), tel: str(c.tel, 40), fax: str(c.fax, 40),
    email: str(c.email, 120), website: str(c.website, 200), address: str(c.address, 240),
    memo: str(c.memo, 1000),
    front: str(c.front, 120), back: str(c.back, 120),
    updatedAt: Number(c.updatedAt) || Date.now()
  };
  var hasAny = ['name', 'company', 'dept', 'title', 'mobile', 'tel', 'fax', 'email', 'website', 'address', 'memo', 'front', 'back']
    .some(function (k) { return !!m[k]; });
  return hasAny ? m : null;
}
function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.schema && String(raw.schema).indexOf('business-cards') !== 0) return null;
  var s = defaultState();
  s.updatedAt = Number(raw.updatedAt) || 0;
  s.seq = Number(raw.seq) || 1;
  var groups = [], seen = {};
  BUILTIN_GROUPS.forEach(function (g) {
    var found = (Array.isArray(raw.groups) ? raw.groups : []).filter(function (x) { return x && x.id === g.id; })[0];
    var name = found && found.name ? str(found.name, 24) : g.name;
    groups.push({ id: g.id, name: name || g.name, builtin: true });
    seen[g.id] = 1;
  });
  (Array.isArray(raw.groups) ? raw.groups : []).forEach(function (g) {
    if (!g || !g.id || seen[g.id] || g.builtin) return;
    var id = str(g.id, 40), name = str(g.name, 24);
    if (!name) return;
    seen[id] = 1;
    groups.push({ id: id, name: name, builtin: false });
  });
  s.groups = groups;
  var cards = [];
  (Array.isArray(raw.cards) ? raw.cards : []).forEach(function (c) {
    var sc = sanitizeCard(c);
    if (sc) {
      if (!seen[sc.groupId]) sc.groupId = 'etc';
      cards.push(sc);
    }
  });
  s.cards = cards;
  s.myCard = sanitizeMyCard(raw.myCard);
  if (raw.ui && typeof raw.ui === 'object') {
    s.ui.sort = ['recent', 'name', 'company'].indexOf(raw.ui.sort) >= 0 ? raw.ui.sort : 'recent';
  }
  return s;
}
function loadState() {
  var raw = null;
  try { raw = JSON.parse(lsGet(LS.state) || 'null'); } catch (e) { raw = null; }
  STATE = sanitizeState(raw) || defaultState();
  return STATE;
}
function saveState(touch) {
  if (touch !== false) STATE.updatedAt = Date.now();
  lsSet(LS.state, JSON.stringify(STATE));
}
function loadCfg() {
  var raw = null;
  try { raw = JSON.parse(lsGet(LS.cfg) || 'null'); } catch (e) { raw = null; }
  CFG = Object.assign(defaultCfg(), (raw && typeof raw === 'object') ? raw : {});
  CFG.keys = Object.assign({ gemini: '', groq: '' }, CFG.keys || {});
  CFG.models = Object.assign({ gemini: '', groq: '' }, CFG.models || {});
  if (typeof CFG.autoSync !== 'boolean') CFG.autoSync = true;
  return CFG;
}
function saveCfg() { lsSet(LS.cfg, JSON.stringify(CFG)); }
function keyOf(name) { return String((CFG && CFG.keys && CFG.keys[name]) || '').trim(); }

/* ------------------------------ 이미지 저장소 (기기) ------------------------------ */
function imgGet(path) {
  if (!path) return '';
  var v = lsGet(LS.imgPrefix + path);
  return v || '';
}
function imgPut(path, dataUrl) {
  if (!path || !dataUrl) return false;
  if (lsSet(LS.imgPrefix + path, dataUrl)) return true;
  /* 기기 저장 공간이 부족하면: 이미 비공개 저장소에 올라가 대기열에 없는 오래된 캐시부터 비워 자리를 만든다(원격에서 다시 받을 수 있음). */
  if (hasToken()) {
    var queued = {};
    IMG_QUEUE.forEach(function (p) { queued[LS.imgPrefix + p] = 1; });
    var keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(LS.imgPrefix) === 0 && k !== LS.imgPrefix + path && !queued[k]) keys.push(k);
      }
    } catch (e) { keys = []; }
    for (var j = 0; j < keys.length; j++) {
      lsDel(keys[j]);
      if (lsSet(LS.imgPrefix + path, dataUrl)) return true;
    }
  }
  if (typeof toast === 'function') toast('기기 저장 공간이 부족해 사진을 저장하지 못했습니다', true);
  return false;
}
function imgDel(path) { if (path) lsDel(LS.imgPrefix + path); }
function queueLoad() {
  var raw = null;
  try { raw = JSON.parse(lsGet(LS.imgQueue) || '[]'); } catch (e) { raw = []; }
  IMG_QUEUE = Array.isArray(raw) ? raw.filter(function (x) { return typeof x === 'string' && x; }) : [];
  return IMG_QUEUE;
}
function queueSave() { lsSet(LS.imgQueue, JSON.stringify(IMG_QUEUE)); }
function queueAdd(path) {
  if (!path) return;
  if (IMG_QUEUE.indexOf(path) < 0) { IMG_QUEUE.push(path); queueSave(); }
}

/* ------------------------------ 그룹 도우미 ------------------------------ */
function groupById(id) {
  return STATE.groups.filter(function (g) { return g.id === id; })[0] || null;
}
function groupName(id) {
  var g = groupById(id);
  return g ? g.name : '기타';
}
function groupCount(id) {
  if (!id) return STATE.cards.length;
  return STATE.cards.filter(function (c) { return c.groupId === id; }).length;
}

/* ------------------------------ 초성 검색 ------------------------------ */
var CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function choseong(str) {
  var out = '';
  String(str || '').split('').forEach(function (ch) {
    var code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) out += CHOSEONG[Math.floor((code - 0xAC00) / 588)];
    else if (ch >= 'ㄱ' && ch <= 'ㅎ') out += ch;
  });
  return out;
}
function isJamoQuery(q) { return /^[\u3131-\u314E\s]+$/.test(q); }

function cardHaystack(c) {
  return [c.name, c.company, c.dept, c.title, c.mobile, c.tel, c.fax, c.email, c.website, c.address, c.memo, c.metPlace, groupName(c.groupId)]
    .join(' ').toLowerCase();
}
function cardDigits(c) {
  return [c.mobile, c.tel, c.fax].map(digitsOnly).join(' ');
}
function matchQuery(c, rawQ) {
  var q = String(rawQ || '').trim().toLowerCase();
  if (!q) return true;
  var tokens = q.split(/\s+/).filter(Boolean);
  var hay = cardHaystack(c);
  var jamo = isJamoQuery(q);
  var nameCho = choseong(c.name);
  var compCho = choseong(c.company);
  var digits = cardDigits(c);
  return tokens.every(function (t) {
    if (isJamoQuery(t)) {
      return nameCho.indexOf(t) >= 0 || compCho.indexOf(t) >= 0 || choseong(c.dept).indexOf(t) >= 0;
    }
    if (/\d/.test(t) && digitsOnly(t).length >= 2) {
      if (digits.indexOf(digitsOnly(t)) >= 0) return true;
    }
    if (hay.indexOf(t) >= 0) return true;
    if (nameCho.indexOf(t) >= 0 || compCho.indexOf(t) >= 0) return true;
    return false;
  });
}
function visibleCards(opts) {
  var q = (opts && opts.q != null) ? opts.q : '';
  var group = (opts && opts.group) || 'all';
  var sort = (opts && opts.sort) || 'recent';
  var list = STATE.cards.filter(function (c) {
    if (group !== 'all' && c.groupId !== group) return false;
    return matchQuery(c, q);
  });
  var cmp;
  if (sort === 'name') {
    cmp = function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ko') || String(a.company || '').localeCompare(String(b.company || ''), 'ko'); };
  } else if (sort === 'company') {
    cmp = function (a, b) { return String(a.company || '').localeCompare(String(b.company || ''), 'ko') || String(a.name || '').localeCompare(String(b.name || ''), 'ko'); };
  } else {
    cmp = function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); };
  }
  return list.sort(cmp);
}

/* ------------------------------ 중복 검사 ------------------------------ */
function findDuplicates(fields, excludeId) {
  var out = [];
  var m = digitsOnly(fields.mobile), t = digitsOnly(fields.tel), f = digitsOnly(fields.fax);
  var em = String(fields.email || '').trim().toLowerCase();
  STATE.cards.forEach(function (c) {
    if (excludeId && c.id === excludeId) return;
    var reasons = [];
    var cm = digitsOnly(c.mobile), ct = digitsOnly(c.tel), cf = digitsOnly(c.fax);
    if (m && (m === cm || m === ct || m === cf)) reasons.push('전화번호');
    if (t && (t === cm || t === ct || t === cf)) reasons.push('전화번호');
    if (f && (f === cm || f === ct || f === cf)) reasons.push('팩스');
    if (em && em === String(c.email || '').trim().toLowerCase()) reasons.push('이메일');
    if (reasons.length) out.push({ card: c, reasons: reasons.filter(function (v, i, a) { return a.indexOf(v) === i; }) });
  });
  return out;
}

/* ------------------------------ 카드 정리 ------------------------------ */
function nextGroupId(list) {
  var used = {};
  (list || STATE.groups).forEach(function (g) { used[g.id] = 1; });
  if (!used.etc) return 'etc';
  return 'etc';
}
function normalizeGroupId(id) {
  if (id && groupById(id)) return id;
  return 'etc';
}

/* ------------------------------ vCard 3.0 / CSV ------------------------------ */
function vEsc(s) {
  return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}
function vCardOf(c) {
  var lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  var name = c.name || '';
  lines.push('N:' + vEsc(name) + ';;;;');
  lines.push('FN:' + vEsc(name || c.company || ''));
  if (c.company || c.dept) lines.push('ORG:' + vEsc(c.company || '') + (c.dept ? ';' + vEsc(c.dept) : ''));
  if (c.title) lines.push('TITLE:' + vEsc(c.title));
  if (c.mobile) lines.push('TEL;TYPE=CELL:' + vEsc(c.mobile));
  if (c.tel) lines.push('TEL;TYPE=WORK:' + vEsc(c.tel));
  if (c.fax) lines.push('TEL;TYPE=FAX:' + vEsc(c.fax));
  if (c.email) lines.push('EMAIL;TYPE=INTERNET:' + vEsc(c.email));
  if (c.website) lines.push('URL:' + vEsc(c.website));
  if (c.address) lines.push('ADR;TYPE=WORK:;;' + vEsc(c.address) + ';;;;');
  var noteParts = [];
  if (c.metDate) noteParts.push('만난 날짜: ' + c.metDate);
  if (c.metPlace) noteParts.push('만난 장소: ' + c.metPlace);
  if (c.memo) noteParts.push(c.memo);
  if (c.groupId) noteParts.push('그룹: ' + groupName(c.groupId));
  if (noteParts.length) lines.push('NOTE:' + vEsc(noteParts.join('\n')));
  lines.push('REV:' + new Date(c.updatedAt || Date.now()).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'));
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
function utf8ByteLen(str) {
  try { return new TextEncoder().encode(String(str || '')).length; }
  catch (e) { return unescape(encodeURIComponent(String(str || ''))).length; }
}
/* 내 명함 QR용 vCard — 길면 memo·팩스·웹사이트를 빼고, 더 길면 주소도 빼서 스캔 안정성 확보 */
function myCardQrText() {
  var c = STATE && STATE.myCard;
  if (!c) return '';
  var full = vCardOf(c);
  if (utf8ByteLen(full) <= 500) return full;
  var core = {
    name: c.name, company: c.company, dept: c.dept, title: c.title,
    mobile: c.mobile, tel: c.tel, email: c.email, address: c.address, updatedAt: c.updatedAt
  };
  var compact = vCardOf(core);
  if (utf8ByteLen(compact) <= 700) return compact;
  core.address = '';
  return vCardOf(core);
}
function myCardSummaryText(c) {
  c = c || (STATE && STATE.myCard);
  if (!c) return '';
  var out = [];
  var who = [c.name, c.title].filter(Boolean).join(' ');
  if (who) out.push(who);
  var org = [c.dept, c.company].filter(Boolean).join(' · ');
  if (org) out.push(org);
  if (c.mobile) out.push('휴대폰: ' + c.mobile);
  if (c.tel) out.push('유선전화: ' + c.tel);
  if (c.fax) out.push('팩스: ' + c.fax);
  if (c.email) out.push('이메일: ' + c.email);
  if (c.website) out.push('웹사이트: ' + c.website);
  if (c.address) out.push('주소: ' + c.address);
  if (c.memo) out.push('메모: ' + c.memo);
  return out.join('\n');
}
function myCardVcfFileName(c) {
  c = c || (STATE && STATE.myCard) || {};
  var base = ('내명함_' + (c.name || '연락처')).replace(/[\\/:*?"<>|]/g, '_').trim();
  return base + '.vcf';
}
function allVCard(list) {
  var arr = list && list.length ? list : STATE.cards;
  return arr.map(vCardOf).join('\r\n');
}
function csvCell(v) {
  var s = String(v == null ? '' : v);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function csvOf(list) {
  var arr = list && list.length ? list : STATE.cards;
  var head = ['이름', '회사', '부서', '직책', '휴대폰', '유선전화', '팩스', '이메일', '웹사이트', '주소', '그룹', '만난날짜', '만난장소', '메모', '등록일'];
  var rows = [head.map(csvCell).join(',')];
  arr.forEach(function (c) {
    rows.push([
      c.name, c.company, c.dept, c.title, c.mobile, c.tel, c.fax, c.email, c.website, c.address,
      groupName(c.groupId), c.metDate, c.metPlace, c.memo,
      c.createdAt ? new Date(c.createdAt).toISOString().slice(0, 10) : ''
    ].map(csvCell).join(','));
  });
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
function dateStamp(d) {
  d = d || new Date();
  return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
}
function downloadFile(filename, content, mime) {
  var blob = (content instanceof Blob) ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { try { a.remove(); } catch (e) { } URL.revokeObjectURL(url); }, 1500);
}

/* ------------------------------ GitHub 토큰 · API ------------------------------ */
function syncToken() { return String(lsGet(LS.token) || '').trim(); }
function hasToken() { return !!syncToken(); }
function b64enc(str) {
  var bytes = new TextEncoder().encode(String(str));
  var bin = '';
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function b64dec(b64) {
  var bin = atob(String(b64 || '').replace(/\s/g, ''));
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function ghErrText(status, json) {
  if (!status) return '인터넷 연결을 확인해 주세요';
  if (status === 401) return '토큰이 올바르지 않거나 만료되었습니다 (401)';
  if (status === 403) return /rate limit/i.test((json && json.message) || '') ? 'GitHub 조회 한도에 걸렸습니다 · 잠시 뒤 다시 시도해 주세요' : '토큰 권한이 부족합니다 (pickle-workspace Contents 읽기/쓰기 필요)';
  if (status === 404) return '저장소나 파일을 찾을 수 없습니다 (pickle-workspace · Contents 권한 확인)';
  if (status === 409 || status === 422) return '다른 기기가 먼저 저장했습니다 · 다시 동기화해 주세요';
  return 'GitHub 응답 오류 (HTTP ' + status + ')';
}
function ghFetch(method, path, body) {
  var url = 'https://api.github.com/repos/' + GH.owner + '/' + GH.repo + '/' + path;
  var headers = { Accept: 'application/vnd.github+json' };
  var tok = syncToken();
  if (tok) headers.Authorization = 'Bearer ' + tok;
  var opt = { method: method, headers: headers, cache: 'no-store' };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  return fetch(url, opt).then(function (res) {
    return res.json().catch(function () { return null; }).then(function (json) {
      return { status: res.status, ok: res.ok, json: json };
    });
  }, function () { return { status: 0, ok: false, json: null }; });
}
function ghGetContents(path) {
  return ghFetch('GET', 'contents/' + path + '?ref=' + GH.branch + '&t=' + Date.now());
}
function ghPutContents(path, contentB64, message) {
  return ghGetContents(path).then(function (cur) {
    var body = { message: message, content: contentB64, branch: GH.branch };
    if (cur && cur.status === 200 && cur.json && cur.json.sha) body.sha = cur.json.sha;
    return ghFetch('PUT', 'contents/' + path, body);
  });
}
function ghDeleteContents(path, message) {
  return ghGetContents(path).then(function (cur) {
    if (!cur || cur.status !== 200 || !cur.json || !cur.json.sha) return { status: 404, ok: false };
    return ghFetch('DELETE', 'contents/' + path, { message: message, sha: cur.json.sha, branch: GH.branch });
  });
}

/* 원격 이미지 불러와 기기 캐시에 두기 */
var IMG_FETCHING = {};
function remoteImageUrl(path) {
  return 'https://api.github.com/repos/' + GH.owner + '/' + GH.repo + '/contents/' + GH.dir + path + '?ref=' + GH.branch;
}
function blobToDataUrl(blob) {
  return new Promise(function (resolve, reject) {
    var fr = new FileReader();
    fr.onload = function () { resolve(String(fr.result || '')); };
    fr.onerror = function () { reject(new Error('read')); };
    fr.readAsDataURL(blob);
  });
}
function ensureImage(path) {
  if (!path) return Promise.resolve('');
  var local = imgGet(path);
  if (local) return Promise.resolve(local);
  if (!hasToken()) return Promise.resolve('');
  if (IMG_FETCHING[path]) return IMG_FETCHING[path];
  IMG_FETCHING[path] = fetch(remoteImageUrl(path), {
    headers: { Accept: 'application/vnd.github.raw+json', Authorization: 'Bearer ' + syncToken() },
    cache: 'no-store'
  }).then(function (res) {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.blob();
  }).then(blobToDataUrl).then(function (dataUrl) {
    delete IMG_FETCHING[path];
    if (dataUrl) imgPut(path, dataUrl);
    return dataUrl;
  }).catch(function () { delete IMG_FETCHING[path]; return ''; });
  return IMG_FETCHING[path];
}

/* ------------------------------ 동기화 상태 ------------------------------ */
var SYNC = { busy: false, timer: null, status: 'local', error: '', lastSyncAt: 0, sha: '' };
var SYNC_META_KEY = 'businessCards.syncMeta.v1';
function loadSyncMeta() {
  try {
    var m = JSON.parse(lsGet(SYNC_META_KEY) || '{}') || {};
    SYNC.lastSyncAt = Number(m.lastSyncAt) || 0;
    SYNC.sha = String(m.sha || '');
  } catch (e) { }
}
function saveSyncMeta() {
  lsSet(SYNC_META_KEY, JSON.stringify({ lastSyncAt: SYNC.lastSyncAt, sha: SYNC.sha }));
}

function imagePathFor(id, side) {
  return 'images/' + id + (side === 'back' ? '_back' : '') + '.jpg';
}
function dataUrlToB64(dataUrl) {
  var s = String(dataUrl || '');
  var i = s.indexOf(',');
  return i >= 0 ? s.slice(i + 1) : s;
}

/* 대기 중인 이미지 업로드 */
function uploadImageQueue() {
  if (!hasToken()) return Promise.resolve({ ok: false, uploaded: 0 });
  var paths = IMG_QUEUE.slice();
  if (!paths.length) return Promise.resolve({ ok: true, uploaded: 0 });
  var uploaded = 0;
  var chain = Promise.resolve();
  paths.forEach(function (path) {
    chain = chain.then(function () {
      var dataUrl = imgGet(path);
      if (!dataUrl) { IMG_QUEUE = IMG_QUEUE.filter(function (p) { return p !== path; }); queueSave(); return; }
      return ghPutContents(GH.dir + path, dataUrlToB64(dataUrl), 'business-cards: 명함 이미지 ' + path.split('/').pop())
        .then(function (res) {
          if (res.status === 200 || res.status === 201) {
            IMG_QUEUE = IMG_QUEUE.filter(function (p) { return p !== path; });
            queueSave(); uploaded++;
          }
        }).catch(function () { });
    });
  });
  return chain.then(function () { return { ok: IMG_QUEUE.length === 0, uploaded: uploaded }; });
}

function statePayload() {
  return {
    schema: 'business-cards/state', version: 1, app: 'business-cards',
    updatedAt: STATE.updatedAt || Date.now(), savedAt: nowIso(), seq: STATE.seq || 1,
    groups: STATE.groups, cards: STATE.cards, myCard: STATE.myCard || null, ui: STATE.ui
  };
}

function pushState(manual) {
  if (!hasToken()) return Promise.resolve({ ok: false, error: '토큰 없음' });
  if (SYNC.busy) return Promise.resolve({ ok: false, error: 'busy' });
  SYNC.busy = true; if (typeof updateSyncUI === 'function') updateSyncUI();
  return uploadImageQueue().then(function () {
    return ghPutContents(GH.statePath, b64enc(JSON.stringify(statePayload(), null, 1)), 'business-cards: 명함첩 동기화 (' + (STATE.cards.length) + '장)');
  }).then(function (res) {
    SYNC.busy = false;
    if (res.status === 200 || res.status === 201) {
      SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now();
      if (res.json && res.json.content && res.json.content.sha) SYNC.sha = res.json.content.sha;
      saveSyncMeta();
      if (typeof updateSyncUI === 'function') updateSyncUI();
      if (manual && typeof toast === 'function') toast('명함첩을 비공개 저장소에 저장했습니다');
      return { ok: true };
    }
    if (res.status === 409 || res.status === 422) {
      SYNC.busy = false; SYNC.status = 'pending';
      if (typeof updateSyncUI === 'function') updateSyncUI();
      return pullState(manual).then(function () { return pushState(manual); });
    }
    SYNC.busy = false; SYNC.status = 'error'; SYNC.error = ghErrText(res.status, res.json);
    if (typeof updateSyncUI === 'function') updateSyncUI();
    if (manual && typeof toast === 'function') toast('저장 실패 — ' + SYNC.error, true);
    return { ok: false, error: SYNC.error };
  });
}

function applyRemoteState(remote, manual) {
  STATE = remote;
  saveState(false);
  if (typeof onRemoteApplied === 'function') onRemoteApplied(manual);
}
function pullState(manual) {
  if (!hasToken()) return Promise.resolve({ ok: false, error: '토큰 없음' });
  if (SYNC.busy) return Promise.resolve({ ok: false, error: 'busy' });
  SYNC.busy = true; if (typeof updateSyncUI === 'function') updateSyncUI();
  return ghGetContents(GH.statePath).then(function (res) {
    if (res.status === 200 && res.json && res.json.content) {
      if (res.json.sha) { SYNC.sha = res.json.sha; }
      var data = null;
      try { data = JSON.parse(b64dec(res.json.content)); } catch (e) { data = null; }
      var remote = sanitizeState(data);
      if (!remote) {
        SYNC.busy = false; SYNC.status = 'error'; SYNC.error = '원격 파일 형식이 올바르지 않습니다';
        if (typeof updateSyncUI === 'function') updateSyncUI();
        if (manual && typeof toast === 'function') toast('불러오기 실패 — ' + SYNC.error, true);
        return { ok: false, error: SYNC.error };
      }
      if (remote.updatedAt > (STATE.updatedAt || 0)) {
        SYNC.busy = false; SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now();
        saveSyncMeta();
        applyRemoteState(remote, manual);
        if (typeof updateSyncUI === 'function') updateSyncUI();
        if (manual && typeof toast === 'function') toast('비공개 저장소에서 명함 ' + remote.cards.length + '장을 불러왔습니다');
        return { ok: true, applied: true };
      }
      SYNC.busy = false; SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now(); saveSyncMeta();
      if ((STATE.updatedAt || 0) > remote.updatedAt) { return pushState(manual); }
      if (typeof updateSyncUI === 'function') updateSyncUI();
      if (manual && typeof toast === 'function') toast('이미 최신 상태입니다');
      return { ok: true, applied: false };
    }
    if (res.status === 404) {
      SYNC.busy = false; SYNC.sha = '';
      if (manual && typeof toast === 'function') toast('원격에 저장 파일이 없어 지금 상태를 올립니다');
      return pushState(manual);
    }
    SYNC.busy = false; SYNC.status = 'error'; SYNC.error = ghErrText(res.status, res.json);
    if (typeof updateSyncUI === 'function') updateSyncUI();
    if (manual && typeof toast === 'function') toast('불러오기 실패 — ' + SYNC.error, true);
    return { ok: false, error: SYNC.error };
  });
}

function scheduleSync() {
  if (!hasToken()) return;
  if (!CFG.autoSync) {
    SYNC.status = 'pending';
    if (typeof updateSyncUI === 'function') updateSyncUI();
    return;
  }
  SYNC.status = 'pending';
  if (typeof updateSyncUI === 'function') updateSyncUI();
  if (SYNC.timer) clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(function () { SYNC.timer = null; pushState(false); }, 1800);
}

function manualSync() {
  if (!hasToken()) {
    if (typeof toast === 'function') toast('설정에서 GitHub 토큰을 먼저 연결해 주세요', true);
    return Promise.resolve({ ok: false });
  }
  return pullSharedKeys(true).then(function () { return pullState(true); });
}

/* ------------------------------ 공용 API 키 (shared/api-keys.json) ------------------------------ */
/* 읽을 때: 파일의 인코딩(base64)을 풀어 groq·gemini 키를 불러온다.
   저장할 때: 반드시 현재 파일을 읽어 해당 키만 바꿔 병합한다(통째 덮어쓰기 금지). */
function decodeKeyValue(file, name) {
  var keys = (file && file.keys) || {};
  var v = String(keys[name] || '').trim();
  if (!v) return '';
  if (String(file.encoded || '').toLowerCase() === 'base64') {
    try { v = b64dec(v).trim(); } catch (e) { v = ''; }
  }
  return v;
}
function pullSharedKeys(silent) {
  if (!hasToken()) return Promise.resolve({ loaded: [], skipped: true });
  return ghGetContents(GH.keysPath).then(function (res) {
    if (res.status !== 200 || !res.json || !res.json.content) return { loaded: [] };
    var file = null;
    try { file = JSON.parse(b64dec(res.json.content)); } catch (e) { file = null; }
    if (!file || typeof file !== 'object') return { loaded: [] };
    SHARED_KEYS_META = { sha: res.json.sha, file: file };
    var loaded = [];
    var remoteNewer = !CFG.keysUpdatedAt || String(file.updatedAt || '') > String(CFG.keysUpdatedAt || '');
    ['gemini', 'groq'].forEach(function (n) {
      var rv = decodeKeyValue(file, n);
      if (!rv) return;
      var local = keyOf(n);
      if (!local || (remoteNewer && local !== rv)) {
        CFG.keys[n] = rv;
        loaded.push(n);
      }
    });
    if (loaded.length) {
      CFG.keysUpdatedAt = String(file.updatedAt || nowIso());
      saveCfg();
      if (!silent && typeof toast === 'function') toast('공용 API 키에서 ' + loaded.join('·') + ' 키를 불러왔습니다');
    }
    if (typeof onKeysUpdated === 'function') onKeysUpdated();
    return { loaded: loaded };
  }).catch(function () { return { loaded: [] }; });
}
function pushSharedKeys(silent) {
  if (!hasToken()) return Promise.resolve({ pushed: false });
  if (!keyOf('gemini') && !keyOf('groq')) return Promise.resolve({ pushed: false, empty: true });
  return ghGetContents(GH.keysPath).then(function (res) {
    var curFile = null, sha = '';
    if (res.status === 200 && res.json && res.json.content) {
      sha = res.json.sha || '';
      try { curFile = JSON.parse(b64dec(res.json.content)); } catch (e) { curFile = null; }
    }
    var raw = (curFile && typeof curFile === 'object') ? curFile : {};
    var encoded = String(raw.encoded || 'base64').toLowerCase() === 'base64';
    var payload = Object.assign({}, raw, {
      version: 1,
      encoded: encoded ? 'base64' : 'plain',
      updatedAt: nowIso(),
      keys: Object.assign({}, raw.keys || {})
    });
    if (!encoded) {
      Object.keys(payload.keys).forEach(function (n) {
        var v = String(payload.keys[n] || '').trim();
        if (v) { try { payload.keys[n] = b64dec(v); } catch (e) { } }
      });
    }
    ['gemini', 'groq'].forEach(function (n) {
      var v = keyOf(n);
      if (!v) return;   /* 빈 값으로 원격 키를 지우지 않음 */
      payload.keys[n] = encoded ? b64enc(v) : v;
    });
    var body = { message: 'chore(shared): API 키 동기화 (business-cards)', content: b64enc(JSON.stringify(payload, null, 1)), branch: GH.branch };
    if (sha) body.sha = sha;
    return ghFetch('PUT', 'contents/' + GH.keysPath, body).then(function (r2) {
      if (r2.status === 200 || r2.status === 201) {
        SHARED_KEYS_META = { sha: (r2.json && r2.json.content && r2.json.content.sha) || sha, file: payload };
        if (!silent && typeof toast === 'function') toast('공용 키 파일에 내 API 키를 병합 저장했습니다');
        return { pushed: true };
      }
      if (!silent && typeof toast === 'function') toast('공용 키 저장 실패 — ' + ghErrText(r2.status, r2.json), true);
      return { pushed: false, error: ghErrText(r2.status, r2.json) };
    });
  }).catch(function () { return { pushed: false }; });
}
function saveApiKeyLocal(name, value) {
  CFG.keys[name] = String(value || '').trim();
  CFG.keysUpdatedAt = nowIso();
  saveCfg();
  if (typeof onKeysUpdated === 'function') onKeysUpdated();
}
function saveApiKeyEverywhere(name, value) {
  saveApiKeyLocal(name, value);
  if (hasToken()) return pushSharedKeys(true);
  return Promise.resolve({ pushed: false });
}

/* ------------------------------ GitHub 토큰 검증 ------------------------------ */
function verifyGithubToken(token) {
  var t = String(token || '').trim();
  if (!t) return Promise.resolve({ ok: false, error: '토큰을 입력해 주세요' });
  if (/^gsk_/.test(t)) return Promise.resolve({ ok: false, error: 'Groq API 키(gsk_)가 GitHub 토큰 칸에 입력됐습니다 — 설정의 Groq API 키 칸에 넣어 주세요' });
  if (/^AIza/.test(t)) return Promise.resolve({ ok: false, error: 'Gemini API 키(AIza…)가 GitHub 토큰 칸에 입력됐습니다 — 설정의 Gemini API 키 칸에 넣어 주세요' });
  if (!/^(ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)/.test(t)) {
    return Promise.resolve({ ok: false, error: 'GitHub 토큰은 ghp_ 또는 github_pat_ 로 시작합니다' });
  }
  return fetch('https://api.github.com/repos/' + GH.owner + '/' + GH.repo, {
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + t }, cache: 'no-store'
  }).then(function (res) {
    if (res.status === 200) return { ok: true };
    return res.json().catch(function () { return null; }).then(function (json) {
      if (res.status === 401) return { ok: false, error: '토큰이 올바르지 않거나 만료되었습니다 (401)' };
      if (res.status === 403) return { ok: false, error: '토큰 권한이 부족합니다 — pickle-workspace 저장소 Contents 읽기/쓰기 권한을 확인해 주세요' };
      if (res.status === 404) return { ok: false, error: '저장소에 접근하지 못했습니다 — 토큰에 sogic8-web/pickle-workspace 저장소가 선택되어 있는지 확인해 주세요' };
      return { ok: false, error: ghErrText(res.status, json) };
    });
  }, function () { return { ok: false, error: '인터넷 연결을 확인해 주세요' }; });
}

/* ------------------------------ 초기화 ------------------------------ */
function initCore() {
  loadState();
  loadCfg();
  loadSyncMeta();
  queueLoad();
  SYNC.status = hasToken() ? 'idle' : 'local';
}
