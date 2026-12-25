"""
OrnaOS — Local Offline Jewellery Photo QC & Color Analyzer (Python / Pillow)

Runs 100% locally with NO internet and NO paid APIs.
Measures:
  - Brightness (exposure check)
  - Contrast (background separation)
  - Sharpness (blur / focus score via Laplacian gradient)
  - Glare / Overexposure % (specular hotspot check)
  - Metal Tone Hint (Yellow Gold / Rose Gold / White-Silver tone)
  - Accent Gemstone Color Hints (Ruby/Red, Emerald/Green, Sapphire/Blue)

Usage:
  python scripts/local_vision_qc.py path/to/photo.jpg
  python scripts/local_vision_qc.py path/to/folder --json report.json
"""
import argparse
import colorsys
import json
from pathlib import Path
from PIL import Image


def analyze_image(image_path: Path) -> dict:
    img = Image.open(image_path).convert("RGB")
    orig_w, orig_h = img.size
    thumb = img.copy()
    thumb.thumbnail((256, 256))
    w, h = thumb.size
    px = list(thumb.get_flattened_data() if hasattr(thumb, "get_flattened_data") else thumb.getdata())
    n = len(px)

    lums = []
    glare_count = 0
    yellow_gold = 0
    rose_gold = 0
    silver_white = 0
    ruby_red = 0
    emerald_green = 0
    sapphire_blue = 0

    for r, g, b in px:
        y = 0.299 * r + 0.587 * g + 0.114 * b
        lums.append(y)
        if r >= 245 and g >= 245 and b >= 245:
            glare_count += 1

        hue_n, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        hue = hue_n * 360.0

        # Metallic / accent HSV heuristics (visual hint ONLY — never purity!)
        if 34.0 <= hue <= 64.0 and sat >= 0.28 and val >= 0.35:
            yellow_gold += 1
        elif 8.0 <= hue < 34.0 and sat >= 0.25 and val >= 0.45 and r > g and r > b:
            rose_gold += 1
        elif sat <= 0.10 and 0.55 <= val <= 0.92:
            silver_white += 1

        # Accent gemstone color hints (small studs need lower pixel ratio)
        if (hue >= 335.0 or hue <= 12.0) and sat >= 0.45 and 0.20 <= val <= 0.95:
            ruby_red += 1
        elif 105.0 <= hue <= 165.0 and sat >= 0.42 and 0.20 <= val <= 0.90:
            emerald_green += 1
        elif 195.0 <= hue <= 255.0 and sat >= 0.42 and 0.20 <= val <= 0.95:
            sapphire_blue += 1

    mean = sum(lums) / n
    contrast = (sum((y - mean) ** 2 for y in lums) / n) ** 0.5

    edge_sum = 0.0
    edge_cnt = 0
    for r in range(1, h - 1):
        row = r * w
        for c in range(1, w - 1):
            idx = row + c
            lap = abs(4 * lums[idx] - lums[idx - 1] - lums[idx + 1] - lums[idx - w] - lums[idx + w])
            edge_sum += lap
            edge_cnt += 1
    sharpness = edge_sum / edge_cnt if edge_cnt else 0.0
    glare_pct = (glare_count / n) * 100.0

    # Determine dominant visual tone hint (prioritize metallic gold chroma over neutral background)
    if yellow_gold >= n * 0.03 and yellow_gold >= rose_gold * 0.7:
        metal_tone = "Yellow Gold Tone"
    elif rose_gold >= n * 0.03:
        metal_tone = "Rose Gold Tone"
    elif silver_white > n * 0.18:
        metal_tone = "White / Silver Tone"
    else:
        metal_tone = "Mixed / Neutral Tone"

    gem_colors = []
    if ruby_red > n * 0.0015:
        gem_colors.append("Ruby / Red")
    if emerald_green > n * 0.0025:
        gem_colors.append("Emerald / Green")
    if sapphire_blue > n * 0.0025:
        gem_colors.append("Sapphire / Blue")

    notes = []
    if mean < 55:
        notes.append("Too dark — add diffused white lighting.")
    if mean > 225:
        notes.append("Overexposed — lower light intensity.")
    if contrast < 22:
        notes.append("Low contrast — use matte dark or neutral velvet tray.")
    if sharpness < 7:
        notes.append("Slightly blurry — refocus camera before inspection.")
    if glare_pct > 12:
        notes.append(f"High glare ({glare_pct:.1f}%) — diffuse overhead light.")
    if not notes:
        notes.append("Lighting, contrast, focus & glare look suitable for visual inspection.")

    verdict = "PASS" if (55 <= mean <= 225 and contrast >= 22 and sharpness >= 7 and glare_pct <= 12) else "REVIEW"
    return {
        "file": image_path.name,
        "resolution": f"{orig_w}x{orig_h}",
        "verdict": verdict,
        "brightness": round(mean, 1),
        "contrast": round(contrast, 1),
        "sharpness": round(sharpness, 1),
        "glarePct": round(glare_pct, 2),
        "metalToneHint": metal_tone,
        "accentColorHints": gem_colors,
        "notes": notes,
        "disclaimer": "Visual photo hints only — never infers physical weight, metal purity, or gemstone authenticity.",
    }


def main():
    parser = argparse.ArgumentParser(description="OrnaOS Offline Local Jewellery QC Analyzer")
    parser.add_argument("target", help="Image file or folder path")
    parser.add_argument("--json", default=None, help="Optional output JSON report path")
    args = parser.parse_args()

    p = Path(args.target)
    if p.is_file():
        results = [analyze_image(p)]
    elif p.is_dir():
        exts = {".jpg", ".jpeg", ".png", ".webp"}
        files = sorted(f for f in p.iterdir() if f.suffix.lower() in exts)
        results = [analyze_image(f) for f in files]
    else:
        raise SystemExit(f"Path not found: {p}")

    out = json.dumps(results if len(results) > 1 else results[0], indent=2)
    print(out)
    if args.json:
        Path(args.json).write_text(out, encoding="utf-8")
        print(f"Saved report -> {args.json}")


if __name__ == "__main__":
    main()
