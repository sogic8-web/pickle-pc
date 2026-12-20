/* =========================================================================
   여행 보드 · share.js
   여행별 공유 — 읽기 전용 링크(#share=) · 사진 포함 일정표 HTML · 카톡용 텍스트
   공유 데이터에는 여행 메타·일정·비용·준비물만 담으며
   개인정보·GitHub 토큰·API 키·자료함 원본 파일은 절대 포함하지 않습니다.
   ========================================================================= */
'use strict';

var SHARE_BASE_URL = 'https://sogic8-web.github.io/pickle-pc/travel-board/';
var SHARE_HASH_PREFIX = '#share=';
var SHARE = { active:false, state:'idle', trip:null, sharedAt:0, err:'', photoCount:0 };
var SHARE_SYNC_STARTED = false;

/* ------------------------------ 공통 유틸 ------------------------------ */
function shareModeActive(){ return !!(typeof SHARE !== 'undefined' && SHARE && SHARE.active); }
function isShareHash(){ return String(location.hash || '').indexOf(SHARE_HASH_PREFIX) === 0; }
function shareBaseUrl(){
  try{
    if(/^https?:$/.test(location.protocol) && /sogic8-web\.github\.io$/i.test(location.hostname)){
      return location.origin + location.pathname.replace(/[^/]*$/, '');
    }
  }catch(e){}
  return SHARE_BASE_URL;
}
function sharePhotoCount(trip){
  var n = 0;
  ((trip && trip.items) || []).forEach(function(it){ n += ((it && it.photos) || []).length; });
  return n;
}

/* ------------------------------ 직렬화 (화이트리스트) ------------------------------ */
/* 공유 데이터에 넣을 항목만 골라 담습니다. 토큰·API 키·자료함 원본·첨부 사진 바이너리는 넣지 않습니다. */
function shareTripData(trip){
  function s(v){ return String(v == null ? '' : v); }
  return {
    name: s(trip.name), destination: s(trip.destination), country: s(trip.country),
    people: trip.people || 1, startDate: s(trip.startDate), endDate: s(trip.endDate),
    dateMode: trip.dateMode === 'flex' ? 'flex' : 'fixed', flexMonth: s(trip.flexMonth),
    flexNights: trip.flexNights == null ? null : trip.flexNights,
    currency: s(trip.currency || 'KRW'), rate: +trip.rate || 1,
    style: (trip.style || []).slice(), customStyle: s(trip.customStyle),
    transportMode: s(trip.transportMode), lodgingStyle: s(trip.lodgingStyle), dayTimes: s(trip.dayTimes),
    companions: s(trip.companions), bookingStatus: s(trip.bookingStatus), memo: s(trip.memo),
    items: (trip.items || []).map(function(it){
      return {
        day: it.day || 1, time: s(it.time), cat: s(it.cat) || '기타', title: s(it.title), place: s(it.place),
        transport: s(it.transport), transportNote: s(it.transportNote),
        cost: +it.cost || 0, cur: s(it.cur), memo: s(it.memo),
        menu: (it.menu || []).map(function(m){ return { name: s(m.name), price: +m.price || 0, qty: m.qty || 1, note: s(m.note) }; }),
        photoCount: (it.photos || []).length
      };
    }),
    costs: (trip.costs || []).map(function(c){
      return { key: s(c.key), icon: s(c.icon), label: s(c.label), group: s(c.group), hint: s(c.hint),
        amount: +c.amount || 0, included: c.included !== false, status: c.status === '결제완료' ? '결제완료' : '예정' };
    }),
    checklist: (trip.checklist || []).map(function(c){ return { cat: s(c.cat), text: s(c.text), done: c.done === true }; })
  };
}

