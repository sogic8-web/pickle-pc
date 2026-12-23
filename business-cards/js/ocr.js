/* =========================================================================
   명함첩 · ocr.js
   명함 사진 → 이미지 압축 → 다단계 OCR 자동 폴백
     1) Gemini Vision (기본 gemini-4-hydrogen 계열 · thinkingBudget 0 · 45초)
     2) Groq Vision / OCR 텍스트 정리 (모델 자동 탐색 · 추론 모델 빈 응답 시 비추론 폴백)
     3) 로컬 Tesseract.js (kor+eng) + 정규식 파서
   ========================================================================= */
'use strict';

var AI = {
  geminiBase: 'https://generativelanguage.googleapis.com/v1beta',
  geminiDefault: 'gemini-4-hydrogen',
  geminiCandidates: ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.8-flash', 'gemini-flash-latest'],
  geminiNoThink: {},
  groqUrl: 'https://api.groq.com/openai/v1/chat/completions',
  groqModelsUrl: 'https://api.groq.com/openai/v1/models',
  groqDefault: 'openai/gpt-oss-120b',
  groqCandidates: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant', 'qwen/qwen3-32b']
};

var CARD_OCR_PROMPT =
  '너는 한국 비즈니스 명함 이미지에서 글자를 정확하게 읽는 명함 OCR 정리기다.\n' +
  '보이는 내용만 쓰고, 없는 값은 절대 지어내지 않는다. 설명·마크다운 없이 JSON 객체 하나만 출력한다.\n' +
  '{"name":"이름","company":"회사명","dept":"부서/팀","title":"직책","mobile":"휴대폰","tel":"유선전화/대표번호","fax":"팩스","email":"이메일","website":"웹사이트","address":"주소","memo":"그 밖의 명함 글자(슬로건·자격·SNS 등 간단히)"}\n' +
  '규칙:\n' +
  '1. 이름은 사람 이름만(직책·회사명 제외).\n' +
  '2. 전화번호는 숫자와 하이픈으로 원래 표기대로. 휴대폰(010/011/016/017/018/019)은 mobile, 그 외 전화는 tel, FAX/팩스는 fax로 나눈다.\n' +
  '3. 회사명의 (주)/㈜/주식회사 표기는 그대로 둔다. 부서와 회사는 나눠 적는다.\n' +
  '4. 한국어가 아닌 글자는 원문 그대로 둔다.\n' +
  '5. 사진이 흐리거나 잘려 확실하지 않은 값은 빈 문자열로 둔다.\n' +
  '뒷면 사진이 함께 있으면 앞·뒷면의 내용을 합쳐 하나의 JSON으로 출력한다.';

var GROQ_TEXT_PROMPT =
  '아래는 명함에서 기기 OCR로 뽑은 글자다. 글자가 깨졌거나 순서가 섞여 있을 수 있다.\n' +
  '원문에 실제로 있는 내용만 사용해 명함 정보를 JSON 하나로 정리해라. 없는 값은 빈 문자열로 둔다.\n' +
  'JSON 형식: {"name":"","company":"","dept":"","title":"","mobile":"","tel":"","fax":"","email":"","website":"","address":"","memo":""}\n' +
  '이름·회사·부서·직책·휴대폰·유선전화·팩스·이메일·웹사이트·주소를 구분해 채우고, JSON 외의 문장은 쓰지 마라.\n\n[명함 OCR 글자]\n';

/* ------------------------------ 이미지 처리 ------------------------------ */
function fileToDataUrl(file) {
  return new Promise(function (resolve, reject) {
    var fr = new FileReader();
    fr.onload = function () { resolve(String(fr.result || '')); };
    fr.onerror = function () { reject(new Error('사진을 읽지 못했습니다')); };
    fr.readAsDataURL(file);
  });
}
function loadImage(dataUrl) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () { resolve(img); };
    img.onerror = function () { reject(new Error('이미지를 불러오지 못했습니다')); };
    img.src = dataUrl;
  });
}
function resizeDataUrl(dataUrl, maxDim, quality) {
  return loadImage(dataUrl).then(function (img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('이미지 크기를 알 수 없습니다');
    var scale = Math.min(1, maxDim / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', quality || 0.8);
  });
}
/* OCR 전송용: max 1400px JPEG 0.85 / 저장용: max 960px JPEG 0.78 */
function preparePhoto(file) {
  return fileToDataUrl(file).then(function (raw) {
    return Promise.all([resizeDataUrl(raw, 1400, 0.85), resizeDataUrl(raw, 960, 0.78)])
      .then(function (arr) { return { ocr: arr[0], save: arr[1] }; });
  });
}
function prepareSavedPhoto(dataUrl) {
  return resizeDataUrl(dataUrl, 1400, 0.85).then(function (ocr) {
    return resizeDataUrl(dataUrl, 960, 0.78).then(function (save) { return { ocr: ocr, save: save }; });
  });
}

/* ------------------------------ 오류 도우미 ------------------------------ */
function ocrErr(status, detail, engine, code) {
  var e = new Error(code || ('HTTP ' + status));
  e.status = status; e.detail = String(detail || ''); e.eng = engine || ''; if (code) e.code = code;
  return e;
}
function isTimeout(e) { return !!(e && (e.code === 'TIMEOUT' || e.status === 504 || e.name === 'AbortError' || /timeout|aborted/i.test(e.message || ''))); }
function isNetErr(e) { return !!(e && e.status === 0); }
function fetchT(url, opt, ms) {
  var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 45000);
  var init = Object.assign({}, opt || {});
  if (ctl) init.signal = ctl.signal;
  return fetch(url, init).then(function (res) {
    return res.text().then(function (txt) {
      clearTimeout(t);
      var j = null; try { j = JSON.parse(txt); } catch (e) { }
      return { ok: res.ok, status: res.status, json: j, text: txt };
    });
  }).catch(function (err) {
    clearTimeout(t);
    if (err && (err.name === 'AbortError' || /aborted/i.test(err.message || ''))) return { ok: false, status: 504, json: null, text: 'timeout', timeout: true };
    return { ok: false, status: 0, json: null, text: String(err && err.message || 'network') };
  });
}
function parseJsonLoose(text) {
  if (!text) return null;
  var s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(s); } catch (e) { }
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    var body = s.slice(a, b + 1);
    try { return JSON.parse(body); } catch (e) { }
    try { return JSON.parse(body.replace(/,\s*([}\]])/g, '$1')); } catch (e) { }
  }
  return null;
}
function aiHttpErrText(e, label) {
  if (!e) return '알 수 없는 오류';
  if (e.code === 'NO_KEY') return 'API 키가 없습니다';
  if (e.code === 'JSON_PARSE') return '응답을 JSON으로 읽지 못했습니다';
  if (isTimeout(e)) return '응답 시간 초과';
  if (isNetErr(e)) return '네트워크에 연결하지 못했습니다';
  if (e.status === 401 || e.status === 403) return '키가 올바르지 않거나 권한이 없습니다 (' + e.status + ')';
  if (e.status === 404) return '모델을 찾지 못했습니다 (404)';
  if (e.status === 429) return (e.eng === 'groq' ? 'Groq 무료 한도 초과 (429)' : 'Gemini 무료 한도 초과 (429)');
  if (e.status === 204) return '모델이 빈 응답을 반환했습니다 (204)';
  if (e.status === 413) return '사진이 너무 커서 처리하지 못했습니다 (413)';
  if (e.status === 400) {
    if (/api_key_invalid|api key not valid|invalid api key|api key expired/i.test(e.detail || '')) return '키가 올바르지 않거나 만료됐습니다 (400)';
    return '요청을 처리하지 못했습니다 (400)';
  }
  if (e.status >= 500) return 'AI 서버가 잠시 불안정합니다 (' + e.status + ')';
  return (label || 'AI') + ' 호출 실패' + (e.status ? ' (' + e.status + ')' : '');
}
function ocrErrText(e) {
  if (!e) return '알 수 없는 오류';
  if (e.errors && e.errors.length) return e.errors.join(' · ');
  return aiHttpErrText(e, e.eng === 'groq' ? 'Groq' : e.eng === 'gemini' ? 'Gemini' : '');
}

