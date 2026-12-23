/* =========================================================================
   명함첩 · crop.js (v7)
   명함 사진 → 명함 영역(4꼭짓점) 자동 감지 → 원근 보정(호모그래피) → 9:5 JPEG
   외부 라이브러리(OpenCV.js 등) 없이 순수 Canvas + JavaScript 로만 동작한다.
   · detectCardQuad(src) : 배경(책상) 대비 밝기·채도 차이로 종이 명함 후보를 찾고
     가장 큰 연결 요소의 볼록 껍질에서 4꼭짓점을 추정 + 경계선 직선 피팅으로 보정.
     비정상(면적 너무 작음/큼, 비볼록 등)이면 중앙 9:5 기본 박스로 폴백.
   · warpCardQuad(src, quad) : 3×3 투영 변환(DLT 8원 연립방정식) 역매핑 +
     쌍선형 보간으로 반듯한 9:5(1080×600 또는 세로 600×1080) JPEG 를 만든다.
   ========================================================================= */
'use strict';

var CropCard = (function () {
  'use strict';

  var DETECT_MAX = 300;   /* 자동 감지용 축소 이미지 긴 변(px) */
  var WARP_MAX = 1600;    /* 원근 보정용 원본 작업 해상도 상한 */
  var OUT_LONG = 1080;    /* 결과 명함 긴 변(px) — 최대 1200 */
  var RATIO = 9 / 5;      /* 명함 규격 90×50mm = 9:5 */
  var JPEG_Q = 0.88;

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
    var sides = [dist(q[0], q[1]), dist(q[1], q[2]), dist(q[2], q[3]), dist(q[3], q[0])];
    var mn = Math.min.apply(null, sides), mx = Math.max.apply(null, sides);
    if (mn < Math.min(W, H) * 0.04 || mx / mn > 3.6) return false;
    var avgW = (sides[0] + sides[2]) / 2, avgH = (sides[1] + sides[3]) / 2;
    var ar = Math.max(avgW, avgH) / Math.min(avgW, avgH);
    if (ar < 1.08 || ar > 2.9) return false;
    for (i = 0; i < 4; i++) {
      var ang = angleAt(q[i], q[(i + 1) % 4], q[(i + 3) % 4]);
      if (ang < 38 || ang > 142) return false;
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

  /* ------------------------------ 경계선 피트 점수 · 허프 직선 검색 ------------------------------ */
  /* 바깥 경계점 중 사각형 네 변에 가까운 점의 비율 — 꼭치점이 명함인지(배경·그림자·반사광이 섞였는지) 판단 */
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
  /* 경계선 허프 변환으로 뚜렷한 직선 후보를 찾고, 그 중 4개로 가장 잘 맞는 사각형을 고른다.
     (반사광·그림자·UI 배지 등으로 마스크에 돌출부가 생겨 볼록 껍질이 틀어졌을 때의 보강 경로) */
  function houghQuad(bpts, compArea, W, H) {
    if (!bpts || bpts.length < 60) return null;
    var thetaN = 180, diag = Math.sqrt(W * W + H * H);
    var rhoMax = Math.ceil(diag), nRho = rhoMax * 2 + 1;
    var acc = new Int32Array(thetaN * nRho);
    var cosT = new Float32Array(thetaN), sinT = new Float32Array(thetaN), t, i;
    for (t = 0; t < thetaN; t++) { var th = t * Math.PI / 180; cosT[t] = Math.cos(th); sinT[t] = Math.sin(th); }
    for (i = 0; i < bpts.length; i++) {
      var p = bpts[i];
      for (t = 0; t < thetaN; t++) {
        var ri = Math.round(p.x * cosT[t] + p.y * sinT[t]) + rhoMax;
        if (ri >= 0 && ri < nRho) acc[t * nRho + ri]++;
      }
    }
    var minVotes = Math.max(12, Math.round(Math.min(W, H) * 0.055));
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
    var lines = [];
    for (i = 0; i < peaks.length && lines.length < 16; i++) {
      var L = lineFromThetaRho(peaks[i].theta, peaks[i].rho);
      var dup = false;
      for (var k = 0; k < lines.length; k++) {
        var M = lines[k];
        if ((L.a * M.a + L.b * M.b) > 0.97 && Math.abs(L.c - M.c) < 6) { dup = true; break; }
      }
      if (!dup) lines.push(L);
    }
    var n = lines.length;
    if (n < 4) return null;
    var tol = Math.max(2.2, diag * 0.009);
    var best = null, bestScore = -1;
    var pairings = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]];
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
        if (area < compArea * 0.55 || area > compArea * 1.12) continue;
        var oob = false;
        for (var c = 0; c < 4; c++) {
          if (q[c].x < -W * 0.02 || q[c].x > W * 1.02 || q[c].y < -H * 0.02 || q[c].y > H * 1.02) { oob = true; break; }
        }
        if (oob) continue;
        var cov = quadCoverage(q, bpts, tol);
        var sc = cov - 0.25 * Math.abs(Math.log(area / compArea));
        if (sc > bestScore) { bestScore = sc; best = q; }
      }
    }
    return best;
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

    /* 1) 배경색 추정 — 가장자리 띠의 평균 (나무 책상 등) */
    var band = Math.max(2, Math.round(Math.min(W, H) * 0.025));
    var sr = 0, sg = 0, sb = 0, sn = 0;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        if (x >= band && x < W - band && y >= band && y < H - band) continue;
        var o = (y * W + x) * 4;
        sr += data[o]; sg += data[o + 1]; sb += data[o + 2]; sn++;
      }
    }
    var bgR = sr / sn, bgG = sg / sn, bgB = sb / sn;
    var bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
    var bgSat = Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB);
    var fallback = centeredFallback(W, H);

    /* 2) 후보 마스크
       - 기본: 테두리(책상)보다 밝고 채도가 낮은 종이 영역
       - 예외: 테두리가 흰 UI 여백/흰 바탕이면(밝고 저채도) 그 안의 사진(책상) 영역을 먼저 찾고,
         그 사진 영역 안에서 책상 색과 다른 종이 영역을 찾는다(앱 화면 캡처 포함 대응) */
    var mask = null, label = null, bestId = 0, bestSize = 0;
    var thr = Math.max(24, Math.min(60, (250 - bgLum) * 0.25 + 12));
    var refLum = bgLum, refSat = bgSat;
    var paperBorder = (bgLum > 205 && bgSat < 22);
    if (paperBorder) {
      var diffMask = new Uint8Array(N);
      for (i = 0; i < N; i++) {
        var pi = i * 4;
        var dr = data[pi] - bgR, dg = data[pi + 1] - bgG, db = data[pi + 2] - bgB;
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
          var qi = i * 4;
          var r0 = data[qi], g0 = data[qi + 1], b0 = data[qi + 2];
          var sat0 = Math.max(r0, g0, b0) - Math.min(r0, g0, b0);
          var lum0 = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
          if (lum0 < 238 && sat0 >= 14) { rr.push(r0); gg.push(g0); bb.push(b0); }
        }
        if (rr.length >= 30) {
          var dR = median(rr), dG = median(gg), dB = median(bb);
          var deskLum = 0.299 * dR + 0.587 * dG + 0.114 * dB;
          var deskSat = Math.max(dR, dG, dB) - Math.min(dR, dG, dB);
          if (deskLum < 226 && deskSat >= 24) {
            var pm = new Uint8Array(N);
            var thrB = Math.max(24, Math.min(60, (250 - deskLum) * 0.25 + 12));
            var satMaxB = deskSat * 0.45 + 8;
            for (i = 0; i < N; i++) {
              if (photoComp.labels[i] !== photoComp.id) continue;
              var pj = i * 4;
              var r1 = data[pj], g1 = data[pj + 1], b1 = data[pj + 2];
              var lum1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
              var sat1 = Math.max(r1, g1, b1) - Math.min(r1, g1, b1);
              var scB = (lum1 - deskLum) * 0.9 + (deskSat - sat1) * 0.6;
              if (scB > thrB && sat1 < satMaxB) pm[i] = 1;
            }
            var pc = largestComponent(pm, W, H);
            if (pc.id && pc.size / N >= 0.035) {
              mask = pm; label = pc.labels; bestId = pc.id; bestSize = pc.size;
              refLum = deskLum; refSat = deskSat; thr = thrB;
            }
          }
        }
      }
    }
    if (!mask) {
      mask = new Uint8Array(N);
      var satMaxA = bgSat * 0.45 + 8;
      for (i = 0; i < N; i++) {
        var p = i * 4;
        var r = data[p], g = data[p + 1], b = data[p + 2];
        var lum = 0.299 * r + 0.587 * g + 0.114 * b;
        var sat = Math.max(r, g, b) - Math.min(r, g, b);
        var score = (lum - bgLum) * 0.9 + (bgSat - sat) * 0.6;
        if (score > thr && sat < satMaxA) mask[i] = 1;
      }
      var cc = largestComponent(mask, W, H);
      bestId = cc.id; bestSize = cc.size; label = cc.labels;
    }

    var frac = bestSize / N;
    if (bestId === 0 || frac < 0.035 || frac > 0.92) {
      return { found: false, quad: fallback, width: nw, height: nh, area: frac, reason: 'area' };
    }

    /* 4) 밝기 대비 확인 + 경계점 수집 */
    var sumLum = 0, cnt = 0;
    for (i = 0; i < N; i++) {
      if (label[i] === bestId) {
        var q = i * 4;
        sumLum += 0.299 * data[q] + 0.587 * data[q + 1] + 0.114 * data[q + 2];
        cnt++;
      }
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

    /* 5) 꼭짓점 추정 + 미세 보정 + 타당성 검사.
       볼록 껍질 방식이 경계에 잘 맞지(돌출부·반사광) 않으면 허프 직선 4개로 사각형을 다시 찾는다. */
    var hull = convexHull(boundary);
    var quad = quadFromHull(hull);
    if (quad) {
      var rq = refineQuad(quad, boundary, W, H);
      if (rq) quad = rq;
    }
    var diag = Math.sqrt(W * W + H * H);
    var okHull = !!(quad && validQuad(quad, W, H));
    var covHull = okHull ? quadCoverage(quad, boundary, Math.max(2.4, diag * 0.010)) : 0;
    var scoreHull = okHull ? (covHull - 0.25 * Math.abs(Math.log(Math.abs(shoelace(quad)) / bestSize))) : -1;
    var method = okHull ? 'hull' : 'none';
    var covFinal = covHull;
    if (!okHull || scoreHull < 0.90) {
      var hq = houghQuad(boundary, bestSize, W, H);
      if (hq) {
        var rhq = refineQuad(hq, boundary, W, H);
        var hqUse = (rhq && validQuad(rhq, W, H)) ? rhq : hq;
        var covHq = quadCoverage(hqUse, boundary, Math.max(2.4, diag * 0.010));
        var scoreHq = covHq - 0.25 * Math.abs(Math.log(Math.abs(shoelace(hqUse)) / bestSize));
        if (!okHull || scoreHq > scoreHull + 0.02) {
          quad = hqUse; okHull = true; method = 'hough'; covFinal = covHq;
        }
      }
    }
    if (!quad || !validQuad(quad, W, H)) {
      return { found: false, quad: fallback, width: nw, height: nh, area: frac, reason: 'shape' };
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
