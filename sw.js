/* ICON attendance — service worker (network-first with cache fallback + retry) */
const VERSION = 'p2760boot';
const CACHE = 'icon-' + VERSION;
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './i-entry.png', './i-approval.png', './i-assign.png', './i-sites.png'];

/* نجهّز الكاش ملف ملف، عشان ملف ناقص ما يضيّعش الكاش كله */
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return fetch(u, { cache: 'no-store' }).then(function (r) {
        if (r && r.ok) return c.put(u, r.clone());
      }).catch(function () { });
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function cacheDoc() {
  return caches.match('./index.html').then(function (r) { return r || caches.match('./'); });
}
/* محاولة الشبكة مرتين قبل الاستسلام — مرة تانية بفرق بسيط */
function netGet(req, tries) {
  return fetch(req, { cache: 'no-store' }).then(function (r) {
    if (!r || r.status >= 400) throw new Error('bad status');
    return r;
  }).catch(function (err) {
    if (tries > 1) {
      return new Promise(function (res) { setTimeout(res, 350); }).then(function () { return netGet(req, tries - 1); });
    }
    throw err;
  });
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  /* صفحات: شبكة (بمحاولتين) ثم كاش */
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      netGet(req, 2).then(function (r) {
        try {
          const cp = r.clone();
          caches.open(CACHE).then(function (c) { c.put('./index.html', cp); });
        } catch (err) { }
        return r;
      }).catch(function () {
        return cacheDoc().then(function (r) {
          if (r) return r;
          /* مفيش كاش: محاولة أخيرة مباشرة */
          return fetch(req, { cache: 'reload' }).catch(function () {
            return new Response('<html dir="rtl"><body style="font-family:Tahoma;padding:24px;text-align:center">تعذر تحميل التطبيق — اتأكد من الإنترنت وافتحه تاني.<br><br><button onclick="location.reload()" style="padding:10px 16px;border-radius:10px;border:0;background:#043E6D;color:#fff;font-weight:800">إعادة المحاولة</button></body></html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          });
        });
      })
    );
    return;
  }

  var netFirst = (req.destination === 'script' || req.destination === 'style' ||
                  /\.(js|css|json)(\?|$)/.test(url.pathname + url.search));
  if (netFirst) {
    e.respondWith(
      netGet(req, 2).then(function (r) {
        try { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); } catch (err) { }
        return r;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          if (hit) return hit;
          /* نفس الملف بنسخة قديمة من الـ?v — نرجّعه بدل ما الصفحة تبقى فاضية */
          var bare = url.origin + url.pathname;
          return caches.match(bare).then(function (h2) {
            if (h2) return h2;
            return caches.keys().then(function (ks) {
              return Promise.all(ks.map(function (k) {
                return caches.open(k).then(function (c) { return c.match(req) || c.match(bare); });
              })).then(function (res) {
                for (var i = 0; i < res.length; i++) { if (res[i]) return res[i]; }
                return Response.error();
              });
            });
          });
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && r.status === 200) {
          const cp = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, cp); });
        }
        return r;
      }).catch(function () { return Response.error(); });
    })
  );
});

/* ===== إشعارات (push + نقر الإشعار) ===== */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { try { d = { title: e.data.text() }; } catch (e2) { d = {}; } }
  var title = d.title || 'ICON — الحضور والانصراف';
  var body = d.body || '';
  e.waitUntil(self.registration.showNotification(title, {
    body: body, icon: './icon-192.png', badge: './icon-192.png',
    dir: 'rtl', lang: 'ar', tag: d.tag || '', renotify: false, data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(self.registration.scope) === 0) {
          try { list[i].focus(); } catch (err) { }
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});
