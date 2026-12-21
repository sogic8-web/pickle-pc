// Pickle 클라우드 중계기 (Cloudflare Worker) · KIS + 제네시스 통합본 v4 (WebSocket 실시간 중계 추가)
// - 한국투자증권 Open API : /live/... , /paper/...   (REST — 기존 v3 그대로)
// - 한국투자증권 WebSocket : /ws  또는  /ws?env=mock
//       실전 ws://ops.koreainvestment.com:21000 · 모의 ws://ops.koreainvestment.com:31000
//       브라우저 wss:// ↔ 이 Worker ↔ KIS ws:// (PINGPONG·구독/해제 JSON·실시간 문자열 모두 그대로 전달)
// - 제네시스 디벨로퍼스      : /genesis/accounts|dev|prd/... , /genesis/agree
// - 제네시스 로그인 콜백     : /genesis/callback → 차계부 화면으로 302 (받은 쿼리를 그대로 넘김)
// 받은 요청을 정해진 주소로 그대로 전달만 하며, 어떤 키·approval_key도 저장하지 않습니다.
// Settings → Runtime → Compatibility date 가 2024-09-02 이후여야 8081·21000·31000 포트로 호출됩니다.

import { connect } from 'cloudflare:sockets';

const HOSTS = {
  live:  'https://openapi.koreainvestment.com:9443',
  paper: 'https://openapivts.koreainvestment.com:29443',
};

const GEN = {
  accounts: 'https://accounts.genesis.com',
  dev: 'https://dev-kr-ccapi.genesis.com:8081',
  prd: 'https://prd.kr-ccapi.genesis.com',
};

const PASS = ['content-type', 'authorization', 'appkey', 'appsecret', 'tr_id', 'custtype', 'hashkey'];

// 제네시스 로그인·동의가 끝나면 돌아갈 화면 (공개 사이트 차계부)
const APP_CALLBACK = 'https://sogic8-web.github.io/pickle-pc/car-log/';

// KIS 실시간 WebSocket 서버 (평문 ws, 비표준 포트 → cloudflare:sockets TCP + RFC6455 브리지 사용)
const WS_HOST = 'ops.koreainvestment.com';
const WS_PORTS = { live: 21000, mock: 31000 };

const enc = new TextEncoder();
const dec = new TextDecoder();
const HEAD_END = new Uint8Array([13, 10, 13, 10]);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization, appkey, appsecret, tr_id, custtype, hashkey',
    'Access-Control-Max-Age': '86400',
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign(cors(origin), { 'content-type': 'application/json; charset=utf-8' }),
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '*';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (url.pathname === '/' || url.pathname === '/health') {
      return json({
        ok: true, service: 'kis-relay', hosts: Object.keys(HOSTS), genesis: Object.keys(GEN),
        genesisCallback: true, app: APP_CALLBACK, version: 'relay-4',
        ws: true, wsPath: '/ws', wsPorts: WS_PORTS, wsHost: WS_HOST,
      }, 200, origin);
    }

    // 0) KIS 실시간 WebSocket 브리지 — 브라우저 wss://…/ws ↔ KIS ws://ops.koreainvestment.com:21000
    if (url.pathname === '/ws') {
      const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
      if (request.method !== 'GET' || upgrade !== 'websocket') {
        return json({
          ok: true, service: 'kis-relay', ws: true, endpoint: 'wss://<이 워커 주소>/ws',
          env: url.searchParams.get('env') === 'mock' ? 'mock' : 'live',
          hint: 'WebSocket Upgrade 헤더로 연결하세요. 실전 /ws · 모의 /ws?env=mock',
        }, 200, origin);
      }
      const envName = url.searchParams.get('env') === 'mock' ? 'mock' : 'live';
      return handleWsBridge(envName, ctx);
    }

    // 1) 제네시스 로그인·동의 콜백 → 차계부 화면으로 받은 쿼리를 그대로 넘긴다
    //    (code · state · userId · result · message · errCode · errMsg …)
    if (url.pathname === '/genesis/callback') {
      if (request.method === 'GET' || request.method === 'HEAD') {
        return new Response(null, {
          status: 302,
          headers: Object.assign(cors(origin), {
            location: APP_CALLBACK + url.search,
            'cache-control': 'no-store',
          }),
        });
      }
      // 데이터 API Callback(해지·철회 알림)은 받았다고만 응답
      return json({ ok: true, service: 'kis-relay', received: true }, 200, origin);
    }

    // 2) 한국투자증권 REST
    const k = url.pathname.match(/^\/(live|paper)(\/.*)$/);
    if (k) return proxy(HOSTS[k[1]] + k[2] + url.search, request, origin);

    // 3) 제네시스 개인정보 제공 동의 페이지 주소만 회수 (302 Location)
    if (url.pathname === '/genesis/agree') {
      const token = url.searchParams.get('token') || '';
      const state = url.searchParams.get('state') || '';
      const hostKey = url.searchParams.get('host') === 'prd' ? 'prd' : 'dev';
      const target = GEN[hostKey] + '/api/v1/car-service/terms/agreement';
      let res = await fetch(target + '?token=' + encodeURIComponent(token) + '&state=' + encodeURIComponent(state), {
        method: 'GET',
        headers: { authorization: 'Bearer ' + token },
        redirect: 'manual',
      });
      if (!(res.status >= 300 && res.status < 400)) {
        res = await fetch(target, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: 'token=' + encodeURIComponent('Bearer ' + token) + '&state=' + encodeURIComponent(state),
          redirect: 'manual',
        });
      }
      const location = res.headers.get('location') || '';
      return json({ ok: !!location, status: res.status, location: location, host: hostKey }, 200, origin);
    }

    // 4) 제네시스 계정·차량 데이터
    const g = url.pathname.match(/^\/genesis\/(accounts|dev|prd)(\/.*)$/);
    if (g) return proxy(GEN[g[1]] + g[2] + url.search, request, origin);

    return json({ ok: false, error: 'use /ws, /live/... /paper/... /genesis/{accounts|dev|prd}/...' }, 404, origin);
  },
};

