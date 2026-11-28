/* SARALÖWE Academy — notifications only. This worker never caches pages or files. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var ar = d.lang === 'ar';
  e.waitUntil(self.registration.showNotification(d.title || 'SARALÖWE Academy', {
    body: d.body || '',
    icon: '/assets/img/brand-icon/icon-192.png',
    tag: d.tag || undefined,
    lang: ar ? 'ar' : 'en',
    dir: ar ? 'rtl' : 'auto',
    data: { url: d.url || '/' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (wins) {
    for (var i = 0; i < wins.length; i++) {
      var w = wins[i];
      if (w.url.indexOf(self.location.origin) === 0 && 'focus' in w) {
        return w.focus().then(function (f) { return f && 'navigate' in f ? f.navigate(url) : null; });
      }
    }
    return self.clients.openWindow(url);
  }));
});
