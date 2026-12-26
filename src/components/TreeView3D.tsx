import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Compass, RotateCcw, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { extractBirthYear } from "../../shared/genealogy.js";
import type { ComputedTreeLayout, LayoutNode, MemberNode } from "../../shared/types.js";

interface TreeView3DProps {
  layout: ComputedTreeLayout;
  selectedMemberId: string | null;
  claimedMemberId?: string;
  highlightedIds: Set<string>;
  matchingIds: Set<string> | null;
  onSelectMember: (memberId: string) => void;
}

/** Deterministic PRNG so roots, twigs, canopy foliage, and characters never flicker */
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Procedural warm teak / sacred Banyan bark texture */
function createBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, "#3A2114");
  grad.addColorStop(0.35, "#54321E");
  grad.addColorStop(0.65, "#422516");
  grad.addColorStop(1, "#3A2114");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const rand = createSeededRandom(1947);
  for (let i = 0; i < 165; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const h = 40 + rand() * 140;
    const w = 1.5 + rand() * 4;
    ctx.fillStyle = rand() > 0.45 ? "rgba(24, 12, 6, 0.45)" : "rgba(128, 82, 46, 0.25)";
    ctx.beginPath();
    ctx.ellipse(x, y, w, h * 0.5, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 36; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.5 ? "rgba(212, 148, 42, 0.12)" : "rgba(62, 108, 66, 0.14)";
    ctx.beginPath();
    ctx.arc(x, y, 4 + rand() * 10, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Smooth genuinely tapered 3D wooden branch tube along any 3D curve */
function createTaperedBranchGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 10
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    const baseFlare = i < 3 ? 1 + (1 - i / 3) * 0.12 : 1;
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85)) * baseFlare;

    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      positions.push(P.x + r * N.x, P.y + r * N.y, P.z + r * N.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(j / radialSegments, t * 2.5);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Crisp, compact floating nameplate banner hovered cleanly ABOVE each treehouse roof */
function createCompactNameplateTexture(
  member: MemberNode,
  opts: { selected: boolean; claimed: boolean; highlighted: boolean; dimmed: boolean }
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (opts.dimmed) {
    ctx.globalAlpha = 0.25;
  }

  const padX = 14;
  const padY = 14;
  const w = canvas.width - padX * 2;
  const h = canvas.height - padY * 2;
  const r = 28;

  const drawRounded = (x: number, y: number, rw: number, rh: number, rad: number) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + rw - rad, y);
    ctx.quadraticCurveTo(x + rw, y, x + rw, y + rad);
    ctx.lineTo(x + rw, y + rh - rad);
    ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rad, y + rh);
    ctx.lineTo(x + rad, y + rh);
    ctx.quadraticCurveTo(x, y + rh, x, y + rh - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  };

  // Rich haveli velvet plaque with warm parchment highlight when selected
  const grad = ctx.createLinearGradient(0, padY, 0, padY + h);
  if (opts.selected) {
    grad.addColorStop(0, "#382218");
    grad.addColorStop(1, "#241418");
  } else {
    grad.addColorStop(0, "rgba(26, 16, 33, 0.94)");
    grad.addColorStop(1, "rgba(18, 11, 24, 0.94)");
  }
  drawRounded(padX, padY, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = opts.selected ? 7 : opts.highlighted ? 6 : 3.5;
  ctx.strokeStyle = opts.selected
    ? "#F5CE75"
    : opts.highlighted
      ? "#FF8C42"
      : opts.claimed
        ? "#4FD1C5"
        : "#D4942A";
  ctx.stroke();

  // Inner fine gold trim
  drawRounded(padX + 8, padY + 8, w - 16, h - 16, r - 6);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(240, 185, 75, 0.35)";
  ctx.stroke();

  // Full name centered
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FAF3E6";
  ctx.font = "700 32px Georgia, serif";
  const displayName =
    member.fullName.length > 22 ? member.fullName.slice(0, 21) + "…" : member.fullName;
  ctx.fillText(displayName, canvas.width / 2, padY + 46);

  // Compact subtitle: Birth year · Gam
  const birthYear = extractBirthYear(member.birthDate);
  const life = birthYear
    ? member.deathYear
      ? `${birthYear}–${member.deathYear}`
      : `b. ${birthYear}`
    : `Gen ${member.generation}`;
  const gam = member.birthPlace || member.currentCity || "";
  const subLine = [life, gam].filter(Boolean).join(" · ");

  ctx.fillStyle = "#E6C687";
  ctx.font = "600 21px sans-serif";
  ctx.fillText(
    subLine.length > 34 ? subLine.slice(0, 33) + "…" : subLine,
    canvas.width / 2,
    padY + 88
  );

  // Small "YOU" badge in top-right if claimed
  if (opts.claimed) {
    drawRounded(canvas.width - 102, 4, 82, 28, 14);
    ctx.fillStyle = "#1F6E6C";
    ctx.fill();
    ctx.fillStyle = "#FAF3E6";
    ctx.font = "700 15px sans-serif";
    ctx.fillText("YOU", canvas.width - 61, 19);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface HouseAnimHandle {
  memberId: string;
  windowMats: THREE.MeshStandardMaterial[];
  lanternMats: THREE.MeshStandardMaterial[];
  characterGroup: THREE.Group;
  rightArm: THREE.Group;
  baseCharY: number;
  phase: number;
}

const ROOF_COLORS_BY_GEN = [
  0xa3292a, // Gen 1: Royal Sindoor Crimson
  0x1d6a68, // Gen 2: Peacock Patola Teal
  0xc97e1f, // Gen 3: Marigold Saffron
  0x8f3d4b  // Gen 4+: Haveli Terracotta Plum
];

const OUTFIT_COLORS = [
  0xc53b3c, // Sindoor red
  0xe29c26, // Marigold saffron
  0x1f7a76, // Peacock teal
  0x7c366b, // Patola plum
  0xd96b27, // Deepkesari orange
  0x2e5b88, // Royal indigo
  0x3b7a4a, // Emerald green
  0xb5445a  // Rani pink
];

const SKIN_TONES = [0xd9a47b, 0xc98f63, 0xe2b48d, 0xb97e54];

/** Builds a cute stylized miniature 3D Gujarati family character on the treehouse porch */
function buildCuteCharacter(
  member: MemberNode,
  disposableGeos: THREE.BufferGeometry[],
  disposableMats: THREE.Material[]
): { group: THREE.Group; rightArm: THREE.Group } {
  const rand = createSeededRandom(hashString(member.id + member.fullName));
  const birthYearNum = Number(extractBirthYear(member.birthDate) ?? 1985);
  const isElder = member.generation === 1 || birthYearNum <= 1958;
  const isYouth = member.generation >= 4 || birthYearNum >= 2005;
  const isFemale = member.gender === "female";

  const group = new THREE.Group();
  const charScale = isYouth ? 0.84 : isElder ? 0.98 : 0.94;
  group.scale.setScalar(charScale);

  const skinColor = SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)];
  const outfitColor = OUTFIT_COLORS[Math.floor(rand() * OUTFIT_COLORS.length)];
  const accentColor = rand() > 0.4 ? 0xf0b94b : 0xfaf3e6;
  const hairColor = isElder ? 0xdad5cf : 0x1e1412;

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.4,
    metalness: accentColor === 0xf0b94b ? 0.4 : 0.05
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x150f12, roughness: 0.2 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xe67e73,
    transparent: true,
    opacity: 0.55
  });
  const legsMat = new THREE.MeshStandardMaterial({ color: 0xf4e8d2, roughness: 0.8 });

  disposableMats.push(skinMat, outfitMat, accentMat, hairMat, darkMat, whiteMat, blushMat, legsMat);

  // Cute shoes / feet
  const footGeo = new THREE.SphereGeometry(0.055, 8, 6);
  footGeo.scale(1, 0.55, 1.3);
  const leftFoot = new THREE.Mesh(footGeo, darkMat);
  leftFoot.position.set(-0.075, 0.03, 0.02);
  const rightFoot = new THREE.Mesh(footGeo, darkMat);
  rightFoot.position.set(0.075, 0.03, 0.02);
  group.add(leftFoot, rightFoot);
  disposableGeos.push(footGeo);

  // Torso / Festive Attire (Saree/Lehenga vs Kurta + Churidar)
  if (isFemale) {
    const skirtGeo = new THREE.CylinderGeometry(0.125, 0.23, 0.48, 12);
    const skirt = new THREE.Mesh(skirtGeo, outfitMat);
    skirt.position.y = 0.28;
    group.add(skirt);

    // Golden saree hem border
    const borderGeo = new THREE.TorusGeometry(0.222, 0.016, 6, 16);
    const border = new THREE.Mesh(borderGeo, accentMat);
    border.rotation.x = Math.PI / 2;
    border.position.y = 0.06;
    group.add(border);

    // Draped dupatta / pallu sash diagonally across chest
    const sashGeo = new THREE.TorusGeometry(0.15, 0.025, 6, 16, Math.PI * 1.1);
    const sash = new THREE.Mesh(sashGeo, accentMat);
    sash.position.set(0, 0.41, 0.03);
    sash.rotation.set(0.25, 0.15, -0.72);
    group.add(sash);
    disposableGeos.push(skirtGeo, borderGeo, sashGeo);
  } else {
    // Cream churidar legs
    const legGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.2, 8);
    const legL = new THREE.Mesh(legGeo, legsMat);
    legL.position.set(-0.07, 0.12, 0);
    const legR = new THREE.Mesh(legGeo, legsMat);
    legR.position.set(0.07, 0.12, 0);
    group.add(legL, legR);

    // Festive Kurta tunic
    const kurtaGeo = new THREE.CylinderGeometry(0.135, 0.175, 0.38, 12);
    const kurta = new THREE.Mesh(kurtaGeo, outfitMat);
    kurta.position.y = 0.35;
    group.add(kurta);

    // Marigold / Gold khes shawl or collar trim
    const collarGeo = new THREE.TorusGeometry(0.128, 0.022, 6, 14);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.52;
    group.add(collar);
    disposableGeos.push(legGeo, kurtaGeo, collarGeo);
  }

  // Left arm (resting gently)
  const armGeo = new THREE.CapsuleGeometry(0.042, 0.16, 4, 8);
  const handGeo = new THREE.SphereGeometry(0.046, 8, 8);
  disposableGeos.push(armGeo, handGeo);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.17, 0.49, 0);
  const lMesh = new THREE.Mesh(armGeo, outfitMat);
  lMesh.position.y = -0.1;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.y = -0.21;
  leftArm.add(lMesh, lHand);
  leftArm.rotation.z = -0.22;
  group.add(leftArm);

  // Right arm (articulated for friendly waving!)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.17, 0.49, 0);
  const rMesh = new THREE.Mesh(armGeo, outfitMat);
  rMesh.position.y = -0.1;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.y = -0.21;
  rightArm.add(rMesh, rHand);
  rightArm.rotation.z = 0.28;
  group.add(rightArm);

  // Cute round head
  const headGeo = new THREE.SphereGeometry(0.165, 16, 14);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.69;
  group.add(head);
  disposableGeos.push(headGeo);

  // Expressive eyes + tiny white sparkle catchlights
  const eyeGeo = new THREE.SphereGeometry(0.023, 8, 8);
  const glintGeo = new THREE.SphereGeometry(0.008, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, darkMat);
  eyeL.position.set(-0.056, 0.705, 0.148);
  const eyeR = new THREE.Mesh(eyeGeo, darkMat);
  eyeR.position.set(0.056, 0.705, 0.148);
  const glintL = new THREE.Mesh(glintGeo, whiteMat);
  glintL.position.set(-0.049, 0.713, 0.166);
  const glintR = new THREE.Mesh(glintGeo, whiteMat);
  glintR.position.set(0.063, 0.713, 0.166);
  group.add(eyeL, eyeR, glintL, glintR);

  // Rosy cheeks
  const cheekGeo = new THREE.SphereGeometry(0.026, 8, 6);
  cheekGeo.scale(1.2, 0.7, 0.4);
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.position.set(-0.095, 0.665, 0.132);
  const cheekR = new THREE.Mesh(cheekGeo, blushMat);
  cheekR.position.set(0.095, 0.665, 0.132);
  group.add(cheekL, cheekR);
  disposableGeos.push(eyeGeo, glintGeo, cheekGeo);

  // Hair / Bun / Elder Ceremonial Pagdi (Turban) / Glasses
  if (!isFemale && member.generation === 1) {
    // Festive Gujarati Pagdi (turban) for founding patriarchs
    const pagdiGeo = new THREE.TorusGeometry(0.145, 0.062, 8, 16);
    const pagdiMat = new THREE.MeshStandardMaterial({ color: 0xc53b3c, roughness: 0.55 });
    const pagdi = new THREE.Mesh(pagdiGeo, pagdiMat);
    pagdi.rotation.x = Math.PI / 2 - 0.12;
    pagdi.position.set(0, 0.81, 0);
    const crownGeo = new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const crown = new THREE.Mesh(crownGeo, pagdiMat);
    crown.position.set(0, 0.8, 0);
    const jewelGeo = new THREE.OctahedronGeometry(0.032, 0);
    const jewel = new THREE.Mesh(jewelGeo, accentMat);
    jewel.position.set(0, 0.83, 0.16);
    group.add(pagdi, crown, jewel);
    disposableGeos.push(pagdiGeo, crownGeo, jewelGeo);
    disposableMats.push(pagdiMat);
  } else {
    // Hair cap
    const hairCapGeo = new THREE.SphereGeometry(
      0.174,
      14,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.58
    );
    const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
    hairCap.position.y = 0.705;
    hairCap.rotation.x = -0.22;
    group.add(hairCap);
    disposableGeos.push(hairCapGeo);

    if (isFemale) {
      // Cute hair bun + sindoor/bindi dot
      const bunGeo = new THREE.SphereGeometry(0.075, 10, 8);
      const bun = new THREE.Mesh(bunGeo, hairMat);
      bun.position.set(0, 0.71, -0.175);
      const bindiGeo = new THREE.SphereGeometry(0.013, 6, 6);
      const bindiMat = new THREE.MeshBasicMaterial({ color: 0xc53b3c });
      const bindi = new THREE.Mesh(bindiGeo, bindiMat);
      bindi.position.set(0, 0.745, 0.16);
      group.add(bun, bindi);
      disposableGeos.push(bunGeo, bindiGeo);
      disposableMats.push(bindiMat);
    }
  }

  // Cute golden wire-rim glasses for elders (Gen 1 & Gen 2)
  if (isElder) {
    const rimGeo = new THREE.TorusGeometry(0.038, 0.006, 6, 12);
    const rimL = new THREE.Mesh(rimGeo, accentMat);
    rimL.position.set(-0.056, 0.705, 0.162);
    const rimR = new THREE.Mesh(rimGeo, accentMat);
    rimR.position.set(0.056, 0.705, 0.162);
    group.add(rimL, rimR);
    disposableGeos.push(rimGeo);
  }

  return { group, rightArm };
}