/* =========================================================================
   WebSocket 브리지 — 브라우저 WebSocketPair ↔ KIS 업스트림
   ========================================================================= */
function handleWsBridge(envName, ctx) {
  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  try { server.accept({ allowHalfOpen: true }); } catch (e) { server.accept(); }

  const port = WS_PORTS[envName] || WS_PORTS.live;
  let upstream = null;
  let closed = false;
  const queue = [];

  const connectPromise = openKisUpstream(port).then((up) => {
    if (closed) { try { up.close(); } catch (e) { /* ignore */ } return; }
    upstream = up;
    up.onmessage = (data) => {
      if (closed) return;
      try { server.send(data); } catch (e) { /* client gone */ }
    };
    up.onclose = () => {
      if (closed) return;
      closed = true;
      try { server.close(1011, 'KIS WS closed'); } catch (e) { /* ignore */ }
    };
    while (queue.length && !closed) {
      const m = queue.shift();
      try { up.send(m); } catch (e) { break; }
    }
  }).catch((err) => {
    if (closed) return;
    closed = true;
    try { server.close(1011, String((err && err.message) || 'KIS WS connect failed').slice(0, 120)); } catch (e) { /* ignore */ }
  });
  if (ctx && typeof ctx.waitUntil === 'function') {
    try { ctx.waitUntil(connectPromise.catch(() => {})); } catch (e) { /* ignore */ }
  }

  server.addEventListener('message', (ev) => {
    const data = ev.data;
    if (typeof data !== 'string') return; // KIS 프로토콜은 텍스트(JSON·파이프 구분 문자열)만 사용
    if (upstream) { try { upstream.send(data); } catch (e) { /* ignore */ } }
    else if (queue.length < 512) queue.push(data);
  });
  server.addEventListener('close', () => {
    closed = true;
    if (upstream) { try { upstream.close(); } catch (e) { /* ignore */ } upstream = null; }
  });
  server.addEventListener('error', () => {
    closed = true;
    if (upstream) { try { upstream.close(); } catch (e) { /* ignore */ } upstream = null; }
  });

  return new Response(null, { status: 101, webSocket: client });
}

/* KIS 평문 ws://ops.koreainvestment.com:21000(모의 :31000)로 업스트림 연결.
   ① Workers 네이티브 WebSocket 클라이언트(fetch + Upgrade: websocket, compat 2024-09-02+ 커스텀 포트 허용) 먼저 시도
   ② 실패하면 cloudflare:sockets connect() TCP + 경량 RFC6455 클라이언트로 확실하게 연결 */
/* 업스트림 소켓 공통 API — 핸드셰이크 직후 바로 도착한 메시지·종료도 놓치지 않도록 버퍼링한다 */
function makeUpstreamApi(kind, sendFn, closeFn) {
  let onmsg = null;
  let oncloseFn = null;
  let closeSeen = false;
  const early = [];
  const api = {
    kind: kind,
    send: sendFn,
    close: closeFn,
    emitMessage(text) {
      if (onmsg) { try { onmsg(text); } catch (e) { /* ignore */ } }
      else if (early.length < 128) early.push(text);
    },
    emitClose() {
      closeSeen = true;
      if (oncloseFn) { try { oncloseFn(); } catch (e) { /* ignore */ } }
    },
    get onmessage() { return onmsg; },
    set onmessage(fn) {
      onmsg = fn;
      if (fn && early.length) {
        const list = early.splice(0);
        for (let i = 0; i < list.length; i++) { try { fn(list[i]); } catch (e) { /* ignore */ } }
      }
    },
    get onclose() { return oncloseFn; },
    set onclose(fn) {
      oncloseFn = fn;
      if (fn && closeSeen) { try { fn(); } catch (e) { /* ignore */ } }
    },
  };
  return api;
}

