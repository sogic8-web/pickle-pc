/* =========================================================================
   여행 보드 · files.js
   자료함 — 브라우저 안 파일 파싱(이미지 OCR · 엑셀 · DOCX · HWPX · PDF)
   원본과 추출 텍스트는 이 기기의 IndexedDB에만 보관합니다.
   ========================================================================= */
'use strict';

var IDB_NAME = 'travelBoardDB', IDB_STORE = 'files', IDB_VER = 1;
var LIBS = {
  xlsx: { global:'XLSX', srcs:['./vendor/xlsx.full.min.js', 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'] },
  jszip: { global:'JSZip', srcs:['../assets/vendor/jszip.min.js', 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'] },
  mammoth: { global:'mammoth', srcs:['../assets/vendor/mammoth.browser.min.js', 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js'] },
  pdf: { global:'pdfjsLib', srcs:['../assets/vendor/pdf.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'] },
  tesseract: { global:'Tesseract', srcs:['./vendor/tesseract.min.js', 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'] }
};
var LIB_PROMISES = {};
var MAX_TEXT = 60000;

/* ------------------------------ IndexedDB ------------------------------ */
function idbOpen(){
  return new Promise(function(res, rej){
    if(!window.indexedDB) return rej(new Error('이 브라우저는 IndexedDB를 지원하지 않습니다.'));
    var req = indexedDB.open(IDB_NAME, IDB_VER);
    req.onupgradeneeded = function(){ var db = req.result; if(!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath:'id' }); };
    req.onsuccess = function(){ res(req.result); };
    req.onerror = function(){ rej(req.error || new Error('파일 저장소를 열지 못했습니다.')); };
  });
}
function idbTx(mode){ return idbOpen().then(function(db){ return db.transaction(IDB_STORE, mode).objectStore(IDB_STORE); }); }
function idbPut(rec){
  return idbTx('readwrite').then(function(st){
    return new Promise(function(res, rej){
      var r = st.put(rec);
      r.onsuccess = function(){ res(true); };
      r.onerror = function(){ rej(r.error || new Error('파일을 저장하지 못했습니다.')); };
    });
  });
}
function idbGet(id){
  return idbTx('readonly').then(function(st){
    return new Promise(function(res){
      var r = st.get(id);
      r.onsuccess = function(){ res(r.result || null); };
      r.onerror = function(){ res(null); };
    });
  });
}
function idbDel(id){
  return idbTx('readwrite').then(function(st){
    return new Promise(function(res){
      var r = st.delete(id);
      r.onsuccess = function(){ res(true); };
      r.onerror = function(){ res(false); };
    });
  });
}

/* ------------------------------ 라이브러리 로더 ------------------------------ */
function loadScript(src){
  return new Promise(function(res, rej){
    var s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = function(){ res(); };
    s.onerror = function(){ if(s.parentNode) s.parentNode.removeChild(s); rej(new Error('스크립트를 불러오지 못했습니다: ' + src)); };
    document.head.appendChild(s);
  });
}
function ensureLib(name){
  if(LIB_PROMISES[name]) return LIB_PROMISES[name];
  var info = LIBS[name];
  LIB_PROMISES[name] = (async function(){
    for(var i = 0; i < info.srcs.length; i++){
      try{
        await loadScript(info.srcs[i]);
        if(window[info.global]){
          if(name === 'pdf' && window.pdfjsLib){
            try{ window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../assets/vendor/pdf.worker.min.js', location.href).href; }catch(e){}
          }
          return window[info.global];
        }
      }catch(e){ /* 다음 경로 시도 */ }
    }
    throw new Error(name + ' 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
  })();
  return LIB_PROMISES[name];
}

/* ------------------------------ 종류 판별 ------------------------------ */
function detectKind(file){
  var n = String(file.name || '').toLowerCase(), t = String(file.type || '');
  if(/\.(jpe?g|png|webp|gif|bmp)$/.test(n) || /^image\//.test(t)) return 'image';
  if(/\.xlsx?$/.test(n)) return 'xlsx';
  if(/\.csv$/.test(n)) return 'csv';
  if(/\.docx$/.test(n)) return 'docx';
  if(/\.hwpx$/.test(n)) return 'hwpx';
  if(/\.hwp$/.test(n)) return 'hwp';
  if(/\.pdf$/.test(n)) return 'pdf';
  if(/\.(txt|md|markdown)$/.test(n) || /^text\/(plain|markdown)$/.test(t)) return 'text';
  return 'other';
}
function readBuf(file){ return file.arrayBuffer ? file.arrayBuffer() : new Promise(function(res, rej){ var fr = new FileReader(); fr.onload = function(){ res(fr.result); }; fr.onerror = function(){ rej(fr.error); }; fr.readAsArrayBuffer(file); }); }
function readText(file){ return file.text ? file.text() : new Promise(function(res, rej){ var fr = new FileReader(); fr.onload = function(){ res(String(fr.result || '')); }; fr.onerror = function(){ rej(fr.error); }; fr.readAsText(file); }); }

/* ------------------------------ 이미지 리사이즈 ------------------------------ */
function loadImageFromBlob(blob){
  return new Promise(function(res, rej){
    var url = URL.createObjectURL(blob), img = new Image();
    img.onload = function(){ URL.revokeObjectURL(url); res(img); };
    img.onerror = function(){ URL.revokeObjectURL(url); rej(new Error('이미지를 열지 못했습니다.')); };
    img.src = url;
  });
}
function canvasJpeg(img, maxSide, quality){
  return new Promise(function(res, rej){
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    c.toBlob(function(b){ if(b) res(b); else rej(new Error('이미지 변환 실패')); }, 'image/jpeg', quality || 0.92);
  });
}
function blobToB64(blob){
  return new Promise(function(res, rej){
    var fr = new FileReader();
    fr.onload = function(){ var s = String(fr.result || ''); res(s.slice(s.indexOf(',') + 1)); };
    fr.onerror = function(){ rej(fr.error); };
    fr.readAsDataURL(blob);
  });
}

/* ------------------------------ 각 형식별 텍스트 추출 ------------------------------ */
async function parseImage(buf, mime, onProgress){
  var blob = new Blob([buf], { type: mime || 'image/jpeg' });
  var img = await loadImageFromBlob(blob);
  var preview = await canvasJpeg(img, 1600, 0.92);
  var thumb = await canvasJpeg(img, 420, 0.8);
  if(onProgress) onProgress('글자 인식(OCR) 준비 중…');
  var text = '';
  try{
    text = await ocrWithTesseract(preview, onProgress);
  }catch(e){
    /* Tesseract 실패 시 Gemini 비전으로 한 번 더 시도 */
    if(typeof geminiVisionOCR === 'function' && typeof activeEngine === 'function' && activeEngine() === 'gemini'){
      try{
        if(onProgress) onProgress('AI 비전으로 글자 읽는 중…');
        var b64 = await blobToB64(preview);
        text = await geminiVisionOCR(b64, 'image/jpeg');
      }catch(e2){ text = ''; }
    }
    if(!text){
      return { preview: preview, thumb: thumb, text: '', note: '이미지에서 글자를 읽지 못했습니다(OCR 엔진 로드 실패 또는 글자 없음). 이미지는 보관되니 미리보기로 확인할 수 있어요.' };
    }
  }
  return { preview: preview, thumb: thumb, text: cleanText(text) };
}
async function ocrWithTesseract(blob, onProgress){
  var T = await ensureLib('tesseract');
  if(typeof T.createWorker !== 'function') throw new Error('Tesseract를 쓸 수 없습니다.');
  var worker = await T.createWorker('kor+eng', 1, {
    logger: function(m){
      if(!onProgress) return;
      if(m && m.status === 'recognizing text') onProgress('글자 인식 중… ' + Math.round((m.progress || 0) * 100) + '%');
      else if(m && m.status) onProgress('OCR 준비 중 (' + m.status + ')');
    }
  });
  try{
    var out = await worker.recognize(blob);
    var text = (out && out.data && out.data.text) || '';
    return cleanText(text);
  }finally{
    try{ await worker.terminate(); }catch(e){}
  }
}
function cleanText(s){
  return String(s || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function limitText(s){ s = String(s || ''); return s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) + '\n… (이하 생략)' : s; }

async function parseXlsx(buf){
  var XLSX = await ensureLib('xlsx');
  var wb = XLSX.read(new Uint8Array(buf), { type:'array' });
  var out = [];
  (wb.SheetNames || []).slice(0, 8).forEach(function(name){
    var ws = wb.Sheets[name];
    if(!ws) return;
    var csv = XLSX.utils.sheet_to_csv(ws, { blankrows:false, FS:' | ' });
    csv = String(csv || '').split('\n').map(function(l){ return l.replace(/(\s*\|\s*)+$/g, '').replace(/^\s+/, ''); }).filter(function(l){ return l.trim(); }).join('\n');
    if(csv) out.push('■ 시트: ' + name + '\n' + csv);
  });
  return limitText(cleanText(out.join('\n\n')));
}
async function parseCsv(file){
  var buf = await readBuf(file);
  var text = '';
  try{ text = new TextDecoder('utf-8', { fatal:false }).decode(buf); }catch(e){ text = await readText(file); }
  var bad = (text.match(/\uFFFD/g) || []).length;
  if(bad > 3){
    try{ var kr = new TextDecoder('euc-kr').decode(buf); if((kr.match(/\uFFFD/g) || []).length < bad) text = kr; }catch(e){}
  }
  return limitText(cleanText(text));
}
async function parseDocx(buf){
  var mammoth = await ensureLib('mammoth');
  var r = await mammoth.extractRawText({ arrayBuffer: buf });
  return limitText(cleanText((r && r.value) || ''));
}
async function parseHwpx(buf){
  var JSZip = await ensureLib('jszip');
  var zip = await JSZip.loadAsync(buf);
  var names = Object.keys(zip.files).filter(function(n){ return /^Contents\/section\d+\.xml$/i.test(n); })
    .sort(function(a, b){ var na = +((a.match(/section(\d+)/i) || [])[1] || 0), nb = +((b.match(/section(\d+)/i) || [])[1] || 0); return na - nb; });
  if(!names.length) throw new Error('HWPX 안에서 본문(section XML)을 찾지 못했습니다.');
  var out = [];
  for(var i = 0; i < names.length; i++){
    var xml = await zip.files[names[i]].async('string');
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var ps = Array.prototype.slice.call(doc.getElementsByTagName('*')).filter(function(el){ return el.localName === 'p'; });
    var lines = ps.map(function(p){
      var ts = Array.prototype.slice.call(p.getElementsByTagName('*')).filter(function(el){ return el.localName === 't'; });
      return ts.map(function(t){ return t.textContent || ''; }).join('').trim();
    }).filter(function(l){ return l; });
    if(lines.length) out.push(lines.join('\n'));
  }
  return limitText(cleanText(out.join('\n\n')));
}
async function parseHwpBinary(buf){
  var u8 = new Uint8Array(buf, 0, Math.min(8, buf.byteLength));
  var sig = Array.prototype.map.call(u8, function(c){ return c.toString(16).padStart(2, '0'); }).join('');
  if(sig.indexOf('d0cf11e0') !== 0) throw new Error('아래한글(hwp) 파일 서명을 확인하지 못했습니다.');
  return '';
}
async function parsePdf(buf, onProgress){
  var pdfjsLib = await ensureLib('pdf');
  var doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  var pages = Math.min(doc.numPages, 40), out = [];
  for(var p = 1; p <= pages; p++){
    if(onProgress) onProgress('PDF ' + p + ' / ' + pages + '쪽 읽는 중…');
    var page = await doc.getPage(p);
    var tc = await page.getTextContent();
    var line = '', lines = [];
    (tc.items || []).forEach(function(it){
      line += it.str || '';
      if(it.hasEOL){ lines.push(line); line = ''; } else if(it.str && !/\s$/.test(it.str)) { line += ' '; }
    });
    if(line.trim()) lines.push(line);
    var ptxt = lines.join('\n').replace(/[ \t]+\n/g, '\n').trim();
    if(ptxt) out.push((doc.numPages > 1 ? '[ ' + p + '쪽 ]\n' : '') + ptxt);
  }
  try{ doc.destroy(); }catch(e){}
  return limitText(cleanText(out.join('\n\n')));
}

/* ------------------------------ 업로드 처리 ------------------------------ */
function updateQueueDom(){
  var q = $('#uploadQueue'); if(q) q.innerHTML = renderUploadQueue();
}
function uploadEntry(file){
  var e = { key: uid('up'), name: file.name, size: file.size, state:'run', msg:'준비 중…' };
  UI.uploads.push(e);
  updateQueueDom();
  return e;
}
function setUpload(e, state, msg){
  e.state = state; e.msg = msg || '';
  updateQueueDom();
}
/* 파일 하나를 브라우저 안에서 읽어 텍스트·미리보기·썸네일을 뽑습니다 (자료함 업로드와 새 여행 만들기 가져오기 공용) */
async function parseFileContent(file, onProgress){
  if(!file) throw new Error('파일이 없습니다.');
  var kind = detectKind(file);
  if(file.size > 40 * 1024 * 1024) throw new Error('파일이 40MB를 넘어 처리하지 못했습니다.');
  var p = onProgress || function(){};
  var text = '', preview = null, thumb = null, note = '', status = '';
  p('여는 중…');
  if(kind === 'image'){
    var bufImg = await readBuf(file);
    var rImg = await parseImage(bufImg, file.type, p);
    text = rImg.text || ''; preview = rImg.preview; thumb = rImg.thumb; note = rImg.note || '';
    status = text ? 'OCR 완료' : '텍스트 없음';
  } else if(kind === 'xlsx'){
    p('엑셀 표 읽는 중…');
    text = await parseXlsx(await readBuf(file));
  } else if(kind === 'csv' || kind === 'text'){
    p(kind === 'csv' ? 'CSV 읽는 중…' : '텍스트 파일 읽는 중…');
    text = await parseCsv(file);
  } else if(kind === 'docx'){
    p('Word 문서 읽는 중…');
    text = await parseDocx(await readBuf(file));
  } else if(kind === 'hwpx'){
    p('아래한글(HWPX) 문단·표 읽는 중…');
    text = await parseHwpx(await readBuf(file));
  } else if(kind === 'hwp'){
    await parseHwpBinary(await readBuf(file));
    note = '구형 아래한글(.hwp) 바이너리 파일은 브라우저에서 글자를 추출할 수 없습니다. 한글에서 [파일 → 다른 이름으로 저장 → HWPX]로 저장해 다시 올리면 본문을 자동으로 읽습니다. 파일은 자료함에 그대로 보관됩니다.';
    status = '보관만';
  } else if(kind === 'pdf'){
    var bufPdf = await readBuf(file);
    text = await parsePdf(bufPdf, p);
    if(text.length < 10) note = 'PDF에서 글자를 찾지 못했습니다. 스캔본이면 이미지로 올려 OCR을 사용해 보세요.';
  } else {
    throw new Error('지원하지 않는 파일 형식입니다. (이미지·엑셀·CSV·TXT/MD·DOCX·HWPX·PDF)');
  }
  if(!text && !note && kind !== 'hwp') note = '글자를 추출하지 못했습니다. 파일은 보관됩니다.';
  return { kind: kind, text: text || '', preview: preview, thumb: thumb, note: note, status: status };
}
async function processOneFile(trip, file, entry){
  setUpload(entry, 'run', '여는 중…');
  var r = await parseFileContent(file, function(m){ setUpload(entry, 'run', m); });
  var id = uid('f');
  var text = r.text || '', note = r.note || '';
  /* IndexedDB에 원본과 텍스트 보관 */
  try{
    await idbPut({ id: id, name: file.name, mime: file.type || '', original: file, preview: r.preview, thumb: r.thumb, text: text, addedAt: now() });
  }catch(e){
    note = (note ? note + ' ' : '') + '이 브라우저에 파일 원본을 보관하지 못했습니다(' + (e.message || '저장 오류') + ').';
  }
  var meta = normFile({ id: id, name: file.name, size: file.size, kind: r.kind, mime: file.type || '', addedAt: now(), textLen: text.length, status: r.status, note: note });
  trip.files.push(meta);
  return meta;
}
/* 새 여행 만들기에서 올린 파일·붙여넣은 글을 여행 자료함에 보관합니다 (IndexedDB 원본 + 목록 메타) */
async function addImportToTrip(trip, imp){
  if(!trip || !imp) return 0;
  trip.files = trip.files || [];
  var added = 0;
  if(imp.original || imp.text){
    var id = uid('f');
    var name = imp.name || '올린 일정';
    var text = String(imp.text || '');
    var note = String(imp.note || '');
    try{
      await idbPut({ id: id, name: name, mime: imp.mime || '', original: imp.original || null, preview: imp.preview || null, thumb: imp.thumb || null, text: text, addedAt: now() });
    }catch(e){
      note = (note ? note + ' ' : '') + '이 브라우저에 파일 원본을 보관하지 못했습니다(' + (e.message || '저장 오류') + ').';
    }
    trip.files.push(normFile({ id: id, name: name, size: imp.size || 0, kind: imp.kind || 'other', mime: imp.mime || '', addedAt: now(), textLen: text.length, status: imp.status || '', note: note }));
    added++;
  }
  var pasted = String(imp.pasted || '').trim();
  if(pasted){
    var pid = uid('f');
    var pname = imp.pastedName || '붙여넣은 일정.txt';
    try{
      var blob = new Blob([pasted], { type:'text/plain;charset=utf-8' });
      await idbPut({ id: pid, name: pname, mime: 'text/plain', original: blob, preview: null, thumb: null, text: pasted, addedAt: now() });
    }catch(e){ /* 목록에는 남김 */ }
    trip.files.push(normFile({ id: pid, name: pname, size: pasted.length, kind: 'text', mime: 'text/plain', addedAt: now(), textLen: pasted.length, status: '붙여넣기', note: '' }));
    added++;
  }
  return added;
}
async function handleFiles(fileList){
  var trip = getTrip();
  if(!trip){ toast('먼저 여행을 만들어 주세요.', 'warn'); return; }
  var files = Array.prototype.slice.call(fileList || []);
  if(!files.length) return;
  UI.uploads = UI.uploads.filter(function(u){ return u.state === 'run'; });
  for(var i = 0; i < files.length; i++){
    var file = files[i];
    var entry = uploadEntry(file);
    try{
      var meta = await processOneFile(trip, file, entry);
      if(meta.textLen > 0) setUpload(entry, 'done', '텍스트 ' + NF(meta.textLen) + '자 추출 완료');
      else setUpload(entry, 'done', meta.kind === 'hwp' ? '보관 완료 (구형 HWP)' : '보관 완료 (텍스트 없음)');
      touchTrip(trip);
    }catch(e){
      setUpload(entry, 'err', e && e.message || '처리 실패');
    }
    if(UI.view === 'files') renderView();
  }
  renderTabs();
  toast(files.length + '개 파일을 처리했습니다.', 'ok');
  setTimeout(function(){
    UI.uploads = UI.uploads.filter(function(u){ return u.state === 'run'; });
    updateQueueDom();
  }, 4000);
}

/* ------------------------------ 썸네일 · 미리보기 · 다운로드 ------------------------------ */
function hydrateThumbs(){
  $$('[data-thumb]').forEach(function(el){
    var id = el.getAttribute('data-thumb');
    if(THUMB_URLS[id]){ el.innerHTML = '<img src="' + THUMB_URLS[id] + '" alt="썸네일">'; return; }
    idbGet(id).then(function(rec){
      if(!rec) return;
      var b = rec.thumb || rec.preview || rec.original;
      if(!b) return;
      try{
        THUMB_URLS[id] = URL.createObjectURL(b);
        el.innerHTML = '<img src="' + THUMB_URLS[id] + '" alt="썸네일">';
      }catch(e){}
    });
  });
}
async function fillFilePreview(){
  var root = $('#fpBody'); if(!root || !MODAL) return;
  var id = MODAL.data.id, f = findFile(id);
  if(!f){ root.innerHTML = '<p class="small muted">파일 정보가 없습니다.</p>'; return; }
  var rec = null;
  try{ rec = await idbGet(id); }catch(e){}
  if(!root || !document.body.contains(root)) return;
  MODAL.data.rec = rec;
  if(!rec){
    root.innerHTML = '<div class="ai-status warn">📭 <div><b>이 기기에는 파일 원본이 없습니다.</b><br>다른 기기에서 올린 파일의 목록만 동기화된 상태입니다. 원본 파일은 처음 올린 기기에서 미리보기·다운로드할 수 있어요.<br>' + (f.note ? '<br>' + esc(f.note) : '') + '</div></div>';
    if(f.status) root.innerHTML += '<p class="tiny muted" style="margin-top:8px">상태: ' + esc(f.status) + ' · 추출 글자 ' + NF(f.textLen) + '자</p>';
    return;
  }
  var h = '';
  if(f.kind === 'image' && (rec.preview || rec.original)){
    var url = URL.createObjectURL(rec.preview || rec.original);
    h += '<img class="img-view" src="' + url + '" alt="' + esc(f.name) + '" style="margin-bottom:12px">';
  }
  if(f.note){
    h += '<div class="file-note" style="margin-bottom:10px">' + esc(f.note) + '</div>';
  }
  if(rec.text){
    h += '<div class="row" style="margin-bottom:6px"><b class="small">📝 추출한 텍스트 <span class="muted" style="font-weight:600">' + NF(rec.text.length) + '자</span></b>' +
      '<span class="right row" style="gap:6px">' +
        ((f.textLen > 0 && f.kind !== 'hwp') ? '<button class="btn sky xs" type="button" data-act="file-extract" data-id="' + esc(f.id) + '">✨ AI로 일정 추출</button>' : '') +
        '<button class="btn ghost xs" type="button" data-act="copy-text" data-id="' + esc(f.id) + '">📋 복사</button>' +
      '</span></div>' +
      '<pre class="pre-text">' + esc(rec.text) + '</pre>';
  } else if(f.kind !== 'image' && f.kind !== 'hwp'){
    h += '<p class="small muted">추출된 텍스트가 없습니다.' + (f.status === '텍스트 없음' ? ' 스캔본(PDF)이면 캡처 이미지로 올려 OCR을 사용해 보세요.' : '') + '</p>';
  }
  root.innerHTML = h;
}
async function downloadFile(id){
  var rec = null;
  try{ rec = await idbGet(id); }catch(e){}
  if(!rec){ toast('이 기기에는 파일 원본이 없습니다.', 'warn'); return; }
  var blob = rec.original || rec.preview; if(!blob){ toast('다운로드할 파일이 없습니다.', 'warn'); return; }
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a'); a.href = url; a.download = rec.name || 'file'; document.body.appendChild(a); a.click();
  setTimeout(function(){ try{ document.body.removeChild(a); URL.revokeObjectURL(url); }catch(e){} }, 1500);
  toast('파일을 내려받았습니다.', 'ok');
}
function deleteFile(id){
  var trip = getTrip(); if(!trip) return;
  var f = findFile(id); if(!f) return;
  askConfirm('자료 삭제', '"' + f.name + '" 파일을 삭제할까요?\n이 기기의 원본·추출 텍스트와 자료함 목록에서 지워집니다.', '삭제', function(){
    trip.files = trip.files.filter(function(x){ return x.id !== id; });
    idbDel(id);
    if(THUMB_URLS[id]){ try{ URL.revokeObjectURL(THUMB_URLS[id]); }catch(e){} delete THUMB_URLS[id]; }
    touchTrip(trip);
    if(MODAL && MODAL.kind === 'filePreview') closeModal();
    renderAll();
    toast('자료를 삭제했습니다.');
  }, true);
}
async function copyExtractedText(id){
  var rec = await idbGet(id);
  if(!rec || !rec.text){ toast('복사할 텍스트가 없습니다.', 'warn'); return; }
  try{ await navigator.clipboard.writeText(rec.text); toast('추출한 텍스트를 복사했습니다.', 'ok'); }
  catch(e){ toast('클립보드에 복사하지 못했습니다.', 'err'); }
}
async function getFileText(id){
  var rec = await idbGet(id);
  return rec && rec.text ? rec.text : '';
}
/* 다른 여행의 자료함으로 원본·추출 텍스트까지 복사합니다 (AI 일정 추출 → 새 여행으로 만들기) */
async function copyFileToTrip(srcId, targetTrip){
  if(!targetTrip) return null;
  var f = findFile(srcId);
  if(!f) return null;
  var meta = normFile(Object.assign({}, f, { id: uid('f'), addedAt: now() }));
  if(!meta) return null;
  try{
    var rec = await idbGet(srcId);
    if(rec) await idbPut(Object.assign({}, rec, { id: meta.id }));
  }catch(e){ /* 원본 복사에 실패해도 새 여행 자료함 목록에는 연결 */ }
  targetTrip.files = targetTrip.files || [];
  targetTrip.files.push(meta);
  return meta;
}

/* ------------------------------ 일정 사진 첨부 ------------------------------ */
var PHOTO_BLOBS = {}, PHOTO_URLS = {}, PHOTO_PROMISES = {}, PHOTO_SYNC = {};
var PHOTO_REMOTE_DIR = 'travel-board/photos/';
function rememberPhotoBlob(id, blob){
  if(!id || !blob) return;
  PHOTO_BLOBS[id] = blob;
}
function forgetPhoto(id){
  delete PHOTO_BLOBS[id];
  delete PHOTO_PROMISES[id];
  if(PHOTO_URLS[id]){ try{ URL.revokeObjectURL(PHOTO_URLS[id]); }catch(e){} delete PHOTO_URLS[id]; }
}
function b64ToBlob(b64, mime){
  var s = String(b64 || '').replace(/\s/g, ''), bin;
  try{ bin = atob(s); }catch(e){ return null; }
  var u8 = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime || 'image/jpeg' });
}
function ghPhotoPath(id){ return GH.owner + '/' + GH.repo + '/contents/' + PHOTO_REMOTE_DIR + encodeURIComponent(id) + '.jpg'; }
function ghPhotoApi(id){ return '/repos/' + ghPhotoPath(id); }
function ghGetPhotoBlob(id){
  if(!ghToken() || typeof ghApi !== 'function') return Promise.resolve(null);
  return ghApi(ghPhotoApi(id) + '?ref=' + GH.branch + '&t=' + now(), { headers:{ Accept:'application/vnd.github.raw' } }, 20000).then(function(res){
    if(res.status === 404 || !res.ok) return null;
    var ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
    if(/json/i.test(ct)){
      return res.text().then(function(txt){
        var j = null; try{ j = JSON.parse(txt); }catch(e){}
        return j && j.content ? b64ToBlob(j.content, 'image/jpeg') : null;
      });
    }
    return res.blob().then(function(b){ return b && b.size ? new Blob([b], { type:'image/jpeg' }) : null; });
  }).catch(function(){ return null; });
}
function ghPutPhotoBlob(id, blob){
  if(!ghToken() || !blob || typeof ghApi !== 'function') return Promise.resolve(false);
  var path = ghPhotoApi(id);
  function getSha(){
    return ghApi(path + '?ref=' + GH.branch + '&t=' + now(), {}, 15000).then(function(res){
      if(!res.ok) return null;
      return res.json().then(function(j){ return j && j.sha || null; });
    }).catch(function(){ return null; });
  }
  function put(sha, retried){
    return blobToB64(blob).then(function(b64){
      var payload = { message:'travel-board: 일정 사진 ' + id, content:b64, branch:GH.branch };
      if(sha) payload.sha = sha;
      return ghApi(path, { method:'PUT', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(payload) }, 30000);
    }).then(function(res){
      if(res.ok) return true;
      if(!retried && (res.status === 422 || res.status === 409)){
        return getSha().then(function(sha){ return sha ? put(sha, true) : false; });
      }
      return false;
    });
  }
  return put(null, false).catch(function(){ return false; });
}
function ghDeletePhotoBlob(id){
  if(!ghToken() || typeof ghApi !== 'function') return Promise.resolve(false);
  var path = ghPhotoApi(id);
  return ghApi(path + '?ref=' + GH.branch + '&t=' + now(), {}, 15000).then(function(res){
    if(res.status === 404) return true;
    if(!res.ok) return false;
    return res.json().then(function(j){
      if(!j || !j.sha) return false;
      return ghApi(path, { method:'DELETE', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ message:'travel-board: 일정 사진 삭제 ' + id, sha:j.sha, branch:GH.branch }) }, 30000)
        .then(function(r2){ return r2.ok; });
    });
  }).catch(function(){ return false; });
}
function queuePhotoRemoteUpload(id, blob){
  if(!ghToken() || !blob) return Promise.resolve(false);
  var p = ghPutPhotoBlob(id, blob).catch(function(){ return false; });
  PHOTO_SYNC[id] = p;
  p.then(function(){ if(PHOTO_SYNC[id] === p) delete PHOTO_SYNC[id]; });
  return p;
}
function getPhotoBlob(id){
  if(!id) return Promise.resolve(null);
  if(PHOTO_BLOBS[id]) return Promise.resolve(PHOTO_BLOBS[id]);
  if(PHOTO_PROMISES[id]) return PHOTO_PROMISES[id];
  var p = (async function(){
    var blob = null;
    try{
      var rec = await idbGet(id);
      blob = rec && (rec.preview || rec.original || rec.blob || rec.jpeg);
    }catch(e){}
    if(!blob){
      var remote = await ghGetPhotoBlob(id);
      if(remote){
        blob = remote;
        try{ await idbPut({ id:id, photoId:id, name:'', mime:'image/jpeg', original:remote, preview:remote, addedAt:now(), fromRemote:true }); }catch(e){}
      }
    }
    if(blob) PHOTO_BLOBS[id] = blob;
    return blob || null;
  })();
  PHOTO_PROMISES[id] = p;
  p.then(function(){ if(PHOTO_PROMISES[id] === p) delete PHOTO_PROMISES[id]; }, function(){ if(PHOTO_PROMISES[id] === p) delete PHOTO_PROMISES[id]; });
  return p;
}
function getPhotoUrl(id){
  if(!id) return Promise.resolve('');
  if(PHOTO_URLS[id]) return Promise.resolve(PHOTO_URLS[id]);
  return getPhotoBlob(id).then(function(blob){
    if(!blob) return '';
    if(PHOTO_URLS[id]) return PHOTO_URLS[id];
    try{ PHOTO_URLS[id] = URL.createObjectURL(blob); return PHOTO_URLS[id]; }
    catch(e){ return ''; }
  });
}
function deletePhotoEverywhere(id){
  if(!id) return Promise.resolve(false);
  var pending = PHOTO_SYNC[id] || Promise.resolve();
  return pending.catch(function(){}).then(function(){
    delete PHOTO_SYNC[id];
    forgetPhoto(id);
    return idbDel(id).catch(function(){ return false; }).then(function(){
      return ghToken() ? ghDeletePhotoBlob(id) : false;
    });
  });
}
function hydrateItemPhotoThumbs(){
  if(typeof $$ !== 'function') return;
  $$('img[data-photo-id]').forEach(function(img){
    if(img.getAttribute('data-photo-loading') === '1' || img.classList.contains('is-loaded')) return;
    var id = img.getAttribute('data-photo-id'); if(!id) return;
    img.setAttribute('data-photo-loading', '1');
    getPhotoUrl(id).then(function(url){
      img.removeAttribute('data-photo-loading');
      if(!url || !document.body.contains(img)) return;
      img.onload = function(){ img.classList.add('is-loaded'); };
      img.src = url;
      if(img.complete && img.naturalWidth > 0) img.classList.add('is-loaded');
    }).catch(function(){ img.removeAttribute('data-photo-loading'); });
  });
}
function openItemPhotoView(itemId, photoId){
  var trip = getTrip(); if(!trip) return;
  var it = trip.items.filter(function(x){ return x.id === itemId; })[0];
  var photo = it && (it.photos || []).filter(function(p){ return p.id === photoId; })[0];
  if(!it || !photo){ toast('사진 정보를 찾을 수 없습니다.', 'warn'); return; }
  getPhotoUrl(photoId).then(function(url){
    if(!url){ toast('이 기기에는 사진 원본이 없고 비공개 저장소에서도 찾지 못했습니다.', 'warn'); return; }
    openModal('imgView', { url:url, title:photo.name || '일정 사진', sub:(it.title || '') + ' · ' + it.day + '일차' });
  });
}
