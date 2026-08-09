/* ConvertNest service worker — AppNest base v3.
   IMPORTANT: bump VERSION on every release or users won't get updates.
   Strategy: cache-first for the same-origin app shell; pass-through
   (network only) for cross-origin requests so ffmpeg/CDN & blob URLs
   and cross-origin-isolation headers are never touched. */
const VERSION = "convertnest-v1.3.1";
const RUNTIME_LIBS = 'convertnest-runtime-libs-v4';
const CORE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./privacy_policy.html"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => (k.startsWith('convertnest-v') && k !== VERSION) || (k.startsWith('convertnest-runtime-libs-') && k !== RUNTIME_LIBS)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);

  // Only handle GET.
  if (req.method !== "GET") return;

  // Selected version-pinned CDN libraries: network first, cache as an offline fallback.
  // ffmpeg is intentionally excluded because its WASM/core is large and sensitive to COEP/CORS behavior.
  if (url.origin !== self.location.origin) {
    const runtimeOrigins = new Set(['https://unpkg.com','https://cdn.jsdelivr.net','https://cdnjs.cloudflare.com','https://cdn.sheetjs.com','https://tessdata.projectnaptha.com']);
    const isFfmpeg = url.href.includes('@ffmpeg/') || url.href.includes('/ffmpeg');
    // Cache only the exact, version-pinned libraries ConvertNest uses. This keeps
    // the runtime cache bounded and avoids storing unrelated third-party requests.
    const allowedLib = [
      'jspdf@2.5.2','jspdf/2.5.2','pdfjs-dist@3.11.174','pdf.js/3.11.174',
      'xlsx-0.20.3','mammoth@1.6.0','heic2any@0.0.4','js-yaml@4.1.0','js-yaml/4.1.0',
      'qrcode-generator@1.4.4','jszip@3.10.1','jszip/3.10.1','marked@12.0.2','marked/12.0.2',
      'pdf-lib@1.17.1','pdf-lib/1.17.1','@zxing/library@0.21.3','zxing-library/0.21.3',
      'tesseract.js@5.1.1','tesseract.js/5.1.1','tesseract.js-core@v5.0.0','tesseract.js-core/v5.0.0',
      'tessdata.projectnaptha.com/4.0.0/eng','tessdata.projectnaptha.com/4.0.0/heb'
    ].some(token => url.href.includes(token));
    if (!runtimeOrigins.has(url.origin) || isFfmpeg || !allowedLib) return;
    e.respondWith(
      fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy=res.clone(); caches.open(RUNTIME_LIBS).then(c=>c.put(req,copy)).catch(()=>{});
        }
        return res;
      }).catch(()=>caches.match(req))
    );
    return;
  }

  // Same-origin navigations → network first, fall back to cached shell (offline).
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Same-origin static assets → cache first, then network (and cache the copy).
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => hit))
  );
});
