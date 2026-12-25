/* =========================================================================
   여행 보드 · place-photos.js
   관광지·숙소 사진 자동 채우기 — 무료·무키 위키백과(영어→한국어) / 위키미디어 커먼즈 API
   · 자동 대상: AI가 뽑은 일정 중 관광·숙소(명소·랜드마크·호텔)만. 식당·카페·쇼핑·이동 등 제외
   · 받은 사진은 기존 일정 사진과 같은 규격(긴 변 1000px · JPEG q0.78)으로 압축해
     IndexedDB + (토큰 있으면) travel-board/photos/ 저장 파이프라인을 그대로 씁니다.
   · 사진은 언제든 일정 수정에서 삭제하거나 [🔍 사진 자동 찾기]로 다른 후보로 바꿀 수 있습니다.
   ========================================================================= */
'use strict';

var PP_AUTO_CATS = ['관광', '숙소'];
var PP_API_TIMEOUT = 6500;          /* API 조회 1건 타임아웃(ms) */
var PP_IMG_TIMEOUT = 8000;          /* 이미지 내려받기 1건 타임아웃(ms) */
var PP_MAX_SIDE = 1000, PP_JPEG_Q = 0.78;
var PP_MIN_SIDE = 300;              /* 최소 해상도(가로·세로 모두 300px 이상) */
var PP_MIN_RATIO = 0.4, PP_MAX_RATIO = 2.6;   /* 과도한 세로/가로비 제외(파노라마·현수막 등) */
var PP_CONCURRENCY = 2;             /* 동시에 2곳씩만 조회 */
var PP_ALLOWED_MIME = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
var PP_ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp'];
var PP_BLOCK_EXTS = ['svg', 'gif', 'tif', 'tiff', 'pdf', 'xcf', 'webm', 'ogv', 'djvu', 'bmp', 'ico'];
var PP_BLOCK_WORDS = {
  logo:1, logos:1, icon:1, icons:1, map:1, maps:1, flag:1, flags:1, seal:1, seals:1,
  diagram:1, diagrams:1, chart:1, charts:1, stamp:1, stamps:1, signature:1, signatures:1,
  poster:1, posters:1, emblem:1, emblems:1, crest:1, blazon:1, screenshot:1, screenshots:1,
  banner:1, banners:1, disambiguation:1
};
var PP_STOP_WORDS = {
  the:1, of:1, and:1, in:1, at:1, on:1, to:1, a:1, an:1, de:1, da:1, do:1, del:1, la:1, el:1, los:1, las:1,
  le:1, les:1, du:1, des:1, di:1, for:1, by:1
};
/* 자동 검색에서 뺄 제목 — placeQuery(영문 공식명)가 비어 있을 때만 적용 */
var PP_SKIP_TITLE = /(체크인|체크아웃|조식|석식|중식|이동|출발|도착|공항|픽업|샌딩|렌터카|퇴실|입실|짐\s*보관|휴식|취침|준비|자유\s*시간)/;

/* ------------------------------ 설정·토글 ------------------------------ */
function autoPhotoSetting(){ return UI.autoPhotoOn !== false; }
function setAutoPhotoOn(on){ UI.autoPhotoOn = !!on; }
function placePhotoAutoCat(cat){ return PP_AUTO_CATS.indexOf(String(cat || '').trim()) >= 0; }
function placePhotoQuery(it){
  if(!it) return '';
  return String(it.placeQuery || '').trim() || String(it.title || it.place || '').trim();
}
/* AI 일정 추출 직후 자동으로 사진을 찾을 항목인지 */
function placePhotoEligible(it){
  if(!it || !placePhotoAutoCat(it.cat)) return false;
  if(it.photos && it.photos.length) return false;
  var pq = String(it.placeQuery || '').trim();
  if(!pq && PP_SKIP_TITLE.test(String(it.title || ''))) return false;
  return !!placePhotoQuery(it);
}
function autoPhotoToggleHtml(id, checked, note){
  return '<label class="pp-toggle" for="' + esc(id) + '">' +
    '<input type="checkbox" id="' + esc(id) + '"' + (checked ? ' checked' : '') + '>' +
    '<span><b>📷 관광지·숙소 사진 자동 채우기</b>' +
    '<small>' + esc(note || '위키백과·위키미디어 무료 API · 식당/이동 제외 · 나중에 교체·삭제 가능') + '</small></span></label>';
}

