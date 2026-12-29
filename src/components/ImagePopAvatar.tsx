import React, { useEffect, useRef, useState } from "react";
import { AvatarDNA, AvatarState, ImageSpriteLayout } from "../types";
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

/**
 * Maps Gem's live state to the 4 quadrants of the `GEM-POP-v1-SHEET` 2x2 contract:
 * [0, 0] Top-Left     -> idle
 * [1, 0] Top-Right    -> listening
 * [0, 1] Bottom-Left  -> thinking / executing
 * [1, 1] Bottom-Right -> speaking / happy
 */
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
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [hopKey, setHopKey] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);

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

  // Smooth 3D perspective parallax following mouse pointer
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const el = stageRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
      const cx = Math.max(-1, Math.min(1, nx));
      const cy = Math.max(-1, Math.min(1, ny));
      setTilt({ rx: -cy * 10, ry: cx * 14 });
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  const isGrid = resolvedLayout === "grid-2x2";
  const [qx, qy] = quadrantForState(state);
  const activeUrl = isGrid
    ? frames[`${qx},${qy}`] || frames["0,0"] || dna.referenceImageDataUrl
    : frames["single"] || dna.referenceImageDataUrl;

  const voiceScale =
    state === "listening" ? 1 + Math.min(0.12, micLevel * 0.16) : 1;

  return (
    <div
      ref={stageRef}
      className={`image-avatar-stage state-${state}`}
      style={{
        height: compact ? "205px" : "230px",
        ["--aura" as string]: dna.auraColor || "#38bdf8",
      }}
      onClick={() => {
        setHopKey((k) => k + 1);
        onAvatarClick?.();
      }}
      title="Clique no Gem para falar/conversar ou arraste outra imagem GEM-POP-v1!"
    >
      <div
        className={`image-aura-ring aura-${state}`}
        style={{
          transform: `scale(${1 + micLevel * 0.25})`,
        }}
      />

      {state === "listening" && (
        <div
          className="image-voice-wave"
          style={{
            transform: `scale(${1 + micLevel * 0.45})`,
            opacity: 0.45 + micLevel * 0.55,
          }}
        />
      )}

      {(state === "thinking" || state === "executing") && (
        <div className="image-orbit-ring">
          <span className="orbit-gem" />
          <span className="orbit-gem g2" />
        </div>
      )}

      <div
        key={hopKey}
        className={`image-doll-wrap doll-${state}`}
        style={{
          transform: `perspective(650px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${voiceScale})`,
        }}
      >
        {activeUrl && (
          <img
            src={activeUrl}
            alt={dna.name || "Gem Avatar"}
            className="image-doll-sprite"
            draggable={false}
          />
        )}
      </div>
    </div>
  );
};