/* =========================================================================
   Gemini Vision
   ========================================================================= */
function listGeminiModels(key, ms) {
  return fetchT(AI.geminiBase + '/models?pageSize=200&key=' + encodeURIComponent(key), {}, ms || 8000).then(function (res) {
    if (!res.ok) throw ocrErr(res.status, res.text, 'gemini');
    return (res.json && res.json.models) || [];
  });
}
function pickGeminiFlash(list) {
  var ids = [];
  (list || []).forEach(function (m) {
    var id = String(m.name || '').replace(/^models\//, '');
    if (!id || !/^gemini-/i.test(id)) return;
    if (/embedding|embed|imagen|image|tts|audio|live|veo|vision|aqa|learnlm|robotics/i.test(id)) return;
    var methods = m.supportedGenerationMethods || [];
    if (methods.length && methods.indexOf('generateContent') < 0) return;
    ids.push(id);
  });
  var out = [];
  /* Flash 계열 우선 */
  ids.filter(function (id) { return /flash/i.test(id); }).sort().reverse().forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
  AI.geminiCandidates.forEach(function (c) { if (ids.indexOf(c) >= 0 && out.indexOf(c) < 0) out.push(c); });
  ids.filter(function (id) { return out.indexOf(id) < 0 && /^gemini-[34]/i.test(id); }).sort().reverse().forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
  ids.filter(function (id) { return out.indexOf(id) < 0; }).forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
  var light = /lite|8b|thinking|preview|exp/i;
  return out.filter(function (id) { return !light.test(id); }).concat(out.filter(function (id) { return light.test(id); }));
}
function geminiFallbackOrder(list, model) {
  var seen = {}, out = [];
  pickGeminiFlash(list || []).concat(AI.geminiCandidates).forEach(function (m) {
    if (!m || m === model || seen[m]) return;
    seen[m] = 1; out.push(m);
  });
  return out;
}
function geminiRetryable(e) {
  if (!e) return false;
  if (isTimeout(e) || isNetErr(e)) return true;
  if (e.code === 'JSON_PARSE' || e.status === 204) return true;
  return [404, 429, 500, 502, 503, 504].indexOf(Number(e.status)) >= 0;
}
/* Gemini 요청 1회. 400으로 thinkingConfig가 거부되면 그 필드만 빼고 재시도한다. */
function geminiOnce(key, model, parts, opt, flag) {
  flag = flag || {};
  opt = opt || {};
  var gen = { temperature: opt.temperature == null ? 0.1 : opt.temperature, maxOutputTokens: opt.maxTokens || 1200 };
  var useThink = !flag.noThink && !AI.geminiNoThink[model];
  if (useThink) gen.thinkingConfig = { thinkingBudget: 0 };
  if (opt.json && !flag.noMime) gen.responseMimeType = 'application/json';
  var body = { contents: [{ role: 'user', parts: parts.map(function (p) { return Object.assign({}, p); }).concat([{ text: opt.prompt || '' }]) }], generationConfig: gen };
  if (opt.system) body.systemInstruction = { parts: [{ text: opt.system }] };
  return fetchT(AI.geminiBase + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }, opt.timeoutMs || 45000).then(function (res) {
    if (res.status === 400 && !flag.retried) {
      /* thinkingConfig 거부 → 해당 필드만 제거하고 재시도 (그래도 400이면 responseMimeType도 제거) */
      if (useThink) { AI.geminiNoThink[model] = 1; return geminiOnce(key, model, parts, opt, { noThink: true, noMime: flag.noMime, retried: true }); }
      if (opt.json && !flag.noMime) return geminiOnce(key, model, parts, opt, { noThink: true, noMime: true, retried: true });
    }
    if (!res.ok) {
      var msg = (res.json && res.json.error && res.json.error.message) || res.text || '';
      throw ocrErr(res.status, msg, 'gemini');
    }
    if (res.timeout) throw ocrErr(504, 'timeout', 'gemini', 'TIMEOUT');
    var j = res.json;
    var cand = j && j.candidates && j.candidates[0];
    var cparts = cand && cand.content && cand.content.parts;
    var text = cparts ? cparts.map(function (p) { return p.text || ''; }).join('') : '';
    if (!text || !text.trim()) throw ocrErr(204, (cand && cand.finishReason) || 'empty', 'gemini');
    return { model: model, text: text };
  });
}
/* 404·429·5xx·204·타임아웃이면 /v1beta/models에서 지원 모델을 찾아 폴백 */
function geminiWithFallback(key, model, parts, opt) {
  return geminiOnce(key, model, parts, opt, {}).catch(function (e) {
    if (!geminiRetryable(e)) throw e;
    return listGeminiModels(key, 8000).catch(function () { return []; }).then(function (list) {
      var tries = geminiFallbackOrder(list, model).slice(0, 3);
      var chain = Promise.reject(e);
      tries.forEach(function (m) {
        chain = chain.catch(function (prev) {
          if (prev && !geminiRetryable(prev)) throw prev;
          return geminiOnce(key, m, parts, Object.assign({}, opt, { timeoutMs: Math.min(opt.timeoutMs || 45000, 30000) }), {});
        });
      });
      return chain;
    });
  });
}
function geminiOCR(frontOcrDataUrl, backOcrDataUrl) {
  var key = keyOf('gemini');
  if (!key) return Promise.reject(ocrErr(0, '', 'gemini', 'NO_KEY'));
  var model = String(CFG.models.gemini || '').trim() || AI.geminiDefault;
  var parts = [{ inline_data: { mime_type: 'image/jpeg', data: dataUrlToB64(frontOcrDataUrl) } }];
  if (backOcrDataUrl) parts.push({ inline_data: { mime_type: 'image/jpeg', data: dataUrlToB64(backOcrDataUrl) } });
  var opt = { prompt: CARD_OCR_PROMPT, maxTokens: 1200, timeoutMs: 45000, temperature: 0.1, json: true };
  return geminiWithFallback(key, model, parts, opt).then(function (out) {
    var json = parseJsonLoose(out.text);
    if (!json) throw ocrErr(422, out.text.slice(0, 300), 'gemini', 'JSON_PARSE');
    if (CFG.models.gemini !== out.model) { CFG.models.gemini = out.model; saveCfg(); }
    return { json: json, text: out.text, model: out.model };
  });
}

