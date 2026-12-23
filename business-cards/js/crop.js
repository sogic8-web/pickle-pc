/* =========================================================================
   명함첩 · crop.js (v8)
   명함 사진 → 명함 영역(4꼭짓점) 자동 감지 → 원근 보정(호모그래피) → 9:5 JPEG
   외부 라이브러리(OpenCV.js 등) 없이 순수 Canvas + JavaScript 로만 동작한다.
   · detectCardQuad(src) : v8 — 밝기 단독이 아니라 '종이 색(색차·채도·R-B) + 질감(고주파)'으로
     종이 영역을 분리한다. 나무 책상 위 조명 반사광(glare)은 밝아도 색감(따뜻함/R-B)과
     나뭇결·스크래치 질감이 종이와 달라 마스크에서 배제된다.
     · paperRef  : 밝고 매끈한(질감 낮은) 픽셀들의 R-B 히스토그램 최빈값으로 종이 기준색 추정
     · 종이 점수 : 기준색과의 색차(|R-B - pRB|, |채도 - pS|) + 질감(tex) 배제 + 책상 대비 밝기
     · 사각형 제약(v8): 내각 70°~110°(직사각형일 때; 원근 수렴 k가 클수록 소폭 완화),
       마주보는 변 길이비 ≥ 0.72, 가로세로 1.35~2.35(명함 9:5=1.8 근방)
     · 찌그러진 껍질(반사광이 합쳐진 사각형)은 자동 기각 → 경계선 허프 + 색 에지(Sobel)
       허프 직선으로 다시 찾고, 내부가 종이색인지까지 점수로 검증한다.
     · 실패 시 중앙 9:5 기본 박스 폴백.
   · warpCardQuad(src, quad) : 3×3 투영 변환(DLT 8원 연립방정식) 역매핑 +
     쌍선형 보간으로 반듯한 9:5(1080×600 또는 세로 600×1080) JPEG 를 만든다.
   ========================================================================= */
'use strict';

