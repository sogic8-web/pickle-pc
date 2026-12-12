/* 피클 런처 Service Worker
   - 안드로이드 크롬이 "홈 화면에 추가 / 앱 설치"를 제안하려면 등록된 Service Worker(설치 가능 조건)가 필요합니다.
   - index.html 은 항상 네트워크 우선(network-first)이라 업데이트가 바로 반영되고,
     네트워크가 없을 때만 캐시로 폴백합니다. */
var CACHE = 'pickle-hub-v11';
var CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(e){
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return c.addAll(CORE).catch(function(){ /* 일부 파일이 없어도 설치는 계속 */ });
    })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil((async function(){
    var keys = await caches.keys();
    await Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;

  var url;
  try{ url = new URL(req.url); }catch(err){ return; }
  if(url.origin !== self.location.origin) return;              // CDN 등 외부 리소스는 브라우저 기본 처리
  if(url.pathname.slice(-6) === '/sw.js') return;              // Service Worker 자신은 캐시하지 않음

  var isHTML = req.mode === 'navigate' || ((req.headers.get('accept') || '').indexOf('text/html') > -1);
  if(isHTML){
    e.respondWith((async function(){
      try{
        var res = await fetch(req);
        if(res && res.ok){
          var c = await caches.open(CACHE);
          c.put(req, res.clone());
        }
        return res;
      }catch(err){
        var hit = await caches.match(req) || await caches.match('./index.html');
        if(hit) return hit;
        throw err;
      }
    })());
    return;
  }

  // 정적 파일: 캐시를 먼저 주고 뒤에서 갱신(stale-while-revalidate)
  e.respondWith((async function(){
    var c = await caches.open(CACHE);
    var cached = await c.match(req);
    var fresh = fetch(req).then(function(res){
      if(res && res.ok) c.put(req, res.clone());
      return res;
    }).catch(function(){ return null; });
    if(cached) return cached;
    var res = await fresh;
    return res || Response.error();
  })());
});
