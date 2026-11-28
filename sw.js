/* ── AppNest · Cloudflare Pages fix (Oct 2026) ──
   Cloudflare redirects *.html to clean URLs (/index.html -> /). Chrome refuses a
   "redirected" response that a Service Worker hands to a page load (ERR_FAILED).
   This strips the redirect flag from every response the SW fetches or reads from cache. */
(function(){
  var NB={101:1,204:1,205:1,304:1};
  function clean(r){
    if(!r||!r.redirected||NB[r.status])return r;
    return r.blob().then(function(b){return new Response(b,{status:r.status,statusText:r.statusText,headers:r.headers});});
  }
  var _fetch=self.fetch.bind(self);
  self.fetch=function(input,init){
    if(input&&typeof input==='object'&&input.mode==='navigate')input=input.url;
    return _fetch(input,init).then(clean);
  };
  var cm=Cache.prototype.match;
  Cache.prototype.match=function(){return cm.apply(this,arguments).then(clean);};
  var sm=CacheStorage.prototype.match;
  CacheStorage.prototype.match=function(){return sm.apply(this,arguments).then(clean);};
})();

/* ConvertNest service worker — AppNest standard.
   IMPORTANT: bump VERSION on every release or users won't get updates.
   - App shell: network-first for page loads (4s timeout) → cache → friendly offline page. Never an error page.
   - Each shell file is cached on its own (allSettled), so one failed file can't empty the cache.
   - Version-pinned CDN libraries: network-first, cached as an offline fallback (ffmpeg excluded: large, COEP-sensitive).
   - Never touches non-GET requests or other origins (AI providers, LM Studio, custom endpoints)
     — except the share-target POST, which is handled first. */
const VERSION = "convertnest-v1.5.1";
const RUNTIME_LIBS = 'convertnest-runtime-libs-v5';
const SHARE_CACHE = 'convertnest-share';   // not versioned: survives updates (part מ״ב §6)
const OFFLINE_CACHE = 'convertnest-offline-v1'; // engines the user chose to download (Settings) — not versioned, survives updates
const CORE = ["./", "./manifest.json", "./icon-192.png", "./icon-512.png", "./privacy_policy.html"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(
    CORE.map(u => fetch(new Request(u, {cache:'reload'})).then(r => { if (r && r.ok) return c.put(u, r); }))
  )).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k =>
      (k.startsWith('convertnest-v') && k !== VERSION) ||
      (k.startsWith('convertnest-runtime-libs-') && k !== RUNTIME_LIBS)
    ).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

/* URLs in the offline pack, kept in memory so the fetch handler can decide synchronously.
   Refreshed on start-up and when the page says the pack changed. */
let offlineSet = new Set();
function loadOfflineSet(){ return caches.has(OFFLINE_CACHE).then(has => has ? caches.open(OFFLINE_CACHE).then(c => c.keys()) : []).then(ks => { offlineSet = new Set(ks.map(r => r.url)); }).catch(() => {}); }
loadOfflineSet();
self.addEventListener('message', e => { if (e.data && e.data.type === 'offline-updated') e.waitUntil(loadOfflineSet()); });

/* ---------- Share target: files shared from WhatsApp / gallery / file manager ---------- */
async function handleShare(req){
  try{
    const form = await req.formData();
    const files = form.getAll('files').filter(f => f && typeof f === 'object' && 'size' in f).slice(0, 20);
    const cache = await caches.open(SHARE_CACHE);
    const old = await cache.keys(); await Promise.all(old.map(k => cache.delete(k)));
    const meta = [];
    for (let i = 0; i < files.length; i++){
      const f = files[i], key = './__shared/' + i;
      await cache.put(key, new Response(f, {headers:{'Content-Type': f.type || 'application/octet-stream'}}));
      meta.push({key, name: f.name || ('shared-' + (i + 1)), type: f.type || '', size: f.size || 0});
    }
    const text = [form.get('title'), form.get('text'), form.get('url')].filter(Boolean).join('\n').slice(0, 20000);
    await cache.put('./__shared/meta', new Response(JSON.stringify({files: meta, text, t: Date.now()}), {headers:{'Content-Type':'application/json'}}));
  }catch(err){ /* fall through: the app opens normally */ }
  return Response.redirect('./?shared=1', 303);
}