var CropCard = (function () {
  'use strict';

  var DETECT_MAX = 320;   /* 자동 감지용 축소 이미지 긴 변(px) — v8: 300→320 (꼭짓점 정밀도↑) */
  var WARP_MAX = 1600;    /* 원근 보정용 원본 작업 해상도 상한 */
  var OUT_LONG = 1080;    /* 결과 명함 긴 변(px) — 최대 1200 */
  var RATIO = 9 / 5;      /* 명함 규격 90×50mm = 9:5 */
  var JPEG_Q = 0.88;

  /* 종이 색·질감 분리 파라미터 (0~255 스케일) */
  var PAPER_MIN_CAND = 0.02;   /* 종이 기준색 추정에 필요한 '밝고 매끈한' 후보 비율 */
  var PAPER_TEX_SMOOTH = 14;   /* 매끈(질감 낮음) 판정 임계 — 종이 내부는 대개 0~6 */
  var PAPER_DRB = 11;          /* 기준색과의 R-B 색차 허용 */
  var PAPER_DSAT = 22;         /* 기준색과의 채도차 허용 */
  var PAPER_TEX_REJECT = 16;   /* 질감 높은 픽셀 배제 임계 (색차가 아주 작을 때만 예외) */
  var PAPER_BRIGHT_PAD = 16;   /* 책상(테두리)보다 최소 이만큼 밝아야 종이 */

  /* ------------------------------ 기본 도우미 ------------------------------ */
  function isEl(x) {
    return !!x && typeof x === 'object' && (x.tagName === 'IMG' || x.tagName === 'CANVAS' || typeof x.getContext === 'function');
  }
  function imgSize(img) {
    return { w: img.naturalWidth || img.width || 0, h: img.naturalHeight || img.height || 0 };
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      if (isEl(src)) { resolve(src); return; }
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('이미지를 불러오지 못했습니다')); };
      img.src = String(src || '');
    });
  }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function cross(o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }
  function centroidOf(pts) {
    var x = 0, y = 0;
    for (var i = 0; i < pts.length; i++) { x += pts[i].x; y += pts[i].y; }
    return { x: x / pts.length, y: y / pts.length };
  }
  function shoelace(p) {
    var s = 0;
    for (var i = 0; i < p.length; i++) {
      var q = p[(i + 1) % p.length];
      s += p[i].x * q.y - q.x * p[i].y;
    }
    return s / 2;
  }

  /* ------------------------------ 4꼭짓점 순서 ------------------------------ */
  /* 시계 방향(화면 좌표 y 아래)으로 정렬하고, 가장 좌상단(x+y 최소)을 TL 로 삼는다 */
  function orderQuad(pts) {
    if (!pts || pts.length !== 4) return null;
    var c = centroidOf(pts);
    var arr = pts.map(function (p) { return { x: p.x, y: p.y, ang: Math.atan2(p.y - c.y, p.x - c.x) }; });
    arr.sort(function (a, b) { return a.ang - b.ang; });
    var start = 0, sBest = Infinity;
    for (var i = 0; i < 4; i++) {
      var s = arr[i].x + arr[i].y;
      if (s < sBest) { sBest = s; start = i; }
    }
    var out = [];
    for (var k = 0; k < 4; k++) { var q = arr[(start + k) % 4]; out.push({ x: q.x, y: q.y }); }
    if (shoelace(out) < 0) { var t = out[1]; out[1] = out[3]; out[3] = t; }
    return out;
  }

  /* 중앙 9:5 기본 박스(정규화 좌표) — 자동 감지 실패 시 안전한 폴백 */
  function centeredFallback(W, H) {
    var m = 0.04;
    var maxW = W * (1 - 2 * m), maxH = H * (1 - 2 * m);
    var w = maxW, h = w / RATIO;
    if (h > maxH) { h = maxH; w = h * RATIO; }
    var x0 = (W - w) / 2, y0 = (H - h) / 2;
    return [
      { x: x0 / W, y: y0 / H },
      { x: (x0 + w) / W, y: y0 / H },
      { x: (x0 + w) / W, y: (y0 + h) / H },
      { x: x0 / W, y: (y0 + h) / H }
    ];
  }

  /* ------------------------------ 볼록 껍질 (monotone chain) ------------------------------ */
  function convexHull(pts) {
    if (pts.length < 3) return pts.slice();
    var p = pts.slice().sort(function (a, b) { return a.x === b.x ? a.y - b.y : a.x - b.x; });
    var lower = [], i;
    for (i = 0; i < p.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop();
      lower.push(p[i]);
    }
    var upper = [];
    for (i = p.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop();
      upper.push(p[i]);
    }
    lower.pop(); upper.pop();
    return lower.concat(upper);
  }

  /* 볼록 껍질에서 4꼭짓점 추정: 최원점 A → A에서 가장 먼 B(대각선) →
     대각선 양쪽에서 가장 멀리 떨어진 C·D */
  function quadFromHull(hull) {
    if (!hull || hull.length < 4) return null;
    var c = centroidOf(hull), i;
    var A = 0, best = -1;
    for (i = 0; i < hull.length; i++) {
      var dx = hull[i].x - c.x, dy = hull[i].y - c.y, d = dx * dx + dy * dy;
      if (d > best) { best = d; A = i; }
    }
    var a = hull[A], B = -1; best = -1;
    for (i = 0; i < hull.length; i++) {
      var ex = hull[i].x - a.x, ey = hull[i].y - a.y, d2 = ex * ex + ey * ey;
      if (d2 > best) { best = d2; B = i; }
    }
    if (A === B) return null;
    var b = hull[B];
    var vx = b.x - a.x, vy = b.y - a.y, len = Math.sqrt(vx * vx + vy * vy);
    if (len < 1) return null;
    var nx = -vy / len, ny = vx / len;
    var ci = -1, cBest = 0, di = -1, dBest = 0;
    for (i = 0; i < hull.length; i++) {
      if (i === A || i === B) continue;
      var sd = (hull[i].x - a.x) * nx + (hull[i].y - a.y) * ny;
      if (sd > cBest) { cBest = sd; ci = i; }
      if (-sd > dBest) { dBest = -sd; di = i; }
    }
    if (ci < 0 || di < 0 || cBest < len * 0.04 || dBest < len * 0.04) return null;
    return orderQuad([a, b, hull[ci], hull[di]]);
  }

  function angleAt(p, a, b) {
    var ax = a.x - p.x, ay = a.y - p.y, bx = b.x - p.x, by = b.y - p.y;
    var d = Math.sqrt((ax * ax + ay * ay) * (bx * bx + by * by));
    if (!d) return 0;
    var cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / d));
    return Math.acos(cos) * 180 / Math.PI;
  }

  /* 사각형 계측: 변 길이·내각·마주보는 변 비·가로세로 비·원근 수렴도 k */
  function quadMetrics(q) {
    var s = [dist(q[0], q[1]), dist(q[1], q[2]), dist(q[2], q[3]), dist(q[3], q[0])];
    var angles = [angleAt(q[0], q[1], q[3]), angleAt(q[1], q[2], q[0]), angleAt(q[2], q[3], q[1]), angleAt(q[3], q[0], q[2])];
    var r1 = Math.min(s[0], s[2]) / Math.max(s[0], s[2]);
    var r2 = Math.min(s[1], s[3]) / Math.max(s[1], s[3]);
    var avgW = (s[0] + s[2]) / 2, avgH = (s[1] + s[3]) / 2;
    var aspect = Math.max(avgW, avgH) / Math.min(avgW, avgH);
    var k = Math.max(1 / r1, 1 / r2);
    return { sides: s, angles: angles, r1: r1, r2: r2, aspect: aspect, k: k, avgW: avgW, avgH: avgH };
  }

  /* v8 사각형 제약 — 반사광이 합쳐진 찌그러진 껍질·삼각형은 자동 기각
     · 볼록·시계 방향, 면적 3.5%~92%
     · 마주보는 변 길이비 min/max ≥ 0.72 (두 쌍 모두)
     · 가로세로 비 1.35 ~ 2.35 (명함 9:5 = 1.8 근방, 세로형은 역수라 같은 식)
     · 내각 70°~110° (직사각형 k=1). 기울여 찍은 원근 왜곡(마주보는 변 길이비 k)이 클수록
       허용각을 k에 비례해 조금씩 넓힌다(최대 ±34°) — 실제 사다리꼴 명함은 통과 */
  function validQuad(q, W, H) {
    if (!q || q.length !== 4) return false;
    var i, sign = 0;
    for (i = 0; i < 4; i++) {
      var cr = cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4]);
      var sg = cr > 0 ? 1 : cr < 0 ? -1 : 0;
      if (sg === 0) return false;
      if (!sign) sign = sg; else if (sg !== sign) return false;
    }
    var area = Math.abs(shoelace(q));
    var frac = area / (W * H);
    if (frac < 0.035 || frac > 0.92) return false;
    var m = quadMetrics(q);
    var mn = Math.min(m.sides[0], m.sides[1], m.sides[2], m.sides[3]);
    var mx = Math.max(m.sides[0], m.sides[1], m.sides[2], m.sides[3]);
    if (mn < Math.min(W, H) * 0.04 || mx / mn > 3.6) return false;
    if (m.r1 < 0.72 || m.r2 < 0.72) return false;
    if (m.aspect < 1.35 || m.aspect > 2.35) return false;
    var slack = 20 + 14 * Math.max(0, Math.min(1, m.k - 1));   /* 직사각형 20° → 원근 시 최대 34° */
    for (i = 0; i < 4; i++) {
      if (Math.abs(m.angles[i] - 90) > slack) return false;
    }
    return true;
  }

  /* ------------------------------ 경계선 직선 피팅으로 꼭짓점 미세 보정 ------------------------------ */
  function segDistT(p, a, b) {
    var vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
    if (!l2) return { d: 1e9, t: 0 };
    var t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2;
    var tc = Math.max(0, Math.min(1, t));
    var px = a.x + vx * tc, py = a.y + vy * tc;
    return { d: Math.hypot(p.x - px, p.y - py), t: t };
  }
  function lineIntersect(l1, l2) {
    var det = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(det) < 1e-6) return null;
    var t = ((l2.x - l1.x) * l2.dy - (l2.y - l1.y) * l2.dx) / det;
    return { x: l1.x + l1.dx * t, y: l1.y + l1.dy * t };
  }
  function refineQuad(quad, boundary, W, H) {
    if (!boundary || boundary.length < 40) return quad;
    var diag = Math.sqrt(W * W + H * H);
    var maxDist = Math.max(1.8, diag * 0.012);
    var buckets = [[], [], [], []], i, s;
    for (i = 0; i < boundary.length; i++) {
      var p = boundary[i], best = -1, bestD = maxDist * 1.6;
      for (s = 0; s < 4; s++) {
        var r = segDistT(p, quad[s], quad[(s + 1) % 4]);
        if (r.t < 0.10 || r.t > 0.90) continue;
        if (r.d < bestD) { bestD = r.d; best = s; }
      }
      if (best >= 0) buckets[best].push(p);
    }
    var lines = [];
    for (s = 0; s < 4; s++) {
      var pts = buckets[s];
      if (pts.length < 8) return quad;
      var mx = 0, my = 0;
      for (i = 0; i < pts.length; i++) { mx += pts[i].x; my += pts[i].y; }
      mx /= pts.length; my /= pts.length;
      var cxx = 0, cxy = 0, cyy = 0;
      for (i = 0; i < pts.length; i++) {
        var dx = pts[i].x - mx, dy = pts[i].y - my;
        cxx += dx * dx; cxy += dx * dy; cyy += dy * dy;
      }
      /* 주축 방향(PCA) — 점 구름에 가장 잘 맞는 직선 */
      var theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      lines.push({ x: mx, y: my, dx: Math.cos(theta), dy: Math.sin(theta) });
    }
    var out = [];
    for (i = 0; i < 4; i++) {
      var inter = lineIntersect(lines[(i + 3) % 4], lines[i]);
      if (!inter) return quad;
      if (Math.hypot(inter.x - quad[i].x, inter.y - quad[i].y) > diag * 0.03) return quad;
      out.push(inter);
    }
    out = orderQuad(out);
    if (!out) return quad;
    var a0 = Math.abs(shoelace(quad)), a1 = Math.abs(shoelace(out));
    if (a1 < a0 * 0.88 || a1 > a0 * 1.12) return quad;
    return out;
  }

  /* ------------------------------ 연결 요소 ------------------------------ */
  function largestComponent(mask, W, H) {
    var N = W * H, label = new Int32Array(N), stack = new Int32Array(N);
    var bestId = 0, bestSize = 0, cur = 0, i;
    for (i = 0; i < N; i++) {
      if (!mask[i] || label[i]) continue;
      cur++;
      var top = 0; stack[top++] = i; label[i] = cur;
      var size = 0;
      while (top > 0) {
        var v = stack[--top]; size++;
        var vx = v % W, vy = (v / W) | 0;
        if (vx > 0 && mask[v - 1] && !label[v - 1]) { label[v - 1] = cur; stack[top++] = v - 1; }
        if (vx < W - 1 && mask[v + 1] && !label[v + 1]) { label[v + 1] = cur; stack[top++] = v + 1; }
        if (vy > 0 && mask[v - W] && !label[v - W]) { label[v - W] = cur; stack[top++] = v - W; }
        if (vy < H - 1 && mask[v + W] && !label[v + W]) { label[v + W] = cur; stack[top++] = v + W; }
      }
      if (size > bestSize) { bestSize = size; bestId = cur; }
    }
    return { id: bestId, size: bestSize, labels: label };
  }
  function median(arr) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    var m = a.length >> 1;
    return (a.length % 2) ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  /* ------------------------------ v8 색·질감 특징 ------------------------------ */
  /* lum: 밝기 · sat: 채도(max-min) · rb: R-B(따뜻함) · tex: 고주파 질감(좌우+상하 밝기차) */
  function buildFeatures(data, W, H) {
    var N = W * H;
    var lum = new Float32Array(N), sat = new Float32Array(N), rb = new Float32Array(N), tex = new Float32Array(N);
    var i, x, y;
    for (i = 0; i < N; i++) {
      var o = i * 4, r = data[o], g = data[o + 1], b = data[o + 2];
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      var mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      var mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      sat[i] = mx - mn; rb[i] = r - b;
    }
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        var xl = x > 0 ? i - 1 : i, xr = x < W - 1 ? i + 1 : i;
        var yu = y > 0 ? i - W : i, yd = y < H - 1 ? i + W : i;
        tex[i] = Math.abs(lum[xr] - lum[xl]) + Math.abs(lum[yd] - lum[yu]);
      }
    }
    return { lum: lum, sat: sat, rb: rb, tex: tex };
  }

  /* 테두리 띠의 '중앙값' RGB — 반사광 한쪽에 치우쳐도 책상(배경)색을 안정적으로 추정 */
  function borderColor(data, W, H) {
    var band = Math.max(2, Math.round(Math.min(W, H) * 0.025));
    var rr = [], gg = [], bb = [], x, y, o;
    for (y = 0; y < H; y++) {
      var edgeRow = (y < band || y >= H - band);
      for (x = 0; x < W; x++) {
        if (!edgeRow && x >= band && x < W - band) continue;
        o = (y * W + x) * 4;
        rr.push(data[o]); gg.push(data[o + 1]); bb.push(data[o + 2]);
      }
    }
    var r = median(rr), g = median(gg), b = median(bb);
    return {
      r: r, g: g, b: b,
      lum: 0.299 * r + 0.587 * g + 0.114 * b,
      sat: Math.max(r, g, b) - Math.min(r, g, b),
      rb: r - b
    };
  }

  /* 종이 기준색 추정 — '배경보다 밝고 질감이 낮은(매끈한)' 픽셀들의 R-B 히스토그램 최빈값.
     조명 반사광(질감 높음·따뜻함)과 글자·그림자는 후보에서 빠지므로 종이 자체 색이 잡힌다.
     allowed: 사진 영역만 고려할 때 쓰는 0/1 배열(없으면 전체). 후보가 너무 적으면 null. */
  function estimatePaperRef(data, feats, W, H, bgLum, allowed) {
    var N = W * H, lum = feats.lum, sat = feats.sat, rb = feats.rb, tex = feats.tex;
    var cand = new Uint8Array(N), candN = 0, i;
    for (i = 0; i < N; i++) {
      if (allowed && !allowed[i]) continue;
      if (lum[i] <= bgLum + 20) continue;
      if (tex[i] >= PAPER_TEX_SMOOTH) continue;
      cand[i] = 1; candN++;
    }
    if (candN < N * PAPER_MIN_CAND) return null;
    /* R-B 히스토그램(폭 4) → 이웃 가중 최빈 구간 */
    var BINS = 128, hist = new Int32Array(BINS), b;
    for (i = 0; i < N; i++) {
      if (!cand[i]) continue;
      b = Math.floor((rb[i] + 256) / 4);
      if (b < 0) b = 0; else if (b >= BINS) b = BINS - 1;
      hist[b]++;
    }
    var bestK = 0, bestV = -1;
    for (var k = 0; k < BINS; k++) {
      var v = hist[k] * 2 + (k > 0 ? hist[k - 1] : 0) + (k < BINS - 1 ? hist[k + 1] : 0);
      if (v > bestV) { bestV = v; bestK = k; }
    }
    var center = bestK * 4 - 256 + 2;
    var rr = [], gg = [], bb = [], selN = 0;
    for (i = 0; i < N; i++) {
      if (!cand[i]) continue;
      if (Math.abs(rb[i] - center) > 6) continue;
      var o = i * 4;
      rr.push(data[o]); gg.push(data[o + 1]); bb.push(data[o + 2]); selN++;
    }
    if (selN < candN * 0.08 || selN < 24) {
      rr = []; gg = []; bb = [];
      for (i = 0; i < N; i++) {
        if (!cand[i]) continue;
        var o2 = i * 4;
        rr.push(data[o2]); gg.push(data[o2 + 1]); bb.push(data[o2 + 2]);
      }
    }
    var r = median(rr), g = median(gg), bl = median(bb);
    var pLum = 0.299 * r + 0.587 * g + 0.114 * bl;
    if (pLum - bgLum < 16) return null;
    return {
      r: r, g: g, b: bl, lum: pLum,
      sat: Math.max(r, g, bl) - Math.min(r, g, bl),
      rb: r - bl
    };
  }

  /* 종이 마스크 — 기준색과의 색차(R-B·채도) + 책상 대비 밝기 + 질감 배제.
     반사광은 색이 종이와 다르거나(따뜻함/R-B·채도) 질감이 높아 배제된다.
     완전히 하얗게 포화돼 색차가 거의 없는 픽셀(dRB≤4)만 질감 예외. */
  function buildPaperMask(feats, W, H, bgLum, pref, allowed) {
    var N = W * H, lum = feats.lum, sat = feats.sat, rb = feats.rb, tex = feats.tex;
    var mask = new Uint8Array(N), i;
    for (i = 0; i < N; i++) {
      if (allowed && !allowed[i]) continue;
      if (lum[i] <= bgLum + PAPER_BRIGHT_PAD) continue;
      if (lum[i] < pref.lum - 70) continue;
      var drb = Math.abs(rb[i] - pref.rb);
      if (drb > PAPER_DRB) continue;
      if (Math.abs(sat[i] - pref.sat) > PAPER_DSAT) continue;
      if (tex[i] > PAPER_TEX_REJECT && drb > 4) continue;
      mask[i] = 1;
    }
    return mask;
  }

  /* ------------------------------ 경계선 피트 점수 · 허프 직선 검색 ------------------------------ */
  /* 경계점이 사각형 네 변에 가까운 비율 — 꼭짓점이 명함인지(배경·그림자·반사광이 섞였는지) 판단 */
  function quadCoverage(quad, bpts, tol) {
    if (!bpts || !bpts.length) return 0;
    var hit = 0, i, s;
    for (i = 0; i < bpts.length; i++) {
      var p = bpts[i], best = 1e9;
      for (s = 0; s < 4; s++) {
        var r = segDistT(p, quad[s], quad[(s + 1) % 4]);
        if (r.d < best) best = r.d;
      }
      if (best <= tol) hit++;
    }
    return hit / bpts.length;
  }
  /* 사각형 내부(u,v 0.14~0.86 격자)가 종이색인 비율 — 반사광·나뭇결이 섞인 후보를 거른다 */
  function interiorPaperFrac(q, feats, pref, bgLum) {
    var lum = feats.lum, rb = feats.rb, sat = feats.sat, W = feats.W, hit = 0, tot = 0;
    var K = 6, u, v;
    for (v = 0; v < K; v++) {
      var tv = 0.14 + (0.72 * v) / (K - 1);
      for (u = 0; u < K; u++) {
        var tu = 0.14 + (0.72 * u) / (K - 1);
        var top = { x: q[0].x + (q[1].x - q[0].x) * tu, y: q[0].y + (q[1].y - q[0].y) * tu };
        var bot = { x: q[3].x + (q[2].x - q[3].x) * tu, y: q[3].y + (q[2].y - q[3].y) * tu };
        var px = top.x + (bot.x - top.x) * tv, py = top.y + (bot.y - top.y) * tv;
        var xi = Math.max(0, Math.min(feats.W - 1, px | 0)), yi = Math.max(0, Math.min(feats.H - 1, py | 0));
        var idx = yi * W + xi, i4 = idx * 4;
        tot++;
        var r = feats.data[i4], g = feats.data[i4 + 1], b = feats.data[i4 + 2];
        if (feats.lum[idx] <= bgLum + PAPER_BRIGHT_PAD) continue;
        if (Math.abs(rb[idx] - pref.rb) > PAPER_DRB + 4) continue;
        if (Math.abs(sat[idx] - pref.sat) > PAPER_DSAT + 6) continue;
        hit++;
      }
    }
    return tot ? hit / tot : 0;
  }
  function lineFromThetaRho(thetaDeg, rho) {
    var th = thetaDeg * Math.PI / 180;
    var a = Math.cos(th), b = Math.sin(th), c = -rho;
    if (a < -1e-9 || (Math.abs(a) <= 1e-9 && b < 0)) { a = -a; b = -b; c = -c; }
    return { a: a, b: b, c: c };
  }
  function intersectLines(l1, l2) {
    var det = l1.a * l2.b - l2.a * l1.b;
    if (Math.abs(det) < 0.04) return null;   /* 거의 평행한 두 선은 교점을 쓰지 않는다(너무 먼 교점 방지) */
    var x = (l1.b * l2.c - l2.b * l1.c) / det;
    var y = (l2.a * l1.c - l1.a * l2.c) / det;
    return { x: x, y: y };
  }
  /* 직선 후보(허프)로 가장 잘 맞는 사각형 4개를 고른다.
     bpts: 점 구름(경계점 또는 색 에지점), compArea: 마스크 구성요소 면적.
     opt.checkPaper=true 이면 내부가 종이색인 비율까지 점수에 반영한다. */
  function houghQuad(bpts, compArea, W, H, opt) {
    opt = opt || {};
    if (!bpts || bpts.length < 40) return null;
    var thetaN = 180, diag = Math.sqrt(W * W + H * H);
    var rhoMax = Math.ceil(diag), nRho = rhoMax * 2 + 1;
    var acc = new Int32Array(thetaN * nRho);
    var cosT = new Float32Array(thetaN), sinT = new Float32Array(thetaN), t, i;
    for (t = 0; t < thetaN; t++) { var th = t * Math.PI / 180; cosT[t] = Math.cos(th); sinT[t] = Math.sin(th); }
    var stride = bpts.length > 5000 ? Math.ceil(bpts.length / 5000) : 1;
    for (i = 0; i < bpts.length; i += stride) {
      var p = bpts[i];
      for (t = 0; t < thetaN; t++) {
        var ri = Math.round(p.x * cosT[t] + p.y * sinT[t]) + rhoMax;
        if (ri >= 0 && ri < nRho) acc[t * nRho + ri]++;
      }
    }
    var votes = Math.ceil(bpts.length / stride);
    var minVotes = Math.max(10, Math.round(Math.min(W, H) * 0.055 * Math.min(1, votes / Math.max(1, bpts.length))));
    if (opt.edgeMode) minVotes = Math.max(9, Math.round(Math.min(W, H) * 0.045));
    var peaks = [];
    for (t = 0; t < thetaN; t++) {
      var base = t * nRho;
      for (var r = 1; r < nRho - 1; r++) {
        var v = acc[base + r];
        if (v >= minVotes && v >= acc[base + r - 1] && v >= acc[base + r + 1]) peaks.push({ theta: t, rho: r - rhoMax, v: v });
      }
    }
    if (peaks.length < 4) return null;
    peaks.sort(function (a, b) { return b.v - a.v; });
    var maxLines = opt.edgeMode ? 18 : 16;
    var lines = [];
    for (i = 0; i < peaks.length && lines.length < maxLines; i++) {
      var L = lineFromThetaRho(peaks[i].theta, peaks[i].rho);
      var dup = false;
      for (var k = 0; k < lines.length; k++) {
        var M = lines[k];
        if ((L.a * M.a + L.b * M.b) > 0.975 && Math.abs(L.c - M.c) < 5) { dup = true; break; }
      }
      if (!dup) lines.push(L);
    }
    var n = lines.length;
    if (n < 4) return null;
    var tol = Math.max(2.2, diag * 0.009);
    var best = null, bestScore = -1;
    var pairings = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]];
    var areaLo = compArea * (opt.edgeMode ? 0.45 : 0.55), areaHi = compArea * (opt.edgeMode ? 1.65 : 1.50);
    for (i = 0; i < n; i++) for (var j = i + 1; j < n; j++) for (var k2 = j + 1; k2 < n; k2++) for (var l = k2 + 1; l < n; l++) {
      var set = [lines[i], lines[j], lines[k2], lines[l]];
      for (var pi = 0; pi < 3; pi++) {
        var pr = pairings[pi];
        var A = set[pr[0]], B = set[pr[1]], C = set[pr[2]], D = set[pr[3]];
        var p1 = intersectLines(A, C), p2 = intersectLines(A, D), p3 = intersectLines(B, D), p4 = intersectLines(B, C);
        if (!p1 || !p2 || !p3 || !p4) continue;
        var q = orderQuad([p1, p2, p3, p4]);
        if (!q) continue;
        if (!validQuad(q, W, H)) continue;
        var area = Math.abs(shoelace(q));
        if (area < areaLo || area > areaHi) continue;
        var oob = false;
        for (var c = 0; c < 4; c++) {
          if (q[c].x < -W * 0.02 || q[c].x > W * 1.02 || q[c].y < -H * 0.02 || q[c].y > H * 1.02) { oob = true; break; }
        }
        if (oob) continue;
        var cov = quadCoverage(q, bpts, tol);
        if (opt.edgeMode) cov = sideSupport(q, bpts, tol);
        var sc = cov - 0.22 * Math.abs(Math.log(area / compArea));
        if (opt.edgeMode && opt.scorePaper) sc += 0.55 * opt.scorePaper(q);
        if (!opt.edgeMode) {
          /* 내각·변 비가 70~110°/0.72 에 더 가까울수록 약하게 가점 */
          var m = quadMetrics(q), pen = 0;
          for (c = 0; c < 4; c++) pen += Math.max(0, Math.abs(m.angles[c] - 90) - 20) / 150;
          sc -= pen;
        }
        if (sc > bestScore) { bestScore = sc; best = q; }
      }
    }
    return best;
  }

  /* 사각형 네 변을 따라 샘플점을 찍어 근처(±tol)에 에지점이 있는 비율 — 에지 허프 후보 점수 */
  function sideSupport(q, epts, tol) {
    if (!epts || !epts.length) return 0;
    var tol2 = tol * tol, hit = 0, tot = 0, s, i, j;
    var SAMP = 20;
    for (s = 0; s < 4; s++) {
      var a = q[s], b = q[(s + 1) % 4];
      for (var k = 1; k < SAMP; k++) {
        var t = k / SAMP;
        var x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        tot++;
        for (j = 0; j < epts.length; j++) {
          var dx = epts[j].x - x, dy = epts[j].y - y;
          if (dx * dx + dy * dy <= tol2) { hit++; break; }
        }
      }
    }
    return tot ? hit / tot : 0;
  }

  /* 색 에지 강도 지도(Sobel 유사): 밝기 + 0.9·(R-B) 그래디언트. 종이↔반사광 경계처럼
     밝기차가 작아도 색차가 큰 경계를 잡는다. */
  function buildEdgeMap(feats, W, H) {
    var N = W * H, lum = feats.lum, rb = feats.rb;
    var E = new Float32Array(N), i, x, y;
    for (y = 1; y < H - 1; y++) {
      for (x = 1; x < W - 1; x++) {
        i = y * W + x;
        var gxL = lum[i + 1] - lum[i - 1], gyL = lum[i + W] - lum[i - W];
        var gxR = rb[i + 1] - rb[i - 1], gyR = rb[i + W] - rb[i - W];
        E[i] = Math.sqrt(gxL * gxL + gyL * gyL) + 0.9 * Math.sqrt(gxR * gxR + gyR * gyR);
      }
    }
    return E;
  }
  function edgePoints(E, W, H) {
    var pts = [], i, x, y, thr = 26;
    for (y = 1; y < H - 1; y++) {
      for (x = 1; x < W - 1; x++) {
        i = y * W + x;
        var g = E[i];
        if (g < thr) continue;
        if (g < E[i - 1] || g < E[i + 1] || g < E[i - W] || g < E[i + W]) continue;
        pts.push({ x: x + 0.5, y: y + 0.5, g: g });
      }
    }
    if (pts.length > 4500) {
      pts.sort(function (a, b) { return b.g - a.g; });
      pts = pts.slice(0, 4500);
    }
    return pts;
  }

  /* v8 꼭짓점 에지 스냅 — 마스크 경계는 가장자리 안티앨리어스·질감 배제 때문에 실제 종이
     테두리보다 1~2px 안쪽에 생긴다. 사각형 네 변의 수직 방향으로 색 에지 최대점을 찾아
     직선을 다시 피팅(서브픽셀 포물선 보정)해 꼭짓점을 실제 명함 테두리에 붙인다. */
  function snapQuadToEdges(quad, E, W, H) {
    if (!quad || !E) return quad;
    var diag = Math.sqrt(W * W + H * H);
    var R = Math.max(2, Math.round(diag * 0.014));
    var maxMove = diag * 0.03;
    function sampleE(x, y) {
      /* E[i] 는 픽셀 중심(i+0.5, j+0.5) 기준 → 반픽셀 보정 후 쌍선형 보간 */
      var ux = x - 0.5, uy = y - 0.5;
      var x0 = Math.floor(ux), y0 = Math.floor(uy);
      if (x0 < 1 || y0 < 1 || x0 >= W - 2 || y0 >= H - 2) return 0;
      var fx = ux - x0, fy = uy - y0;
      var k = y0 * W + x0;
      return E[k] * (1 - fx) * (1 - fy) + E[k + 1] * fx * (1 - fy) + E[k + W] * (1 - fx) * fy + E[k + W + 1] * fx * fy;
    }
    var lines = [], s, k;
    var cc = centroidOf(quad);
    /* 에지 선을 안쪽으로 살짝(0.5px) 들여 놓는다 — 워프 가장자리 픽셀이 배경과 섞인
       안티앨리어스 경계를 물지 않고 종이 내부를 샘플링하도록 */
    var inset = Math.max(0.45, diag * 0.0015);
    for (s = 0; s < 4; s++) {
      var a = quad[s], b = quad[(s + 1) % 4];
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
      if (len < 6) return quad;
      var ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
      var pts = [], Ns = 26;
      for (k = 0; k < Ns; k++) {
        var t = 0.10 + 0.80 * (k + 0.5) / Ns;
        var sx = a.x + dx * t, sy = a.y + dy * t;
        var bestO = 0, bestV = -1, vals = [];
        for (var o = -R; o <= R; o++) {
          var v = sampleE(sx + nx * o, sy + ny * o);
          vals.push(v);
          if (v > bestV) { bestV = v; bestO = o; }
        }
        if (bestV < 18) continue;
        var off = bestO, ii = bestO + R;
        if (ii > 0 && ii < vals.length - 1) {
          var v0 = vals[ii - 1], v1 = vals[ii], v2 = vals[ii + 1], den = v0 - 2 * v1 + v2;
          if (Math.abs(den) > 1e-6) off += 0.5 * (v0 - v2) / den;
        }
        pts.push({ x: sx + nx * off, y: sy + ny * off });
      }
      if (pts.length < 8) return quad;
      var mx = 0, my = 0;
      for (k = 0; k < pts.length; k++) { mx += pts[k].x; my += pts[k].y; }
      mx /= pts.length; my /= pts.length;
      var cxx = 0, cxy = 0, cyy = 0;
      for (k = 0; k < pts.length; k++) {
        var ex = pts[k].x - mx, ey = pts[k].y - my;
        cxx += ex * ex; cxy += ex * ey; cyy += ey * ey;
      }
      var theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      var ldx = Math.cos(theta), ldy = Math.sin(theta);
      var lnx = -ldy, lny = ldx;
      if ((cc.x - mx) * lnx + (cc.y - my) * lny < 0) { lnx = -lnx; lny = -lny; }
      lines.push({ x: mx + lnx * inset, y: my + lny * inset, dx: ldx, dy: ldy });
    }
    var out = [];
    for (k = 0; k < 4; k++) {
      var inter = lineIntersect(lines[(k + 3) % 4], lines[k]);
      if (!inter) return quad;
      if (Math.hypot(inter.x - quad[k].x, inter.y - quad[k].y) > maxMove) return quad;
      out.push(inter);
    }
    out = orderQuad(out);
    if (!out) return quad;
    var a0 = Math.abs(shoelace(quad)), a1 = Math.abs(shoelace(out));
    if (a1 < a0 * 0.82 || a1 > a0 * 1.25) return quad;
    return out;
  }

  /* ------------------------------ 자동 감지 ------------------------------ */
  function detectFromImage(img) {
    var sz = imgSize(img), nw = sz.w, nh = sz.h;
    if (!nw || !nh) return { found: false, quad: null, width: 0, height: 0 };
    var scale = Math.min(1, DETECT_MAX / Math.max(nw, nh));
    var W = Math.max(8, Math.round(nw * scale)), H = Math.max(8, Math.round(nh * scale));
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, H);
    var data = ctx.getImageData(0, 0, W, H).data;
    var N = W * H, x, y, i;
    var fallback = centeredFallback(W, H);

    /* 1) 공통 특징: 밝기·채도·R-B·질감 */
    var feats = buildFeatures(data, W, H);
    feats.data = data; feats.W = W; feats.H = H;

    /* 2) 배경색 추정 — 가장자리 띠의 중앙값 (나무 책상 등) */
    var bg = borderColor(data, W, H);
    var bgLum = bg.lum, bgSat = bg.sat;

    /* 3) 종이 마스크 (v8)
       - 기본: 테두리(책상)보다 밝고, '밝고 매끈한 픽셀의 최빈 색'인 종이 기준색과
         색차(R-B·채도)가 작고 질감이 낮은 픽셀. → 조명 반사광(따뜻·질감) 배제.
       - 예외: 테두리가 흰 UI 여백/흰 바탕이면(밝고 저채도) 그 안의 사진(책상) 영역을 먼저 찾고,
         사진 영역 테두리에서 책상색을 추정한 뒤 사진 영역 안에서 같은 방식으로 종이를 찾는다. */
    var mask = null, label = null, bestId = 0, bestSize = 0, pref = null;
    var refLum = bgLum;
    var paperBorder = (bgLum > 205 && bgSat < 22);
    if (paperBorder) {
      var diffMask = new Uint8Array(N);
      for (i = 0; i < N; i++) {
        var pi = i * 4;
        var dr = data[pi] - bg.r, dg = data[pi + 1] - bg.g, db = data[pi + 2] - bg.b;
        if (Math.sqrt(dr * dr + dg * dg + db * db) > 46) diffMask[i] = 1;
      }
      var photoComp = largestComponent(diffMask, W, H);
      if (photoComp.id && photoComp.size / N >= 0.12) {
        /* 사진 영역(책상)의 테두리 띠에서 책상 색 추정 (중앙값)
           — 화면 캡처의 흰 UI 여백·회색 패널은 diffMask 로 이미 제외된다 */
        var pMinX = W, pMaxX = 0, pMinY = H, pMaxY = 0;
        for (i = 0; i < N; i++) {
          if (photoComp.labels[i] !== photoComp.id) continue;
          var px0 = i % W, py0 = (i / W) | 0;
          if (px0 < pMinX) pMinX = px0; if (px0 > pMaxX) pMaxX = px0;
          if (py0 < pMinY) pMinY = py0; if (py0 > pMaxY) pMaxY = py0;
        }
        var ringW = Math.max(3, Math.round(Math.min(W, H) * 0.035));
        var rr = [], gg = [], bb = [], step = (N > 60000) ? 2 : 1;
        for (i = 0; i < N; i += step) {
          if (photoComp.labels[i] !== photoComp.id) continue;
          var px1 = i % W, py1 = (i / W) | 0;
          var inRing = (px1 < pMinX + ringW || px1 > pMaxX - ringW || py1 < pMinY + ringW || py1 > pMaxY - ringW);
          if (!inRing) continue;
          var lum0 = feats.lum[i], sat0 = feats.sat[i];
          if (lum0 < 238 && sat0 >= 14) {
            var qi = i * 4;
            rr.push(data[qi]); gg.push(data[qi + 1]); bb.push(data[qi + 2]);
          }
        }
        if (rr.length >= 30) {
          var dR = median(rr), dG = median(gg), dB = median(bb);
          var deskLum = 0.299 * dR + 0.587 * dG + 0.114 * dB;
          var deskSat = Math.max(dR, dG, dB) - Math.min(dR, dG, dB);
          if (deskLum < 226 && deskSat >= 24) {
            var allowed = new Uint8Array(N);
            for (i = 0; i < N; i++) if (photoComp.labels[i] === photoComp.id) allowed[i] = 1;
            var prefB = estimatePaperRef(data, feats, W, H, deskLum, allowed);
            if (prefB) {
              var pm = buildPaperMask(feats, W, H, deskLum, prefB, allowed);
              var pc = largestComponent(pm, W, H);
              if (pc.id && pc.size / N >= 0.035) {
                mask = pm; label = pc.labels; bestId = pc.id; bestSize = pc.size;
                refLum = deskLum; pref = prefB;
              }
            }
          }
        }
      }
    }
    if (!mask) {
      pref = estimatePaperRef(data, feats, W, H, bgLum, null);
      if (!pref) {
        return { found: false, quad: fallback, width: nw, height: nh, area: 0, reason: 'paper' };
      }
      mask = buildPaperMask(feats, W, H, bgLum, pref, null);
      var cc = largestComponent(mask, W, H);
      bestId = cc.id; bestSize = cc.size; label = cc.labels;
      refLum = bgLum;
    }

    var frac = bestSize / N;
    if (bestId === 0 || frac < 0.035 || frac > 0.92) {
      return { found: false, quad: fallback, width: nw, height: nh, area: frac, reason: 'area' };
    }

    /* 4) 밝기 대비 확인 + 경계점 수집 */
    var sumLum = 0, cnt = 0;
    for (i = 0; i < N; i++) {
      if (label[i] === bestId) { sumLum += feats.lum[i]; cnt++; }
    }
    if (cnt === 0 || (sumLum / cnt) - refLum < 20) {
      return { found: false, quad: fallback, width: nw, height: nh, area: frac, reason: 'contrast' };
    }
    var boundary = [];
    /* 컴포넌트 바깥(이미지 테두리에서 연결된 비-컴포넌트 영역)에 맞닿은 픽셀만 바깥 경계로 사용 — 글자·구멍은 제외 */
    var outside = new Uint8Array(N);
    var ostack = new Int32Array(N), otop = 0;
    for (i = 0; i < N; i++) {
      var ox = i % W, oy = (i / W) | 0;
      if (label[i] === bestId || outside[i]) continue;
      if (ox === 0 || oy === 0 || ox === W - 1 || oy === H - 1) { outside[i] = 1; ostack[otop++] = i; }
    }
    while (otop > 0) {
      var ov = ostack[--otop], ovx = ov % W, ovy = (ov / W) | 0;
      if (ovx > 0 && label[ov - 1] !== bestId && !outside[ov - 1]) { outside[ov - 1] = 1; ostack[otop++] = ov - 1; }
      if (ovx < W - 1 && label[ov + 1] !== bestId && !outside[ov + 1]) { outside[ov + 1] = 1; ostack[otop++] = ov + 1; }
      if (ovy > 0 && label[ov - W] !== bestId && !outside[ov - W]) { outside[ov - W] = 1; ostack[otop++] = ov - W; }
      if (ovy < H - 1 && label[ov + W] !== bestId && !outside[ov + W]) { outside[ov + W] = 1; ostack[otop++] = ov + W; }
    }
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        var id = y * W + x;
        if (label[id] !== bestId) continue;
        var edge = (x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
          outside[id - 1] || outside[id + 1] || outside[id - W] || outside[id + W]);
        if (edge) boundary.push({ x: x + 0.5, y: y + 0.5 });
      }
    }

    /* 5) 꼭짓점 추정 + 미세 보정 + v8 타당성 검사.
       · 볼록 껍질 사각형이 v8 제약(각도·변 비·가로세로)에 맞고 경계를 잘 덮으면 채택
       · 아니면(찌그러진 껍질) 경계 허프 직선 → 색 에지(Sobel) 허프 직선 순으로 다시 찾는다 */
    var diag = Math.sqrt(W * W + H * H);
    var covTol = Math.max(2.4, diag * 0.010);
    var metric = function (q, bpts, tol, useEdge) {
      if (!q) return -1;
      var cov = useEdge ? sideSupport(q, bpts, tol) : quadCoverage(q, bpts, tol);
      var area = Math.abs(shoelace(q));
      var paperF = interiorPaperFrac(q, feats, pref, refLum);
      return cov * 0.62 + paperF * 0.38 - 0.20 * Math.abs(Math.log(area / bestSize + 1e-9));
    };
    var hull = convexHull(boundary);
    var quad = quadFromHull(hull);
    if (quad) {
      var rq = refineQuad(quad, boundary, W, H);
      if (rq) quad = rq;
    }
    var okHull = !!(quad && validQuad(quad, W, H));
    var covHull = okHull ? quadCoverage(quad, boundary, covTol) : 0;
    var scoreHull = okHull ? metric(quad, boundary, covTol, false) : -1;
    var method = okHull ? 'hull' : 'none';
    var covFinal = covHull, scoreFinal = scoreHull;

    if (!okHull || covHull < 0.92) {
      var hq = houghQuad(boundary, bestSize, W, H, { edgeMode: false });
      if (hq) {
        var rhq = refineQuad(hq, boundary, W, H);
        var hqUse = (rhq && validQuad(rhq, W, H)) ? rhq : hq;
        var scHq = metric(hqUse, boundary, covTol, false);
        if (scHq > scoreFinal + (okHull ? 0.02 : -1)) {
          quad = hqUse; okHull = true; method = 'houghBoundary'; scoreFinal = scHq;
          covFinal = quadCoverage(hqUse, boundary, covTol);
        }
      }
    }
    /* 색 에지 허프 — 마스크가 반사광을 완전히 못 떼어낸 경우에도 실제 명함 4변을 찾는다 */
    var E = null;
    if (!okHull || covFinal < 0.86) {
      E = buildEdgeMap(feats, W, H);
      var epts = edgePoints(E, W, H);
      var eArea = bestSize;
      var ehq = houghQuad(epts, eArea, W, H, {
        edgeMode: true,
        scorePaper: function (q) { return interiorPaperFrac(q, feats, pref, refLum); }
      });
      if (ehq) {
        var rehq = refineQuad(ehq, boundary, W, H);
        var ehqUse = (rehq && validQuad(rehq, W, H) && quadCoverage(rehq, boundary, covTol) > quadCoverage(ehq, boundary, covTol)) ? rehq : ehq;
        var scEhq = metric(ehqUse, boundary, covTol, false) * 0.5 + sideSupport(ehqUse, epts, covTol * 1.3) * 0.5;
        if (!okHull || scEhq > scoreFinal + 0.02) {
          quad = ehqUse; okHull = true; method = 'houghEdge'; scoreFinal = scEhq;
          covFinal = quadCoverage(ehqUse, boundary, covTol);
        }
      }
    }
    /* v8 꼭짓점 에지 스냅: 마스크 경계의 안쪽 치우침(1~2px)을 실제 색 에지에 맞춘다 */
    if (okHull && quad && validQuad(quad, W, H)) {
      if (!E) E = buildEdgeMap(feats, W, H);
      var snapped = snapQuadToEdges(quad, E, W, H);
      if (snapped && validQuad(snapped, W, H)) {
        var covS = quadCoverage(snapped, boundary, covTol);
        var covB = quadCoverage(quad, boundary, covTol);
        if (covS >= covB - 0.06) quad = snapped;
      }
      if (!quad || !validQuad(quad, W, H)) {
        return { found: false, quad: fallback, width: nw, height: nh, area: frac, reason: 'shape' };
      }
    }
    var norm = quad.map(function (pt) { return { x: pt.x / W, y: pt.y / H }; });
    return { found: true, quad: norm, width: nw, height: nh, area: frac, quadArea: Math.abs(shoelace(norm)), method: method, coverage: covFinal, reason: 'ok' };
  }

  function detectCardQuad(src) {
    return loadImage(src).then(function (img) {
      var res = detectFromImage(img);
      if (!res.quad) {
        var sz = imgSize(img);
        res.quad = centeredFallback(sz.w || 1, sz.h || 1);
        res.found = false;
      }
      return res;
    });
  }

  /* ------------------------------ 호모그래피 (DLT) ------------------------------ */
  function solveLinear(A, b, n) {
    var col, r;
    for (col = 0; col < n; col++) {
      var piv = col;
      for (r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      if (Math.abs(A[piv][col]) < 1e-12) return null;
      if (piv !== col) {
        var tmp = A[piv]; A[piv] = A[col]; A[col] = tmp;
        var tb = b[piv]; b[piv] = b[col]; b[col] = tb;
      }
      for (r = 0; r < n; r++) {
        if (r === col) continue;
        var f = A[r][col] / A[col][col];
        if (!f) continue;
        for (var c = col; c < n; c++) A[r][c] -= f * A[col][c];
        b[r] -= f * b[col];
      }
    }
    var x = new Array(n);
    for (var k = 0; k < n; k++) x[k] = b[k] / A[k][k];
    return x;
  }
  /* from 4점 → to 4점으로 옮기는 3×3 투영 행렬 (길이 9 배열) */
  function solveHomography(from, to) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var x = from[i].x, y = from[i].y, u = to[i].x, v = to[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var h = solveLinear(A, b, 8);
    if (!h) return null;
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }

  /* ------------------------------ 원근 보정 워프 ------------------------------ */
  function warpImage(img, quadN, opts) {
    opts = opts || {};
    var sz = imgSize(img), nw = sz.w, nh = sz.h;
    if (!nw || !nh) throw new Error('이미지 크기를 알 수 없습니다');
    if (!quadN || quadN.length !== 4) throw new Error('명함 영역이 올바르지 않습니다');
    var scale = Math.min(1, WARP_MAX / Math.max(nw, nh));
    var sw = Math.max(2, Math.round(nw * scale)), sh = Math.max(2, Math.round(nh * scale));
    var sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
    var sctx = sc.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(img, 0, 0, sw, sh);
    var sd = sctx.getImageData(0, 0, sw, sh).data;

    var sq = quadN.map(function (p) { return { x: p.x * sw, y: p.y * sh }; });
    sq = orderQuad(sq) || sq;
    var topLen = dist(sq[0], sq[1]), bottomLen = dist(sq[3], sq[2]);
    var leftLen = dist(sq[0], sq[3]), rightLen = dist(sq[1], sq[2]);
    var avgW = (topLen + bottomLen) / 2, avgH = (leftLen + rightLen) / 2;
    var longSide = Math.min(1200, opts.longSide || OUT_LONG);
    var ow, oh;
    if (avgW >= avgH) { ow = longSide; oh = Math.round(longSide / RATIO); }
    else { oh = longSide; ow = Math.round(longSide / RATIO); }

    /* 결과 직사각형 → 원본 4점으로 가는 역방향 호모그래피 */
    var dstQ = [{ x: 0, y: 0 }, { x: ow, y: 0 }, { x: ow, y: oh }, { x: 0, y: oh }];
    var Hm = solveHomography(dstQ, sq);
    if (!Hm) throw new Error('원근 변환을 계산하지 못했습니다');

    var oc = document.createElement('canvas'); oc.width = ow; oc.height = oh;
    var octx = oc.getContext('2d');
    var out = octx.createImageData(ow, oh);
    var od = out.data;
    var a = Hm[0], b = Hm[1], c = Hm[2], d = Hm[3], e = Hm[4], f = Hm[5], g = Hm[6], h = Hm[7];
    var maxX = sw - 1, maxY = sh - 1, oi = 0;
    for (var y = 0; y < oh; y++) {
      var yy = y + 0.5;
      for (var x = 0; x < ow; x++) {
        var xx = x + 0.5;
        var den = g * xx + h * yy + 1;
        if (!den) den = 1e-9;
        var ux = (a * xx + b * yy + c) / den - 0.5;
        var vy = (d * xx + e * yy + f) / den - 0.5;
        if (ux < 0) ux = 0; else if (ux > maxX) ux = maxX;
        if (vy < 0) vy = 0; else if (vy > maxY) vy = maxY;
        var x0 = ux | 0, y0 = vy | 0;
        var x1 = x0 < maxX ? x0 + 1 : x0;
        var y1 = y0 < maxY ? y0 + 1 : y0;
        var fx = ux - x0, fy = vy - y0;
        var i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
        var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        od[oi] = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
        od[oi + 1] = sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11;
        od[oi + 2] = sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11;
        od[oi + 3] = 255;
        oi += 4;
      }
    }
    octx.putImageData(out, 0, 0);
    return {
      dataUrl: oc.toDataURL('image/jpeg', opts.quality || JPEG_Q),
      width: ow, height: oh, ratio: ow / oh
    };
  }

  function warpCardQuad(src, quadN, opts) {
    return loadImage(src).then(function (img) { return warpImage(img, quadN, opts); });
  }

  /* 자동 감지 성공 시에만 워프 — 실패(폴백)하거나 이미 사진 전체가 명함인 경우(면적 85% 이상)는
     { cropped:false } 로 알려 호출자가 원본을 쓰게 한다 */
  function autoCrop(dataUrl, opts) {
    return detectCardQuad(dataUrl).then(function (det) {
      if (!det || !det.found || (det.quadArea || 0) > 0.85) return { cropped: false, detect: det, dataUrl: null };
      return warpCardQuad(dataUrl, det.quad, opts).then(function (w) {
        return { cropped: true, detect: det, dataUrl: w.dataUrl, width: w.width, height: w.height, ratio: w.ratio };
      });
    });
  }

  /* ------------------------------ 90° 회전 보조 ------------------------------ */
  function rotate90(img) {
    var sz = imgSize(img), w = sz.w, h = sz.h;
    var c = document.createElement('canvas'); c.width = h; c.height = w;
    var ctx = c.getContext('2d');
    ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(img, 0, 0);
    return { dataUrl: c.toDataURL('image/jpeg', 0.92), width: h, height: w };
  }
  /* 90° 시계 회전한 이미지 기준 정규화 좌표: (x, y) → (1 - y, x) */
  function rotateQuad90(quad) {
    if (!quad) return null;
    var m = quad.map(function (p) { return { x: 1 - p.y, y: p.x }; });
    return orderQuad(m);
  }

  return {
    RATIO: RATIO,
    loadImage: loadImage,
    detectCardQuad: detectCardQuad,
    warpImage: warpImage,
    warpCardQuad: warpCardQuad,
    autoCrop: autoCrop,
    rotate90: rotate90,
    rotateQuad90: rotateQuad90,
    orderQuad: orderQuad,
    centeredFallback: centeredFallback
  };
})();