/* =========================================================================
   Groq Vision / Text
   ========================================================================= */
function listGroqModels(key, ms) {
  return fetchT(AI.groqModelsUrl, { headers: { Authorization: 'Bearer ' + key } }, ms || 10000).then(function (res) {
    if (!res.ok) throw ocrErr(res.status, res.text, 'groq');
    return ((res.json && res.json.data) || []).map(function (m) { return m.id || ''; }).filter(Boolean);
  });
}
function pickGroqVisionModels(list) {
  var pref = ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'llama-3.2-11b-vision-preview', 'llama-3.2-90b-vision-preview'];
  var ids = (list || []).filter(function (id) {
    return /(vision|llama-4|scout|maverick|qwen.*vl|pixtral|llava)/i.test(id) && !/whisper|tts|playai|guard|safeguard|compound|orpheus/i.test(id);
  });
  ids.sort(function (a, b) {
    var ia = pref.indexOf(a), ib = pref.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return ids;
}
function groqTextFallbackOrder(list, model, preferNonReasoning) {
  var seen = {}, all = [];
  (list || []).concat(AI.groqCandidates).forEach(function (m) { if (m && !seen[m]) { seen[m] = 1; all.push(m); } });
  var noisy = /whisper|tts|playai|guard|safeguard|orpheus|distil|compound/i;
  all = all.filter(function (m) { return !noisy.test(m); });
  var reasoning = /gpt-oss|qwen|thinking|reason/i;
  var pool;
  if (preferNonReasoning) {
    pool = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'].filter(function (m) { return all.indexOf(m) >= 0 || m === 'llama-3.3-70b-versatile'; })
      .concat(all.filter(function (m) { return !reasoning.test(m); }))
      .concat(all.filter(function (m) { return reasoning.test(m); }));
  } else {
    pool = AI.groqCandidates.filter(function (m) { return all.indexOf(m) >= 0; }).concat(all.filter(function (m) { return AI.groqCandidates.indexOf(m) < 0; }));
  }
  var out = [];
  pool.forEach(function (m) { if (m !== model && out.indexOf(m) < 0) out.push(m); });
  return out;
}
function groqChatOnce(key, model, messages, opt) {
  opt = opt || {};
  var body = { model: model, temperature: opt.temperature == null ? 0.1 : opt.temperature, max_tokens: opt.maxTokens || 1400, messages: messages };
  if (opt.json) body.response_format = { type: 'json_object' };
  return fetchT(AI.groqUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body)
  }, opt.timeoutMs || 45000).then(function (res) {
    if (res.status === 400 && opt.json) {
      return groqChatOnce(key, model, messages, Object.assign({}, opt, { json: false }));
    }
    if (!res.ok) {
      var msg = (res.json && res.json.error && res.json.error.message) || res.text || '';
      throw ocrErr(res.status, msg, 'groq');
    }
    if (res.timeout) throw ocrErr(504, 'timeout', 'groq', 'TIMEOUT');
    var ch = res.json && res.json.choices && res.json.choices[0];
    var t = ch && ch.message && ch.message.content;
    if (!t || !String(t).trim()) throw ocrErr(204, (ch && ch.finish_reason) || 'empty', 'groq');
    return { model: model, text: String(t) };
  });
}
function groqChat(key, model, messages, opt) {
  return groqChatOnce(key, model, messages, opt).catch(function (e) {
    if (!(e.status === 404 || e.status === 204 || e.status === 429 || e.status >= 500 || isTimeout(e) || isNetErr(e))) throw e;
    var preferNonReasoning = e.status === 204;
    return listGroqModels(key, 10000).catch(function () { return []; }).then(function (list) {
      var tries = groqTextFallbackOrder(list, model, preferNonReasoning).slice(0, 4);
      if (!tries.length) throw e;
      var chain = Promise.reject(e);
      tries.forEach(function (m) {
        chain = chain.catch(function (prev) {
          if (prev && prev.status === 401) throw prev;
          return groqChatOnce(key, m, messages, opt);
        });
      });
      return chain;
    });
  });
}
function groqVisionOCR(frontOcrDataUrl, backOcrDataUrl) {
  var key = keyOf('groq');
  if (!key) return Promise.reject(ocrErr(0, '', 'groq', 'NO_KEY'));
  return listGroqModels(key, 10000).catch(function (e) {
    if (e.status === 401 || e.status === 403) throw e;
    return [];
  }).then(function (list) {
    var vision = pickGroqVisionModels(list);
    var fixed = vision.length ? vision : ['meta-llama/llama-4-scout-17b-16e-instruct'];
    if (!vision.length) {
      var noVis = ocrErr(404, 'vision model not listed', 'groq', 'NO_VISION_MODEL');
      throw noVis;
    }
    var content = [{ type: 'text', text: CARD_OCR_PROMPT }];
    content.push({ type: 'image_url', image_url: { url: frontOcrDataUrl } });
    if (backOcrDataUrl) content.push({ type: 'image_url', image_url: { url: backOcrDataUrl } });
    var messages = [{ role: 'user', content: content }];
    var opt = { maxTokens: 1500, temperature: 0.1, timeoutMs: 45000, json: true };
    var chain = Promise.reject(ocrErr(404, '', 'groq'));
    fixed.slice(0, 3).forEach(function (m) {
      chain = chain.catch(function (prev) {
        if (prev && (prev.status === 401 || prev.status === 403)) throw prev;
        return groqChatOnce(key, m, messages, opt);
      });
    });
    return chain;
  }).then(function (out) {
    var json = parseJsonLoose(out.text);
    if (!json) throw ocrErr(422, out.text.slice(0, 300), 'groq', 'JSON_PARSE');
    if (CFG.models.groqVision !== out.model) { CFG.models.groqVision = out.model; saveCfg(); }
    return { json: json, text: out.text, model: out.model };
  });
}
function groqTextOCR(text) {
  var key = keyOf('groq');
  if (!key) return Promise.reject(ocrErr(0, '', 'groq', 'NO_KEY'));
  var model = String(CFG.models.groq || '').trim() || AI.groqDefault;
  var messages = [{ role: 'user', content: GROQ_TEXT_PROMPT + String(text || '').slice(0, 6000) }];
  var opt = { maxTokens: 1500, temperature: 0.1, timeoutMs: 30000, json: true };
  return groqChat(key, model, messages, opt).then(function (out) {
    var json = parseJsonLoose(out.text);
    if (!json) throw ocrErr(422, out.text.slice(0, 300), 'groq', 'JSON_PARSE');
    if (CFG.models.groq !== out.model) { CFG.models.groq = out.model; saveCfg(); }
    return { json: json, text: out.text, model: out.model };
  });
}

