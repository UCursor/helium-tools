# Helium Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Helium Tools — a 100% in-browser captions studio: upload video → local Whisper transcription with word timestamps → editable 1–9-words-per-caption transcript (default 2) with trigger-word special styles and `*sound*` captions → per-scope styling (31 approved styles, fonts, colors, 6 in/out animations) → synced preview player → burned-in video export at 480p–1440p/source plus SRT/VTT/JSON.

**Architecture:** Vite + vanilla TypeScript, feature modules under `src/` with pure-logic cores (`model`, `styles`, `soundevents`, `serialize`) unit-tested in Vitest, and imperative UI modules (`overlay`, `player`, `editor`, `inspector`, `transcribe`, `exporter`) wired by `main.ts`. One `STYLES` registry is the single source of truth consumed by both DOM overlay and canvas export. One rAF loop drives preview sync; export reuses the same caption-render function on canvas.

**Tech Stack:** Vite 6, TypeScript strict, Vitest, `@huggingface/transformers` v3 (lazy-imported in a Web Worker + main-thread fallback, code-splitted out of initial bundle), native `<dialog>`, Web Speech API (feature-detected), MediaRecorder/canvas captureStream.

**Spec:** `docs/superpowers/specs/2026-12-24-helium-tools-design.md`

## Global Constraints

- Everything runs locally in the browser: no server, no uploads, no analytics. Audio/video/model bytes never leave the machine except the one-time model download from the configured CDN/cache.
- Words-per-caption is an integer 1–9, default 2. Sound words (`kind:"sound"`) always form their own caption regardless of grouping.
- Trigger words default list (case-insensitive, punctuation-stripped match): `murder, murdered, kill, killer, crazy, special, scream, screaming, blood, death, dead` — list is user-editable; matching is whole-word only.
- All 31 approved style names from `helium-approved-gallery.html` must exist in the registry with those exact ids: `murdered, normal, paper-cutout, double-ink, boxed-duo, warning-red, pure-brutal, invert-flash, heavy-block, crimson-core, bloodline, whisper-light, clean-underline, quiet-bold, blueprint, film-burn, ink-bleed, speech-bubble, zine-cut, chunky-3d-extrude, ice-glass, copper-wire, obsidian-gloss, matte-clay, frosted-slate, bronze-plaque, titanium, ceramic-white, crimson-lacquer, rubber-pop, mask-slide-up`.
- Default style = `murdered`; special (trigger) style = `warning-red`; both user-changeable.
- 6 animations, in/out independently selectable: `pop-in, fade-up, mask-slide-up, slam, typewriter, soft-scale`; duration 120–600ms default 220ms; per-word stagger ≤30ms.
- UI micro-motion animates `opacity`/`transform` only, is subtle (≤200ms, ≤4px travel for chrome), and is opt-in under `@media (prefers-reduced-motion: no-preference)`; caption flashing never exceeds 3 flashes/second.
- Transcription default model `Xenova/whisper-tiny.en`, selectable `Xenova/whisper-base.en`; `return_timestamps: "word"`; built-in chunking `{chunk_length_s: 30, stride_length_s: 5}` on the whole 16 kHz mono buffer (NO manual windows, NO text dedupe of returned words); model-download progress determinate, transcribing indeterminate; cancel abandons the in-flight call (result discarded via token).
- Export presets: `480p (854×480, 2.5 Mbps)`, `720p (1280×720, 5 Mbps)`, `1080p (1920×1080, 10 Mbps)`, `1440p (2560×1440, 18 Mbps)`, `source (native size, 12 Mbps)`; mime probe order `video/mp4;codecs=avc1,mp4a.40.2` → `video/mp4` → `video/webm;codecs=vp9,opus` → `video/webm`.
- Autosave project (words, styles, settings) to `localStorage` key `helium-tools-project-v1` on change (debounced 400ms); restore on load.

## Review Focus

