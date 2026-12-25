/* =========================================================================
   여행 보드 · ai.js
   AI 연결(Groq · Gemini) — 연결 테스트 · 여행 자동 추천 · 문서 일정 추출
   공용 API 키(pickle-workspace/shared/api-keys.json) 병합 동기화
   ========================================================================= */
'use strict';

var GROQ_DEFAULT = 'openai/gpt-oss-120b';
var GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
var GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
var GEMINI_DEFAULT = 'gemini-3.8-flash';   /* 빠르고 안정적인 Flash 계열 우선 */
var GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
var GROQ_CANDIDATES = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'];
var GEMINI_CANDIDATES = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-4-neon', 'gemini-4-hydrogen'];
var GEMINI_SLOW_MODEL = 'gemini-4-hydrogen';   /* 503·지연이 잦았던 예전 기본 모델 — 저장돼 있으면 비우고 빠른 기본 모델로 옮깁니다 */
var GEMINI_TIMEOUT_FIRST = 10000;        /* 짧은 호출(연결 테스트 등) 첫 시도 10초 — 막힌 모델에서 수십 초를 기다리지 않음 */
var GEMINI_TIMEOUT_RETRY = 8000;         /* 짧은 호출 폴백 재시도 8초 */
var GEMINI_TIMEOUT_LONG_FIRST = 30000;   /* 긴 생성(코스 추천·일정 추출·OCR) 첫 시도 30초 */
var GEMINI_TIMEOUT_LONG_RETRY = 20000;   /* 긴 생성 폴백 재시도 20초 */
var AI_LONG_TOTAL_TIMEOUT = 60000;       /* 긴 호출(long:true) 전체 상한 60초 — 폴백 모델을 여러 개 돌아도 2분 넘게 멈추지 않습니다 */
var EXTRACT_DEADLINE_GRACE = 1200;       /* 전체 상한이 얼마 안 남았으면 새 모델 시도·모델 목록 조회를 시작하지 않음 */
var GEMINI_TIMEOUT_LIST = 8000;          /* 모델 목록 조회 8초 */
var AI_LONG_MAX_TOKENS = 1000;           /* maxTokens가 이 이상이거나 long:true면 긴 생성 호출로 봅니다 */
var EXTRACT_MAX_CHARS = 20000;           /* 문서에서 AI로 넘기는 최대 글자 수 — 7박 9일 일정표(12,000자대) PDF도 잘리지 않게 */
var GEMINI_NO_THINK = {};           /* thinkingConfig 미지원(400)으로 확인된 모델 — 이번 세션에서는 빼고 호출 */

/* ------------------------------ 키 상태 ------------------------------ */
function engineLabel(e){ return e === 'gemini' ? 'Gemini' : e === 'groq' ? 'Groq' : 'AI'; }
function keyOf(eng){ return String((CFG.keys && CFG.keys[eng]) || '').trim(); }
function activeEngine(){
  var sel = CFG.engine === 'gemini' ? 'gemini' : 'groq';
  if(keyOf(sel)) return sel;
  var other = sel === 'groq' ? 'gemini' : 'groq';
  if(keyOf(other)) return other;
  return null;
}
function activeModel(eng){ return String((CFG.models && CFG.models[eng]) || '').trim() || (eng === 'gemini' ? GEMINI_DEFAULT : GROQ_DEFAULT); }
function aiErr(status, detail, eng){
  var e = new Error('HTTP ' + status); e.status = status; e.detail = String(detail || ''); e.eng = eng || ''; return e;
}
function errText(e){
  if(!e) return '알 수 없는 오류가 발생했습니다.';
  if(e.code === 'NO_KEY') return 'AI API 키가 없습니다. 설정에서 Groq(무료) 또는 Gemini 키를 등록해 주세요.';
  if(e.code === 'TIMEOUT') return 'AI 응답 시간이 초과되었습니다(' + Math.round(AI_LONG_TOTAL_TIMEOUT / 1000) + '초). 잠시 후 다시 시도하거나 파일을 나눠 주세요.';
  if(e.code === 'JSON_PARSE') return 'AI 응답을 일정 JSON 형식으로 읽지 못했습니다(응답이 잘렸거나 형식이 맞지 않음). 다시 시도해 주세요.';
  if(e.code === 'EMPTY_RESULT') return '문서에서 일정 항목을 찾지 못했습니다.';
  if(e.name === 'AbortError' || /aborted/i.test(e.message || '')) return 'AI 응답이 너무 늦어 연결을 끊었습니다. 잠시 후 다시 시도해 주세요.';
  if(e.status === 401 || e.status === 403) return 'AI API 키가 올바르지 않거나 권한이 없습니다(' + e.status + '). 설정에서 키를 다시 확인해 주세요.';
  if(e.status === 404) return '모델을 찾지 못했습니다(404). 모델 칸을 비우고 다시 시도하면 쓸 수 있는 모델을 자동으로 찾습니다.';
  if(e.status === 204) return 'AI 모델이 빈 응답을 보냈습니다(빈 응답). 잠시 후 다시 시도해 주세요.';
  if(e.status === 400){ if(/api_key_invalid|api key not valid|invalid api key|api key expired/i.test(e.detail || '')) return 'AI API 키가 올바르지 않거나 만료됐습니다. 설정에서 키를 다시 확인해 주세요.'; return '요청을 처리하지 못했습니다(400). 모델 이름이나 입력 내용을 확인해 주세요.'; }
  if(e.status === 413) return '요청 내용이 너무 커서 처리하지 못했습니다. 파일을 나누거나 텍스트를 줄여 주세요.';
  if(e.status === 429){
    if(e.eng === 'groq') return /per day|daily|rpd/i.test(e.detail) ? 'Groq 무료 하루 한도를 다 썼습니다(429). 내일 다시 쓰거나 다른 엔진 키를 넣어 주세요.' : 'Groq 분당 요청 한도에 걸렸습니다(429). 10~20초 뒤 다시 시도해 주세요.';
    if(e.eng === 'gemini') return 'Gemini 무료 한도(429)에 걸렸습니다. 다른 Gemini 모델로도 모두 한도에 걸려 자동 전환이 안 되니, 잠시 후 다시 시도하거나 Groq 키를 넣어 주세요.';
    return 'AI 사용 한도에 걸렸습니다(429). 잠시 후 다시 시도해 주세요.';
  }
  if(e.status >= 500) return 'AI 서버가 잠시 불안정합니다(' + e.status + '). 조금 뒤 다시 시도해 주세요.';
  if(!e.status) return 'AI에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
  return e.message || ('AI 호출에 실패했습니다(' + (e.status || '?') + '). 잠시 후 다시 시도해 주세요.');
}
/* 전체 시간 상한(deadline) 공용 도우미 — 남은 시간이 없으면 TIMEOUT 오류, 있으면 그 안으로 타임아웃을 줄입니다 */
function aiTimeoutErr(cause){
  var e = new Error('TIMEOUT'); e.code = 'TIMEOUT'; e.name = 'TimeoutError';
  if(cause && cause.eng) e.eng = cause.eng;
  return e;
}
function aiTimeoutFor(opt, baseMs){
  var b = Number(baseMs || 0) || 25000;
  var dl = opt && Number(opt.deadline || 0);
  if(!dl) return b;
  var remain = dl - Date.now();
  if(remain <= EXTRACT_DEADLINE_GRACE) throw aiTimeoutErr();
  return Math.min(b, remain);
}