function offlinePage(){
  const html = '<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>ConvertNest</title><body style="margin:0;background:#0a0a0a;color:#f4f4f5;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px">'
    + '<div><div style="font-size:44px">⇄</div><h2 style="color:#d4af37">ConvertNest</h2>'
    + '<p>אין חיבור לאינטרנט וההעתק השמור עוד לא מוכן.<br>No connection, and the offline copy is not ready yet.</p>'
    + '<button onclick="location.reload()" style="margin-top:12px;padding:12px 22px;border-radius:12px;border:0;background:#d4af37;color:#0a0a0a;font-weight:800;font-size:16px">נסה שוב · Retry</button></div></body></html>';
  return new Response(html, {status: 200, headers:{'Content-Type':'text/html; charset=utf-8'}});
}
function withTimeout(p, ms){ return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); }); }

/* Selected version-pinned CDN libraries: network first, cached as an offline fallback. null = leave alone. */
function netOrLib(req, url){
  const runtimeOrigins = new Set(['https://unpkg.com','https://cdn.jsdelivr.net','https://cdnjs.cloudflare.com','https://cdn.sheetjs.com','https://tessdata.projectnaptha.com']);
  const isFfmpeg = url.href.includes('@ffmpeg/') || url.href.includes('/ffmpeg');
  const allowedLib = [
    'jspdf@2.5.2','jspdf/2.5.2','pdfjs-dist@3.11.174','pdf.js/3.11.174',
    'xlsx-0.20.3','mammoth@1.6.0','heic2any@0.0.4','js-yaml@4.1.0','js-yaml/4.1.0',
    'qrcode-generator@1.4.4','jszip@3.10.1','jszip/3.10.1','marked@12.0.2','marked/12.0.2',
    'pdf-lib@1.17.1','pdf-lib/1.17.1','@zxing/library@0.21.3','zxing-library/0.21.3',
    'tesseract.js@5.1.1','tesseract.js/5.1.1','tesseract.js-core@v5.0.0','tesseract.js-core@5.0.0','tesseract.js-core/v5.0.0',
    'tessdata.projectnaptha.com/4.0.0/eng','tessdata.projectnaptha.com/4.0.0/heb',
    '@neslinesli93/qpdf-wasm@0.3.1','@mediapipe/selfie_segmentation@0.1.1675465747'
  ].some(token => url.href.includes(token));
  if (!runtimeOrigins.has(url.origin) || isFfmpeg || !allowedLib) return null;
  return (
    fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone(); caches.open(RUNTIME_LIBS).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || Response.error()))
  );
}

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);

  // Share target POST — must come before the "GET only" rule (part פ׳ §7).
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/share-target')) {
    e.respondWith(handleShare(req));
    return;
  }

  // Never touch non-GET requests (AI calls, LM Studio, custom endpoints) — part ע״ט §8.
  if (req.method !== "GET") return;

  // Other origins: engines the user downloaded for offline use first (ffmpeg included), then the library rule.
  if (url.origin !== self.location.origin) {
    // Only answer when the file IS in the offline pack (or the device is offline) — otherwise the browser
    // fetches as before (ffmpeg is COEP-sensitive, so the SW must not re-fetch it on a normal online load).
    if (offlineSet.has(req.url) || (self.navigator && self.navigator.onLine === false && /^https:\/\/(unpkg\.com|cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com)\//.test(req.url))) {
      e.respondWith(caches.match(req.url, {cacheName: OFFLINE_CACHE}).then(hit => hit || netOrLib(req, url) || fetch(req)));
      return;
    }
    const r = netOrLib(req, url); if (r) e.respondWith(r);
    return;
  }

  // Shared files are read by the page straight from the cache — never fetched.
  if (url.pathname.includes('/__shared/')) return;

  // Page loads: network-first with a 4s timeout → cached shell → friendly offline page. Never an error page.
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const scopePath = new URL('./', self.registration.scope).pathname;
      const isShell = url.pathname === scopePath || url.pathname === scopePath + 'index.html' || url.pathname === scopePath + 'index';
      try {
        const res = await withTimeout(fetch(req), 4000);
        if (res && res.ok && isShell) { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./', copy)).catch(() => {}); }
        return res;
      } catch (err) {
        return (await caches.match(req, {ignoreSearch: true})) || (isShell ? await caches.match('./') : null) || offlinePage();
      }
    })());
    return;
  }

  // Same-origin static assets → cache first, then network (and cache the copy).
  e.respondWith(
    caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => hit || Response.error()))
  );
});
