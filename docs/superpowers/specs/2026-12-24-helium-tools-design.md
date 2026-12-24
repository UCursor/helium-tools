# Helium Tools — Design

**Intent.** A captions studio that runs entirely in the user's browser: upload a video, transcribe it locally, edit word-by-word captions, style them (default, trigger-word special, or per-word), preview in a synced player, and export burned-in video at a chosen quality plus SRT/VTT/JSON. Nothing is uploaded to a server.

**Why.** Fast short-form caption workflows (murder/kill/crazy moments, *laughing* sound captions) currently need a cloud editor plus a separate caption tool. Helium makes the whole loop local, editable, and style-driven.

## Goals

- Upload video (drag/drop or picker); extract audio in-browser; transcribe locally.
- Word-level editable transcript timeline; user can fix misheard words, insert/delete/split words, add sound captions (*laughing*, *screaming*, …).
- Captions grouped 1–9 words per caption, default 2, changeable anytime (re-groups instantly).
- Trigger words (default list incl. murder, kill, crazy, special — user-editable) automatically take the "special" style.
- Any single word or caption can be overridden to any style without changing defaults.
- All 31 approved styles from `helium-approved-gallery.html` recreated by name (the gallery file contains names only, no CSS values — recreation from names is a stated call, user can correct per-style).
- 6 animations with separate in/out controls; user can change font, size, colors, position, stroke/background per default/special/per-word scope.
- Live preview player synced to `currentTime` (requestAnimationFrame, no polling timers).
- Export: burned-in video at 480p / 720p / 1080p / 1440p / source (canvas + MediaRecorder, realtime, bitrate by preset) and SRT / VTT / JSON downloads.
- Smooth, subtle micro-animations on UI (opacity/transform only, compositor-friendly) that feel authentic, never exaggerated; `prefers-reduced-motion` respected.
- Performance: virtualized-feeling transcript rendering (render active window + cap DOM nodes), lazy model download, chunked transcription with progress, no layout thrash in the playback loop.

## Non-goals / anti-goals

- No server, accounts, cloud storage, or analytics. Failure mode to avoid: silently sending audio/video anywhere.
- No multi-speaker diarization in v1 (single-speaker + timestamps; speaker labels out of scope).
- No ffmpeg.wasm in v1 (multi-thread needs COOP/COEP; single-thread is slower than realtime for HD and bloats load). Canvas realtime export is the v1 path; its tradeoff (export takes playback duration) is stated in UI.
- Anti-goal: a caption tool that cannot be corrected — every transcribed word must be editable inline; auto sound-labels are heuristic suggestions the user can delete.

## Constraints

- Browser-only. Requires a modern Chromium-class browser for best Whisper/WebGPU paths; graceful WASM fallback.
- Transcription: Transformers.js Whisper v3 (`@huggingface/transformers`; `Xenova/whisper-tiny.en` default fast-good tradeoff, selectable `whisper-base.en`) with `return_timestamps: "word"` and built-in chunking `{chunk_length_s: 30, stride_length_s: 5}` on the full 16 kHz mono buffer (token-level overlap dedupe; manual windows rejected per research brief), run in a Web Worker with main-thread fallback, WebGPU `fp16` / WASM `q8` probed. Live-mic mode via Web Speech API where available (Chrome), clearly labelled, words append editable.
- Sound captions: loudness/pitch heuristic over the decoded waveform proposes *laughing* / *screaming* / *music* segments (user-confirmed, deletable); manual insert always available. Heuristics are suggestions, never silent truth.
- Export honesty: canvas captureStream + MediaRecorder; container/codec follows browser support probe (`video/mp4` if supported else `video/webm`); resolution presets scale the canvas, captions re-rendered at export size (not scaled bitmaps).
- Fonts: bundled/system stack + Google Fonts loaded on demand by name; export uses loaded fonts only.
- State lives in-memory + `localStorage` project autosave (words, styles, settings); no backend.

## Approaches considered

