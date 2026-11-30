# Exporting Mermaid Diagrams to High-Resolution PNG

Google Slides and PowerPoint reject raw `.svg` files (`"The image format is invalid or unsupported"`), and default PNG exports from the Mermaid preview can look blurry on a projector.

Use this two-step workflow to export any `.mmd` diagram in this folder to a sharp high-resolution PNG.

## 1. Export as SVG from the Mermaid Preview
1. Open the `.mmd` file in your editor (for example, `diagrams/midRegisterPauseDiagram.mmd`).
2. Open the Mermaid preview and select your desired theme (e.g., **Redux** / **Redux Light**).
3. Click the **Download / Export** button and save it as **SVG** (e.g., `diagrams/midRegisterPauseDiagram.svg`).

## 2. Convert SVG to High-Resolution PNG

> **Important:** Mermaid **flowcharts** store node box text inside HTML `<foreignObject>` tags. Pure SVG renderers like `rsvg-convert` ignore `<foreignObject>` (producing empty boxes) and drop spaces between split `<tspan>` words. Always use headless **Brave / Chromium** for flowcharts (it also works for sequence diagrams).

### Works for ALL Mermaid SVGs (Flowcharts + Sequence Diagrams) — Headless Brave
Run from the repository root (replace the input/output paths, and change `SCALE=3` to `2` or `4` for smaller/larger resolution):

```bash
SVG="diagrams/midRegisterPauseDiagram.svg"
OUT="${SVG%.svg}.png"
SCALE=3

read W H < <(python3 -c '
import re, sys, math
s = open(sys.argv[1]).read()
_, _, w, h = map(float, re.search(r"viewBox=\"([^\"]+)\"", s).group(1).split())
print(math.ceil(w) + 20, math.ceil(h) + 20)
' "$SVG")

brave --headless --disable-gpu --hide-scrollbars \
  --force-device-scale-factor="$SCALE" \
  --window-size="${W},${H}" \
  --screenshot="$OUT" \
  "file://$(realpath "$SVG")"
```

### Batch-convert all `.svg` files in `diagrams/`
```bash
SCALE=3
for SVG in diagrams/*.svg; do
  OUT="${SVG%.svg}.png"
  read W H < <(python3 -c '
import re, sys, math
s = open(sys.argv[1]).read()
_, _, w, h = map(float, re.search(r"viewBox=\"([^\"]+)\"", s).group(1).split())
print(math.ceil(w) + 20, math.ceil(h) + 20)
' "$SVG")
  brave --headless --disable-gpu --hide-scrollbars \
    --force-device-scale-factor="$SCALE" \
    --window-size="${W},${H}" \
    --screenshot="$OUT" \
    "file://$(realpath "$SVG")"
done
```

### Sequence diagrams only (optional fast path with `rsvg-convert`)
Mermaid `sequenceDiagram` SVGs use native SVG `<text>` instead of `<foreignObject>`, so `rsvg-convert` also works cleanly on them:
```bash
rsvg-convert -w 1920 -b white diagrams/lockInSequenceDiagram.svg -o diagrams/lockInSequenceDiagram.png
```

## Notes & Troubleshooting
- **Why did `rsvg-convert` produce blank boxes on flowcharts?** Mermaid v11 `flowchart-v2` puts box labels inside `<foreignObject>` HTML elements, which `librsvg` (`rsvg-convert`) does not render. Using headless Brave/Chromium renders the full HTML+SVG identically to the preview.
- **Sequence diagrams looking cramped or tiny:** Add `'useMaxWidth': false` and larger spacing/font sizes in the `%%{init: {'sequence': ...}}%%` block (see `diagrams/lockInSequenceDiagram.mmd`).
- **Using Chromium/Chrome instead of Brave?** Replace `brave` with `chromium` or `google-chrome` in the command above.
