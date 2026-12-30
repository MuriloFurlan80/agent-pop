import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  AvatarDNA,
  AvatarState,
  ExpressionTestKind,
  ImageSpriteLayout,
  MascotRigProfile,
  MotionProfile,
} from "../types";
import { processGemPopImage } from "../lib/gemPopProcessor";
import { resolveEyeCoordsForName, resolveRigProfileForName } from "../lib/mascotGallery";

interface ImagePopAvatarProps {
  dna: AvatarDNA;
  state: AvatarState;
  micLevel?: number;
  compact?: boolean;
  expressionTrigger?: { kind: ExpressionTestKind; seq: number } | null;
  onAvatarClick?: () => void;
  onRequestWindowDrag?: () => void;
  onDizzyTrigger?: () => void;
  onProcessed?: (info: {
    detectedLayout: ImageSpriteLayout;
    hasCleanBackground: boolean;
    frames: Record<string, string>;
  }) => void;
}

function quadrantForState(state: AvatarState): [number, number] {
  switch (state) {
    case "listening":
      return [1, 0];
    case "thinking":
    case "executing":
      return [0, 1];
    case "speaking":
    case "happy":
      return [1, 1];
    default:
      return [0, 0];
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const VERT_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG_SHADER = `
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uMix;
  varying vec2 vUv;
  void main() {
    vec4 ca = texture2D(uTexA, vUv);
    vec4 cb = texture2D(uTexB, vUv);
    vec4 col = mix(ca, cb, uMix);
    if (col.a < 0.01) discard;
    gl_FragColor = col;
  }
`;

interface SampledEyeGradient {
  top: string;
  mid: string;
  bottom: string;
}

function rgbHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return "#" + [c(r), c(g), c(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/**
 * Samples the real surrounding skin/fur pixels immediately ABOVE, BESIDE, and BELOW
 * each eye directly from the mascot's normalized frame so blinking/winking eyelids
 * match the exact 3D vinyl shading and color transitions (e.g. Patamon's orange-to-cream cheek!).
 */
async function sampleEyeGradientsFromFrame(
  frameUrl: string,
  eyes: { lx: number; ly: number; rx: number; ry: number; size: number },
  fallback: string
): Promise<{ left: SampledEyeGradient; right: SampledEyeGradient }> {
  const def = { top: fallback, mid: fallback, bottom: fallback };
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("img err"));
      el.src = frameUrl;
    });
    const w = img.width;
    const h = img.height;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return { left: def, right: def };
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, w, h).data;

    const sampleRing = (cxPct: number, cyPct: number, dyFactor: number, dxOffsets: number[]): string => {
      const cx = (cxPct / 100) * w;
      const cy = (cyPct / 100) * h;
      const rad = (eyes.size / 100) * w * 0.5;
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      for (const dxF of dxOffsets) {
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const px = Math.round(cx + rad * dxF + ox);
            const py = Math.round(cy + rad * dyFactor + oy);
            if (px < 0 || py < 0 || px >= w || py >= h) continue;
            const i = (py * w + px) * 4;
            if (d[i + 3] < 200) continue; // ignore transparent background
            // Avoid sampling dark eyelashes/outlines when looking for skin/fur color
            const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
            if (lum < 32 && fallback !== "#333650") continue;
            sr += d[i];
            sg += d[i + 1];
            sb += d[i + 2];
            cnt++;
          }
        }
      }
      if (cnt === 0) return fallback;
      return rgbHex(sr / cnt, sg / cnt, sb / cnt);
    };

    const buildFor = (cx: number, cy: number, side: -1 | 1): SampledEyeGradient => {
      const top = sampleRing(cx, cy, -1.28, [-0.45, 0, 0.45]);
      const mid = sampleRing(cx, cy, -0.15, [side * -1.35]); // bridge-of-nose side of eye
      const bottom = sampleRing(cx, cy, 1.32, [-0.35, 0, 0.35]);
      return { top, mid, bottom };
    };

    return {
      left: buildFor(eyes.lx, eyes.ly, -1),
      right: buildFor(eyes.rx, eyes.ry, 1),
    };
  } catch {
    return { left: def, right: def };
  }
}

/**
 * Live2D-Lite WebGL 28x28 Deformable Mesh Avatar Engine:
 * - Real-time vertex deformation: independent wing/ear/antennae flapping, head tilt/look-at,
 *   organic chest breathing, and spine-curved anime jelly spring physics!
 * - GPU crossfade shader between 2x2 expression sprites (zero flicker!)
 * - Native calibrated facial overlays: real eyelid blinking (in mascot's exact skin/fur color),
 *   playful wink ;), joyful happy eyes ^_^, and spinning dizzy spirals @_@ synced to head motion!
 * - Floating golden/aura sparkle particles (VTuber vibe!)
 */
