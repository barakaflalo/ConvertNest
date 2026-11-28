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