1. A 9-word grouping over a trigger in the middle: trigger keeps special style, caption timing spans first-start→last-end, nothing off-by-one at boundaries.
2. Empty transcript / no video / denied mic / no Web Speech / Whisper CDN offline: each shows a recoverable, honest message and the app stays usable (manual word entry, SRT import less critical path).
3. Long video (30+ min): chunked transcription progress is monotonic, cancel stops within one chunk, overlap dedupe does not drop/duplicate words at seams.
4. Export at 1080p on a 4K source and on a portrait (9:16) source: canvas preserves aspect (letterbox), captions scale by token spec not bitmap stretch, audio strategy is stated if video-only.
5. Reduced-motion ON, and keyboard-only editing (Space/arrows/`[`/`]`): no animation required to operate; focus always visible and lands somewhere sane after edits.

---

### Task 1: Scaffold — Vite TS app, layout shell, theme

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/styles/app.css`, `src/styles/theme.css`
- Test: `npm run build` passes; `npm run dev` serves shell (manual in report)

**Interfaces:**
- Consumes: nothing.
- Produces: DOM landmarks in `index.html` with stable ids: `#dropzone`, `#file-input`, `#player-wrap`, `#stage` (video+overlay host), `#overlay`, `#inspector`, `#transcript-strip`, `#transport`, `#status-bar`, `#export-dialog`, `#grouping-stepper`. CSS custom props in `theme.css`: `--bg,--panel,--ink,--muted,--accent,--accent-2,--line,--radius`. `src/main.ts` currently wires only shell interactions (dropzone visual state).

- [ ] **Step 1: Write failing build check** — create files above with empty `main.ts`; run `npm install && npm run build`; expect FAIL (missing index/styles).
- [ ] **Step 2: Implement shell** — semantic landmarks (`header/main/aside/footer`), skip-link, panels per spec layout, responsive stacking <1024px, dialog skeleton, theme tokens (near-black stage, warm paper panels, single red accent `#ff3b30` family), micro-motion rules: `@starting-style` panel entry + transform/opacity hovers, all inside `@media (prefers-reduced-motion: no-preference)`.
- [ ] **Step 3: Verify** — `npm run build` PASS; dev server screenshot/DOM check in report.
- [ ] **Step 4: Commit** — `feat: scaffold Helium Tools shell and theme`

### Task 2: Core model — grouping, triggers, resolution, serialization

**Files:**
- Create: `src/model/types.ts`, `src/model/project.ts`, `src/model/serialize.ts`
- Test: `src/model/project.test.ts`, `src/model/serialize.test.ts` (Vitest)

**Interfaces:**
- Consumes: Task 1 shell only.
- Produces: `Word, Caption, Project, FontSpec, AnimId, Position` types per spec — `FontSpec = { family: string; size: number; fill?: string; stroke?: string; background?: string }` (size = intended px at 720p stage height; renderers scale), `Project` carries `font: FontSpec` (Default scope) and `specialFont?: Partial<FontSpec>` (Special scope) — see spec Builder-check rulings; `Word` carries optional `font?: Partial<FontSpec>` for per-word inspector overrides; captions are derived views only — `Caption.styleId` is transient, never serialized/autosaved (selected-caption edits write onto constituent words); `newId(): string` (`crypto.randomUUID()`); `DEFAULT_TRIGGERS: string[]`; `createProject(): Project`; `normalizeWordText(t): string` (strip `.,!?;:"()[]` edges, lowercase); `isTrigger(word, triggers): boolean`; `groupWords(words, perCaption): Caption[]` (sound words singleton, clamp 1–9, caption start/end = min/max); `resolveStyleId(word, caption, project): string` (word override → caption override → trigger? special : default); `serializeSRT(captions, wordsById), serializeVTT(...), serializeJSON(project)` with `HH:MM:SS,mmm` / `HH:MM:SS.mmm` formatting; `formatTimestamp(s, sep)`.

- [ ] **Step 1: Write failing tests** — grouping at 1/2/9, sound singleton, trigger mid-caption resolution, per-word override wins, SRT/VTT exact strings for a 3-word fixture, JSON round-trip shape.
- [ ] **Step 2: Run** `npx vitest run src/model` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** pure functions only, no DOM.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** — `feat: caption model, grouping, trigger resolution, SRT/VTT/JSON`