/* ------------------------------ 텍스트 매칭 보조 ------------------------------ */
function ppNormText(s){
  var t = String(s == null ? '' : s);
  /* 라틴 문자 발음기호(é→e)만 떼고, 한글 음절은 NFD 분해 뒤 다시 NFC로 합칩니다 */
  try{ t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC'); }catch(e){}
  return t.toLowerCase().replace(/[\u2019'`]/g, '').replace(/[^a-z0-9\uac00-\ud7a3]+/g, ' ').trim();
}
function ppIsHangul(w){ return /[\uac00-\ud7a3]/.test(String(w || '')); }
function ppTokens(s){
  var n = ppNormText(s);
  if(!n) return [];
  var out = [];
  n.split(' ').forEach(function(w){
    if(!w || PP_STOP_WORDS[w]) return;
    if(out.indexOf(w) < 0) out.push(w);
  });
  return out;
}
function ppTokensMatch(qt, tt){
  if(qt === tt) return true;
  if(ppIsHangul(qt) && ppIsHangul(tt) && qt.length >= 2 && tt.length >= 2){
    /* 한글은 부분 일치를 허용하되 짧은 쪽이 긴 쪽의 절반 이상일 때만(예: 남산 ↔ 남산서울타워는 불일치) */
    var shorter = Math.min(qt.length, tt.length), longer = Math.max(qt.length, tt.length);
    if(shorter / longer < 0.5) return false;
    return qt.indexOf(tt) >= 0 || tt.indexOf(qt) >= 0;
  }
  return false;
}
/* 위키백과 문서 제목이 검색어와 맞는지 점수화 — 검색어 첫 단어(핵심 지명)가 문서 제목에 있어야 하고,
   제목이 검색어의 앞부분이거나(예: "Belém Tower Lisbon" → "Belém Tower") 제목·검색어 단어 대부분이 겹쳐야 합니다 */
function ppTitleScore(qTokens, pageTitle){
  var paren = /\([^)]*\)/.test(String(pageTitle || '')) ? 0.25 : 0;   /* 같은 이름이면 괄호 없는 본 문서 우선 */
  var clean = String(pageTitle || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  var tTokens = ppTokens(clean);
  if(!tTokens.length || !qTokens || !qTokens.length) return null;
  var i, j, matched = 0, qMatched = 0;
  for(i = 0; i < tTokens.length; i++){
    for(j = 0; j < qTokens.length; j++){ if(ppTokensMatch(qTokens[j], tTokens[i])){ matched++; break; } }
  }
  if(!matched) return null;
  for(j = 0; j < qTokens.length; j++){
    for(i = 0; i < tTokens.length; i++){ if(ppTokensMatch(qTokens[j], tTokens[i])){ qMatched++; break; } }
  }
  var titleCov = matched / tTokens.length;
  var qCov = qMatched / qTokens.length;
  /* 핵심 단어 = 검색어의 첫 단어 중 한 글자 짝대기("N Seoul Tower"의 N 같은)를 건너뛴 첫 단어 */
  var head = qTokens[0];
  for(var h = 0; h < qTokens.length; h++){ if(qTokens[h].length >= 2){ head = qTokens[h]; break; } }
  var headOk = false;
  for(i = 0; i < tTokens.length; i++){ if(ppTokensMatch(head, tTokens[i])){ headOk = true; break; } }
  var prefix = (tTokens.length <= qTokens.length) ? 1 : 0;
  for(i = 0; i < tTokens.length && prefix; i++){ if(!ppTokensMatch(qTokens[i], tTokens[i])) prefix = 0; }
  var score = prefix * 2.0 + titleCov * 2.0 + qCov * 2.0 - Math.min(tTokens.length, 8) * 0.02 - paren;
  return { score: score, titleCov: titleCov, qCov: qCov, prefix: !!prefix, headOk: headOk };
}
function ppTitleAcceptable(st){
  if(!st || !st.headOk) return false;
  return !!(st.prefix || (st.titleCov >= 0.6 && st.qCov >= 0.45));
}
/* 커먼즈 파일 이름 점수 — 검색어 단어를 많이 담고 군더더기 단어가 적을수록 높음 */
function ppFileBaseName(title){ return String(title || '').replace(/^file:/i, '').replace(/\.[a-z0-9]{2,5}$/i, ''); }
function ppCommonsScore(qTokens, fileTitle){
  var tTokens = ppTokens(ppFileBaseName(fileTitle)).filter(function(w){ return !/^\d+$/.test(w) && w.length > 1; });
  if(!tTokens.length || !qTokens || !qTokens.length) return null;
  var i, j, qMatched = 0, headOk = false, extra = 0;
  var head = qTokens[0];
  for(j = 0; j < qTokens.length; j++){ if(qTokens[j].length >= 2){ head = qTokens[j]; break; } }
  for(j = 0; j < qTokens.length; j++){
    var hit = false;
    for(i = 0; i < tTokens.length; i++){ if(ppTokensMatch(qTokens[j], tTokens[i])){ hit = true; break; } }
    if(hit) qMatched++;
  }
  for(i = 0; i < tTokens.length; i++){ if(ppTokensMatch(head, tTokens[i])){ headOk = true; break; } }
  for(i = 0; i < tTokens.length; i++){
    var inQ = false;
    for(j = 0; j < qTokens.length; j++){ if(ppTokensMatch(qTokens[j], tTokens[i])){ inQ = true; break; } }
    if(!inQ) extra++;
  }
  var qCov = qMatched / qTokens.length;
  var titleCov = (tTokens.length - extra) / tTokens.length;
  var score = qCov * 2.0 + titleCov * 1.5 + (headOk ? 1.0 : 0) - extra * 0.25;
  return { score: score, qCov: qCov, titleCov: titleCov, headOk: headOk, extra: extra };
}
function ppCommonsAcceptable(st, qTokens){
  if(!st || !st.headOk) return false;
  if(qTokens.length >= 2 && st.qCov < 0.5) return false;
  return st.extra <= Math.max(2, Math.ceil(qTokens.length * 0.75));
}

/* ------------------------------ 오매칭 방지 이미지 필터 ------------------------------ */
function photoFileExtBlocked(title){
  var m = /\.([a-z0-9]{2,5})$/i.exec(String(title || '').trim());
  return !!(m && PP_BLOCK_EXTS.indexOf(m[1].toLowerCase()) >= 0);
}
function photoTitleBlocked(title){
  var raw = ppFileBaseName(title);
  var low = raw.toLowerCase().replace(/[_\-.,()\/:+]+/g, ' ').replace(/\s+/g, ' ').trim();
  if(!low) return true;
  if(low.indexOf('coat of arms') >= 0) return true;
  var words = low.split(' ');
  for(var i = 0; i < words.length; i++){ if(PP_BLOCK_WORDS[words[i]]) return true; }
  return false;
}
function ppImageEligible(info){
  if(!info || !info.url) return false;
  var mime = String(info.mime || '').toLowerCase();
  if(mime && PP_ALLOWED_MIME.indexOf(mime) < 0) return false;
  var file = String(info.file || '');
  var m = /\.([a-z0-9]{2,5})$/i.exec(file.trim());
  if(m && PP_ALLOWED_EXT.indexOf(m[1].toLowerCase()) < 0) return false;
  if(photoFileExtBlocked(file)) return false;
  if(photoTitleBlocked(file)) return false;
  /* SVG를 PNG로 래스터화한 썸네일 주소(.../Foo.svg/1280px-Foo.svg.png)도 제외 */
  if(/\.svg\//i.test(String(info.url || ''))) return false;
  var w = +info.width || 0, h = +info.height || 0;
  if(w && h){
    if(Math.min(w, h) < PP_MIN_SIDE) return false;
    var r = w / h;
    if(r > PP_MAX_RATIO || r < PP_MIN_RATIO) return false;
  }
  return true;
}
function ppPhotoName(c){
  var n = c && (c.source === 'commons' ? ppFileBaseName(c.title) : String(c.title || ''));
  n = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return n || '관광지 사진';
}

/* ------------------------------ HTTP (CORS · 타임아웃) ------------------------------ */
function ppTimeoutSignal(ms){
  if(typeof AbortController === 'undefined') return { signal: undefined, timer: null };
  var ctl = new AbortController();
  var timer = setTimeout(function(){ try{ ctl.abort(); }catch(e){} }, ms);
  return { signal: ctl.signal, timer: timer };
}
function ppFetchJson(url, ms){
  var s = ppTimeoutSignal(ms || PP_API_TIMEOUT);
  return fetch(url, { mode:'cors', credentials:'omit', signal:s.signal }).then(function(res){
    if(!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }).then(function(j){ clearTimeout(s.timer); return j; }, function(e){ clearTimeout(s.timer); throw e; });
}
function ppFetchBlob(url){
  var s = ppTimeoutSignal(PP_IMG_TIMEOUT);
  return fetch(url, { mode:'cors', credentials:'omit', signal:s.signal }).then(function(res){
    if(!res.ok) throw new Error('HTTP ' + res.status);
    return res.blob();
  }).then(function(b){ clearTimeout(s.timer); return b; }, function(e){ clearTimeout(s.timer); throw e; });
}
function ppMimeOk(type){
  var t = String(type || '').toLowerCase().split(';')[0].trim();
  if(!t) return true;
  if(t === 'image/jpg') t = 'image/jpeg';
  return PP_ALLOWED_MIME.indexOf(t) >= 0;
}

/* ------------------------------ 후보 찾기 ------------------------------ */
function ppWikiLookup(lang, query, qTokens, opt){
  var api = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrnamespace=0&gsrlimit=8&gsrsearch=' + encodeURIComponent(query) +
    '&prop=pageimages|pageprops&piprop=thumbnail|name&pithumbsize=1000';
  return ppFetchJson(api, PP_API_TIMEOUT).then(function(j){
    var pages = (j && j.query && j.query.pages) || {};
    var list = Object.keys(pages).map(function(k){ return pages[k]; });
    list.sort(function(a, b){ return (+a.index || 99) - (+b.index || 99); });
    var best = null;
    list.forEach(function(p){
      if(!p || !p.thumbnail || !p.thumbnail.source) return;
      var title = String(p.title || '');
      if(/^list of /i.test(title)) return;
      var props = p.pageprops || {};
      if(props.disambiguation != null) return;
      if(opt && opt.exclude && opt.exclude[ppNormText(title)]) return;
      var st = ppTitleScore(qTokens, title);
      if(!ppTitleAcceptable(st)) return;
      var th = p.thumbnail;
      var cand = {
        source: lang, title: title, file: p.pageimage || '',
        url: th.source, width: +th.width || 0, height: +th.height || 0,
        score: st.score, index: +p.index || 99
      };
      if(!ppImageEligible(cand)) return;
      cand.name = ppPhotoName(cand);
      if(!best || cand.score > best.score + 0.001 || (Math.abs(cand.score - best.score) <= 0.001 && cand.index < best.index)) best = cand;
    });
    return best;
  });
}
function ppCommonsLookup(query, qTokens, opt){
  var api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=' + encodeURIComponent(query) +
    '&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1000';
  return ppFetchJson(api, PP_API_TIMEOUT).then(function(j){
    var pages = (j && j.query && j.query.pages) || {};
    var list = Object.keys(pages).map(function(k){ return pages[k]; });
    list.sort(function(a, b){ return (+a.index || 99) - (+b.index || 99); });
    var best = null;
    list.forEach(function(p){
      var ii = p && p.imageinfo && p.imageinfo[0];
      if(!ii) return;
      var title = String(p.title || '');
      var base = ppFileBaseName(title);
      if(opt && opt.exclude && (opt.exclude[ppNormText(title)] || opt.exclude[ppNormText(base)])) return;
      var st = ppCommonsScore(qTokens, title);
      if(!ppCommonsAcceptable(st, qTokens)) return;
      var cand = {
        source: 'commons', title: title, file: title,
        url: ii.thumburl || ii.url,
        width: +ii.thumbwidth || +ii.width || 0, height: +ii.thumbheight || +ii.height || 0,
        mime: String(ii.mime || ''), score: st.score, index: +p.index || 99
      };
      if(!ppImageEligible(cand)) return;
      cand.name = ppPhotoName(cand);
      if(!best || cand.score > best.score + 0.001 || (Math.abs(cand.score - best.score) <= 0.001 && cand.index < best.index)) best = cand;
    });
    return best;
  });
}
/* 1순위 영어 위키백과 → (한국어 검색어이거나 영어 요청 실패 시) 한국어 위키백과 → 3순위 위키미디어 커먼즈 */
async function lookupPlacePhoto(query, opt){
  var q = String(query || '').trim();
  if(!q) return null;
  var qTokens = ppTokens(q);
  if(!qTokens.length) return null;
  opt = opt || {};
  var ex = {}, hasEx = false;
  (Array.isArray(opt.exclude) ? opt.exclude : []).forEach(function(n){ var k = ppNormText(n); if(k){ ex[k] = 1; hasEx = true; } });
  var o = hasEx ? { exclude: ex } : {};
  var hangul = /[\uac00-\ud7a3]/.test(q);
  var enOk = false;
  try{
    var c1 = await ppWikiLookup('en', q, qTokens, o);
    if(c1) return c1;
    enOk = true;
  }catch(e){ enOk = false; }
  if(hangul || !enOk){
    try{
      var c2 = await ppWikiLookup('ko', q, qTokens, o);
      if(c2) return c2;
    }catch(e){}
  }
  try{
    var c3 = await ppCommonsLookup(q, qTokens, o);
    if(c3) return c3;
  }catch(e){}
  return null;
}

/* ------------------------------ 이미지 압축·저장 ------------------------------ */
/* 받은 이미지를 긴 변 1000px · JPEG q0.78 로 변환 (files.js의 canvasJpeg·loadImageFromBlob 재사용) */
async function ppCompressPhotoBlob(blob){
  var img = await loadImageFromBlob(blob);
  var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if(!w || !h) throw new Error('EMPTY_IMAGE');
  if(Math.min(w, h) < PP_MIN_SIDE) throw new Error('LOW_RES');
  var r = w / h;
  if(r > PP_MAX_RATIO || r < PP_MIN_RATIO) throw new Error('BAD_RATIO');
  var jpg = await canvasJpeg(img, PP_MAX_SIDE, PP_JPEG_Q);
  if(!jpg || !jpg.size) throw new Error('EMPTY_IMAGE');
  return jpg;
}
/* 후보 사진을 받아 압축한 뒤 일정 항목(item.photos)에 붙이고 IndexedDB(+토큰 있으면 비공개 저장소)에 보관합니다.
   CORS·캔버스 변환 실패 등은 조용히 건너뜁니다(reason:'skip'). */
async function ppAttachCandidate(item, cand){
  if(!item || !cand || !cand.url) return { ok:false, reason:'notfound' };
  item.photos = item.photos || [];
  var dupKey = ppNormText(cand.name || cand.title || '');
  var exists = item.photos.some(function(p){ return ppNormText((p && p.name) || '') === dupKey; });
  if(exists) return { ok:false, reason:'exists' };
  var blob = null;
  try{ blob = await ppFetchBlob(cand.url); }catch(e){ return { ok:false, reason:'skip' }; }
  if(!blob || !blob.size || !ppMimeOk(blob.type)) return { ok:false, reason:'skip' };
  var jpg = null;
  try{ jpg = await ppCompressPhotoBlob(blob); }catch(e){ return { ok:false, reason:'skip' }; }
  var pid = uid('ph');
  var meta = { id: pid, name: (cand.name || cand.title || '관광지 사진').slice(0, 120), addedAt: now() };
  try{
    await idbPut({ id: pid, photoId: pid, name: meta.name, mime:'image/jpeg', original: jpg, preview: jpg, addedAt: meta.addedAt, fromPlacePhoto: true, source: cand.source || '', sourceUrl: cand.descrUrl || '' });
  }catch(e){ return { ok:false, reason:'skip' }; }
  if(typeof rememberPhotoBlob === 'function') rememberPhotoBlob(pid, jpg);
  item.photos.push(meta);
  if(typeof queuePhotoRemoteUpload === 'function' && typeof ghToken === 'function' && ghToken()){
    try{ queuePhotoRemoteUpload(pid, jpg); }catch(e){}
  }
  return { ok:true, photo: meta, cand: cand };
}

/* ------------------------------ 진행 표시 (배너) ------------------------------ */
function ppSummaryText(st){
  var tail = [];
  if(st.fail) tail.push(st.fail + '건 못 찾음');
  if(st.skip) tail.push('건너뜀 ' + st.skip + '건');
  return '사진 ' + st.ok + '장 자동 첨부' + (tail.length ? ' (' + tail.join(' · ') + ')' : '');
}
function autoPhotoInnerHtml(){
  var st = UI.autoPhoto;
  if(!st) return '';
  if(st.active){
    return '<span class="an-ico" aria-hidden="true"><span class="spinner"></span></span>' +
      '<div class="grow an-tx"><b>📷 관광지 사진 찾는 중… (' + st.done + '/' + st.total + ')</b>' +
      '<br><span class="an-sub tiny">위키백과·위키미디어 무료 API · 식당/이동 제외' + (st.current ? ' · 지금: ' + esc(st.current) : '') + '</span></div>';
  }
  return '<span class="an-ico" aria-hidden="true">📷</span>' +
    '<div class="grow an-tx"><b>' + esc(st.msg || ppSummaryText(st)) + '</b>' +
    '<br><span class="an-sub tiny">안 맞는 사진은 일정 ✏️ 수정 → 사진에서 ✕ 삭제하거나 [🔍 사진 자동 찾기]로 바꿀 수 있어요</span></div>' +
    '<button class="an-x" type="button" data-act="pp-close" aria-label="안내 닫기">✕</button>';
}
function autoPhotoHtml(){
  var st = UI.autoPhoto;
  if(!st) return '';
  var trip = getTrip();
  if(!trip || trip.id !== st.tripId) return '';
  var cls = st.active ? 'info' : (st.ok ? 'ok' : 'info');
  return '<div class="app-notice pp-banner ' + cls + '" id="ppBanner" role="status" data-pp-banner="1">' + autoPhotoInnerHtml() + '</div>';
}
function paintAutoPhotoBanner(ensure){
  var box = document.getElementById('ppBanner');
  if(!box){
    if(ensure && typeof renderView === 'function'){ try{ renderView(); }catch(e){} }
    return;
  }
  box.innerHTML = autoPhotoInnerHtml();
}
/* 타임라인의 해당 일정 카드에만 새 사진 줄을 끼워 넣습니다(전체 다시 그리기 없이) */
function ppRefreshItemDom(trip, it){
  if(!trip || !it || trip.id !== ST.activeTripId) return;
  if(UI.view !== 'plan') return;
  if(typeof itemPhotoStripHtml !== 'function') return;
  var html = itemPhotoStripHtml(it);
  if(!html) return;
  var cards = document.querySelectorAll('.tl-item');
  for(var i = 0; i < cards.length; i++){
    if(cards[i].getAttribute('data-id') === it.id){
      var old = cards[i].querySelector('.tl-photos');
      if(old) old.outerHTML = html; else cards[i].insertAdjacentHTML('beforeend', html);
      break;
    }
  }
  if(typeof hydrateItemPhotoThumbs === 'function') hydrateItemPhotoThumbs();
}

/* ------------------------------ 자동 일괄 실행 ------------------------------ */
function ppRunAuto(trip, list, state){
  var idx = 0;
  async function worker(){
    while(idx < list.length){
      var my = idx++;
      var it = list[my];
      state.current = String(it.title || '');
      try{ paintAutoPhotoBanner(); }catch(e){}
      var res = { ok:false, reason:'notfound' };
      try{
        var q = placePhotoQuery(it);
        var exclude = (it.photos || []).map(function(p){ return (p && p.name) || ''; }).filter(Boolean);
        var cand = await lookupPlacePhoto(q, { exclude: exclude });
        if(cand) res = await ppAttachCandidate(it, cand);
      }catch(e){ res = { ok:false, reason:'skip' }; }
      if(res.ok){
        state.ok++;
        try{ touchTrip(trip); }catch(e){}
        try{ ppRefreshItemDom(trip, it); }catch(e){}
      } else if(res.reason === 'skip') state.skip++;
      else state.fail++;
      state.done++;
      state.current = '';
      try{ paintAutoPhotoBanner(); }catch(e){}
    }
  }
  var workers = [];
  for(var w = 0; w < Math.min(PP_CONCURRENCY, list.length); w++) workers.push(worker());
  function finish(){
    state.active = false; state.finishedAt = now(); state.msg = ppSummaryText(state);
    try{ paintAutoPhotoBanner(); }catch(e){}
    try{ toast('📷 ' + state.msg, state.ok ? 'ok' : 'info'); }catch(e){}
  }
  return Promise.all(workers).then(finish, finish);
}
/* AI 일정 추출 직후 새로 만든/추가한 일정 항목 중 관광·숙소만 골라 백그라운드로 사진을 채웁니다 */
function startItemAutoPhotos(trip, items, opt){
  if(!trip || !items || !items.length) return null;
  if(UI.autoPhoto && UI.autoPhoto.active) return null;   /* 이미 다른 사진 찾기가 진행 중 */
  var list = items.filter(placePhotoEligible);
  if(!list.length) return null;
  var state = { tripId: trip.id, total: list.length, done: 0, ok: 0, fail: 0, skip: 0, active: true, startedAt: now(), finishedAt: 0, current: '', msg: '' };
  UI.autoPhoto = state;
  try{ paintAutoPhotoBanner(true); }catch(e){}
  ppRunAuto(trip, list, state);
  return state;
}

/* ------------------------------ 일정 상세: 🔍 사진 자동 찾기 ------------------------------ */
async function autoFindItemPhoto(){
  if(typeof MODAL === 'undefined' || !MODAL || MODAL.kind !== 'itemForm') return;
  var data = MODAL.data;
  if(data.photoBusy || data.photoAutoBusy) return;
  if(typeof syncItemDraftDom === 'function') syncItemDraftDom();
  var d = data.draft;
  var q = placePhotoQuery(d);
  if(!q){ toast('장소명을 먼저 입력해 주세요.', 'warn'); var el = $('#ifTitle'); if(el) el.focus(); return; }
  data.photoAutoBusy = true; renderModal();
  var out = null;
  try{
    var exclude = (d.photos || []).map(function(p){ return (p && p.name) || ''; }).filter(Boolean);
    var cand = await lookupPlacePhoto(q, { exclude: exclude });
    if(cand){
      var r = await ppAttachCandidate(d, cand);
      if(r.ok) out = { ok:true, pid: r.photo.id, name: r.photo.name };
      else out = { ok:false, msg: r.reason === 'exists' ? '이미 같은 사진이 첨부되어 있습니다.' : '사진을 내려받아 변환하지 못했습니다(건너뜀).' };
    } else {
      out = { ok:false, msg: '“' + q + '”에 맞는 사진을 찾지 못했습니다. 다른 이름(영문 공식 장소명)으로 다시 시도해 보세요.' };
    }
  }catch(e){
    out = { ok:false, msg: '사진을 찾지 못했습니다. 잠시 후 다시 시도해 주세요.' };
  }
  if(!MODAL || MODAL.kind !== 'itemForm' || MODAL.data !== data){
    /* 기다리는 사이 모달이 닫혔으면 방금 만든 사진을 정리 */
    if(out && out.ok && typeof deletePhotoEverywhere === 'function') deletePhotoEverywhere(out.pid);
    return;
  }
  if(out && out.ok) data.newPhotoIds.push(out.pid);
  data.photoAutoBusy = false;
  renderModal();
  if(out && out.ok) toast('🔍 “' + out.name + '” 사진을 첨부했습니다. 저장을 눌러 반영하세요.', 'ok');
  else toast((out && out.msg) || '사진을 찾지 못했습니다.', 'warn');
}
