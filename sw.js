/* 포켓몬 기초산수 서비스워커 — (2026-12-03 네트워크 직통판 v5)
   · 화면(HTML)은 캐시에서 먼저 주지 않는다. navigate 는 fetch(no-store) 네트워크 직통,
     오프라인일 때만 마지막 화면으로 폴백한다. install 에서 .html 을 미리 담지 않는다.
   · css·js 도 네트워크 직통(no-store) — 배포 직후 옛 파일이 섞이지 않게.
   · 이미지는 캐시 우선(아이들이 매번 내려받지 않게). */
var CACHE = 'pokemon-math-kids-v5';
var SHELL = [
  './css/app.css',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon-180.png',
  './icons/ball-poke.svg',
  './icons/ball-great.svg',
  './icons/ball-ultra.svg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(SHELL.map(function (u) {
        return cache.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  /* 페이지 이동: 네트워크 우선, 실패 시 캐시 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('./index.html');
      })
    );
    return;
  }

  /* 스타일·스크립트: 네트워크 우선 (고친 내용이 바로 반영되게) */
  if (/\.(css|js)$/.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req);
      })
    );
    return;
  }

  /* 포켓몬 일러스트 등 이미지: 캐시 우선 */
  if (req.destination === 'image' || /\.(png|jpg|jpeg|webp|svg)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && (res.ok || res.type === 'opaque')) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        }).catch(function () { return caches.match('./icons/icon-192.png'); });
      })
    );
    return;
  }

  /* 그 밖의 정적 파일: 캐시 우선 + 뒤에서 갱신 */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        }).catch(function () { return hit; });
        return hit || net;
      })
    );
  }
});