### Task 3: Style registry — all 31 approved styles

**Files:**
- Create: `src/styles/registry.ts`, `src/styles/caption-styles.css`
- Test: `src/styles/registry.test.ts`

**Interfaces:**
- Consumes: `AnimId` not needed; style id type `StyleId` exported here, re-exported by model types task 7 wiring if needed (model uses `string` to stay decoupled).
- Produces: `STYLES: StyleDef[]` length 31, exact ids/names/categories from Global Constraints; `StyleDef = { id, name, category, cssClass, vars: Record<string,string>, canvas: CanvasStyle }`; `CanvasStyle = { fontWeight, fontStyle?, fill: string | "gradient", gradient?: [string,string], stroke?: {color,width}, shadow?: {color,blur,offsetY}, background?: {color,padding,skew?}, letterSpacingEm, scaleY?, underline?: {color,widthEm} }`; `getStyle(id): StyleDef` (fallback `normal`); CSS classes `.cap-<id>` implementing each look (editorial paper/ink, impact reds/blacks, OLED light-on-black, blueprint/film, comic halftone via radial-gradient dots, chrome gradients via background-clip:text, kinetic). Also `aiStylesFor(canvas)` helper not required — canvas renderer (Task 8) consumes `canvas` directly.

- [ ] **Step 1: Write failing tests** — count 31, exact id set, every style has cssClass + canvas.fill, `getStyle("nope")` → normal.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** registry + CSS. Each style visually distinct per its name; keep text legible over video (default stroke/shadow unless style is deliberately light like Whisper Light).
- [ ] **Step 4: Run tests + build** — PASS.
- [ ] **Step 5: Commit** — `feat: 31-style caption registry (CSS + canvas tokens)`

### Task 4: Animations + caption overlay renderer

**Files:**
- Create: `src/overlay/animations.css`, `src/overlay/render.ts`
- Test: `src/overlay/render.test.ts` (DOM via jsdom-less Vitest `environment: jsdom` if needed — prefer testing pure `captionWindow(t, captions)` + class assignment builder `buildCaptionHTML(caption, words, activeWordId, project)` returning descriptors; renderer applies them)

**Interfaces:**
- Consumes: Task 2 `Caption/Word/Project/resolveStyleId`, Task 3 `getStyle`.
- Produces: `ANIMATIONS: AnimDef[]` (6 ids, `inClass,outClass`); `activeCaptionAt(captions, t): Caption | null` (binary search or linear fine, document choice); `renderCaptionOverlay(el, caption, wordsById, activeWordId, project)` — sets innerHTML-free DOM (createElement/textContent only), wraps each word in `.w` span with `data-wid`, style class from resolver, font vars (`--cap-font-size` etc. from project), position class; key-based re-entry so in-animation runs once per caption change; `clearOverlay(el)`.

- [ ] **Step 1: Write failing tests** — `activeCaptionAt` boundaries (before first → null, gap → null, exact start inclusive), descriptor builder: trigger word gets special class, per-word override wins, karaoke active word marked.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** animations.css keyframes (pop-in scale .8→1 overshoot subtle, fade-up translateY 8px, mask-slide-up clip-path inset, slam scale 1.15→1 fast, typewriter clip-path width steps not required — use inset reveal, soft-scale .92→1) each with `.anim-out-*` reverse pairs, durations from `--anim-ms`, stagger via inline `animation-delay` capped 30ms×index; gate motion-heavy keyframes under `prefers-reduced-motion: no-preference`, reduced-motion gets plain 80ms fade. Renderer per above.
- [ ] **Step 4: Run tests + build** — PASS.
- [ ] **Step 5: Commit** — `feat: 6 caption animations and DOM overlay renderer`

### Task 5: Transcription — local Whisper pipeline + live mic

