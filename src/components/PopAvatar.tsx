import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { AvatarDNA, AvatarState } from "../types";

interface PopAvatarProps {
  dna: AvatarDNA;
  state: AvatarState;
  micLevel?: number;
  compact?: boolean;
  onAvatarClick?: () => void;
}

/**
 * Creates a smooth Funko-Pop-style rounded squircle geometry by sculpting a sphere
 * via a superellipsoid mapping. Gives the signature cute chunky vinyl head!
 */
function createPopHeadGeometry(
  rx: number,
  ry: number,
  rz: number,
  power = 0.72
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 36, 32);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const sx = Math.sign(x) * Math.pow(Math.abs(x), power) * rx;
    const sy = Math.sign(y) * Math.pow(Math.abs(y), power) * ry;
    const sz = Math.sign(z) * Math.pow(Math.abs(z), power) * rz;
    pos.setXYZ(i, sx, sy, sz);
  }
  geo.computeVertexNormals();
  return geo;
}

function vinylMat(color: string, roughness = 0.42, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
  });
}

function glowMat(color: string, opacity = 0.85, emissiveIntensity = 0.65) {
  const c = new THREE.Color(color);
  return new THREE.MeshStandardMaterial({
    color: c,
    emissive: c,
    emissiveIntensity,
    roughness: 0.2,
    metalness: 0.15,
    transparent: opacity < 1,
    opacity,
  });
}

