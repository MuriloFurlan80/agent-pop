import { removeSolidBackgroundFromCanvas } from "./photoExtractor";
import { ImageSpriteLayout } from "../types";

export interface ProcessedGemPopSprites {
  detectedLayout: ImageSpriteLayout;
  hasCleanBackground: boolean;
  /** Map keyed by "single" or "0,0" | "1,0" | "0,1" | "1,1" */
  frames: Record<string, string>;
}

/**
 * Checks whether a canvas with transparent background looks like a 2x2 sprite sheet
 * by verifying:
 * 1) The vertical center band (x ≈ W/2) and horizontal center band (y ≈ H/2) are mostly empty (background)
 * 2) All 4 quadrants contain a meaningful amount of foreground (non-transparent) pixels.
 */
export function detectSpriteSheet2x2(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 120 || h < 120) return false;

  // Must be roughly square (2x2 sheets are ~1:1; reject tall portraits or wide banners)
  const ratio = w / h;
  if (ratio < 0.78 || ratio > 1.28) return false;

  const data = ctx.getImageData(0, 0, w, h).data;
  const isOpaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 35;

  // Check density along center cross (middle 4% strip)
  const midX = Math.floor(w / 2);
  const midY = Math.floor(h / 2);
  const bandX = Math.max(2, Math.floor(w * 0.02));
  const bandY = Math.max(2, Math.floor(h * 0.02));

  let vOpaque = 0;
  let vTotal = 0;
  for (let y = 4; y < h - 4; y += 2) {
    for (let x = midX - bandX; x <= midX + bandX; x += 2) {
      vTotal++;
      if (isOpaque(x, y)) vOpaque++;
    }
  }

  let hOpaque = 0;
  let hTotal = 0;
  for (let x = 4; x < w - 4; x += 2) {
    for (let y = midY - bandY; y <= midY + bandY; y += 2) {
      hTotal++;
      if (isOpaque(x, y)) hOpaque++;
    }
  }

  const vCrossRatio = vTotal > 0 ? vOpaque / vTotal : 1;
  const hCrossRatio = hTotal > 0 ? hOpaque / hTotal : 1;

  // If the center cross has very few foreground pixels, check that all 4 quadrants have characters
  if (vCrossRatio > 0.14 || hCrossRatio > 0.14) {
    return false;
  }

  const quadDensity = (x0: number, y0: number, x1: number, y1: number) => {
    let fg = 0;
    let tot = 0;
    for (let y = y0; y < y1; y += 3) {
      for (let x = x0; x < x1; x += 3) {
        tot++;
        if (isOpaque(x, y)) fg++;
      }
    }
    return tot > 0 ? fg / tot : 0;
  };

  const q00 = quadDensity(4, 4, midX - bandX, midY - bandY);
  const q10 = quadDensity(midX + bandX, 4, w - 4, midY - bandY);
  const q01 = quadDensity(4, midY + bandY, midX - bandX, h - 4);
  const q11 = quadDensity(midX + bandX, midY + bandY, w - 4, h - 4);

  return q00 > 0.04 && q10 > 0.04 && q01 > 0.04 && q11 > 0.04;
}

/**
 * Crops the tight non-transparent bounding box of a sprite cell and draws it
 * centered horizontally and bottom-aligned onto a normalized square 420x420 canvas.
 * This guarantees all 4 poses of a 2x2 sheet have identical scale & baseline!
 */
function normalizeSpriteCell(cellCanvas: HTMLCanvasElement, targetSize = 420): string {
  const ctx = cellCanvas.getContext("2d");
  if (!ctx) return cellCanvas.toDataURL("image/png");
  const w = cellCanvas.width;
  const h = cellCanvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 28) {
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found || maxX <= minX || maxY <= minY) {
    return cellCanvas.toDataURL("image/png");
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const out = document.createElement("canvas");
  out.width = targetSize;
  out.height = targetSize;
  const outCtx = out.getContext("2d");
  if (!outCtx) return cellCanvas.toDataURL("image/png");

  const pad = Math.round(targetSize * 0.07);
  const availW = targetSize - pad * 2;
  const availH = targetSize - pad * 2;
  const scale = Math.min(availW / cropW, availH / cropH);
  const drawW = Math.round(cropW * scale);
  const drawH = Math.round(cropH * scale);
  const dx = Math.round((targetSize - drawW) / 2);
  // Bottom-aligned baseline so feet/paws stay planted cleanly across state switches!
  const dy = Math.round(targetSize - pad - drawH);

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(
    cellCanvas,
    minX,
    minY,
    cropW,
    cropH,
    dx,
    dy,
    drawW,
    drawH
  );

  return out.toDataURL("image/png");
}

/**
 * Full GEM-POP-v1 pipeline:
 * 1) Loads image onto canvas
 * 2) Runs background cutout if requested
 * 3) Auto-detects 2x2 sheet vs single (unless forced by layoutOverride)
 * 4) Slices, cleans edges, and normalizes baseline/scale of every frame!
 */
export async function processGemPopImage(
  imageDataUrl: string,
  options: {
    layoutMode: "auto" | ImageSpriteLayout;
    removeSolidBg: boolean;
    bgThreshold: number;
  }
): Promise<ProcessedGemPopSprites> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Falha ao carregar imagem do avatar"));
    el.src = imageDataUrl;
  });

  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = img.width;
  fullCanvas.height = img.height;
  const fullCtx = fullCanvas.getContext("2d");
  if (!fullCtx) {
    return {
      detectedLayout: "single",
      hasCleanBackground: false,
      frames: { single: imageDataUrl },
    };
  }
  fullCtx.drawImage(img, 0, 0);

  const hasCleanBackground = options.removeSolidBg
    ? removeSolidBackgroundFromCanvas(fullCanvas, options.bgThreshold)
    : true;

  const detectedLayout: ImageSpriteLayout =
    options.layoutMode === "auto"
      ? detectSpriteSheet2x2(fullCanvas)
        ? "grid-2x2"
        : "single"
      : options.layoutMode;

  if (detectedLayout === "grid-2x2") {
    const halfW = Math.floor(img.width / 2);
    const halfH = Math.floor(img.height / 2);
    // Keep outer edges uncropped (0px) so wide wings/antennae never clip; trim 1% on inner divider only
    const innerPadX = Math.max(2, Math.floor(halfW * 0.01));
    const innerPadY = Math.max(2, Math.floor(halfH * 0.01));

    const buildCell = (cx: number, cy: number) => {
      const sx = cx === 0 ? 0 : halfW + innerPadX;
      const sy = cy === 0 ? 0 : halfH + innerPadY;
      const sw = Math.max(16, halfW - innerPadX);
      const sh = Math.max(16, halfH - innerPadY);
      const cell = document.createElement("canvas");
      cell.width = sw;
      cell.height = sh;
      const cCtx = cell.getContext("2d");
      if (!cCtx) return imageDataUrl;
      cCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      if (options.removeSolidBg) {
        removeSolidBackgroundFromCanvas(cell, options.bgThreshold);
      }
      return normalizeSpriteCell(cell, 420);
    };

    return {
      detectedLayout: "grid-2x2",
      hasCleanBackground,
      frames: {
        "0,0": buildCell(0, 0),
        "1,0": buildCell(1, 0),
        "0,1": buildCell(0, 1),
        "1,1": buildCell(1, 1),
      },
    };
  }

  return {
    detectedLayout: "single",
    hasCleanBackground,
    frames: {
      single: normalizeSpriteCell(fullCanvas, 480),
    },
  };
}
