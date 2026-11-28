# ConvertNest — BUILD.md

Single-file PWA (`index.html`) + `sw.js` + `manifest.json` + `_headers`. No build step.
Live address: **https://convertnest-app.pages.dev** (Cloudflare Pages, reads this repo). The old
`barakaflalo.github.io/ConvertNest` address redirects there (script at the top of `index.html`).

## Before every upload (AppNest checklist, parts י״ב / י״ח / כ״ב)
- Work from the **live repo**, not an old ZIP. Check that these are still present:
  the Cloudflare fix block at the top of `sw.js` · `"start_url": "./"` · the github.io redirect at the top of
  `index.html` · store link `appnest-store.pages.dev` · `_headers` (COOP same-origin + COEP credentialless).
- Bump **both** `APP_VERSION` (index.html) and `VERSION` (sw.js).
- After deploying: open the installed app 4–5 times, then once in airplane mode.
  Settings → Help → "Check media engine" should say multi-thread on pages.dev.

## 1.5.1 (Nov 2026) — burned-in subtitles + searchable PDF
- **Burned-in subtitles:** auto transcription (Groq/Gemini) or the user's SRT → an editor (fix words/times, save SRT)
  → burned on the device. Each caption is drawn by the browser on a transparent PNG (correct Hebrew/Arabic shaping
  and direction; ffmpeg drawtext would print Hebrew backwards and needs font files), then ffmpeg overlays all PNGs as
  one timed stream (concat demuxer: blank → caption → blank). Size, top/bottom, dark box or outline. Cancel in the
  editor = nothing happens.
- **Scanned PDF → searchable PDF:** the original pages are untouched (same images, ~+6% size); an invisible text layer
  is laid over each scanned page. Pages that already have real text (≥80 characters) are skipped; a password-locked
  file asks to remove the password first.
  Lesson: Tesseract's own PDF layer draws RTL lines with a mirrored matrix — pdftotext, pdf.js and PDFium disagree
  and give reversed Hebrew or reversed numbers ("2154" for 4512), so search fails. We keep only its invisible font and
  write each word ourselves, left-to-right in visual order, stretched over the word's box. Verified with both
  pdftotext and pdf.js: "חשבונית מס 4512 … 12/03/2026 … 2,340".
- Option type `image` generalised to any file (`accept`, `icon`, labels) — used for the SRT file.
- Brain: tuning 50/50 (one expectation updated: "כתוביות לסרטון שלי" now means the new subtitle tool), held-out 23/24,
  new-tools held-out 14/15 (miss: "can't search words in the scanned contract" → OCR to text, a reasonable neighbour).

## 1.5.0 (Nov 2026) — new tools, offline pack, OCR second pass
- **New tools:** noise reduction (afftdn + high-pass; WAV stays WAV) · lock PDF with a password (qpdf-wasm, AES-256 R6,
  lossless) · remove a PDF password you know · background removal for photos of **people** (MediaPipe selfie
  segmentation, Apache-2.0, ~6MB, on the device; transparent PNG / colour / blur) · text from image with AI.
  Passwords use a new option type `secret`: never saved in presets, history or backups.
- **OCR:** reads the image as it is; only when Tesseract's confidence is under 80 it reads a 2× copy and keeps the
  more confident result. Measured on rendered Hebrew receipts: never worse, tiny text 64% → 96%. (A fixed contrast
  stretch/upscale was tried first and made clean images *worse* — dropped.) Weak results show a warning that points
  to a sharper photo or the AI tool.
- **Work without internet** (Settings): downloads ffmpeg, Tesseract + Hebrew/English data, qpdf and the segmentation
  model into `convertnest-offline-v1` (~96MB with multi-thread, ~65MB without), only after a confirm showing the size;
  asks for persistent storage. The SW keeps the list of those URLs in memory and answers only for them (or when the
  device is offline) — on a normal online load ffmpeg is fetched exactly as before (COEP-sensitive). The page also
  hands ffmpeg/Tesseract their core from this cache as blob URLs, so it works even if a worker request bypasses the SW.
  Tesseract needs `#core.js` at the end of a blob corePath (otherwise it appends a file name).