function buildHair(dna: AvatarDNA): THREE.Group {
  const group = new THREE.Group();
  const hairM = vinylMat(dna.hairColor, 0.38, 0.08);
  const gemM = glowMat(dna.gemAccentColor, 0.88, 0.55);

  if (dna.hairStyle === "bald") return group;

  // Base rounded hair cap sitting snugly over top/back of Pop head
  const capGeo = createPopHeadGeometry(1.16, 0.86, 0.98, 0.76);
  const cap = new THREE.Mesh(capGeo, hairM);
  cap.position.set(0, 0.22, -0.06);
  group.add(cap);

  // Cute front bangs tuft
  const addTuft = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    mat: THREE.Material = hairM
  ) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), mat);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    group.add(mesh);
  };

  switch (dna.hairStyle) {
    case "gem-crystal": {
      // Sleek bangs + twin translucent gem crystal ahoge/tufts on top
      addTuft(-0.42, 0.62, 0.72, 1.35, 0.75, 0.7, 0.2, 0.1, 0.35);
      addTuft(0.18, 0.66, 0.76, 1.4, 0.7, 0.7, 0.15, -0.1, -0.25);
      addTuft(0.65, 0.45, 0.55, 0.95, 0.85, 0.7, 0, 0, -0.4);
      addTuft(-0.72, 0.38, 0.48, 0.9, 0.9, 0.7, 0, 0, 0.35);

      const crystalGeo = new THREE.OctahedronGeometry(0.28, 0);
      const c1 = new THREE.Mesh(crystalGeo, gemM);
      c1.scale.set(0.65, 1.65, 0.65);
      c1.position.set(0.08, 1.18, 0.12);
      c1.rotation.set(0.18, 0.4, -0.22);
      group.add(c1);

      const c2 = new THREE.Mesh(crystalGeo, gemM);
      c2.scale.set(0.48, 1.2, 0.48);
      c2.position.set(-0.22, 1.08, 0.16);
      c2.rotation.set(0.1, -0.2, 0.38);
      group.add(c2);
      break;
    }
    case "spiky": {
      const coneGeo = new THREE.ConeGeometry(0.28, 0.75, 14);
      const spikes: Array<[number, number, number, number, number, number]> = [
        [0, 1.15, 0.15, 0.18, 0, 0],
        [-0.45, 1.05, 0.25, 0.25, 0, 0.48],
        [0.45, 1.05, 0.25, 0.25, 0, -0.48],
        [-0.85, 0.72, 0.2, 0.2, 0, 0.85],
        [0.85, 0.72, 0.2, 0.2, 0, -0.85],
        [-0.22, 0.78, 0.78, 0.95, 0, 0.28],
        [0.24, 0.78, 0.78, 0.95, 0, -0.28],
      ];
      for (const [x, y, z, rx, ry, rz] of spikes) {
        const s = new THREE.Mesh(coneGeo, hairM);
        s.position.set(x, y, z);
        s.rotation.set(rx, ry, rz);
        group.add(s);
      }
      break;
    }
    case "bob": {
      // Smooth full bangs + cheek-framing bob sides
      addTuft(0, 0.65, 0.76, 2.35, 0.7, 0.75);
      addTuft(-0.98, -0.05, 0.24, 0.85, 2.15, 1.1, 0, 0, 0.12);
      addTuft(0.98, -0.05, 0.24, 0.85, 2.15, 1.1, 0, 0, -0.12);
      addTuft(0, -0.15, -0.78, 3.1, 1.9, 0.9);
      break;
    }
    case "long": {
      addTuft(-0.35, 0.66, 0.76, 1.5, 0.72, 0.75, 0, 0, 0.2);
      addTuft(0.35, 0.66, 0.76, 1.5, 0.72, 0.75, 0, 0, -0.2);
      // Long cascading side locks + back mane
      addTuft(-1.02, -0.42, 0.18, 0.82, 3.1, 0.95, 0, 0, 0.08);
      addTuft(1.02, -0.42, 0.18, 0.82, 3.1, 0.95, 0, 0, -0.08);
      addTuft(0, -0.58, -0.82, 3.2, 3.1, 0.95);
      break;
    }
    case "curly": {
      const puffPositions: Array<[number, number, number, number]> = [
        [-0.75, 0.85, 0.45, 0.42],
        [-0.25, 1.02, 0.55, 0.44],
        [0.28, 1.02, 0.52, 0.44],
        [0.78, 0.82, 0.42, 0.42],
        [-1.08, 0.32, 0.25, 0.42],
        [1.08, 0.32, 0.25, 0.42],
        [-1.05, -0.18, 0.15, 0.38],
        [1.05, -0.18, 0.15, 0.38],
        [0, 1.08, -0.05, 0.48],
        [-0.65, 0.95, -0.45, 0.45],
        [0.65, 0.95, -0.45, 0.45],
      ];
      for (const [x, y, z, r] of puffPositions) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), hairM);
        puff.position.set(x, y, z);
        group.add(puff);
      }
      break;
    }
    case "ponytail": {
      addTuft(-0.32, 0.65, 0.76, 1.45, 0.7, 0.72, 0, 0, 0.22);
      addTuft(0.32, 0.65, 0.76, 1.45, 0.7, 0.72, 0, 0, -0.22);
      // Hair tie
      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.06, 12, 24),
        glowMat(dna.gemAccentColor, 1, 0.35)
      );
      tie.position.set(0, 0.58, -0.96);
      tie.rotation.x = 0.5;
      group.add(tie);
      // Bouncy ponytail tail
      addTuft(0, 0.32, -1.22, 1.1, 1.45, 1.0, 0.35, 0, 0);
      addTuft(0, -0.18, -1.32, 0.88, 1.35, 0.88, 0.12, 0, 0);
      break;
    }
    case "messy": {
      addTuft(-0.52, 0.7, 0.72, 1.3, 0.75, 0.8, 0.2, 0.2, 0.45);
      addTuft(0.05, 0.74, 0.78, 1.25, 0.78, 0.8, 0.25, 0, -0.15);
      addTuft(0.55, 0.68, 0.68, 1.2, 0.78, 0.8, 0.15, -0.2, -0.42);
      addTuft(-0.92, 0.42, 0.42, 0.95, 1.05, 0.8, 0, 0, 0.55);
      addTuft(0.92, 0.42, 0.42, 0.95, 1.05, 0.8, 0, 0, -0.55);
      addTuft(0.28, 1.08, 0.08, 0.9, 0.9, 0.8, 0, 0, -0.5);
      break;
    }
  }

  return group;
}