/* =========================================================================
   로컬 Tesseract.js (kor+eng)
   ========================================================================= */
var TESS_LOADING = null;
var TESS_SRCS = ['./vendor/tesseract.min.js', 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js'];
function loadScriptOnce(src) {
  return new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = function () { resolve(); };
    s.onerror = function () { try { s.remove(); } catch (e) { } reject(new Error('script ' + src)); };
    document.head.appendChild(s);
  });
}
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (TESS_LOADING) return TESS_LOADING;
  TESS_LOADING = new Promise(function (resolve, reject) {
    var idx = 0;
    function next() {
      if (idx >= TESS_SRCS.length) { TESS_LOADING = null; reject(new Error('Tesseract.js를 불러오지 못했습니다')); return; }
      var src = TESS_SRCS[idx++];
      loadScriptOnce(src).then(function () {
        if (window.Tesseract && window.Tesseract.recognize) resolve(window.Tesseract);
        else next();
      }).catch(next);
    }
    next();
  });
  return TESS_LOADING;
}
function tesseractText(dataUrl, onProgress) {
  return loadTesseract().then(function (T) {
    var job = T.recognize(dataUrl, 'kor+eng', {
      logger: function (m) {
        if (onProgress && m && m.status === 'recognizing text') {
          try { onProgress(Math.max(0, Math.min(100, Math.round((m.progress || 0) * 100)))); } catch (e) { }
        }
      }
    });
    var timeout = new Promise(function (_, rej) { setTimeout(function () { rej(ocrErr(504, 'OCR 시간 초과', '', 'TIMEOUT')); }, 90000); });
    return Promise.race([job, timeout]);
  }).then(function (res) {
    return String((res && res.data && res.data.text) || '').trim();
  });
}
function tesseractWithBack(frontOcr, backOcr, onStep) {
  return tesseractText(frontOcr, function (p) { if (onStep) onStep('기기에서 글자 인식(OCR) 중… ' + p + '%', 45 + Math.round(p * 0.18)); }).then(function (fText) {
    if (!backOcr) return fText;
    return tesseractText(backOcr, null).then(function (bText) { return [fText, bText].filter(Boolean).join('\n'); }, function () { return fText; });
  });
}

