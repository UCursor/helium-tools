# Third-Party Notices

Helium Tools is licensed under the **MIT License** (see [`LICENSE`](LICENSE), Copyright © 2026 UCursor).

This file covers the **runtime and CDN dependencies actually used or loaded** by Helium Tools. Dev-only build/test tools (`vite`, `vitest`, `typescript`, `esbuild`, `rollup`) and unused OS-specific optional packages are intentionally excluded.

## Runtime & CDN Dependencies

| Component | Version | License | Notes |
|---|---|---|---|
| [`@huggingface/transformers`](https://github.com/huggingface/transformers.js) | `3.7.2` (CDN worker) / `^3.8.1` (`package.json`) | Apache-2.0 | Local in-browser Whisper transcription |
| [`onnxruntime-web`](https://github.com/microsoft/onnxruntime) | `1.22.0-dev.20250409-89f8206ba4` | MIT | WebAssembly runtime used by `@huggingface/transformers` |
| [`@paper-design/shaders`](https://shaders.paper.design) | `0.0.84` (pinned CDN) | Apache-2.0 | WebGL2 Heatmap button effect |

## Runtime-Fetched Models & Fonts (Not Bundled)

- **Whisper models (fetched at runtime from Hugging Face):** `onnx-community/whisper-{tiny,base,small,large-v3-turbo}_timestamped` and `Xenova/whisper-{tiny,base}.en`. Weights are not bundled in this repo; refer to each Hugging Face model card for its license terms.
- **Google Fonts (loaded via `fonts.googleapis.com` CDN):** 28 font families (including 9 Arabic fonts). Font binaries are not bundled in `heliumtools-pages/`; verify individual SIL Open Font License (OFL-1.1) terms if self-hosting.

## Node-Only Optional Dependency Note

- **`sharp` / `@img/sharp-libvips-*` (`LGPL-3.0-or-later`):** Pulled in transitively as optional Node.js dependencies of `@huggingface/transformers`. **Not** bundled or shipped in the static browser build (`heliumtools-pages/` or `dist/`).

## Project Assets & Vendor Trademarks

- **Project-owned:** `assets/logo.png`, `assets/favicon.png`, `assets/demo.wav`, `heliumtools-pages/demo.wav`, `assets/previews/studio-desktop.png`, and inline UI SVG icons.
- **Third-party brand marks (NOT MIT):** Inline SVGs inside the top-right **Agents** button represent **Claude** (Anthropic, Inc.), **Cursor** (Anysphere, Inc.), and **ChatGPT** (OpenAI, Inc.) and remain subject to each vendor's trademark/brand guidelines.

---

## Referenced License Texts

### Apache License 2.0
Applies to `@huggingface/transformers` and `@paper-design/shaders`. Full text: [https://www.apache.org/licenses/LICENSE-2.0](https://www.apache.org/licenses/LICENSE-2.0)

### MIT License
Applies to `onnxruntime-web` (Copyright © Microsoft Corporation).

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