function buildHeadwear(dna: AvatarDNA): THREE.Group {
  const group = new THREE.Group();
  const mainM = vinylMat(dna.headwearColor, 0.32, 0.2);
  const accentM = glowMat(dna.gemAccentColor, 0.95, 0.6);

  switch (dna.headwear) {
    case "headphones": {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.09, 14, 36, Math.PI),
        mainM
      );
      band.position.set(0, 0.06, 0.02);
      group.add(band);

      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.34, 0.22, 24),
          mainM
        );
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * 1.18, 0.02, 0.02);
        group.add(cup);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.035, 10, 24),
          accentM
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * 1.3, 0.02, 0.02);
        group.add(ring);
      }
      break;
    }
    case "cat-ears": {
      const earGeo = new THREE.ConeGeometry(0.32, 0.58, 4);
      const innerGeo = new THREE.ConeGeometry(0.18, 0.36, 4);
      const innerM = vinylMat(dna.blushColor, 0.45, 0.05);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, mainM);
        ear.position.set(side * 0.68, 1.06, 0.1);
        ear.rotation.set(0.12, side * 0.25, -side * 0.32);
        group.add(ear);

        const inner = new THREE.Mesh(innerGeo, innerM);
        inner.position.set(side * 0.66, 1.02, 0.19);
        inner.rotation.set(0.12, side * 0.25, -side * 0.32);
        group.add(inner);
      }
      break;
    }
    case "beanie": {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.16, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
        mainM
      );
      dome.scale.set(1.02, 0.85, 0.92);
      dome.position.set(0, 0.36, -0.02);
      group.add(dome);

      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(1.08, 0.14, 14, 32),
        vinylMat(dna.outfitSecondary, 0.55, 0.02)
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.scale.set(1.04, 0.92, 1);
      cuff.position.set(0, 0.52, -0.02);
      group.add(cuff);

      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), mainM);
      pom.position.set(0, 1.32, -0.05);
      group.add(pom);
      break;
    }
    case "cap": {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(1.16, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.48),
        mainM
      );
      crown.scale.set(1.02, 0.78, 0.92);
      crown.position.set(0, 0.42, -0.02);
      group.add(crown);

      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.0, 0.08, 24, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        mainM
      );
      brim.position.set(0, 0.54, 0.65);
      brim.rotation.x = 0.18;
      group.add(brim);
      break;
    }
    case "halo": {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.07, 14, 36),
        glowMat(dna.headwearColor, 0.95, 0.8)
      );
      halo.rotation.x = Math.PI / 2 - 0.1;
      halo.position.set(0, 1.38, -0.05);
      group.add(halo);
      break;
    }
    case "crown": {
      const crownGroup = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.36, 0.24, 16),
        vinylMat(dna.headwearColor, 0.25, 0.65)
      );
      crownGroup.add(base);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const point = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.26, 8),
          vinylMat(dna.headwearColor, 0.25, 0.65)
        );
        point.position.set(Math.cos(ang) * 0.34, 0.22, Math.sin(ang) * 0.34);
        crownGroup.add(point);
      }
      crownGroup.position.set(0.14, 1.14, 0.1);
      crownGroup.rotation.z = -0.18;
      group.add(crownGroup);
      break;
    }
    case "gem-horns": {
      const hornGeo = new THREE.ConeGeometry(0.16, 0.6, 6);
      const hornM = glowMat(dna.headwearColor, 0.9, 0.65);
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(hornGeo, hornM);
        horn.position.set(side * 0.58, 1.08, 0.18);
        horn.rotation.set(0.22, 0, -side * 0.42);
        group.add(horn);
      }
      break;
    }
  }
  return group;
}