export const ImagePopAvatar: React.FC<ImagePopAvatarProps> = ({
  dna,
  state,
  micLevel = 0,
  compact = false,
  expressionTrigger = null,
  onAvatarClick,
  onRequestWindowDrag,
  onDizzyTrigger,
  onProcessed,
}) => {
  const [frames, setFrames] = useState<Record<string, string>>({});
  const [resolvedLayout, setResolvedLayout] = useState<ImageSpriteLayout>("single");
  const [isDizzy, setIsDizzy] = useState(false);
  const [isWinking, setIsWinking] = useState(false);
  const [isHappyEyes, setIsHappyEyes] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [liveFrameOverride, setLiveFrameOverride] = useState<string | null>(null);
  const [eyeGrads, setEyeGrads] = useState<{
    left: SampledEyeGradient;
    right: SampledEyeGradient;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const webglHostRef = useRef<HTMLDivElement | null>(null);
  const faceOverlayRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef<AvatarState>(state);
  const micRef = useRef<number>(micLevel);
  const profileRef = useRef<MotionProfile>(dna.motionProfile || "winged");
  const rigRef = useRef<MascotRigProfile>(dna.rigProfile || resolveRigProfileForName(dna.name));
  const dizzyRef = useRef<boolean>(false);
  const happyEyesRef = useRef<boolean>(false);
  const winkRef = useRef<boolean>(false);
  const onDizzyRef = useRef(onDizzyTrigger);
  const onDragReqRef = useRef(onRequestWindowDrag);

  stateRef.current = state;
  micRef.current = micLevel;
  profileRef.current = dna.motionProfile || "winged";
  rigRef.current = dna.rigProfile || resolveRigProfileForName(dna.name);
  dizzyRef.current = isDizzy;
  happyEyesRef.current = isHappyEyes;
  winkRef.current = isWinking;
  onDizzyRef.current = onDizzyTrigger;
  onDragReqRef.current = onRequestWindowDrag;

  // Texture store & active key for GPU crossfade shader
  const texturesRef = useRef<Record<string, THREE.Texture>>({});
  const desiredKeyRef = useRef<string>("0,0");

  // 60fps spring physics + 2s click-drag & 5s hover dizzy timers
  const phys = useRef({
    swing: 0,
    swingVel: 0,
    jelly: 0,
    jellyVel: 0,
    lookX: 0,
    lookY: 0,
    targetLookX: 0,
    targetLookY: 0,
    lastX: 0,
    lastY: 0,
    hasLast: false,
    hoverMoveSeconds: 0,
    lastHoverMoveAt: 0,
    isDraggingWindow: false,
    dragStartedAt: 0,
    lastWinX: typeof window !== "undefined" ? window.screenX : 0,
    lastWinY: typeof window !== "undefined" ? window.screenY : 0,
  });

  const dragDizzyTimerRef = useRef<number | null>(null);
  const dizzyClearTimerRef = useRef<number | null>(null);

  const triggerDizzy = () => {
    phys.current.hoverMoveSeconds = 0;
    if (!dizzyRef.current) {
      dizzyRef.current = true;
      setIsDizzy(true);
      phys.current.jellyVel += 3.2;
      phys.current.swingVel += (Math.random() > 0.5 ? 1 : -1) * 145;
      onDizzyRef.current?.();
    }
    if (dizzyClearTimerRef.current) {
      window.clearTimeout(dizzyClearTimerRef.current);
    }
    dizzyClearTimerRef.current = window.setTimeout(() => {
      dizzyRef.current = false;
      setIsDizzy(false);
    }, 3400);
  };

  const triggerWink = (durationMs = 750) => {
    if (dizzyRef.current) return;
    setIsWinking(true);
    phys.current.swingVel += 55;
    phys.current.jellyVel += 1.4;
    window.setTimeout(() => setIsWinking(false), durationMs);
  };

  const triggerHappyEyes = (durationMs = 2200) => {
    if (dizzyRef.current) return;
    setIsHappyEyes(true);
    phys.current.jellyVel += 2.6;
    window.setTimeout(() => setIsHappyEyes(false), durationMs);
  };

  // External preview trigger from SettingsModal (Wink / Happy Eyes / Dizzy)
  useEffect(() => {
    if (!expressionTrigger) return;
    if (expressionTrigger.kind === "dizzy") triggerDizzy();
    else if (expressionTrigger.kind === "wink") triggerWink(1200);
    else if (expressionTrigger.kind === "happy-eyes") triggerHappyEyes(2400);
  }, [expressionTrigger?.seq]);

  const finishDragCheck = (fromClick = false) => {
    const p = phys.current;
    if (!p.isDraggingWindow) return;
    const heldMs = performance.now() - p.dragStartedAt;
    if (!fromClick && heldMs < 350) return;

    if (dragDizzyTimerRef.current) {
      window.clearTimeout(dragDizzyTimerRef.current);
      dragDizzyTimerRef.current = null;
    }
    p.isDraggingWindow = false;
    if (heldMs >= 2000) {
      triggerDizzy();
    } else if (heldMs >= 200) {
      p.jellyVel += 2.2;
      p.swingVel += (Math.random() > 0.5 ? 1 : -1) * 65;
    }
  };

  const layoutMode = dna.spriteLayout || "auto";
  const removeBg = dna.removeSolidBg ?? true;
  const threshold = dna.bgThreshold ?? 38;

  // Slice & normalize uploaded/gallery image into clean transparent frames
  useEffect(() => {
    const src = dna.referenceImageDataUrl;
    if (!src) {
      setFrames({});
      return;
    }
    let cancelled = false;
    processGemPopImage(src, {
      layoutMode,
      removeSolidBg: removeBg,
      bgThreshold: threshold,
    })
      .then((res) => {
        if (cancelled) return;
        setResolvedLayout(res.detectedLayout);
        setFrames(res.frames);
        onProcessed?.(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dna.referenceImageDataUrl, layoutMode, removeBg, threshold]);

  // Load processed PNG frames into WebGL textures
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    const nextTex: Record<string, THREE.Texture> = {};
    const entries = Object.entries(frames);
    for (const [k, url] of entries) {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      nextTex[k] = tex;
    }
    const prev = texturesRef.current;
    texturesRef.current = nextTex;

    // Sample exact top/mid/bottom surrounding skin/fur colors for seamless feathered eyelids!
    const baseFrame = frames["0,0"] || frames["single"];
    if (baseFrame) {
      const curEyes = dna.eyeCoords || resolveEyeCoordsForName(dna.name);
      const curRig = dna.rigProfile || resolveRigProfileForName(dna.name);
      if (curRig.lidGradientOverride) {
        setEyeGrads({
          left: curRig.lidGradientOverride,
          right: curRig.lidGradientOverride,
        });
      } else {
        sampleEyeGradientsFromFrame(baseFrame, curEyes, curRig.lidColor).then(
          setEyeGrads
        );
      }
    }

    return () => {
      for (const t of Object.values(prev)) t.dispose();
    };
  }, [frames]);

  // Living micro-animations: lip-sync pose alternation + idle curiosity glance + periodic wink ;)
  useEffect(() => {
    if (resolvedLayout !== "grid-2x2") {
      setLiveFrameOverride(null);
      return;
    }

    if (state === "speaking") {
      let toggle = true;
      setLiveFrameOverride("1,1");
      // Smoother conversational cadence (290ms) so GPU crossfade blends organically
      const id = window.setInterval(() => {
        toggle = !toggle;
        setLiveFrameOverride(toggle ? "1,1" : "1,0");
      }, 290);
      return () => {
        window.clearInterval(id);
        setLiveFrameOverride(null);
      };
    }

    if (state === "listening") {
      let toggle = true;
      setLiveFrameOverride("1,0");
      const id = window.setInterval(() => {
        if (micRef.current > 0.16) {
          toggle = !toggle;
          setLiveFrameOverride(toggle ? "1,0" : "0,0");
        } else {
          setLiveFrameOverride("1,0");
        }
      }, 360);
      return () => {
        window.clearInterval(id);
        setLiveFrameOverride(null);
      };
    }

    if (state === "idle") {
      let cancelled = false;
      let timerA: number;
      let timerB: number;
      const scheduleFidget = () => {
        const delay = 5200 + Math.random() * 4800;
        timerA = window.setTimeout(() => {
          if (cancelled || dizzyRef.current) return;
          if (Math.random() < 0.5) {
            // Smooth playful anime wink ;) on straight-facing pose
            triggerWink(780);
            scheduleFidget();
          } else {
            // Gentle curious look into 1,0 with long smooth crossfade
            setLiveFrameOverride("1,0");
            timerB = window.setTimeout(() => {
              if (!cancelled) {
                setLiveFrameOverride(null);
                scheduleFidget();
              }
            }, 1900);
          }
        }, delay);
      };
      scheduleFidget();
      return () => {
        cancelled = true;
        window.clearTimeout(timerA);
        window.clearTimeout(timerB);
        setLiveFrameOverride(null);
      };
    }

    setLiveFrameOverride(null);
  }, [state, resolvedLayout]);

  // Natural rhythmic eyelid blinking — ONLY triggers when cleanly settled on straight "0,0" pose (zero snap!)
  const liveOverrideRef = useRef<string | null>(null);
  liveOverrideRef.current = liveFrameOverride;

  useEffect(() => {
    let cancelled = false;
    let t1: number;
    let t2: number;
    const scheduleBlink = () => {
      t1 = window.setTimeout(() => {
        if (cancelled) return;
        const canBlinkHere =
          !rigRef.current.skipBlinkOverlay &&
          !dizzyRef.current &&
          !winkRef.current &&
          !happyEyesRef.current &&
          stateRef.current === "idle" &&
          !liveOverrideRef.current;

        if (canBlinkHere) {
          setIsBlinking(true);
          t2 = window.setTimeout(() => {
            if (!cancelled) {
              setIsBlinking(false);
              scheduleBlink();
            }
          }, 260);
        } else {
          scheduleBlink();
        }
      }, 2800 + Math.random() * 2600);
    };
    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  // OS window move + drag end listeners
  useEffect(() => {
    let unlistenMove: (() => void) | null = null;
    let lastPos: [number, number] | null = null;

    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      import("@tauri-apps/api/event").then(async ({ listen }) => {
        unlistenMove = await listen<[number, number]>("gem:window-moved", (ev) => {
          const [x, y] = ev.payload;
          if (lastPos) {
            const dx = x - lastPos[0];
            const dy = y - lastPos[1];
            phys.current.swingVel += Math.max(-110, Math.min(110, -dx * 2.8));
            phys.current.jellyVel += Math.max(-2.6, Math.min(2.6, dy * 0.06));
          }
          lastPos = [x, y];
        });
      });
    }

    const onPossibleDragEnd = () => finishDragCheck(false);
    window.addEventListener("pointerenter", onPossibleDragEnd);
    window.addEventListener("mouseup", onPossibleDragEnd);
    window.addEventListener("focus", onPossibleDragEnd);

    return () => {
      unlistenMove?.();
      window.removeEventListener("pointerenter", onPossibleDragEnd);
      window.removeEventListener("mouseup", onPossibleDragEnd);
      window.removeEventListener("focus", onPossibleDragEnd);
    };
  }, []);

  // Impulse bounce on state change + happy eyes when celebrating!
  useEffect(() => {
    const p = phys.current;
    if (state === "happy") {
      p.jellyVel += 2.8;
      p.swingVel += (Math.random() > 0.5 ? 1 : -1) * 75;
      triggerHappyEyes(2000);
    } else if (state === "listening") {
      p.jellyVel += 2.2;
    } else if (state === "speaking") {
      p.jellyVel += 1.6;
    } else if (state === "thinking" || state === "executing") {
      p.swingVel += 55;
    }
  }, [state]);

  // Compute desired active sprite key (never snap mid-pose just to blink!)
  const isGrid = resolvedLayout === "grid-2x2";
  const [qx, qy] = quadrantForState(state);
  const activeKey = isGrid
    ? isDizzy
      ? "0,0"
      : liveFrameOverride || `${qx},${qy}`
    : "single";
  desiredKeyRef.current = activeKey;

  // WebGL 28x28 Live2D-Lite Deformable Mesh Renderer + 60fps loop!
  useEffect(() => {
    const host = webglHostRef.current;
    if (!host) return;

    const SIZE = 216;
    const scene = new THREE.Scene();
    // Orthographic camera framed slightly wider (-1.22..1.22) so wing flaps & spine bends never clip!
    const camera = new THREE.OrthographicCamera(-1.22, 1.22, 1.22, -1.22, 0.1, 10);
    camera.position.z = 2;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(SIZE, SIZE);
    renderer.setClearColor(0x000000, 0);
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    // 28x28 subdivided mesh for buttery-smooth Live2D vertex deformation!
    const SEG = 28;
    const geo = new THREE.PlaneGeometry(2.0, 2.0, SEG, SEG);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
    const restX = new Float32Array(posAttr.count);
    const restY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      restX[i] = posAttr.getX(i);
      restY[i] = posAttr.getY(i);
    }

    const emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    emptyTex.needsUpdate = true;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTexA: { value: emptyTex },
        uTexB: { value: emptyTex },
        uMix: { value: 1.0 },
      },
      vertexShader: VERT_SHADER,
      fragmentShader: FRAG_SHADER,
    });

    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    let currentTexKey = "";
    let mixVal = 1.0;
    // Continuous smoothed animation accumulators (eliminates ALL phase jumps & abrupt transitions!)
    let wingPhase = 0;
    let curWingSpeed = 4.6;
    let curWingAmp = 0.06;
    let curBodyX = 0;
    let curBodyY = 0;
    let curHeadTilt = 0;
    let curHeadNodY = 0;
    let curSquash = 0;

    // Pointer tracking + 5s continuous hover dizzy accumulator
    const onMouseMove = (e: MouseEvent) => {
      const el = stageRef.current;
      const p = phys.current;

      if (p.isDraggingWindow) {
        finishDragCheck(false);
      }

      if (el) {
        const r = el.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1));
        p.targetLookX = nx;
        p.targetLookY = ny;

        const inside =
          e.clientX >= r.left - 18 &&
          e.clientX <= r.right + 18 &&
          e.clientY >= r.top - 18 &&
          e.clientY <= r.bottom + 18;

        if (inside && p.hasLast && !p.isDraggingWindow) {
          const moveDist = Math.hypot(e.clientX - p.lastX, e.clientY - p.lastY);
          if (moveDist > 0.5) {
            const now = performance.now();
            const gapSec =
              p.lastHoverMoveAt > 0
                ? Math.min(0.18, (now - p.lastHoverMoveAt) / 1000)
                : 0.016;
            p.hoverMoveSeconds += gapSec;
            p.lastHoverMoveAt = now;
            if (p.hoverMoveSeconds >= 5.0) {
              triggerDizzy();
            }
          }
        }
      }

      if (p.hasLast) {
        const dx = e.clientX - p.lastX;
        const dy = e.clientY - p.lastY;
        p.swingVel += Math.max(-28, Math.min(28, dx * 0.35));
        p.jellyVel += Math.max(-1.0, Math.min(1.0, -dy * 0.01));
      }
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.hasLast = true;
    };

    const onMouseUp = () => finishDragCheck(false);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    let animId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      animId = requestAnimationFrame(tick);
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;

      const p = phys.current;
      const st = stateRef.current;
      const mic = micRef.current;
      const profile = profileRef.current;
      const rig = rigRef.current;

      // Smoothstep GPU crossfade (~420ms silky blend instead of abrupt 140ms jump!)
      const wantKey = desiredKeyRef.current;
      const texMap = texturesRef.current;
      const targetTex = texMap[wantKey] || texMap["0,0"] || texMap["single"];
      if (targetTex && wantKey !== currentTexKey) {
        mat.uniforms.uTexA.value =
          mat.uniforms.uTexB.value === emptyTex ? targetTex : mat.uniforms.uTexB.value;
        mat.uniforms.uTexB.value = targetTex;
        mixVal = 0.0;
        currentTexKey = wantKey;
      } else if (targetTex && mat.uniforms.uTexB.value !== targetTex) {
        mat.uniforms.uTexA.value = targetTex;
        mat.uniforms.uTexB.value = targetTex;
        mixVal = 1.0;
        currentTexKey = wantKey;
      }
      if (mixVal < 1.0) {
        mixVal = Math.min(1.0, mixVal + dt * 2.4);
        // Cubic smoothstep ease-in-out!
        mat.uniforms.uMix.value = mixVal * mixVal * (3.0 - 2.0 * mixVal);
      }

      // Spring-damper physics integration
      const isBouncy = profile === "bouncy";
      const kSwing = isBouncy ? 95 : 130;
      const dSwing = isBouncy ? 6.2 : 8.4;
      p.swingVel += (-kSwing * p.swing - dSwing * p.swingVel) * dt;
      p.swing = Math.max(-26, Math.min(26, p.swing + p.swingVel * dt));

      const kJelly = isBouncy ? 140 : 185;
      const dJelly = isBouncy ? 7.0 : 9.8;
      p.jellyVel += (-kJelly * p.jelly - dJelly * p.jellyVel) * dt;
      p.jelly = Math.max(-0.22, Math.min(0.24, p.jelly + p.jellyVel * dt));

      p.lookX += (p.targetLookX - p.lookX) * Math.min(1, dt * 6.5);
      p.lookY += (p.targetLookY - p.lookY) * Math.min(1, dt * 6.5);

      if (p.hoverMoveSeconds > 0 && now - p.lastHoverMoveAt > 350) {
        p.hoverMoveSeconds = Math.max(0, p.hoverMoveSeconds - dt * 1.8);
      }

      // Target Live2D parameters by species & state — smoothly lerped + monotonic phase integration!
      const breath = Math.sin(t * 2.3);
      const targetWingSpeed =
        st === "speaking" || st === "happy"
          ? 10.5
          : st === "listening"
          ? 7.5
          : st === "executing"
          ? 12.5
          : profile === "winged"
          ? 4.6
          : 3.1;
      const targetWingAmp =
        rig.wingFlapAmp *
        (st === "speaking" || st === "happy"
          ? 1.4
          : st === "listening"
          ? 1.2 + mic * 0.7
          : 0.95);

      const lerpK = Math.min(1, dt * 5.2);
      curWingSpeed += (targetWingSpeed - curWingSpeed) * lerpK;
      curWingAmp += (targetWingAmp - curWingAmp) * lerpK;
      wingPhase += dt * curWingSpeed;

      let tgtBodyY = 0;
      let tgtBodyX = 0;
      let tgtHeadTilt = Math.sin(t * 1.5) * 0.04 + p.lookX * 0.06;
      let tgtHeadNodY = -p.lookY * 0.038 + breath * 0.014;
      const headShiftX = p.lookX * 0.05;
      let tgtSquash = p.jelly + breath * 0.022;

      if (profile === "winged") {
        tgtBodyY = Math.sin(t * 2.8) * 0.052;
        tgtBodyX = Math.sin(t * 1.6) * 0.028;
      } else if (profile === "biped") {
        tgtBodyX = Math.sin(t * 2.0) * 0.022;
        tgtBodyY = Math.abs(Math.sin(t * 2.0)) * 0.024;
      } else if (profile === "quadruped") {
        tgtBodyY = breath * 0.015;
      } else {
        tgtBodyY = Math.abs(Math.sin(t * 2.8)) * 0.04;
        tgtSquash += Math.sin(t * 5.6) * 0.035;
      }

      if (st === "speaking") {
        const beat = Math.sin(t * 11.0);
        tgtBodyY += Math.abs(beat) * 0.058;
        tgtHeadNodY += beat * 0.022;
        tgtHeadTilt += Math.sin(t * 3.4) * 0.05;
        tgtSquash += beat * 0.045;
      } else if (st === "listening") {
        tgtBodyY += 0.03 + mic * 0.075;
        tgtHeadTilt += 0.06 + Math.sin(t * 3.2) * 0.03;
        tgtSquash += mic * 0.09;
      } else if (st === "thinking") {
        tgtHeadTilt -= 0.075 + Math.sin(t * 1.6) * 0.028;
        tgtBodyY += 0.035 + Math.sin(t * 1.8) * 0.022;
      } else if (st === "executing") {
        tgtBodyX += Math.sin(t * 16) * 0.015;
        tgtBodyY += Math.abs(Math.cos(t * 13)) * 0.025;
      } else if (st === "happy") {
        tgtBodyY += Math.abs(Math.sin(t * 8.5)) * 0.085;
        tgtSquash += Math.sin(t * 8.5) * 0.055;
      }

      if (dizzyRef.current) {
        tgtBodyX += Math.sin(t * 8.5) * 0.075;
        tgtBodyY += Math.cos(t * 8.5) * 0.038;
        tgtHeadTilt += Math.sin(t * 7.5) * 0.22;
        tgtSquash += Math.sin(t * 11.0) * 0.05;
      }

      // Smoothly interpolate EVERY motion channel so switching states NEVER teleports!
      const smoothM = Math.min(1, dt * 7.5);
      curBodyX += (tgtBodyX - curBodyX) * smoothM;
      curBodyY += (tgtBodyY - curBodyY) * smoothM;
      curHeadTilt += (tgtHeadTilt - curHeadTilt) * smoothM;
      curHeadNodY += (tgtHeadNodY - curHeadNodY) * smoothM;
      curSquash += (tgtSquash - curSquash) * smoothM;

      const bodyX = curBodyX;
      const bodyY = curBodyY;
      const headNodY = curHeadNodY;
      const squash = curSquash;
      const spineBend = (p.swing * Math.PI) / 180 * 0.45 + curHeadTilt;

      // Deform all 28x28 mesh vertices (real Live2D multi-zone rigging!)
      for (let i = 0; i < posAttr.count; i++) {
        const rx = restX[i];
        const ry = restY[i];
        const u = uvAttr.getX(i); // 0 = left, 1 = right
        const v = uvAttr.getY(i); // 0 = bottom (feet), 1 = top (head)

        // 1) Organic chest breathing (subtle horizontal expansion around torso center)
        const chestV = Math.exp(-Math.pow((v - 0.36) / 0.22, 2));
        const chestExpand = 1.0 + breath * 0.022 * chestV;
        let x = rx * chestExpand;
        let y = ry;

        // 2) Elastic squash & stretch anchored at feet (ry = -1)
        const sx = 1.0 - squash * 0.72;
        const sy = 1.0 + squash;
        x *= sx;
        y = -1.0 + (y + 1.0) * sy;

        // 3) Independent Wing / Ear / Antennae Flapping with continuous monotonic wingPhase!
        const distFromMid = Math.abs(u - 0.5);
        const wingHorizW = smoothstep(rig.wingStartX, 0.46, distFromMid);
        const wingVertW =
          smoothstep(rig.wingYMin - 0.08, rig.wingYMin + 0.06, v) *
          (1.0 - smoothstep(rig.wingYMax - 0.04, rig.wingYMax + 0.08, v));
        const wingWeight = wingHorizW * wingVertW;
        if (wingWeight > 0.001) {
          const flapPhase = wingPhase - distFromMid * 3.8;
          const flapY = Math.sin(flapPhase) * curWingAmp * wingWeight;
          const flapX =
            Math.cos(flapPhase) * curWingAmp * 0.28 * wingWeight * (u >= 0.5 ? 1 : -1);
          y += flapY;
          x += flapX;
        }

        // 4) Independent Head Tilt & Look-At Parallax (smoothly blended above neckY)
        const headW = smoothstep(rig.neckY - 0.1, rig.neckY + 0.16, v);
        if (headW > 0.001) {
          const pivotY = -1.0 + rig.neckY * 2.0;
          const dx = x;
          const dy = y - pivotY;
          const ang = -spineBend * headW;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          x = dx * ca - dy * sa + headShiftX * headW;
          y = pivotY + dx * sa + dy * ca + headNodY * headW;
        } else {
          // Slight grounded spine sway below neck
          x += spineBend * 0.18 * v;
        }

        posAttr.setXYZ(i, x + bodyX, y + bodyY, 0);
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);

      // Sync the facial overlay (blinking eyelids, wink ;), happy ^_^, dizzy @_@) to EXACT deformed head transform!
      if (faceOverlayRef.current) {
        // Mesh spans 2.0 units inside 2.44 camera frustum -> 1 mesh unit = (SIZE / 2.44) px
        const unitPx = SIZE / 2.44;
        const headOffsetX = (bodyX + headShiftX) * unitPx;
        const headOffsetY = -(bodyY + headNodY + squash * 0.35) * unitPx;
        const rotDeg = (spineBend * 180) / Math.PI;
        faceOverlayRef.current.style.transform =
          `translate3d(${headOffsetX.toFixed(2)}px, ${headOffsetY.toFixed(2)}px, 0) ` +
          `rotate(${rotDeg.toFixed(2)}deg) scale(${(1 - squash * 0.55).toFixed(3)}, ${(1 + squash * 0.7).toFixed(3)})`;
      }

      if (auraRef.current) {
        const auraScale =
          st === "listening"
            ? 1.05 + mic * 0.32
            : st === "speaking"
            ? 1.04 + Math.abs(Math.sin(t * 8)) * 0.08
            : 1 + Math.sin(t * 2.5) * 0.04;
        auraRef.current.style.transform = `scale(${auraScale.toFixed(3)})`;
      }

      if (waveRef.current) {
        const wScale = 1 + mic * 0.48 + ((t * 0.9) % 0.35);
        waveRef.current.style.transform = `scale(${wScale.toFixed(3)})`;
        waveRef.current.style.opacity = String(Math.min(1, 0.35 + mic * 0.65));
      }
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      geo.dispose();
      mat.dispose();
      emptyTex.dispose();
      renderer.dispose();
    };
  }, []);

  const eyes = dna.eyeCoords || resolveEyeCoordsForName(dna.name);
  const rig = dna.rigProfile || resolveRigProfileForName(dna.name);
  const gradL = eyeGrads?.left || { top: rig.lidColor, mid: rig.lidColor, bottom: rig.lidColor };
  const gradR = eyeGrads?.right || { top: rig.lidColor, mid: rig.lidColor, bottom: rig.lidColor };

  const lashColor = rig.lashColor || "#271c19";

  const renderSeamlessLid = (
    idPrefix: string,
    cx: number,
    cy: number,
    grad: SampledEyeGradient,
    arcPath: string,
    animClass: string
  ) => (
    <div
      className={`eye-expression-patch ${animClass}`}
      style={{
        left: `${cx}%`,
        top: `${cy}%`,
        width: `${eyes.size * 1.32}%`,
        height: `${eyes.size * 1.32}%`,
      }}
    >
      <svg viewBox="0 0 48 48" className="eye-expr-svg">
        <defs>
          <linearGradient id={`${idPrefix}-skin`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={grad.top} />
            <stop offset="52%" stopColor={grad.mid} />
            <stop offset="100%" stopColor={grad.bottom} />
          </linearGradient>
          <radialGradient id={`${idPrefix}-feather`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="68%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="88%" stopColor="#ffffff" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <mask id={`${idPrefix}-mask`}>
            <rect width="48" height="48" fill={`url(#${idPrefix}-feather)`} />
          </mask>
        </defs>
        <rect
          width="48"
          height="48"
          fill={`url(#${idPrefix}-skin)`}
          mask={`url(#${idPrefix}-mask)`}
        />
        <path
          d={arcPath}
          fill="none"
          stroke={lashColor}
          strokeWidth="3.1"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    const p = phys.current;
    p.isDraggingWindow = true;
    p.dragStartedAt = performance.now();
    p.jellyVel -= 2.8;
    p.swingVel += (Math.random() > 0.5 ? 1 : -1) * 75;

    if (dragDizzyTimerRef.current) {
      window.clearTimeout(dragDizzyTimerRef.current);
    }
    dragDizzyTimerRef.current = window.setTimeout(() => {
      if (phys.current.isDraggingWindow) {
        triggerDizzy();
      }
    }, 2000);

    onDragReqRef.current?.();
  };

  return (
    <div
      ref={stageRef}
      className={`image-avatar-stage state-${state}`}
      style={{
        height: compact ? "208px" : "232px",
        ["--aura" as string]: dna.auraColor || "#38bdf8",
      }}
      onMouseDown={handleMouseDown}
      onClick={() => {
        finishDragCheck(true);
        phys.current.jellyVel += 2.6;
        onAvatarClick?.();
      }}
    >
      {/* Ambient VTuber Floating Golden / Aura Sparkle Particles */}
      <div className="sparkle-particles-layer" aria-hidden="true">
        <span className="sparkle-dot sp1" />
        <span className="sparkle-dot sp2" />
        <span className="sparkle-dot sp3" />
        <span className="sparkle-dot sp4" />
        <span className="sparkle-dot sp5" />
        <span className="sparkle-dot sp6" />
      </div>

      <div ref={auraRef} className={`image-aura-ring aura-${state}`} />

      {state === "listening" && (
        <div ref={waveRef} className="image-voice-wave" />
      )}

      {(state === "thinking" || state === "executing") && !isDizzy && (
        <div className="image-orbit-ring">
          <span className="orbit-gem" />
          <span className="orbit-gem g2" />
        </div>
      )}

      {isDizzy && (
        <div className="dizzy-fx-layer" aria-hidden="true">
          <svg className="dizzy-swirl s1" viewBox="0 0 40 40">
            <path
              d="M20 20 m0 -2 a2 2 0 1 1 0 4 a5 5 0 1 1 0 -10 a8 8 0 1 1 0 16 a11 11 0 1 1 0 -22 a14 14 0 1 1 0 28"
              fill="none"
              stroke="#fb7185"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
          <svg className="dizzy-swirl s2" viewBox="0 0 40 40">
            <path
              d="M20 20 m0 -2 a2 2 0 1 1 0 4 a5 5 0 1 1 0 -10 a8 8 0 1 1 0 16 a11 11 0 1 1 0 -22"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
          <svg className="dizzy-swirl s3" viewBox="0 0 40 40">
            <path
              d="M20 20 m0 -2 a2 2 0 1 1 0 4 a5 5 0 1 1 0 -10 a8 8 0 1 1 0 16"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
          <div className="dizzy-halo-stars">✦ 😵‍💫 ✦</div>
        </div>
      )}

      {/* WebGL Deformable Mesh + Head-Synced Facial Expression Overlays */}
      <div className="live2d-stage-box">
        <div ref={webglHostRef} className="live2d-webgl-host" />

        {/* Overlay aligned 1:1 with the 2.0/2.44 mesh inner quad (177x177 centered inside 216x216) */}
        <div ref={faceOverlayRef} className="live2d-face-overlay">
          {/* 1) REAL EYELID BLINK — smooth close-hold-open tween! */}
          {isBlinking && !isDizzy && !isWinking && !isHappyEyes && !rig.skipBlinkOverlay && (
            <>
              {renderSeamlessLid("blink-l", eyes.lx, eyes.ly, gradL, "M12 26 Q24 33 36 26", "anim-blink")}
              {renderSeamlessLid("blink-r", eyes.rx, eyes.ry, gradR, "M12 26 Q24 33 36 26", "anim-blink")}
            </>
          )}

          {/* 2) PLAYFUL WINK ;) */}
          {isWinking && !isDizzy && !rig.skipBlinkOverlay && (
            renderSeamlessLid("wink-r", eyes.rx, eyes.ry, gradR, "M12 27 Q24 15 36 27", "anim-wink")
          )}

          {/* 3) JOYFUL HAPPY EYES ^_^ */}
          {isHappyEyes && !isDizzy && !rig.skipBlinkOverlay && (
            <>
              {renderSeamlessLid("happy-l", eyes.lx, eyes.ly, gradL, "M12 28 Q24 14 36 28", "anim-happy")}
              {renderSeamlessLid("happy-r", eyes.rx, eyes.ry, gradR, "M12 28 Q24 14 36 28", "anim-happy")}
            </>
          )}

          {/* 4) SPINNING ANIME SPIRAL EYES (@_@) when dizzy! */}
          {isDizzy && (
            <>
              <div
                className="dizzy-eye-overlay"
                style={{ left: `${eyes.lx}%`, top: `${eyes.ly}%`, width: `${eyes.size}%`, height: `${eyes.size}%` }}
              >
                <svg viewBox="0 0 40 40" className="dizzy-eye-svg spin-cw">
                  <circle cx="20" cy="20" r="18.5" fill="#ffffff" stroke="#1e293b" strokeWidth="2.4" />
                  <path
                    d="M20 20 m0 -1.5 a1.5 1.5 0 1 1 0 3 a4.5 4.5 0 1 1 0 -9 a8 8 0 1 1 0 16 a11.5 11.5 0 1 1 0 -23 a14.5 14.5 0 1 1 0 28"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div
                className="dizzy-eye-overlay"
                style={{ left: `${eyes.rx}%`, top: `${eyes.ry}%`, width: `${eyes.size}%`, height: `${eyes.size}%` }}
              >
                <svg viewBox="0 0 40 40" className="dizzy-eye-svg spin-ccw">
                  <circle cx="20" cy="20" r="18.5" fill="#ffffff" stroke="#1e293b" strokeWidth="2.4" />
                  <path
                    d="M20 20 m0 -1.5 a1.5 1.5 0 1 1 0 3 a4.5 4.5 0 1 1 0 -9 a8 8 0 1 1 0 16 a11.5 11.5 0 1 1 0 -23 a14.5 14.5 0 1 1 0 28"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
