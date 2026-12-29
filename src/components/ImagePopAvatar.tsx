import React, { useEffect, useRef, useState } from "react";
import { AvatarDNA, AvatarState, ImageSpriteLayout, MotionProfile } from "../types";
import { processGemPopImage } from "../lib/gemPopProcessor";
import { resolveEyeCoordsForName } from "../lib/mascotGallery";

interface ImagePopAvatarProps {
  dna: AvatarDNA;
  state: AvatarState;
  micLevel?: number;
  compact?: boolean;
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

/**
 * 60fps Fluid Spring-Physics Image Avatar:
 * - Real damped spring pendulum + anime jelly squash-and-stretch on click/drag/mouse movement
 * - Species-specific fluid motion profiles (winged, biped, quadruped, bouncy)
 * - Smooth crossfade between 2x2 expression frames (zero harsh snapping!)
 */
export const ImagePopAvatar: React.FC<ImagePopAvatarProps> = ({
  dna,
  state,
  micLevel = 0,
  compact = false,
  onAvatarClick,
  onRequestWindowDrag,
  onDizzyTrigger,
  onProcessed,
}) => {
  const [frames, setFrames] = useState<Record<string, string>>({});
  const [resolvedLayout, setResolvedLayout] = useState<ImageSpriteLayout>("single");
  const [isDizzy, setIsDizzy] = useState(false);
  const [liveFrameOverride, setLiveFrameOverride] = useState<string | null>(null);
  const [isBlinking, setIsBlinking] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dollWrapRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef<AvatarState>(state);
  const micRef = useRef<number>(micLevel);
  const profileRef = useRef<MotionProfile>(dna.motionProfile || "winged");
  const dizzyRef = useRef<boolean>(false);
  const onDizzyRef = useRef(onDizzyTrigger);
  const onDragReqRef = useRef(onRequestWindowDrag);
  stateRef.current = state;
  micRef.current = micLevel;
  profileRef.current = dna.motionProfile || "winged";
  dizzyRef.current = isDizzy;
  onDizzyRef.current = onDizzyTrigger;
  onDragReqRef.current = onRequestWindowDrag;

  // Spring physics + 2s continuous click-drag timer + 5s continuous hover-movement timer
  const phys = useRef({
    swing: 0,
    swingVel: 0,
    jelly: 0,
    jellyVel: 0,
    rx: 0,
    ry: 0,
    targetRx: 0,
    targetRy: 0,
    lastX: 0,
    lastY: 0,
    hasLast: false,
    // Hover continuous movement accumulator (requires >= 5.0s of active movement over mascot!)
    hoverMoveSeconds: 0,
    lastHoverMoveAt: 0,
    // Continuous OS drag tracking (requires >= 2.0s of continuous click+drag!)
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

  const finishDragCheck = (fromClick = false) => {
    const p = phys.current;
    if (!p.isDraggingWindow) return;
    const heldMs = performance.now() - p.dragStartedAt;
    // On GTK3/Wayland, startWindowDrag() fires a synthetic mouseup/focus at ~5ms right as KWin grabs the window!
    // Ignore non-click events in the first 350ms so the 2s live drag timer isn't killed immediately.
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

  // Living micro-animations:
  // 1) Lip-sync mouth & arm movement when speaking (alternates open-mouth 1,1 <-> closed 0,0/1,0!)
  // 2) Alive idle curiosity glance (periodically peeks at 1,0 then returns to 0,0)
  // 3) Natural periodic blink pulse
  useEffect(() => {
    if (resolvedLayout !== "grid-2x2") {
      setLiveFrameOverride(null);
      return;
    }

    if (state === "speaking") {
      let toggle = true;
      setLiveFrameOverride("1,1");
      const id = window.setInterval(() => {
        toggle = !toggle;
        setLiveFrameOverride(toggle ? "1,1" : "1,0");
      }, 190);
      return () => {
        window.clearInterval(id);
        setLiveFrameOverride(null);
      };
    }

    if (state === "listening") {
      let toggle = true;
      setLiveFrameOverride("1,0");
      const id = window.setInterval(() => {
        if (micRef.current > 0.14) {
          toggle = !toggle;
          setLiveFrameOverride(toggle ? "1,0" : "0,0");
        } else {
          setLiveFrameOverride("1,0");
        }
      }, 260);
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
        const delay = 4200 + Math.random() * 4200;
        timerA = window.setTimeout(() => {
          if (cancelled || dizzyRef.current) return;
          // Cute brief head-tilt / ear-perk curious glance
          setLiveFrameOverride("1,0");
          timerB = window.setTimeout(() => {
            if (!cancelled) {
              setLiveFrameOverride(null);
              scheduleFidget();
            }
          }, 1150);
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

  // Natural rhythmic eye-blink micro-squash across ALL mascots
  useEffect(() => {
    let cancelled = false;
    let t1: number;
    let t2: number;
    const scheduleBlink = () => {
      t1 = window.setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);
        t2 = window.setTimeout(() => {
          if (!cancelled) {
            setIsBlinking(false);
            scheduleBlink();
          }
        }, 125);
      }, 2800 + Math.random() * 3200);
    };
    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const layoutMode = dna.spriteLayout || "auto";
  const removeBg = dna.removeSolidBg ?? true;
  const threshold = dna.bgThreshold ?? 38;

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

  // Listen for OS window move events (X11/Windows) + pointer re-entry after Wayland drag to trigger anime landing jelly wobble!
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
            const p = phys.current;
            p.swingVel += Math.max(-110, Math.min(110, -dx * 2.8));
            p.jellyVel += Math.max(-2.6, Math.min(2.6, dy * 0.06));
          }
          lastPos = [x, y];
        });
      });
    }

    // Real drag completion on Wayland/X11/Windows (ignoring synthetic <350ms GTK grab events)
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

  // Give a playful anime jelly bounce whenever state changes (e.g., starts speaking/listening/happy)
  useEffect(() => {
    const p = phys.current;
    if (state === "happy" || state === "listening") {
      p.jellyVel += 2.6;
      p.swingVel += (Math.random() > 0.5 ? 1 : -1) * 75;
    } else if (state === "speaking") {
      p.jellyVel += 1.8;
    } else if (state === "thinking" || state === "executing") {
      p.swingVel += 55;
    }
  }, [state]);

  // 60fps spring-physics & species-aware fluid animation loop
  useEffect(() => {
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
        p.targetRx = -ny * 10;
        p.targetRy = nx * 14;

        // Track continuous mouse movement over the mascot (supports 1000Hz gaming mice with tiny per-event deltas!)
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
        // Gentle reactive sway on hover
        p.swingVel += Math.max(-28, Math.min(28, dx * 0.35));
        p.jellyVel += Math.max(-1.0, Math.min(1.0, -dy * 0.01));
      }
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.hasLast = true;
    };

    const onMouseUp = () => {
      finishDragCheck();
    };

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

      // Detect actual OS window dragging movement -> injects real anime swing inertia!
      const winDx = window.screenX - p.lastWinX;
      const winDy = window.screenY - p.lastWinY;
      if (Math.abs(winDx) > 0.5 || Math.abs(winDy) > 0.5) {
        p.swingVel += Math.max(-95, Math.min(95, -winDx * 3.4));
        p.jellyVel += Math.max(-2.5, Math.min(2.5, winDy * 0.075));
      }
      p.lastWinX = window.screenX;
      p.lastWinY = window.screenY;

      // Spring-damper integration (snappy anime jelly feel!)
      const isBouncy = profile === "bouncy";
      const kSwing = isBouncy ? 95 : 130;
      const dSwing = isBouncy ? 6.2 : 8.4;
      const swingAcc = -kSwing * p.swing - dSwing * p.swingVel;
      p.swingVel += swingAcc * dt;
      p.swing = Math.max(-26, Math.min(26, p.swing + p.swingVel * dt));

      const kJelly = isBouncy ? 140 : 185;
      const dJelly = isBouncy ? 7.0 : 9.8;
      const jellyAcc = -kJelly * p.jelly - dJelly * p.jellyVel;
      p.jellyVel += jellyAcc * dt;
      p.jelly = Math.max(-0.22, Math.min(0.24, p.jelly + p.jellyVel * dt));

      // Smooth 3D mouse look
      p.rx += (p.targetRx - p.rx) * Math.min(1, dt * 10);
      p.ry += (p.targetRy - p.ry) * Math.min(1, dt * 10);

      // Species-tailored fluid base motion + lively talking/listening animation
      let tx = 0;
      let ty = 0;
      let baseRot = 0;
      let baseSquash = 0;

      if (profile === "winged") {
        // Airy figure-8 hover (Patamon, Calumon, Baby Dragon, Kero)
        tx = Math.sin(t * 1.9) * 4.5;
        ty = Math.sin(t * 3.2) * 7.0;
        baseRot = Math.cos(t * 1.9) * 3.2;
        baseSquash = Math.sin(t * 3.2) * 0.025;
      } else if (profile === "biped") {
        // Grounded confident weight-shift sway (Indros, Impmon)
        tx = Math.sin(t * 2.4) * 3.0;
        ty = -Math.abs(Math.sin(t * 2.4)) * 3.5;
        baseRot = Math.sin(t * 2.4) * 2.8;
        baseSquash = Math.sin(t * 4.8) * 0.02;
      } else if (profile === "quadruped") {
        // Grounded breathing + curious bob (Luna, Wormmon)
        ty = Math.sin(t * 2.6) * 2.5;
        baseRot = Math.sin(t * 1.6) * 2.2;
        baseSquash = Math.sin(t * 2.6) * 0.032;
      } else {
        // Extra squishy blob jelly (Pou)
        ty = -Math.abs(Math.sin(t * 3.0)) * 5.0;
        baseRot = Math.sin(t * 3.0) * 3.5;
        baseSquash = Math.sin(t * 6.0) * 0.055;
      }

      // Lively state-driven animation layers (extra fluid while speaking/listening!)
      if (st === "speaking") {
        const beat = Math.sin(t * 14.5);
        const phrase = Math.sin(t * 4.2);
        ty -= Math.abs(beat) * 9.5;
        tx += phrase * 4.5;
        baseRot += phrase * 4.5 + beat * 2.2;
        baseSquash += beat * 0.075;
      } else if (st === "listening") {
        const voicePulse = mic * 0.14;
        ty -= 5 + mic * 10 + Math.sin(t * 5.5) * 3;
        baseRot += Math.sin(t * 4.0) * 4.2;
        baseSquash += voicePulse + Math.sin(t * 8) * 0.025;
      } else if (st === "thinking") {
        ty -= 6 + Math.sin(t * 2.2) * 4;
        baseRot += Math.sin(t * 1.8) * 5.5;
      } else if (st === "executing") {
        // Rapid energetic coding wiggle!
        tx += Math.sin(t * 22) * 2.4;
        ty -= Math.abs(Math.cos(t * 18)) * 4.5;
        baseSquash += Math.sin(t * 22) * 0.04;
      } else if (st === "happy") {
        ty -= Math.abs(Math.sin(t * 10)) * 14;
        baseRot += Math.sin(t * 10) * 5;
        baseSquash += Math.sin(t * 10) * 0.08;
      }

      // Decay hover timer when mouse stops moving for > 0.35s so normal use never accumulates
      if (p.hoverMoveSeconds > 0 && now - p.lastHoverMoveAt > 350) {
        p.hoverMoveSeconds = Math.max(0, p.hoverMoveSeconds - dt * 1.8);
      }

      // Dizzy wobbly anime spiral sway!
      if (dizzyRef.current) {
        tx += Math.sin(t * 9.5) * 9.0;
        ty += Math.cos(t * 9.5) * 5.0;
        baseRot += Math.sin(t * 8.0) * 14.5;
        baseSquash += Math.sin(t * 12.0) * 0.07;
      }

      const totalRot = baseRot + p.swing;
      const totalSquash = baseSquash + p.jelly;
      const scaleX = 1 - totalSquash * 0.85;
      const scaleY = 1 + totalSquash;
      const skewX = Math.max(-14, Math.min(14, -p.swing * 0.42));

      if (dollWrapRef.current) {
        dollWrapRef.current.style.transform =
          `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ` +
          `perspective(650px) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) ` +
          `rotateZ(${totalRot.toFixed(2)}deg) skewX(${skewX.toFixed(2)}deg) ` +
          `scale3d(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}, 1)`;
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
    };
  }, []);