**Files:**
- Create: `src/transcribe/whisper.ts`, `src/transcribe/worker.ts`, `src/transcribe/live.ts`, `src/transcribe/audio.ts`
- Test: `src/transcribe/audio.test.ts` (pure: `mapWhisperChunks(chunks)` trims leading space, drops empty/whitespace-only chunks, clamps end>=start, preserves 2dp timestamps; `decodeTo16kMono` NOT unit-tested — needs AudioContext), build verifies lazy worker chunk split. NEVER import `@huggingface/transformers` in Vitest/Node (native deps break Windows tooling).

**Interfaces:**
- Consumes: Task 2 `Word` and `newId()` from `model/project.ts`; research brief `.superpowers/sdd/2026-12-24-helium-tools/research-whisper.md` (controller supplies path in dispatch).
- Produces: `decodeTo16kMono(file: Blob): Promise<Float32Array>` (AudioContext decode + OfflineAudioContext resample 16000 Hz mono — rate is unchecked by the model, wrong rate = silent garbage); `mapWhisperChunks(chunks: {text:string; timestamp:[number,number]}[]): Word[]` (trim, drop empties, kind:"word", trigger computed later by model layer — do NOT set trigger here beyond false); `type TranscribeProgress = {phase:"loading-model", file:string, progress:number} | {phase:"transcribing"} | {phase:"done"}`; `transcribeAudio(samples: Float32Array, opts:{modelId, onProgress, signal}): Promise<Word[]>` — Web Worker primary (`new Worker(new URL("./worker.ts", import.meta.url), {type:"module"})`, postMessage with transferable buffer, progress relayed), main-thread fallback if Worker construction fails; worker lazy-imports `@huggingface/transformers` v3, sets `env.allowLocalModels=false`, probes `'gpu' in navigator` → `{device:"webgpu", dtype:"fp16"}` else `{device:"wasm", dtype:"q8"}`, try/catch device fallback to wasm; single call `pipe(samples, {return_timestamps:"word", chunk_length_s:30, stride_length_s:5})` (built-in token-level overlap dedupe — NO manual windows, NO text dedupe of results, leave `force_full_sequences` default false); AbortSignal discards result via token (in-flight inference cannot be interrupted — document in UI copy path); `startLiveMic(onWord, onError): {stop()}` Web Speech API continuous, interim replaced, final words timestamped from capture start; feature-detect `webkitSpeechRecognition`.

- [ ] **Step 1: Write failing tests** — `mapWhisperChunks`: leading-space trim, empty drop, end<start clamp, order preserved.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** per Interfaces; add `@huggingface/transformers` dep (v3); no Vite config needed by default (WASM from jsDelivr CDN at runtime is accepted for v1); never top-level/static import; worker must not be imported by tests.
- [ ] **Step 4: Run tests + build** — PASS; report worker/transformers chunk filenames prove code-split; state honestly whether a real Whisper run (model download) was executed or remains a manual check.
- [ ] **Step 5: Commit** — `feat: local Whisper transcription and live-mic mode`

### Task 6: Sound-caption suggestions + manual insert

**Files:**
- Create: `src/soundevents/detect.ts`
- Test: `src/soundevents/detect.test.ts`

**Interfaces:**
- Consumes: Task 5 `Float32Array` samples + sampleRate.
- Produces: `type SoundSuggestion = { start:number; end:number; label:"*laughing*"|"*screaming*"|"*music*" }` (exact labels `*laughing*`, `*screaming*`, `*music*` — no leading spaces); `detectSoundEvents(samples, sampleRate): SoundSuggestion[]` — 100ms frames RMS + spectral centroid (zero simplified FFT or ZCR proxy documented), sustained loud+high ≥0.4s → screaming; rhythmic burst pattern (≥3 bursts <1.2s gaps) → laughing; continuous mid-energy ≥2s → music; merge adjacent, cap 50 suggestions; pure function, no DOM.

- [ ] **Step 1: Write failing tests** — silence → [], synthetic loud 440Hz-ish noise burst → screaming, burst train → laughing, short click <0.4s → [].
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** per Interfaces (simple DSP, documented thresholds at top of file).
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `feat: heuristic sound-caption detection (*laughing*/*screaming*/*music*)`

### Task 7: Editor UI — transcript strip, inspector, grouping, source panel

