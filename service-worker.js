/* 오프라인 지원: 앱 파일을 기기에 저장해 인터넷 없이도 견적 계산 가능
   앱을 수정해서 다시 올릴 때는 아래 버전 숫자를 올려 주세요. */
const CACHE = 'tvb-v1.10.0';
const FILES = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/utils.js', './js/store.js', './js/sync.js', './js/partners.js', './js/inbox.js', './js/quote.js', './js/document.js',
  './js/booking.js', './js/customers.js', './js/sales.js', './js/settings.js', './js/alarm.js', './js/photos.js', './js/worklog.js', './js/reply.js', './js/app.js',
  './vendor/html2canvas.min.js', './vendor/qrcode.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  // 구글 시트 통신 등 외부 요청과 POST는 캐시하지 않음
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 네트워크 우선 → 실패하면 저장된 파일 사용 (항상 최신 버전 + 오프라인 지원)
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});

// 알림을 누르면 앱 화면을 열기
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.navigate && c.navigate('./index.html#schedule'); return c.focus(); }
    return self.clients.openWindow('./index.html#schedule');
  }));
});
