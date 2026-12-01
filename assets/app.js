/* Pickle PC — 정적 프런트엔드
 * 모든 데이터 접근은 사용자가 입력한 GitHub 토큰으로 브라우저에서 직접 이뤄집니다.
 * 서버 없음 · 토큰은 localStorage에만 보관 · 공개 저장소에는 아무 데이터도 남지 않습니다.
 */
(function () {
  'use strict';

  var API = 'https://api.github.com';
  var LS_TOKEN = 'picklePc.token.v1';
  var LS_CFG = 'picklePc.cfg.v1';
  var DEFAULT_CFG = { owner: 'sogic8-web', repo: 'pickle-workspace' };
  var WARN_BYTES = 20 * 1024 * 1024;
  var BLOCK_BYTES = 95 * 1024 * 1024;
  var TEXT_PREVIEW_LIMIT = 400000;

  var IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif', 'ico'];
  var TEXT_EXT = ['md', 'markdown', 'txt', 'csv', 'tsv', 'json', 'log', 'yaml', 'yml', 'xml',
    'html', 'htm', 'css', 'js', 'ts', 'py', 'sh', 'ini', 'conf', 'sql'];

  /* 파일 타입 배지: [라벨, 색상 클래스] */
  var TYPE_MAP = {
    pdf: ['PDF', 't-pdf'],
    hwp: ['HWP', 't-hwp'], hwpx: ['HWPX', 't-hwp'],
    doc: ['DOC', 't-doc'], docx: ['DOCX', 't-doc'], rtf: ['RTF', 't-doc'], odt: ['ODT', 't-doc'],
    xls: ['XLS', 't-xls'], xlsx: ['XLSX', 't-xls'], csv: ['CSV', 't-xls'], tsv: ['TSV', 't-xls'],
    ppt: ['PPT', 't-ppt'], pptx: ['PPT', 't-ppt'],
    md: ['MD', 't-md'], markdown: ['MD', 't-md'],
    zip: ['ZIP', 't-zip'], '7z': ['7Z', 't-zip'], tar: ['TAR', 't-zip'], gz: ['GZ', 't-zip'],
    json: ['JSON', 't-code'], xml: ['XML', 't-code'], yaml: ['YML', 't-code'], yml: ['YML', 't-code'],
    txt: ['TXT', 't-txt']
  };

  /* 빠른 템플릿 기본값 — 사용자가 편집하면 localStorage 값이 우선합니다. */
  var LS_TPL = 'picklePc.templates.v1';
  var TPL_MAX = 12;

  var TPL_ICONS = {
    sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.6 13.9 9l5.5 1.9-5.5 2L12 18.4 10.1 12.9 4.6 10.9 10.1 9z"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19h14"/><path d="M14.5 4.8 19 9.3 11.4 16.9 6.6 17.3l.4-4.8z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19h16"/><rect x="6" y="11" width="3.2" height="6" rx="1"/><rect x="11.4" y="7.5" width="3.2" height="9.5" rx="1"/><rect x="16.8" y="13.5" width="3.2" height="3.5" rx="1"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4"/><path d="M9 12.5h6"/><path d="M9 16h6"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.4"/><path d="m4.5 7.5 7.5 5 7.5-5"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.6 12h16.8"/><path d="M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z"/></svg>'
  };
  var TPL_ICON_ORDER = ['sparkle', 'pen', 'chart', 'doc', 'mail', 'globe'];
  var TPL_ICON_EDIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19h14"/><path d="M15.2 4.6 18.9 8.3 11.1 16 6.4 16.4l.4-4.6z"/></svg>';

  var DEFAULT_TEMPLATES = [
    {
      id: 'summary',
      label: '문서 요약 → PDF',
      title: '문서 요약 정리',
      icon: 'sparkle',
      body: [
        '첨부한 문서를 다음 형식으로 정리해 줘.',
        '',
        '1. 핵심 요약 — 5줄 (각 줄 40자 이내)',
        '2. 주요 내용 표 — 항목 | 내용 | 비고',
        '3. 결정이 필요한 사항 / 다음 할 일',
        '',
        '표와 목록은 마크다운으로 정리하고, 마지막에 같은 내용을 PDF 파일로 outbox/ 에도 올려 줘.'
      ].join('\n')
    },
    {
      id: 'draft',
      label: '메일·보고서 초안',
      title: '메일 초안 작성',
      icon: 'pen',
      body: [
        '아래 조건으로 상급자 보고용 메일 초안을 써 줘.',
        '',
        '- 목적: ',
        '- 수신: ',
        '- 반드시 포함할 내용: ',
        '- 분량: 400자 내외, 정중하고 간결하게',
        '',
        '마지막에 제목 후보 3개를 덧붙여 줘.'
      ].join('\n')
    },
    {
      id: 'analyze',
      label: '자료 분석',
      title: '자료 분석',
      icon: 'chart',
      body: [
        '첨부한 자료를 분석해 줘.',
        '',
        '- 데이터 기준(기간·단위)을 먼저 확인해서 밝혀 줘',
        '- 핵심 수치와 변화율을 표로 정리',
        '- 눈에 띄는 이상치와 원인 추정',
        '- 결론 3줄',
        '',
        '원본 숫자는 그대로 인용하고, 표는 마크다운으로 작성해 줘.'
      ].join('\n')
    }
  ];

  var state = {
    token: '',
    cfg: Object.assign({}, DEFAULT_CFG),
    conn: 'idle',          // idle | checking | ok | error
    connMessage: '',
    repoInfo: null,
    outboxStats: null,     // { count, bytes } — 받은 결과물 용량 합계
    templates: [],         // 빠른 템플릿 (localStorage)
    tplDraft: null,        // 편집 중인 템플릿 목록
    files: [],             // 첨부 대기 파일
    lastSent: null,        // { path, copyText }
    loaded: { outbox: false, inbox: false, inboxFiles: false },
    counts: { outbox: null, inbox: null },
    preview: null          // { path, name, sha }
  };

  /* ---------------------------------------------------------------- utils */
  function $(id) { return document.getElementById(id); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var KST_FMT = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });

  function kstParts(d) {
    var o = {};
    KST_FMT.formatToParts(d || new Date()).forEach(function (p) {
      if (p.type !== 'literal') o[p.type] = p.value;
    });
    return o;
  }

  function stampKST(d) {
    var p = kstParts(d);
    return p.year + p.month + p.day + '_' + p.hour + p.minute + p.second;
  }

  function stampToKst(stamp) {
    if (!/^\d{8}_\d{6}$/.test(stamp || '')) return '';
    return stamp.slice(0, 4) + '-' + stamp.slice(4, 6) + '-' + stamp.slice(6, 8) +
      ' ' + stamp.slice(9, 11) + ':' + stamp.slice(11, 13) + ':' + stamp.slice(13, 15);
  }

  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var p = kstParts(d);
    return p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute;
  }

  function fmtSize(bytes) {
    if (typeof bytes !== 'number' || bytes < 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  /** GitHub 저장소 size 필드는 KB 단위입니다. */
  function fmtKb(kb) {
    if (typeof kb !== 'number' || !isFinite(kb) || kb < 0) return '—';
    return fmtSize(kb * 1024) || '0 B';
  }

  function fmtPct(p) {
    if (typeof p !== 'number' || !isFinite(p) || p <= 0) return '0%';
    if (p >= 10) return Math.round(p) + '%';
    return p.toFixed(1) + '%';
  }

  function ext(name) {
    var s = String(name || '');
    var i = s.lastIndexOf('.');
    return i > -1 ? s.slice(i + 1).toLowerCase() : '';
  }

  function fileType(name) {
    var e = ext(name);
    if (IMAGE_EXT.indexOf(e) > -1) return { label: e === 'svg' ? 'SVG' : 'IMG', cls: 't-img' };
    if (TYPE_MAP[e]) return { label: TYPE_MAP[e][0], cls: TYPE_MAP[e][1] };
    if (!e) return { label: 'FILE', cls: 't-file' };
    return { label: e.slice(0, 4).toUpperCase(), cls: 't-file' };
  }

  function badgeEl(name, extraClass) {
    var t = fileType(name);
    var b = document.createElement('span');
    b.className = 'ftype ' + t.cls + (extraClass ? ' ' + extraClass : '');
    b.textContent = t.label;
    return b;
  }

  function safeFileName(name) {
    var s = String(name || 'file').replace(/[\\/:*?"<>|]/g, '_').replace(/[\u0000-\u001f]/g, '');
    s = s.replace(/^\.+/, '').trim();
    if (!s) s = 'file';
    if (s.length > 90) {
      var e = ext(s);
      var base = s.slice(0, 90 - (e ? e.length + 1 : 0));
      s = e ? base + '.' + e : base;
    }
    return s;
  }

  function slug(name) {
    var s = String(name || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/[^\uAC00-\uD7A3a-zA-Z0-9 _-]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
    if (s.length > 40) s = s.slice(0, 40).replace(/_+$/, '');
    return s || '요청';
  }

  function encPath(path) {
    return String(path).split('/').map(encodeURIComponent).join('/');
  }

  function bytesToBase64(bytes) {
    var CHUNK = 0x8000;
    var out = '';
    for (var i = 0; i < bytes.length; i += CHUNK) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return btoa(out);
  }

  function repoBase() {
    return '/repos/' + encodeURIComponent(state.cfg.owner) + '/' + encodeURIComponent(state.cfg.repo);
  }

  function repoUrl() {
    return 'https://github.com/' + state.cfg.owner + '/' + state.cfg.repo;
  }

  function truncate(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  /* ---------------------------------------------------------------- storage */
  function loadStored() {
    try {
      var t = localStorage.getItem(LS_TOKEN);
      if (t) state.token = t;
      var c = localStorage.getItem(LS_CFG);
      if (c) {
        var parsed = JSON.parse(c);
        if (parsed && parsed.owner && parsed.repo) {
          state.cfg = { owner: String(parsed.owner), repo: String(parsed.repo) };
        }
      }
    } catch (e) { /* 저장소 접근 불가 시 기본값 사용 */ }
  }

  function saveToken(t) {
    state.token = t || '';
    try {
      if (state.token) localStorage.setItem(LS_TOKEN, state.token);
      else localStorage.removeItem(LS_TOKEN);
    } catch (e) { /* 무시 */ }
  }

  function saveCfg(cfg) {
    state.cfg = { owner: cfg.owner, repo: cfg.repo };
    try { localStorage.setItem(LS_CFG, JSON.stringify(state.cfg)); } catch (e) { /* 무시 */ }
  }

  /* ---------------------------------------------------------------- api */
  function ApiError(status, message, payload) {
    var err = new Error(message);
    err.name = 'ApiError';
    err.status = status;
    err.payload = payload || null;
    return err;
  }

  function messageFor(status, payload) {
    var msg = payload && payload.message ? String(payload.message) : '';
    if (status === 401) return '토큰이 유효하지 않습니다. 설정에서 토큰을 다시 확인해 주세요.';
    if (status === 403) {
      if (/rate limit/i.test(msg)) return 'GitHub 요청 한도를 넘었습니다. 잠시(최대 1시간) 후 다시 시도해 주세요.';
      return '권한이 없습니다. 토큰의 저장소 접근 범위와 Contents 권한(Read and write)을 확인해 주세요.';
    }
    if (status === 404) return '저장소나 파일을 찾을 수 없습니다. 저장소 이름과 토큰의 저장소 선택을 확인해 주세요.';
    if (status === 409 || status === 422) return '요청을 처리할 수 없습니다. 같은 이름의 파일이 있거나 형식이 맞지 않습니다.';
    if (status === 413) return '파일이 너무 큽니다. 20MB 이하로 나누어 보내 주세요.';
    if (status === 429) return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    if (status >= 500) return 'GitHub 서버가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.';
    return msg || ('요청이 실패했습니다 (HTTP ' + status + ').');
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = {
      'Accept': opts.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.headers) Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
    var res = await fetch(API + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body,
      cache: 'no-store'
    });
    if (!res.ok) {
      var payload = null;
      try { payload = await res.json(); } catch (e) { payload = null; }
      throw ApiError(res.status, messageFor(res.status, payload), payload);
    }
    return res;
  }

  async function putContent(path, bytes, message, sha) {
    var body = { message: message, content: bytesToBase64(bytes) };
    if (sha) body.sha = sha;
    var res = await api(repoBase() + '/contents/' + encPath(path), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return res.json();
  }

  /** 새 파일 업로드. 같은 경로가 이미 있으면 sha를 받아 덮어쓴다. */
  async function putNewFile(path, bytes, message) {
    try {
      return await putContent(path, bytes, message);
    } catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e;
      var sha = null;
      try {
        var r = await api(repoBase() + '/contents/' + encPath(path));
        var j = await r.json();
        if (j && j.sha) sha = j.sha;
      } catch (e2) { sha = null; }
      if (!sha) throw e;
      return putContent(path, bytes, message, sha);
    }
  }

  var COMMIT_DATE_CACHE_KEY = 'picklePc.commitDates.v1';

  function loadDateCache() {
    try {
      var raw = localStorage.getItem(COMMIT_DATE_CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function saveDateCache(cache) {
    try {
      var keys = Object.keys(cache);
      if (keys.length > 200) {
        var trimmed = {};
        keys.slice(keys.length - 150).forEach(function (k) { trimmed[k] = cache[k]; });
        cache = trimmed;
      }
      localStorage.setItem(COMMIT_DATE_CACHE_KEY, JSON.stringify(cache));
    } catch (e) {}
  }

  async function attachCommitDates(items) {
    var cache = loadDateCache();
    var dirty = false;
    var pending = [];
    items.forEach(function (it) {
      if (it.updated_at) return;
      var k = it.path + ':' + (it.sha || '');
      if (it.sha && cache[k]) {
        it.updated_at = cache[k];
      } else {
        pending.push(it);
      }
    });
    if (pending.length) {
      var BATCH = 6;
      for (var i = 0; i < pending.length; i += BATCH) {
        var slice = pending.slice(i, i + BATCH);
        await Promise.all(slice.map(async function (it) {
          try {
            var res = await api(repoBase() + '/commits?path=' + encodeURIComponent(it.path) + '&per_page=1');
            var commits = await res.json();
            var dt = commits && commits[0] && commits[0].commit && (commits[0].commit.committer && commits[0].commit.committer.date || commits[0].commit.author && commits[0].commit.author.date);
            if (dt) {
              it.updated_at = dt;
              if (it.sha) {
                cache[it.path + ':' + it.sha] = dt;
                dirty = true;
              }
            }
          } catch (e) {}
        }));
      }
      if (dirty) saveDateCache(cache);
    }
    return items;
  }

  function itemTimestamp(it) {
    if (it && it.updated_at) {
      var t = Date.parse(it.updated_at);
      if (!isNaN(t)) return t;
    }
    var m = /^(\d{4})(\d{2})(\d{2})(?:_(\d{2})(\d{2})(\d{2}))?/.exec((it && it.name) || '');
    if (m) {
      return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)) - 9 * 3600 * 1000;
    }
    return 0;
  }

  async function listDir(path) {
    try {
      var res = await api(repoBase() + '/contents/' + encPath(path));
      var data = await res.json();
      if (!Array.isArray(data)) return [];
      return data;
    } catch (e) {
      if (e.status === 404) return [];
      throw e;
    }
  }

  var WORKSPACE_README = [
    '# pickle-workspace (비공개)',
    '',
    'Pickle PC 화면(<https://sogic8-web.github.io/pickle-pc/>)이 쓰는 **비공개 작업 공간**입니다.',
    '프롬프트와 첨부 파일, 결과물이 모두 여기에만 저장됩니다.',
    '',
    '## 구조',
    '',
    '```',
    'inbox/                          PC 화면에서 보낸 요청',
    '  {YYYYMMDD_HHMMSS}_{제목}.md      요청 본문 + 첨부 링크',
    '  files/                          첨부 파일 원본',
    'outbox/                         피클이 올려 두는 결과물 (PC 화면에서 바로 내려받기)',
    '```',
    '',
    '- 모든 시각은 한국시간(KST) 기준입니다.',
    '- 이 저장소는 **비공개**여야 합니다. 공개로 바뀌면 PC 화면이 경고를 띄웁니다.',
    ''
  ].join('\n');

  /** 처음 연결할 때 inbox/ · outbox/ 폴더와 README를 준비한다 */
  async function ensureWorkspace() {
    var rootItems = null;
    try {
      var rootRes = await api(repoBase() + '/contents/');
      rootItems = await rootRes.json();
    } catch (e) {
      if (e.status === 404) rootItems = [];
      else return;
    }
    if (Array.isArray(rootItems) && rootItems.length === 0) {
      try {
        await putNewFile('README.md', new TextEncoder().encode(WORKSPACE_README), 'docs: workspace README (Pickle PC)');
      } catch (e3) { /* 권한이 없으면 조용히 넘어감 */ }
    }
    var dirs = ['inbox', 'outbox', 'inbox/files'];
    for (var i = 0; i < dirs.length; i++) {
      var dir = dirs[i];
      try {
        await api(repoBase() + '/contents/' + encPath(dir));
      } catch (e) {
        if (e.status !== 404) continue;
        try {
          await putNewFile(dir + '/.gitkeep', new Uint8Array(0), 'chore: create ' + dir + '/');
        } catch (e2) { /* 권한이 없으면 조용히 넘어감 */ }
      }
    }
  }

  /* ---------------------------------------------------------------- UI 기본 */
  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (kind === 'error' ? ' is-err' : kind === 'ok' ? ' is-ok' : '');
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3600);
  }

  function setPill(kind, text, title) {
    var el = $('statusPill');
    if (!el) return;
    el.className = 'pill pill-' + kind;
    el.textContent = text;
    el.title = title || text;
  }

  function repoLabel() {
    return (state.repoInfo && state.repoInfo.full_name) ? state.repoInfo.full_name : (state.cfg.owner + '/' + state.cfg.repo);
  }

  function refreshConnUI() {
    if (state.conn === 'ok') {
      setPill('ok', '연결됨', repoLabel() + (state.repoInfo && state.repoInfo.private === false ? ' · 공개 저장소!' : ' (비공개)'));
    } else if (state.conn === 'checking') {
      setPill('busy', '확인 중…', 'GitHub에 연결을 확인하는 중입니다');
    } else if (state.conn === 'error') {
      setPill('err', '연결 오류', state.connMessage || '연결에 실패했습니다');
    } else {
      setPill('idle', state.token ? '미확인' : '미연결', state.token ? '토큰은 저장됐지만 아직 확인하지 않았습니다' : '설정에서 GitHub 토큰을 연결해 주세요');
    }

    var banner = $('setupBanner');
    if (banner) {
      banner.hidden = (state.conn === 'ok');
      var bTitle = $('setupTitle');
      var bText = $('setupText');
      var bBtn = $('setupBtn');
      if (state.conn === 'error') {
        banner.className = 'alert alert-danger';
        if (bTitle) bTitle.textContent = 'GitHub에 연결하지 못했습니다.';
        if (bText) bText.textContent = state.connMessage || '설정에서 토큰과 저장소 이름을 확인해 주세요.';
        if (bBtn) bBtn.textContent = '설정 열기';
      } else {
        banner.className = 'alert alert-info';
        if (bTitle) bTitle.textContent = '먼저 GitHub 토큰을 연결해 주세요.';
        if (bText) bText.textContent = '토큰은 이 브라우저(localStorage)에만 저장되고, 어디로도 전송되지 않습니다.';
        if (bBtn) bBtn.textContent = '토큰 연결하기';
      }
    }

    var isPublic = state.conn === 'ok' && state.repoInfo && state.repoInfo.private === false;
    var privacy = $('privacyBanner');
    if (privacy) {
      privacy.hidden = !isPublic;
      if (isPublic) {
        var pl = $('privacyLink');
        if (pl) pl.href = repoUrl() + '/settings';
      }
    }

    /* 사이드바 워크스페이스 카드 */
    var dot = $('wsDot');
    var wsName = $('wsName');
    var wsRepo = $('wsRepo');
    var wsPrivacy = $('wsPrivacy');
    var wsCard = $('wsCard');
    if (dot) dot.className = 'ws-dot' + (state.conn === 'ok' ? ' ok' : state.conn === 'checking' ? ' busy' : state.conn === 'error' ? ' err' : '');
    if (wsName) {
      wsName.textContent = state.conn === 'ok' ? (state.cfg.repo || '워크스페이스')
        : state.conn === 'checking' ? '확인 중…'
          : state.conn === 'error' ? '연결 오류' : '연결 안 됨';
    }
    if (wsRepo) wsRepo.textContent = state.conn === 'ok' ? repoLabel() : (state.cfg.owner + '/' + state.cfg.repo);
    if (wsPrivacy) {
      wsPrivacy.textContent = isPublic ? '공개 저장소 — 주의' : '비공개 저장소 · 토큰은 브라우저에만';
    }
    if (wsCard) wsCard.classList.toggle('is-warn', !!isPublic);

    /* 설정 화면 연결 상태 */
    var cdot = $('connDot');
    var ctitle = $('connTitle');
    var crepo = $('connRepo');
    if (cdot) cdot.className = 'conn-dot' + (state.conn === 'ok' ? ' ok' : state.conn === 'checking' ? ' busy' : state.conn === 'error' ? ' err' : '');
    if (ctitle) {
      ctitle.textContent = state.conn === 'ok' ? '연결되었습니다'
        : state.conn === 'checking' ? '연결 확인 중…'
          : state.conn === 'error' ? '연결에 실패했습니다'
            : state.token ? '토큰이 저장되어 있습니다' : '연결되지 않았습니다';
    }
    if (crepo) crepo.textContent = repoLabel();
    var tokenState = $('tokenState');
    if (tokenState) {
      tokenState.textContent = state.token
        ? '토큰 저장됨 — 이 브라우저에만 보관, 외부 전송 없음'
        : '저장된 토큰 없음';
    }

    var footer = $('footerConn');
    if (footer) {
      footer.textContent = state.conn === 'ok' ? '연결: ' + repoLabel() : '';
    }

    var link = $('repoLink');
    var flink = $('footerRepoLink');
    if (link) { link.href = repoUrl(); link.textContent = repoUrl(); }
    if (flink) flink.href = repoUrl();

    renderStorage();
  }

  function showTab(name) {
    var panels = document.querySelectorAll('.panel');
    for (var i = 0; i < panels.length; i++) {
      panels[i].hidden = (panels[i].id !== 'tab-' + name);
    }
    var tabs = document.querySelectorAll('.tab');
    for (var j = 0; j < tabs.length; j++) {
      var active = tabs[j].getAttribute('data-tab') === name;
      tabs[j].classList.toggle('is-active', active);
      tabs[j].setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        var t = $('pageTitle');
        var s = $('pageSub');
        if (t && tabs[j].getAttribute('data-title')) t.textContent = tabs[j].getAttribute('data-title');
        if (s && tabs[j].getAttribute('data-sub')) s.textContent = tabs[j].getAttribute('data-sub');
      }
    }
    if (name === 'outbox' && !state.loaded.outbox) loadOutbox();
    if (name === 'inbox') {
      if (!state.loaded.inbox) loadInbox();
      if (!state.loaded.inboxFiles) loadInboxFiles();
    }
    if (name === 'settings') {
      var ti = $('tokenInput');
      if (ti) ti.value = state.token;
      var co = $('cfgOwner'), cr = $('cfgRepo');
      if (co) co.value = state.cfg.owner;
      if (cr) cr.value = state.cfg.repo;
      refreshConnUI();
    }
    var content = $('content');
    if (content) content.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------------------------------------------------------- 연결 */
  async function connect(silent) {
    if (!state.token) {
      state.conn = 'idle';
      refreshConnUI();
      if (!silent) {
        var cr0 = $('connResult');
        if (cr0) {
          cr0.className = 'conn-result err';
          cr0.textContent = '먼저 토큰을 입력하고 저장해 주세요.';
        }
      }
      return false;
    }
    state.conn = 'checking';
    refreshConnUI();
    try {
      var res = await api(repoBase());
      var info = await res.json();
      state.repoInfo = info;
      state.conn = 'ok';
      state.connMessage = '';
      refreshConnUI();
      var ok = $('connResult');
      if (ok) {
        ok.className = 'conn-result ok';
        var push = info && info.permissions ? info.permissions.push : true;
        ok.textContent = '연결되었습니다 · ' + (info.full_name || '') +
          (info.private ? ' (비공개 저장소)' : ' — 경고: 이 저장소는 공개 상태입니다!') +
          (push === false ? ' · 경고: 쓰기 권한이 없습니다(Contents: Read and write 확인).' : '');
      }
      if (!silent) toast('GitHub 연결 확인 완료', 'ok');
      ensureWorkspace();
      return true;
    } catch (e) {
      state.conn = 'error';
      state.connMessage = e.message || '연결 실패';
      refreshConnUI();
      var err = $('connResult');
      if (err) {
        err.className = 'conn-result err';
        err.textContent = '연결 실패: ' + state.connMessage;
      }
      if (!silent) toast(state.connMessage, 'error');
      return false;
    }
  }

  /* ---------------------------------------------------------------- 첨부 */
  function addFiles(fileList) {
    var incoming = Array.prototype.slice.call(fileList || []);
    var blocked = 0;
    var big = 0;
    var added = 0;
    incoming.forEach(function (f) {
      if (f.size > BLOCK_BYTES) { blocked++; return; }
      if (f.size > WARN_BYTES) big++;
      var dup = state.files.some(function (x) {
        return x.name === f.name && x.size === f.size && x.lastModified === f.lastModified;
      });
      if (!dup) { state.files.push(f); added++; }
    });
    renderFiles();
    if (blocked) toast(blocked + '개 파일이 너무 커서(95MB 초과) 제외했습니다.', 'error');
    else if (big) toast(big + '개 파일이 20MB를 넘습니다. 업로드가 느리거나 실패할 수 있습니다.', 'error');
    else if (added > 1) toast(added + '개 파일을 첨부했습니다.', 'ok');
    return added;
  }

  function renderFiles() {
    var ul = $('fileList');
    if (!ul) return;
    ul.innerHTML = '';
    ul.hidden = state.files.length === 0;

    var tag = $('fileCountTag');
    if (tag) {
      tag.hidden = state.files.length === 0;
      tag.textContent = String(state.files.length);
    }

    state.files.forEach(function (f, idx) {
      var li = document.createElement('li');
      li.appendChild(badgeEl(f.name));

      var name = document.createElement('span');
      name.className = 'fname';
      name.textContent = f.name;
      name.title = f.name;
      li.appendChild(name);

      var meta = document.createElement('span');
      meta.className = 'fmeta';
      meta.textContent = fmtSize(f.size) + (f.size > WARN_BYTES ? ' · 큼' : '') + ' · ' + (ext(f.name) || 'file').toUpperCase();
      li.appendChild(meta);

      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'fremove';
      rm.setAttribute('aria-label', f.name + ' 제거');
      rm.title = '제거';
      rm.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      rm.addEventListener('click', function () {
        state.files.splice(idx, 1);
        renderFiles();
      });
      li.appendChild(rm);

      ul.appendChild(li);
    });
  }

  function buildMarkdown(title, body, uploaded, stamp) {
    var now = new Date();
    var p = kstParts(now);
    var lines = [];
    lines.push('# ' + (title || 'PC 요청'));
    lines.push('');
    lines.push('- 보낸 시각: ' + p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute + ' (KST)');
    lines.push('- 보낸 곳: Pickle PC 웹 (pickle-pc)');
    lines.push('- 요청 파일: `inbox/' + stamp + '_' + slug(title) + '.md`');
    lines.push('');
    lines.push('## 요청 내용');
    lines.push('');
    lines.push(body && body.trim() ? body.trim() : '_(본문 없이 파일만 보냈습니다.)_');
    lines.push('');
    if (uploaded && uploaded.length) {
      lines.push('## 첨부 파일 (' + uploaded.length + '개)');
      lines.push('');
      uploaded.forEach(function (f) {
        lines.push('- [' + f.name + '](files/' + encodeURIComponent(f.original) + ') · ' + fmtSize(f.size) + ' · `' + f.path + '`');
      });
      lines.push('');
      var imgs = uploaded.filter(function (f) { return IMAGE_EXT.indexOf(ext(f.name)) > -1; });
      if (imgs.length) {
        lines.push('## 이미지 미리보기');
        lines.push('');
        imgs.forEach(function (f) {
          lines.push('![' + f.name + '](files/' + encodeURIComponent(f.original) + ')');
        });
        lines.push('');
      }
    }
    lines.push('---');
    lines.push('_이 파일은 Pickle PC 웹 화면에서 자동으로 만들어졌습니다. 결과물은 `outbox/`에 올려 주세요._');
    lines.push('');
    return lines.join('\n');
  }

  function setSendStatus(text, kind) {
    var status = $('sendStatus');
    if (!status) return;
    status.className = 'send-status' + (kind ? ' is-' + kind : '');
    status.innerHTML = '';
    if (kind === 'work') {
      var sp = document.createElement('span');
      sp.className = 'spinner';
      status.appendChild(sp);
    }
    status.appendChild(document.createTextNode(text));
  }

  async function sendPrompt() {
    var bodyEl = $('promptBody');
    var titleEl = $('promptTitle');
    var body = bodyEl ? bodyEl.value : '';
    var title = titleEl ? titleEl.value.trim() : '';

    if (!state.token) {
      showTab('settings');
      toast('먼저 GitHub 토큰을 연결해 주세요.', 'error');
      return;
    }
    if (!body.trim() && state.files.length === 0) {
      toast('프롬프트나 파일을 하나 이상 넣어 주세요.', 'error');
      bodyEl && bodyEl.focus();
      return;
    }
    if (state.conn !== 'ok') {
      var okConn = await connect(true);
      if (!okConn) {
        toast('GitHub 연결을 확인하지 못했습니다. 설정을 확인해 주세요.', 'error');
        return;
      }
    }
    if (state.repoInfo && state.repoInfo.private === false) {
      var goOn = window.confirm('연결된 저장소(' + state.cfg.owner + '/' + state.cfg.repo + ')가 공개 상태입니다.\n' +
        '지금 보내는 프롬프트와 파일을 누구나 볼 수 있습니다.\n\n그래도 보낼까요?');
      if (!goOn) return;
    }

    var btn = $('btnSend');
    var label = btn.querySelector('.btn-label');
    btn.disabled = true;
    btn.classList.add('is-busy');
    label.textContent = '보내는 중…';
    setSendStatus('업로드 준비 중…', 'work');

    var stamp = stampKST();
    if (!title) {
      var firstLine = (body.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0] || '');
      title = firstLine ? firstLine.slice(0, 40) : (state.files[0] ? state.files[0].name : 'PC 요청');
    }
    var mdPath = 'inbox/' + stamp + '_' + slug(title) + '.md';
    var uploaded = [];
    var total = state.files.length;

    try {
      for (var i = 0; i < total; i++) {
        var f = state.files[i];
        setSendStatus('파일 업로드 중… (' + (i + 1) + '/' + total + ') ' + truncate(f.name, 40), 'work');
        var path = 'inbox/files/' + stamp + '_' + safeFileName(f.name);
        var bytes = new Uint8Array(await f.arrayBuffer());
        await putNewFile(path, bytes, 'add: ' + f.name + ' (Pickle PC)');
        uploaded.push({ path: path, name: f.name, original: safeFileName(f.name), size: f.size });
      }

      setSendStatus('요청 파일 작성 중…', 'work');
      var md = buildMarkdown(title, body, uploaded, stamp);
      await putNewFile(mdPath, new TextEncoder().encode(md), 'add: ' + title + ' (Pickle PC)');

      state.lastSent = { path: mdPath, copyText: 'PC 입력함 확인해 줘 — ' + mdPath };
      showResult(mdPath, uploaded.length);

      bodyEl.value = '';
      if (titleEl) titleEl.value = '';
      state.files = [];
      renderFiles();
      updateCounter();
      setSendStatus('완료 — inbox/' + stamp + ' 로 저장했습니다.', 'ok');
      toast('보냈습니다', 'ok');
      state.loaded.inbox = false;
      state.loaded.inboxFiles = false;
      state.counts.inbox = null;
      renderCounts();
    } catch (e) {
      setSendStatus(e.message || '업로드에 실패했습니다.', 'err');
      toast(e.message || '업로드에 실패했습니다.', 'error');
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-busy');
      label.textContent = '보내기';
    }
  }

  function showResult(mdPath, fileCount) {
    var card = $('resultCard');
    if (!card) return;
    card.hidden = false;
    $('resultPath').textContent = mdPath + (fileCount ? ' · 첨부 ' + fileCount + '개' : '');
    $('copyText').textContent = state.lastSent.copyText;
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function copyLastSent() {
    if (!state.lastSent) return;
    var text = state.lastSent.copyText;
    var btn = $('btnCopy');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      btn.textContent = '복사됨 ✓';
      toast('복사했습니다. 피클 앱에 붙여넣어 주세요.', 'ok');
      setTimeout(function () { btn.textContent = '한 줄 복사'; }, 2200);
    } catch (e) {
      toast('복사에 실패했습니다. 아래 문구를 직접 선택해 복사해 주세요.', 'error');
    }
  }

  /* ---------------------------------------------------------------- 목록 */
  var LS_ICONS = {
    tray: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13.5h4l1.4 2.6h5.2L16 13.5h4"/><path d="M6.4 4.5h11.2l2.4 9v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 3.5 10.8 14.2"/><path d="M21.5 3.5 15 21l-4.2-6.8L4 10z"/></svg>',
    clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.2 11.6 20a4.6 4.6 0 0 1-6.5-6.5l8.9-8.9a3.1 3.1 0 0 1 4.4 4.4l-8.9 8.9a1.6 1.6 0 0 1-2.3-2.3l8.2-8.2"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="12" r="4"/><path d="M12 12h9"/><path d="M17.5 12v3.5"/><path d="M20.5 12v2.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.2 2.8 20h18.4z"/><path d="M12 10v4.2"/><path d="M12 17.4h.01"/></svg>'
  };

  function emptyState(ul, opts, kind) {
    if (!ul) return;
    ul.innerHTML = '';
    var o = typeof opts === 'string' ? { title: opts } : (opts || {});
    var k = kind || o.kind || 'empty';
    var li = document.createElement('li');
    li.className = 'list-state ' + k;

    if (k === 'loading') {
      li.textContent = o.title || '불러오는 중…';
      ul.appendChild(li);
      return;
    }

    var iconName = o.icon || (k === 'error' ? 'alert' : 'tray');
    li.innerHTML =
      '<span class="ls-icon">' + (LS_ICONS[iconName] || LS_ICONS.tray) + '</span>' +
      '<span class="ls-title">' + esc(o.title || '') + '</span>' +
      (o.desc ? '<span class="ls-desc">' + esc(o.desc) + '</span>' : '') +
      (o.actionLabel ? '<span class="ls-action"><button type="button" class="btn btn-secondary btn-sm">' + esc(o.actionLabel) + '</button></span>' : '');

    if (o.actionLabel && o.onAction) {
      var b = li.querySelector('.ls-action button');
      if (b) b.addEventListener('click', o.onAction);
    }
    ul.appendChild(li);
  }

  function metaLine(parts) {
    var wrap = document.createElement('div');
    wrap.className = 'item-meta';
    parts.forEach(function (p, i) {
      if (!p || !p.text) return;
      if (i > 0) {
        var d = document.createElement('span');
        d.className = 'dot';
        wrap.appendChild(d);
      }
      var s = document.createElement('span');
      if (p.cls) s.className = p.cls;
      s.textContent = p.text;
      if (p.title) s.title = p.title;
      wrap.appendChild(s);
    });
    return wrap;
  }

  function itemRow(opts) {
    var li = document.createElement('li');
    li.className = 'item';

    li.appendChild(badgeEl(opts.name, 'lg'));

    var main = document.createElement('div');
    main.className = 'item-main';
    var nm = document.createElement('div');
    nm.className = 'item-name';
    nm.textContent = opts.displayName || opts.name;
    nm.title = opts.name;
    main.appendChild(nm);
    main.appendChild(metaLine(opts.meta || []));

    var actions = document.createElement('div');
    actions.className = 'item-actions';
    (opts.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm ' + (a.variant || 'btn-ghost');
      b.textContent = a.label;
      b.addEventListener('click', a.onClick);
      actions.appendChild(b);
    });

    li.appendChild(main);
    li.appendChild(actions);
    return li;
  }

  /** 목록을 불러오기 전에 연결 상태를 확인한다 */
  async function readyForList(ul, emptyOpts) {
    if (!state.token) { emptyState(ul, emptyOpts); return false; }
    if (state.conn !== 'ok') {
      var ok = await connect(true);
      if (!ok) {
        emptyState(ul, {
          kind: 'error',
          icon: 'alert',
          title: 'GitHub에 연결하지 못했습니다',
          desc: state.connMessage || '설정 탭에서 토큰과 저장소 이름을 확인해 주세요.',
          actionLabel: '설정으로 이동',
          onAction: function () { showTab('settings'); }
        }, 'error');
        return false;
      }
    }
    return true;
  }

  function renderCounts() {
    var o = $('outboxCount');
    var i = $('inboxCount');
    if (o) {
      o.hidden = state.counts.outbox === null;
      if (state.counts.outbox !== null) o.textContent = String(state.counts.outbox);
    }
    if (i) {
      i.hidden = state.counts.inbox === null;
      if (state.counts.inbox !== null) i.textContent = String(state.counts.inbox);
    }
  }

  async function loadOutbox() {
    var ul = $('outboxList');
    if (!ul) return;
    if (!(await readyForList(ul, {
      icon: 'key',
      title: 'GitHub 토큰을 연결하면 결과물이 보입니다',
      desc: '설정 탭에서 토큰을 붙여넣으면 피클이 outbox/에 올린 파일이 여기에 나타납니다.',
      actionLabel: '토큰 연결하기',
      onAction: function () { showTab('settings'); }
    }))) return;
    emptyState(ul, { title: '불러오는 중…' }, 'loading');
    try {
      var res = await Promise.all([listDir('outbox'), refreshRepoSize()]);
      var items = res[0].filter(function (it) { return it.type === 'file' && it.name !== '.gitkeep'; });
      await attachCommitDates(items);
      items.sort(function (a, b) {
        var diff = itemTimestamp(b) - itemTimestamp(a);
        if (diff !== 0) return diff;
        return String(b.name).localeCompare(String(a.name));
      });
      state.counts.outbox = items.length;
      state.outboxStats = {
        count: items.length,
        bytes: items.reduce(function (s, it) { return s + (typeof it.size === 'number' ? it.size : 0); }, 0)
      };
      renderCounts();
      renderStorage();
      if (!items.length) {
        emptyState(ul, {
          icon: 'tray',
          title: '아직 받은 결과물이 없습니다',
          desc: '피클이 outbox/에 파일을 올리면 이곳에 표시됩니다. 요청을 보낸 뒤 새로고침해 확인해 보세요.',
          actionLabel: '새로고침',
          onAction: function () { loadOutbox(); }
        });
      } else {
        ul.innerHTML = '';
        items.forEach(function (it) { ul.appendChild(outboxRow(it)); });
      }
      state.loaded.outbox = true;
    } catch (e) {
      state.counts.outbox = null;
      renderCounts();
      emptyState(ul, {
        icon: 'alert',
        title: '목록을 불러오지 못했습니다',
        desc: e.message || '잠시 후 다시 시도해 주세요.',
        actionLabel: '다시 시도',
        onAction: function () { loadOutbox(); }
      }, 'error');
    }
  }

  function outboxRow(it) {
    var actions = [];
    if (isPreviewable(it.name)) {
      actions.push({
        label: '미리보기',
        onClick: function () { previewFile(it.path, it.name); }
      });
    }
    actions.push({
      label: '다운로드',
      variant: 'btn-secondary',
      onClick: function () { downloadFile(it.path, it.name); }
    });
    actions.push({
      label: '삭제',
      variant: 'btn-danger-ghost',
      onClick: function () { deleteFile(it.path, it.name, function () { loadOutbox(); }); }
    });
    return itemRow({
      name: it.name,
      displayName: prettyName(it.name),
      meta: [
        { text: fmtSize(it.size) },
        { text: fmtDate(it.updated_at || it.created_at) },
        { text: 'outbox/' + it.name, cls: 'path', title: 'outbox/' + it.name }
      ],
      actions: actions
    });
  }

  function prettyName(name) {
    var m = /^(\d{8}_\d{6})_(.+)$/.exec(name || '');
    if (m) return m[2].replace(/_/g, ' ');
    return name;
  }

  function isPreviewable(name) {
    var e = ext(name);
    return IMAGE_EXT.indexOf(e) > -1 || e === 'pdf' || e === 'docx' || e === 'hwpx' || TEXT_EXT.indexOf(e) > -1;
  }

  async function loadInbox() {
    var ul = $('inboxList');
    if (!ul) return;
    if (!(await readyForList(ul, {
      icon: 'key',
      title: 'GitHub 토큰을 연결하면 보낸 요청이 보입니다',
      desc: '설정 탭에서 토큰을 붙여넣으면 지난 요청 기록이 여기에 나타납니다.',
      actionLabel: '토큰 연결하기',
      onAction: function () { showTab('settings'); }
    }))) return;
    emptyState(ul, { title: '불러오는 중…' }, 'loading');
    try {
      var items = await listDir('inbox');
      items = items.filter(function (it) { return it.type === 'file' && /\.md$/i.test(it.name); })
        .sort(function (a, b) { return String(b.name).localeCompare(String(a.name)); });
      state.counts.inbox = items.length;
      renderCounts();
      if (!items.length) {
        emptyState(ul, {
          icon: 'send',
          title: '아직 보낸 요청이 없습니다',
          desc: '보내기 탭에서 첫 요청을 남겨 보세요. 보낸 내용은 여기에 기록됩니다.',
          actionLabel: '보내기',
          onAction: function () { showTab('compose'); }
        });
      } else {
        ul.innerHTML = '';
        items.forEach(function (it) {
          var m = /^(\d{8}_\d{6})_(.*)\.md$/i.exec(it.name);
          ul.appendChild(itemRow({
            name: it.name,
            displayName: prettyName(it.name.replace(/\.md$/i, '')),
            meta: [
              { text: stampToKst(m ? m[1] : '') || fmtDate(it.updated_at) },
              { text: fmtSize(it.size) },
              { text: 'inbox/' + it.name, cls: 'path' }
            ],
            actions: [
              { label: '내용 보기', onClick: function () { previewFile(it.path, it.name); } },
              { label: '삭제', variant: 'btn-danger-ghost', onClick: function () { deleteFile(it.path, it.name, function () { loadInbox(); }); } }
            ]
          }));
        });
      }
      state.loaded.inbox = true;
    } catch (e) {
      state.counts.inbox = null;
      renderCounts();
      emptyState(ul, {
        icon: 'alert',
        title: '목록을 불러오지 못했습니다',
        desc: e.message || '잠시 후 다시 시도해 주세요.',
        actionLabel: '다시 시도',
        onAction: function () { loadInbox(); }
      }, 'error');
    }
  }

  async function loadInboxFiles() {
    var ul = $('inboxFilesList');
    if (!ul) return;
    if (!(await readyForList(ul, {
      icon: 'key',
      title: '토큰을 연결하면 첨부 파일 목록이 보입니다',
      desc: '요청에 첨부한 원본 파일이 여기에 보관됩니다.',
      actionLabel: '토큰 연결하기',
      onAction: function () { showTab('settings'); }
    }))) return;
    emptyState(ul, { title: '불러오는 중…' }, 'loading');
    try {
      var items = await listDir('inbox/files');
      items = items.filter(function (it) { return it.type === 'file' && it.name !== '.gitkeep'; })
        .sort(function (a, b) { return String(b.name).localeCompare(String(a.name)); });
      if (!items.length) {
        emptyState(ul, {
          icon: 'clip',
          title: '아직 첨부한 파일이 없습니다',
          desc: '요청을 보낼 때 파일을 함께 첨부하면 원본이 inbox/files/ 에 보관됩니다.'
        });
      } else {
        ul.innerHTML = '';
        items.forEach(function (it) {
          var actions = [];
          if (isPreviewable(it.name)) {
            actions.push({ label: '미리보기', onClick: function () { previewFile(it.path, it.name); } });
          }
          actions.push({ label: '다운로드', variant: 'btn-secondary', onClick: function () { downloadFile(it.path, it.name); } });
          actions.push({ label: '삭제', variant: 'btn-danger-ghost', onClick: function () { deleteFile(it.path, it.name, function () { loadInboxFiles(); }); } });
          ul.appendChild(itemRow({
            name: it.name,
            displayName: stripStamp(it.name),
            meta: [
              { text: fmtSize(it.size) },
              { text: fmtDate(it.updated_at) },
              { text: 'inbox/files/', cls: 'path' }
            ],
            actions: actions
          }));
        });
      }
      state.loaded.inboxFiles = true;
    } catch (e) {
      emptyState(ul, {
        icon: 'alert',
        title: '목록을 불러오지 못했습니다',
        desc: e.message || '잠시 후 다시 시도해 주세요.',
        actionLabel: '다시 시도',
        onAction: function () { loadInboxFiles(); }
      }, 'error');
    }
  }

  function stripStamp(name) {
    var m = /^(\d{8}_\d{6})_(.+)$/.exec(name || '');
    return m ? m[2] : name;
  }

  /* ---------------------------------------------------------------- 파일 동작 */
  function friendlyDownloadName(name) {
    return stripStamp(name);
  }

  async function fetchRaw(path) {
    return api(repoBase() + '/contents/' + encPath(path), { raw: true });
  }

  async function downloadFile(path, name) {
    try {
      toast('내려받는 중…');
      var res = await fetchRaw(path);
      var blob = await res.blob();
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = friendlyDownloadName(name) || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      toast('다운로드했습니다.', 'ok');
    } catch (e) {
      toast(e.message || '다운로드에 실패했습니다.', 'error');
    }
  }

  async function deleteFile(path, name, after) {
    if (!window.confirm('“' + name + '”을(를) 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    try {
      var res = await api(repoBase() + '/contents/' + encPath(path));
      var data = await res.json();
      if (!data || !data.sha) throw new Error('파일 정보를 확인하지 못했습니다.');
      await api(repoBase() + '/contents/' + encPath(path), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'delete: ' + name + ' (Pickle PC)', sha: data.sha })
      });
      toast('삭제했습니다.', 'ok');
      if (typeof after === 'function') after();
    } catch (e) {
      toast(e.message || '삭제에 실패했습니다.', 'error');
    }
  }

  function closePreview() {
    var m = $('previewModal');
    if (!m) return;
    if (previewToken) {
      previewToken.cancelled = true;
      if (previewToken.io) { try { previewToken.io.disconnect(); } catch (e) { /* 무시 */ } }
      previewToken = null;
    }
    m.hidden = true;
    var b = $('previewBody');
    if (b) b.innerHTML = '';
    state.preview = null;
    document.body.style.overflow = '';
  }

  /* ============================================================ 문서 미리보기
   * PDF · 워드(docx) · 아래한글(hwpx)은 브라우저가 직접 열지 못하므로,
   * 해당 형식을 처음 열 때만 변환 도구를 내려받아(지연 로딩) 화면에 그립니다.
   * 사내망에서 CDN이 막히는 경우를 대비해 저장소에 함께 둔 사본을 먼저 쓰고,
   * 그 사본을 못 쓰는 경우에만 CDN으로 넘어갑니다.
   */
  var DOC_LIBS = {
    pdfjs: ['assets/vendor/pdf.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'],
    mammoth: ['assets/vendor/mammoth.browser.min.js', 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js'],
    jszip: ['assets/vendor/jszip.min.js', 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js']
  };
  var docLibQueue = {};
  var previewToken = null;

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(src); };
      s.onerror = function () {
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('script:' + src));
      };
      document.head.appendChild(s);
    });
  }

  /** 라이브러리를 처음 쓰는 순간에만 불러오고, 실제로 성공한 주소를 돌려줍니다. */
  function loadDocLib(name) {
    if (!docLibQueue[name]) {
      var urls = DOC_LIBS[name];
      docLibQueue[name] = loadScriptOnce(urls[0]).catch(function () { return loadScriptOnce(urls[1]); });
    }
    return docLibQueue[name];
  }

  function showBusy(host, msg) {
    host.innerHTML = '<p class="muted small" style="margin:0">' + esc(msg) + '</p>';
  }

  function showNotice(host, title, desc) {
    host.innerHTML = '<div class="doc-empty"><strong>' + esc(title) + '</strong>' +
      (desc ? '<span>' + esc(desc) + '</span>' : '') + '</div>';
  }

  async function previewFile(path, name) {
    var modal = $('previewModal');
    var bodyEl = $('previewBody');
    if (!modal || !bodyEl) return;
    if (previewToken) previewToken.cancelled = true;
    var token = { cancelled: false, io: null };
    previewToken = token;
    state.preview = { path: path, name: name };
    $('previewTitle').textContent = name;
    var badge = $('previewBadge');
    if (badge) {
      var t = fileType(name);
      badge.className = 'ftype lg ' + t.cls;
      badge.textContent = t.label;
    }
    showBusy(bodyEl, '불러오는 중…');
    bodyEl.scrollTop = 0;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    var e = ext(name);
    try {
      var res = await fetchRaw(path);
      if (token.cancelled) return;
      if (IMAGE_EXT.indexOf(e) > -1) {
        var blob = await res.blob();
        var url = URL.createObjectURL(blob);
        var img = document.createElement('img');
        img.src = url;
        img.alt = name;
        img.addEventListener('load', function () { URL.revokeObjectURL(url); });
        bodyEl.innerHTML = '';
        bodyEl.appendChild(img);
      } else if (e === 'pdf' || e === 'docx' || e === 'hwpx') {
        showBusy(bodyEl, e === 'pdf' ? 'PDF 문서를 표시하는 중…' : '문서를 변환하는 중…');
        var buf = await res.arrayBuffer();
        if (token.cancelled) return;
        await renderDocument(name, buf, bodyEl, token);
      } else if (TEXT_EXT.indexOf(e) > -1 || !e) {
        var text = await res.text();
        if (token.cancelled) return;
        var truncated = text.length > TEXT_PREVIEW_LIMIT;
        if (truncated) text = text.slice(0, TEXT_PREVIEW_LIMIT);
        bodyEl.innerHTML = '';
        if (e === 'md' || e === 'markdown') {
          var md = document.createElement('div');
          md.className = 'md';
          md.innerHTML = renderMarkdown(text);
          bodyEl.appendChild(md);
        } else {
          var pre = document.createElement('pre');
          pre.textContent = text;
          bodyEl.appendChild(pre);
        }
        if (truncated) {
          var note = document.createElement('p');
          note.className = 'muted small';
          note.style.marginTop = '10px';
          note.textContent = '내용이 길어 앞부분만 표시했습니다. 전체는 다운로드해 확인해 주세요.';
          bodyEl.appendChild(note);
        }
      } else {
        showNotice(bodyEl, '이 형식은 브라우저 미리보기를 지원하지 않습니다.',
          '상단 다운로드 버튼으로 내려받아 확인해 주세요.');
      }
    } catch (err) {
      if (token.cancelled) return;
      bodyEl.innerHTML = '';
      var p = document.createElement('p');
      p.className = 'small';
      p.style.color = 'var(--danger)';
      p.textContent = err.message || '미리보기를 불러오지 못했습니다.';
      bodyEl.appendChild(p);
    }
  }

  function renderDocument(name, bytes, host, token) {
    var e = ext(name);
    if (e === 'pdf') return renderPdfPreview(bytes, host, token);
    if (e === 'docx') return renderDocxPreview(bytes, host, token);
    if (e === 'hwpx') return renderHwpxPreview(bytes, host, token);
    showNotice(host, '이 형식은 브라우저 미리보기를 지원하지 않습니다.',
      '상단 다운로드 버튼으로 내려받아 확인해 주세요.');
    return Promise.resolve();
  }

  /* ---------------------------------------------------------------- PDF ---
   * 모든 쪽을 캔버스로 그려 위아래로 넘겨 보게 합니다.
   * 아래쪽 페이지는 화면에 가까워질 때 그려서, 긴 문서도 금방 열립니다.
   */
  async function renderPdfPreview(bytes, host, token) {
    var src;
    try {
      src = await loadDocLib('pdfjs');
    } catch (e) {
      throw new Error('PDF 표시 도구를 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
    }
    if (token.cancelled) return;
    var lib = window.pdfjsLib;
    if (!lib) throw new Error('PDF 표시 도구를 준비하지 못했습니다.');
    lib.GlobalWorkerOptions.workerSrc = src.replace(/pdf(\.min)?\.js$/, function (m, min) {
      return 'pdf.worker' + (min || '') + '.js';
    });

    var pdf = await lib.getDocument({ data: new Uint8Array(bytes) }).promise;
    if (token.cancelled) return;

    host.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'pdf-preview-wrap';
    var bar = document.createElement('div');
    bar.className = 'pdf-preview-bar';
    var countEl = document.createElement('span');
    countEl.className = 'pdf-count';
    countEl.innerHTML = '총 <strong>' + pdf.numPages + '</strong>쪽';
    var stateEl = document.createElement('span');
    stateEl.className = 'pdf-count-state';
    stateEl.textContent = '표시 중…';
    bar.appendChild(countEl);
    bar.appendChild(stateEl);
    var pagesEl = document.createElement('div');
    pagesEl.className = 'pdf-pages';
    wrap.appendChild(bar);
    wrap.appendChild(pagesEl);
    host.appendChild(wrap);

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var queue = [];
    var running = false;
    var done = 0;

    function bump() {
      done++;
      stateEl.textContent = done >= pdf.numPages ? '전체 표시' : done + ' / ' + pdf.numPages + '쪽';
    }

    async function draw(card, n) {
      var page = await pdf.getPage(n);
      if (token.cancelled) return;
      var base = page.getViewport({ scale: 1 });
      var w = pagesEl.clientWidth || 320;
      var vp = page.getViewport({ scale: (w / base.width) * dpr });
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      if (token.cancelled) return;
      card.innerHTML = '';
      card.appendChild(canvas);
      card.classList.remove('is-pending');
      if (page.cleanup) page.cleanup();
      bump();
    }

    async function pump() {
      if (running) return;
      running = true;
      while (queue.length) {
        if (token.cancelled) { running = false; return; }
        var item = queue.shift();
        try {
          await draw(item.card, item.n);
        } catch (err) {
          item.card.innerHTML = '<div class="pdf-page-error">' + esc(item.n + '쪽을 표시하지 못했습니다.') + '</div>';
          bump();
        }
      }
      running = false;
    }

    function enqueue(card, n) {
      if (card.dataset.queued) return;
      card.dataset.queued = '1';
      queue.push({ card: card, n: n });
      pump();
    }

    var cards = [];
    for (var n = 1; n <= pdf.numPages; n++) {
      var card = document.createElement('div');
      card.className = 'pdf-page-card is-pending';
      card.setAttribute('aria-label', n + '쪽');
      var ph = document.createElement('div');
      ph.className = 'pdf-page-ph';
      ph.textContent = n + '쪽';
      card.appendChild(ph);
      pagesEl.appendChild(card);
      cards.push(card);
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          io.unobserve(en.target);
          enqueue(en.target, cards.indexOf(en.target) + 1);
        });
      }, { root: host, rootMargin: '900px 0px' });
      cards.forEach(function (c) { io.observe(c); });
      token.io = io;
    } else {
      cards.forEach(function (c, i) { enqueue(c, i + 1); });
    }
  }

  function stripUnsafe(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = html || '';
    var drop = tpl.content.querySelectorAll('script,style,iframe,frame,frameset,object,embed,link,meta,form,input,textarea,select,button');
    Array.prototype.forEach.call(drop, function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        var an = a ? a.name.toLowerCase() : '';
        if (!an) return;
        if (an === 'style' || an.indexOf('on') === 0) { el.removeAttribute(a ? a.name : ''); return; }
        if ((an === 'href' || an === 'src' || an === 'xlink:href') && /^\s*(javascript|vbscript|data:text\/html)/i.test(a.value || '')) {
          el.removeAttribute(a ? a.name : '');
        }
      });
    });
    return tpl.content;
  }

  function tidyDoc(root) {
    Array.prototype.forEach.call(root.querySelectorAll('table'), function (t) {
      var p = t.parentNode;
      if (p && p.classList && p.classList.contains('doc-table-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'doc-table-wrap';
      if (p) { p.insertBefore(wrap, t); }
      wrap.appendChild(t);
    });
    Array.prototype.forEach.call(root.querySelectorAll('table'), function (t) {
      var firstRow = t.rows && t.rows[0];
      if (firstRow && firstRow.cells.length >= 4) {
        var w = t.closest('.doc-table-wrap');
        if (w) w.classList.add('is-wide');
      }
    });
  }

  /* --------------------------------------------------------------- 워드 --- */
  async function renderDocxPreview(bytes, host, token) {
    try {
      await loadDocLib('mammoth');
    } catch (e) {
      throw new Error('워드 문서 표시 도구를 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
    }
    if (token.cancelled) return;
    var mammoth = window.mammoth;
    if (!mammoth) throw new Error('워드 문서 표시 도구를 준비하지 못했습니다.');

    var result = await mammoth.convertToHtml({ arrayBuffer: bytes }, {
      styleMap: [
        "p[style-name='Title'] => h1.doc-title:fresh",
        "p[style-name='제목'] => h1.doc-title:fresh",
        "p[style-name='Subtitle'] => p.doc-subtitle:fresh",
        "p[style-name='부제목'] => p.doc-subtitle:fresh",
        "p[style-name='heading 1'] => h1:fresh",
        "p[style-name='heading 2'] => h2:fresh",
        "p[style-name='heading 3'] => h3:fresh"
      ]
    });
    if (token.cancelled) return;
    var fragment = stripUnsafe(result && result.value);
    if (!fragment || !fragment.textContent.trim() && !fragment.querySelector('table,img')) {
      showNotice(host, '문서에서 표시할 내용을 찾지 못했습니다.',
        '문서가 비어 있거나 암호가 걸려 있을 수 있습니다. 다운로드해 확인해 주세요.');
      return;
    }
    var doc = document.createElement('div');
    doc.className = 'doc-preview doc-docx';
    doc.appendChild(fragment);
    tidyDoc(doc);
    host.innerHTML = '';
    host.appendChild(doc);
  }

  /* ------------------------------------------------------------ 아래한글 --- */
  function xname(el) {
    return String((el && (el.localName || el.nodeName)) || '').replace(/^.*:/, '').toLowerCase();
  }

  /** XML은 속성 이름의 대소문자를 구분하므로 여러 표기를 함께 시도합니다. */
  function xattr(el, name) {
    if (!el) return null;
    var tries = [name, name.toLowerCase()];
    for (var i = 0; i < tries.length; i++) {
      var v = el.getAttribute(tries[i]);
      if (v !== null && v !== undefined) return v;
    }
    return null;
  }

  function xkids(el, name) {
    var out = [];
    if (!el || !el.children) return out;
    for (var i = 0; i < el.children.length; i++) {
      if (!name || xname(el.children[i]) === name) out.push(el.children[i]);
    }
    return out;
  }

  /** header.xml에서 글자 크기·색·굵기, 셀 음영, 문단 정렬을 읽어 옵니다. */
  function parseHwpxStyles(xml) {
    var styles = { char: {}, fill: {}, para: {}, border: {} };
    if (!xml) return styles;
    var doc;
    try { doc = new DOMParser().parseFromString(xml, 'application/xml'); } catch (e) { return styles; }
    var root = doc && doc.documentElement;
    if (!root) return styles;
    var all = root.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var id = el.getAttribute('id');
      if (id === null) continue;
      var nm = xname(el);
      if (nm === 'charpr') {
        var h = parseFloat(el.getAttribute('height') || '0');
        var u = xkids(el, 'underline')[0];
        var color = String(el.getAttribute('textcolor') || el.getAttribute('textColor') || '').toLowerCase();
        styles.char[id] = {
          size: h > 0 ? Math.round(h / 10) / 10 : 0,
          color: (color && color !== 'none') ? color : '',
          bold: xkids(el, 'bold').length > 0,
          italic: xkids(el, 'italic').length > 0,
          underline: !!u && String(u.getAttribute('type') || 'NONE').toUpperCase() !== 'NONE'
        };
      } else if (nm === 'borderfill') {
        var brush = xkids(el, 'fillbrush')[0];
        var win = brush && xkids(brush, 'winbrush')[0];
        var face = String((win && win.getAttribute('facecolor')) || (win && win.getAttribute('faceColor')) || '').toLowerCase();
        styles.fill[id] = (face && face !== 'none' && face !== 'transparent') ? face : '';
        var left = xkids(el, 'leftborder')[0];
        styles.border[id] = left ? String(left.getAttribute('color') || '') : '';
      } else if (nm === 'parapr') {
        var al = xkids(el, 'align')[0];
        var hor = String((al && al.getAttribute('horizontal')) || '').toUpperCase();
        styles.para[id] = hor === 'CENTER' ? 'center' : hor === 'RIGHT' ? 'right' : hor === 'JUSTIFY' ? 'justify' : '';
      }
    }
    return styles;
  }

  function hwpxSpan(styles, ref) {
    var st = styles.char && styles.char[ref];
    if (!st) return null;
    var css = [];
    if (st.size && Math.abs(st.size - 10) > 0.2) css.push('font-size:' + st.size + 'pt');
    if (st.color && st.color !== '#000000') css.push('color:' + st.color);
    if (st.bold) css.push('font-weight:700');
    if (st.italic) css.push('font-style:italic');
    if (st.underline) css.push('text-decoration:underline');
    if (!css.length) return null;
    var span = document.createElement('span');
    span.setAttribute('style', css.join(';'));
    return span;
  }

  function pushText(text, out) {
    var parts = String(text == null ? '' : text).split(/\r?\n/);
    parts.forEach(function (part, i) {
      if (i > 0) out.push(document.createElement('br'));
      if (part) out.push(document.createTextNode(part));
    });
  }

  /** hp:t 안에는 텍스트 외에 줄바꿈·탭 같은 자식 요소가 섞여 있습니다. */
  function pushInline(node, out) {
    var kids = node.childNodes || [];
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (n.nodeType === 3) {
        pushText(n.nodeValue, out);
      } else if (n.nodeType === 1) {
        var nm = xname(n);
        if (nm === 'linebreak') out.push(document.createElement('br'));
        else if (nm === 'tab') out.push(document.createTextNode('\u00a0\u00a0\u00a0\u00a0'));
        else if (nm === 'nbspace') out.push(document.createTextNode('\u00a0'));
        else if (n.childNodes && n.childNodes.length) pushInline(n, out);
      }
    }
  }

  function isBlankPara(el) {
    if (!el) return true;
    if (el.tagName !== 'P') return false;
    return !el.textContent.trim() && !el.querySelector('img,br,table');
  }

  function collapseBlanks(blocks) {
    var out = [];
    var prevBlank = false;
    blocks.forEach(function (b) {
      var blank = isBlankPara(b);
      if (blank) {
        if (prevBlank) return;
        prevBlank = true;
      } else {
        prevBlank = false;
      }
      out.push(b);
    });
    while (out.length && isBlankPara(out[out.length - 1])) out.pop();
    while (out.length && isBlankPara(out[0])) out.shift();
    blocks.length = 0;
    out.forEach(function (b) { blocks.push(b); });
  }

  /** 한 문단을 [문단, 표, 문단 …] 블록으로 나눕니다(표 안 문단이 중복되지 않게). */
  function hwpxParagraphBlocks(p, styles) {
    var blocks = [];
    var inline = [];

    function flush() {
      if (!inline.length) {
        var last = blocks[blocks.length - 1];
        if (last && last.classList && last.classList.contains('doc-table-wrap')) return;
      }
      var para = document.createElement('p');
      inline.forEach(function (n) { para.appendChild(n); });
      inline = [];
      var align = styles.para && styles.para[p.getAttribute('paraPrIDRef')];
      if (align && align !== 'justify') para.style.textAlign = align;
      blocks.push(para);
    }

    function walk(node, span) {
      var kids = node.children || [];
      for (var i = 0; i < kids.length; i++) {
        var ch = kids[i];
        var nm = xname(ch);
        if (nm === 'run') {
          walk(ch, hwpxSpan(styles, ch.getAttribute('charPrIDRef')) || span);
        } else if (nm === 't') {
          var nodes = [];
          pushInline(ch, nodes);
          if (!nodes.length) continue;
          if (span) {
            var s2 = span.cloneNode(false);
            nodes.forEach(function (n) { s2.appendChild(n); });
            inline.push(s2);
          } else {
            nodes.forEach(function (n) { inline.push(n); });
          }
        } else if (nm === 'tab') {
          inline.push(document.createTextNode('\u00a0\u00a0\u00a0\u00a0'));
        } else if (nm === 'linebreak') {
          inline.push(document.createElement('br'));
        } else if (nm === 'tbl') {
          flush();
          blocks.push(hwpxTable(ch, styles));
        } else if (nm === 'pic' || nm === 'chart' || nm === 'equation' || nm === 'ole' || nm === 'container') {
          var ph = document.createElement('span');
          ph.className = 'doc-obj';
          ph.textContent = nm === 'equation' ? '[수식]' : nm === 'chart' ? '[차트]' : '[그림]';
          inline.push(ph);
        } else if (nm === 'ctrl' || nm === 'secpr' || nm === 'ptr' || nm === 'fieldbegin' || nm === 'fieldend' || nm === 'hiddencomment') {
          /* 각주·필드·구역 설정은 본문 흐름에서 건너뜁니다 */
        } else if (ch.children && ch.children.length) {
          walk(ch, span);
        }
      }
    }

    walk(p, null);
    flush();
    return blocks;
  }

  function hwpxTable(tbl, styles) {
    var wrap = document.createElement('div');
    wrap.className = 'doc-table-wrap';
    var table = document.createElement('table');
    table.className = 'doc-table';
    wrap.appendChild(table);

    var rows = xkids(tbl, 'tr');
    rows.forEach(function (tr) {
      var row = document.createElement('tr');
      xkids(tr, 'tc').forEach(function (tc) {
        var isHead = String(tc.getAttribute('header') || '0') === '1';
        var cell = document.createElement(isHead ? 'th' : 'td');
        var spanEl = xkids(tc, 'cellspan')[0];
        var cs = spanEl ? parseInt(xattr(spanEl, 'colSpan') || '1', 10) : 1;
        var rs = spanEl ? parseInt(xattr(spanEl, 'rowSpan') || '1', 10) : 1;
        if (cs > 1) cell.colSpan = Math.min(cs, 50);
        if (rs > 1) cell.rowSpan = Math.min(rs, 200);
        var fill = styles.fill && styles.fill[xattr(tc, 'borderFillIDRef') || ''];
        if (fill) cell.style.backgroundColor = fill;

        var lists = xkids(tc, 'sublist');
        var blocks = [];
        lists.forEach(function (sl) {
          xkids(sl, 'p').forEach(function (cp) {
            hwpxParagraphBlocks(cp, styles).forEach(function (b) { blocks.push(b); });
          });
        });
        collapseBlanks(blocks);
        blocks.forEach(function (b) { cell.appendChild(b); });
        var va = String((lists[0] && xattr(lists[0], 'vertAlign')) || '').toUpperCase();
        if (va === 'CENTER') cell.style.verticalAlign = 'middle';
        row.appendChild(cell);
      });
      if (row.children.length) table.appendChild(row);
    });

    /* 첫 줄 셀 너비를 비율로 힌트 (병합이 없는 단순한 표일 때만) */
    var firstCells = rows.length ? xkids(rows[0], 'tc') : [];
    var widths = [];
    var simple = firstCells.length > 1;
    firstCells.forEach(function (tc) {
      var sz = xkids(tc, 'cellsz')[0];
      var sp = xkids(tc, 'cellspan')[0];
      var w = sz ? parseInt(xattr(sz, 'width') || '0', 10) : 0;
      if (!w) simple = false;
      if (sp && parseInt(xattr(sp, 'colSpan') || '1', 10) > 1) simple = false;
      widths.push(w);
    });
    if (simple && widths.length) {
      var sum = widths.reduce(function (a, b) { return a + b; }, 0);
      if (sum > 0) {
        var cg = document.createElement('colgroup');
        widths.forEach(function (w) {
          var col = document.createElement('col');
          col.style.width = (Math.round((w / sum) * 1000) / 10) + '%';
          cg.appendChild(col);
        });
        table.insertBefore(cg, table.firstChild);
      }
    }
    /* 표의 실제 폭(HWPUNIT)을 픽셀로 바꿔 최소 폭으로 두면 열 비율이 원본과 같아집니다. */
    var sizeEl = xkids(tbl, 'sz')[0];
    var unitW = sizeEl ? parseInt(xattr(sizeEl, 'width') || '0', 10) : 0;
    var relTo = String((sizeEl && xattr(sizeEl, 'widthRelTo')) || 'ABSOLUTE').toUpperCase();
    if (unitW > 0 && relTo === 'ABSOLUTE') {
      var px = Math.round(unitW * 0.0142);
      if (px > 300) table.style.minWidth = Math.min(px, 980) + 'px';
    }
    return wrap;
  }

  async function renderHwpxPreview(bytes, host, token) {
    try {
      await loadDocLib('jszip');
    } catch (e) {
      throw new Error('아래한글 문서 표시 도구를 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
    }
    if (token.cancelled) return;
    var JSZip = window.JSZip;
    if (!JSZip) throw new Error('아래한글 문서 표시 도구를 준비하지 못했습니다.');

    var zip = await JSZip.loadAsync(bytes);
    var names = Object.keys(zip.files);
    var sections = names.filter(function (n) { return /^Contents\/section\d*\.xml$/i.test(n); })
      .sort(function (a, b) {
        var na = parseInt((/section(\d+)/i.exec(a) || [0, 0])[1], 10) || 0;
        var nb = parseInt((/section(\d+)/i.exec(b) || [0, 0])[1], 10) || 0;
        return na - nb;
      });
    if (!sections.length) {
      showNotice(host, 'HWPX 본문을 찾지 못했습니다.',
        '파일이 손상되었을 수 있습니다. 상단 다운로드 버튼으로 내려받아 확인해 주세요.');
      return;
    }

    var styles = { char: {}, fill: {}, para: {} };
    var headerName = names.filter(function (n) { return /^Contents\/header\.xml$/i.test(n); })[0];
    if (headerName) {
      try {
        styles = parseHwpxStyles(await zip.file(headerName).async('string'));
      } catch (e) { /* 스타일을 못 읽어도 본문은 표시합니다 */ }
    }

    var blocks = [];
    for (var i = 0; i < sections.length; i++) {
      if (token.cancelled) return;
      var xml = await zip.file(sections[i]).async('string');
      var parsed = new DOMParser().parseFromString(xml, 'application/xml');
      if (!parsed || !parsed.documentElement) continue;
      if (parsed.getElementsByTagName('parsererror').length) continue;
      xkids(parsed.documentElement, 'p').forEach(function (p) {
        hwpxParagraphBlocks(p, styles).forEach(function (b) { blocks.push(b); });
      });
    }
    if (token.cancelled) return;
    collapseBlanks(blocks);
    if (!blocks.length) {
      showNotice(host, '표시할 내용을 찾지 못했습니다.',
        '상단 다운로드 버튼으로 내려받아 확인해 주세요.');
      return;
    }
    var doc = document.createElement('div');
    doc.className = 'doc-preview doc-hwpx';
    blocks.forEach(function (b) { doc.appendChild(b); });
    host.innerHTML = '';
    host.appendChild(doc);
  }

  /* 테스트·확장용 공개 지점 (사이트 동작에는 영향 없음) */
  window.PicklePcPreview = {
    open: previewFile,
    render: function (name, bytes, host) {
      return renderDocument(name, bytes, host || $('previewBody'), { cancelled: false });
    }
  };
  window.PicklePcTemplates = {
    key: LS_TPL,
    list: function () { return cloneTemplates(state.templates); },
    defaults: function () { return cloneTemplates(DEFAULT_TEMPLATES); }
  };

  /** 아주 작은 마크다운 렌더러 (HTML은 먼저 이스케이프하므로 스크립트가 실행되지 않습니다) */
  function renderMarkdown(src) {
    var lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    var html = [];
    var inList = false;
    var inCode = false;
    var codeBuf = [];

    function closeList() {
      if (inList) { html.push('</ul>'); inList = false; }
    }

    lines.forEach(function (line) {
      if (/^```/.test(line)) {
        if (inCode) {
          html.push('<pre class="md-pre"><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
          codeBuf = [];
          inCode = false;
        } else {
          closeList();
          inCode = true;
        }
        return;
      }
      if (inCode) { codeBuf.push(line); return; }

      if (!line.trim()) { closeList(); return; }
      if (/^\s*[-*]\s+/.test(line)) {
        if (!inList) { html.push('<ul>'); inList = true; }
        html.push('<li>' + inline(line.replace(/^\s*[-*]\s+/, '')) + '</li>');
        return;
      }
      closeList();
      var h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) {
        var lvl = Math.min(h[1].length, 3);
        html.push('<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>');
        return;
      }
      if (/^---+$/.test(line.trim())) { html.push('<hr>'); return; }
      if (/^>\s?/.test(line)) { html.push('<p style="border-left:3px solid var(--line-2);padding-left:10px;color:var(--muted)">' + inline(line.replace(/^>\s?/, '')) + '</p>'); return; }
      html.push('<p>' + inline(line) + '</p>');
    });
    if (inCode && codeBuf.length) html.push('<pre class="md-pre"><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
    closeList();
    return html.join('');
  }

  function inline(s) {
    var out = esc(s);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[\s(])\*([^*]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,!?:)]|$)/g, '$1<em>$2</em>');
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return out;
  }

  /* ---------------------------------------------------------------- 빠른 템플릿 */
  function cloneTemplates(list) {
    return (list || []).map(function (t) {
      return { id: t.id, label: t.label, title: t.title, icon: t.icon, body: t.body };
    });
  }

  function newTplId() {
    return 'tpl_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  /** localStorage에서 읽은 값을 쓸 수 있는 모양으로 다듬습니다. 배열이 아니면 null(→기본값). */
  function normTemplates(raw) {
    if (!Array.isArray(raw)) return null;
    var out = [];
    for (var i = 0; i < raw.length && out.length < TPL_MAX; i++) {
      var t = raw[i];
      if (!t || typeof t !== 'object') continue;
      var label = String(t.label == null ? '' : t.label).replace(/\s+/g, ' ').trim();
      var body = String(t.body == null ? '' : t.body);
      if (!label && !body.trim()) continue;
      var firstLine = (body.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0] || '템플릿');
      out.push({
        id: /^[A-Za-z0-9_-]{1,40}$/.test(String(t.id || '')) ? String(t.id) : newTplId(),
        label: truncate(label || firstLine, 24),
        title: truncate(String(t.title == null ? '' : t.title).replace(/\s+/g, ' ').trim(), 80),
        icon: TPL_ICONS[String(t.icon || '')] ? String(t.icon) : TPL_ICON_ORDER[i % TPL_ICON_ORDER.length],
        body: body
      });
    }
    return out;
  }

  function loadTemplates() {
    var list = null;
    try { list = normTemplates(JSON.parse(localStorage.getItem(LS_TPL) || 'null')); } catch (e) { list = null; }
    state.templates = list === null ? cloneTemplates(DEFAULT_TEMPLATES) : list;
  }

  function saveTemplates(list) {
    state.templates = cloneTemplates(list);
    try { localStorage.setItem(LS_TPL, JSON.stringify(state.templates)); } catch (e) { /* 무시 */ }
  }

  function renderTplRow() {
    var row = $('tplRow');
    if (!row) return;
    row.innerHTML = '';

    var lab = document.createElement('span');
    lab.className = 'tpl-label';
    lab.textContent = '빠른 템플릿';
    row.appendChild(lab);

    var chips = document.createElement('div');
    chips.className = 'tpl-chips';

    if (!state.templates.length) {
      var none = document.createElement('span');
      none.className = 'tpl-none';
      none.textContent = '템플릿 없음';
      chips.appendChild(none);
    }

    state.templates.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tpl';
      b.setAttribute('data-tpl', t.id);
      b.title = truncate(String(t.body || '').replace(/\s+/g, ' ').trim(), 90) || t.label;
      b.innerHTML = TPL_ICONS[t.icon] || TPL_ICONS.sparkle;
      b.appendChild(document.createTextNode(t.label));
      chips.appendChild(b);
    });
    row.appendChild(chips);

    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'tpl tpl-edit';
    edit.id = 'btnTplEdit';
    edit.title = '템플릿 이름·내용 수정, 추가, 삭제';
    edit.setAttribute('aria-label', '빠른 템플릿 편집');
    edit.innerHTML = TPL_ICON_EDIT;
    var editLabel = document.createElement('span');
    editLabel.className = 'tpl-edit-label';
    editLabel.textContent = '편집';
    edit.appendChild(editLabel);
    row.appendChild(edit);
  }

  /* ---- 편집 모달 ---- */
  function openTplEditor() {
    state.tplDraft = cloneTemplates(state.templates);
    renderTplEditor();
    var m = $('tplModal');
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    var host = $('tplBody');
    if (host) host.scrollTop = 0;
  }

  function closeTplEditor() {
    var m = $('tplModal');
    if (!m) return;
    m.hidden = true;
    state.tplDraft = null;
    document.body.style.overflow = '';
  }

  /** 저장하지 않은 수정이 있으면 닫기 전에 확인합니다. */
  function tryCloseTplEditor() {
    var m = $('tplModal');
    if (!m || m.hidden) return;
    if (tplDraftDirty() && !window.confirm('저장하지 않은 변경이 있습니다.\n닫으면 수정한 내용이 사라집니다. 계속할까요?')) return;
    closeTplEditor();
  }

  function tplSig(list) {
    return JSON.stringify((list || []).map(function (t) {
      return [tplNormLine(t.label), tplNormLine(t.title), tplNormBody(t.body)];
    }));
  }

  /* 입력값과 저장된 값을 같은 규칙으로 다듬어 비교합니다(줄 끝 공백 등으로 ‘수정됨’이 되지 않게). */
  function tplNormLine(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function tplNormBody(s) {
    return String(s == null ? '' : s).replace(/[ \t]+$/gm, '').replace(/^\n+/, '').replace(/\s+$/, '');
  }

  function tplDraftDirty() {
    if (!state.tplDraft) return false;
    return tplSig(collectTplDraft()) !== tplSig(state.templates);
  }

  function renderTplEditor() {
    var host = $('tplBody');
    if (!host) return;
    host.innerHTML = '';
    var draft = state.tplDraft || [];
    var tag = $('tplCountTag');
    if (tag) tag.textContent = draft.length + '개';

    if (!draft.length) {
      var empty = document.createElement('div');
      empty.className = 'tpl-editor-empty';
      empty.innerHTML = '<strong>템플릿이 없습니다</strong><span>아래 <b>새 템플릿</b>을 눌러 하나 추가해 보세요.</span>';
      host.appendChild(empty);
      return;
    }

    var list = document.createElement('div');
    list.className = 'tpl-list';
    draft.forEach(function (t, i) { list.appendChild(tplEditorItem(t, i)); });
    host.appendChild(list);
  }

  function tplEditorItem(t, i) {
    var item = document.createElement('div');
    item.className = 'tpl-item';
    item.setAttribute('data-id', t.id);
    item.setAttribute('data-icon', t.icon || 'sparkle');

    var head = document.createElement('div');
    head.className = 'tpl-item-head';

    var num = document.createElement('span');
    num.className = 'tpl-item-num';
    num.textContent = String(i + 1);
    head.appendChild(num);

    var icon = document.createElement('span');
    icon.className = 'tpl-item-ico';
    icon.innerHTML = TPL_ICONS[t.icon] || TPL_ICONS.sparkle;
    head.appendChild(icon);

    var name = document.createElement('input');
    name.type = 'text';
    name.className = 'input tpl-name';
    name.maxLength = 24;
    name.value = t.label || '';
    name.placeholder = '버튼 이름 — 예: 문서 요약 → PDF';
    name.setAttribute('aria-label', (i + 1) + '번 템플릿 버튼 이름');
    head.appendChild(name);

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-danger-ghost btn-sm tpl-del';
    del.textContent = '삭제';
    del.setAttribute('aria-label', (i + 1) + '번 템플릿 삭제');
    del.addEventListener('click', function () {
      collectTplDraft();
      state.tplDraft = (state.tplDraft || []).filter(function (x) { return x.id !== t.id; });
      renderTplEditor();
    });
    head.appendChild(del);
    item.appendChild(head);

    var titleLabel = document.createElement('label');
    titleLabel.className = 'tpl-mini-label';
    titleLabel.textContent = '제목 칸에 채울 이름 (선택)';
    item.appendChild(titleLabel);

    var title = document.createElement('input');
    title.type = 'text';
    title.className = 'input tpl-title';
    title.maxLength = 80;
    title.value = t.title || '';
    title.placeholder = '비우면 제목을 채우지 않습니다';
    title.setAttribute('aria-label', (i + 1) + '번 템플릿 제목');
    item.appendChild(title);

    var bodyLabel = document.createElement('label');
    bodyLabel.className = 'tpl-mini-label';
    bodyLabel.textContent = '프롬프트 본문';
    item.appendChild(bodyLabel);

    var body = document.createElement('textarea');
    body.className = 'textarea tpl-body';
    body.value = t.body || '';
    body.placeholder = '이 템플릿을 누를 때 프롬프트 칸에 들어갈 내용';
    body.setAttribute('aria-label', (i + 1) + '번 템플릿 프롬프트 본문');
    item.appendChild(body);

    return item;
  }

  /** 모달의 현재 입력값을 state.tplDraft로 모음니다(스크롤 재렌더 전에 호출). */
  function collectTplDraft() {
    var host = $('tplBody');
    if (!host) return state.tplDraft || [];
    var rows = host.querySelectorAll('.tpl-item');
    if (!rows.length) { state.tplDraft = []; return state.tplDraft; }
    var out = [];
    Array.prototype.forEach.call(rows, function (row) {
      var nameEl = row.querySelector('.tpl-name');
      var titleEl = row.querySelector('.tpl-title');
      var bodyEl = row.querySelector('.tpl-body');
      out.push({
        id: row.getAttribute('data-id') || newTplId(),
        icon: row.getAttribute('data-icon') || 'sparkle',
        label: tplNormLine(nameEl ? nameEl.value : ''),
        title: tplNormLine(titleEl ? titleEl.value : ''),
        body: tplNormBody(bodyEl ? bodyEl.value : '')
      });
    });
    state.tplDraft = out;
    return out;
  }

  function addTplDraft() {
    var draft = collectTplDraft();
    if (draft.length >= TPL_MAX) {
      toast('템플릿은 최대 ' + TPL_MAX + '개까지 만들 수 있습니다.', 'error');
      return;
    }
    draft.push({
      id: newTplId(),
      icon: TPL_ICON_ORDER[draft.length % TPL_ICON_ORDER.length],
      label: '',
      title: '',
      body: ''
    });
    state.tplDraft = draft;
    renderTplEditor();
    var host = $('tplBody');
    if (host) host.scrollTop = host.scrollHeight;
    var names = host ? host.querySelectorAll('.tpl-name') : [];
    if (names.length) { try { names[names.length - 1].focus(); } catch (e) { /* 무시 */ } }
  }

  function saveTplDraft() {
    var draft = collectTplDraft();
    var cleaned = [];
    for (var i = 0; i < draft.length; i++) {
      var t = draft[i];
      if (!t.label && !t.title && !t.body) continue;         /* 빈 칸은 조용히 버림 */
      if (!t.body) {
        toast('‘' + (t.label || (i + 1) + '번 템플릿') + '’의 프롬프트 본문을 입력해 주세요.', 'error');
        focusTplField(i, '.tpl-body');
        return;
      }
      if (!t.label) {
        t.label = truncate((t.body.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0] || '템플릿'), 24);
      }
      cleaned.push(t);
    }
    saveTemplates(cleaned);
    renderTplRow();
    closeTplEditor();
    toast(cleaned.length ? '템플릿 ' + cleaned.length + '개를 저장했습니다.' : '템플릿을 모두 지웠습니다.', 'ok');
  }

  function focusTplField(index, selector) {
    var host = $('tplBody');
    if (!host) return;
    var rows = host.querySelectorAll('.tpl-item');
    var row = rows[index];
    if (!row) return;
    var el = row.querySelector(selector);
    if (!el) return;
    try { el.focus(); el.scrollIntoView({ block: 'center' }); } catch (e) { /* 무시 */ }
  }

  function resetTplDraft() {
    if (!window.confirm('빠른 템플릿을 처음 기본값 3개로 되돌릴까요?\n지금까지 수정한 내용은 저장 전이라 사라집니다.')) return;
    state.tplDraft = cloneTemplates(DEFAULT_TEMPLATES);
    renderTplEditor();
    toast('기본 템플릿으로 되돌렸습니다. 저장을 눌러 적용하세요.');
  }

  /* ---------------------------------------------------------------- 저장공간 */
  var REPO_LIMIT_KB = 1024 * 1024;   /* GitHub 권장 1 GB */

  /** 저장소 정보를 가볍게 다시 읽어 size(KB)를 갱신합니다. */
  async function refreshRepoSize() {
    try {
      var res = await api(repoBase());
      var info = await res.json();
      if (info && typeof info === 'object') {
        state.repoInfo = Object.assign({}, state.repoInfo || {}, info);
      }
    } catch (e) { /* 용량은 부가 정보 — 실패해도 목록은 그립니다 */ }
  }

  function renderStorage() {
    var card = $('storageCard');
    if (!card) return;
    var on = state.conn === 'ok' && !!state.repoInfo;
    card.hidden = !on;
    if (!on) return;

    var kb = (typeof state.repoInfo.size === 'number') ? state.repoInfo.size : null;
    var pct = kb == null ? 0 : Math.max(0, Math.min(100, (kb / REPO_LIMIT_KB) * 100));
    var pctText = kb == null ? '—' : fmtPct(pct);
    var used = fmtKb(kb);

    var pctEl = $('storagePct');
    if (pctEl) pctEl.textContent = pctText;

    var numEl = $('storageNum');
    if (numEl) numEl.innerHTML = '전체 저장소 <strong>' + esc(used) + '</strong> / 1 GB';

    var fill = $('storageFill');
    if (fill) fill.style.width = (pct > 0 && pct < 0.8 ? 0.8 : pct) + '%';

    var bar = $('storageBar');
    if (bar) {
      bar.setAttribute('aria-valuenow', String(Math.round(pct)));
      bar.setAttribute('aria-valuetext', used + ' / 1 GB (' + pctText + ')');
    }

    var st = state.outboxStats;
    var sub = $('storageSub');
    if (sub) {
      sub.innerHTML = st
        ? '받은 결과물 <strong>' + st.count + '건</strong> · ' + esc(fmtSize(st.bytes) || '0 B')
        : '받은 결과물 —';
    }

    card.classList.toggle('is-warn', pct >= 80 && pct < 95);
    card.classList.toggle('is-danger', pct >= 95);

    var alertEl = $('storageAlert');
    if (alertEl) {
      alertEl.hidden = pct < 80;
      if (pct >= 95) {
        alertEl.textContent = '저장공간이 거의 찼습니다. GitHub 권장 한도(1 GB)를 넘기 전에 오래된 결과물을 지워 주세요.';
      } else if (pct >= 80) {
        alertEl.textContent = '저장공간이 80%를 넘었습니다. 오래된 결과물을 정리해 두면 좋습니다.';
      }
    }
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function updateCounter() {
    var el = $('charCount');
    var ta = $('promptBody');
    if (!el || !ta) return;
    el.textContent = ta.value.length.toLocaleString('ko-KR') + '자';
  }

  function applyTemplate(id) {
    var t = null;
    for (var i = 0; i < state.templates.length; i++) {
      if (state.templates[i].id === id) { t = state.templates[i]; break; }
    }
    if (!t) {
      toast('템플릿을 찾지 못했습니다. ‘편집’에서 다시 만들어 주세요.', 'error');
      return;
    }
    var ta = $('promptBody');
    var titleEl = $('promptTitle');
    if (!ta) return;
    var cur = ta.value;
    if (cur.trim()) {
      ta.value = cur.replace(/\s+$/, '') + '\n\n' + t.body;
    } else {
      ta.value = t.body;
    }
    if (titleEl && !titleEl.value.trim() && t.title) titleEl.value = t.title;
    ta.focus();
    try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* 무시 */ }
    updateCounter();
    toast('템플릿을 넣었습니다. 내용을 다듬어 보내세요.', 'ok');
  }

  function wire() {
    /* 탭 */
    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () { showTab(t.getAttribute('data-tab')); });
    });

    /* 화면 이동 */
    on($('btnGoSettings'), 'click', function () { showTab('settings'); });
    document.querySelectorAll('[data-action="open-settings"]').forEach(function (b) {
      b.addEventListener('click', function () { showTab('settings'); });
    });
    document.querySelectorAll('[data-action="reload-page"]').forEach(function (b) {
      b.addEventListener('click', function () { window.location.reload(); });
    });
    document.querySelectorAll('[data-action="go-outbox"]').forEach(function (b) {
      b.addEventListener('click', function () { state.loaded.outbox = false; showTab('outbox'); });
    });
    document.querySelectorAll('[data-action="go-inbox"]').forEach(function (b) {
      b.addEventListener('click', function () { state.loaded.inbox = false; showTab('inbox'); });
    });
    document.querySelectorAll('[data-action="refresh-outbox"]').forEach(function (b) {
      b.addEventListener('click', function () { loadOutbox(); });
    });
    document.querySelectorAll('[data-action="refresh-inbox"]').forEach(function (b) {
      b.addEventListener('click', function () { loadInbox(); });
    });
    document.querySelectorAll('[data-action="refresh-inbox-files"]').forEach(function (b) {
      b.addEventListener('click', function () { loadInboxFiles(); });
    });
    document.querySelectorAll('[data-action="close-preview"]').forEach(function (b) {
      b.addEventListener('click', closePreview);
    });
    on($('previewDownload'), 'click', function () {
      if (state.preview) downloadFile(state.preview.path, state.preview.name);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var tm = $('tplModal');
      if (tm && !tm.hidden) { tryCloseTplEditor(); return; }
      closePreview();
    });

    /* 빠른 템플릿 — 칩을 매번 다시 그리므로 클릭은 위임으로 받습니다 */
    on($('tplRow'), 'click', function (e) {
      var chip = e.target && e.target.closest ? e.target.closest('.tpl') : null;
      if (!chip) return;
      if (chip.classList.contains('tpl-edit')) { openTplEditor(); return; }
      var id = chip.getAttribute('data-tpl');
      if (id) applyTemplate(id);
    });

    /* 템플릿 편집 모달 */
    document.querySelectorAll('[data-action="close-tpl"]').forEach(function (b) {
      b.addEventListener('click', tryCloseTplEditor);
    });
    on($('tplAdd'), 'click', addTplDraft);
    on($('tplSave'), 'click', saveTplDraft);
    on($('tplReset'), 'click', resetTplDraft);

    /* 프롬프트 */
    var ta = $('promptBody');
    if (ta) {
      ta.addEventListener('input', updateCounter);
      ta.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          sendPrompt();
        }
      });
    }
    on($('promptTitle'), 'keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); sendPrompt(); }
    });
    on($('btnSend'), 'click', sendPrompt);
    on($('btnCopy'), 'click', copyLastSent);
    on($('btnClear'), 'click', function () {
      if (ta) ta.value = '';
      var t = $('promptTitle');
      if (t) t.value = '';
      state.files = [];
      renderFiles();
      updateCounter();
      setSendStatus('', '');
      if (ta) ta.focus();
    });

    /* 첨부: 드롭존 */
    var dz = $('dropzone');
    var fi = $('fileInput');
    if (dz && fi) {
      dz.addEventListener('click', function () { fi.click(); });
      dz.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); }
      });
      fi.addEventListener('change', function () {
        addFiles(fi.files);
        fi.value = '';
      });
      ['dragenter', 'dragover'].forEach(function (ev) {
        dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('is-drag'); });
      });
      ['dragleave', 'dragend'].forEach(function (ev) {
        dz.addEventListener(ev, function (e) {
          if (ev === 'dragleave' && dz.contains(e.relatedTarget)) return;
          dz.classList.remove('is-drag');
        });
      });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-drag');
        if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
      });
      /* 페이지 어디에 떨어져도 브라우저가 파일을 열지 않도록 */
      window.addEventListener('dragover', function (e) { e.preventDefault(); });
      window.addEventListener('drop', function (e) { e.preventDefault(); });
    }

    /* 붙여넣기로 파일 첨부 (보내기 화면에서) */
    document.addEventListener('paste', function (e) {
      var panel = $('tab-compose');
      if (!panel || panel.hidden) return;
      var files = e.clipboardData && e.clipboardData.files;
      if (files && files.length) {
        e.preventDefault();
        addFiles(files);
      }
    });

    /* 설정: 토큰 */
    on($('btnToggleToken'), 'click', function () {
      var inp = $('tokenInput');
      if (!inp) return;
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('btnToggleToken').textContent = show ? '가리기' : '보기';
    });
    on($('btnSaveToken'), 'click', async function () {
      var v = ($('tokenInput').value || '').trim();
      if (!v) { toast('토큰을 입력해 주세요.', 'error'); return; }
      if (/\s/.test(v)) { toast('토큰에 공백이 있습니다. 다시 확인해 주세요.', 'error'); return; }
      saveToken(v);
      saveCfg({ owner: ($('cfgOwner').value || '').trim() || DEFAULT_CFG.owner, repo: ($('cfgRepo').value || '').trim() || DEFAULT_CFG.repo });
      state.loaded.outbox = state.loaded.inbox = state.loaded.inboxFiles = false;
      toast('저장했습니다. 연결을 확인합니다…', 'ok');
      await connect(false);
    });
    on($('btnTestConn'), 'click', async function () {
      var v = ($('tokenInput').value || '').trim();
      if (v && v !== state.token) saveToken(v);
      await connect(false);
    });
    on($('btnForgetToken'), 'click', function () {
      if (!window.confirm('저장된 토큰을 이 브라우저에서 삭제할까요?\n(데이터는 지워지지 않습니다. 설정에서 새 토큰으로 다시 연결할 수 있습니다.)')) return;
      saveToken('');
      var inp = $('tokenInput');
      if (inp) inp.value = '';
      state.conn = 'idle';
      state.connMessage = '';
      state.repoInfo = null;
      state.loaded.outbox = state.loaded.inbox = state.loaded.inboxFiles = false;
      state.counts.outbox = state.counts.inbox = null;
      renderCounts();
      var r = $('connResult');
      if (r) { r.className = 'conn-result'; r.textContent = '토큰을 삭제했습니다 — 데이터는 저장소에 그대로 있습니다.'; }
      refreshConnUI();
      toast('토큰을 삭제했습니다.', 'ok');
    });

    /* 설정: 저장소 */
    on($('btnSaveCfg'), 'click', function () {
      var o = ($('cfgOwner').value || '').trim();
      var r = ($('cfgRepo').value || '').trim();
      if (!o || !r) { toast('계정과 저장소 이름을 모두 입력해 주세요.', 'error'); return; }
      saveCfg({ owner: o, repo: r });
      state.conn = 'idle';
      state.loaded.outbox = state.loaded.inbox = state.loaded.inboxFiles = false;
      state.counts.outbox = state.counts.inbox = null;
      renderCounts();
      refreshConnUI();
      toast('저장소 설정을 저장했습니다.', 'ok');
      connect(true);
    });
    on($('btnResetCfg'), 'click', function () {
      saveCfg({ owner: DEFAULT_CFG.owner, repo: DEFAULT_CFG.repo });
      $('cfgOwner').value = DEFAULT_CFG.owner;
      $('cfgRepo').value = DEFAULT_CFG.repo;
      state.conn = 'idle';
      refreshConnUI();
      toast('기본값으로 되돌렸습니다.', 'ok');
    });

    /* 토큰 입력 후 Enter */
    on($('tokenInput'), 'keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('btnSaveToken').click(); }
    });
  }

  function init() {
    loadStored();
    loadTemplates();
    renderTplRow();
    wire();
    updateCounter();
    renderFiles();
    renderCounts();
    refreshConnUI();
    renderStorage();
    if (state.token) connect(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