export function TreeView3D({
  layout,
  selectedMemberId,
  claimedMemberId,
  highlightedIds,
  matchingIds,
  onSelectMember
}: TreeView3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoveredMember, setHoveredMember] = useState<MemberNode | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(selectedMemberId);
  selectedIdRef.current = selectedMemberId;

  const cameraAnimRef = useRef<{
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    active: boolean;
  }>({
    targetPos: new THREE.Vector3(0, 7.5, 36),
    targetLook: new THREE.Vector3(0, 5.2, 0),
    active: false
  });
  const onSelectRef = useRef(onSelectMember);
  onSelectRef.current = onSelectMember;

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Smooth cozy close-up camera flight onto selected treehouse & character!
  useEffect(() => {
    if (!selectedMemberId) return;
    const node = layout.nodeMap[selectedMemberId];
    if (!node) return;
    cameraAnimRef.current = {
      targetLook: new THREE.Vector3(node.x3d, node.y3d + 0.85, node.z3d + 0.2),
      targetPos: new THREE.Vector3(node.x3d + 2.2, node.y3d + 2.35, node.z3d + 8.6),
      active: true
    };
  }, [selectedMemberId, layout]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 640;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x130d19, 0.009);

    const maxY3d = layout.nodes.length > 0 ? Math.max(...layout.nodes.map((n) => n.y3d)) : 12;
    const centerTreeY = (maxY3d - 4.5) * 0.48 + 2.4;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 280);
    camera.position.set(0, centerTreeY + 3.2, 37);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, centerTreeY, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.3;
    controls.minDistance = 5.5;
    controls.maxDistance = 76;
    controls.maxPolarAngle = Math.PI * 0.56;
    controlsRef.current = controls;

    const stopAnim = () => {
      cameraAnimRef.current.active = false;
    };
    controls.addEventListener("start", stopAnim);

    // Magical twilight-golden lighting so glowing treehouse windows pop warmly
    const hemiLight = new THREE.HemisphereLight(0xffe8bd, 0x261730, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffd07a, 1.85);
    sunLight.position.set(16, 32, 22);
    scene.add(sunLight);

    const moonlightRim = new THREE.DirectionalLight(0x6dd4ad, 0.65);
    moonlightRim.position.set(-20, 16, -18);
    scene.add(moonlightRim);

    const villageWarmth = new THREE.PointLight(0xf0b94b, 26, 46);
    villageWarmth.position.set(0, centerTreeY, 8);
    scene.add(villageWarmth);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];
    const rand = createSeededRandom(2026);

    const barkTexture = createBarkTexture();
    disposableTextures.push(barkTexture);
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTexture,
      color: 0x8b5a3c,
      roughness: 0.88,
      metalness: 0.05
    });
    const teakMat = new THREE.MeshStandardMaterial({
      color: 0x6b3e24,
      roughness: 0.78,
      metalness: 0.06
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x3f2213,
      roughness: 0.82
    });
    const sandstoneMat = new THREE.MeshStandardMaterial({
      color: 0xf4e3c3,
      roughness: 0.72
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf0b94b,
      emissive: 0x996515,
      emissiveIntensity: 0.45,
      metalness: 0.75,
      roughness: 0.25
    });
    const sapGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf0b94b,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.55
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0x9b7646,
      roughness: 0.92
    });
    const fairyLightMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
    const aerialRootMat = new THREE.MeshStandardMaterial({
      color: 0x633f28,
      roughness: 0.9
    });
    disposableMats.push(
      barkMat,
      teakMat,
      darkWoodMat,
      sandstoneMat,
      goldMat,
      sapGlowMat,
      ropeMat,
      fairyLightMat,
      aerialRootMat
    );

    // =========================================================================
    // 1. CARVED COURTYARD CHABUTRA BASE, MOSSY MOUND & GNARLED ROOTS
    // =========================================================================
    const groundY = -6.8;
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b2835, roughness: 0.82 });
    const goldInlayMat = new THREE.MeshBasicMaterial({
      color: 0xd4942a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide
    });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x24422a, roughness: 0.94 });
    disposableMats.push(stoneMat, goldInlayMat, mossMat);

    const baseOuterGeo = new THREE.CylinderGeometry(12.2, 13.4, 0.7, 8);
    const baseOuter = new THREE.Mesh(baseOuterGeo, stoneMat);
    baseOuter.position.y = groundY - 0.58;
    scene.add(baseOuter);

    const baseInnerGeo = new THREE.CylinderGeometry(9.8, 10.6, 0.52, 16);
    const baseInner = new THREE.Mesh(baseInnerGeo, stoneMat);
    baseInner.position.y = groundY - 0.14;
    scene.add(baseInner);

    for (const [rIn, rOut] of [
      [10.0, 10.22],
      [7.4, 7.56],
      [4.9, 5.04]
    ]) {
      const rGeo = new THREE.RingGeometry(rIn, rOut, 64);
      const rMesh = new THREE.Mesh(rGeo, goldInlayMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = groundY + 0.15;
      scene.add(rMesh);
      disposableGeos.push(rGeo);
    }

    const moundGeo = new THREE.SphereGeometry(6.2, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    moundGeo.scale(1.15, 0.28, 1.05);
    const mound = new THREE.Mesh(moundGeo, mossMat);
    mound.position.y = groundY + 0.08;
    scene.add(mound);
    disposableGeos.push(baseOuterGeo, baseInnerGeo, moundGeo);

    // Sculpted Banyan trunk rising from the earth mound up to Gen 1 boughs
    const trunkTopY = -1.2;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, groundY + 0.2, 0),
      new THREE.Vector3(0.32, groundY + 2.0, 0.18),
      new THREE.Vector3(-0.22, groundY + 4.0, -0.16),
      new THREE.Vector3(0, trunkTopY, 0)
    ]);
    const trunkGeo = createTaperedBranchGeometry(trunkCurve, 22, 1.65, 0.85, 14);
    scene.add(new THREE.Mesh(trunkGeo, barkMat));
    disposableGeos.push(trunkGeo);

    // Golden heartwood veins spiraling up the trunk
    for (let v = 0; v < 2; v++) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const p = trunkCurve.getPointAt(t);
        const angle = t * Math.PI * 2.1 + v * Math.PI;
        const r = THREE.MathUtils.lerp(1.58, 0.87, t);
        pts.push(new THREE.Vector3(p.x + Math.cos(angle) * r, p.y, p.z + Math.sin(angle) * r));
      }
      const veinGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.045, 6, false);
      const veinMat = new THREE.MeshBasicMaterial({
        color: 0xf0b94b,
        transparent: true,
        opacity: 0.55
      });
      scene.add(new THREE.Mesh(veinGeo, veinMat));
      disposableGeos.push(veinGeo);
      disposableMats.push(veinMat);
    }

    // 10 gnarled spreading roots
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const reach = 5.2 + rand() * 3.4;
      const twist = (rand() - 0.5) * 0.55;
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(angle) * 0.65, groundY + 2.5, Math.sin(angle) * 0.65),
        new THREE.Vector3(
          Math.cos(angle + twist * 0.3) * (reach * 0.38),
          groundY + 1.15,
          Math.sin(angle + twist * 0.3) * (reach * 0.38)
        ),
        new THREE.Vector3(
          Math.cos(angle + twist * 0.7) * (reach * 0.72),
          groundY + 0.38,
          Math.sin(angle + twist * 0.7) * (reach * 0.72)
        ),
        new THREE.Vector3(Math.cos(angle + twist) * reach, groundY + 0.06, Math.sin(angle + twist) * reach)
      ]);
      const rGeo = createTaperedBranchGeometry(rootCurve, 14, 0.48 + rand() * 0.14, 0.08, 8);
      scene.add(new THREE.Mesh(rGeo, barkMat));
      disposableGeos.push(rGeo);
    }

    // =========================================================================
    // 2. PRIMARY BOUGHS, TAPERED LINEAGE BRANCHES, AERIAL ROOTS & TWIGS
    // =========================================================================
    const minGen = layout.generations[0] ?? 1;
    const childCountMap = new Map<string, number>();
    for (const e of layout.parentChildEdges) {
      childCountMap.set(e.fromId, (childCountMap.get(e.fromId) ?? 0) + 1);
    }

    // Trunk -> Gen 1 main boughs supporting founders' treehouse decks
    for (const node of layout.nodes) {
      if (node.member.generation === minGen) {
        const start = new THREE.Vector3(0, trunkTopY - 0.35, 0);
        const end = new THREE.Vector3(node.x3d, node.y3d - 0.22, node.z3d);
        const mid = start.clone().lerp(end, 0.5);
        mid.y += 0.45;
        const bGeo = createTaperedBranchGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 14, 0.58, 0.34, 10);
        scene.add(new THREE.Mesh(bGeo, barkMat));
        disposableGeos.push(bGeo);
      }
    }

    // Parent -> Child tapering branches (illuminated with golden sap when selected or on kinship path)
    for (const edge of layout.parentChildEdges) {
      const parent = layout.nodeMap[edge.fromId];
      const child = layout.nodeMap[edge.toId];
      if (!parent || !child) continue;

      const isKinshipEdge = highlightedIds.has(edge.fromId) && highlightedIds.has(edge.toId);
      const isSelectedLink =
        selectedMemberId === edge.fromId || selectedMemberId === edge.toId;
      const lit = isKinshipEdge || isSelectedLink;

      const start = new THREE.Vector3(parent.x3d, parent.y3d - 0.15, parent.z3d - 0.1);
      const end = new THREE.Vector3(child.x3d, child.y3d - 0.2, child.z3d - 0.1);

      const ctrl1 = new THREE.Vector3(
        THREE.MathUtils.lerp(start.x, end.x, 0.28),
        THREE.MathUtils.lerp(start.y, end.y, 0.42),
        THREE.MathUtils.lerp(start.z, end.z, 0.35) - 0.55
      );
      const ctrl2 = new THREE.Vector3(
        THREE.MathUtils.lerp(start.x, end.x, 0.72),
        THREE.MathUtils.lerp(start.y, end.y, 0.76),
        THREE.MathUtils.lerp(start.z, end.z, 0.75) - 0.35
      );

      const curve = new THREE.CatmullRomCurve3([start, ctrl1, ctrl2, end]);
      const genScale = Math.max(0.58, 1 - (parent.member.generation - 1) * 0.16);
      const rStart = 0.32 * genScale;
      const rEnd = 0.17 * genScale;

      const bGeo = createTaperedBranchGeometry(curve, 18, rStart, rEnd, 8);
      scene.add(new THREE.Mesh(bGeo, isKinshipEdge ? sapGlowMat : barkMat));
      disposableGeos.push(bGeo);

      if (lit) {
        const glowGeo = new THREE.TubeGeometry(curve, 22, isKinshipEdge ? rStart * 0.55 : 0.045, 6, false);
        const glowMat = new THREE.MeshBasicMaterial({
          color: 0xffdf7a,
          transparent: true,
          opacity: isKinshipEdge ? 0.85 : 0.55
        });
        scene.add(new THREE.Mesh(glowGeo, glowMat));
        disposableGeos.push(glowGeo);
        disposableMats.push(glowMat);
      }
    }

    // Aerial Banyan roots (vad-vayi) hanging gracefully from upper boughs
    const aerialGroup = new THREE.Group();
    scene.add(aerialGroup);
    for (const node of layout.nodes) {
      if (node.member.generation >= 2 && node.member.generation <= 3) {
        const drops = 2;
        for (let d = 0; d < drops; d++) {
          const ox = (d === 0 ? -1.1 : 1.1) + (rand() - 0.5) * 0.5;
          const oz = -0.7 - rand() * 0.7;
          const dropLen = 2.2 + rand() * 2.4;
          const start = new THREE.Vector3(node.x3d + ox, node.y3d - 0.3, node.z3d + oz);
          const mid = new THREE.Vector3(start.x + (rand() - 0.5) * 0.25, start.y - dropLen * 0.5, start.z);
          const end = new THREE.Vector3(start.x + (rand() - 0.5) * 0.35, start.y - dropLen, start.z);
          const aGeo = createTaperedBranchGeometry(
            new THREE.CatmullRomCurve3([start, mid, end]),
            8,
            0.045,
            0.012,
            5
          );
          aerialGroup.add(new THREE.Mesh(aGeo, aerialRootMat));
          disposableGeos.push(aGeo);
        }
      }
    }

    // Decorative upper canopy twigs extending behind/above treehouses for lush silhouette
    const branchTips: THREE.Vector3[] = [];
    for (const node of layout.nodes) {
      const isLeafNode = (childCountMap.get(node.member.id) ?? 0) === 0;
      const twigCount = isLeafNode ? 3 : 2;
      for (let t = 0; t < twigCount; t++) {
        const spreadAngle = (t - (twigCount - 1) / 2) * 1.05 + (rand() - 0.5) * 0.35;
        const len = isLeafNode ? 3.2 + rand() * 1.6 : 2.3 + rand() * 1.2;
        const start = new THREE.Vector3(node.x3d, node.y3d - 0.1, node.z3d - 0.75);
        const end = new THREE.Vector3(
          start.x + Math.sin(spreadAngle) * len + (node.x3d >= 0 ? 0.5 : -0.5),
          start.y + 2.1 + rand() * 1.8,
          start.z - 1.8 - rand() * 1.8
        );
        const mid = start.clone().lerp(end, 0.55);
        mid.y += 0.45;
        const tGeo = createTaperedBranchGeometry(
          new THREE.CatmullRomCurve3([start, mid, end]),
          10,
          0.16,
          0.038,
          6
        );
        scene.add(new THREE.Mesh(tGeo, barkMat));
        disposableGeos.push(tGeo);
        branchTips.push(end);
      }
    }

    // =========================================================================
    // 3. SPOUSE WOODEN-PLANK & ROPE SUSPENSION BRIDGES WITH FAIRY LIGHTS
    // =========================================================================
    const plankGeo = new THREE.BoxGeometry(0.28, 0.055, 0.62);
    const fairyGeo = new THREE.SphereGeometry(0.065, 8, 8);
    disposableGeos.push(plankGeo, fairyGeo);

    for (const edge of layout.spouseEdges) {
      const a = layout.nodeMap[edge.fromId];
      const b = layout.nodeMap[edge.toId];
      if (!a || !b) continue;

      const left = a.x3d <= b.x3d ? a : b;
      const right = a.x3d <= b.x3d ? b : a;

      const start = new THREE.Vector3(left.x3d + 1.05, left.y3d + 0.05, left.z3d + 0.1);
      const end = new THREE.Vector3(right.x3d - 1.05, right.y3d + 0.05, right.z3d + 0.1);
      if (start.distanceTo(end) < 0.4) continue;

      const mid = start.clone().add(end).multiplyScalar(0.5);
      const sag = Math.min(0.65, start.distanceTo(end) * 0.14);
      const deckCurve = new THREE.QuadraticBezierCurve3(
        start,
        new THREE.Vector3(mid.x, mid.y - sag, mid.z),
        end
      );

      // Wooden bridge planks laid along the sagging catenary curve
      const plankCount = Math.max(6, Math.min(12, Math.floor(start.distanceTo(end) * 2.4)));
      for (let i = 1; i < plankCount; i++) {
        const t = i / plankCount;
        const pt = deckCurve.getPointAt(t);
        const tangent = deckCurve.getTangentAt(t);
        const plank = new THREE.Mesh(plankGeo, teakMat);
        plank.position.copy(pt);
        plank.rotation.z = Math.atan2(tangent.y, tangent.x);
        scene.add(plank);
      }

      // Twin hemp handrail ropes (front & back) + golden fairy-light orbs
      for (const zOff of [-0.3, 0.3]) {
        const railCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(start.x, start.y + 0.46, start.z + zOff),
          new THREE.Vector3(mid.x, mid.y + 0.46 - sag * 1.1, mid.z + zOff),
          new THREE.Vector3(end.x, end.y + 0.46, end.z + zOff)
        );
        const railGeo = new THREE.TubeGeometry(railCurve, 16, 0.028, 6, false);
        scene.add(new THREE.Mesh(railGeo, ropeMat));
        disposableGeos.push(railGeo);

        // Glowing golden fairy lights strung along the front handrail
        if (zOff > 0) {
          for (let f = 1; f <= 5; f++) {
            const ft = f / 6;
            const fp = railCurve.getPointAt(ft);
            const bulb = new THREE.Mesh(fairyGeo, fairyLightMat);
            bulb.position.set(fp.x, fp.y - 0.06, fp.z);
            scene.add(bulb);
          }
        }
      }
    }

    // =========================================================================
    // 4. HANDCRAFTED 3D GUJARATI TREEHOUSES + CUTE PORCH CHARACTERS + NAMEPLATES
    // =========================================================================
    const interactiveObjects: THREE.Object3D[] = [];
    const objectToNode = new Map<THREE.Object3D, LayoutNode>();
    const houseHandles: HouseAnimHandle[] = [];

    // Reusable treehouse geometries
    const deckGeo = new THREE.BoxGeometry(2.2, 0.18, 2.15);
    const deckTrimGeo = new THREE.BoxGeometry(2.28, 0.06, 2.23);
    const postGeo = new THREE.CylinderGeometry(0.05, 0.055, 0.52, 6);
    const railSideGeo = new THREE.BoxGeometry(0.06, 0.06, 2.05);
    const railBackGeo = new THREE.BoxGeometry(2.08, 0.06, 0.06);
    const railFrontStubGeo = new THREE.BoxGeometry(0.55, 0.06, 0.06);
    const cabinGeo = new THREE.BoxGeometry(1.48, 1.08, 1.24);
    const doorFrameGeo = new THREE.BoxGeometry(0.42, 0.68, 0.08);
    const doorArchGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.08, 12);
    const winFrameGeo = new THREE.BoxGeometry(0.32, 0.34, 0.07);
    const winPaneGeo = new THREE.BoxGeometry(0.24, 0.26, 0.09);
    const roofLowerGeo = new THREE.ConeGeometry(1.48, 0.58, 4);
    const roofUpperGeo = new THREE.ConeGeometry(0.8, 0.38, 4);
    const kalashBaseGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const kalashTipGeo = new THREE.ConeGeometry(0.06, 0.2, 8);
    const lanternCordGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.32, 4);
    const lanternBodyGeo = new THREE.OctahedronGeometry(0.12, 0);

    disposableGeos.push(
      deckGeo,
      deckTrimGeo,
      postGeo,
      railSideGeo,
      railBackGeo,
      railFrontStubGeo,
      cabinGeo,
      doorFrameGeo,
      doorArchGeo,
      winFrameGeo,
      winPaneGeo,
      roofLowerGeo,
      roofUpperGeo,
      kalashBaseGeo,
      kalashTipGeo,
      lanternCordGeo,
      lanternBodyGeo
    );

    const registerInteractive = (obj: THREE.Object3D, node: LayoutNode) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Sprite) {
          interactiveObjects.push(child);
          objectToNode.set(child, node);
        }
      });
    };

    for (const node of layout.nodes) {
      const m = node.member;
      const isSelected = m.id === selectedMemberId;
      const isClaimed = m.id === claimedMemberId;
      const isHighlighted = highlightedIds.has(m.id);
      const isDimmed = matchingIds !== null && !matchingIds.has(m.id);

      const houseGroup = new THREE.Group();
      houseGroup.position.set(node.x3d, node.y3d, node.z3d);

      // Slightly face treehouses gently toward the viewer
      houseGroup.rotation.y = THREE.MathUtils.clamp(-node.x3d * 0.025, -0.32, 0.32);

      // Per-house glowing window & lantern materials (so hover/selection can brighten them!)
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xffd97d,
        emissive: 0xf5a623,
        emissiveIntensity: isSelected ? 1.85 : isHighlighted ? 1.55 : isDimmed ? 0.25 : 1.05,
        roughness: 0.2
      });
      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xffe082,
        emissive: 0xf0a524,
        emissiveIntensity: isSelected ? 2.0 : isDimmed ? 0.2 : 1.25,
        roughness: 0.2
      });
      const roofColor =
        ROOF_COLORS_BY_GEN[Math.min(Math.max(0, m.generation - 1), ROOF_COLORS_BY_GEN.length - 1)];
      const roofMat = new THREE.MeshStandardMaterial({
        color: roofColor,
        roughness: 0.58,
        metalness: 0.12,
        transparent: isDimmed,
        opacity: isDimmed ? 0.45 : 1
      });
      disposableMats.push(winMat, lanternMat, roofMat);

      // 1) Timber Branch Deck & Golden Trim
      const deck = new THREE.Mesh(deckGeo, teakMat);
      deck.position.set(0, 0, 0.15);
      const deckTrim = new THREE.Mesh(deckTrimGeo, isSelected ? sapGlowMat : goldMat);
      deckTrim.position.set(0, -0.09, 0.15);
      houseGroup.add(deck, deckTrim);

      // 2) Wooden Corner Posts & Porch Railings (with open center front step for character)
      const postCoords: [number, number][] = [
        [-1.0, -0.82],
        [1.0, -0.82],
        [-1.0, 1.12],
        [1.0, 1.12]
      ];
      for (const [px, pz] of postCoords) {
        const post = new THREE.Mesh(postGeo, darkWoodMat);
        post.position.set(px, 0.34, pz);
        houseGroup.add(post);
      }
      const railL = new THREE.Mesh(railSideGeo, darkWoodMat);
      railL.position.set(-1.0, 0.48, 0.15);
      const railR = new THREE.Mesh(railSideGeo, darkWoodMat);
      railR.position.set(1.0, 0.48, 0.15);
      const railBack = new THREE.Mesh(railBackGeo, darkWoodMat);
      railBack.position.set(0, 0.48, -0.82);
      const railFrontL = new THREE.Mesh(railFrontStubGeo, darkWoodMat);
      railFrontL.position.set(-0.74, 0.48, 1.12);
      const railFrontR = new THREE.Mesh(railFrontStubGeo, darkWoodMat);
      railFrontR.position.set(0.74, 0.48, 1.12);
      houseGroup.add(railL, railR, railBack, railFrontL, railFrontR);

      // 3) Warm Sandstone Gujarati Haveli Cabin (set slightly back to leave generous front porch!)
      const cabinZ = -0.18;
      const cabin = new THREE.Mesh(cabinGeo, sandstoneMat);
      cabin.position.set(0, 0.63, cabinZ);
      houseGroup.add(cabin);

      // Arched Jharokha Doorway on front wall
      const doorFrame = new THREE.Mesh(doorFrameGeo, darkWoodMat);
      doorFrame.position.set(0, 0.43, cabinZ + 0.61);
      const doorArch = new THREE.Mesh(doorArchGeo, darkWoodMat);
      doorArch.rotation.x = Math.PI / 2;
      doorArch.position.set(0, 0.77, cabinZ + 0.61);
      const doorGlow = new THREE.Mesh(winPaneGeo, winMat);
      doorGlow.scale.set(1.15, 1.8, 0.75);
      doorGlow.position.set(0, 0.45, cabinZ + 0.62);
      houseGroup.add(doorFrame, doorArch, doorGlow);

      // Glowing Amber Windows (front flanking windows + left & right side windows)
      for (const wx of [-0.46, 0.46]) {
        const wf = new THREE.Mesh(winFrameGeo, darkWoodMat);
        wf.position.set(wx, 0.68, cabinZ + 0.61);
        const wp = new THREE.Mesh(winPaneGeo, winMat);
        wp.position.set(wx, 0.68, cabinZ + 0.62);
        houseGroup.add(wf, wp);
      }
      for (const side of [-1, 1]) {
        const swf = new THREE.Mesh(winFrameGeo, darkWoodMat);
        swf.rotation.y = Math.PI / 2;
        swf.position.set(side * 0.73, 0.68, cabinZ);
        const swp = new THREE.Mesh(winPaneGeo, winMat);
        swp.rotation.y = Math.PI / 2;
        swp.position.set(side * 0.74, 0.68, cabinZ);
        houseGroup.add(swf, swp);
      }

      // 4) Ornate Two-Tier Gujarati Chhatri / Haveli Roof + Golden Kalash Spire
      const roofLower = new THREE.Mesh(roofLowerGeo, roofMat);
      roofLower.rotation.y = Math.PI / 4;
      roofLower.position.set(0, 1.44, cabinZ);
      const roofUpper = new THREE.Mesh(roofUpperGeo, roofMat);
      roofUpper.rotation.y = Math.PI / 4;
      roofUpper.position.set(0, 1.82, cabinZ);
      const kalashBase = new THREE.Mesh(kalashBaseGeo, goldMat);
      kalashBase.position.set(0, 2.04, cabinZ);
      const kalashTip = new THREE.Mesh(kalashTipGeo, goldMat);
      kalashTip.position.set(0, 2.2, cabinZ);
      houseGroup.add(roofLower, roofUpper, kalashBase, kalashTip);

      // 5) Twin Glowing Hanging Lanterns Dangling Under the Front Deck Corners
      for (const lx of [-0.88, 0.88]) {
        const cord = new THREE.Mesh(lanternCordGeo, darkWoodMat);
        cord.position.set(lx, -0.25, 1.02);
        const bulb = new THREE.Mesh(lanternBodyGeo, lanternMat);
        bulb.position.set(lx, -0.44, 1.02);
        houseGroup.add(cord, bulb);
      }

      // 6) Cute Stylized Miniature 3D Family Character Standing on the Front Porch!
      const { group: charGroup, rightArm } = buildCuteCharacter(m, disposableGeos, disposableMats);
      const baseCharY = 0.09;
      charGroup.position.set(0, baseCharY, 0.82);
      houseGroup.add(charGroup);

      scene.add(houseGroup);
      registerInteractive(houseGroup, node);

      houseHandles.push({
        memberId: m.id,
        windowMats: [winMat],
        lanternMats: [lanternMat],
        characterGroup: charGroup,
        rightArm,
        baseCharY,
        phase: rand() * Math.PI * 2
      });

      // 7) Crisp Floating Heritage Nameplate Hovering Cleanly ABOVE the Roof Spire
      const plateTex = createCompactNameplateTexture(m, {
        selected: isSelected,
        claimed: isClaimed,
        highlighted: isHighlighted,
        dimmed: isDimmed
      });
      disposableTextures.push(plateTex);
      const plateMat = new THREE.SpriteMaterial({
        map: plateTex,
        transparent: true,
        depthWrite: false
      });
      const plateSprite = new THREE.Sprite(plateMat);
      plateSprite.position.set(node.x3d, node.y3d + 2.75, node.z3d + 0.15);
      const plateScale = isSelected ? 3.25 : 2.75;
      plateSprite.scale.set(plateScale, plateScale * (148 / 512), 1);
      plateSprite.renderOrder = isSelected ? 25 : 12;
      scene.add(plateSprite);
      interactiveObjects.push(plateSprite);
      objectToNode.set(plateSprite, node);
      disposableMats.push(plateMat);
    }

    // =========================================================================
    // 5. LUSH LAYERED CANOPY FOLIAGE (FRAMING THE TREEHOUSES WITHOUT BLOCKING THEM!)
    // =========================================================================
    const canopyGroup = new THREE.Group();
    scene.add(canopyGroup);

    const leafPalette = [
      new THREE.Color("#1A4D3E"),
      new THREE.Color("#256B44"),
      new THREE.Color("#3D7A48"),
      new THREE.Color("#568B4B"),
      new THREE.Color("#D4942A")
    ];

    const foliageSpecs: {
      pos: THREE.Vector3;
      scale: THREE.Vector3;
      rot: THREE.Euler;
      color: THREE.Color;
    }[] = [];

    for (const tip of branchTips) {
      for (let p = 0; p < 6; p++) {
        const ox = (rand() - 0.5) * 3.4;
        const oy = (rand() - 0.25) * 2.2;
        const oz = -0.6 - rand() * 2.6;
        const s = 0.85 + rand() * 1.1;
        const colorIdx = rand() > 0.86 ? 4 : Math.floor(rand() * 4);
        foliageSpecs.push({
          pos: new THREE.Vector3(tip.x + ox, tip.y + oy, tip.z + oz),
          scale: new THREE.Vector3(s * 1.3, s * 0.85, s * 1.1),
          rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
          color: leafPalette[colorIdx]
        });
      }
    }

    // Grand overarching Banyan dome canopy safely behind & above the top treehouses
    const crownSpanX = Math.max(14, ...layout.nodes.map((n) => Math.abs(n.x3d) + 4.8));
    const crownTopY = maxY3d + 4.8;
    for (let i = 0; i < 120; i++) {
      const u = (rand() - 0.5) * 2;
      const x = u * crownSpanX * 1.05;
      const archY = Math.cos(u * Math.PI * 0.48) * 3.8;
      const y = maxY3d + 0.5 + archY + (rand() - 0.3) * 2.8;
      const z = -3.8 - rand() * 5.0; // Strictly behind all treehouses!
      const s = 1.3 + rand() * 1.45;
      const colorIdx = rand() > 0.84 ? 4 : Math.floor(rand() * 4);
      foliageSpecs.push({
        pos: new THREE.Vector3(x, Math.min(y, crownTopY + 1.8), z),
        scale: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.15),
        rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        color: leafPalette[colorIdx]
      });
    }

    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
      flatShading: true,
      transparent: true,
      opacity: 0.92
    });
    const instancedFoliage = new THREE.InstancedMesh(leafGeo, leafMat, foliageSpecs.length);
    const dummy = new THREE.Object3D();
    foliageSpecs.forEach((spec, idx) => {
      dummy.position.copy(spec.pos);
      dummy.rotation.copy(spec.rot);
      dummy.scale.copy(spec.scale);
      dummy.updateMatrix();
      instancedFoliage.setMatrixAt(idx, dummy.matrix);
      instancedFoliage.setColorAt(idx, spec.color);
    });
    instancedFoliage.instanceMatrix.needsUpdate = true;
    if (instancedFoliage.instanceColor) instancedFoliage.instanceColor.needsUpdate = true;
    canopyGroup.add(instancedFoliage);
    disposableGeos.push(leafGeo);
    disposableMats.push(leafMat);

    // =========================================================================
    // 6. FLOATING GOLDEN FIREFLIES & TWILIGHT MARIGOLD PETALS
    // =========================================================================
    const fireflyCount = 210;
    const ffPositions = new Float32Array(fireflyCount * 3);
    for (let i = 0; i < fireflyCount; i++) {
      ffPositions[i * 3] = (rand() - 0.5) * (crownSpanX * 2.4);
      ffPositions[i * 3 + 1] = groundY + 1 + rand() * (crownTopY - groundY + 4);
      ffPositions[i * 3 + 2] = (rand() - 0.5) * 28;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPositions, 3));
    const ffMat = new THREE.PointsMaterial({
      color: 0xffd166,
      size: 0.2,
      transparent: true,
      opacity: 0.75
    });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    scene.add(fireflies);
    disposableGeos.push(ffGeo);
    disposableMats.push(ffMat);

    // =========================================================================
    // 7. RAYCASTING (CLICK/HOVER ANY TREEHOUSE, CHARACTER, OR NAMEPLATE)
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveObjects, false);
      if (hits.length > 0) {
        const hitNode = objectToNode.get(hits[0].object);
        renderer.domElement.style.cursor = "pointer";
        hoveredIdRef.current = hitNode ? hitNode.member.id : null;
        setHoveredMember(hitNode ? hitNode.member : null);
      } else {
        renderer.domElement.style.cursor = "grab";
        hoveredIdRef.current = null;
        setHoveredMember(null);
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveObjects, false);
      if (hits.length > 0) {
        const hitNode = objectToNode.get(hits[0].object);
        if (hitNode) {
          onSelectRef.current(hitNode.member.id);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Living animation loop: canopy sway, fireflies, cute character bob & wave, hover lantern glow!
    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      canopyGroup.rotation.z = Math.sin(elapsed * 0.5) * 0.011;
      canopyGroup.position.y = Math.sin(elapsed * 0.8) * 0.08;
      aerialGroup.rotation.z = Math.sin(elapsed * 0.65) * 0.016;

      fireflies.rotation.y = elapsed * 0.032;
      fireflies.position.y = Math.sin(elapsed * 0.58) * 0.25;

      // Animate cute porch characters & brighten hovered treehouse windows/lanterns
      const hovId = hoveredIdRef.current;
      const selId = selectedIdRef.current;
      for (const h of houseHandles) {
        const active = h.memberId === hovId || h.memberId === selId;

        // Cute gentle bobbing & excited bounce + waving arm when hovered or selected!
        if (active) {
          h.characterGroup.position.y =
            h.baseCharY + Math.abs(Math.sin(elapsed * 6.5 + h.phase)) * 0.14;
          h.characterGroup.rotation.y = Math.sin(elapsed * 3.5 + h.phase) * 0.18;
          h.rightArm.rotation.z = 2.45 + Math.sin(elapsed * 11 + h.phase) * 0.42;
        } else {
          h.characterGroup.position.y =
            h.baseCharY + Math.sin(elapsed * 2.1 + h.phase) * 0.035;
          h.characterGroup.rotation.y = Math.sin(elapsed * 0.9 + h.phase) * 0.12;
          h.rightArm.rotation.z = 0.28 + Math.sin(elapsed * 1.8 + h.phase) * 0.1;
        }

        const targetWinGlow = h.memberId === hovId ? 2.1 : h.memberId === selId ? 1.85 : 1.05;
        for (const wm of h.windowMats) {
          wm.emissiveIntensity += (targetWinGlow - wm.emissiveIntensity) * 0.12;
        }
        const targetLanternGlow = h.memberId === hovId ? 2.3 : h.memberId === selId ? 2.0 : 1.25;
        for (const lm of h.lanternMats) {
          lm.emissiveIntensity += (targetLanternGlow - lm.emissiveIntensity) * 0.12;
        }
      }

      if (cameraAnimRef.current.active) {
        camera.position.lerp(cameraAnimRef.current.targetPos, 0.075);
        controls.target.lerp(cameraAnimRef.current.targetLook, 0.095);
        if (camera.position.distanceTo(cameraAnimRef.current.targetPos) < 0.08) {
          cameraAnimRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.removeEventListener("start", stopAnim);
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [layout, selectedMemberId, claimedMemberId, highlightedIds, matchingIds]);

  const resetCamera = () => {
    const maxY3d = layout.nodes.length > 0 ? Math.max(...layout.nodes.map((n) => n.y3d)) : 12;
    const centerTreeY = (maxY3d - 4.5) * 0.48 + 2.4;
    cameraAnimRef.current = {
      targetPos: new THREE.Vector3(0, centerTreeY + 3.2, 37),
      targetLook: new THREE.Vector3(0, centerTreeY, 0),
      active: true
    };
  };

  const nudgeZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dir = cam.position.clone().sub(ctrl.target);
    dir.multiplyScalar(factor);
    const len = THREE.MathUtils.clamp(dir.length(), 6, 70);
    dir.setLength(len);
    cameraAnimRef.current = {
      targetPos: ctrl.target.clone().add(dir),
      targetLook: ctrl.target.clone(),
      active: true
    };
  };

  if (webglError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="parchment-card rounded-2xl p-6 max-w-md">
          <h3 className="font-heritage text-lg font-bold text-[#3B2314]">
            3D WebGL Required
          </h3>
          <p className="text-sm text-[#5B3B24] mt-2">
            Family Tree — Samaj renders an interactive 3D Banyan Treehouse Village using WebGL.
            Please enable hardware acceleration or open Samaj in a WebGL-capable browser.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden haveli-pattern">
      <div ref={containerRef} className="w-full h-full" />

      {/* 3D HUD Controls */}
      <div className="absolute bottom-5 left-5 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className={`rounded-xl px-3 py-2 text-xs font-medium border backdrop-blur-md flex items-center gap-1.5 transition cursor-pointer ${
            autoRotate
              ? "bg-[#D4942A]/25 border-[#F0B94B] text-[#FAF3E6]"
              : "bg-[#170F1E]/85 border-[#D4942A]/35 text-[#E6C687]"
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          {autoRotate ? "Orbiting" : "Orbit Paused"}
        </button>
        <button
          type="button"
          onClick={() => nudgeZoom(0.78)}
          className="rounded-xl p-2 bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => nudgeZoom(1.28)}
          className="rounded-xl p-2 bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="rounded-xl px-3 py-2 text-xs bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Full Tree
        </button>
      </div>

      {/* Hover Tooltip */}
      {hoveredMember && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#170F1E]/92 border border-[#D4942A]/60 px-4 py-1.5 text-xs text-[#FAF3E6] shadow-xl flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#F0B94B]" />
          <span className="font-heritage font-semibold">{hoveredMember.fullName}'s Treehouse</span>
          {hoveredMember.birthPlace && (
            <span className="text-[#E6C687]/80">· {hoveredMember.birthPlace}</span>
          )}
          <span className="text-[10px] uppercase tracking-wider text-[#F0B94B]">Click to visit</span>
        </div>
      )}

      {/* Legend */}
      <div className="hidden sm:flex absolute bottom-5 right-5 z-10 rounded-xl bg-[#170F1E]/85 border border-[#D4942A]/30 backdrop-blur-md px-3.5 py-2 text-[11px] text-[#E6C687]/85 items-center gap-4">
        <span className="font-heritage text-[#F0B94B]">Vata Vriksha · Treehouse Village</span>
        <span className="opacity-75">Click any treehouse to visit · Drag to orbit · Scroll to zoom</span>
      </div>
    </div>
  );
}