**Files:**
- Create: `src/ui/editor.ts`, `src/ui/inspector.ts`, `src/ui/source.ts`
- Modify: `src/main.ts` (wire), `index.html` if ids need additions from Task 1

**Interfaces:**
- Consumes: Tasks 2–6 public APIs; a small store: implement `src/state.ts` here exporting `createStore(initial): {get(), set(patch), subscribe(fn)}` used by main wiring (keep tiny, no framework).
- Produces: `mountEditor(el, store, callbacks)` — word chips (content-visibility auto), click chip seeks + selects, double-click/Enter edits text inline (input swap, Enter commit, Esc cancel), selected word & caption inspector targets, Delete key removes selected word, `[`/`]` nudge ±100ms (Shift ±500ms), Add-word-at-playhead + Add-sound-caption (`*laughing*` default, editable label menu laughing/screaming/music/custom) buttons, accept/dismiss suggestion chips; `mountInspector(el, store)` — scope tabs Default/Special/Selected, style grid (31 buttons, live mini-preview word "murder" rendered with class), font family select + size range 18–96, color inputs (fill/stroke/background) writing overrides into scope target (Default→`project.font`, Special→`project.specialFont`, Selected word→`word.styleId`/`word.font`; Selected caption→same writes applied to every word in the caption per spec ruling 2), in/out animation selects + duration range 120–600, position select, trigger-words chip editor (add/remove), words-per-caption stepper 1–9 wired to store; `mountSource(el, store, callbacks)` — dropzone/picker → video URL + decode + transcribe wiring (calls Task 5/6, progress UI, cancel), model select, live-mic button tied to player clock-less timestamps.

- [ ] **Step 1: Write failing test** — store subscribe/set; editor grouping re-render count when stepper changes 2→9 (jsdom). If jsdom setup cost high, test store only + build is gate — state choice in report.
- [ ] **Step 2: Run** — expect FAIL / missing modules.
- [ ] **Step 3: Implement** all three mounts + main wiring for source→words→overlay data flow (player sync itself lands Task 8; editor must still render with a provided `getTime()` callback defaulting 0).
- [ ] **Step 4: Run tests + build** — PASS.
- [ ] **Step 5: Commit** — `feat: transcript editor, style inspector, source/transcribe panel`

### Task 8: Player sync + canvas caption renderer

**Files:**
- Create: `src/player/player.ts`, `src/export/canvasCaption.ts`
- Test: `src/export/canvasCaption.test.ts` (pure: `measureCaptionLayout(words, style, canvasW)` returns line breaks given injected `measureText` fn)

**Interfaces:**
- Consumes: Tasks 2–4; `#stage video`.
- Produces: `mountPlayer(stageEl, getProject, onTime): {video, play(), pause(), seek(t), destroy()}` — single rAF loop while playing (and on seek/timeupdate when paused), updates overlay via Task 4 renderer only when active caption/word changes (cache key), transport buttons (play/pause, −5s, +5s, time display `m:ss / m:ss`), keyboard Space/arrows when not in input; `drawCaption(ctx, caption, words, activeWordId, project, W, H)` — canvas twin of DOM overlay: word wrap metric, per-word style from resolver + `StyleDef.canvas`, karaoke highlight (active word accent fill/scale 1.08), position bottom 8% / center / top 8%, font `700 {size}px {family}` with size = project.font.size × (H/720); `measureCaptionLayout` pure helper; plus `captionAnimProgress(caption, t, project): { alpha: number; scale: number; clipReveal: number }` pure helper (export reproduces in/out progress for all 6 animations per spec ruling 5 — pop-in/slam/soft-scale via scale+alpha, fade-up via alpha+offsetY folded into scale test, mask-slide-up/typewriter via clipReveal 0→1; out phase mirrors in over the final animMs). DOM overlay (Task 4) remains the preview reference.

- [ ] **Step 1: Write failing tests** — layout wraps at width, single long word doesn't overflow loop, karaoke index passthrough.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** per Interfaces.
- [ ] **Step 4: Run tests + build** — PASS.
- [ ] **Step 5: Commit** — `feat: synced player and canvas caption renderer`

