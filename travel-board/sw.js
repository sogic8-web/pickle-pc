/* 여행 보드 Service Worker — 네트워크 우선(항상 최신), 오프라인일 때만 캐시 폴백 */
var CACHE = 'travel-board-v2';
var CORE = ['./', './index.html', './styles.css', './js/core.js', './js/views.js', './js/files.js', './js/ai.js', './js/main.js', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(CORE).catch(function(){}); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil((async function(){
    var keys = await caches.keys();
    await Promise.all(keys.filter(function(k){ return k !== CACHE && k.indexOf('travel-board-') === 0; }).map(function(k){ return caches.delete(k); }));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url;
  try{ url = new URL(req.url); }catch(err){ return; }
  if(url.origin !== self.location.origin) return; /* 외부 API·CDN은 건드리지 않음 */
  if(url.pathname.indexOf('/travel-board/') < 0) return;
  e.respondWith(
    fetch(req).then(function(res){
      if(res && res.ok){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(req, copy).catch(function(){}); });
      }
      return res;
    }).catch(function(){
      return caches.match(req).then(function(hit){ return hit || caches.match('./index.html'); });
    })
  );
});
