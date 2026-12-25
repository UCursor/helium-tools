<p align="center">
  <img src="assets/logo.png" alt="Helium Tools Logo" width="96" height="96" />
</p>

<h1 align="center">Helium Tools</h1>

<p align="center">
  <strong>A 100% local, in-browser captions studio.</strong><br />
  Upload a video → transcribe with Whisper right on your device → style, animate &amp; drag captions → export burned-in video or SRT/VTT/JSON.
</p>

<p align="center">
  <a href="https://helium-tools.pages.dev"><strong>Live Studio → helium-tools.pages.dev</strong></a> ·
  <a href="helium-tools.html">Standalone HTML</a> ·
  <a href="#styles-31">31 Styles</a> ·
  <a href="#animations-14">14 Animations</a> ·
  <a href="LICENSE">MIT License</a>
</p>

<p align="center">
  <img src="assets/previews/studio-desktop.png" alt="Helium Tools Studio Preview" width="100%" />
</p>

---

## Highlights

- **100% Private & Local:** Audio, video, and captions never leave your browser. No server, no uploads, no accounts, no analytics.
- **Fast Streaming Whisper Transcription:** Runs `@huggingface/transformers` inside an off-main-thread **Web Worker** in **15-second overlapping chunks**, so captions appear live as they generate while the UI stays smooth. Supports **Auto-detect** plus 13 languages and **Tiny / Base / Small** models.
- **Direct Canvas Dragging & Guides:**
  - **Drag** any caption to reposition globally with magnetic snapping guides (center H/V, thirds, safe zones)
  - **`Ctrl` + Drag** for free pixel-exact placement (no snapping)
  - **`Shift` + Drag** to reposition just a single word
- **Word-by-Word Reveal & Per-Word Editing:** Progressive **One by one** reveal (or **All at once**), click any word to edit text, timing, font, style, and In/Out animation individually, plus **Solo**, **Apply line**, and **Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`).
- **Shorts, Square & Landscape Ready:** Dynamically locks canvas aspect ratio to `9:16`, `1:1`, `16:9`, or any native source resolution without stretching.
- **Full Mobile Support:** Responsive single-column layout with sticky tabs, thumb-reachable Transcribe bar, horizontal swipeable transcript strip, safe-area padding, and `16px` inputs (no iOS auto-zoom).
- **Flexible Exports:** Burned-in video (`Original`, `480p`, `720p`, `1080p`, `1440p`, `2160p`, `30/60 fps`, `4–50 Mbps`) plus **SRT**, **VTT**, and **JSON** project save/load.
- **Pure OLED 2-Color UI:** Minimal `#000000` black & `#FFFFFF` white studio chrome with zero clutter.

---

## Styles (31)

Searchable live `<canvas>` style swatches built with `Inclusive Sans` and custom font overrides:

| Category | Styles |
| --- | --- |
| **Core** | `minded`, `normal` |
| **Editorial** | `Paper Cutout`, `Double Ink`, `Boxed Duo` |
| **Impact** | `Warning Red`, `Pure Brutal`, `Invert Flash`, `Heavy Block`, `Crimson Core`, `Bloodline` |
| **OLED / Minimal** | `Whisper Light`, `Clean Underline`, `Quiet Bold` |
| **Analog / Retro** | `Blueprint`, `Film Burn` |
| **Comic / Halftone** | `Ink Bleed`, `Speech Bubble`, `Zine Cut`, `Chunky 3D Extrude` |
| **Material / Chrome** | `Ice Glass`, `Copper Wire`, `Obsidian Gloss`, `Matte Clay`, `Frosted Slate`, `Bronze Plaque`, `Titanium`, `Ceramic White`, `Crimson Lacquer` |
| **Kinetic** | `Rubber Pop`, `Mask Slide Up` |

### Font Options

Clean (`Inter`, `Inclusive Sans`, `DM Sans`, `Plus Jakarta Sans`), Grotesk (`Space Grotesk`, `Bricolage Grotesque`, `Syne`, `Archivo Black`), Display (`Bebas Neue`, `Oswald`, `Anton`), Playful (`Bangers`, `Luckiest Guy`, `Rubik Bubbles`, `Fredoka`, `Comic Neue`), Serif (`Playfair Display`), and Mono (`JetBrains Mono`, `Special Elite`).

---

## Animations (14)

Separate **In** and **Out** animation pickers with **hover-to-play** live previews and adjustable duration (`120–700 ms`):

`None` · `Pop` · `Rubber Pop` · `Mask Slide Up` · `Slide Down` · `Slide Left` · `Slide Right` · `Fade` · `Zoom Slam` · `Drop` · `Whip Skew` · `Blur Fade` · `Shake` · `Typewriter`

Active-word emphasis modes: **Off** · **Scale** · **Lift** · **Glow**

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` / `→` | Seek −5s / +5s |
| `[` / `]` | Nudge selected word −0.1s / +0.1s (`Shift` for ±0.5s) |
| `Delete` | Delete selected word |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Esc` | Deselect word |

---

## Run Locally

### Option 1 - Standalone single-file HTML (zero install)
Serve `helium-tools.html` over local HTTP (e.g. `npx serve .`) or open **[helium-tools.pages.dev](https://helium-tools.pages.dev)**.

### Option 2 - Vite + TypeScript source app
```bash
npm ci
npm run dev       # http://localhost:5173
npm test          # Vitest unit tests
npm run build     # Production build -> dist/
```

### Deploy to Cloudflare Pages
Upload **[heliumtools-pages.zip](heliumtools-pages.zip)** (or connect this repo with output directory `heliumtools-pages`) in **Cloudflare Dashboard → Workers & Pages → Pages**.

---

## Guides

- **Auto-CAPS on loud speech (OFF by default):** Right sidebar → **More options** (above **Transcribe**) → toggle **Loud = CAPS**.
- **Arabic / Darija / RTL:** Pick **Arabic** in the language dropdown (handles MSA, Darija, Egyptian, and Levantine) and choose an Arabic font (**Alexandria**, **Lalezar**, **Changa**, **IBM Plex Sans Arabic**, **Readex Pro**, **Cairo**, **Tajawal**, **El Messiri**, **Aref Ruqaa**).
- **Edit words inline & Find/Replace:** Double-click any caption word directly on the preview canvas (`Enter` to save, `Esc` to cancel), or use **Replace** / **`-0.1s` / `+0.1s`** / **Tidy** in the Transcript bar.
- **Import & Export:** Load **JSON / SRT / VTT** subtitles to style existing captions. Export **SRT**, **VTT**, styled **ASS** (for fast offline burns in ffmpeg/DaVinci), **JSON**, or burned-in video. Press **`?`** for keyboard shortcuts.
- **Custom style & custom font:** In the **Style** tab, click **`+ Font`** to load a local `.ttf`/`.otf`/`.woff2` font, or expand **Custom style** to configure fill, gradient, outline, stroke width, pill background, and **Copy code**.
- **Share preset link:** Open **Export** → click **Share preset link** to copy a `#preset=...` URL anyone can open.
- **Audio & `.zip` support:** Upload video, audio (`.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.flac`, `.opus`, `.weba`), or a `.zip` containing media (unzipped locally).
- **Free disk space:** Open **More options** → **Delete cached models**.

---

## License

Released under the [MIT License](LICENSE) - © 2026 [UCursor](https://github.com/UCursor).

Third-party notices:
- **Paper Shaders** (`@paper-design/shaders`) - [Apache License 2.0](http://www.apache.org/licenses/LICENSE-2.0)
