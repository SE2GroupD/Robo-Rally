# Exporting Mermaid Diagrams to High-Resolution PNG

Google Slides and PowerPoint reject raw `.svg` files (`"The image format is invalid or unsupported"`), and default PNG exports from the Mermaid preview can look blurry on a projector.

Use this two-step workflow to export any `.mmd` diagram in this folder to a sharp Full HD or 4K PNG.

## 1. Export as SVG from the Mermaid Preview
1. Open the `.mmd` file in your editor (for example, `diagrams/lockInSequenceDiagram.mmd`).
2. Open the Mermaid preview and select your desired theme (e.g., **Redux** / **Redux Light**).
3. Click the **Download / Export** button and save it as **SVG** (e.g., `diagrams/lockInSequenceDiagram.svg`).

## 2. Convert SVG to High-Resolution PNG (`rsvg-convert`)
Run from the repository root:

### Full HD (1920 px wide, white background)
```bash
rsvg-convert -w 1920 -b white diagrams/lockInSequenceDiagram.svg -o diagrams/lockInSequenceDiagram.png
```

### 4K (3840 px wide, extra sharp for slides)
```bash
rsvg-convert -w 3840 -b white diagrams/lockInSequenceDiagram.svg -o diagrams/lockInSequenceDiagram.png
```

### Transparent background
Omit `-b white`:
```bash
rsvg-convert -w 1920 diagrams/lockInSequenceDiagram.svg -o diagrams/lockInSequenceDiagram.png
```

### Batch-convert all `.svg` files in `diagrams/`
```bash
for f in diagrams/*.svg; do
  rsvg-convert -w 1920 -b white "$f" -o "${f%.svg}.png"
done
```

## Notes & Troubleshooting
- **Flowcharts with cropped or missing edge labels:** Add this init directive at the top of the `.mmd` file and use `<br/>` instead of `\n` so Mermaid emits native SVG `<text>` (which `rsvg-convert` renders cleanly without clipping):
  ```mermaid
  %%{init: {'flowchart': {'htmlLabels': false}, 'themeVariables': {'edgeLabelBackground': '#ffffff'}, 'themeCSS': '.edgeLabel rect { fill: #ffffff !important; opacity: 1 !important; }'}}%%
  ```
- **Sequence diagrams looking cramped or tiny:** Add `'useMaxWidth': false` and larger spacing/font sizes in the `%%{init: {'sequence': ...}}%%` block (see `diagrams/lockInSequenceDiagram.mmd` for an example).
- **Missing `rsvg-convert`?** Install `librsvg` (`sudo pacman -S librsvg` on Arch, `sudo apt install librsvg2-bin` on Ubuntu/Debian, `brew install librsvg` on macOS).
