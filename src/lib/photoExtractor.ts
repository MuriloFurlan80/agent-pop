import { AvatarDNA } from "../types";

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("")
  );
}

function avgRegion(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): { r: number; g: number; b: number; saturation: number; brightness: number } {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (a < 40) continue;
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      count++;
    }
  }

  if (count === 0) {
    return { r: 120, g: 140, b: 220, saturation: 0.4, brightness: 0.55 };
  }

  r /= count;
  g /= count;
  b /= count;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;
  const brightness = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
  return { r, g, b, saturation, brightness };
}

/**
 * Flood-fill soft background cutout from image borders/corners.
 * Turns solid AI-generated backgrounds (white, green, dark, pastel) transparent
 * while preserving the interior of the character!
 */
export function removeSolidBackgroundFromCanvas(
  canvas: HTMLCanvasElement,
  threshold = 38
): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  // Check if image already has substantial transparency (>8% transparent pixels)
  let transparentCount = 0;
  for (let i = 3; i < d.length; i += 16) {
    if (d[i] < 20) transparentCount++;
  }
  if (transparentCount > (w * h) / 4 * 0.08) {
    return true;
  }

  // Sample the 4 corners to estimate background color
  const corners = [
    [1, 1],
    [w - 2, 1],
    [1, h - 2],
    [w - 2, h - 2],
  ];
  let br = 0;
  let bg = 0;
  let bb = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    br += d[idx];
    bg += d[idx + 1];
    bb += d[idx + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;

  // Only remove if corners are reasonably consistent with a solid backdrop
  let cornerSpread = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    cornerSpread = Math.max(
      cornerSpread,
      Math.hypot(d[idx] - br, d[idx + 1] - bg, d[idx + 2] - bb)
    );
  }
  if (cornerSpread > 85) {
    return false;
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfMatch = (x: number, y: number, prevIdx = -1) => {
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    const dist = Math.hypot(d[idx] - br, d[idx + 1] - bg, d[idx + 2] - bb);
    if (dist > threshold) return;
    // Edge-gradient guard: stop flood-fill from bleeding across subtle 3D outlines on white characters (like Calumon!)
    if (prevIdx >= 0) {
      const step = Math.hypot(
        d[idx] - d[prevIdx],
        d[idx + 1] - d[prevIdx + 1],
        d[idx + 2] - d[prevIdx + 2]
      );
      if (step > 14) return;
    }
    visited[p] = 1;
    queue[tail++] = p;
  };

  // Seed flood-fill from all 4 outer edges
  for (let x = 0; x < w; x++) {
    pushIfMatch(x, 0);
    pushIfMatch(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfMatch(0, y);
    pushIfMatch(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    d[idx + 3] = 0;

    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) pushIfMatch(x - 1, y, idx);
    if (x + 1 < w) pushIfMatch(x + 1, y, idx);
    if (y > 0) pushIfMatch(x, y - 1, idx);
    if (y + 1 < h) pushIfMatch(x, y + 1, idx);
  }

  // Soft anti-alias feathering on pixels adjacent to cut background
  const featherDist = threshold * 1.55;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (visited[p]) continue;
      if (
        visited[p - 1] ||
        visited[p + 1] ||
        visited[p - w] ||
        visited[p + w]
      ) {
        const idx = p * 4;
        const dist = Math.hypot(d[idx] - br, d[idx + 1] - bg, d[idx + 2] - bb);
        if (dist < featherDist) {
          const factor = Math.max(0, Math.min(1, (dist - threshold * 0.65) / (featherDist - threshold * 0.65)));
          d[idx + 3] = Math.round(d[idx + 3] * factor);
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return true;
}

/**
 * Prepares an uploaded image for BOTH:
 * 1) Turning the doll directly into the uploaded image (high-res PNG preserving transparency)
 * 2) Sending a compact version to Vision AI + instant local palette sync for aura/3D mode!
 */
export async function prepareImageAndExtractLocalDNA(
  file: File,
  current: AvatarDNA
): Promise<{
  base64: string;
  mimeType: string;
  previewDataUrl: string;
  localDNA: AvatarDNA;
}> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível carregar a imagem"));
      el.src = imgUrl;
    });

    // Preserve crisp resolution up to 1024px & keep alpha channel (PNG)
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(64, Math.round(img.width * scale));
    const h = Math.max(64, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível");
    ctx.drawImage(img, 0, 0, w, h);

    // Save crisp PNG data URL so transparency is kept intact
    const previewDataUrl = canvas.toDataURL("image/png");

    // Compact JPEG for Vision API transfer (fast, tiny payload)
    const vScale = Math.min(1, 512 / Math.max(w, h));
    const vw = Math.max(32, Math.round(w * vScale));
    const vh = Math.max(32, Math.round(h * vScale));
    const vCanvas = document.createElement("canvas");
    vCanvas.width = vw;
    vCanvas.height = vh;
    const vCtx = vCanvas.getContext("2d");
    vCtx?.drawImage(canvas, 0, 0, vw, vh);
    const visionDataUrl = vCanvas.toDataURL("image/jpeg", 0.82);
    const base64 = visionDataUrl.split(",")[1] || "";

    // Sample regions for aura & 3D sync
    const imgData = (vCtx || ctx).getImageData(0, 0, vw, vh).data;
    const topBand = avgRegion(imgData, vw, Math.floor(vw * 0.25), Math.floor(vh * 0.08), Math.floor(vw * 0.75), Math.floor(vh * 0.3));
    const centerFace = avgRegion(imgData, vw, Math.floor(vw * 0.34), Math.floor(vh * 0.3), Math.floor(vw * 0.66), Math.floor(vh * 0.56));
    const bottomOutfit = avgRegion(imgData, vw, Math.floor(vw * 0.22), Math.floor(vh * 0.65), Math.floor(vw * 0.78), Math.floor(vh * 0.92));
    const leftSide = avgRegion(imgData, vw, Math.floor(vw * 0.1), Math.floor(vh * 0.28), Math.floor(vw * 0.3), Math.floor(vh * 0.62));

    const hairColor = rgbToHex(topBand.r, topBand.g, topBand.b);
    const skinColor =
      centerFace.saturation < 0.65 && centerFace.brightness > 0.25
        ? rgbToHex(
            centerFace.r * 0.85 + 245 * 0.15,
            centerFace.g * 0.85 + 218 * 0.15,
            centerFace.b * 0.85 + 198 * 0.15
          )
        : rgbToHex(centerFace.r, centerFace.g, centerFace.b);

    const outfitPrimary = rgbToHex(bottomOutfit.r, bottomOutfit.g, bottomOutfit.b);
    const outfitSecondary = rgbToHex(leftSide.r, leftSide.g, leftSide.b);
    const auraColor =
      topBand.saturation >= bottomOutfit.saturation ? hairColor : outfitPrimary;

    // Auto-detect layout visually (or honor explicit 2x2 filename hint)
    const lowerName = file.name.toLowerCase();
    const isGridHint =
      lowerName.includes("2x2") ||
      lowerName.includes("grid") ||
      lowerName.includes("sheet") ||
      lowerName.includes("sprite");

    const localDNA: AvatarDNA = {
      ...current,
      renderMode: "image",
      spriteLayout: isGridHint ? "grid-2x2" : "auto",
      removeSolidBg: current.removeSolidBg ?? true,
      bgThreshold: current.bgThreshold ?? 38,
      skinColor,
      hairColor,
      outfitPrimary,
      outfitSecondary,
      auraColor,
      gemAccentColor: outfitSecondary,
      headwearColor: outfitPrimary,
      referenceImageDataUrl: previewDataUrl,
      summary: isGridHint
        ? "GEM-POP-v1 Folha 2×2 (4 expressões)"
        : "GEM-POP-v1 aplicado automaticamente!",
    };

    return {
      base64,
      mimeType: "image/jpeg",
      previewDataUrl,
      localDNA,
    };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}