### Task 9: Export — burned-in video + files, autosave, polish wiring

**Files:**
- Create: `src/export/exporter.ts`, `src/project/autosave.ts`
- Modify: `src/main.ts`, `index.html` (export dialog contents), `src/styles/app.css` (dialog/progress polish if needed)

**Interfaces:**
- Consumes: Tasks 2,3,7,8; research brief audio strategy.
- Produces: `PRESETS` per Global Constraints; `probeMime(hasAudio): {mime: string; ext: "mp4"|"webm"} | null` trying in order `video/mp4;codecs=avc1.64003E,mp4a.40.2` (audio only) / `video/mp4;codecs=avc1.64003E`, `video/webm;codecs=vp9,opus`, `video/webm;codecs=vp8,opus`, `video/mp4`, `video/webm` (export research brief); final extension/blob type ALWAYS from `recorder.mimeType`; `exportVideo(opts:{videoEl, project, preset, onProgress, signal}): Promise<{blob, ext, audioNotice?: string}>` — dedicated export `<video>` element (never route the preview element through WebAudio twice), hidden canvas at preset size (source = videoWidth/Height capped 2560, letterboxed preserve-aspect); order: seek 0 → await seeked → draw first frame → build stream → `recorder.start(1000)` → play; draw via `requestVideoFrameCallback` when available (sync/progress from `metadata.mediaTime`) else rAF deduped by currentTime; audio: first try `video.captureStream()` audio track, else AudioContext `createMediaElementSource` (cached once per element) → `MediaStreamDestination` + zero-gain monitor to destination, `resume()` inside click handler; never both (echo); neither → proceed silent with `audioNotice: "Sound can't be recorded in this browser, so the exported video will be silent. You can continue, or try Chrome, Edge, or Firefox for sound."`; `audioBitsPerSecond: 192000`; progress = mediaTime/duration; AbortSignal cancels callback, pauses, stops recorder discarding chunks, stops tracks; `downloadBlob(blob, filename)`; `exportCaptions(project, kind:"srt"|"vtt"|"json")` using Task 2 serializers; `createAutosave(store, key="helium-tools-project-v1")` debounced save + `loadAutosave(): Project | null` with shape guard; export `<dialog>` wiring (preset select, format buttons, progress bar, cancel, audio notice line), native `showModal()`.

- [ ] **Step 1: Write failing tests** — PRESETS exact values; probeMime picks first `MediaRecorder.isTypeSupported` true from injected list fn; autosave round-trip + corrupt JSON → null.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** per Interfaces + dialog wiring + autosave subscribe in main.
- [ ] **Step 4: Run tests + build** — PASS.
- [ ] **Step 5: Commit** — `feat: burned-in video export, caption files, autosave`

### Task 10: Hardening pass — empty/error states, README, final verification

**Files:**
- Create: `README.md`
- Modify: `src/main.ts`, `src/styles/app.css`, `index.html` (empty-state copy, error toasts region `role="status"`)

**Interfaces:**
- Consumes: all prior tasks.
- Produces: demo-seed button ("Load demo captions" inserts 12 sample words incl. trigger + `*laughing*` so users can try styling without a file); global error surface for transcribe/export failures with retry; verify list in README: run dev, local-only privacy note, model download note, browser support, shortcuts; fresh `npm ci && npm run test && npm run build` green.

- [ ] **Step 1: Failing check** — `npm run test` currently green; demo-seed function test written first: `seedDemoWords(now)` returns words incl. trigger + sound word (export from `model/project.ts` patch or `main.ts` helper — choose `src/model/demo.ts`).
- [ ] **Step 2: Run** — expect FAIL (demo module missing).
- [ ] **Step 3: Implement** demo seed, error surface, README.
- [ ] **Step 4: Full verify** — `npm run test && npm run build` PASS; note any manual-only checks (real Whisper/browser playback) honestly in commit body/report.
- [ ] **Step 5: Commit** — `feat: demo seed, error states, README; hardening pass`