/* ------------------------------ Groq ------------------------------ */
function listGroqModels(key){
  return fetchT(GROQ_MODELS_URL, { headers:{ Authorization:'Bearer ' + key } }, 15000).then(function(res){
    return res.text().then(function(txt){
      if(!res.ok) throw aiErr(res.status, txt, 'groq');
      var j = {}; try{ j = JSON.parse(txt); }catch(e){}
      var list = (j.data || []).map(function(m){ return m.id || ''; })
        .filter(function(id){ return id && !/whisper|tts|playai|guard|safeguard|orpheus|distil|compound/i.test(id); });
      list.sort(function(a, b){
        var ia = GROQ_CANDIDATES.indexOf(a), ib = GROQ_CANDIDATES.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      return list;
    });
  });
}
function groqOnce(key, model, messages, opt){
  opt = opt || {};
  var body = { model:model, temperature: opt.temperature == null ? 0.6 : opt.temperature, max_tokens: opt.maxTokens || 900, messages: messages };
  if(opt.json) body.response_format = { type:'json_object' };
  return fetchT(GROQ_URL, {
    method:'POST', headers:{ 'Content-Type':'application/json', Authorization:'Bearer ' + key }, body: JSON.stringify(body)
  }, aiTimeoutFor(opt, opt.timeoutMs || opt.timeout || 60000)).then(function(res){
    return res.text().then(function(txt){
      if(!res.ok) throw aiErr(res.status, txt, 'groq');
      var j = {}; try{ j = JSON.parse(txt); }catch(e){ throw aiErr(204, txt, 'groq'); }
      var ch = j.choices && j.choices[0];
      var t = ch && ch.message && ch.message.content;
      if(!t || !String(t).trim()) throw aiErr(204, 'empty', 'groq');
      return { model:model, text:String(t), engine:'groq', finishReason: (ch && ch.finish_reason) || '' };
    });
  });
}
function groqTry(key, model, messages, opt){
  return groqOnce(key, model, messages, opt).catch(function(err){
    if(err && err.status === 400 && opt && opt.json) return groqOnce(key, model, messages, Object.assign({}, opt, { json:false }));
    throw err;
  });
}
function groqFallbackOrder(list, model, preferChat){
  var seen = {}, all = [];
  (list || []).concat(GROQ_CANDIDATES).forEach(function(m){ if(m && !seen[m]){ seen[m] = 1; all.push(m); } });
  var reasoning = /gpt-oss|qwen|thinking|reason/i;
  var pool;
  if(preferChat){
    /* 빈 응답(추론 모델) → llama-3.3-70b-versatile 같은 비추론 모델을 먼저 */
    pool = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'].filter(function(m){ return all.indexOf(m) >= 0 || m === 'llama-3.3-70b-versatile'; })
      .concat(all.filter(function(m){ return !reasoning.test(m); }))
      .concat(all.filter(function(m){ return reasoning.test(m); }));
  } else {
    pool = GROQ_CANDIDATES.filter(function(m){ return all.indexOf(m) >= 0; }).concat(all.filter(function(m){ return GROQ_CANDIDATES.indexOf(m) < 0; }));
  }
  var out = []; pool.forEach(function(m){ if(m !== model && out.indexOf(m) < 0) out.push(m); });
  return out;
}
function runGroq(key, messages, opt){
  opt = opt || {};
  var model = activeModel('groq');
  return groqTry(key, model, messages, opt).catch(function(e){
    if(e.status !== 404 && e.status !== 204) throw e;
    var preferChat = e.status === 204;
    return listGroqModels(key).catch(function(){
      if(preferChat) return GROQ_CANDIDATES.filter(function(m){ return m !== 'openai/gpt-oss-120b' || true; });
      return [];
    }).then(function(list){
      var tries = groqFallbackOrder(list, model, preferChat).filter(function(m){ return /^[a-z0-9]/i.test(m); }).slice(0, 5);
      var chain = Promise.reject(e);
      tries.forEach(function(m){
        chain = chain.catch(function(prev){
          if(prev && prev.status === 401) throw prev;
          return groqTry(key, m, messages, opt).then(function(out){
            CFG.models.groq = m; saveCfg();
            return out;
          });
        });
      });
      return chain;
    });
  });
}

/* ------------------------------ Gemini ------------------------------ */
function pickGemini(list){
  var ids = [];
  (list || []).forEach(function(m){
    var id = String(m.name || '').replace(/^models\//, '');
    if(!id || !/^gemini-/i.test(id)) return;
    if(/embedding|embed|imagen|image|tts|audio|live|veo|vision|aqa|learnlm/i.test(id)) return;
    var methods = m.supportedGenerationMethods || [];
    if(methods.length && methods.indexOf('generateContent') < 0) return;
    ids.push(id);
  });
  var out = [];
  GEMINI_CANDIDATES.forEach(function(c){ if(ids.indexOf(c) >= 0 && out.indexOf(c) < 0) out.push(c); });
  ids.filter(function(id){ return out.indexOf(id) < 0 && /^gemini-[34]/i.test(id); }).sort().reverse().forEach(function(id){ out.push(id); });
  ids.filter(function(id){ return out.indexOf(id) < 0; }).forEach(function(id){ out.push(id); });
  var light = /lite|8b|thinking|preview|exp/i;
  return out.filter(function(id){ return !light.test(id); }).concat(out.filter(function(id){ return light.test(id); }));
}
/* 호출 성격 구분 — 여행 코스·일정 JSON·OCR처럼 수천 토큰을 생성하는 호출은 maxTokens>=1000 또는 long:true */
function aiIsLongCall(opt){
  if(!opt) return false;
  if(opt.long === true) return true;
  return Number(opt.maxTokens || 0) >= AI_LONG_MAX_TOKENS;
}
/* 긴 호출 30초/20초(전체 상한 60초), 짧은 호출 10초/8초. timeoutMs를 주면 그 값으로, timeout을 주면 상한으로 둡니다 */
function geminiTimeouts(opt){
  opt = opt || {};
  var long = aiIsLongCall(opt);
  var first = long ? GEMINI_TIMEOUT_LONG_FIRST : GEMINI_TIMEOUT_FIRST;
  var retry = long ? GEMINI_TIMEOUT_LONG_RETRY : GEMINI_TIMEOUT_RETRY;
  var custom = Number(opt.timeoutMs || 0);
  if(custom > 0){ first = custom; retry = custom; }
  var cap = Number(opt.timeout || 0);
  if(cap > 0){ first = Math.min(first, cap); retry = Math.min(retry, cap); }
  return { first: first, retry: retry };
}
function listGeminiModels(key, ms){
  return fetchT(GEMINI_BASE + '/models?pageSize=200&key=' + encodeURIComponent(key), {}, ms || 15000).then(function(res){
    return res.text().then(function(txt){
      if(!res.ok) throw aiErr(res.status, txt, 'gemini');
      var j = {}; try{ j = JSON.parse(txt); }catch(e){}
      return j.models || [];
    });
  });
}
function geminiOnce(key, model, messages, opt, noThink){
  opt = opt || {};
  var sys = messages.filter(function(m){ return m.role === 'system'; }).map(function(m){ return m.content; }).join('\n');
  var contents = messages.filter(function(m){ return m.role !== 'system'; }).map(function(m){
    return { role: m.role === 'assistant' ? 'model' : 'user', parts:[{ text: m.content }] };
  });
  var gen = { temperature: opt.temperature == null ? 0.6 : opt.temperature, maxOutputTokens: opt.maxTokens || 900 };
  /* Thinking 최소화: thinkingBudget 0을 요청하고, 모델이 지원하지 않아 400이 나오면 thinkingConfig를 빼고 즉시 1회 재시도합니다 */
  var useThink = !noThink && !opt.noThinking && !GEMINI_NO_THINK[model];
  if(useThink) gen.thinkingConfig = { thinkingBudget: 0 };
  if(opt.json) gen.responseMimeType = 'application/json';
  var body = { contents: contents, generationConfig: gen };
  if(sys) body.systemInstruction = { parts:[{ text: sys }] };
  return fetchT(GEMINI_BASE + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(body)
  }, aiTimeoutFor(opt, opt.timeout || geminiTimeouts(opt).first)).then(function(res){
    if(res.status === 400 && useThink){
      GEMINI_NO_THINK[model] = 1;   /* 다음부터는 이 모델에 thinkingConfig를 붙이지 않습니다 */
      return geminiOnce(key, model, messages, opt, true);
    }
    return res.text().then(function(txt){
      if(!res.ok) throw aiErr(res.status, txt, 'gemini');
      var j = {}; try{ j = JSON.parse(txt); }catch(e){ throw aiErr(204, txt, 'gemini'); }
      var cand = j.candidates && j.candidates[0];
      var parts = cand && cand.content && cand.content.parts;
      var text = parts ? parts.map(function(p){ return p.text || ''; }).join('') : '';
      if(!text || !text.trim()) throw aiErr(204, 'empty', 'gemini');
      return { model:model, text:text, engine:'gemini', finishReason: (cand && cand.finishReason) || '' };
    });
  });
}
/* JSON 응답(400이면 responseMimeType을 빼고) 한 번 더 시도 */
function geminiModelCall(key, model, messages, opt){
  return geminiOnce(key, model, messages, opt).catch(function(e){
    if(e && e.status === 400 && opt && opt.json) return geminiOnce(key, model, messages, Object.assign({}, opt, { json:false }));
    throw e;
  });
}
/* 404·204·429·500·502·503·504(서버 혼잡·빈 응답·모델별 무료 한도 초과)나 타임아웃·네트워크 오류면 다른 Gemini 모델로 차례로 다시 시도합니다.
   같은 키라도 모델별 무료 한도가 따로 잡히므로 429가 나도 다른 모델로 넘어가고, 시도한 모델이 모두 429일 때만 무료 한도 안내를 보여 줍니다.
   401·403·400(키·요청 오류)은 즉시 안내합니다. */
var GEMINI_RETRY_STATUS = [404, 204, 429, 500, 502, 503, 504];
function geminiRetryable(e){
  if(!e) return false;
  if(e.name === 'AbortError' || /aborted|timed?\s*out/i.test(e.message || '')) return true;
  if(e.status == null || e.status === 0) return true;   /* 네트워크 오류(fetch 실패) — 상태 코드 없음 */
  return GEMINI_RETRY_STATUS.indexOf(Number(e.status)) >= 0;
}
/* 실패한 모델을 뺀 나머지 후보 순서 — 빠른 Flash 기본 후보(GEMINI_CANDIDATES) 우선, 이어서 listGeminiModels에서 찾은 모델 */
function geminiFallbackOrder(list, model){
  var seen = {}, out = [];
  pickGemini(list || []).concat(GEMINI_CANDIDATES).forEach(function(m){
    if(!m || m === model || seen[m]) return;
    seen[m] = 1; out.push(m);
  });
  return out;
}
/* 짧은 호출은 첫 시도 10초·폴백 8초, 긴 생성 호출은 30초·20초(전체 60초 상한) 제한 → 실패(429 포함)하면 최대 4개 모델을 차례로 시도하고 성공한 모델을 설정에 저장 */
function geminiWithFallback(key, model, attempt, opt){
  opt = opt || {};
  var t = geminiTimeouts(opt);
  var dl = Number(opt.deadline || 0);
  function keep(out){
    if(out && out.model){
      if(!CFG.models) CFG.models = {};
      if(String(CFG.models.gemini || '').trim() !== out.model){ CFG.models.gemini = out.model; saveCfg(); }
    }
    return out;
  }
  function noteAttempt(m, ms){
    if(typeof opt.onAttempt === 'function'){ try{ opt.onAttempt({ engine:'gemini', model:m, timeoutMs:ms }); }catch(err){} }
  }
  /* 실패 원인이 분명한 HTTP 오류(429·503·401 등)는 그대로, 시간 초과·끊김은 TIMEOUT으로 정리 */
  function settled(e){
    if(!e) return aiTimeoutErr();
    if(e.code === 'TIMEOUT') return e;
    if(e.status != null) return e;
    if(e.name === 'AbortError' || /aborted/i.test(e.message || '')) return aiTimeoutErr(e);
    if(dl && Date.now() >= dl - EXTRACT_DEADLINE_GRACE) return aiTimeoutErr(e);
    return e;
  }
  function runModel(m, baseMs){
    var ms = aiTimeoutFor(opt, baseMs);
    noteAttempt(m, ms);
    return attempt(m, ms).then(keep);
  }
  return Promise.resolve().then(function(){ return runModel(model, t.first); }).catch(function(e){
    if(!geminiRetryable(e)) throw e;
    if(dl && Date.now() >= dl - EXTRACT_DEADLINE_GRACE) throw settled(e);
    var listMs = dl ? Math.max(1000, Math.min(GEMINI_TIMEOUT_LIST, dl - Date.now())) : GEMINI_TIMEOUT_LIST;
    return listGeminiModels(key, listMs).catch(function(){ return []; }).then(function(list){
      var tries = geminiFallbackOrder(list, model).slice(0, 4);
      if(!tries.length) throw e;
      var chain = Promise.reject(e);
      tries.forEach(function(m){
        chain = chain.catch(function(prev){
          if(prev && !geminiRetryable(prev)) throw prev;
          if(dl && Date.now() >= dl - EXTRACT_DEADLINE_GRACE) throw settled(prev);
          return runModel(m, t.retry);
        });
      });
      return chain;
    }).catch(function(err){ throw settled(err); });
  });
}
function runGemini(key, messages, opt){
  opt = opt || {};
  var model = activeModel('gemini');
  return geminiWithFallback(key, model, function(m, ms){
    var o = Object.assign({}, opt, { timeout: ms });
    return geminiModelCall(key, m, messages, o);
  }, opt);
}

/* ------------------------------ 공통 호출 ------------------------------ */
async function aiChat(messages, opt){
  opt = opt || {};
  var eng = activeEngine();
  if(!eng){ var e = new Error('NO_KEY'); e.code = 'NO_KEY'; throw e; }
  var key = keyOf(eng);
  if(typeof opt.onAttempt === 'function'){ try{ opt.onAttempt({ engine:eng, model:activeModel(eng) }); }catch(err){} }
  if(eng === 'groq') return runGroq(key, messages, opt);
  return runGemini(key, messages, opt);
}
async function aiTestConnection(){
  var eng = activeEngine();
  if(!eng) throw Object.assign(new Error('NO_KEY'), { code:'NO_KEY' });
  var out = await aiChat([
    { role:'system', content:'당신은 연결 테스트 도우미입니다. 요청한 단어만 짧게 답하세요.' },
    { role:'user', content:'연결 테스트입니다. "연결됨"이라고만 답해 주세요.' }
  ], { maxTokens:256, temperature:0 });
  return { engine: eng, model: out.model, text: String(out.text || '').trim().slice(0, 120) };
}
/* JSON 응답을 기대하는 호출 — 길이 제한으로 잘렸으면 비추론 모델로 한 번 더 시도합니다 */
async function aiChatJson(messages, opt){
  opt = opt || {};
  var eng = activeEngine();
  /* 긴 호출(long:true)은 폴백 모델을 여러 개 돌아도 전체 60초 안에 끝나도록 공통 마감 시간을 둡니다 */
  var deadline = Number(opt.deadline || 0) || (aiIsLongCall(opt) ? (Date.now() + AI_LONG_TOTAL_TIMEOUT) : 0);
  var o = deadline ? Object.assign({}, opt, { deadline: deadline }) : opt;
  var out = await aiChat(messages, o);
  var truncated = out.finishReason === 'length' || out.finishReason === 'MAX_TOKENS';
  var raw = truncated ? null : parseJsonLoose(out.text);
  if(raw) return { raw: raw, out: out };
  if(eng === 'groq'){
    var tries = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'].filter(function(m){ return m !== out.model; });
    for(var i = 0; i < tries.length; i++){
      try{
        if(deadline && Date.now() >= deadline - EXTRACT_DEADLINE_GRACE) throw aiTimeoutErr();
        var fb = await groqTry(keyOf('groq'), tries[i], messages, Object.assign({}, o, { maxTokens: Math.max(opt.maxTokens || 3200, 4200) }));
        var raw2 = parseJsonLoose(fb.text);
        if(raw2 && fb.finishReason !== 'length'){ CFG.models.groq = tries[i]; saveCfg(); return { raw: raw2, out: fb }; }
      }catch(e){
        if(e && (e.status === 401 || e.status === 429 || e.code === 'TIMEOUT')) throw e;
      }
    }
  }
  if(deadline && Date.now() >= deadline - EXTRACT_DEADLINE_GRACE) throw aiTimeoutErr();
  throw Object.assign(new Error('JSON_PARSE'), { code:'JSON_PARSE' });
}
function geminiVisionOnce(key, b64, mime, model, ms, noThink){
  var gen = { temperature:0.1, maxOutputTokens: 2400 };
  var useThink = !noThink && !GEMINI_NO_THINK[model];
  if(useThink) gen.thinkingConfig = { thinkingBudget: 0 };
  var body = {
    contents:[{ role:'user', parts:[
      { inline_data:{ mime_type: mime || 'image/jpeg', data: b64 } },
      { text:'이 이미지에 있는 모든 글자(한국어·영어·일본어·숫자)를 줄바꿈을 살려 그대로 옮겨 적어 주세요. 설명 없이 글자만 출력하세요.' }
    ] }],
    generationConfig: gen
  };
  return fetchT(GEMINI_BASE + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(body)
  }, ms || GEMINI_TIMEOUT_LONG_FIRST).then(function(res){
    if(res.status === 400 && useThink){
      GEMINI_NO_THINK[model] = 1;
      return geminiVisionOnce(key, b64, mime, model, ms, true);
    }
    return res.text().then(function(txt){
      if(!res.ok) throw aiErr(res.status, txt, 'gemini');
      var j = {}; try{ j = JSON.parse(txt); }catch(e){ throw aiErr(204, txt, 'gemini'); }
      var parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      var text = parts ? parts.map(function(p){ return p.text || ''; }).join('') : '';
      if(!text || !text.trim()) throw aiErr(204, 'empty', 'gemini');
      return { model:model, text:text, engine:'gemini' };
    });
  });
}
async function geminiVisionOCR(b64, mime){
  var key = keyOf('gemini'); if(!key) throw new Error('Gemini 키 없음');
  var model = activeModel('gemini');
  var out = await geminiWithFallback(key, model, function(m, ms){ return geminiVisionOnce(key, b64, mime, m, ms, false); }, { long: true, maxTokens: 2400 });
  return cleanText(out.text);
}

/* ------------------------------ 공용 API 키 동기화 (shared/api-keys.json) ------------------------------ */
var KEYS_REMOTE_CACHE = null;
async function pullApiKeys(silent){
  if(!ghToken()) return { loaded:[] };
  try{
    var res = await ghGetFile(GH.keysPath);
    if(res.absent || !res.json) return { loaded:[] };
    KEYS_REMOTE_CACHE = res.json;
    var file = res.json;
    var enc = String(file.encoded || '').toLowerCase() === 'base64';
    var keys = file.keys || {};
    var loaded = [], needPush = false;
    ['groq', 'gemini'].forEach(function(n){
      var v = String(keys[n] || '').trim(); if(!v) return;
      if(enc){ try{ v = b64dec(v).trim(); }catch(e){ v = ''; } }
      if(!v) return;
      if(!keyOf(n) && (!CFG.keysUpdatedAt || String(file.updatedAt || '') >= String(CFG.keysUpdatedAt || ''))){ CFG.keys[n] = v; loaded.push(n); }
    });
    ['groq', 'gemini'].forEach(function(n){
      if(!keyOf(n)) return;
      var rv = String(keys[n] || '').trim(); if(rv && enc){ try{ rv = b64dec(rv).trim(); }catch(e){ rv = ''; } }
      if(rv !== keyOf(n)) needPush = true;
    });
    if(loaded.length){
      CFG.keysUpdatedAt = String(file.updatedAt || new Date().toISOString());
      saveCfg();
      if(!silent) toast('저장소에서 ' + loaded.map(engineLabel).join('·') + ' API 키를 불러왔습니다.', 'ok');
      if(UI.view === 'ai') renderView();
    }
    if(needPush && (keyOf('groq') || keyOf('gemini'))) pushApiKeys(true);
    return { loaded: loaded };
  }catch(e){ return { loaded:[], error: e.message }; }
}
async function pushApiKeys(silent){
  if(!ghToken()) return { pushed:false };
  if(!keyOf('groq') && !keyOf('gemini')) return { pushed:false, empty:true };
  try{
    var cur = await ghGetFile(GH.keysPath);
    var raw = (cur.json && typeof cur.json === 'object') ? cur.json : {};
    var payload = Object.assign({}, raw, { version:1, encoded:'base64', updatedAt:new Date().toISOString(), keys: Object.assign({}, raw.keys || {}) });
    if(String(raw.encoded || '').toLowerCase() !== 'base64'){
      Object.keys(payload.keys).forEach(function(n){ var v = String(payload.keys[n] || '').trim(); if(v) payload.keys[n] = b64enc(v); });
    }
    ['groq', 'gemini'].forEach(function(n){
      var v = keyOf(n); if(v) payload.keys[n] = b64enc(v); /* 빈 값으로 원격 키를 지우지 않음 */
    });
    await ghPutFile(GH.keysPath, JSON.stringify(payload, null, 1), 'chore(shared): API 키 동기화 (travel-board)', cur.sha);
    CFG.keysUpdatedAt = payload.updatedAt; saveCfg();
    KEYS_REMOTE_CACHE = payload;
    return { pushed:true, at: payload.updatedAt };
  }catch(e){
    if(!silent) toast('API 키를 저장소에 올리지 못했습니다. ' + ghErrText(e), 'err');
    return { pushed:false, error: e.message };
  }
}

/* ------------------------------ JSON 파싱 보조 ------------------------------ */
function parseJsonLoose(text){
  if(!text) return null;
  var s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try{ return JSON.parse(s); }catch(e){}
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if(a >= 0 && b > a){
    var body = s.slice(a, b + 1);
    try{ return JSON.parse(body); }catch(e){}
    try{ return JSON.parse(body.replace(/,\s*([}\]])/g, '$1')); }catch(e){}
  }
  var c = s.indexOf('['), d = s.lastIndexOf(']');
  if(c >= 0 && d > c){
    try{ var arr = JSON.parse(s.slice(c, d + 1)); return Array.isArray(arr) ? { items: arr } : arr; }catch(e){}
  }
  return null;
}
function mapCat(v){
  var s = String(v == null ? '' : v).trim();
  if(CATS.indexOf(s) >= 0) return s;
  var l = s.toLowerCase();
  if(/식당|restaurant|food|meal|dining|dinner|lunch|breakfast|foodie|레스토랑|식사|맛집/.test(l)) return '식당';
  if(/카페|cafe|coffee|dessert|bakery|빵집|디저트/.test(l)) return '카페';
  if(/숙소|hotel|lodging|stay|hostel|ryokan|리조트|民宿|민박|호텔/.test(l)) return '숙소';
  if(/이동|transport|transit|taxi|bus|train|flight|ferry|transfer|셔틀|기차/.test(l)) return '이동';
  if(/쇼핑|shop|store|mall|market|souvenir|기념품/.test(l)) return '쇼핑';
  if(/관광|sight|attract|tour|landmark|beach|park|museum|view|spot|명소|해변|전망|박물관/.test(l)) return '관광';
  return '기타';
}
function mapTransport(v){
  var s = String(v == null ? '' : v).trim();
  if(!s) return '';
  if(TRANSPORTS.indexOf(s) >= 0) return s;
  var l = s.toLowerCase();
  if(/walk|도보|걸어|on foot/.test(l)) return '도보';
  if(/rent|렌터카|rental car|car|운전|드라이브/.test(l)) return '렌터카';
  if(/taxi|택시|uber|grab|카카오/.test(l)) return '택시';
  if(/bus|버스|셔틀|리무진|limousine/.test(l)) return '버스';
  if(/subway|metro|train|전철|지하철|기차|rail|jr|신칸센|shinkansen/.test(l)) return '기차';
  if(/flight|plane|항공|비행기|air|fly/.test(l)) return '항공';
  if(/ferry|boat|ship|페리|배|선박|크루즈/.test(l)) return '페리·선박';
  if(/bike|자전거|cycle/.test(l)) return '자전거';
  return '기타';
}
function normTimeStr(t){
  var m = /(\d{1,2})\s*[:시]\s*(\d{2})?/.exec(String(t || ''));
  if(!m) return '';
  var h = clamp(+m[1], 0, 23), mi = clamp(+m[2] || 0, 0, 59);
  return pad2(h) + ':' + pad2(mi);
}
function guessCheckCat(text){
  var t = String(text || '');
  if(/여권|passport|항공권|탑승|예약|보험|비자|신분증|운전면허|서류|증권|티켓/.test(t)) return '여권·서류';
  if(/옷|의류|신발|우산|우비|수영|래시|선크림|자외선|모자|선글라스|겉옷|양말|속옷|방수/.test(t)) return '의류·날씨';
  if(/충전|배터리|케이블|어댑터|플러그|유심|eSIM|로밍|카메라|메모리|이어폰|태블릿|전자/.test(t)) return '전자·통신';
  if(/약|소화|진통|지사제|반창고|연고|칫솔|치약|세면|마스크|물티슈|손소독|상비/.test(t)) return '상비약·세면';
  return '결제·현지';
}
function normAiItem(x, trip, dayDefault){
  if(!x || typeof x !== 'object') return null;
  var title = String(x.title || x.name || x.place || '').trim();
  var place = String(x.place || x.address || x.location || '').trim();
  if(!title && !place) return null;
  var cat = mapCat(x.cat || x.category || x.type);
  var menu = (Array.isArray(x.menu) ? x.menu : (Array.isArray(x.menus) ? x.menus : [])).map(function(m){
    if(typeof m === 'string'){ var mm = /^(.+?)\s*[:\-–]\s*([\d,]+)\s*원?$/.exec(m); return mm ? { name:mm[1].trim(), price:num(mm[2]), qty:1, note:'' } : { name:m.trim(), price:0, qty:1, note:'' }; }
    if(!m || typeof m !== 'object') return null;
    var nm = String(m.name || m.menu || m.title || '').trim(); if(!nm) return null;
    return { id: uid('mn'), name:nm, price: Math.max(0, num(m.price || m.cost || 0)), qty: Math.max(1, Math.round(num(m.qty || m.count || 1) || 1)), note:String(m.note || m.memo || m.desc || '').trim() };
  }).filter(Boolean);
  var cost = num(x.cost != null ? x.cost : (x.estimatedCost != null ? x.estimatedCost : x.price));
  return normItem({
    id: uid('it'), day: clamp(Math.round(num(x.day) || dayDefault || 1), 1, 999),
    time: normTimeStr(x.time || x.startTime || x.start || ''),
    cat: cat, title: title || place, place: place,
    placeQuery: String(x.placeQuery || x.place_query || x.photoQuery || x.photo_query || x.englishName || x.enName || '').trim().slice(0, 120),
    transport: mapTransport(x.transport || x.transportMode || x.mode || ''),
    transportNote: String(x.transportNote || x.transportMemo || x.moveNote || x.routeNote || '').trim(),
    cost: Math.max(0, cost), cur: CURRENCIES.indexOf(x.currency) >= 0 ? x.currency : (trip ? trip.currency : 'KRW'),
    memo: String(x.memo || x.note || x.tip || x.description || '').trim(),
    menu: menu
  });
}
function normAiResult(raw, trip){
  var obj = raw && typeof raw === 'object' ? raw : {};
  if(Array.isArray(obj)) obj = { days: obj };
  var daysRaw = obj.days || obj.itinerary || obj.courses || obj.schedule || obj.items || [];
  if(daysRaw && !Array.isArray(daysRaw) && typeof daysRaw === 'object'){
    daysRaw = Object.keys(daysRaw).sort(function(a, b){ return num(a) - num(b); }).map(function(k){ var v = daysRaw[k]; return (v && typeof v === 'object') ? Object.assign({ day: num(k) }, v) : { day:num(k), items:v }; });
  }
  var days = [];
  (Array.isArray(daysRaw) ? daysRaw : []).forEach(function(d, di){
    if(!d || typeof d !== 'object') return;
    var dayNum = clamp(Math.round(num(d.day || d.dayNumber || 0) || (di + 1)), 1, 999);
    var list = d.items || d.places || d.activities || d.spots || d.schedule || [];
    var items = (Array.isArray(list) ? list : []).map(function(x){ return normAiItem(x, trip, dayNum); }).filter(Boolean);
    items.forEach(function(it){ it.id = uid('it'); it.day = dayNum; });
    days.push({ day:dayNum, theme: String(d.theme || d.title || d.summary || '').trim(), items: items });
  });
  days = days.filter(function(d){ return d.items.length; });
  days.sort(function(a, b){ return a.day - b.day; });
  /* 일정 항목에 미리보기 선택 플래그 */
  days.forEach(function(d){ d.items.forEach(function(it){ it._sel = true; }); });

  var checklist = normAiChecklist(obj.checklist || obj.packing || obj.packingList || obj.prepare || []);
  var costGuide = normAiCostGuide(obj.costGuide || obj.costs || obj.budget || []);

  var tips = (Array.isArray(obj.tips) ? obj.tips : []).map(function(t){ return String(t || '').trim(); }).filter(Boolean).slice(0, 8);
  var recommendedDates = normRecommendedDates(obj);
  return { days: days, checklist: checklist, costGuide: costGuide, tips: tips, recommendedDates: recommendedDates };
}
/* AI 응답의 준비물 목록 정리 (추천·문서 추출 공용) */
function normAiChecklist(ckRaw){
  return (Array.isArray(ckRaw) ? ckRaw : []).map(function(c){
    if(typeof c === 'string') return { cat: guessCheckCat(c), text:c.trim(), _sel:true };
    if(!c || typeof c !== 'object') return null;
    var text = String(c.text || c.item || c.name || '').trim(); if(!text) return null;
    var cat = String(c.cat || c.category || '').trim();
    if(CHECK_CATS.indexOf(cat) < 0) cat = guessCheckCat(text);
    return { cat: cat, text: text, _sel:true };
  }).filter(Boolean);
}
/* AI 응답의 필수 비용 가이드 정리 (추천·문서 추출 공용) */
function normAiCostGuide(guideRaw){
  var guideArr = Array.isArray(guideRaw) ? guideRaw : Object.keys(guideRaw || {}).map(function(k){ var v = guideRaw[k]; return (v && typeof v === 'object') ? Object.assign({ key:k }, v) : { key:k, label:k, amount:v }; });
  return guideArr.map(function(g){
    if(!g || typeof g !== 'object') return null;
    var key = String(g.key || '').trim(), label = String(g.label || g.name || g.item || '').trim();
    var preset = matchCostPreset(key, label);
    if(preset){ key = preset.key; label = label || preset.label; }
    if(!label) return null;
    return { key: key, label: label, amount: Math.max(0, Math.round(num(g.amount || g.cost || g.price))), memo: String(g.memo || g.note || g.reason || '').trim(), _sel:true };
  }).filter(Boolean);
}
/* 비용 가이드를 여행의 필수 비용 칸에 반영합니다 (replace면 금액을 덮어씀) */
function applyCostGuideToTrip(trip, list, replace){
  if(!trip || !Array.isArray(list)) return 0;
  if(!Array.isArray(trip.costs)) trip.costs = defaultCosts();
  var n = 0;
  list.forEach(function(g){
    if(!g || !(g.amount > 0)) return;
    var preset = matchCostPreset(g.key, g.label);
    var target = trip.costs.filter(function(c){ return (preset && c.key === preset.key) || c.label === g.label || (preset && c.label === preset.label); })[0];
    if(target){
      if(replace || !(target.amount > 0)) target.amount = Math.round(g.amount);
      if(g.memo && !target.memo) target.memo = g.memo;
    } else {
      trip.costs.push(normCost({ id: uid('cost'), key:(preset && preset.key) || g.key, icon:(preset && preset.icon) || '💡', label:g.label, group:(preset && preset.group) || '기타', hint:g.memo || 'AI 추천 가이드', amount: Math.round(g.amount), included:true, status:'예정', memo:g.memo || '' }));
    }
    n++;
  });
  return n;
}
/* 월·일수 선택 모드의 항공권 가성비 추천 날짜(recommended_dates) 정리 */
function normRecommendedDates(obj){
  var rd = obj && (obj.recommended_dates || obj.recommendedDates || obj.recommendedDate || obj.recommended || null);
  if(Array.isArray(rd)) rd = rd[0];
  if(!rd || typeof rd !== 'object') return null;
  function iso(v){
    var s = String(v == null ? '' : v).trim();
    var m = /^(\d{4})[.\-\/]?(\d{2})[.\-\/]?(\d{2})$/.exec(s);
    if(!m) return '';
    var y = +m[1], mo = +m[2], d = +m[3];
    if(mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    var dt = new Date(y, mo - 1, d);
    if(dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }
  var start = iso(rd.start || rd.start_date || rd.startDate || rd.depart || rd.departure);
  var end = iso(rd.end || rd.end_date || rd.endDate || rd.return || rd.ret);
  var altS = iso(rd.alt_start || rd.altStart || rd.alt_start_date || rd.altStartDate || rd.second_start);
  var altE = iso(rd.alt_end || rd.altEnd || rd.alt_end_date || rd.altEndDate || rd.second_end);
  if((!start || !end) && altS && altE){ start = altS; end = altE; altS = ''; altE = ''; }
  if(!start || !end || end < start) return null;
  if(!altS || !altE || altE < altS){ altS = ''; altE = ''; }
  var note = rd.flight_price_note || rd.flightPriceNote || rd.price_note || rd.priceNote || rd.flight_price || rd.flightPrice || '';
  if(Array.isArray(note)) note = note.join(' / ');
  var reason = rd.reason || rd.why || rd.reasons || '';
  if(Array.isArray(reason)) reason = reason.join(' · ');
  function iata(v){ var s = String(v == null ? '' : v).trim().toUpperCase(); return /^[A-Z]{3}$/.test(s) ? s : ''; }
  return {
    start: start, end: end, alt_start: altS, alt_end: altE,
    flight_price_note: String(note || '').trim(),
    reason: String(reason || '').trim(),
    origin_airport: iata(rd.origin_airport || rd.originAirport || rd.from_airport || rd.from),
    dest_airport: iata(rd.dest_airport || rd.destAirport || rd.destination_airport || rd.to_airport || rd.to)
  };
}
/* 실시간 항공권 최저가 확인 링크 3종(Google Flights · 네이버 항공권 · 스카이스캐너) */
function flightSearchLinks(trip, rd){
  var dest = [trip.destination, trip.country].filter(Boolean).join(' ') || '여행지';
  var pax = clamp(Math.round(+trip.people || 1), 1, 9);
  var org = rd.origin_airport || 'ICN';
  var dst = rd.dest_airport || '';
  var gq = 'Flights to ' + dest + ' from Seoul on ' + rd.start + ' through ' + rd.end;
  var google = 'https://www.google.com/travel/flights?q=' + encodeURIComponent(gq) + '&curr=KRW&hl=ko';
  var naver, sky;
  if(dst && /^[A-Z]{3}$/.test(org)){
    var d1 = rd.start.replace(/-/g, ''), d2 = rd.end.replace(/-/g, '');
    var yy1 = d1.slice(2), yy2 = d2.slice(2);
    naver = 'https://flight.naver.com/flights/international/' + org + ':airport-' + dst + ':airport-' + d1 + '/' + dst + ':airport-' + org + ':airport-' + d2 + '?adult=' + pax + '&isDirect=false&fareType=Y';
    sky = 'https://www.skyscanner.co.kr/transport/flights/' + org.toLowerCase() + '/' + dst.toLowerCase() + '/' + yy1 + '/' + yy2 + '/?adultsv2=' + pax + '&cabinclass=economy&rtn=1';
  } else {
    naver = 'https://flight.naver.com/';
    sky = 'https://www.skyscanner.co.kr/';
  }
  return [
    { key:'google', label:'Google Flights', url: google },
    { key:'naver', label:'네이버 항공권', url: naver },
    { key:'skyscanner', label:'스카이스캐너', url: sky }
  ];
}
function matchCostPreset(key, label){
  var k = String(key || '').toLowerCase(), l = String(label || '');
  var hit = COST_PRESETS.filter(function(p){ return (k && p.key === k) || (l && (l.indexOf(p.label) >= 0 || p.label.indexOf(l) >= 0 || l.indexOf(p.label.split('(')[0].trim()) >= 0)); })[0];
  if(hit) return hit;
  if(/flight|항공|비행기/.test(k + l)) return COST_PRESETS[0];
  if(/roam|esim|유심|통신/.test(k + l)) return COST_PRESETS[1];
  if(/supplies|준비|쇼핑|장비/.test(k + l)) return COST_PRESETS[2];
  if(/insurance|보험/.test(k + l)) return COST_PRESETS[3];
  if(/hotel|숙박|숙소|lodging/.test(k + l)) return COST_PRESETS[4];
  if(/local|현지|교통|rental|렌터카|패스/.test(k + l)) return COST_PRESETS[5];
  if(/airport|공항|주차|주차/.test(k + l)) return COST_PRESETS[6];
  if(/reserve|reserve|예비|비상|budget/.test(k + l)) return COST_PRESETS[7];
  return null;
}

/* ------------------------------ AI 여행 자동 추천 ------------------------------ */
function recSystemPrompt(flex){
  var fmtTail = flex
    ? ',"recommended_dates":{"start":"YYYY-MM-DD","end":"YYYY-MM-DD","alt_start":"YYYY-MM-DD","alt_end":"YYYY-MM-DD","flight_price_note":"1인 왕복 약 ○○만~○○만 원(추정)","reason":"선정 이유(비수기·화/수/목 출발·연휴 회피·직항 운항 요일 등)","origin_airport":"ICN","dest_airport":"AAA"}'
    : '';
  var lines = [
    '너는 한국인 여행자를 위한 베테랑 여행 플래너야. 여행지·기간·인원·스타일에 맞춰 실제 이동 동선이 자연스러운 일차별 코스를 짠다.',
    '반드시 유효한 JSON 객체 하나만 출력한다. 설명, 인사, 마크다운 코드블록(```) 없이 JSON만 출력한다.',
    '형식:',
    '{"days":[{"day":1,"theme":"한 줄 테마","items":[{"time":"09:00","cat":"관광|식당|카페|숙소|이동|쇼핑|기타","title":"장소명","place":"지도에서 검색될 상호·주소(현지어 병기 가능)","transport":"도보|렌터카|택시|버스|전철·지하철|기차|항공|페리·선박|자전거|기타","transportNote":"이동 시간·경로 짧게","cost":0,"currency":"현지 통화 코드","memo":"팁·예약·주의","menu":[{"name":"메뉴명","price":1200,"qty":1,"note":"추천 메모"}]}]}],"checklist":[{"cat":"여권·서류|의류·날씨|전자·통신|상비약·세면|결제·현지","text":"준비물"}],"costGuide":[{"key":"flight","label":"항공권(왕복)","amount":800000,"memo":"참고 근거"}],"tips":["여행 팁"]' + fmtTail + '}',
    '규칙:',
    '1) days는 1일차부터 마지막 날까지 빠짐없이. 첫날과 마지막 날의 도착·출발 시간대가 주어지면 그 시간에 맞춰 첫날/마지막 날 일정을 가볍게 짠다. 아침 식사·점심·저녁 흐름이 자연스럽게, 이동 시간을 현실적으로 고려한다.',
    '2) 식당·카페 항목에는 menu 배열에 대표 메뉴 1~3개를 메뉴명·가격(현지 통화, 숫자)·수량·추천 메모와 함께 꼭 넣는다. 실제로 유명한 현지 메뉴를 적는다.',
    '3) cost는 현지 통화 기준 예상 비용(무료면 0). 입장료·식비·교통비를 현실적으로.',
    '4) 이동수단(transport)과 이동 메모(transportNote)를 실제 소요 시간과 함께 적는다. 주 이동수단이 주어지면 모든 이동을 그 수단 중심으로(렌터카면 주차·주행 시간, 대중교통·택시면 노선·요금, 도보·혼합이면 도보 위주) 짜고 다른 수단은 꼭 필요할 때만 쓴다.',
    '5) checklist는 12~20개, 5개 분류(여권·서류, 의류·날씨, 전자·통신, 상비약·세면, 결제·현지)를 골고루. 계절·날씨·스타일에 맞춤.',
    '6) costGuide는 항공권(왕복), 로밍 / eSIM / 유심, 준비물품 구매, 여행자보험, 숙박비, 현지 교통패스 / 렌터카, 공항 이동 / 주차, 비상·예비비 8개 항목의 예상 금액을 원화(KRW) 정수로. 인원수·기간·동행 구성·주 이동수단·숙소 스타일·예약 여부를 반영한다.',
    '6-1) 숙소 스타일(가성비 시내 / 리조트·휴양 / 자유)에 맞는 숙소를 일정에 반영하고, 동행 구성(아이·부모님 동반 등)에 맞는 장소·이동 난이도·준비물을 고른다. 항공·숙소 예약 여부가 "항공만 예약"이면 숙소 추천을, "항공·숙소 확정"이면 이미 정한 항공·숙소 시간에 맞춘 일정을 짜고, "미정(추천 필요)"이면 항공·숙소 추천도 함께 제안한다.',
    '7) 모든 텍스트는 자연스러운 한국어. 과장·광고 금지. 실제 존재할 법한 장소 위주로.',
    '8) 항목 수는 일정 밀도에 맞추되 전체 22개를 넘기지 말고, memo는 25자 내외로 간결하게 쓴다.',
    '9) JSON 이외의 글자를 절대 출력하지 않는다.'
  ];
  if(flex){
    lines.push(
      '10) 이 여행은 "월·일수 선택(항공권 가성비 날짜 추천)" 모드다. 주어진 여행 월과 박수(N박 N+1일)에 맞춰 항공권·숙소 가격이 가장 유리한 출발~귀국 날짜를 recommended_dates에 반드시 넣는다. start·end(1순위)와 가능하면 alt_start·alt_end(2순위)는 모두 해당 여행 월 안의 실제 달력 날짜 YYYY-MM-DD로 적는다. 비수기·화/수/목 출발·연휴 회피·직항 운항 요일·주말 요금 등을 근거로 고른다.',
      '11) recommended_dates.flight_price_note에는 1인 왕복 예상 항공권 시세 범위를 적는다. 이는 실시간 발권 DB 조회가 아니므로 추정 시세 범위로 표기하고(예: "1인 왕복 약 25만~40만 원(추정)"), 확정 가격처럼 단정하지 않는다. reason에는 선정 이유를 간결하게 적는다.',
      '12) days 일정은 recommended_dates 1순위 출발~귀국 날짜 기준(첫날 출발·마지막 날 귀국)으로 박수에 맞는 일수만큼 짠다. origin_airport·dest_airport에는 출발·도착 공항 IATA 코드를 적는다(모르면 빈 문자열).'
    );
  }
  return lines.join('\n');
}
function buildRecUserPrompt(trip){
  var nd = nightsDays(trip);
  var flex = trip.dateMode === 'flex';
  var fm = flex ? flexMonthOf(trip) : '';
  var fn = flex ? flexNightsOf(trip) : 0;
  var fmLabel = flex ? flexMonthLabel(fm) : '';
  var styles = UI.recStyles.slice(); if(trip.customStyle) styles.push(trip.customStyle);
  var budget = (function(){ var el = $('#recBudget'); return el ? el.value : (UI.recBudget || '보통'); })();
  var density = (function(){ var el = $('#recDensity'); return el ? el.value : (UI.recDensity || '보통'); })();
  var extra = (function(){ var el = $('#recExtra'); return el ? el.value.trim() : ''; })();
  var custom = (function(){ var el = $('#recCustomStyle'); return el ? el.value.trim() : ''; })();
  return [
    '다음 여행의 일차별 코스·준비물·예상 비용 가이드를 추천해 주세요.',
    '- 여행명: ' + trip.name,
    '- 여행지: ' + ([trip.destination, trip.country].filter(Boolean).join(', ') || '미정'),
    '- 기간: ' + (flex ? (fmLabel + ' 중 ' + fn + '박 ' + (fn + 1) + '일 (월·일수 선택 모드 — 출발일 미정, 항공권 가성비 추천 날짜 선택 요청)') : ((trip.startDate || '미정') + ' ~ ' + (trip.endDate || '미정') + ' (' + nd.nights + '박 ' + nd.days + '일)')),
    '- 인원: ' + trip.people + '명',
    '- 동행 구성: ' + (trip.companions || '미지정'),
    '- 첫날/마지막 날 시간대: ' + (trip.dayTimes || '미정'),
    '- 항공·숙소 예약 여부: ' + (trip.bookingStatus || '미정(추천 필요)'),
    '- 주 이동수단: ' + (trip.transportMode || '미지정 (동선에 맞는 최적 수단으로 추천)'),
    '- 숙소 스타일: ' + (trip.lodgingStyle || '자유'),
    '- 기준 통화: ' + trip.currency + ' (1 ' + trip.currency + ' ≈ ' + trip.rate + '원)',
    '- 여행 스타일: ' + (styles.join(', ') || '일반적인 여행'),
    '- 예산 성향: ' + budget,
    '- 일정 밀도: ' + density,
    custom ? '- 스타일 직접 입력: ' + custom : '',
    extra ? '- 추가 요청: ' + extra : '',
    trip.memo ? '- 여행 메모: ' + trip.memo : '',
    'days의 각 항목 currency는 ' + trip.currency + ' 로, costGuide의 amount는 원화(KRW)로 주세요.',
    flex ? '[월·일수 선택 모드 — 항공권 가성비 날짜 추천 요청]' : '',
    flex ? '- 여행 월: ' + fmLabel + ' (' + fm + ') · 향후 12개월 범위' : '',
    flex ? '- 여행 일수: ' + fn + '박 ' + (fn + 1) + '일' : '',
    flex ? '- ' + fmLabel + ' 중 ' + fn + '박 ' + (fn + 1) + '일 기준으로 항공권·숙소 가격이 가장 유리한 추천 출발~귀국 날짜를 JSON의 recommended_dates(start, end, alt_start, alt_end)로 함께 반환해 주세요.' : '',
    flex ? '- recommended_dates.reason에는 선정 이유(비수기, 화/수/목 출발, 연휴 회피, 직항 취항 요일 등), flight_price_note에는 1인 왕복 예상 항공권 시세 범위를 적어 주세요.' : '',
    flex ? '- 실시간 발권 DB 조회가 아니므로 추정 시세 범위로 표기해 주세요(예: "1인 왕복 약 25만~40만 원(추정)").' : '',
    flex ? '- days 일정은 recommended_dates 1순위 추천 출발일~귀국일 기준 ' + (fn + 1) + '일 코스로 짜 주세요.' : '',
    flex ? '- 가능하면 출발·도착 공항 IATA 코드를 recommended_dates의 origin_airport, dest_airport에 함께 적어 주세요.' : ''
  ].filter(Boolean).join('\n');
}
/* AI 추천 화면의 '📍 여행 기본 정보' 입력값을 현재 여행에 반영합니다(값이 바뀌면 여행 정보도 함께 저장). */
function applyRecTripInfo(){
  var trip = getTrip(); if(!trip) return null;
  var destEl = $('#recDest');
  if(!destEl) return trip;   /* 기본 정보 폼이 없는 호출(다른 화면의 빠른 추천 등)은 기존 여행 그대로 */
  var dest = destEl.value.trim();
  if(!dest){ toast('여행지(도시)를 입력해 주세요.', 'warn'); destEl.focus(); return null; }
  var sEl = $('#recStart'), eEl = $('#recEnd'), pEl = $('#recPeople'), nameEl = $('#recName'), cEl = $('#recCountry');
  var start = sEl ? sEl.value : '', end = eEl ? eEl.value : '';
  var mode = trip.dateMode === 'flex' ? 'flex' : 'fixed';
  var fmEl = $('#recFlexMonth'), fnEl = $('#recFlexNightsNum');
  if(mode !== 'flex' && start && end && end < start){ toast('도착일(종료일)은 출발일보다 빠를 수 없습니다.', 'warn'); if(eEl) eEl.focus(); return null; }
  if(start && end && end < start) end = start;
  var flexMonth = fmEl && fmEl.value ? fmEl.value : (trip.flexMonth || flexMonthOf(trip));
  var flexNights = (fnEl && fnEl.value !== '') ? clamp(Math.round(num(fnEl.value)), 0, 30) : flexNightsOf(trip);
  var people = clamp(Math.round(num(pEl ? pEl.value : trip.people) || 1), 1, 99);
  var next = {
    destination: dest,
    country: cEl ? cEl.value.trim() : (trip.country || ''),
    startDate: start,
    endDate: end,
    dateMode: mode,
    flexMonth: flexMonth,
    flexNights: flexNights,
    people: people,
    transportMode: $('#recTransport') ? $('#recTransport').value : (trip.transportMode || ''),
    lodgingStyle: $('#recLodging') ? $('#recLodging').value : (trip.lodgingStyle || ''),
    dayTimes: $('#recDayTimes') ? $('#recDayTimes').value : (trip.dayTimes || ''),
    companions: $('#recCompanions') ? $('#recCompanions').value : (trip.companions || ''),
    bookingStatus: $('#recBooking') ? $('#recBooking').value : (trip.bookingStatus || ''),
    customStyle: $('#recCustomStyle') ? $('#recCustomStyle').value.trim() : (trip.customStyle || '')
  };
  var autoName = '';
  if(nameEl){
    autoName = nameEl.value.trim();
    if(!autoName){
      if(mode === 'flex'){
        autoName = dest + ' ' + flexNights + '박 ' + (flexNights + 1) + '일';
      } else {
        var nd = nightsDays(next);
        autoName = dest + (nd.nights > 0 ? (' ' + nd.nights + '박 ' + nd.days + '일') : ' 여행');
      }
      nameEl.value = autoName;   /* 비워 둔 여행명을 여행지 기반 자동 이름으로 채워 보여 줍니다 */
    }
  } else {
    autoName = trip.name;
  }
  next.name = autoName;
  var changed = false;
  Object.keys(next).forEach(function(k){
    if(String(trip[k] == null ? '' : trip[k]) !== String(next[k] == null ? '' : next[k])){ trip[k] = next[k]; changed = true; }
  });
  if(changed){
    touchTrip(trip);
    if(typeof renderHeader === 'function') renderHeader();
    if(typeof renderTabs === 'function') renderTabs();
    toast('여행 기본 정보를 저장했습니다.', 'ok');
  }
  return trip;
}
function setRecStatus(cls, html){
  UI.recStatus = { cls:cls, html:html };
  var box = $('#recStatus'); if(box){ box.innerHTML = html ? '<div class="ai-status ' + cls + '">' + html + '</div>' : ''; }
  var btn = $('#recBtn');
  if(btn){
    if(UI.recBusy){ btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> AI가 코스를 짜는 중…'; }
    else { btn.disabled = false; btn.innerHTML = '✨ AI 여행 자동 추천 받기'; }
  }
}
async function runAiRecommend(){
  if(UI.recBusy) return;
  var trip = getTrip(); if(!trip){ toast('먼저 여행을 만들어 주세요.', 'warn'); return; }
  trip = applyRecTripInfo();
  if(!trip) return;
  if(!trip.destination){ toast('여행지(도시)를 먼저 입력해 주세요.', 'warn'); return; }
  var eng = activeEngine();
  if(!eng){
    setRecStatus('warn', '🔑 <div class="grow"><b>AI API 키가 아직 없습니다.</b> 설정에서 Groq(무료) 또는 Gemini 키를 등록하면 자동 추천을 받을 수 있어요.</div><button class="btn ghost sm" type="button" data-act="open-settings">키 등록</button>');
    toast('설정에서 AI API 키를 먼저 등록해 주세요.', 'warn');
    return;
  }
  /* 현재 폼 값 보존 */
  var b = $('#recBudget'); if(b) UI.recBudget = b.value;
  var den = $('#recDensity'); if(den) UI.recDensity = den.value;
  var cs = $('#recCustomStyle'); if(cs && cs.value.trim() !== (trip.customStyle || '')){ /* 추천에만 반영 */ }
  var flex = trip.dateMode === 'flex';
  var flMonth = flex ? flexMonthOf(trip) : '', flNights = flex ? flexNightsOf(trip) : 0;
  var askTxt = flex ? (flexMonthLabel(flMonth) + ' · ' + flNights + '박 ' + (flNights + 1) + '일 항공권 가성비 날짜와 코스') : (nightsDays(trip).days + '일 코스');
  UI.recBusy = true;
  setRecStatus('info', '<span class="spinner"></span><div><b>' + engineLabel(eng) + '</b>에 ' + esc(askTxt) + '를 요청하고 있어요… 보통 10~30초 걸립니다.</div>');
  try{
    var rj = await aiChatJson([
      { role:'system', content: recSystemPrompt(flex) },
      { role:'user', content: buildRecUserPrompt(trip) }
    ], { maxTokens: 6000, temperature: 0.7, json: true, long: true });
    var out = rj.out, raw = rj.raw;
    var result = normAiResult(raw, trip);
    if(!result.days.length && !result.checklist.length && !result.costGuide.length) throw Object.assign(new Error('EMPTY_RESULT'), { code:'EMPTY_RESULT' });
    UI.recBusy = false;
    var recDateTxt = result.recommendedDates ? (' · 추천 날짜 ' + esc(result.recommendedDates.start) + ' ~ ' + esc(result.recommendedDates.end)) : '';
    setRecStatus('ok', '✅ 추천을 받았습니다 · ' + engineLabel(out.engine) + ' ' + esc(out.model) + ' · 일정 ' + result.days.reduce(function(a, d){ return a + d.items.length; }, 0) + '개 · 준비물 ' + result.checklist.length + '개' + recDateTxt);
    openModal('aiPreview', { result: result, engine: out.engine, model: out.model, dateMode: trip.dateMode, flexMonth: flMonth, flexNights: flNights });
  }catch(e){
    UI.recBusy = false;
    if(e.code === 'JSON_PARSE' || e.code === 'EMPTY_RESULT'){
      setRecStatus('err', '⚠️ AI 응답을 일정 형식으로 읽지 못했습니다. 다시 시도해 주세요.');
      toast('AI 응답 형식을 읽지 못했습니다. 다시 시도해 주세요.', 'err');
    } else {
      var msg = errText(e);
      setRecStatus('err', '⚠️ ' + esc(msg));
      toast(msg, 'err');
    }
  }
}

/* ------------------------------ AI 결과 미리보기 모달 ------------------------------ */
function modalAiPreview(){
  var d = MODAL.data, r = d.result, trip = getTrip();
  var itemCount = 0, selCount = 0;
  var daysHtml = r.days.map(function(day, di){
    var h = '<div class="prev-day"><div class="prev-day-h"><span class="day-num" style="height:24px;min-width:46px;padding:0 9px;font-size:11.5px">' + day.day + '일차</span>' +
      (day.theme ? '<span class="theme grow">' + esc(day.theme) + '</span>' : '<span class="grow"></span>') +
      '<button type="button" class="link-btn" data-act="pv-day-all" data-day="' + di + '">이 날 전체 선택/해제</button></div><div class="prev-items">';
    day.items.forEach(function(it, ii){
      itemCount++; if(it._sel) selCount++;
      var menuTxt = (it.menu || []).map(function(m){ return m.name + (m.price ? ' ' + fmtCur(m.price * (m.qty || 1), it.cur || trip.currency) : '') + (m.qty > 1 ? ' ×' + m.qty : ''); }).join(' · ');
      h += '<label class="prev-item"><input type="checkbox" class="js-pv-item" data-day="' + di + '" data-i="' + ii + '"' + (it._sel ? ' checked' : '') + ' style="margin-top:3px;accent-color:#10b981">' +
        '<span class="pi-main"><span class="pi-title">' + (it.time ? esc(it.time) + ' · ' : '') + (CAT_ICON[it.cat] || '') + ' ' + esc(it.title) + '</span>' +
        '<span class="pi-meta">' + esc(it.cat) + (it.place && it.place !== it.title ? ' · ' + esc(it.place) : '') + (it.transport ? ' · ' + (TRANSPORT_ICON[it.transport] || '') + ' ' + esc(it.transport) : '') + (it.cost ? ' · ' + fmtCur(it.cost, it.cur || trip.currency) : '') + '</span>' +
        (it.memo ? '<span class="pi-meta">📝 ' + esc(it.memo) + '</span>' : '') +
        (menuTxt ? '<span class="pi-menu">🍽️ ' + esc(menuTxt) + '</span>' : '') + '</span></label>';
    });
    return h + '</div></div>';
  }).join('');

  var ckHtml = '';
  if(r.checklist.length){
    ckHtml = '<div class="sec-head" style="margin-top:14px;margin-bottom:6px"><h3 style="font-size:14.5px">🎒 맞춤 준비물 <span class="tiny muted" style="font-weight:600">' + r.checklist.length + '개</span></h3></div>' +
      '<div class="prev-checks">' + r.checklist.map(function(c, i){
        return '<label><input type="checkbox" class="js-pv-ck" data-i="' + i + '"' + (c._sel ? ' checked' : '') + ' style="accent-color:#10b981"><span><span class="badge gray" style="font-size:10px;padding:1px 6px;margin-right:4px">' + esc(c.cat) + '</span>' + esc(c.text) + '</span></label>';
      }).join('') + '</div>';
  }
  var cgHtml = '';
  if(r.costGuide.length){
    cgHtml = '<div class="sec-head" style="margin-top:14px;margin-bottom:6px"><h3 style="font-size:14.5px">💡 필수 비용 가이드 <span class="tiny muted" style="font-weight:600">원화 기준</span></h3></div><div>' +
      r.costGuide.map(function(g, i){
        return '<label class="prev-cost"><input type="checkbox" class="js-pv-cg" data-i="' + i + '"' + (g._sel ? ' checked' : '') + ' style="accent-color:#10b981"><span style="flex:1;min-width:0"><b>' + esc(g.label) + '</b>' + (g.memo ? ' <span class="muted tiny">' + esc(g.memo) + '</span>' : '') + '</span><b>' + fmtWon(g.amount) + '</b></label>';
      }).join('') + '</div>';
  }
  var tipsHtml = r.tips.length ? '<div class="tl-memo" style="margin-top:12px">💬 ' + r.tips.map(esc).join('<br>💬 ') + '</div>' : '';

  /* ✈️ 월·일수 모드에서 추천받은 항공권 가성비 날짜 박스(모달 최상단) */
  var rd = r.recommendedDates || null;
  var rdBits = '';
  if(rd && trip){
    var links = flightSearchLinks(trip, rd);
    var rdN = Math.max(0, Math.round((parseISO(rd.end) - parseISO(rd.start)) / 86400000));
    var fmTxt = d.flexMonth ? flexMonthLabel(d.flexMonth) : '';
    rdBits = '<div class="rd-box" id="pvRecDates">' +
      '<div class="rd-head"><span class="rd-ico" aria-hidden="true">✈️</span><div class="grow"><b>항공권 가성비 추천 날짜</b>' +
        '<small>' + esc((fmTxt ? fmTxt + ' · ' : '') + rdN + '박 ' + (rdN + 1) + '일 기준') + ' · 실시간 발권 DB 조회가 아닌 AI 추정 시세입니다</small></div></div>' +
      '<div class="rd-main">' +
        '<div class="rd-rank-row"><span class="rd-rank">1순위</span><span class="rd-dates"><b>' + esc(fmtDateFull(rd.start)) + ' ~ ' + esc(fmtDateFull(rd.end)) + '</b><span class="rd-nights">' + rdN + '박 ' + (rdN + 1) + '일</span></span></div>' +
        (rd.flight_price_note ? '<div class="rd-price">💺 1인 왕복 예상 항공권 시세 <b>' + esc(rd.flight_price_note) + '</b></div>' : '') +
        (rd.reason ? '<div class="rd-reason">💡 추천 이유 · ' + esc(rd.reason) + '</div>' : '') +
        '<label class="rd-apply"><input type="checkbox" id="pvApplyDates" checked><span>추천 1순위 날짜를 여행 출발일·종료일로 반영 <span class="tiny muted" style="font-weight:600">(보드에 반영할 때 함께 저장)</span></span></label>' +
        '<div class="rd-edit"><label><span>출발일</span><input type="date" id="pvDateStart" value="' + esc(rd.start) + '"></label><label><span>귀국일</span><input type="date" id="pvDateEnd" value="' + esc(rd.end) + '"></label></div>' +
        '<div class="hint" style="margin-top:5px">날짜를 바꿔도 아래 선택한 날짜로 보드에 반영됩니다.</div>' +
      '</div>' +
      (rd.alt_start && rd.alt_end ? '<div class="rd-alt"><span class="rd-rank alt">2순위</span> <b>' + esc(fmtDateFull(rd.alt_start)) + ' ~ ' + esc(fmtDateFull(rd.alt_end)) + '</b></div>' : '') +
      '<div class="rd-links"><span class="rd-links-lbl">🔎 추천 날짜 실시간 최저가 바로 확인</span>' +
        links.map(function(l){ return '<a class="rd-link" data-link="' + l.key + '" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ↗</a>'; }).join('') +
      '</div>' +
    '</div>';
  } else if(d.dateMode === 'flex'){
    rdBits = '<div class="ai-status warn" style="margin:0 0 10px">✈️ <div class="grow">AI가 항공권 가성비 추천 날짜를 반환하지 않았어요. 월·일수를 바꿔 다시 추천받거나 날짜 직접 지정 모드를 이용해 주세요.</div></div>';
  }

  var body = rdBits + '<div class="tiny muted" style="margin-bottom:10px">' + engineLabel(d.engine) + ' · ' + esc(d.model) + ' 추천 · <b>반영할 항목은 체크</b>를 유지하고 필요 없는 항목은 체크를 풀어 주세요.</div>' +
    '<div id="pvDays">' + (daysHtml || '<p class="small muted">추천된 일정이 없습니다.</p>') + '</div>' + ckHtml + cgHtml + tipsHtml;
  var foot = '<span class="left-note" id="pvCount">일정 ' + selCount + ' / ' + itemCount + '개 선택</span>' +
    '<button class="btn ghost" type="button" data-act="modal-close">취소</button>' +
    '<button class="btn soft" type="button" data-act="pv-append">기존 일정에 추가</button>' +
    '<button class="btn primary" type="button" data-act="pv-replace">새로 채우기</button>';
  return modalShell({ emo:'✨', title:'AI 추천 미리보기', sub:'기존 일정 유지하고 추가하거나, 새 추천으로 채울 수 있어요', size:'lg', body:body, foot:foot });
}
function updatePreviewCount(){
  var box = $('#pvCount'); if(!box || !MODAL || MODAL.kind !== 'aiPreview') return;
  var r = MODAL.data.result, n = 0, t = 0;
  r.days.forEach(function(d){ d.items.forEach(function(it){ t++; if(it._sel) n++; }); });
  box.textContent = '일정 ' + n + ' / ' + t + '개 선택';
}
function applyAiResult(mode){
  if(!MODAL || MODAL.kind !== 'aiPreview') return;
  var r = MODAL.data.result, trip = getTrip(); if(!trip) return;
  var dateNote = '';
  if(r.recommendedDates){
    var applyCb = $('#pvApplyDates');
    if(!applyCb || applyCb.checked){
      var nds = $('#pvDateStart') ? $('#pvDateStart').value : r.recommendedDates.start;
      var nde = $('#pvDateEnd') ? $('#pvDateEnd').value : r.recommendedDates.end;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(nds || '') || !/^\d{4}-\d{2}-\d{2}$/.test(nde || '')){ toast('반영할 출발일·귀국일을 선택해 주세요.', 'warn'); return; }
      if(nde < nds){ toast('귀국일은 출발일보다 빠를 수 없습니다.', 'warn'); return; }
      trip.startDate = nds; trip.endDate = nde;
      trip.dateMode = 'fixed';   /* 반영된 날짜를 직접 확인·수정할 수 있게 날짜 직접 지정 모드로 전환 */
      dateNote = ' · 날짜 ' + nds + ' ~ ' + nde + ' 반영';
    }
  }
  var picked = 0;
  var newItems = [];
  r.days.forEach(function(d){
    d.items.forEach(function(it){
      if(!it._sel) return;
      var copy = JSON.parse(JSON.stringify(it));
      copy.id = uid('it'); copy.day = d.day; delete copy._sel;
      newItems.push(normItem(copy)); picked++;
    });
  });
  if(mode === 'replace'){
    trip.items = [];
    newItems.forEach(function(it){ insertItemOrdered(trip, it); });
  } else {
    newItems.forEach(function(it){ insertItemOrdered(trip, it); });
  }
  /* 준비물 */
  var pickedCk = r.checklist.filter(function(c){ return c._sel; });
  if(mode === 'replace'){
    trip.checklist = pickedCk.map(function(c){ return normCheck({ id: uid('ck'), cat:c.cat, text:c.text, done:false }); });
  } else {
    var have = {}; trip.checklist.forEach(function(c){ have[c.text.trim()] = 1; });
    pickedCk.forEach(function(c){ if(!have[c.text.trim()]){ have[c.text.trim()] = 1; trip.checklist.push(normCheck({ id: uid('ck'), cat:c.cat, text:c.text, done:false })); } });
  }
  /* 필수 비용 가이드 */
  var pickedCg = r.costGuide.filter(function(g){ return g._sel && g.amount > 0; });
  applyCostGuideToTrip(trip, pickedCg, mode === 'replace');
  touchTrip(trip);
  closeModal();
  UI.view = 'plan'; UI.dayFilter = 'all';
  renderAll();
  toast((mode === 'replace' ? '추천으로 새로 채웠습니다' : '추천 항목을 추가했습니다') + ' · 일정 ' + picked + '개' + (pickedCk.length ? ' · 준비물 ' + pickedCk.length + '개' : '') + (pickedCg.length ? ' · 비용 가이드 ' + pickedCg.length + '개' : '') + dateNote, 'ok');
}

/* ------------------------------ 문서 추출용 여행 기본 정보(trip_meta) ------------------------------ */
function normIsoDateLoose(v){
  var s = String(v == null ? '' : v).trim();
  if(!s) return '';
  var m = /^(\d{4})\s*[.\-\/년]?\s*(\d{1,2})\s*[.\-\/월]?\s*(\d{1,2})\s*일?$/.exec(s);
  if(!m) return '';
  var y = +m[1], mo = +m[2], d = +m[3];
  if(mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  var dt = new Date(y, mo - 1, d);
  if(dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
  return y + '-' + pad2(mo) + '-' + pad2(d);
}
/* 문서에서 뽑은 여행 정보 정리 — 날짜가 없고 박수만 있으면 현재 여행 출발일(없으면 오늘) 기준으로 계산 */
function normTripMeta(raw, trip){
  var m = raw && typeof raw === 'object' ? raw : {};
  var curTrip = trip || {};
  var title = String(m.title || m.name || '').trim();
  var destination = String(m.destination || m.city || m.dest || '').trim();
  var country = String(m.country || '').trim();
  var start = normIsoDateLoose(m.start_date || m.startDate || m.start || '');
  var end = normIsoDateLoose(m.end_date || m.endDate || m.end || '');
  var nights = Math.round(num(m.nights != null ? m.nights : (m.nightsCount != null ? m.nightsCount : m.nights_count)));
  if(!(nights > 0)) nights = 0;
  if(start && end && end >= start) nights = Math.round((parseISO(end) - parseISO(start)) / 86400000);
  if(start && !end && nights > 0) end = addDaysISO(start, nights);
  if(!start && end && nights > 0) start = addDaysISO(end, -nights);
  if(!start && !end && nights > 0){
    var base = normIsoDateLoose(curTrip.startDate) || todayISO();
    start = base; end = addDaysISO(base, nights);
  }
  if(start && end && end < start) end = addDaysISO(start, nights);
  if(!(nights > 0) && start && end && end >= start) nights = Math.round((parseISO(end) - parseISO(start)) / 86400000);
  nights = clamp(nights, 0, 60);
  var people = Math.round(num(m.people != null ? m.people : m.travelers));
  if(!(people > 0)) people = Math.round(num(curTrip.people)) || 2;
  people = clamp(people, 1, 99);
  var currency = String(m.currency || m.cur || '').trim().toUpperCase();
  if(CURRENCIES.indexOf(currency) < 0) currency = '';
  var destOut = destination || String(curTrip.destination || '').trim();
  if(!title){
    if(destOut) title = destOut + (nights > 0 ? (' ' + nights + '박 ' + (nights + 1) + '일') : ' 여행');
    else title = '문서에서 만든 새 여행';
  }
  return { title: title, destination: destOut, country: country, start_date: start, end_date: end, nights: nights, people: people, currency: currency };
}

/* ------------------------------ 문서에서 일정 자동 추출 ------------------------------ */
function extractSystemPrompt(){
  return [
    '너는 여행 일정표·예약 확인서·안내서 같은 문서에서 여행 기본 정보(trip_meta)와 여행 일정 항목(items)을 정확히 뽑아내는 도우미다.',
    '반드시 유효한 JSON 객체 하나만 출력한다. 설명·마크다운 코드블록 없이 JSON만.',
    '형식: {"trip_meta":{"title":"여행 제목(예: 리스본 7박 9일)","destination":"대표 여행지 도시(예: 리스본)","country":"국가(예: 포르투갈)","start_date":"YYYY-MM-DD","end_date":"YYYY-MM-DD","nights":7,"people":2,"currency":"EUR"},"items":[{"day":1,"time":"09:00","cat":"관광|식당|카페|숙소|이동|쇼핑|기타","title":"장소·일정명","place":"주소·상호(문서에 있으면)","placeQuery":"사진 검색용 영문 공식 장소명(관광·숙소 항목만, 예: Belém Tower / Horseshoe Las Vegas; 그 외는 빈 문자열)","transport":"도보|렌터카|택시|버스|전철·지하철|기차|항공|페리·선박|자전거|기타","transportNote":"이동 시간·경로","cost":0,"currency":"통화 코드","memo":"예약번호·주의","menu":[{"name":"메뉴명","price":0,"qty":1,"note":"메모"}]}],"checklist":[{"cat":"여권·서류|의류·날씨|전자·통신|상비약·세면|결제·현지","text":"준비물"}],"costGuide":[{"key":"flight|roaming|supplies|insurance|hotel|local|airport|reserve","label":"항목명","amount":0,"memo":"근거"}]}',
    '규칙:',
    '- trip_meta: 문서의 제목·머리말·요약에서 여행 제목(title), 대표 여행지 도시(destination), 국가(country), 출발일(start_date)·도착일(end_date), 박수(nights), 인원(people), 현지 통화(currency)를 뽑는다.',
    '- 날짜는 YYYY-MM-DD로 적는다. 연도가 없으면 문서의 다른 날짜·요일에 맞는 연도를 쓰고, 그래도 알 수 없으면 오늘 이후 가장 가까운 해당 날짜로 정한다.',
    '- 출발일과 도착일을 알면 nights는 두 날짜의 차이(박)다. 날짜가 없고 nights(박수)만 있으면 start_date·end_date는 빈 문자열로 둔다(앱이 날짜를 계산해 채운다). 인원을 알 수 없으면 2로 둔다.',
    '- title을 알 수 없으면 destination과 박수로 "리스본 7박 8일"처럼 만든다.',
    '- 문서에 있는 일정·장소·식당·숙소·이동 정보를 빠뜨리지 말고 날짜·시간 순서대로 모두 뽑는다.',
    '- 날짜가 있으면 1일차=첫 날 기준으로 day를 정한다. 날짜가 없으면 day는 1로 둔다.',
    '- 식당·카페에 메뉴·가격이 적혀 있으면 menu 배열에 넣는다.',
    '- placeQuery: 관광지·명소·랜드마크·숙소 항목에만 위키백과에 있을 법한 영문 공식 장소명을 적는다(흔한 이름이거나 다른 동명 장소가 있으면 도시명을 함께: "Belém Tower", "Bellagio Hotel Las Vegas", "Horseshoe Las Vegas"). 식당·카페·쇼핑·이동·공항·체크인·휴식 같은 항목은 빈 문자열 ""로 둔다(사진 자동 검색에서 제외됨).',
    '- 비용·가격이 있으면 숫자만 cost 또는 menu.price에 넣는다. 통화는 문서에 적힌 단위를 따른다(원=KRW, 엔=JPY, 달러=USD, 위안=CNY, 유로=EUR, 바트=THB). 문서에 통화가 없을 때만 여행 기준 통화를 쓴다.',
    '- checklist는 문서에 준비물·짐 목록이 있을 때만, costGuide는 항공·숙박·교통·예산 같은 비용 정보가 있을 때만 뽑는다. 없으면 빈 배열 []로 둔다.',
    '- 문서에 없는 내용은 지어내지 않는다. 항목이 없으면 items는 빈 배열.',
    '- JSON 이외의 글자를 절대 출력하지 않는다.'
  ].join('\n');
}
/* AI JSON 응답 → 일정 항목·여행 기본 정보(trip_meta)·준비물·비용 가이드로 정리 */
function parseExtractRaw(raw, trip){
  trip = trip || {};
  var rawObj = (!raw || Array.isArray(raw)) ? {} : raw;
  var arr = Array.isArray(raw) ? raw : (raw.items || raw.schedule || raw.days || raw.itinerary || []);
  var items = [];
  if(!Array.isArray(raw) && raw && Array.isArray(raw.days)){
    raw.days.forEach(function(d, di){
      var dayNo = Math.round(num(d && d.day)) || (di + 1);
      (d.items || d.places || []).forEach(function(x){ var it = normAiItem(Object.assign({ day: dayNo }, x), trip, dayNo); if(it) items.push(it); });
    });
  } else {
    (Array.isArray(arr) ? arr : []).forEach(function(x){ var it = normAiItem(x, trip, 1); if(it) items.push(it); });
  }
  items.forEach(function(it){ it._sel = true; });
  var meta = normTripMeta(rawObj.trip_meta || rawObj.tripMeta || rawObj.meta || {}, trip);
  var checklist = normAiChecklist(rawObj.checklist || rawObj.packing || rawObj.packingList || rawObj.prepare || []);
  var costGuide = normAiCostGuide(rawObj.costGuide || rawObj.costs || rawObj.budget || []);
  return { items: items, meta: meta, checklist: checklist, costGuide: costGuide };
}
/* 문서·붙여넣은 글 텍스트 → AI로 일정 추출 (자료함 문서 추출과 새 여행 만들기 가져오기 공용) */
async function extractScheduleFromText(text, opt){
  opt = opt || {};
  var trip = opt.trip || getTrip() || {};
  var srcName = opt.fileName || '올린 일정';
  var full = String(text || '');
  var clipped = full.length > EXTRACT_MAX_CHARS ? full.slice(0, EXTRACT_MAX_CHARS) + '\n… (이하 생략)' : full;
  var prompt = '아래 글은 "' + srcName + '"에서 얻은 여행 일정 자료입니다. 글에서 여행 기본 정보(trip_meta)와 여행 일정 항목(items), 있으면 준비물·비용 정보까지 JSON으로 뽑아 주세요.\n\n----- 문서 시작 -----\n' + clipped + '\n----- 문서 끝 -----';
  var callOpt = { maxTokens: 8000, temperature: 0.2, json: true, long: true };
  if(opt.deadlineMs) callOpt.deadline = Date.now() + Number(opt.deadlineMs);
  if(typeof opt.onAttempt === 'function') callOpt.onAttempt = opt.onAttempt;
  var rj = await aiChatJson([
    { role:'system', content: extractSystemPrompt() },
    { role:'user', content: prompt }
  ], callOpt);
  var out = rj.out;
  var res = parseExtractRaw(rj.raw, trip);
  if(!res.items.length) throw Object.assign(new Error('EMPTY_RESULT'), { code:'EMPTY_RESULT' });
  return { items: res.items, meta: res.meta, checklist: res.checklist, costGuide: res.costGuide, engine: out.engine, model: out.model };
}
/* 추출 실패 원인을 카드·토스트에 그대로 남길 짧은 문장으로 정리 */
var EXTRACT_FAIL_LABEL = {
  NO_KEY:'AI API 키 미설정 — 설정에서 키를 등록해 주세요',
  NO_TEXT:'이 파일에서 추출된 텍스트가 없습니다',
  EMPTY_RESULT:'문서에서 일정 항목을 찾지 못했습니다',
  JSON_PARSE:'AI 응답 JSON 파싱 실패 — 응답이 잘렸거나 형식이 맞지 않습니다',
  TIMEOUT:'응답 시간 초과(' + Math.round(AI_LONG_TOTAL_TIMEOUT / 1000) + '초 안에 응답 없음) — 잠시 후 다시 시도해 주세요'
};
function extractFailReason(e){
  if(!e) return '알 수 없는 오류';
  var code = e.code || '';
  if(EXTRACT_FAIL_LABEL[code]) return EXTRACT_FAIL_LABEL[code];
  if(e.name === 'AbortError' || /aborted/i.test(e.message || '')) return EXTRACT_FAIL_LABEL.TIMEOUT;
  if(e.status === 429){
    var who = e.eng === 'gemini' ? 'Gemini ' : e.eng === 'groq' ? 'Groq ' : 'AI ';
    return who + '사용 한도 초과(429) — 잠시 후 다시 시도해 주세요';
  }
  if(e.status === 401 || e.status === 403) return 'AI API 키 오류(' + e.status + ') — 설정에서 키를 다시 확인해 주세요';
  if(e.status >= 500) return 'AI 서버 오류(' + e.status + ') — 잠시 후 다시 시도해 주세요';
  if(e.status === 413) return '문서가 너무 커서 처리하지 못했습니다(413)';
  if(!e.status) return 'AI 연결 실패 — 인터넷 연결을 확인해 주세요';
  return errText(e);
}
/* 파일 카드 안 진행 문구: "AI 분석 중… 12초 · gemini-3.8-flash" */
function extractProgressText(prog){
  if(!prog) return '';
  var sec = Math.max(0, Math.floor((Date.now() - (prog.startedAt || Date.now())) / 1000));
  return (prog.phase || 'AI 분석 중…') + ' ' + sec + '초' + (prog.model ? ' · ' + prog.model : '');
}
/* renderView 없이 파일 카드의 진행 문구·버튼만 실시간 갱신 */
function paintExtractProgress(id){
  var prog = UI.extractProgress;
  if(!prog || prog.id !== id) return;
  var txt = extractProgressText(prog);
  var sec = Math.max(0, Math.floor((Date.now() - (prog.startedAt || Date.now())) / 1000));
  var states = document.querySelectorAll('[data-extract-state="' + id + '"]');
  Array.prototype.forEach.call(states, function(el){
    var tx = el.querySelector('.es-tx');
    if(tx) tx.textContent = txt;
    else el.textContent = txt;
  });
  var btns = document.querySelectorAll('[data-extract-btn="' + id + '"]');
  Array.prototype.forEach.call(btns, function(b){ b.innerHTML = '<span class="spinner"></span> 추출 중… ' + sec + '초'; });
}
/* 새 여행 생성 결과를 화면 상단 안내 문구로 */
function extractNoticeHtml(res, fileName){
  if(!res || !res.trip) return '';
  var bits = [];
  if(res.items) bits.push('일정 ' + res.items + '개');
  if(res.checklist) bits.push('준비물 ' + res.checklist + '개');
  if(res.costGuide) bits.push('비용 ' + res.costGuide + '개');
  if(res.files) bits.push('자료 ' + res.files + '개');
  return '<b>\'' + esc(res.trip.name) + '\'</b> 새 여행이 만들어졌습니다' +
    (bits.length ? ' <span class="an-sub">(' + esc(bits.join(' · ')) + ')</span>' : '') +
    (fileName ? ' <span class="an-sub">· 출처: ' + esc(fileName) + '</span>' : '');
}
/* 문서 추출 결과로 새 여행을 곧바로 생성합니다 — 자료함 즉시 생성과 미리보기 모달의 [새 여행으로 만들기]가 함께 씁니다 */
async function createTripFromExtract(data, opt){
  data = data || {}; opt = opt || {};
  var baseTrip = getTrip() || {};
  var meta = applyPartialMeta(Object.assign({}, data.meta || normTripMeta({}, baseTrip)), opt.metaPatch || {});
  var cur = CURRENCIES.indexOf(meta.currency) >= 0 ? meta.currency : ((CURRENCIES.indexOf(baseTrip.currency) >= 0 ? baseTrip.currency : '') || 'KRW');
  var extra = data.extra || {};
  var nt = normTrip(buildTrip({
    name: meta.title || '새 여행', destination: meta.destination || '', country: meta.country || '',
    people: meta.people || 2, startDate: meta.start_date || '', endDate: meta.end_date || '',
    dateMode: 'fixed', currency: cur, memo: extra.memo || '', customStyle: extra.customStyle || '',
    rate: extra.rate || RATES[cur] || 1
  }));
  if(!nt) throw new Error('새 여행을 만들지 못했습니다.');
  var used = 0, usedCk = 0, usedCg = 0, fileCnt = 0;
  var created = [];
  (data.items || []).forEach(function(it){
    if(!it || it._sel === false) return;
    var copy = JSON.parse(JSON.stringify(it)); copy.id = uid('it'); delete copy._sel;
    if(!copy.cur) copy.cur = cur;
    var ni = normItem(copy); if(!ni) return;
    insertItemOrdered(nt, ni); created.push(ni); used++;
  });
  if(!used) throw Object.assign(new Error('EMPTY_RESULT'), { code:'EMPTY_RESULT' });
  var ck = (data.checklist || []).filter(function(c){ return c && c._sel !== false; });
  if(ck.length){
    nt.checklist = ck.map(function(c){ return normCheck({ id: uid('ck'), cat: c.cat, text: c.text, done:false }); }).filter(Boolean);
    usedCk = nt.checklist.length;
  }
  var cg = (data.costGuide || []).filter(function(g){ return g && g._sel !== false && g.amount > 0; });
  if(cg.length) usedCg = applyCostGuideToTrip(nt, cg, false);
  /* 원본 자료를 새 여행 자료함으로 복사(활성 여행을 바꾸기 전에 원본 여행에서 찾습니다) */
  if(data.fileId && typeof copyFileToTrip === 'function'){
    try{ var copied = await copyFileToTrip(data.fileId, nt); if(copied) fileCnt++; }catch(e){}
  }
  if(data.import && typeof addImportToTrip === 'function'){
    try{ fileCnt += await addImportToTrip(nt, data.import); }catch(e){}
  }
  ST.trips.push(nt);
  ST.activeTripId = nt.id;
  ST.updatedAt = now();
  touchTrip(nt);
  UI.recStyles = (nt.style || []).slice();
  return { trip: nt, items: used, checklist: usedCk, costGuide: usedCg, files: fileCnt, created: created };
}
async function runFileExtract(id){
  if(UI.extractBusy){ toast('다른 파일을 분석하고 있어요. 끝나면 다시 눌러 주세요.', 'info'); return; }
  var trip = getTrip(); if(!trip) return;
  var f = findFile(id); if(!f) return;
  var eng = activeEngine();
  if(!eng){
    var noKey = extractFailReason({ code:'NO_KEY' });
    UI.extractStatus[id] = { state:'err', text:'⚠️ 추출 실패: ' + noKey, at: now() };
    if(UI.view === 'files') renderView();
    toast('일정 추출 실패: ' + noKey, 'warn');
    if(typeof openSettings === 'function') openSettings();
    return;
  }
  UI.extractBusy = id;
  UI.extractStatus[id] = null;
  var autoPhoto = (typeof autoPhotoSetting === 'function') ? autoPhotoSetting() : false;
  UI.extractProgress = { id:id, engine:eng, model:activeModel(eng), phase:'문서 준비 중…', startedAt:Date.now() };
  if(MODAL && MODAL.kind === 'filePreview') closeModal();
  if(UI.view === 'files') renderView();
  var tick = setInterval(function(){ try{ paintExtractProgress(id); }catch(e){} }, 500);
  try{
    var text = await getFileText(id);
    if(!text || !String(text).trim()) throw Object.assign(new Error('NO_TEXT'), { code:'NO_TEXT' });
    UI.extractProgress.phase = 'AI 분석 중…';
    UI.extractProgress.startedAt = Date.now();
    try{ paintExtractProgress(id); }catch(e){}
    toast('AI가 문서에서 일정을 뽑고 있습니다… (최대 ' + Math.round(AI_LONG_TOTAL_TIMEOUT / 1000) + '초)', 'info');
    var r = await extractScheduleFromText(text, {
      trip: trip, fileName: f.name, deadlineMs: AI_LONG_TOTAL_TIMEOUT,
      onAttempt: function(info){
        if(!UI.extractProgress || UI.extractProgress.id !== id) return;
        UI.extractProgress.phase = 'AI 분석 중…';
        if(info && info.engine) UI.extractProgress.engine = info.engine;
        if(info && info.model) UI.extractProgress.model = info.model;
        try{ paintExtractProgress(id); }catch(e){}
      }
    });
    var res = await createTripFromExtract({ meta:r.meta, items:r.items, checklist:r.checklist, costGuide:r.costGuide, fileId:f.id });
    UI.extractStatus[id] = { state:'ok', text:'✅ 추출 성공 · 새 여행 생성됨 — ' + res.trip.name + ' (일정 ' + res.items + '개)', at: now() };
    UI.notice = { cls:'ok', html: extractNoticeHtml(res, f.name), at: now() };
    UI.view = 'plan'; UI.dayFilter = 'all';
    if(typeof saveUi === 'function') saveUi();
    if(typeof closeModal === 'function') closeModal();
    renderAll();
    try{ window.scrollTo({ top:0, behavior:'auto' }); }catch(e){ window.scrollTo(0, 0); }
    toast('✅ \'' + res.trip.name + '\' 새 여행이 만들어졌습니다 (일정 ' + res.items + '개)', 'ok');
    if(autoPhoto && typeof startItemAutoPhotos === 'function') startItemAutoPhotos(res.trip, res.created || []);
  }catch(e){
    var reason = extractFailReason(e);
    UI.extractStatus[id] = { state:'err', text:'⚠️ 추출 실패: ' + reason, at: now() };
    UI.view = 'files';
    if(typeof saveUi === 'function') saveUi();
    toast('일정 추출 실패: ' + reason, 'err');
  }finally{
    /* 어떤 예외·취소·모달 상태에서도 진행 표시는 반드시 해제하고 화면을 다시 그립니다 */
    clearInterval(tick);
    UI.extractBusy = null;
    UI.extractProgress = null;
    try{ renderAll(); }catch(e){ try{ renderView(); }catch(e2){} }
  }
}
function modalExtractPreview(){
  var d = MODAL.data, items = d.items, trip = getTrip();
  var meta = d.meta || normTripMeta({}, trip || {});
  var tripCur = trip ? trip.currency : (meta.currency || 'KRW');
  var metaNd = nightsDays({ startDate: meta.start_date, endDate: meta.end_date });
  var metaDays = (meta.start_date && meta.end_date) ? metaNd.days : (meta.nights > 0 ? meta.nights + 1 : 0);
  var maxDay = Math.max(trip ? tripDayCount(trip) : 1, 6, metaDays);
  items.forEach(function(it){ if(it.day > maxDay) maxDay = it.day; });
  maxDay = Math.min(maxDay, 60);
  var cgWithAmount = (d.costGuide || []).filter(function(g){ return g.amount > 0; });
  var extraBits = [];
  if(d.checklist && d.checklist.length) extraBits.push('준비물 ' + d.checklist.length + '개');
  if(cgWithAmount.length) extraBits.push('비용 가이드 ' + cgWithAmount.length + '개');
  var newTripBox = '<div class="card pad-sm" id="exNewTripBox" style="margin-bottom:12px">' +
    '<div class="sec-head" style="margin-bottom:6px"><h3 style="font-size:14px">🆕 새 여행으로 만들기</h3><span class="cap">문서에서 읽은 정보 · 고칠 수 있어요</span></div>' +
    '<div class="small" id="exNewSummary" style="font-weight:800;margin-bottom:8px;line-height:1.5">' + esc(extractNewSummaryText(meta)) + '</div>' +
    '<div class="form-grid">' +
      '<label class="fld full"><span class="lbl">✏️ 여행명</span><input type="text" class="text-in" id="exTripTitle" value="' + esc(meta.title) + '" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">📍 여행지</span><input type="text" class="text-in" id="exTripDest" value="' + esc(meta.destination) + '" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">🌏 국가</span><input type="text" class="text-in" id="exTripCountry" value="' + esc(meta.country) + '" autocomplete="off"></label>' +
      '<label class="fld"><span class="lbl">📅 출발일</span><input type="date" class="text-in" id="exTripStart" value="' + esc(meta.start_date) + '"></label>' +
      '<label class="fld"><span class="lbl">📅 도착일</span><input type="date" class="text-in" id="exTripEnd" value="' + esc(meta.end_date) + '"></label>' +
      '<label class="fld"><span class="lbl">👥 인원</span><div class="input-group"><input type="number" id="exTripPeople" min="1" max="99" value="' + esc(meta.people) + '" inputmode="numeric" aria-label="새 여행 인원"><span class="suffix">명</span></div></label>' +
    '</div></div>';
  var body = newTripBox +
    (typeof autoPhotoToggleHtml === 'function' ? autoPhotoToggleHtml('exAutoPhoto', d.autoPhoto !== false) : '') +
    '<div class="tiny muted" style="margin-bottom:10px">"' + esc(d.fileName) + '"에서 <b>' + items.length + '개</b> 항목을 찾았습니다. 반영할 항목과 일차를 확인해 주세요.' + (extraBits.length ? ' <span class="badge green" style="font-size:10px">새 여행에 함께 채움: ' + esc(extraBits.join(' · ')) + '</span>' : '') + '</div>' +
    '<div class="prev-day"><div class="prev-items">' + items.map(function(it, i){
      var menuTxt = (it.menu || []).map(function(m){ return m.name + (m.price ? ' ' + fmtCur(m.price * (m.qty || 1), it.cur || tripCur) : ''); }).join(' · ');
      return '<div class="prev-item"><input type="checkbox" class="js-ex-item" data-i="' + i + '"' + (it._sel ? ' checked' : '') + ' style="margin-top:3px;accent-color:#10b981">' +
        '<span class="pi-main"><span class="pi-title">' + (it.time ? esc(it.time) + ' · ' : '') + (CAT_ICON[it.cat] || '') + ' ' + esc(it.title) + '</span>' +
        '<span class="pi-meta">' + esc(it.cat) + (it.place && it.place !== it.title ? ' · ' + esc(it.place) : '') + (it.transport ? ' · ' + esc(it.transport) : '') + (it.cost ? ' · ' + fmtCur(it.cost, it.cur || tripCur) : '') + '</span>' +
        (it.memo ? '<span class="pi-meta">📝 ' + esc(it.memo) + '</span>' : '') +
        (menuTxt ? '<span class="pi-menu">🍽️ ' + esc(menuTxt) + '</span>' : '') + '</span>' +
        '<select class="select-in js-ex-day" data-i="' + i + '" style="width:88px;flex:0 0 auto;padding:4px 22px 4px 8px;font-size:11.5px" aria-label="일차">' +
          (function(){ var o = ''; for(var dd = 1; dd <= maxDay; dd++) o += '<option value="' + dd + '"' + (dd === it.day ? ' selected' : '') + '>' + dd + '일차</option>'; return o; })() +
        '</select></div>';
    }).join('') + '</div></div>';
  var foot = '<span class="left-note">' + (d.fromTripForm ? '누르면 새 여행이 만들어지고 올린 파일·글도 자료함에 보관됩니다' : '선택한 항목을 기존 여행에 추가하거나, 새 여행을 만들어 바로 옮깁니다') + '</span>' +
    '<button class="btn ghost" type="button" data-act="modal-close">' + (d.fromTripForm ? '이전으로' : '취소') + '</button>' +
    (trip ? '<button class="btn soft" type="button" data-act="ex-add">기존 일정에 추가</button>' : '') +
    '<button class="btn primary" type="button" data-act="ex-new">🆕 새 여행으로 만들기</button>';
  return modalShell({ emo:'✨', title:'AI 일정 추출 결과', sub: engineLabel(d.engine) + ' · ' + esc(d.model), size:'lg', body:body, foot:foot });
}
async function applyExtractPreview(){
  if(!MODAL || MODAL.kind !== 'extractPreview') return;
  var d = MODAL.data, items = d.items, trip = getTrip(); if(!trip) return;
  if(d._busy) return;
  d._busy = true;
  var n = 0;
  var addedItems = [];
  items.forEach(function(it){
    if(!it._sel) return;
    var copy = JSON.parse(JSON.stringify(it)); copy.id = uid('it'); delete copy._sel;
    var ni = normItem(copy);
    insertItemOrdered(trip, ni); addedItems.push(ni); n++;
  });
  if(!n){ d._busy = false; toast('선택한 항목이 없습니다.', 'warn'); return; }
  var addedFiles = 0;
  if(d.import && typeof addImportToTrip === 'function'){
    try{ addedFiles = await addImportToTrip(trip, d.import); }catch(e){ addedFiles = 0; }
  }
  touchTrip(trip);
  d._busy = false;
  d.prev = null;
  closeModal();
  UI.view = 'plan'; UI.dayFilter = 'all';
  renderAll();
  toast('문서에서 ' + n + '개 일정을 추가했습니다.' + (addedFiles ? ' · 자료 ' + addedFiles + '개 보관' : ''), 'ok');
  if(d.autoPhoto !== false && typeof startItemAutoPhotos === 'function') startItemAutoPhotos(trip, addedItems);
}
/* -------- AI 일정 추출 미리보기 — 새 여행으로 만들기 -------- */
function extractNewSummaryText(meta){
  meta = meta || {};
  var nd = nightsDays({ startDate: meta.start_date, endDate: meta.end_date });
  var dayTxt = (meta.start_date && meta.end_date) ? (nd.nights + '박 ' + nd.days + '일')
    : (meta.nights > 0 ? (meta.nights + '박 ' + (meta.nights + 1) + '일') : '일정 미정');
  return (meta.title || '새 여행') + ' · ' + (meta.destination || '여행지 미정') + (meta.country ? ', ' + meta.country : '') + ' · ' + dayTxt + ' · ' + (meta.people || 2) + '명';
}
/* 미리보기 모달의 수정 입력값을 읽어 새 여행 정보로 정리 */
function readExtractNewMeta(fallback, trip){
  fallback = fallback || {};
  function val(id, fb){ var el = $('#' + id); return el ? String(el.value == null ? '' : el.value).trim() : String(fb == null ? '' : fb).trim(); }
  var title = val('exTripTitle', fallback.title);
  var dest = val('exTripDest', fallback.destination);
  var country = val('exTripCountry', fallback.country);
  var start = val('exTripStart', fallback.start_date);
  var end = val('exTripEnd', fallback.end_date);
  var people = Math.round(num(val('exTripPeople', fallback.people)));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start) || !parseISO(start)) start = '';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(end) || !parseISO(end)) end = '';
  var nights = fallback.nights > 0 ? fallback.nights : 0;
  if(start && !end && nights > 0) end = addDaysISO(start, nights);
  if(!start && end && nights > 0) start = addDaysISO(end, -nights);
  if(start && end && end < start) end = nights > 0 ? addDaysISO(start, nights) : start;
  if(!(people > 0)) people = fallback.people || (trip && trip.people) || 2;
  people = clamp(people, 1, 99);
  var span = (start && end) ? Math.max(0, Math.round((parseISO(end) - parseISO(start)) / 86400000)) : 0;
  if(!title){
    title = dest ? (dest + (start && end ? (' ' + span + '박 ' + (span + 1) + '일') : ' 여행')) : (fallback.title || '문서에서 만든 새 여행');
  }
  return { title: title, destination: dest, country: country, start_date: start, end_date: end, nights: span || nights, people: people, currency: fallback.currency || '' };
}
function updateExtractNewSummary(){
  if(!MODAL || MODAL.kind !== 'extractPreview') return;
  var el = $('#exNewSummary'); if(!el) return;
  var trip = getTrip();
  var m = readExtractNewMeta(MODAL.data.meta || {}, trip);
  el.textContent = extractNewSummaryText(m);
}
async function applyExtractNewTrip(){
  if(!MODAL || MODAL.kind !== 'extractPreview') return;
  var d = MODAL.data; if(d._busy) return;
  var trip = getTrip() || {};
  var picked = (d.items || []).filter(function(it){ return it._sel; });
  if(!picked.length){ toast('새 여행에 넣을 항목을 하나 이상 선택해 주세요.', 'warn'); return; }
  d._busy = true;
  try{
    var meta = readExtractNewMeta(d.meta || normTripMeta({}, trip), trip);
    var res = await createTripFromExtract({
      meta: meta, items: picked, checklist: d.checklist, costGuide: d.costGuide,
      fileId: d.fileId, import: d.import, extra: d.extra
    });
    d._busy = false;
    d.prev = null;
    closeModal();
    UI.view = 'plan'; UI.dayFilter = 'all';
    if(typeof saveUi === 'function') saveUi();
    UI.notice = { cls:'ok', html: extractNoticeHtml(res, '') };
    renderAll();
    var extraBits = [];
    if(res.checklist) extraBits.push(' · 준비물 ' + res.checklist + '개');
    if(res.costGuide) extraBits.push(' · 비용 ' + res.costGuide + '개');
    if(res.files) extraBits.push(' · 자료 ' + res.files + '개');
    toast('✅ \'' + res.trip.name + '\' 새 여행이 만들어졌습니다 (일정 ' + res.items + '개)' + extraBits.join(''), 'ok');
    if(d.autoPhoto !== false && typeof startItemAutoPhotos === 'function') startItemAutoPhotos(res.trip, res.created || []);
  }catch(e){
    d._busy = false;
    toast('새 여행을 만들지 못했습니다. ' + (e && e.message || ''), 'err');
  }
}

/* ------------------------------ 새 여행 만들기 — 타 AI 일정표로 바로 만들기 ------------------------------ */
function tfFormVal(id){ var el = $('#' + id); return el ? String(el.value == null ? '' : el.value).trim() : ''; }
/* 새 여행 만들기 폼에서 사용자가 직접 적은 값만 골라 trip_meta에 덮어쓸 부분으로 정리 */
function collectTripFormImportContext(){
  if(!MODAL || MODAL.kind !== 'tripForm') return null;
  var data = MODAL.data, init = data.initial || {};
  var name = tfFormVal('tfName'), dest = tfFormVal('tfDest'), country = tfFormVal('tfCountry');
  var people = clamp(Math.round(num(tfFormVal('tfPeople')) || 1), 1, 99);
  var start = tfFormVal('tfStart'), end = tfFormVal('tfEnd');
  var currency = tfFormVal('tfCur'), rate = num(tfFormVal('tfRate'));
  var memo = tfFormVal('tfMemo'), customStyle = tfFormVal('tfStyle');
  var partial = {};
  if(name) partial.title = name;
  if(dest) partial.destination = dest;
  if(country) partial.country = country;
  if(people !== (init.people || 2)) partial.people = people;
  if(start && start !== init.startDate) partial.start_date = start;
  if(end && end !== init.endDate) partial.end_date = end;
  if(currency && currency !== init.currency) partial.currency = currency;
  var rateChanged = rate > 0 && Math.abs(rate - (init.rate || 0)) > 0.0001;
  return { partial: partial, memo: memo, customStyle: customStyle, rate: rateChanged ? rate : 0, people: people, startDate: start, endDate: end, currency: currency, destination: dest, country: country, name: name };
}
function applyPartialMeta(meta, partial){
  meta = meta || {}; partial = partial || {};
  if(partial.title) meta.title = partial.title;
  if(partial.destination) meta.destination = partial.destination;
  if(partial.country) meta.country = partial.country;
  if(partial.people) meta.people = partial.people;
  if(partial.currency) meta.currency = partial.currency;
  if(partial.start_date) meta.start_date = partial.start_date;
  if(partial.end_date) meta.end_date = partial.end_date;
  if(meta.start_date && meta.end_date && meta.end_date < meta.start_date){
    meta.end_date = addDaysISO(meta.start_date, meta.nights > 0 ? meta.nights : 0);
  }
  if(meta.start_date && !meta.end_date && meta.nights > 0) meta.end_date = addDaysISO(meta.start_date, meta.nights);
  if(!meta.start_date && meta.end_date && meta.nights > 0) meta.start_date = addDaysISO(meta.end_date, -meta.nights);
  if(meta.start_date && meta.end_date && meta.end_date >= meta.start_date) meta.nights = Math.round((parseISO(meta.end_date) - parseISO(meta.start_date)) / 86400000);
  return meta;
}
function updateTripImportDom(){
  if(!MODAL || MODAL.kind !== 'tripForm') return;
  var imp = MODAL.data.import || {};
  var fi = $('#tfImportFileInfo'); if(fi) fi.innerHTML = tfImportFileInfoHtml(imp);
  var st = $('#tfImportStatus'); if(st) st.innerHTML = tfImportStatusHtml(imp);
  var btn = $('#tfImportBtn');
  if(btn){
    btn.disabled = !!imp.busy;
    btn.innerHTML = imp.busy ? '<span class="spinner"></span> ' + esc(imp.busyMsg || 'AI가 일정을 정리하고 있어요…') : '✨ 올린 일정으로 바로 새 여행 만들기';
  }
}
/* AI 키가 없을 때: 올린 파일·글을 자료함에 넣은 초안 새 여행을 만듭니다 (나중에 키 등록 후 자료함에서 추출) */
async function createDraftTripFromImport(ctx, imp){
  var title = ctx.name;
  if(!title && ctx.destination) title = ctx.destination + ' 여행';
  if(!title && imp && imp.name) title = String(imp.name).replace(/\.[a-z0-9]{1,6}$/i, '').trim();
  if(!title) title = '새 여행';
  var cur = ctx.currency || 'JPY';
  var nt = normTrip(buildTrip({
    name: title, destination: ctx.destination || '', country: ctx.country || '',
    people: ctx.people || 2, startDate: ctx.startDate || '', endDate: ctx.endDate || '',
    dateMode: 'fixed', currency: cur, rate: (ctx.rate || RATES[cur] || 1),
    memo: ctx.memo || '', customStyle: ctx.customStyle || ''
  }));
  if(!nt){ toast('새 여행을 만들지 못했습니다.', 'err'); return; }
  nt.createdAt = now(); nt.updatedAt = now();
  var added = 0;
  if(typeof addImportToTrip === 'function'){
    try{ added = await addImportToTrip(nt, { name: imp.name || '', size: imp.size || 0, kind: imp.kind || '', mime: imp.mime || '', text: imp.text || '', preview: imp.preview || null, thumb: imp.thumb || null, original: imp.original || null, note: imp.note || '', status: imp.status || '', pasted: String(imp.pasted || '').trim() }); }catch(e){ added = 0; }
  }
  ST.trips.push(nt); ST.activeTripId = nt.id;
  touchTrip(nt);
  if(MODAL && MODAL.data) MODAL.data.prev = null;
  closeModal();
  UI.view = 'files'; UI.dayFilter = 'all';
  if(typeof UI.uploads !== 'undefined' && !Array.isArray(UI.uploads)) UI.uploads = [];
  renderAll();
  toast('AI 키가 없어 초안 새 여행 "' + nt.name + '"으로 만들었습니다' + (added ? ' (자료 ' + added + '개 보관)' : '') + '. 설정에서 AI 키를 등록한 뒤 자료함의 [✨ AI로 일정 추출]을 누르면 일정이 채워집니다.', 'ok');
}
/* ✨ 올린 일정으로 바로 새 여행 만들기 버튼 */
async function runTripFormImport(){
  if(!MODAL || MODAL.kind !== 'tripForm') return;
  var imp = MODAL.data.import || (MODAL.data.import = { state:'idle', pasted:'', fileSeq:0 });
  if(imp.busy) return;
  var ta = $('#tfImportText');
  imp.pasted = ta ? ta.value : (imp.pasted || '');
  var pasted = String(imp.pasted || '').trim();
  if(imp.state === 'parsing'){ toast('올린 파일을 아직 읽고 있어요. 잠시만 기다려 주세요.', 'info'); return; }
  var fileText = imp.state === 'ready' ? String(imp.text || '') : '';
  if(!fileText && !pasted){
    var msg0 = imp.state === 'err' ? '올린 파일을 읽지 못했습니다. 다른 파일을 올리거나 일정 글을 붙여넣어 주세요.'
      : (imp.state === 'ready' && !(imp.textLen > 0)) ? '이 파일에서는 글자를 추출하지 못했습니다. 다른 파일(PDF·DOCX·HWPX·TXT·이미지)을 올리거나 일정 글을 붙여넣어 주세요.'
      : '일정표 파일을 올리거나 일정 글을 붙여넣어 주세요.';
    toast(msg0, 'warn');
    var drop = $('#tfImportDrop');
    if(drop){ drop.classList.add('drag'); setTimeout(function(){ var d2 = $('#tfImportDrop'); if(d2) d2.classList.remove('drag'); }, 1200); }
    return;
  }
  var ctx = collectTripFormImportContext();
  var parts = []; if(fileText) parts.push(fileText); if(pasted) parts.push(pasted);
  var combined = parts.join('\n\n');
  var srcParts = []; if(imp.state === 'ready' && imp.name) srcParts.push(imp.name); if(pasted) srcParts.push('붙여넣은 글');
  var srcLabel = srcParts.join(' + ') || '올린 일정';
  var prevForm = { kind:'tripForm', data: MODAL.data };
  if(!activeEngine()){ await createDraftTripFromImport(ctx, imp); return; }
  imp.busy = true; imp.busyMsg = 'AI가 올린 일정을 정리하고 있어요… (최대 60초)'; imp.status = null;
  updateTripImportDom();
  try{
    var r = await extractScheduleFromText(combined, { trip: {}, fileName: srcLabel });
    if(!MODAL || MODAL.kind !== 'tripForm' || MODAL.data.import !== imp){ return; }
    imp.busy = false; imp.busyMsg = '';
    var meta = applyPartialMeta(r.meta, ctx.partial);
    var pending = {
      name: imp.name || '', size: imp.size || 0, kind: imp.kind || '', mime: imp.mime || '',
      text: imp.text || '', preview: imp.preview || null, thumb: imp.thumb || null, original: imp.original || null,
      note: imp.note || '', status: imp.status || '', pasted: pasted
    };
    openModal('extractPreview', {
      items: r.items, fileName: srcLabel, meta: meta, checklist: r.checklist, costGuide: r.costGuide,
      engine: r.engine, model: r.model, import: pending, prev: prevForm, fromTripForm: true,
      autoPhoto: (typeof autoPhotoSetting === 'function') ? autoPhotoSetting() : true,
      extra: { memo: ctx.memo, customStyle: ctx.customStyle, rate: ctx.rate }
    });
  }catch(e){
    if(!MODAL || MODAL.kind !== 'tripForm' || MODAL.data.import !== imp) return;
    imp.busy = false; imp.busyMsg = '';
    var msg = (e && (e.code === 'JSON_PARSE' || e.code === 'EMPTY_RESULT')) ? '올린 일정에서 일정 항목을 찾지 못했습니다. 다른 파일이나 직접 붙여넣기로 다시 시도해 주세요.' : errText(e);
    imp.status = { cls: 'warn', html: '⚠️ ' + esc(msg) };
    updateTripImportDom();
    toast(msg, 'err');
  }
}