1. **Vite + vanilla TypeScript, multi-file modules (CHOSEN).** Partitioned files (`styles`, `animations`, `transcript`, `transcribe`, `player`, `editor`, `exporter`, `ui`) map 1:1 to swarm tasks with disjoint ownership — parallel-capable, reviewable, no giant file. Served locally (`npm run dev` / `npm run preview`); production build is static.
2. **Single self-contained `index.html`.** Portable/double-clickable, but every swarm task edits one file (conflicts), Whisper worker + model fetch still need http(s) origin, and testing splits poorly. Rejected for build velocity; a single-file *export* of the built site is a possible later packaging step.
3. **React SPA.** Strong editor state story, but dependency + re-render model fights the 60fps caption-overlay loop (needs the same imperative rAF path anyway) and slows first ship. Rejected for v1.

User approved: chosen approach shape left to builder ("anything you need"), engine = "best that runs fast and good at the same time" → Approach 1 + Whisper tiny.en default (CT2/WASM-fast) with base.en accuracy option + Web Speech live mode.

## Design

### Layout (what the user sees)

```
┌ Header: HELIUM TOOLS · project name · Export ▾ · saved-locallly chip ┐
├ Left: Source ─────────┬ Center: Player ───────────┬ Right: Style inspector ┤
│ upload dropzone       │ video + caption overlay   │ scope: Default/Special/Selected │
│ or live-mic panel     │ transport + scrubber      │ style grid (31, live preview)   │
│ model select, progress│ word-under-playhead       │ font/size/colors/position       │
│ trigger-word chips    │                           │ in/out animation + duration     │
│ sound-caption tools   │                           │                               │
├ Bottom: Transcript strip — every word a chip; click seeks, click word edits text, │
│  selected word/caption controls above; grouping stepper 1–9 (default 2)           │
└ Footer/status: transcription progress, export progress, hints                     ┘
```

Responsive: panels stack under 1024px (player first, inspector below), transcript strip scrolls horizontally.

### Core model

```ts
type Word = { id: string; text: string; start: number; end: number;
  kind: "word" | "sound";            // sound => *laughing* etc.
  styleId: string | null;             // per-word override
  trigger: boolean; }                 // derived, cached
type Caption = { id: string; wordIds: string[]; start: number; end: number; styleId: string | null };
type Project = { words: Word[]; wordsPerCaption: number /*1..9 default 2*/;
  defaultStyleId: string; specialStyleId: string;
  font: FontSpec; inAnim: AnimId; outAnim: AnimId; animMs: number;
  triggerWords: string[]; position: "bottom" | "center" | "top" };
```

Grouping is a pure function `groupWords(words, perCaption) → Caption[]`: sound words always form their own caption; triggers don't split a caption. Effective style resolution: `word.styleId ?? caption.styleId ?? (trigger ? special : default)`, with font/color overrides layered from inspector scope.

### Styles (31, recreated from gallery names)

Core: murdered, normal · Editorial: Paper Cutout, Double Ink, Boxed Duo · Impact: Warning Red, Pure Brutal, Invert Flash, Heavy Block, Crimson Core, Bloodline · OLED/Minimal: Whisper Light, Clean Underline, Quiet Bold · Analog/Retro: Blueprint, Film Burn · Comic/Halftone: Ink Bleed, Speech Bubble, Zine Cut, Chunky 3D Extrude · Material/Chrome: Ice Glass, Copper Wire, Obsidian Gloss, Matte Clay, Frosted Slate, Bronze Plaque, Titanium, Ceramic White, Crimson Lacquer · Kinetic: Rubber Pop, Mask Slide Up.

Each style = CSS class token set (color, background, stroke/shadow, weight, transform/skew, letter-spacing) + a canvas-render spec (same tokens consumed by 2D canvas export so preview ≈ export). One source of truth: `STYLES` registry objects with `cssVars` + `canvas` fields.

### Animations (6 in, 6 out pairings, user picks independently)

Pop In, Fade Up, Mask Slide Up, Slam, Typewriter Reveal, Soft Scale — each with in/out keyframe pair, duration slider (120–600ms), subtle stagger per word (≤30ms/word). UI micro-motion: panels `@starting-style` entry, hover lifts via transform only, native `<dialog>` for export/settings, all gated by `prefers-reduced-motion: no-preference` opt-in; caption flash animations never exceed 3 flashes/s.