async function openKisUpstream(port) {
  try {
    const resp = await fetch('http://' + WS_HOST + ':' + port + '/', { headers: { Upgrade: 'websocket' } });
    const ws = resp && resp.webSocket;
    if (ws) {
      try { ws.accept({ allowHalfOpen: true }); } catch (e) { ws.accept(); }
      const api = makeUpstreamApi('native',
        (text) => { try { if (ws.readyState === 1) ws.send(text); } catch (e) { /* ignore */ } },
        () => { try { ws.close(1000, 'bye'); } catch (e) { /* ignore */ } }
      );
      ws.addEventListener('message', (ev) => {
        injectText(ev.data, (t) => api.emitMessage(t));
      });
      const done = () => api.emitClose();
      ws.addEventListener('close', done);
      ws.addEventListener('error', done);
      return api;
    }
  } catch (e) { /* 아래 TCP 브리지로 폴백 */ }
  return openTcpWs(WS_HOST, port);
}

function injectText(data, cb) {
  if (typeof data === 'string') { cb(data); return; }
  if (data instanceof ArrayBuffer) { cb(dec.decode(new Uint8Array(data))); return; }
  if (ArrayBuffer.isView(data)) { cb(dec.decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))); return; }
  if (data && typeof data.text === 'function') { data.text().then(cb, () => {}); }
}

async function openTcpWs(host, port) {
  const socket = connect({ hostname: host, port });
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();

  let chain = Promise.resolve();
  let closed = false;
  function rawWrite(bytes) {
    chain = chain.then(() => writer.write(bytes)).catch(() => {});
    return chain;
  }

  const api = makeUpstreamApi('tcp',
    (text) => { if (!closed) rawWrite(wsEncodeClient(0x1, enc.encode(String(text)))); },
    () => {
      if (closed) return;
      closed = true;
      try { rawWrite(wsEncodeClient(0x8, new Uint8Array([0x03, 0xE8]))); } catch (e) { /* ignore */ }
      try { chain.then(() => writer.close()).catch(() => {}); } catch (e) { /* ignore */ }
      try { socket.close(); } catch (e) { /* ignore */ }
    }
  );

  // ---- RFC6455 클라이언트 핸드셰이크 ----
  const keyBytes = new Uint8Array(16);
  crypto.getRandomValues(keyBytes);
  let keyBin = '';
  for (let i = 0; i < keyBytes.length; i++) keyBin += String.fromCharCode(keyBytes[i]);
  const key = btoa(keyBin);
  const req = 'GET / HTTP/1.1\r\n' +
    'Host: ' + host + ':' + port + '\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Key: ' + key + '\r\n' +
    'Sec-WebSocket-Version: 13\r\n' +
    'Cache-Control: no-cache\r\n\r\n';
  rawWrite(enc.encode(req));

  let buf = new Uint8Array(0);
  let headEnd = -1;
  while (headEnd < 0) {
    const r = await reader.read();
    if (r.done) throw new Error('TCP closed during WS handshake');
    buf = concatBytes(buf, r.value);
    headEnd = indexOfBytes(buf, HEAD_END);
    if (buf.length > 32768) throw new Error('WS handshake too large');
  }
  const head = dec.decode(buf.subarray(0, headEnd));
  const firstLine = head.split('\r\n')[0] || '';
  if (!/^HTTP\/1\.1\s+101/i.test(firstLine)) throw new Error('WS upgrade rejected: ' + firstLine.slice(0, 60));

  // ---- 프레임 펌프 (서버 → 클라이언트: 비마스킹, 텍스트/핑/퐁/클로즈/분할 대응) ----
  (async function pump() {
    let data = buf.subarray(headEnd + 4);
    let fragOp = 0;
    let fragParts = [];

    function processBytes() {
      let pos = 0;
      let stop = false;
      while (!stop) {
        const res = wsDecodeServerFrame(data, pos);
        if (!res) break;
        pos = res.next;
        const op = res.opcode;
        const payload = res.payload;
        if (op === 0x9) { rawWrite(wsEncodeClient(0xA, payload)); continue; }
        if (op === 0xA) continue;
        if (op === 0x8) {
          try { rawWrite(wsEncodeClient(0x8, payload.subarray(0, 2))); } catch (e) { /* ignore */ }
          closed = true;
          try { socket.close(); } catch (e) { /* ignore */ }
          api.emitClose();
          stop = true;
          break;
        }
        if (op === 0x1 || op === 0x2) {
          if (res.fin) {
            if (op === 0x1) api.emitMessage(dec.decode(payload));
          } else {
            fragOp = op;
            fragParts = [new Uint8Array(payload)];
          }
        } else if (op === 0x0) {
          fragParts.push(new Uint8Array(payload));
          if (res.fin) {
            const total = concatMany(fragParts);
            const fo = fragOp;
            fragOp = 0; fragParts = [];
            if (fo === 0x1) api.emitMessage(dec.decode(total));
          }
        }
      }
      if (pos > 0) data = data.subarray(pos);
    }

    try {
      processBytes();
      while (!closed) {
        const r = await reader.read();
        if (r.done) break;
        data = concatBytes(data, r.value);
        processBytes();
      }
    } catch (e) { /* 연결 종료 */ }
    if (!closed) {
      closed = true;
      api.emitClose();
    }
  })().catch(() => {});

  return api;
}

