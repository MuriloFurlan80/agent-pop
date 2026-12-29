import React, { useEffect, useRef, useState } from "react";
import { AvatarDNA, AvatarState, ImageSpriteLayout, MotionProfile } from "../types";
import { processGemPopImage } from "../lib/gemPopProcessor";

interface ImagePopAvatarProps {
  dna: AvatarDNA;
  state: AvatarState;
  micLevel?: number;
  compact?: boolean;
  onAvatarClick?: () => void;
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
  onProcessed,
}) => {
  const [frames, setFrames] = useState<Record<string, string>>({});
  const [resolvedLayout, setResolvedLayout] = useState<ImageSpriteLayout>("single");

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dollWrapRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef<AvatarState>(state);
  const micRef = useRef<number>(micLevel);
  const profileRef = useRef<MotionProfile>(dna.motionProfile || "winged");
  stateRef.current = state;
  micRef.current = micLevel;
  profileRef.current = dna.motionProfile || "winged";

  // Spring physics state (runs at 60fps without React re-renders!)
  const phys = useRef({
    // Pendulum swing angle (degrees) + angular velocity
    swing: 0,
    swingVel: 0,
    // Jelly squash/stretch delta (positive = stretch tall, negative = squash wide)
    jelly: 0,
    jellyVel: 0,
    // 3D look tilt (smoothed)
    rx: 0,
    ry: 0,
    targetRx: 0,
    targetRy: 0,
    // Pointer velocity tracking for anime wobble when shaking/dragging
    lastX: 0,
    lastY: 0,
    hasLast: false,
    isPointerDown: false,
    // Window position tracking (so dragging the Tauri window ALSO wobbles the doll!)
    lastWinX: typeof window !== "undefined" ? window.screenX : 0,
    lastWinY: typeof window !== "undefined" ? window.screenY : 0,
  });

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
            phys.current.swingVel += Math.max(-110, Math.min(110, -dx * 2.8));
            phys.current.jellyVel += Math.max(-2.6, Math.min(2.6, dy * 0.06));
          }
          lastPos = [x, y];
        });
      });
    }

    const onWindowFocusOrEnter = () => {
      if (phys.current.isPointerDown) {
        phys.current.isPointerDown = false;
        // Playful anime landing wobble when releasing a Wayland window drag!
        phys.current.jellyVel += 3.6;
        phys.current.swingVel += (Math.random() > 0.5 ? 1 : -1) * 140;
      }
    };
    window.addEventListener("pointerenter", onWindowFocusOrEnter);
    window.addEventListener("focus", onWindowFocusOrEnter);

    return () => {
      unlistenMove?.();
      window.removeEventListener("pointerenter", onWindowFocusOrEnter);
      window.removeEventListener("focus", onWindowFocusOrEnter);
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
      if (el) {
        const r = el.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1));
        p.targetRx = -ny * 10;
        p.targetRy = nx * 14;
      }

      if (p.hasLast) {
        const dx = e.clientX - p.lastX;
        const dy = e.clientY - p.lastY;
        const boost = p.isPointerDown ? 2.8 : 0.48;
        // Horizontal mouse velocity drives anime pendulum sway & jelly shear!
        p.swingVel += Math.max(-45, Math.min(45, dx * boost));
        p.jellyVel += Math.max(-1.6, Math.min(1.6, -dy * (p.isPointerDown ? 0.055 : 0.012)));
      }
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.hasLast = true;
    };

    const onMouseUp = () => {
      const p = phys.current;
      if (p.isPointerDown) {
        p.isPointerDown = false;
        // Elastic release pop!
        p.jellyVel += 2.2;
      }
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
  const activeKey = isGrid ? `${qx},${qy}` : "single";

  const handleMouseDown = () => {
    const p = phys.current;
    p.isPointerDown = true;
    // Instant squishy anime poke/grab impulse!
    p.jellyVel -= 3.2;
    p.swingVel += (Math.random() > 0.5 ? 1 : -1) * 95;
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
        phys.current.jellyVel += 2.6;
        onAvatarClick?.();
      }}
    >
      <div ref={auraRef} className={`image-aura-ring aura-${state}`} />

      {state === "listening" && (
        <div ref={waveRef} className="image-voice-wave" />
      )}

      {(state === "thinking" || state === "executing") && (
        <div className="image-orbit-ring">
          <span className="orbit-gem" />
          <span className="orbit-gem g2" />
        </div>
      )}

      <div ref={dollWrapRef} className="image-doll-wrap">
        {isGrid ? (
          // Render all 4 normalized layers with smooth opacity crossfade so pose switches are buttery fluid!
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
      </div>
    </div>
  );
};