  const isGrid = resolvedLayout === "grid-2x2";
  const [qx, qy] = quadrantForState(state);
  // During Dizzy mode, lock to calibrated straight-facing "0,0" pose so the spinning spiral eyes align dead-center!
  const activeKey = isGrid
    ? isDizzy
      ? "0,0"
      : liveFrameOverride || `${qx},${qy}`
    : "single";

  const eyes = dna.eyeCoords || resolveEyeCoordsForName(dna.name);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    const p = phys.current;
    p.isDraggingWindow = true;
    p.dragStartedAt = performance.now();
    // Instant squishy grab feedback + IMMEDIATE native OS drag across all monitors!
    p.jellyVel -= 2.8;
    p.swingVel += (Math.random() > 0.5 ? 1 : -1) * 75;

    // Trigger dizzy LIVE after 2.0s of continuous click-and-drag!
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
        height: compact ? "205px" : "230px",
        ["--aura" as string]: dna.auraColor || "#38bdf8",
      }}
      onMouseDown={handleMouseDown}
      onClick={() => {
        // A quick click (without dragging) cancels the 2s drag timer immediately
        finishDragCheck(true);
        phys.current.jellyVel += 2.6;
        onAvatarClick?.();
      }}
    >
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

      {/* Anime Dizzy Swirls & Orbiting Stars when shaken side-to-side! */}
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

      <div ref={dollWrapRef} className={`image-doll-wrap ${isBlinking ? "is-blinking" : ""}`}>
        <div className="sprite-canvas-box">
          {isGrid ? (
            (["0,0", "1,0", "0,1", "1,1"] as const).map((k) =>
              frames[k] ? (
                <img
                  key={k}
                  src={frames[k]}
                  alt={dna.name || "Agent Pop"}
                  className={`image-doll-sprite sprite-layer ${
                    activeKey === k ? "is-active" : ""
                  }`}
                  draggable={false}
                />
              ) : null
            )
          ) : (
            (frames["single"] || dna.referenceImageDataUrl) && (
              <img
                src={frames["single"] || dna.referenceImageDataUrl}
                alt={dna.name || "Agent Pop"}
                className="image-doll-sprite"
                draggable={false}
              />
            )
          )}

          {/* REAL SPINNING ANIME SPIRAL EYES (@_@) directly ON the character's eyes when dizzy! */}
          {isDizzy && (
            <>
              <div
                className="dizzy-eye-overlay eye-left"
                style={{
                  left: `${eyes.lx}%`,
                  top: `${eyes.ly}%`,
                  width: `${eyes.size}%`,
                  height: `${eyes.size}%`,
                }}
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
                className="dizzy-eye-overlay eye-right"
                style={{
                  left: `${eyes.rx}%`,
                  top: `${eyes.ry}%`,
                  width: `${eyes.size}%`,
                  height: `${eyes.size}%`,
                }}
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