function wsDecodeServerFrame(data, pos) {
  if (data.length - pos < 2) return null;
  const b0 = data[pos];
  const b1 = data[pos + 1];
  const fin = (b0 & 0x80) !== 0;
  const opcode = b0 & 0x0f;
  const masked = (b1 & 0x80) !== 0;
  let len = b1 & 0x7f;
  let p = pos + 2;
  if (len === 126) {
    if (data.length - p < 2) return null;
    len = (data[p] << 8) | data[p + 1];
    p += 2;
  } else if (len === 127) {
    if (data.length - p < 8) return null;
    let big = 0;
    for (let i = 0; i < 8; i++) big = big * 256 + data[p + i];
    if (big > 1048576) return null;
    len = big;
    p += 8;
  }
  let mask = null;
  if (masked) {
    if (data.length - p < 4) return null;
    mask = data.subarray(p, p + 4);
    p += 4;
  }
  if (data.length - p < len) return null;
  let payload = data.subarray(p, p + len);
  if (masked) {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
    payload = out;
  }
  return { fin, opcode, payload, next: p + len };
}

// 클라이언트 → 서버 프레임은 반드시 마스킹해야 한다(RFC6455)
function wsEncodeClient(opcode, payload) {
  payload = payload || new Uint8Array(0);
  const len = payload.length;
  let header;
  if (len < 126) {
    header = new Uint8Array(6);
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = new Uint8Array(8);
    header[1] = 0x80 | 126;
    header[2] = (len >> 8) & 255;
    header[3] = len & 255;
  } else {
    header = new Uint8Array(14);
    header[1] = 0x80 | 127;
    header[6] = Math.floor(len / 16777216) & 255;
    header[7] = (len >>> 16) & 255;
    header[8] = (len >>> 8) & 255;
    header[9] = len & 255;
  }
  header[0] = 0x80 | (opcode & 0x0f);
  const maskPos = header.length - 4;
  const mask = new Uint8Array(4);
  crypto.getRandomValues(mask);
  header[maskPos] = mask[0]; header[maskPos + 1] = mask[1]; header[maskPos + 2] = mask[2]; header[maskPos + 3] = mask[3];
  const out = new Uint8Array(header.length + len);
  out.set(header, 0);
  for (let i = 0; i < len; i++) out[header.length + i] = payload[i] ^ mask[i & 3];
  return out;
}

function concatBytes(a, b) {
  if (!a || !a.length) return b ? new Uint8Array(b) : new Uint8Array(0);
  if (!b || !b.length) return a;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function concatMany(arr) {
  let total = 0;
  for (let i = 0; i < arr.length; i++) total += arr[i].length;
  const out = new Uint8Array(total);
  let off = 0;
  for (let i = 0; i < arr.length; i++) { out.set(arr[i], off); off += arr[i].length; }
  return out;
}

function indexOfBytes(buf, pat) {
  const n = buf.length - pat.length;
  outer: for (let i = 0; i <= n; i++) {
    for (let j = 0; j < pat.length; j++) if (buf[i + j] !== pat[j]) continue outer;
    return i;
  }
  return -1;
}

/* =========================================================================
   REST 프록시 (v3 그대로)
   ========================================================================= */
async function proxy(target, request, origin) {
  const headers = new Headers();
  for (const name of PASS) {
    const v = request.headers.get(name);
    if (v) headers.set(name, v);
  }
  const init = { method: request.method, headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = await request.text();
  let res;
  try {
    res = await fetch(target, init);
  } catch (e) {
    return json({ ok: false, error: 'relay fetch failed: ' + e.message, target }, 502, origin);
  }
  const out = new Headers(cors(origin));
  out.set('content-type', res.headers.get('content-type') || 'application/json; charset=utf-8');
  return new Response(res.body, { status: res.status, headers: out });
}
