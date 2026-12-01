/* SARALÖWE Academy — notifications only. This worker never caches pages or files. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

/** The number on the home-screen icon, like Instagram or WhatsApp (iPhone 16.4+ and Android). */
function setIconNumber(n) {
  var nav = self.navigator;
  if (!nav || !nav.setAppBadge) return Promise.resolve();
  return (typeof n === 'number' && n > 0 ? nav.setAppBadge(n) : nav.setAppBadge()).catch(function () {});
}

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var ar = d.lang === 'ar';
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'SARALÖWE Academy', {
      body: d.body || '',
      icon: '/assets/img/brand-icon/icon-192.png',   // the SARALÖWE logo next to the message
      badge: '/assets/img/brand-icon/badge-96.png',  // the small logo in the Android status bar
      tag: d.tag || undefined,
      renotify: !!d.tag,
      vibrate: [80, 40, 80],
      timestamp: Date.now(),
      lang: ar ? 'ar' : 'en',
      dir: ar ? 'rtl' : 'auto',
      data: { url: d.url || '/' }
    }),
    setIconNumber(d.unread)
  ]));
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
