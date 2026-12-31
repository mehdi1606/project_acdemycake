/* SARALÖWE Academy — notifications, the "no connection" page, and a fast start.
 *
 * What is cached, and only that:
 *  - /static/**  the app's own code and styles. Their names change with every release, so a
 *                cached copy can never be out of date (cache first = the app opens instantly).
 *  - /assets/**  images, icons and fonts of the site (shown from cache, refreshed in the background).
 *  - offline.html + the lions, shown when a page is opened with no connection.
 * Never cached: pages themselves (always fresh from the server), /api, /files (paid content), /ws.
 */
var STATIC_CACHE = 'sl-static-v1';
var ASSET_CACHE = 'sl-assets-v1';
var OFFLINE_CACHE = 'sl-offline-v1';
var OFFLINE_FILES = ['/offline.html', '/assets/img/Logos/saralowe-lions-crimson.svg'];
var KEEP = [STATIC_CACHE, ASSET_CACHE, OFFLINE_CACHE];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(OFFLINE_CACHE).then(function (c) { return c.addAll(OFFLINE_FILES); }).catch(function () {}));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return KEEP.indexOf(n) < 0; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

/** Keep a cache from growing forever (oldest entries go first). */
function trim(name, max) {
  return caches.open(name).then(function (c) {
    return c.keys().then(function (keys) {
      if (keys.length <= max) return;
      return Promise.all(keys.slice(0, keys.length - max).map(function (k) { return c.delete(k); }));
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var path = url.pathname;
  if (path.indexOf('/api/') === 0 || path.indexOf('/files/') === 0 || path.indexOf('/commandes') === 0 || path.indexOf('/ws') === 0 || path === '/sw.js') return;

  // Pages: always from the network; the lions' page when there is no connection at all.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(function () {
      return caches.match('/offline.html').then(function (r) { return r || Response.error(); });
    }));
    return;
  }

  // The app's code: names change on each release, so the cached copy is always right.
  if (path.indexOf('/static/') === 0) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          e.waitUntil(caches.open(STATIC_CACHE).then(function (c) { return c.put(req, copy); }).then(function () { return trim(STATIC_CACHE, 160); }));
        }
        return res;
      });
    }));
    return;
  }

  // Images, icons, fonts: show the cached one at once, refresh it quietly.
  // (Videos and sounds are left alone: they are read in pieces, which a cache cannot answer.)
  if (path.indexOf('/assets/') === 0 && !url.search && !req.headers.has('range') && !/\.(mp4|webm|mov|m4v|mp3|m4a|wav)$/i.test(path)) {
    e.respondWith(caches.open(ASSET_CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res.ok && res.type === 'basic') {
            e.waitUntil(c.put(req, res.clone()).then(function () { return trim(ASSET_CACHE, 300); }));
          }
          return res;
        });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      });
    }));
  }
});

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