function buildEyewear(dna: AvatarDNA): THREE.Group {
  const group = new THREE.Group();
  if (dna.eyewear === "none") return group;

  const frameM = vinylMat(dna.eyewearColor, 0.25, 0.55);

  if (dna.eyewear === "round-glasses") {
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 12, 28), frameM);
      rim.position.set(side * 0.44, -0.02, 0.98);
      group.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), frameM);
    bridge.position.set(0, 0.02, 0.99);
    group.add(bridge);
  } else if (dna.eyewear === "square-glasses") {
    for (const side of [-1, 1]) {
      const box = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.05), frameM);
      top.position.y = 0.22;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.05), frameM);
      bot.position.y = -0.22;
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.05), frameM);
      l.position.x = -0.26;
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.05), frameM);
      r.position.x = 0.26;
      box.add(top, bot, l, r);
      box.position.set(side * 0.44, -0.02, 0.99);
      group.add(box);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), frameM);
    bridge.position.set(0, 0.05, 1.0);
    group.add(bridge);
  } else if (dna.eyewear === "visor") {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 0.44, 28, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
      glowMat(dna.eyewearColor, 0.55, 0.8)
    );
    visor.position.set(0, -0.01, 0.02);
    group.add(visor);
  }

  return group;
}

export const PopAvatar: React.FC<PopAvatarProps> = ({
  dna,
  state,
  micLevel = 0,
  compact = false,
  onAvatarClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AvatarState>(state);
  const micRef = useRef<number>(micLevel);
  const bounceRef = useRef<number>(0);

  useEffect(() => {
    micRef.current = micLevel;
  }, [micLevel]);

  useEffect(() => {
    stateRef.current = state;
    if (state === "listening" || state === "happy") {
      bounceRef.current = 1;
    }
  }, [state]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();

    const width = container.clientWidth || 260;
    const height = container.clientHeight || 240;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0.05, 5.9);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Studio soft lighting (Pop collectible vinyl look)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b4270, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.25);
    keyLight.position.set(3.2, 4.5, 5.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    fillLight.position.set(-4.0, 1.8, 3.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(new THREE.Color(dna.auraColor), 0.9);
    rimLight.position.set(0, 2.5, -4.5);
    scene.add(rimLight);

    // Root mascot container
    const root = new THREE.Group();
    root.position.y = 0.08;
    scene.add(root);

    // 1. BIG FUNKO POP HEAD
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.42, 0);
    root.add(headGroup);

    const skinM = vinylMat(dna.skinColor, 0.45, 0.02);
    const headMesh = new THREE.Mesh(createPopHeadGeometry(1.12, 0.92, 0.94, 0.72), skinM);
    headGroup.add(headMesh);

    // Cute ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), skinM);
      ear.scale.set(0.65, 1.0, 0.8);
      ear.position.set(side * 1.08, -0.05, 0.02);
      headGroup.add(ear);
    }

    // Iconic Pop Eyes + Blinking containers
    const eyeGroupL = new THREE.Group();
    const eyeGroupR = new THREE.Group();
    eyeGroupL.position.set(-0.44, -0.02, 0.87);
    eyeGroupR.position.set(0.44, -0.02, 0.87);
    headGroup.add(eyeGroupL, eyeGroupR);

    const eyeM = new THREE.MeshStandardMaterial({
      color: new THREE.Color(dna.eyeColor),
      roughness: 0.12,
      metalness: 0.1,
    });
    const shineM = new THREE.MeshBasicMaterial({ color: 0xffffff });

    for (const [grp, side] of [
      [eyeGroupL, -1],
      [eyeGroupR, 1],
    ] as const) {
      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 18), eyeM);
      eyeBall.scale.set(1.0, dna.eyeStyle === "cat" ? 1.15 : 1.0, 0.45);
      grp.add(eyeBall);

      // Large catchlight
      const shine1 = new THREE.Mesh(
        new THREE.SphereGeometry(dna.eyeStyle === "star" ? 0.068 : 0.055, 12, 10),
        shineM
      );
      shine1.position.set(side * -0.055, 0.065, 0.075);
      grp.add(shine1);

      // Tiny secondary sparkle
      const shine2 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), shineM);
      shine2.position.set(side * 0.055, -0.055, 0.08);
      grp.add(shine2);
    }

    // Tiny cute Pop button nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), skinM);
    nose.scale.set(1.2, 0.85, 0.7);
    nose.position.set(0, -0.15, 0.94);
    headGroup.add(nose);

    // Rosy Blush Cheeks
    const blushM = new THREE.MeshBasicMaterial({
      color: new THREE.Color(dna.blushColor),
      transparent: true,
      opacity: 0.48,
    });
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), blushM);
      cheek.scale.set(1.2, 0.65, 0.22);
      cheek.position.set(side * 0.66, -0.22, 0.82);
      cheek.rotation.y = side * 0.35;
      headGroup.add(cheek);
    }

    // Animated Mouth
    const mouthM = new THREE.MeshStandardMaterial({
      color: 0x3b1f2b,
      roughness: 0.4,
    });
    const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.14, 8, 12), mouthM);
    mouth.rotation.z = Math.PI / 2;
    mouth.position.set(0, -0.34, 0.91);
    headGroup.add(mouth);

    // Hair, Headwear, Eyewear
    headGroup.add(buildHair(dna));
    headGroup.add(buildHeadwear(dna));
    headGroup.add(buildEyewear(dna));

    // 2. TINY CHIBI BODY
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, -0.78, 0);
    root.add(bodyGroup);

    const outfitMainM = vinylMat(dna.outfitPrimary, 0.46, 0.05);
    const outfitSecM = vinylMat(dna.outfitSecondary, 0.42, 0.08);
    const shoeM = vinylMat(dna.shoesColor, 0.38, 0.1);
    const chestGemM = glowMat(dna.gemAccentColor, 0.95, 0.65);

    // Tapered cute torso
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.46, 0.68, 22),
      outfitMainM
    );
    torso.position.y = 0.0;
    bodyGroup.add(torso);

    // Neck connector
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.24, 14), skinM);
    neck.position.y = 0.36;
    bodyGroup.add(neck);

    // Outfit details
    if (dna.outfitStyle === "hoodie") {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 12, 24), outfitSecM);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.3, -0.02);
      bodyGroup.add(collar);

      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.14), outfitSecM);
      pocket.position.set(0, -0.14, 0.36);
      bodyGroup.add(pocket);
    } else if (dna.outfitStyle === "jacket") {
      const innerShirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.56, 0.12),
        outfitSecM
      );
      innerShirt.position.set(0, 0.0, 0.36);
      bodyGroup.add(innerShirt);
    } else if (dna.outfitStyle === "cape") {
      const cape = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.62, 0.74, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        outfitSecM
      );
      cape.material.side = THREE.DoubleSide;
      cape.position.set(0, -0.04, -0.12);
      bodyGroup.add(cape);
    }

    // Glowing Gem emblem on chest!
    const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), chestGemM);
    chestGem.scale.set(0.95, 1.2, 0.55);
    chestGem.position.set(0, 0.08, 0.43);
    bodyGroup.add(chestGem);

    // Cute Stubby Arms (pivot from shoulder)
    const armL = new THREE.Group();
    const armR = new THREE.Group();
    armL.position.set(-0.46, 0.2, 0);
    armR.position.set(0.46, 0.2, 0);
    bodyGroup.add(armL, armR);

    for (const [arm, side] of [
      [armL, -1],
      [armR, 1],
    ] as const) {
      const sleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.24, 8, 12),
        outfitMainM
      );
      sleeve.position.set(side * 0.05, -0.16, 0);
      sleeve.rotation.z = side * 0.25;
      arm.add(sleeve);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinM);
      hand.position.set(side * 0.1, -0.34, 0.04);
      arm.add(hand);
    }

    // Cute Little Legs + Chunky Pop Shoes
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.12, 0.26, 14),
        outfitSecM
      );
      leg.position.set(side * 0.19, -0.42, 0);
      bodyGroup.add(leg);

      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), shoeM);
      shoe.scale.set(0.95, 0.65, 1.32);
      shoe.position.set(side * 0.19, -0.56, 0.06);
      bodyGroup.add(shoe);
    }

    // 3. STATE VISUAL EFFECTS
    // Ground glowing aura ring
    const auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.032, 12, 48),
      glowMat(dna.auraColor, 0.55, 0.9)
    );
    auraRing.rotation.x = Math.PI / 2;
    auraRing.position.set(0, -1.42, 0);
    root.add(auraRing);

    // Listening soundwave rings
    const waveRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.025, 10, 48),
      glowMat("#38bdf8", 0.0, 1.0)
    );
    waveRing1.position.set(0, 0.42, -0.2);
    root.add(waveRing1);

    // Thinking orbiting crystals
    const thinkOrbit = new THREE.Group();
    thinkOrbit.position.set(0, 1.55, 0);
    thinkOrbit.visible = false;
    root.add(thinkOrbit);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        glowMat(dna.gemAccentColor, 0.9, 0.85)
      );
      orb.position.set(Math.cos(ang) * 0.58, 0, Math.sin(ang) * 0.58);
      thinkOrbit.add(orb);
    }

    // Executing mini holographic code screen
    const holoScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.56),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      })
    );
    holoScreen.position.set(0, -0.68, 0.82);
    holoScreen.rotation.x = -0.28;
    holoScreen.visible = false;
    root.add(holoScreen);

    // Optional floating circular reference photo medallion
    let badgeMesh: THREE.Mesh | null = null;
    if (dna.showReferenceBadge && dna.referenceImageDataUrl) {
      const texLoader = new THREE.TextureLoader();
      const tex = texLoader.load(dna.referenceImageDataUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      badgeMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 32),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      badgeMesh.position.set(1.26, 0.96, 0.28);
      const border = new THREE.Mesh(
        new THREE.TorusGeometry(0.33, 0.032, 10, 32),
        glowMat(dna.auraColor, 0.95, 0.7)
      );
      badgeMesh.add(border);
      root.add(badgeMesh);
    }

    // Pointer tracking
    const targetLook = { x: 0, y: 0 };
    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      targetLook.x = Math.max(-1, Math.min(1, nx));
      targetLook.y = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener("mousemove", handlePointerMove);

    // Resize observer
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Animation loop
    let animId = 0;
    const clock = new THREE.Clock();
    let nextBlink = 2.4;
    let blinkProgress = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();
      const st = stateRef.current;

      // Cute click/wake hop
      if (bounceRef.current > 0) {
        bounceRef.current = Math.max(0, bounceRef.current - dt * 2.8);
      }
      const hop = Math.sin(bounceRef.current * Math.PI) * 0.28;

      // Natural blinking
      nextBlink -= dt;
      if (nextBlink <= 0) {
        blinkProgress = 1;
        nextBlink = 2.4 + Math.random() * 3.0;
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - dt * 7.5);
      }
      const blinkScale =
        blinkProgress > 0 ? Math.max(0.1, Math.abs(Math.cos(blinkProgress * Math.PI))) : 1;
      eyeGroupL.scale.y = blinkScale;
      eyeGroupR.scale.y = blinkScale;

      // Smooth idle bob + mouse look
      const idleBob = Math.sin(t * 2.4) * 0.07;
      root.position.y = 0.05 + idleBob + hop;

      const desiredYaw =
        st === "thinking" ? Math.sin(t * 1.4) * 0.25 : targetLook.x * 0.34;
      const desiredPitch =
        st === "thinking" ? -0.18 : -targetLook.y * 0.2;

      headGroup.rotation.y += (desiredYaw - headGroup.rotation.y) * 0.1;
      headGroup.rotation.x += (desiredPitch - headGroup.rotation.x) * 0.1;
      headGroup.rotation.z =
        st === "listening"
          ? Math.sin(t * 4.5) * 0.09
          : Math.sin(t * 1.3) * 0.035;

      // State-specific animations
      thinkOrbit.visible = st === "thinking";
      holoScreen.visible = st === "executing";

      if (st === "listening") {
        const micBoost = micRef.current * 0.35;
        const pulse = 1 + Math.sin(t * 7) * 0.1 + micBoost;
        auraRing.scale.set(pulse, pulse, 1);
        (auraRing.material as THREE.MeshStandardMaterial).opacity = 0.92;
        waveRing1.scale.setScalar(1 + ((t * 1.4) % 0.7) + micBoost * 0.9);
        (waveRing1.material as THREE.MeshStandardMaterial).opacity =
          Math.min(1, (0.55 + micRef.current * 0.5) * (1 - ((t * 1.4) % 0.7) / 0.7));
        mouth.scale.set(0.75, 1.1 + micRef.current * 1.4, 1);
        armL.rotation.z = 0.35 + Math.sin(t * 6) * 0.15;
        armR.rotation.z = -0.35 - Math.sin(t * 6) * 0.15;
        armL.rotation.x = 0;
        armR.rotation.x = 0;
      } else if (st === "speaking") {
        const talk = 0.55 + Math.abs(Math.sin(t * 16)) * 1.35;
        mouth.scale.set(1.05, talk, 1);
        armL.rotation.z = 0.25 + Math.sin(t * 8) * 0.22;
        armR.rotation.z = -0.25 - Math.cos(t * 8) * 0.22;
        armL.rotation.x = -0.25;
        armR.rotation.x = -0.25;
        (waveRing1.material as THREE.MeshStandardMaterial).opacity = 0;
        auraRing.scale.set(1.06, 1.06, 1);
      } else if (st === "thinking") {
        thinkOrbit.rotation.y = t * 2.6;
        mouth.scale.set(0.75, 0.75, 1);
        armR.rotation.x = -0.85;
        armR.rotation.z = 0.35;
        armL.rotation.x = 0;
        armL.rotation.z = 0.1;
        (waveRing1.material as THREE.MeshStandardMaterial).opacity = 0;
      } else if (st === "executing") {
        mouth.scale.set(0.85, 0.7, 1);
        // Cute rapid coding arms!
        armL.rotation.x = -0.95 + Math.sin(t * 18) * 0.22;
        armR.rotation.x = -0.95 + Math.cos(t * 18) * 0.22;
        armL.rotation.z = -0.18;
        armR.rotation.z = 0.18;
        holoScreen.position.y = -0.68 + Math.sin(t * 4) * 0.03;
        (waveRing1.material as THREE.MeshStandardMaterial).opacity = 0;
        auraRing.scale.set(1.12, 1.12, 1);
      } else {
        // idle / happy
        mouth.scale.set(st === "happy" ? 1.25 : 1.0, st === "happy" ? 1.1 : 0.75, 1);
        armL.rotation.x = 0;
        armR.rotation.x = 0;
        armL.rotation.z = Math.sin(t * 2.2) * 0.08;
        armR.rotation.z = -Math.sin(t * 2.2) * 0.08;
        auraRing.scale.set(1 + Math.sin(t * 2) * 0.04, 1 + Math.sin(t * 2) * 0.04, 1);
        (auraRing.material as THREE.MeshStandardMaterial).opacity = 0.45;
        (waveRing1.material as THREE.MeshStandardMaterial).opacity = 0;
      }

      chestGem.rotation.y = t * 1.4;
      if (badgeMesh) {
        badgeMesh.position.y = 0.96 + Math.sin(t * 2.5) * 0.06;
        badgeMesh.rotation.y = Math.sin(t * 1.6) * 0.25;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("mousemove", handlePointerMove);
      ro.disconnect();
      renderer.dispose();
    };
  }, [dna]);

  return (
    <div
      ref={containerRef}
      onClick={() => {
        bounceRef.current = 1;
        onAvatarClick?.();
      }}
      title="Clique no Gem para conversar ou arraste uma imagem para modelar o avatar!"
      style={{
        width: "100%",
        height: compact ? "200px" : "225px",
        cursor: "pointer",
        position: "relative",
        userSelect: "none",
      }}
    />
  );
};