/* =========================================================================
   결과 정규화 · 정규식 파서
   ========================================================================= */
function formatPhone(raw) {
  var d = digitsOnly(raw);
  if (!d) return '';
  if (d.indexOf('82') === 0 && d.length >= 11 && d.indexOf('02') !== 0) d = '0' + d.slice(2);
  if (/^1[016789]/.test(d)) d = '0' + d;
  if (d.indexOf('02') === 0) {
    if (d.length === 9) return '02-' + d.slice(2, 5) + '-' + d.slice(5);
    if (d.length === 10) return '02-' + d.slice(2, 6) + '-' + d.slice(6);
    return d;
  }
  if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  if (d.length === 8 && /^1[5-9]/.test(d)) return d.slice(0, 4) + '-' + d.slice(4);
  return d;
}
function emptyFields() {
  return { name: '', company: '', dept: '', title: '', mobile: '', tel: '', fax: '', email: '', website: '', address: '', memo: '' };
}
function firstOf(obj, keys) {
  for (var i = 0; i < keys.length; i++) {
    var v = obj[keys[i]];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return '';
}
function normalizeFields(input) {
  var o = (input && typeof input === 'object') ? input : {};
  var out = emptyFields();
  out.name = firstOf(o, ['name', '이름', 'fullName', 'full_name', '성명']).slice(0, 60);
  out.company = firstOf(o, ['company', '회사', '회사명', 'companyName', 'company_name', 'organization', 'org', '직장']).slice(0, 120);
  out.dept = firstOf(o, ['dept', 'department', '부서', '팀', 'division']).slice(0, 80);
  out.title = firstOf(o, ['title', 'position', '직책', '직함', 'rank']).slice(0, 60);
  out.mobile = formatPhone(firstOf(o, ['mobile', 'cell', 'cellphone', 'phone', '휴대폰', '전화', '전화번호', 'mobilePhone']));
  out.tel = firstOf(o, ['tel', 'telephone', 'office', 'officePhone', 'phoneNumber', '유선전화', '유선', '회사전화']);
  out.tel = /^01[016789]/.test(digitsOnly(out.tel)) && !out.mobile ? formatPhone(out.tel) : formatPhone(out.tel);
  out.fax = formatPhone(firstOf(o, ['fax', '팩스', 'faxNumber']));
  if (out.mobile && out.tel && digitsOnly(out.tel) === digitsOnly(out.mobile)) out.tel = '';
  if (/^01[016789]/.test(digitsOnly(out.tel))) { if (!out.mobile) out.mobile = out.tel; out.tel = ''; }
  out.email = firstOf(o, ['email', 'e-mail', 'mail', '이메일']).replace(/\s+/g, '');
  out.website = firstOf(o, ['website', 'url', 'homepage', 'web', '웹사이트', '홈페이지']).replace(/\s+/g, '');
  out.address = firstOf(o, ['address', 'addr', '주소', '소재지']).slice(0, 240);
  out.memo = firstOf(o, ['memo', 'note', 'notes', '메모', '비고']).slice(0, 1000);
  return out;
}
var TITLE_WORDS = ['대표이사', '부회장', '회장', '사장', '부사장', '전무', '상무', '이사', '본부장', '실장', '팀장', '파트장', '소장', '원장', '센터장', '연구소장', '과장', '차장', '부장', '대리', '주임', '사원', '선임', '책임', '수석', '연구원', '교수', '강사', '변호사', '회계사', '박사', '매니저', '디렉터', 'CEO', 'CTO', 'CFO', 'COO', 'VP', 'Director', 'Manager', 'Head'];
var COMPANY_RE = /(주식회사|\(주\)|㈜|유한회사|\(유\)|Inc\.?|Corp\.?|Ltd\.?|LLC|Co\.,?\s?Ltd|테크|테크놀로지|시스템|솔루션|소프트|그룹|은행|증권|대학교|대학|병원|의원|연구원|연구소|공사|공단|재단|협회|학회|센터|바이오|전자|건설|물산|상사|엔터|미디어|통신|에너지|모터스|제약|항공|해운|물류|보험)/i;
var DEPT_RE = /(팀|사업부|본부|연구소|연구부|센터|실|부|과|그룹|랩|Lab|Department|Division|Unit)$/i;
var ADDR_REGION = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/;
var PHONE_RE = /(?:\+?82[\s\-.)]*)?(?:0?1[016789]|0[2-9]\d?|070)[\s\-.)]*\d{3,4}[\s\-.]*\d{4}/g;
var MOBILE_RE = /^01[016789]/;
var EMAIL_RE = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/;
var WEB_RE = /(?:https?:\/\/)?(?:www\.)?[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.(?:co\.kr|or\.kr|go\.kr|ac\.kr|ne\.kr|com|kr|net|org|io|ai|dev|app|biz|info)(?:\/[^\s]*)?/i;

function titleInLine(line) {
  var best = '';
  for (var i = 0; i < TITLE_WORDS.length; i++) {
    var w = TITLE_WORDS[i];
    if (line.indexOf(w) >= 0 && w.length > best.length) best = w;
  }
  return best;
}
function looksLikeAddress(line) {
  if (ADDR_REGION.test(line) && /(시|도|구|군|로|길|동|읍|면)/.test(line) && line.replace(/\s/g, '').length >= 8) return true;
  if (/(로|길)\s*\d+(-\d+)?/.test(line) && /(동|층|호|번지|건물|빌딩|타워)/.test(line)) return true;
  if (/^(주소|Address|ADDRESS)\s*[:：]?/.test(line)) return true;
  return false;
}
function stripLabel(line) {
  return line.replace(/^(이름|성명|Name|회사명?|Company|부서|Department|직책|직함|Title|휴대폰|Mobile|Cell|전화|Tel|TEL|팩스|Fax|FAX|이메일|E-?mail|Email|웹사이트|Website|주소|Address)\s*[:：]\s*/i, '').trim();
}
function isNoiseLine(line) {
  var s = String(line || '').trim();
  if (s.length < 2) return true;
  if (s.match(PHONE_RE) || EMAIL_RE.test(s)) return false;
  var alnum = (s.match(/[가-힣A-Za-z]/g) || []).length;
  var digits = (s.match(/\d/g) || []).length;
  var junk = (s.match(/[^가-힣A-Za-z0-9\s]/g) || []).length;
  if (s.length >= 16 && alnum / s.length < 0.25) return true;   /* 긴 숫자·기호 쓰레기 줄 */
  if (alnum === 0 && digits === 0) return true;                  /* 기호만 있는 줄 */
  if (s.length >= 8 && junk / s.length > 0.55 && alnum <= 1) return true;
  return false;
}
function parseCardText(raw) {
  var out = emptyFields();
  var src = String(raw || '').replace(/\r/g, '\n').replace(/[|│┃]/g, ' ').replace(/[ \t\u00A0]+/g, ' ');
  var lines = src.split('\n').map(function (s) {
    return s.replace(/^[\s!@#$%^&*_+=~`|\\<>?;:'"·•\-–—\[\]{}:：]+/, '').replace(/[\s!@#$%^&*_+=~`|\\<>?;:'"·•\-–—\[\]{}:：]+$/, '').trim();
  }).filter(function (s) { return s && !isNoiseLine(s); });
  if (!lines.length) return out;

  /* 이메일 */
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(EMAIL_RE);
    if (m) { out.email = m[0].replace(/^[.\-_]+|[.\-_]+$/g, ''); break; }
  }
  /* 웹사이트 */
  for (var w = 0; w < lines.length; w++) {
    var ln = lines[w];
    if (!ln || EMAIL_RE.test(ln)) continue;
    var wm = ln.match(WEB_RE);
    if (wm) {
      var cand = wm[0].replace(/[.,;)]+$/g, '');
      if (out.email && out.email.toLowerCase().indexOf(cand.split('/')[0].toLowerCase()) >= 0) continue;
      out.website = /^https?:\/\//i.test(cand) ? cand : ('https://' + cand);
      break;
    }
  }
  /* 전화번호: 휴대폰 / 유선 / 팩스 */
  lines.forEach(function (line) {
    var isFax = /fax|팩스/i.test(line);
    var isMobileHint = /mobile|cell|휴대|핸드폰|HP/i.test(line);
    var clean = line.replace(/(\d)\s*[-.]\s*(\d)/g, '$1-$2');
    var found = clean.match(PHONE_RE);
    if (!found) return;
    found.forEach(function (tok) {
      var d = digitsOnly(tok);
      if (d.indexOf('82') === 0 && d.length >= 11) d = '0' + d.slice(2);
      if (/^1[016789]/.test(d)) d = '0' + d;
      var f = formatPhone(d);
      if (MOBILE_RE.test(d)) { if (!out.mobile) out.mobile = f; }
      else if (isFax) { if (!out.fax) out.fax = f; }
      else if (isMobileHint) { if (!out.mobile) out.mobile = f; }
      else if (!out.tel) out.tel = f;
      else if (!out.fax && isFax) out.fax = f;
    });
  });
  /* 주소 */
  var addrCand = '';
  lines.forEach(function (line) {
    if (EMAIL_RE.test(line) || line.match(PHONE_RE) || /^https?:/i.test(line)) return;
    if (looksLikeAddress(line) && line.length > addrCand.length) addrCand = line;
  });
  if (addrCand) out.address = stripLabel(addrCand).replace(/\s{2,}/g, ' ').slice(0, 240);

  /* 직책 */
  var titleLineIdx = -1;
  lines.forEach(function (line, idx) {
    var tw = titleInLine(line);
    if (tw && !out.title) { out.title = tw; titleLineIdx = idx; }
  });
  /* 부서 */
  lines.forEach(function (line) {
    if (out.dept) return;
    if (line === out.address || line === out.company) return;
    if (EMAIL_RE.test(line) || line.match(PHONE_RE) || /^https?:/i.test(line)) return;
    var cleaned = line.replace(titleInLine(line), '').trim();
    if (!cleaned || cleaned.length > 26) return;
    if (DEPT_RE.test(cleaned) && !looksLikeAddress(cleaned)) out.dept = cleaned;
  });
  /* 회사 */
  var compCand = '';
  lines.forEach(function (line) {
    if (line === out.address || line === out.dept || line === out.title) return;
    if (EMAIL_RE.test(line) || line.match(PHONE_RE) || /^https?:/i.test(line) || looksLikeAddress(line)) return;
    if (line.length > 34) return;
    var strong = /(주식회사|\(주\)|㈜|유한회사|\(유\)|Inc\.?$|Corp\.?$|Ltd\.?$|LLC$)/.test(line);
    var weak = COMPANY_RE.test(line) && !titleInLine(line) && !DEPT_RE.test(line);
    if ((strong || weak) && line.length > compCand.length) compCand = line;
  });
  if (!compCand) {
    lines.forEach(function (line, idx) {
      if (idx > 4) return;
      if (line === out.address || line === out.dept || line === out.title) return;
      if (EMAIL_RE.test(line) || line.match(PHONE_RE) || /^https?:/i.test(line) || looksLikeAddress(line)) return;
      if (titleInLine(line) || DEPT_RE.test(line)) return;
      if (/^[가-힣]{2,4}$/.test(line)) return;
      if (line.length >= 2 && line.length <= 30 && line.length > compCand.length && /[A-Za-z가-힣]/.test(line)) compCand = line;
    });
  }
  out.company = compCand.slice(0, 120);

  /* 이름 */
  var best = { score: -999, name: '' };
  lines.forEach(function (line, idx) {
    if (line === out.company || line === out.dept || line === out.address) return;
    if (EMAIL_RE.test(line) || line.match(PHONE_RE) || /^https?:/i.test(line)) return;
    var candidate = '';
    var extra = 0;
    var tw = titleInLine(line);
    if (tw) {
      var rest = line.replace(tw, '').replace(/[\s,/·\-()]+/g, ' ').trim();
      if (/^[가-힣]{2,4}(\s[가-힣])?$/.test(rest.replace(/\s/g, '').length <= 4 ? rest.replace(/\s/g, '') : rest)) {
        candidate = rest.replace(/\s/g, ''); extra = 4;
      }
    }
    if (!candidate) {
      var compact = line.replace(/\s+/g, '');
      if (/^[가-힣]{2,4}$/.test(compact) && !titleInLine(compact) && !COMPANY_RE.test(compact) && !DEPT_RE.test(compact) && !looksLikeAddress(compact)) {
        candidate = compact;
      } else if (/^[\u4E00-\u9FFF]{2,4}$/.test(compact)) {
        candidate = compact;
      } else if (/^[A-Z][a-z]+(\s[A-Z][a-z]+){1,2}$/.test(line)) {
        candidate = line; extra = -1;
      }
    }
    if (!candidate) return;
    var score = 10 - idx + extra;
    if (idx + 1 < lines.length) {
      var nxt = lines[idx + 1];
      if (titleInLine(nxt)) score += 3;
      if (COMPANY_RE.test(nxt) || /(주식회사|\(주\)|㈜)/.test(nxt)) score += 2;
      if (DEPT_RE.test(nxt)) score += 1;
    }
    if (idx - 1 >= 0) {
      var prv = lines[idx - 1];
      if (COMPANY_RE.test(prv) || /(주식회사|\(주\)|㈜)/.test(prv)) score += 1;
    }
    if (candidate === out.company || candidate === out.dept) score -= 8;
    if (score > best.score) best = { score: score, name: candidate };
  });
  out.name = (best.name || '').slice(0, 60);

  /* 메모: 슬로건 등 남는 줄이 있으면 간단히 (2줄까지) */
  var leftovers = lines.filter(function (line) {
    if (!line || line.length < 3) return false;
    if (line === out.name || line === out.company || line === out.dept || line === out.title || line === out.address) return false;
    if (EMAIL_RE.test(line) || line.match(PHONE_RE) || /^https?:/i.test(line) || WEB_RE.test(line)) return false;
    if (out.website && line.indexOf(out.website.replace(/^https?:\/\//i, '')) >= 0) return false;
    var rs = line;
    if (out.title) rs = rs.replace(out.title, '');
    if (out.dept) rs = rs.replace(out.dept, '');
    if (out.name) rs = rs.replace(out.name, '');
    rs = rs.replace(/[\s|/·,\-~]+/g, '');
    if (!rs) return false;
    return true;
  });
  if (leftovers.length) out.memo = leftovers.slice(0, 2).join(' / ').slice(0, 160);
  return out;
}

/* =========================================================================
   다단계 OCR 통합
   ========================================================================= */
function recognizeCard(frontOcr, backOcr, onStep) {
  onStep = onStep || function () { };
  var errors = [];
  var preText = '';
  var steps = [];

  function tryGemini() {
    if (!keyOf('gemini')) return Promise.resolve(null);
    onStep('Gemini Vision으로 명함을 읽는 중…', 25);
    return geminiOCR(frontOcr, backOcr).then(function (g) {
      return { fields: normalizeFields(g.json), engine: 'gemini', model: g.model, label: 'Gemini Vision (' + g.model + ')', raw: g.text, errors: errors };
    }).catch(function (e) {
      steps.push('Gemini ' + aiHttpErrText(e, 'Gemini'));
      errors.push('Gemini ' + aiHttpErrText(e, 'Gemini'));
      return null;
    });
  }
  function tryGroq() {
    if (!keyOf('groq')) return Promise.resolve(null);
    onStep('Groq Vision으로 명함을 읽는 중…', 32);
    return groqVisionOCR(frontOcr, backOcr).then(function (gv) {
      return { fields: normalizeFields(gv.json), engine: 'groq-vision', model: gv.model, label: 'Groq Vision (' + gv.model + ')', raw: gv.text, errors: errors };
    }).catch(function (e) {
      if (e && e.code !== 'NO_VISION_MODEL') errors.push('Groq Vision ' + aiHttpErrText(e, 'Groq'));
      /* OCR 텍스트 → Groq 정리 */
      onStep('기기에서 글자 인식(OCR) 중…', 42);
      return tesseractWithBack(frontOcr, backOcr, onStep).then(function (text) {
        preText = text;
        if (!text) throw ocrErr(204, '글자를 찾지 못했습니다', 'tesseract');
        onStep('Groq로 명함 정보를 정리하는 중…', 70);
        return groqTextOCR(text).then(function (gt) {
          return { fields: normalizeFields(gt.json), engine: 'groq-text', model: gt.model, label: '로컬 OCR + Groq 정리 (' + gt.model + ')', raw: text, errors: errors };
        });
      }).catch(function (e2) {
        errors.push('Groq ' + aiHttpErrText(e2, 'Groq'));
        return null;
      });
    });
  }
  function tryLocal() {
    onStep(preText ? '명함 글자를 정리하는 중…' : '기기에서 글자 인식(OCR) 중…', 48);
    var pr = preText ? Promise.resolve(preText) : tesseractWithBack(frontOcr, backOcr, onStep);
    return pr.then(function (text) {
      if (!text) throw ocrErr(204, '글자를 찾지 못했습니다', 'tesseract');
      return { fields: parseCardText(text), engine: 'tesseract', model: '', label: errors.length ? '로컬 OCR (Tesseract) · AI 대신' : '로컬 OCR (Tesseract)', raw: text, errors: errors };
    });
  }

  return tryGemini().then(function (r) { return r || tryGroq(); }).then(function (r) { return r || tryLocal(); })
    .catch(function (e) {
      errors.push('로컬 OCR ' + aiHttpErrText(e, 'Tesseract'));
      var err = new Error('명함 글자를 읽지 못했습니다. 사진을 다시 찍거나 직접 입력해 주세요.');
      err.errors = errors;
      throw err;
    });
}

/* =========================================================================
   연결 테스트 (타임아웃 10초 · maxOutputTokens 256)
   ========================================================================= */
function testGeminiKey(key) {
  key = String(key || '').trim();
  if (!key) return Promise.resolve({ ok: false, message: 'Gemini API 키를 입력해 주세요' });
  if (/^ghp_|^github_pat_/.test(key)) return Promise.resolve({ ok: false, message: 'GitHub 토큰이 Gemini 키 칸에 입력됐습니다 — 위 GitHub 토큰 칸에 넣어 주세요' });
  if (/^gsk_/.test(key)) return Promise.resolve({ ok: false, message: 'Groq API 키(gsk_)입니다 — 아래 Groq API 키 칸에 넣어 주세요' });
  if (!/^AIza/.test(key)) return Promise.resolve({ ok: false, message: 'Gemini API 키는 보통 AIza로 시작합니다 — 키를 다시 확인해 주세요' });
  var model = String(CFG.models.gemini || '').trim() || AI.geminiDefault;
  var opt = { prompt: '연결 테스트입니다. "OK"라고만 답하세요.', maxTokens: 256, timeoutMs: 10000, json: false };
  return geminiWithFallback(key, model, [], opt).then(function (out) {
    if (CFG.models.gemini !== out.model) { CFG.models.gemini = out.model; saveCfg(); }
    return { ok: true, model: out.model, message: '✓ Gemini 연결 성공 (' + out.model + ')' };
  }).catch(function (e) {
    var msg;
    if (isTimeout(e)) msg = '응답 시간 초과 (10초) — 네트워크나 모델 상태를 확인해 주세요';
    else if (isNetErr(e)) msg = '네트워크에 연결하지 못했습니다';
    else if (e.status === 401 || e.status === 403) msg = '키가 올바르지 않거나 만료되었습니다 (401) — 입력한 키를 다시 확인해 주세요';
    else if (e.status === 404) msg = '모델을 찾지 못했습니다 (404) — 잠시 뒤 다시 시도해 주세요';
    else if (e.status === 429) msg = 'Gemini 무료 사용 한도 초과 (429) — 잠시 후 다시 시도하거나 다른 모델을 시도해 주세요';
    else if (e.status === 204) msg = '모델이 빈 응답을 보냈습니다 (204) — 잠시 후 다시 시도해 주세요';
    else if (e.status === 400) msg = /api_key_invalid|api key not valid|invalid api key|api key expired/i.test(e.detail || '') ? '키가 올바르지 않거나 만료됐습니다 (400)' : '요청이 거부되었습니다 (400)';
    else if (e.status >= 500) msg = 'Gemini 서버가 잠시 불안정합니다 (' + e.status + ') — 조금 뒤 다시 시도해 주세요';
    else msg = '연결 테스트 실패' + (e.status ? ' (HTTP ' + e.status + ')' : '');
    return { ok: false, message: msg, status: e.status };
  });
}
function testGroqKey(key) {
  key = String(key || '').trim();
  if (!key) return Promise.resolve({ ok: false, message: 'Groq API 키를 입력해 주세요' });
  if (/^ghp_|^github_pat_/.test(key)) return Promise.resolve({ ok: false, message: 'GitHub 토큰이 Groq 키 칸에 입력됐습니다 — 위 GitHub 토큰 칸에 넣어 주세요' });
  if (/^AIza/.test(key)) return Promise.resolve({ ok: false, message: 'Gemini API 키(AIza…)입니다 — 위 Gemini API 키 칸에 넣어 주세요' });
  if (!/^gsk_/.test(key)) return Promise.resolve({ ok: false, message: 'Groq API 키는 gsk_ 로 시작합니다 — 키를 다시 확인해 주세요' });
  var model = String(CFG.models.groq || '').trim() || AI.groqDefault;
  var messages = [{ role: 'user', content: '연결 테스트입니다. "OK"라고만 답하세요.' }];
  var opt = { maxTokens: 256, timeoutMs: 10000, json: false };
  return groqChat(key, model, messages, opt).then(function (out) {
    if (CFG.models.groq !== out.model) { CFG.models.groq = out.model; saveCfg(); }
    return { ok: true, model: out.model, message: '✓ Groq 연결 성공 (' + out.model + ')' };
  }).catch(function (e) {
    var msg;
    if (isTimeout(e)) msg = '응답 시간 초과 (10초) — 네트워크나 모델 상태를 확인해 주세요';
    else if (isNetErr(e)) msg = '네트워크에 연결하지 못했습니다';
    else if (e.status === 401 || e.status === 403) msg = '키가 올바르지 않거나 만료되었습니다 (401) — 입력한 키를 다시 확인해 주세요';
    else if (e.status === 404) msg = '모델을 찾지 못했습니다 (404) — 잠시 뒤 다시 시도해 주세요';
    else if (e.status === 429) msg = 'Groq 무료 사용 한도 초과 (429) — 10~20초 뒤 다시 시도해 주세요';
    else if (e.status === 204) msg = '모델이 빈 응답을 보냈습니다 (204) — 다른 모델로도 실패했습니다';
    else if (e.status === 400) msg = '요청이 거부되었습니다 (400) — 키 종류를 확인해 주세요';
    else if (e.status >= 500) msg = 'Groq 서버가 잠시 불안정합니다 (' + e.status + ') — 조금 뒤 다시 시도해 주세요';
    else msg = '연결 테스트 실패' + (e.status ? ' (HTTP ' + e.status + ')' : '');
    return { ok: false, message: msg, status: e.status };
  });
}