- **Time estimate** before media tools ("about 40 sec"), learned per tool on the device; known output size shown
  where it is fixed (target-size tools); says when the 31MB engine will be downloaded first.
- **Open with ConvertNest:** `file_handlers` + `launch_handler` in the manifest, `launchQueue` → Quick Convert.
- Brain: new topics; "כמה עולה כרטיס טיסה" no longer opens a PDF tool. Tuning 50/50, held-out 23/24 (same miss as
  1.4.1), new held-out set for the 1.5.0 tools 11/11.
- Licenses: qpdf-wasm ISC (qpdf Apache-2.0), MediaPipe Apache-2.0. Rejected: @imgly/background-removal (AGPL/custom).

## 1.4.1 (Nov 2026) — lessons from requirements doc v84 applied back (four clusters, each tested alone)
**1.3.2 · Robustness**
- Android back button (mandatory requirement 1): one step back everywhere, top layer first
  (assistant → dialog → screen), "press again to exit" on Home. Back buttons show the destination name.
- Service Worker rewritten: Cloudflare redirect fix, shell cached file-by-file (allSettled), page loads
  network-first with a 4s timeout → cache → friendly offline page (never an error page), no `./index.html` in cache.
- ffmpeg: exit code checked + log tail kept → clear errors (e.g. "video has no sound track"); virtual FS
  always cleaned. MP3+image → MP4 uses the exact song length (`-t`) instead of `-shortest`.
- RTL arrows: "תמונה → JPG" showed backwards in Hebrew/Arabic; arrows flip only where the neighbour is RTL.

**1.3.3 · AI & security**
- Gemini chain per Nov 2026 (3.8-flash → 3.6-flash → 4-hydrogen → 3.5-flash-lite → flash-latest), block list for
  dead models, rest-until-reset for quota ("retry in 17h52m"), paid-only skipped for the session, `thinkingBudget:0`
  only for flash (never Gemini 4), "🩺 check which models work" and "↩️ restore skipped models".
- Groq (free, no card): Whisper transcription + chat from the live model list. Long audio is prepared on the
  device (16 kHz mono WAV) and split near silence under 25MB; timestamps shifted per part. LM Studio supported
  (no key, prefers a dicta model, `<think>` removed).
- API keys per provider; remembered keys stored AES-256-GCM (non-extractable key in IndexedDB), migrated from
  1.3.1 plain text safely (encrypt → verify → delete plain). Backups never contain keys.
- CSP meta. Note: `'unsafe-eval'` is required by heic2any (HEIC hangs without it).

**1.4.0 · Features**
- Share target: share files to ConvertNest from WhatsApp/gallery → matching tools on Home (MP3 + image both
  pre-filled). Share button on every result. Paste a file on Home = Quick Convert.
- Audio → WAV with the browser decoder (no 31MB engine). New tools: video / image / PDF to a target size,
  MP3 tags + cover art.

**1.4.1 · Assistant + Brain**
- AppNest Assistant v3 + Brain (inline, byte-identical engine). Works offline without a key; with a key, unknown
  questions go to the app's own AI layer. 🪄 in the header and "not sure which tool?" on Home. Home search also uses
  the Brain. Measured: tuning set 49/50, held-out set 23/24.
- Bottom bar: **not used** (decision per requirement 2 — a one-action tool; Favorites/Recent/History on Home instead).

## Tested (Playwright + Chromium, CDN files served from npm, Cloudflare-like server with 308 redirects)
Back button 19 checks · assistant 10 · SW/offline/share 15 · upgrade from 1.3.1 data 14 · AI with simulated
providers 12 · 27 real conversions verified with ffprobe/PIL/pdfinfo (multi-thread, single-thread and COEP
credentialless) · five languages: 0 missing keys, no raw keys or reversed arrows in any tool.
**Not tested here:** real API keys (Gemini/Groq) and a real Android phone — do those on the device.