/* ------------------------------ base64url · 압축 ------------------------------ */
function shareUtf8Encode(str){
  try{ if(typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str); }catch(e){}
  var s = unescape(encodeURIComponent(str)), u8 = new Uint8Array(s.length);
  for(var i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}
function shareUtf8Decode(u8){
  try{ if(typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(u8); }catch(e){}
  var s = '';
  for(var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return decodeURIComponent(escape(s));
}
function b64uFromBytes(u8){
  var s = '', chunk = 0x8000;
  for(var i = 0; i < u8.length; i += chunk){
    s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + chunk, u8.length)));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function b64uToBytes(str){
  var s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while(s.length % 4) s += '=';
  var bin = atob(s), u8 = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
async function shareTransformBytes(bytes, ctorName){
  var Ctor = (typeof window !== 'undefined') ? window[ctorName] : null;
  if(!Ctor) return null;
  var stream = new Blob([bytes]).stream().pipeThrough(new Ctor('deflate-raw'));
  var ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

/* ------------------------------ 순수 JS deflate-raw 디코더 (RFC 1951) ------------------------------ */
/* 카카오톡 인앱 브라우저 등 DecompressionStream('deflate-raw')을 지원하지 않는 WebView에서도
   '1...' 압축 공유 링크를 열 수 있도록, stored(0)·fixed Huffman(1)·dynamic Huffman(2) 블록을
   모두 지원하는 표준 inflateRaw를 외부 의존 없이 내장합니다. */
var SHARE_INFLATE_LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
var SHARE_INFLATE_LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
var SHARE_INFLATE_DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
var SHARE_INFLATE_DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
var SHARE_INFLATE_CL_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
function shareInflateHuffman(lengths, count){
  var counts = new Uint16Array(16), offs = new Uint16Array(16), symbols = new Uint16Array(count);
  for(var i = 0; i < count; i++) counts[lengths[i]]++;
  counts[0] = 0;
  var sum = 0;
  for(var b = 1; b < 16; b++){ offs[b] = sum; sum += counts[b]; }
  for(var j = 0; j < count; j++){
    if(lengths[j]) symbols[offs[lengths[j]]++] = j;
  }
  return { counts:counts, symbols:symbols };
}
function shareInflateDecode(h, readBits){
  var code = 0, first = 0, index = 0;
  for(var len = 1; len <= 15; len++){
    code |= readBits(1);
    var cnt = h.counts[len];
    if(code - first < cnt) return h.symbols[index + (code - first)];
    index += cnt;
    first = (first + cnt) << 1;
    code <<= 1;
  }
  throw new Error('압축 데이터가 손상되었습니다.');
}
function shareInflateRaw(input){
  if(!(input instanceof Uint8Array)) input = new Uint8Array(input || []);
  var inLen = input.length, pos = 0, bitBuf = 0, bitCnt = 0;
  function readBits(n){
    while(bitCnt < n){
      if(pos >= inLen) throw new Error('압축 데이터가 잘렸습니다.');
      bitBuf |= input[pos++] << bitCnt;
      bitCnt += 8;
    }
    var v = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n; bitCnt -= n;
    return v;
  }
  var MAX_OUT = 64 * 1024 * 1024;
  var out = new Uint8Array(Math.max(1024, inLen * 2));
  var outLen = 0;
  function ensure(extra){
    if(outLen + extra <= out.length) return;
    if(outLen + extra > MAX_OUT) throw new Error('공유 데이터가 너무 큽니다.');
    var cap = out.length;
    while(cap < outLen + extra) cap *= 2;
    var next = new Uint8Array(cap);
    next.set(out.subarray(0, outLen));
    out = next;
  }
  function putByte(b){ ensure(1); out[outLen++] = b & 255; }
  var fixedLit = null, fixedDist = null;
  function fixedTables(){
    if(fixedLit) return;
    var ll = new Uint8Array(288), i = 0;
    for(; i < 144; i++) ll[i] = 8;
    for(; i < 256; i++) ll[i] = 9;
    for(; i < 280; i++) ll[i] = 7;
    for(; i < 288; i++) ll[i] = 8;
    fixedLit = shareInflateHuffman(ll, 288);
    var dl = new Uint8Array(32);
    for(var j = 0; j < 32; j++) dl[j] = 5;
    fixedDist = shareInflateHuffman(dl, 32);
  }
  function inflateBlock(lit, dist){
    for(;;){
      var sym = shareInflateDecode(lit, readBits);
      if(sym < 256){ putByte(sym); continue; }
      if(sym === 256) return;
      var li = sym - 257;
      if(li >= 29) throw new Error('압축 데이터가 손상되었습니다.');
      var len = SHARE_INFLATE_LEN_BASE[li] + (SHARE_INFLATE_LEN_EXTRA[li] ? readBits(SHARE_INFLATE_LEN_EXTRA[li]) : 0);
      var dsym = shareInflateDecode(dist, readBits);
      if(dsym >= 30) throw new Error('압축 데이터가 손상되었습니다.');
      var d = SHARE_INFLATE_DIST_BASE[dsym] + (SHARE_INFLATE_DIST_EXTRA[dsym] ? readBits(SHARE_INFLATE_DIST_EXTRA[dsym]) : 0);
      if(d > outLen) throw new Error('압축 데이터가 손상되었습니다.');
      ensure(len);
      for(var k = 0; k < len; k++){ out[outLen] = out[outLen - d]; outLen++; }
    }
  }
  var last = 0;
  while(!last){
    last = readBits(1);
    var type = readBits(2);
    if(type === 0){
      /* stored 블록: 남은 비트를 버리고 다음 바이트 경계로 정렬 */
      bitBuf = 0; bitCnt = 0;
      if(pos + 4 > inLen) throw new Error('압축 데이터가 잘렸습니다.');
      var slen = input[pos] | (input[pos + 1] << 8);
      var nlen = input[pos + 2] | (input[pos + 3] << 8);
      pos += 4;
      if((slen ^ 0xffff) !== nlen) throw new Error('압축 데이터가 손상되었습니다.');
      if(pos + slen > inLen) throw new Error('압축 데이터가 잘렸습니다.');
      ensure(slen);
      out.set(input.subarray(pos, pos + slen), outLen);
      outLen += slen; pos += slen;
    } else if(type === 1){
      fixedTables();
      inflateBlock(fixedLit, fixedDist);
    } else if(type === 2){
      var hlit = readBits(5) + 257;
      var hdist = readBits(5) + 1;
      var hclen = readBits(4) + 4;
      if(hlit > 286 || hdist > 30) throw new Error('압축 데이터가 손상되었습니다.');
      var clLens = new Uint8Array(19);
      for(var ci = 0; ci < hclen; ci++) clLens[SHARE_INFLATE_CL_ORDER[ci]] = readBits(3);
      var clh = shareInflateHuffman(clLens, 19);
      var total = hlit + hdist;
      var lens = new Uint8Array(total);
      var idx = 0;
      while(idx < total){
        var s = shareInflateDecode(clh, readBits);
        if(s < 16){ lens[idx++] = s; continue; }
        var rep = 0, val = 0;
        if(s === 16){
          if(idx === 0) throw new Error('압축 데이터가 손상되었습니다.');
          val = lens[idx - 1]; rep = 3 + readBits(2);
        } else if(s === 17){
          rep = 3 + readBits(3);
        } else if(s === 18){
          rep = 11 + readBits(7);
        } else {
          throw new Error('압축 데이터가 손상되었습니다.');
        }
        if(idx + rep > total) throw new Error('압축 데이터가 손상되었습니다.');
        while(rep-- > 0) lens[idx++] = val;
      }
      var lit = shareInflateHuffman(lens.subarray(0, hlit), hlit);
      var dist = shareInflateHuffman(lens.subarray(hlit, total), hdist);
      inflateBlock(lit, dist);
    } else {
      throw new Error('압축 데이터가 손상되었습니다.');
    }
  }
  return out.subarray(0, outLen);
}

async function encodeSharePayload(obj){
  var json = JSON.stringify(obj);
  var bytes = shareUtf8Encode(json);
  try{
    var z = await shareTransformBytes(bytes, 'CompressionStream');
    if(z) return '1' + b64uFromBytes(z);
  }catch(e){ /* 압축 불가 시 평문 base64url 폴백 */ }
  return '0' + b64uFromBytes(bytes);
}
async function decodeSharePayload(token){
  token = String(token || '').trim();
  var flag = token.charAt(0), body = token.slice(1);
  if((flag !== '0' && flag !== '1') || !body) throw new Error('공유 링크 형식이 올바르지 않습니다.');
  var bytes;
  try{ bytes = b64uToBytes(body); }catch(e){ throw new Error('공유 링크를 읽지 못했습니다. 링크가 잘렸는지 확인해 주세요.'); }
  if(flag === '1'){
    var out = null;
    try{ out = await shareTransformBytes(bytes, 'DecompressionStream'); }catch(e){ out = null; }
    if(!out){
      /* DecompressionStream 미지원(카톡 인앱 브라우저 등) 또는 실패 시 순수 JS inflateRaw로 복원 */
      try{ out = shareInflateRaw(bytes); }
      catch(e){ throw new Error('공유 링크를 읽지 못했습니다. 링크가 잘렸거나 손상되었습니다.'); }
    }
    bytes = out;
  }
  var data = null;
  try{ data = JSON.parse(shareUtf8Decode(bytes)); }catch(e){ throw new Error('공유 데이터를 읽지 못했습니다.'); }
  if(!data || data.k !== 'tb-share' || !data.trip) throw new Error('여행 공유 데이터가 아닙니다.');
  return data;
}
async function buildShareLink(trip){
  var payload = { k:'tb-share', v:1, at: now(), photoCount: sharePhotoCount(trip), trip: shareTripData(trip) };
  var token = await encodeSharePayload(payload);
  return shareBaseUrl() + SHARE_HASH_PREFIX + token;
}

/* ------------------------------ 사진 → DataURL ------------------------------ */
function shareBlobToDataUrl(blob){
  return new Promise(function(res, rej){
    var fr = new FileReader();
    fr.onload = function(){
      var s = String(fr.result || '');
      if(s.indexOf('data:') === 0) return res(s);
      res('data:' + (blob.type || 'image/jpeg') + ';base64,' + s.slice(s.indexOf(',') + 1));
    };
    fr.onerror = function(){ rej(fr.error || new Error('사진을 읽지 못했습니다.')); };
    fr.readAsDataURL(blob);
  });
}
async function collectSharePhotos(trip){
  var list = [];
  (trip.items || []).forEach(function(it){ (it.photos || []).forEach(function(p){ list.push(p); }); });
  var urls = {}, missing = 0;
  for(var i = 0; i < list.length; i++){
    var p = list[i], blob = null;
    try{ blob = await getPhotoBlob(p.id); }catch(e){ blob = null; }
    if(!blob){ missing++; continue; }
    try{ urls[p.id] = await shareBlobToDataUrl(blob); }catch(e){ missing++; }
  }
  return { urls: urls, total: list.length, missing: missing };
}
function shareFileBaseName(trip){
  var n = String((trip && trip.name) || '여행').replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim() || '여행';
  return n.slice(0, 60) + '_일정표.html';
}

/* ------------------------------ 카톡용 텍스트 ------------------------------ */
function buildShareText(trip){
  var lines = [];
  var nd = nightsDays(trip), tt = tripTotals(trip);
  lines.push('🧳 ' + (trip.name || '여행 일정'));
  if(trip.destination || trip.country) lines.push('📍 ' + [trip.destination, trip.country].filter(Boolean).join(' · '));
  if(trip.startDate) lines.push('🗓️ ' + fmtDateFull(trip.startDate) + (trip.endDate ? ' ~ ' + fmtDateFull(trip.endDate) : '') + ' · ' + nd.nights + '박 ' + nd.days + '일');
  lines.push('👥 ' + (trip.people || 1) + '명');
  lines.push('💰 총 예상 비용 ' + fmtWon(tt.total) + ' (1인당 ' + fmtWon(tt.perPerson) + ')');
  var days = tripDayCount(trip);
  for(var d = 1; d <= days; d++){
    var items = itemsOfDay(trip, d);
    if(!items.length) continue;
    var iso = dateOfDay(trip, d);
    lines.push('');
    lines.push('■ ' + d + '일차' + (iso ? ' (' + fmtDateShort(iso) + ')' : ''));
    items.forEach(function(it){
      var cur = it.cur || trip.currency;
      lines.push('· ' + (it.time ? it.time + ' ' : '') + (CAT_ICON[it.cat] || '📍') + ' ' + (it.title || it.place));
      if(it.place && it.place !== it.title) lines.push('  📍 ' + it.place);
      if(it.transport || it.transportNote) lines.push('  🚕 ' + [it.transport, it.transportNote].filter(Boolean).join(' · '));
      if(it.cost > 0) lines.push('  💳 ' + fmtCur(it.cost, cur) + (cur !== 'KRW' ? ' (≈ ' + fmtWon(itemKRW(trip, it)) + ')' : ''));
      if(it.memo) lines.push('  📝 ' + it.memo);
      (it.menu || []).forEach(function(m){
        var line = (m.price || 0) * (m.qty || 1);
        lines.push('  🍽️ ' + m.name + (m.qty > 1 ? ' ×' + m.qty : '') + (line > 0 ? ' ' + fmtCur(line, cur) : '') + (m.note ? ' — ' + m.note : ''));
      });
    });
  }
  var cs = checkStats(trip);
  if(cs.total) lines.push('', '✅ 준비물 ' + cs.done + '/' + cs.total + ' 완료');
  lines.push('', '— 여행 보드에서 공유');
  return lines.join('\n');
}

/* ------------------------------ 사진 포함 자기완결형 일정표 HTML ------------------------------ */
var SHARE_DOC_CSS =
  '*{box-sizing:border-box}html,body{margin:0;max-width:100%;overflow-x:clip}' +
  'body{background:#f2f7fc;color:#0f2742;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",Roboto,sans-serif;font-size:15px;line-height:1.55;letter-spacing:-.01em}' +
  '.wrap{max-width:860px;margin:0 auto;padding:18px 14px 48px}' +
  '.hero{background:linear-gradient(135deg,#0b2545 0%,#123a6b 52%,#1c4f8a 100%);color:#fff;border-radius:20px;padding:22px 20px;box-shadow:0 18px 44px rgba(11,37,69,.22)}' +
  '.pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}' +
  '.pill{display:inline-flex;align-items:center;max-width:100%;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.2);font-size:11.5px;font-weight:800;color:#e8f6ff;overflow-wrap:anywhere}' +
  '.hero h1{margin:0 0 6px;font-size:25px;line-height:1.2;letter-spacing:-.04em;overflow-wrap:anywhere}' +
  '.hero .sub{margin:0;color:#cfe3f7;font-size:13px;overflow-wrap:anywhere}' +
  '.hero .memo{margin:8px 0 0;color:#e8f6ff;font-size:12.5px;background:rgba(255,255,255,.1);border-radius:10px;padding:7px 10px;overflow-wrap:anywhere}' +
  '.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}' +
  '.stat{background:#fff;border:1px solid #dbe6f2;border-radius:16px;padding:12px 14px;min-width:0;overflow-wrap:anywhere}' +
  '.stat span{display:block;font-size:11.5px;color:#5b7189;font-weight:700}' +
  '.stat b{display:block;font-size:19px;letter-spacing:-.04em;margin:2px 0}' +
  '.stat small{display:block;font-size:11px;color:#5b7189}' +
  '.day{margin-top:16px}' +
  '.day-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 2px 10px}' +
  '.dnum{display:inline-flex;align-items:center;padding:4px 12px;border-radius:999px;background:linear-gradient(135deg,#0b2545,#1c4f8a);color:#fff;font-weight:800;font-size:12.5px}' +
  '.ddate{font-size:13px;font-weight:700;color:#123a6b}' +
  '.dcount{font-size:12px;color:#5b7189}' +
  '.item{background:#fff;border:1px solid #dbe6f2;border-radius:16px;padding:13px 14px;margin-bottom:10px;box-shadow:0 1px 2px rgba(15,39,66,.05),0 8px 24px rgba(15,39,66,.05);overflow-wrap:anywhere}' +
  '.it-h{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:5px}' +
  '.time{font-weight:800;font-size:12.5px;background:#e0f2fe;color:#0369a1;padding:2px 8px;border-radius:8px}' +
  '.cat{font-size:11.5px;font-weight:800;background:#eef2f6;color:#475569;padding:2px 8px;border-radius:8px}' +
  '.it-h h3{margin:0;font-size:15.5px;letter-spacing:-.025em;overflow-wrap:anywhere}' +
  '.line{margin:3px 0 0;font-size:12.5px;color:#5b7189;overflow-wrap:anywhere}' +
  '.line.cost{color:#0f2742;font-weight:800}' +
  '.line small{color:#5b7189;font-weight:700}' +
  '.memo-line{margin:7px 0 0;font-size:12.5px;color:#5b7189;background:#f7fafd;border-radius:10px;padding:7px 10px;white-space:pre-wrap;overflow-wrap:anywhere}' +
  '.menu{margin-top:8px;border:1px dashed #e8c9a3;background:#fffaf4;border-radius:12px;padding:9px 10px}' +
  '.menu b{display:block;font-size:12px;margin-bottom:3px}' +
  '.mrow{display:flex;flex-wrap:wrap;gap:3px 8px;font-size:12.5px;padding:2px 0}' +
  '.mrow .mp{font-weight:800}' +
  '.mrow .mnote{color:#8a5a2a;font-size:11.5px}' +
  '.photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:10px}' +
  '.photos figure{margin:0;border-radius:12px;overflow:hidden;border:1px solid #dbe6f2;background:#f8fbff;aspect-ratio:4/3}' +
  '.photos img{display:block;width:100%;height:100%;object-fit:cover}' +
  '.card{background:#fff;border:1px solid #dbe6f2;border-radius:16px;padding:15px 16px;margin-top:16px;box-shadow:0 1px 2px rgba(15,39,66,.05),0 8px 24px rgba(15,39,66,.05);overflow-wrap:anywhere}' +
  '.card h2{margin:0 0 10px;font-size:16px}' +
  '.card h2 small{font-size:11.5px;color:#5b7189;font-weight:700}' +
  '.bars{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}' +
  '.brow{display:grid;grid-template-columns:74px minmax(0,1fr) auto;gap:8px;align-items:center;font-size:12px}' +
  '.bl{color:#5b7189;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  '.btrack{height:9px;border-radius:999px;background:#eef3f8;overflow:hidden}' +
  '.bfill{display:block;height:100%;border-radius:999px}' +
  '.bv{font-weight:800;white-space:nowrap}' +
  '.bv small{color:#5b7189;font-weight:700}' +
  '.cost-tbl{width:100%;border-collapse:collapse;font-size:12.5px}' +
  '.cost-tbl td{padding:6px 0;border-top:1px solid #eaf1f8}' +
  '.cost-tbl td.amt{text-align:right;font-weight:800;white-space:nowrap}' +
  '.cost-tbl td small{color:#5b7189;font-weight:700;font-size:11px}' +
  '.ckcat{margin-top:8px}' +
  '.ckcat>b{display:block;font-size:12.5px;margin-bottom:3px}' +
  '.ckrow{display:flex;gap:6px;font-size:12.5px;padding:2px 0;overflow-wrap:anywhere}' +
  '.ckrow.done{color:#5b7189}' +
  '.foot{margin-top:22px;text-align:center;font-size:11.5px;color:#8698ad}' +
  '@media (max-width:520px){.stats{grid-template-columns:minmax(0,1fr)}.hero h1{font-size:21px}.photos{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
  '@media print{body{background:#fff}.hero{box-shadow:none}.item,.card{box-shadow:none;break-inside:avoid}}';

function buildShareHtml(trip, photoUrls, sharedAt){
  photoUrls = photoUrls || {};
  var nd = nightsDays(trip), tt = tripTotals(trip), bd = costBreakdown(trip), cs = checkStats(trip);
  var dateTxt = trip.startDate ? (fmtDateFull(trip.startDate) + (trip.endDate ? ' ~ ' + fmtDateFull(trip.endDate) : '')) : '날짜 미정';
  var loc = [trip.destination, trip.country].filter(Boolean).join(', ') || '여행지 미정';
  var pills = ['📍 ' + loc, '👥 ' + trip.people + '명'];
  if(tripStyleText(trip)) pills.push('✨ ' + tripStyleText(trip));
  var html = '';
  html += '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">';
  html += '<meta name="viewport" content="width=device-width, initial-scale=1">';
  html += '<meta name="robots" content="noindex,nofollow">';
  html += '<title>' + esc((trip.name || '여행') + ' 일정표') + '</title>';
  html += '<style>' + SHARE_DOC_CSS + '</style></head><body><div class="wrap">';
  html += '<header class="hero"><div class="pills">' + pills.map(function(p){ return '<span class="pill">' + esc(p) + '</span>'; }).join('') + '</div>' +
    '<h1>' + esc(trip.name) + '</h1>' +
    '<p class="sub">🗓️ ' + esc(dateTxt) + ' · ' + nd.nights + '박 ' + nd.days + '일</p>' +
    (trip.memo ? '<p class="memo">📝 ' + esc(trip.memo) + '</p>' : '') + '</header>';
  html += '<div class="stats">' +
    '<div class="stat"><span>총 예상 비용</span><b>' + fmtWon(tt.total) + '</b><small>필수 ' + fmtWon(tt.essential) + ' + 현장 ' + fmtWon(tt.schedule) + '</small></div>' +
    '<div class="stat"><span>1인당 비용</span><b>' + fmtWon(tt.perPerson) + '</b><small>' + trip.people + '명 기준</small></div>' +
    '<div class="stat"><span>일정</span><b>' + trip.items.length + '개</b><small>' + nd.nights + '박 ' + nd.days + '일</small></div>' +
    '</div>';
  var days = tripDayCount(trip);
  for(var d = 1; d <= days; d++){
    var items = itemsOfDay(trip, d);
    if(!items.length) continue;
    var iso = dateOfDay(trip, d);
    var sum = items.reduce(function(a, it){ return a + itemKRW(trip, it); }, 0);
    html += '<section class="day"><div class="day-h"><span class="dnum">' + d + '일차</span>' + (iso ? '<span class="ddate">' + fmtDateShort(iso) + '</span>' : '') +
      '<span class="dcount">' + items.length + '개 일정' + (sum > 0 ? ' · 현장 비용 ' + fmtWon(sum) : '') + '</span></div>';
    items.forEach(function(it){
      var cur = it.cur || trip.currency;
      html += '<article class="item"><div class="it-h">' + (it.time ? '<span class="time">' + esc(it.time) + '</span>' : '') +
        '<span class="cat">' + (CAT_ICON[it.cat] || '📍') + ' ' + esc(it.cat) + '</span><h3>' + esc(it.title) + '</h3></div>';
      if(it.place && it.place !== it.title) html += '<p class="line">📍 ' + esc(it.place) + '</p>';
      if(it.transport || it.transportNote) html += '<p class="line">' + (TRANSPORT_ICON[it.transport] || '🧭') + ' ' + esc([it.transport, it.transportNote].filter(Boolean).join(' · ')) + '</p>';
      if(it.cost > 0) html += '<p class="line cost">💳 ' + esc(fmtCur(it.cost, cur)) + (cur !== 'KRW' ? ' <small>≈ ' + fmtWon(itemKRW(trip, it)) + '</small>' : '') + '</p>';
      if(it.memo) html += '<p class="memo-line">📝 ' + esc(it.memo) + '</p>';
      if(it.menu && it.menu.length){
        html += '<div class="menu"><b>🍽️ 메뉴</b>' + it.menu.map(function(m){
          var line = (m.price || 0) * (m.qty || 1);
          return '<div class="mrow"><span>' + esc(m.name) + (m.qty > 1 ? ' ×' + m.qty : '') + '</span>' +
            (line > 0 ? '<span class="mp">' + esc(fmtCur(line, cur)) + '</span>' : '') +
            (m.note ? '<span class="mnote">' + esc(m.note) + '</span>' : '') + '</div>';
        }).join('') + '</div>';
      }
      var phs = (it.photos || []).map(function(p){
        return photoUrls[p.id] ? '<figure><img src="' + photoUrls[p.id] + '" alt="' + esc(p.name || '일정 사진') + '"></figure>' : '';
      }).join('');
      if(phs) html += '<div class="photos">' + phs + '</div>';
      html += '</article>';
    });
    html += '</section>';
  }
  html += '<section class="card"><h2>💰 비용 요약</h2>';
  if(bd.rows.length){
    html += '<div class="bars">' + bd.rows.map(function(r){
      return '<div class="brow"><span class="bl">' + esc(r.name) + '</span><span class="btrack"><span class="bfill" style="width:' + Math.max(2, r.pct) + '%;background:' + r.color + '"></span></span><span class="bv">' + fmtWon(r.amount) + ' <small>' + r.pct + '%</small></span></div>';
    }).join('') + '</div>';
  }
  html += '<table class="cost-tbl"><tbody>';
  (trip.costs || []).forEach(function(c){
    if(c.included === false) return;
    html += '<tr><td>' + esc(c.icon || '💳') + ' ' + esc(c.label) + '</td><td class="amt">' + fmtWon(c.amount) + (c.status === '결제완료' ? ' <small>결제완료</small>' : '') + '</td></tr>';
  });
  html += '</tbody></table></section>';
  if(cs.total){
    html += '<section class="card"><h2>✅ 준비물 <small>' + cs.done + ' / ' + cs.total + ' 완료</small></h2>';
    CHECK_CATS.forEach(function(cat){
      var rows = (trip.checklist || []).filter(function(c){ return c.cat === cat; });
      if(!rows.length) return;
      html += '<div class="ckcat"><b>' + (CHECK_CAT_ICON[cat] || '') + ' ' + esc(cat) + '</b>' + rows.map(function(c){
        return '<div class="ckrow' + (c.done ? ' done' : '') + '"><span>' + (c.done ? '☑️' : '⬜') + '</span><span>' + esc(c.text) + '</span></div>';
      }).join('') + '</div>';
    });
    html += '</section>';
  }
  var whenTxt = '';
  if(sharedAt){ try{ whenTxt = ' · ' + esc(fmtDateFull(toISO(new Date(sharedAt)))); }catch(e){} }
  html += '<footer class="foot">여행 보드에서 공유한 읽기 전용 일정표' + whenTxt + '</footer>';
  html += '</div></body></html>';
  return html;
}

/* ------------------------------ 공유 모달 ------------------------------ */
function shareOptHintHtml(trip, m){
  var pc = sharePhotoCount(trip);
  if(!pc) return '이 여행에는 일정에 첨부된 사진이 없어요. 사진 없이 <b>읽기 전용 링크</b>로 공유합니다.';
  if(m.includePhotos) return '사진 ' + pc + '장을 담은 <b>일정표 HTML 파일</b>을 만들어 카카오톡 등으로 바로 보내거나 저장할 수 있어요. (링크 대신 파일로 공유)';
  return '체크를 끄면 사진은 빼고 일정·비용·준비물만 담은 <b>읽기 전용 링크</b>로 공유합니다.';
}
function shareResultHtml(trip, m){
  var pc = sharePhotoCount(trip);
  var inc = !!m.includePhotos && pc > 0;
  if(inc){
    if(m.htmlState === 'ok' && m.htmlFile){
      var included = (m.htmlPhotos || 0), total = (m.htmlTotalPhotos != null ? m.htmlTotalPhotos : pc);
      return '<div class="share-result"><h4>📄 사진 포함 일정표 파일 <span class="badge green">사진 ' + included + '장 포함</span></h4>' +
        '<div class="share-file-card"><span class="sf-ico" aria-hidden="true">📄</span><span class="grow"><b>' + esc(m.htmlName) + '</b><small>첨부 사진 ' + included + '/' + total + '장 · 약 ' + fmtSize(m.htmlSize || 0) + ' · 읽기 전용 HTML' + (m.htmlMissing ? ' · 찾지 못한 사진 ' + m.htmlMissing + '장 제외' : '') + '</small></span></div>' +
        '<div class="share-actions">' +
          '<button class="btn share-cta" type="button" data-act="share-html-native">💬 일정표 파일 카톡·앱으로 공유</button>' +
          '<button class="btn ghost sm" type="button" data-act="share-html-save">⬇️ 일정표 파일(.html) 저장</button>' +
        '</div>' +
        '<div class="share-tip">받은 사람은 앱 설치 없이 브라우저에서 바로 열 수 있어요. 사진은 파일 안에만 담겨 있으며 서버로 전송되지 않습니다.</div>' +
      '</div>';
    }
    if(m.htmlState === 'err'){
      return '<div class="share-result"><div class="ai-status err">⚠️ <div class="grow"><b>일정표 파일을 만들지 못했습니다.</b><br>' + esc(m.htmlErr || '') + '</div></div>' +
        '<div class="share-actions"><button class="btn soft sm" type="button" data-act="share-html-save">다시 시도</button></div></div>';
    }
    return '<div class="share-result"><div class="row"><span class="share-spinner"></span><span class="small muted">사진 ' + pc + '장을 담아 일정표 파일을 만드는 중…</span></div></div>';
  }
  var linkReady = !!m.link;
  var longNote = (linkReady && m.link.length > 6000)
    ? '<div class="share-tip warn">링크가 깁니다(' + NF(m.link.length) + '자). 카카오톡 등 일부 앱에서 긴 링크가 잘릴 수 있으니, 잘릴 때는 <b>첨부 사진도 함께 공유</b>(일정표 파일)나 카톡용 텍스트를 이용하세요.</div>'
    : '';
  var body = '<div class="share-result"><h4>🔗 읽기 전용 공유 링크 <span class="badge ' + (pc > 0 ? 'amber' : 'gray') + '">사진 미포함</span></h4>';
  if(m.linkState === 'err') body += '<div class="ai-status err">⚠️ <div class="grow">' + esc(m.linkErr || '링크를 만들지 못했습니다.') + '</div></div>';
  body += '<div class="share-link-row"><input type="text" id="shLinkInput" readonly value="' + esc(m.link || '') + '" placeholder="' + (m.linkState === 'busy' ? '링크 만드는 중…' : '공유 링크') + '" aria-label="공유 링크"></div>' + longNote +
    '<div class="share-actions">' +
      '<button class="btn share-cta" type="button" data-act="share-native"' + (m.linkState === 'busy' ? ' disabled' : '') + '>💬 카카오톡·앱으로 바로 공유</button>' +
      '<button class="btn ghost sm" type="button" data-act="share-copy-link"' + (m.linkState === 'busy' ? ' disabled' : '') + '>🔗 링크 복사</button>' +
    '</div>' +
    '<div class="share-tip">링크를 받은 사람은 앱 설치·로그인 없이 브라우저에서 읽기 전용으로 볼 수 있어요. 내 여행보드 데이터는 바뀌지 않습니다.</div></div>';
  return body;
}
function shareTextBoxHtml(trip){
  return '<div class="share-text-box"><h4 style="font-size:13px;margin-bottom:7px">💬 카톡용 텍스트</h4>' +
    '<div class="share-actions" style="margin-top:0">' +
      '<button class="btn share-cta-soft" type="button" data-act="share-text-native">💬 텍스트 카톡·앱으로 공유</button>' +
      '<button class="btn ghost sm" type="button" data-act="share-text-copy">📋 텍스트 복사</button>' +
    '</div>' +
    '<pre class="share-text-preview" id="shTextPreview">' + esc(buildShareText(trip)) + '</pre></div>';
}
function modalShare(){
  var m = MODAL.data;
  var trip = tripById(m.tripId) || getTrip();
  if(!trip){
    return modalShell({ emo:'📤', title:'여행 공유', size:'lg', body:'<p class="small muted">공유할 여행을 찾지 못했습니다.</p>',
      foot:'<button class="btn ghost" type="button" data-act="modal-close">닫기</button>' });
  }
  var pc = sharePhotoCount(trip), nd = nightsDays(trip), tt = tripTotals(trip);
  var inc = !!m.includePhotos && pc > 0;
  var loc = [trip.destination, trip.country].filter(Boolean).join(' · ') || '여행지 미정';
  var subMeta = esc(loc) + (trip.startDate ? ' · ' + fmtDateShort(trip.startDate) + (trip.endDate ? '~' + fmtDateShort(trip.endDate) : '') : '') + ' · ' + nd.nights + '박 ' + nd.days + '일 · ' + trip.people + '명';
  var body =
    '<div class="share-trip-card"><b>' + esc(trip.name) + '</b><small>' + subMeta + '</small>' +
      '<div class="share-trip-stats">' +
        '<span class="badge navy">일정 ' + trip.items.length + '개</span>' +
        '<span class="badge ' + (pc ? 'navy' : 'gray') + '">첨부 사진 ' + pc + '장</span>' +
        '<span class="badge green">총 예상 비용 ' + fmtWon(tt.total) + '</span>' +
      '</div></div>' +
    '<div class="share-opt' + (pc ? '' : ' disabled') + '">' +
      '<label class="share-opt-row">' +
        '<input type="checkbox" id="shPhoto"' + (inc ? ' checked' : '') + (pc ? '' : ' disabled') + '>' +
        '<span class="grow"><b>📷 첨부 사진도 함께 공유</b><small>' + (pc ? '현재 이 여행 일정에 첨부된 사진은 ' + pc + '장입니다.' : '이 여행 일정에는 첨부된 사진이 없습니다.') + '</small></span>' +
        '<span class="badge ' + (pc ? 'navy' : 'gray') + '">첨부 사진 ' + pc + '장</span>' +
      '</label>' +
      '<div class="hint" id="shOptHint">' + shareOptHintHtml(trip, m) + '</div>' +
    '</div>' +
    '<div id="shResult">' + shareResultHtml(trip, m) + '</div>' +
    shareTextBoxHtml(trip) +
    '<div class="share-privacy">🔒 GitHub 토큰·AI API 키·자료함의 원본 파일·개인정보는 공유 내용에 절대 포함되지 않습니다.</div>';
  return modalShell({ emo:'📤', title:'여행 공유', sub:'공유할 내용을 고르세요 — 사진 포함 여부만 선택하면 됩니다', size:'lg', body:body,
    foot:'<span class="left-note">공유해도 내 여행보드 데이터는 그대로 유지됩니다</span><button class="btn ghost" type="button" data-act="modal-close">닫기</button>' });
}
function openShareModal(tripId){
  var trip = tripById(tripId) || getTrip();
  if(!trip){ toast('먼저 여행을 만들어 주세요.', 'warn'); return; }
  var pc = sharePhotoCount(trip);
  MODAL = { kind:'share', data:{
    tripId: trip.id, includePhotos:false, link:'', linkState:'idle', linkErr:'', linkBusy:null,
    html:null, htmlFile:null, htmlName:'', htmlSize:0, htmlPhotos:0, htmlTotalPhotos:0, htmlMissing:0, htmlState:'idle', htmlErr:'', htmlBusy:null
  } };
  document.body.classList.add('has-modal');
  renderModal();
  document.body.style.overflow = 'hidden';
  ensureShareLink();
}
function refreshShareResultDom(){
  if(!MODAL || MODAL.kind !== 'share') return;
  var m = MODAL.data, trip = tripById(m.tripId) || getTrip();
  if(!trip) return;
  var r = $('#shResult'); if(r) r.innerHTML = shareResultHtml(trip, m);
  var hint = $('#shOptHint'); if(hint) hint.innerHTML = shareOptHintHtml(trip, m);
  var cb = $('#shPhoto'); if(cb) cb.checked = !!(m.includePhotos && sharePhotoCount(trip) > 0);
}
function toggleSharePhoto(on){
  if(!MODAL || MODAL.kind !== 'share') return;
  var m = MODAL.data, trip = tripById(m.tripId) || getTrip();
  if(!trip) return;
  var pc = sharePhotoCount(trip);
  m.includePhotos = !!on && pc > 0;
  if(m.includePhotos) ensureShareHtml(); else ensureShareLink();
  renderModal();
}
function ensureShareLink(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null;
  if(!m) return Promise.resolve('');
  if(m.link) return Promise.resolve(m.link);
  if(m.linkBusy) return m.linkBusy;
  var trip = tripById(m.tripId) || getTrip();
  if(!trip) return Promise.resolve('');
  m.linkState = 'busy'; m.linkErr = '';
  var p = buildShareLink(trip).then(function(link){
    m.link = link; m.linkState = 'ok'; m.linkBusy = null;
    refreshShareResultDom();
    return link;
  }, function(e){
    m.linkState = 'err'; m.linkErr = (e && e.message) || '링크를 만들지 못했습니다.'; m.linkBusy = null;
    refreshShareResultDom();
    return '';
  });
  m.linkBusy = p;
  return p;
}
function ensureShareHtml(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null;
  if(!m) return Promise.resolve(null);
  var trip = tripById(m.tripId) || getTrip();
  if(!trip) return Promise.resolve(null);
  if(m.html && m.htmlFile) return Promise.resolve(m.htmlFile);
  if(m.htmlBusy) return m.htmlBusy;
  m.htmlState = 'busy'; m.htmlErr = '';
  var job = (async function(){
    try{
      var photos = await collectSharePhotos(trip);
      var html = buildShareHtml(trip, photos.urls, now());
      var name = shareFileBaseName(trip);
      var file = new File([html], name, { type:'text/html' });
      m.html = html; m.htmlFile = file; m.htmlName = name; m.htmlSize = file.size;
      m.htmlPhotos = Object.keys(photos.urls).length; m.htmlTotalPhotos = photos.total; m.htmlMissing = photos.missing;
      m.htmlState = 'ok'; m.htmlBusy = null;
      refreshShareResultDom();
      return file;
    }catch(e){
      m.htmlState = 'err'; m.htmlErr = (e && e.message) || '일정표 파일을 만들지 못했습니다.'; m.htmlBusy = null;
      refreshShareResultDom();
      return null;
    }
  })();
  m.htmlBusy = job;
  return job;
}

/* ------------------------------ 복사 · 공유 동작 ------------------------------ */
async function shareCopyText(text, okMsg){
  if(!text) return false;
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      await navigator.clipboard.writeText(text);
      toast(okMsg, 'ok');
      return true;
    }
  }catch(e){ /* 아래 폴백 */ }
  try{
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta); ta.select();
    try{ ta.setSelectionRange(0, ta.value.length); }catch(e){}
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if(ok){ toast(okMsg, 'ok'); return true; }
  }catch(e2){}
  toast('클립보드에 복사하지 못했습니다. 내용을 길게 눌러 직접 복사해 주세요.', 'warn');
  return false;
}
async function copyShareLink(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null; if(!m) return;
  var link = await ensureShareLink();
  if(!link){ toast(m.linkErr || '공유 링크를 만들지 못했습니다.', 'err'); return; }
  var inp = $('#shLinkInput'); if(inp){ try{ inp.focus(); inp.select(); }catch(e){} }
  await shareCopyText(link, '공유 링크를 복사했습니다.');
}
async function nativeShareLink(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null; if(!m) return;
  var link = await ensureShareLink();
  if(!link){ toast(m.linkErr || '공유 링크를 만들지 못했습니다.', 'err'); return; }
  var trip = tripById(m.tripId) || getTrip();
  if(navigator.share){
    try{
      await navigator.share({ title: (trip ? trip.name : '여행 일정') + ' — 여행 보드', text: (trip ? trip.name : '여행') + ' 일정을 공유합니다.', url: link });
      return;
    }catch(e){ if(e && e.name === 'AbortError') return; }
  }
  await shareCopyText(link, '이 브라우저는 바로 공유를 지원하지 않아 링크를 복사했습니다.');
}
async function copyShareText(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null; if(!m) return;
  var trip = tripById(m.tripId) || getTrip(); if(!trip) return;
  await shareCopyText(buildShareText(trip), '카톡용 텍스트를 복사했습니다.');
}
async function nativeShareText(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null; if(!m) return;
  var trip = tripById(m.tripId) || getTrip(); if(!trip) return;
  var txt = buildShareText(trip);
  if(navigator.share){
    try{
      await navigator.share({ title: (trip.name || '여행') + ' 일정', text: txt });
      return;
    }catch(e){ if(e && e.name === 'AbortError') return; }
  }
  await shareCopyText(txt, '이 브라우저는 바로 공유를 지원하지 않아 카톡용 텍스트를 복사했습니다.');
}
function shareTriggerDownload(file, name, msg){
  var url = URL.createObjectURL(file);
  var a = document.createElement('a');
  a.href = url; a.download = name || '일정표.html';
  document.body.appendChild(a); a.click();
  setTimeout(function(){ try{ document.body.removeChild(a); URL.revokeObjectURL(url); }catch(e){} }, 1500);
  toast(msg || ('일정표 파일(' + (name || '일정표.html') + ')을 저장했습니다.'), 'ok');
}
function saveShareHtml(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null; if(!m) return;
  ensureShareHtml().then(function(file){
    if(!file){ toast(m.htmlErr || '일정표 파일을 만들지 못했습니다.', 'err'); return; }
    shareTriggerDownload(file, m.htmlName);
  });
}
async function nativeShareHtml(){
  var m = MODAL && MODAL.kind === 'share' ? MODAL.data : null; if(!m) return;
  var file = await ensureShareHtml();
  if(!file){ toast(m.htmlErr || '일정표 파일을 만들지 못했습니다.', 'err'); return; }
  var trip = tripById(m.tripId) || getTrip();
  var canFiles = false;
  try{ canFiles = !!(navigator.canShare && navigator.canShare({ files: [file] })); }catch(e){ canFiles = false; }
  if(canFiles && navigator.share){
    try{
      await navigator.share({ files: [file], title: (trip ? trip.name : '여행') + ' 일정표', text: (trip ? trip.name : '여행') + ' 일정표입니다.' });
      return;
    }catch(e){ if(e && e.name === 'AbortError') return; }
  }
  shareTriggerDownload(file, m.htmlName, '이 브라우저는 파일 바로 공유를 지원하지 않아 일정표 파일을 대신 저장했습니다.');
}

/* ------------------------------ #share= 읽기 전용 화면 ------------------------------ */
function shareReadItemHtml(trip, it){
  var krw = itemKRW(trip, it), cur = it.cur || trip.currency;
  var meta = [];
  if(it.transport) meta.push('<span class="m">' + (TRANSPORT_ICON[it.transport] || '🧭') + ' <b>' + esc(it.transport) + '</b>' + (it.transportNote ? ' · ' + esc(it.transportNote) : '') + '</span>');
  else if(it.transportNote) meta.push('<span class="m">🧭 ' + esc(it.transportNote) + '</span>');
  if(it.cost > 0) meta.push('<span class="tl-cost">' + fmtCur(it.cost, cur) + (cur !== 'KRW' ? ' <small>≈ ' + fmtWon(krw) + '</small>' : '') + '</span>');
  var menuHtml = '';
  if(it.menu && it.menu.length){
    menuHtml = '<div class="menu-box"><div class="mh">🍽️ 메뉴 <span class="muted" style="font-weight:600">' + it.menu.length + '개</span></div>' + it.menu.map(function(m){
      var line = (m.price || 0) * (m.qty || 1);
      return '<div class="menu-row menu-row-wrap"><span class="mn">' + esc(m.name) + '</span>' +
        (m.qty > 1 ? '<span class="mq">×' + m.qty + '</span>' : '') +
        (line > 0 ? '<span class="mp">' + fmtCur(line, cur) + '</span>' : '') +
        (m.note ? '<span class="mnote">' + esc(m.note) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  return '<div class="tl-item" data-cat="' + esc(it.cat) + '">' +
    '<div class="tl-top">' + (it.time ? '<span class="tl-time">' + esc(it.time) + '</span>' : '') +
      '<span class="cat-badge" data-cat="' + esc(it.cat) + '">' + (CAT_ICON[it.cat] || '📍') + ' ' + esc(it.cat) + '</span>' +
      '<span class="tl-title grow">' + esc(it.title) + '</span></div>' +
    '<div class="tl-meta"><span class="tl-place">📍 ' + esc(it.place || it.title) + '</span></div>' +
    (meta.length ? '<div class="tl-meta">' + meta.join('') + '</div>' : '') +
    (it.memo ? '<div class="tl-memo">' + esc(it.memo) + '</div>' : '') + menuHtml + '</div>';
}
function shareViewHtml(trip){
  var nd = nightsDays(trip), tt = tripTotals(trip), bd = costBreakdown(trip), cs = checkStats(trip);
  var styleTxt = tripStyleText(trip);
  var dateTxt = trip.startDate ? (fmtDateFull(trip.startDate) + (trip.endDate ? ' ~ ' + fmtDateFull(trip.endDate) : '')) : '날짜 미정';
  var loc = [trip.destination, trip.country].filter(Boolean).join(', ') || '여행지 미정';
  var h = '<div class="stack share-view">';
  h += '<section class="hero"><div class="hero-in"><div class="hero-main">' +
      '<div class="hero-kicker"><span class="hero-pill green">📍 ' + esc(loc) + '</span>' +
        (styleTxt ? '<span class="hero-pill">✨ ' + esc(styleTxt) + '</span>' : '') +
        '<span class="hero-pill">👥 ' + trip.people + '명</span></div>' +
      '<h1>' + esc(trip.name) + '</h1>' +
      '<div class="hero-sub"><span>🗓️ <b>' + esc(dateTxt) + '</b></span><span><b>' + nd.nights + '박 ' + nd.days + '일</b></span>' +
        (trip.memo ? '<span>📝 ' + esc(trip.memo) + '</span>' : '') + '</div>' +
    '</div></div></section>';

  if(SHARE.photoCount > 0){
    h += '<div class="share-note">📷 <span>이 링크에는 첨부 사진 <b>' + SHARE.photoCount + '장</b>이 포함되지 않았습니다. (사진은 일정표 파일로 공유됩니다.)</span></div>';
  }

  h += '<div class="stat-grid">' +
    '<div class="stat"><div class="s-top"><span class="s-ico">💳</span>총 예상 비용</div><div class="s-val">' + fmtWon(tt.total) + '</div><div class="s-sub">필수 ' + fmtWonShort(tt.essential) + ' + 현장 ' + fmtWonShort(tt.schedule) + '</div></div>' +
    '<div class="stat emerald"><div class="s-top"><span class="s-ico">👥</span>1인당 비용</div><div class="s-val">' + fmtWon(tt.perPerson) + '</div><div class="s-sub">' + trip.people + '명 기준</div></div>' +
    '<div class="stat navy"><div class="s-top"><span class="s-ico">🗓️</span>일정</div><div class="s-val">' + trip.items.length + '<span class="unit">개 항목</span></div><div class="s-sub">' + nd.nights + '박 ' + nd.days + '일</div></div>' +
    '<div class="stat amber"><div class="s-top"><span class="s-ico">✅</span>준비물</div><div class="s-val">' + cs.done + '<span class="unit">/ ' + cs.total + '</span></div><div class="s-sub">' + (cs.total ? cs.pct + '% 완료' : '체크리스트 없음') + '</div></div>' +
  '</div>';

  /* 일정 */
  h += '<div class="card"><div class="sec-head"><h3>🗓️ 여행 일정</h3><span class="cap">' + trip.items.length + '개 항목</span></div>';
  var days = tripDayCount(trip);
  var any = false;
  for(var d = 1; d <= days; d++){
    var items = itemsOfDay(trip, d);
    if(!items.length) continue;
    any = true;
    var iso = dateOfDay(trip, d);
    var sum = items.reduce(function(a, it){ return a + itemKRW(trip, it); }, 0);
    h += '<div class="day-group"><div class="day-head"><span class="day-num">' + d + '일차</span>' +
      (iso ? '<span class="day-date">' + fmtDateShort(iso) + '</span>' : '') +
      '<span class="day-theme">' + items.length + '개 일정</span>' +
      (sum > 0 ? '<span class="day-sum">현장 비용 ' + fmtWon(sum) + '</span>' : '') + '</div>' +
      '<div class="tl">' + items.map(function(it){ return shareReadItemHtml(trip, it); }).join('') + '</div></div>';
  }
  if(!any) h += '<p class="small muted">등록된 일정이 없습니다.</p>';
  h += '</div>';

  /* 비용 */
  h += '<div class="card"><div class="sec-head"><h3>💰 비용 요약</h3><span class="cap">총 ' + fmtWon(tt.total) + ' · 1인당 ' + fmtWon(tt.perPerson) + '</span></div>';
  if(bd.rows.length){
    h += '<div class="stackbar">' + bd.rows.map(function(r){ return '<span style="width:' + r.pct + '%;background:' + r.color + '" title="' + esc(r.name) + '"></span>'; }).join('') + '</div>';
    h += '<div class="bars">' + bd.rows.slice(0, 8).map(function(r){
      return '<div class="bar-row"><span class="bl">' + esc(r.name) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + Math.max(2, r.pct) + '%;background:' + r.color + ';display:block"></span></span><span class="bv">' + fmtWon(r.amount) + '<small>' + r.pct + '%</small></span></div>';
    }).join('') + '</div>';
  } else {
    h += '<p class="small muted">등록된 비용이 없습니다.</p>';
  }
  var incCosts = (trip.costs || []).filter(function(c){ return c.included !== false && c.amount > 0; });
  if(incCosts.length){
    h += '<div class="share-cost-list">' + incCosts.map(function(c){
      return '<div class="share-cost-row"><span class="grow">' + esc(c.icon || '💳') + ' ' + esc(c.label) + '</span><b>' + fmtWon(c.amount) + '</b></div>';
    }).join('') + '</div>';
  }
  h += '</div>';

  /* 준비물 */
  if(cs.total){
    h += '<div class="card"><div class="sec-head"><h3>✅ 준비물 체크리스트</h3><span class="cap">' + cs.done + ' / ' + cs.total + ' 완료</span></div>';
    CHECK_CATS.forEach(function(cat){
      var rows = (trip.checklist || []).filter(function(c){ return c.cat === cat; });
      if(!rows.length) return;
      h += '<div class="share-ck-cat"><b>' + (CHECK_CAT_ICON[cat] || '') + ' ' + esc(cat) + '</b><div class="share-chk">' +
        rows.map(function(c){
          return '<div class="share-chk-row' + (c.done ? ' done' : '') + '"><span>' + (c.done ? '☑️' : '⬜') + '</span><span>' + esc(c.text) + '</span></div>';
        }).join('') + '</div></div>';
    });
    h += '</div>';
  }

  h += '<p class="about share-foot">📤 여행 보드에서 공유된 읽기 전용 일정표입니다.' + (SHARE.sharedAt ? ' 공유 시각 ' + esc(fmtWhen(SHARE.sharedAt)) : '') + '</p>';
  h += '</div>';
  return h;
}
function renderSharePage(){
  var app = $('#app'); if(!app) return;
  var h = '<div class="page share-page">';
  h += '<div class="share-banner" role="status"><span class="sb-ico" aria-hidden="true">📤</span><div class="grow"><b>📤 공유된 여행 일정 (읽기 전용)</b>' +
    '<small>공유받은 일정은 내 여행보드 데이터에 영향을 주지 않아요. 필요하면 내 여행보드로 가져올 수 있어요.</small></div></div>';
  h += '<div class="share-bar-actions"><button class="btn primary" type="button" data-act="share-import">📥 내 여행보드에 가져오기</button>' +
    '<button class="btn ghost" type="button" data-act="share-exit">내 여행보드로 돌아가기</button></div>';
  if(SHARE.state === 'loading'){
    h += '<div class="card"><div class="row"><span class="share-spinner"></span><span class="small muted">공유된 일정을 불러오는 중…</span></div></div>';
  } else if(SHARE.state === 'error'){
    h += '<div class="card"><div class="ai-status err">⚠️ <div class="grow"><b>공유 링크를 열지 못했습니다.</b><br>' + esc(SHARE.err || '') + '</div></div></div>';
  } else if(SHARE.state === 'ok' && SHARE.trip){
    h += shareViewHtml(SHARE.trip);
  }
  h += '</div>';
  app.innerHTML = h;
  try{ window.scrollTo(0, 0); }catch(e){}
}
async function initShareMode(){
  try{
    if(MODAL){ MODAL = null; var mr = $('#modalRoot'); if(mr) mr.innerHTML = ''; }
    document.body.classList.remove('has-modal');
    document.body.style.overflow = '';
  }catch(e){}
  var token = '';
  try{ token = String(location.hash || '').slice(SHARE_HASH_PREFIX.length); }catch(e){}
  SHARE = { active:true, state:'loading', trip:null, sharedAt:0, err:'', photoCount:0 };
  document.body.classList.add('share-mode');
  renderSharePage();
  try{
    var data = await decodeSharePayload(token);
    var trip = normTrip(data.trip);
    SHARE.trip = trip;
    SHARE.sharedAt = +data.at || 0;
    SHARE.photoCount = Math.max(0, Math.round(+data.photoCount || 0));
    SHARE.state = 'ok';
  }catch(e){
    SHARE.state = 'error';
    SHARE.err = (e && e.message) || '공유된 여행을 열지 못했습니다.';
  }
  renderSharePage();
}
function startShareExitSync(){
  if(SHARE_SYNC_STARTED) return;
  SHARE_SYNC_STARTED = true;
  try{ if(typeof bootSync === 'function') bootSync(); }catch(e){}
}
function leaveShareView(){
  SHARE.active = false; SHARE.state = 'idle'; SHARE.trip = null; SHARE.err = '';
  document.body.classList.remove('share-mode');
  if(MODAL){ MODAL = null; var mr = $('#modalRoot'); if(mr) mr.innerHTML = ''; }
  document.body.classList.remove('has-modal');
  document.body.style.overflow = '';
  renderAll();
  startShareExitSync();
  try{ window.scrollTo(0, 0); }catch(e){}
}
function exitShareMode(){
  try{ history.replaceState(null, '', location.pathname + location.search); }
  catch(e){ try{ location.hash = ''; }catch(e2){} }
  leaveShareView();
}
function onShareHashChange(){
  if(isShareHash()){ initShareMode(); return; }
  if(SHARE && SHARE.active) leaveShareView();
}
function importSharedTrip(){
  if(!SHARE || SHARE.state !== 'ok' || !SHARE.trip){ toast('가져올 공유 여행이 없습니다.', 'warn'); return; }
  var src = SHARE.trip;
  askConfirm('내 여행보드에 가져오기', '"' + src.name + '" 여행을 내 여행보드에 새 여행으로 추가할까요?\n일정·비용·준비물이 복사되며, 첨부 사진은 포함되지 않습니다.', '가져오기', function(){
    doImportSharedTrip();
  });
}
function doImportSharedTrip(){
  if(!SHARE || !SHARE.trip) return;
  var src = SHARE.trip;
  var copy = JSON.parse(JSON.stringify(src));
  delete copy.id;
  (copy.items || []).forEach(function(it){ delete it.id; it.photos = []; (it.menu || []).forEach(function(m){ delete m.id; }); });
  (copy.costs || []).forEach(function(c){ delete c.id; });
  (copy.checklist || []).forEach(function(c){ delete c.id; });
  copy.files = [];
  copy.createdAt = now(); copy.updatedAt = now();
  var t = normTrip(copy);
  ST.trips.push(t);
  ST.activeTripId = t.id; ST.updatedAt = now();
  saveLocal(); schedulePush();
  SHARE.active = false; SHARE.state = 'idle'; SHARE.trip = null;
  document.body.classList.remove('share-mode');
  try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){ try{ location.hash = ''; }catch(e2){} }
  UI.view = 'home';
  renderAll();
  startShareExitSync();
  toast('"' + t.name + '" 여행을 내 여행보드에 추가했습니다.', 'ok');
}