### Transcription pipeline

Upload → decode audio with WebAudio to 16 kHz mono → one lazy-loaded Whisper pipeline call over the full buffer using built-in `{chunk_length_s:30, stride_length_s:5}` chunking and token-level overlap deduplication → word-timestamped results. Do not manually window audio or text-dedupe returned words. Show determinate model-download progress and indeterminate inference progress; cancel discards the in-flight result. Let the user choose tiny.en (default) or base.en before transcription. Live mic: Web Speech API continuous interim→final words appended with timestamps from capture start.

### Sound captions

Waveform heuristic: RMS energy + zero-crossing/spectral-centroid per 100 ms frame flags loud sustained/high-pitch spans → propose `[start,end,label]` chips (*screaming* loud+high, *laughing* rhythmic bursts) the user accepts/dismisses; manual "Add sound caption at playhead" always normalized to `*label*`, own caption, editable text.

### Export

- Video: offscreen canvas at preset size, draw each frame (video frame via `drawImage` on a muted clone `<video>` stepped by rAF clock + caption render from same style tokens, word-by-word karaoke highlight), `captureStream(30)` + MediaRecorder (mime probe mp4→webm, `videoBitsPerSecond` per preset), realtime with progress = elapsed/duration; cancelable; audio reattached by recording the element's `captureStream` audio track where available, else video-only with a clear notice (browser limit, stated in UI).
- SRT/VTT/JSON from grouped captions (grouping honored), downloaded via Blob.

### Accessibility & performance calls (builder-settled)

Landmarks (`header/main/aside`), native buttons/inputs/dialog, labelled controls, visible focus, keyboard: space play/pause when not editing, arrows seek ±1s/±5s, `[`/`]` nudge selected word timing. rAF single loop syncs overlay+strip highlight; transcript DOM capped by rendering all words but updating classes only (≤ ~5k words fine) with `content-visibility: auto` on offscreen chips.

## Left to builder

Exact per-style CSS values, chunk overlap dedupe details, heuristic thresholds, preset bitrates, and theme tokens — all inside stated constraints. Speaker diarization, ffmpeg.wasm, single-file packaging: explicitly later.

**Spec authority note:** no separate spec file exists beyond this doc; conflicts resolve against this doc.

## Builder-check rulings (2026-12-24, controller-settled)

1. **Scoped overrides:** Default scope edits `Project.font` (+ default style tokens); Special scope edits `Project.specialFont?: Partial<FontSpec>` layered over the special style; Selected scope writes `Word.styleId` / `Word.font` on the selected word(s). Switching a style never discards font/color overrides — overrides are a separate layer from style choice. Effective font resolution: `word.font ?? (trigger ? specialFont : font) ?? style canvas defaults`.
2. **Caption overrides vs regrouping:** Captions are derived views, never persisted entities. A "selected caption" edit writes the override onto every word in that caption, so changing words-per-caption (1–9) or insert/delete can never orphan an override. `Caption.styleId` exists only as a transient render convenience and is excluded from autosave/serialization.
3. **Live-mic timeline:** Standalone dictation. Word timestamps start at 0 when mic capture starts, independent of any loaded video clock. UI badges the mode "Live dictation"; burned-in video export requires a loaded video (SRT/VTT/JSON export always available).
4. **Autosave promise (v1):** Single project. Restores words, styles, settings, triggers — NOT the video file (blob URLs do not survive reload). After reload the user reattaches the same video file manually; caption timings re-align automatically. `localStorage` only; no multi-project library in v1.
5. **Export animation fidelity:** Burned-in export reproduces caption in/out animation progress on canvas for all 6 animations (scale/opacity/clip-reveal approximations of the CSS keyframes, caption-local timing, per-word stagger simplified to caption level) plus karaoke highlight. Preview remains the fidelity reference.
6. **Browser/hosting envelope:** v1 targets Chromium desktop served over http(s) locally (`npm run dev`/`preview`). Firefox/Safari degrade gracefully (mime probing, optional audio track, Web Speech may be absent). First-run model download from the Transformers.js remote host is accepted and then cached; Google Fonts load on demand. Mobile layout stacks but transcription performance there is not a v1 promise.
