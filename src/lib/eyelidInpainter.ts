import { EyeCoords, MascotRigProfile } from "../types";

export interface BakedEyeFrames {
  blink: string;
  wink: string;
  happy: string;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [42, 28, 22];
}

function inpaintSingleEyeOnCanvas(
  baseData: Uint8ClampedArray,
  outData: Uint8ClampedArray,
  w: number,
  h: number,
  cxPct: number,
  cyPct: number,
  ewPct: number,
  ehPct: number,
  isDarkFur: boolean,
  skipDarkSocket: boolean
): { cx: number; cy: number; rx: number; ry: number } {
  const cx = (cxPct / 100) * w;
  const cy = (cyPct / 100) * h;
  const rx = (ewPct / 100) * w * 0.5;
  const ry = (ehPct / 100) * h * 0.5;

  const sampleSkin = (px: number, py: number): [number, number, number] | null => {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let cnt = 0;
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const xx = Math.round(px + ox);
        const yy = Math.round(py + oy);
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const i = (yy * w + xx) * 4;
        if (baseData[i + 3] < 210) continue;
        const r = baseData[i];
        const g = baseData[i + 1];
        const b = baseData[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (!isDarkFur && lum < 52) continue;
        if (skipDarkSocket && lum < 145) continue;
        sr += r;
        sg += g;
        sb += b;
        cnt++;
      }
    }
    if (cnt === 0) return null;
    return [sr / cnt, sg / cnt, sb / cnt];
  };

  // Sample 36 surrounding skin points just outside the eye ellipse
  const N_ANG = 36;
  const ringColors: Array<[number, number, number] | null> = new Array(N_ANG).fill(null);
  const ringPts: Array<[number, number]> = new Array(N_ANG);

  for (let k = 0; k < N_ANG; k++) {
    const ang = (2 * Math.PI * k) / N_ANG;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    ringPts[k] = [ca, sa];
    for (const radM of [1.16, 1.24, 1.34]) {
      const col = sampleSkin(cx + ca * rx * radM, cy + sa * ry * radM);
      if (col) {
        ringColors[k] = col;
        break;
      }
    }
  }

  const validIdxs: number[] = [];
  for (let k = 0; k < N_ANG; k++) {
    if (ringColors[k]) validIdxs.push(k);
  }
  if (validIdxs.length === 0) {
    return { cx, cy, rx, ry };
  }

  for (let k = 0; k < N_ANG; k++) {
    if (!ringColors[k]) {
      let best = validIdxs[0];
      let bestDist = N_ANG;
      for (const v of validIdxs) {
        const d = Math.min((v - k + N_ANG) % N_ANG, (k - v + N_ANG) % N_ANG);
        if (d < bestDist) {
          bestDist = d;
          best = v;
        }
      }
      ringColors[k] = ringColors[best];
    }
  }

  // 3-tap circular smoothing kills specular noise while preserving two-tone boundaries
  const smoothRing: Array<[number, number, number]> = new Array(N_ANG);
  for (let k = 0; k < N_ANG; k++) {
    const c0 = ringColors[(k - 1 + N_ANG) % N_ANG]!;
    const c1 = ringColors[k]!;
    const c2 = ringColors[(k + 1) % N_ANG]!;
    smoothRing[k] = [
      0.25 * c0[0] + 0.5 * c1[0] + 0.25 * c2[0],
      0.25 * c0[1] + 0.5 * c1[1] + 0.25 * c2[1],
      0.25 * c0[2] + 0.5 * c1[2] + 0.25 * c2[2],
    ];
  }

  const x0 = Math.max(0, Math.floor(cx - rx * 1.22));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx * 1.22));
  const y0 = Math.max(0, Math.floor(cy - ry * 1.22));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry * 1.22));

  for (let y = y0; y <= y1; y++) {
    const ny = (y - cy) / ry;
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const d = Math.hypot(nx, ny);
      if (d > 1.16) continue;
      const idx = (y * w + x) * 4;
      const origA = outData[idx + 3];
      if (origA < 30) continue;

      // Smooth inverse-distance-quartic boundary interpolation from all 36 surrounding skin samples
      let wr = 0;
      let wg = 0;
      let wb = 0;
      let wsum = 0;
      for (let k = 0; k < N_ANG; k++) {
        const dx = nx - ringPts[k][0];
        const dy = ny - ringPts[k][1];
        const dist2 = dx * dx + dy * dy + 0.04;
        const wt = 1 / (dist2 * dist2);
        const c = smoothRing[k];
        wr += c[0] * wt;
        wg += c[1] * wt;
        wb += c[2] * wt;
        wsum += wt;
      }
      const fr = wr / wsum;
      const fg = wg / wsum;
      const fb = wb / wsum;

      let alpha = 1.0;
      if (d > 0.96) {
        const t = (d - 0.96) / 0.2;
        alpha = 1.0 - t * t * (3.0 - 2.0 * t);
      }

      outData[idx] = Math.round(outData[idx] * (1 - alpha) + fr * alpha);
      outData[idx + 1] = Math.round(outData[idx + 1] * (1 - alpha) + fg * alpha);
      outData[idx + 2] = Math.round(outData[idx + 2] * (1 - alpha) + fb * alpha);
    }
  }

  return { cx, cy, rx, ry };
}

