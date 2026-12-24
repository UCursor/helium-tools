# Helium Tools

A 100% local, in-browser captions studio built with Vite and strict TypeScript. Drop a video, transcribe locally with Whisper, edit word-level captions with trigger-word styles and `*sound*` cues, style everything with 31 approved presets and 6 in/out animations, and export burned-in video or SRT/VTT/JSON files.

## Quick start

```bash
npm ci
npm run dev
```

Other scripts:

- `npm test` — runs the Vitest unit test suite
- `npm run build` — type-checks (`tsc -b`) and builds the production bundle into `dist/`

## Privacy & local-only design

- Audio, video, and transcript data never leave your browser. There is no backend, no upload endpoint, and no analytics.
- Project settings, words, styles, and trigger words autosave locally to `localStorage` under `helium-tools-project-v1` (debounced 400 ms). After reloading the page, reattach your video file manually to preview or export burned-in video.

## Model download note

- File transcription uses `@huggingface/transformers` v3 inside a Web Worker (with main-thread fallback) and is code-split out of the initial bundle.
- Default model: `Xenova/whisper-tiny.en`. Optional model selector: `Xenova/whisper-base.en`.
- The first run downloads the selected model weights from the configured CDN and caches them in the browser. Model-download progress is determinate per file; transcription runs with built-in 30 s / 5 s strided chunking on the decoded 16 kHz mono buffer.

## Features

- **1–9 words per caption** (default `2`); `*sound*` captions always form their own standalone line.
- **31 approved caption styles** shared between the DOM overlay preview and the canvas export renderer.
- **Trigger words** (whole-word, punctuation-stripped, case-insensitive) automatically switch to the special style (default `warning-red`; default base style `murdered`).
- **Sound-event detection** suggests `*laughing*`, `*screaming*`, and `*music*` markers from decoded audio.
- **Live mic dictation** (feature-detected Web Speech API; standalone clock from mic start).
- **6 in/out animations** (`pop-in`, `fade-up`, `mask-slide-up`, `slam`, `typewriter`, `soft-scale`) with 120–600 ms duration (default 220 ms) and reduced-motion support.
- **Burned-in video export** at `480p`, `720p`, `1080p`, `1440p`, or `source` (native capped at 2560 px), plus **SRT**, **VTT**, and **JSON** downloads.
- **Try without a video:** click **Load demo captions** in the header to insert 12 sample words including trigger words and `*laughing*`.

## Browser support

- **Primary:** Chromium desktop (Chrome / Edge) over local `http://` for WebGPU/WASM Whisper, Web Speech live mic, and `MediaRecorder` MP4/WebM export with audio.
- **Graceful fallbacks:** Firefox and Safari remain usable with WASM fallback, probed MIME types, and an explicit silent-export notice if audio capture is unavailable in that browser.

## Keyboard shortcuts

| Context | Shortcut | Action |
| --- | --- | --- |
| Player (outside inputs) | `Space` | Play / pause |
| Player (outside inputs) | `ArrowLeft` / `ArrowRight` | Seek −5 s / +5 s |
| Dropzone | `Enter` / `Space` | Open file picker |
| Transcript word chip | `Enter` | Edit word text inline |
| Transcript word chip | `[` / `]` | Nudge word timing |

## Manual verification checklist

Automated unit tests and production builds cannot exercise real browser media/hardware APIs. Verify these manually in a browser:

1. Upload a local video and confirm Whisper model download, transcription, and word timestamps.
2. Test `Xenova/whisper-base.en` switching and cancelling an in-flight transcription.
3. Verify WebGPU → WASM fallback and offline/CDN-error recovery message.
4. Test Live mic permission prompt, denial message, and live word insertion in Chrome/Edge.
5. Verify burned-in export at `1080p` on both a 4K landscape video and a 9:16 portrait video (letterboxing, caption scale, audio sync, final container extension).
6. Verify `prefers-reduced-motion: reduce` disables travel/scale/clip motion in the overlay and UI.