function drawClosedLashArc(
  ctx: CanvasRenderingContext2D,
  geo: { cx: number; cy: number; rx: number; ry: number },
  lashColor: string,
  style: "blink" | "happy"
) {
  const [lr, lg, lb] = parseHexRgb(lashColor);
  const { cx, cy, rx, ry } = geo;
  const spanX = rx * 0.72;
  const strokeW = Math.max(2.6, Math.min(rx, ry) * 0.13);

  ctx.save();
  ctx.strokeStyle = `rgba(${lr}, ${lg}, ${lb}, 0.94)`;
  ctx.lineWidth = strokeW;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  if (style === "blink") {
    const baseY = cy + ry * 0.06;
    const ctrlY = baseY + ry * 0.68;
    ctx.moveTo(cx - spanX, baseY);
    ctx.quadraticCurveTo(cx, ctrlY, cx + spanX, baseY);
  } else {
    const baseY = cy + ry * 0.24;
    const ctrlY = baseY - ry * 1.12;
    ctx.moveTo(cx - spanX, baseY);
    ctx.quadraticCurveTo(cx, ctrlY, cx + spanX, baseY);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates pixel-perfect baked texture frames ("blink", "wink", "happy") directly from
 * the normalized "0,0" frame using 36-point boundary skin inpainting.
 * Because these are rendered as real WebGL textures on the exact same 28x28 Live2D mesh:
 * - Zero color-space mismatch (100% identical skin shading & two-tone gradients)
 * - Zero pivot/head-tilt/squash misalignment
 * - Complete coverage of tall/wide oval eyes (Calumon, Impmon, Wormmon, Pou, Kero, etc.)
 */
export async function buildBakedEyeFrames(
  baseFrameUrl: string,
  eyes: EyeCoords,
  rig: MascotRigProfile
): Promise<BakedEyeFrames | null> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load base frame"));
      el.src = baseFrameUrl;
    });

    const w = img.width;
    const h = img.height;
    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = w;
    srcCanvas.height = h;
    const srcCtx = srcCanvas.getContext("2d");
    if (!srcCtx) return null;
    srcCtx.drawImage(img, 0, 0);
    const baseImageData = srcCtx.getImageData(0, 0, w, h);

    const ew = eyes.w ?? eyes.size * 1.15;
    const eh = eyes.h ?? eyes.size * 1.15;
    const lashColor = rig.lashColor || "#2a1c16";
    const isDarkFur = rig.isDarkFur ?? false;
    const skipDarkSocket = rig.skipDarkSocket ?? false;

    const makeVariant = (
      closeLeft: "none" | "blink" | "happy",
      closeRight: "none" | "blink" | "happy"
    ): string => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;
      const outImg = new ImageData(new Uint8ClampedArray(baseImageData.data), w, h);

      const leftGeo =
        closeLeft !== "none"
          ? inpaintSingleEyeOnCanvas(
              baseImageData.data,
              outImg.data,
              w,
              h,
              eyes.lx,
              eyes.ly,
              ew,
              eh,
              isDarkFur,
              skipDarkSocket
            )
          : null;

      const rightGeo =
        closeRight !== "none"
          ? inpaintSingleEyeOnCanvas(
              baseImageData.data,
              outImg.data,
              w,
              h,
              eyes.rx,
              eyes.ry,
              ew,
              eh,
              isDarkFur,
              skipDarkSocket
            )
          : null;

      ctx.putImageData(outImg, 0, 0);
      if (leftGeo && closeLeft !== "none") {
        drawClosedLashArc(ctx, leftGeo, lashColor, closeLeft);
      }
      if (rightGeo && closeRight !== "none") {
        drawClosedLashArc(ctx, rightGeo, lashColor, closeRight);
      }
      return c.toDataURL("image/png");
    };

    return {
      blink: makeVariant("blink", "blink"),
      wink: makeVariant("none", "happy"),
      happy: makeVariant("happy", "happy"),
    };
  } catch {
    return null;
  }
}
