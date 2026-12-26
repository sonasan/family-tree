import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Compass, RotateCcw, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { extractBirthYear } from "../../shared/genealogy.js";
import type { ComputedTreeLayout, LayoutNode, MemberNode, SubTree } from "../../shared/types.js";

interface TreeView3DProps {
  layout: ComputedTreeLayout;
  selectedMemberId: string | null;
  focusedSubTreeId: string | "all";
  claimedMemberId?: string;
  highlightedIds: Set<string>;
  matchingIds: Set<string> | null;
  onSelectMember: (memberId: string) => void;
  onFocusSubTree: (subTreeId: string | "all") => void;
}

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

function createCompactNameplateTexture(
  member: MemberNode,
  opts: { selected: boolean; claimed: boolean; highlighted: boolean; dimmed: boolean }
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (opts.dimmed) ctx.globalAlpha = 0.25;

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

  drawRounded(padX + 8, padY + 8, w - 16, h - 16, r - 6);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(240, 185, 75, 0.35)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FAF3E6";
  ctx.font = "700 32px Georgia, serif";
  const displayName =
    member.fullName.length > 22 ? member.fullName.slice(0, 21) + "…" : member.fullName;
  ctx.fillText(displayName, canvas.width / 2, padY + 46);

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

/** Carved heritage courtyard arch banner floating at the base of each Banyan Sub-Tree */
function createSubTreeBannerTexture(subTree: SubTree, memberCount: number, active: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 176;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const pad = 14;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  const r = 30;

  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  const grad = ctx.createLinearGradient(0, pad, 0, pad + h);
  grad.addColorStop(0, active ? "rgba(56, 34, 24, 0.96)" : "rgba(25, 15, 32, 0.93)");
  grad.addColorStop(1, "rgba(16, 10, 22, 0.95)");
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = active ? 7 : 4.5;
  ctx.strokeStyle = subTree.accentColor || "#D4942A";
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(pad + 9, pad + 9, w - 18, h - 18, r - 7);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(240, 185, 75, 0.45)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FAF3E6";
  ctx.font = "700 38px Georgia, serif";
  ctx.fillText(subTree.name.slice(0, 28), canvas.width / 2, pad + 52);

  ctx.fillStyle = "#F0B94B";
  ctx.font = "600 24px serif";
  const midText = [subTree.gujaratiName, subTree.ancestralGam].filter(Boolean).join(" · ");
  ctx.fillText(midText.slice(0, 38), canvas.width / 2, pad + 98);

  ctx.fillStyle = "#E6C687";
  ctx.font = "600 18px sans-serif";
  ctx.fillText(`${memberCount} Treehouses · Click to focus`, canvas.width / 2, pad + 132);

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

const ROOF_COLORS_BY_GEN = [0xa3292a, 0x1d6a68, 0xc97e1f, 0x8f3d4b];
const OUTFIT_COLORS = [
  0xc53b3c,
  0xe29c26,
  0x1f7a76,
  0x7c366b,
  0xd96b27,
  0x2e5b88,
  0x3b7a4a,
  0xb5445a
];
const SKIN_TONES = [0xd9a47b, 0xc98f63, 0xe2b48d, 0xb97e54];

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

  const footGeo = new THREE.SphereGeometry(0.055, 8, 6);
  footGeo.scale(1, 0.55, 1.3);
  const leftFoot = new THREE.Mesh(footGeo, darkMat);
  leftFoot.position.set(-0.075, 0.03, 0.02);
  const rightFoot = new THREE.Mesh(footGeo, darkMat);
  rightFoot.position.set(0.075, 0.03, 0.02);
  group.add(leftFoot, rightFoot);
  disposableGeos.push(footGeo);

  if (isFemale) {
    const skirtGeo = new THREE.CylinderGeometry(0.125, 0.23, 0.48, 12);
    const skirt = new THREE.Mesh(skirtGeo, outfitMat);
    skirt.position.y = 0.28;
    group.add(skirt);

    const borderGeo = new THREE.TorusGeometry(0.222, 0.016, 6, 16);
    const border = new THREE.Mesh(borderGeo, accentMat);
    border.rotation.x = Math.PI / 2;
    border.position.y = 0.06;
    group.add(border);

    const sashGeo = new THREE.TorusGeometry(0.15, 0.025, 6, 16, Math.PI * 1.1);
    const sash = new THREE.Mesh(sashGeo, accentMat);
    sash.position.set(0, 0.41, 0.03);
    sash.rotation.set(0.25, 0.15, -0.72);
    group.add(sash);
    disposableGeos.push(skirtGeo, borderGeo, sashGeo);
  } else {
    const legGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.2, 8);
    const legL = new THREE.Mesh(legGeo, legsMat);
    legL.position.set(-0.07, 0.12, 0);
    const legR = new THREE.Mesh(legGeo, legsMat);
    legR.position.set(0.07, 0.12, 0);
    group.add(legL, legR);

    const kurtaGeo = new THREE.CylinderGeometry(0.135, 0.175, 0.38, 12);
    const kurta = new THREE.Mesh(kurtaGeo, outfitMat);
    kurta.position.y = 0.35;
    group.add(kurta);

    const collarGeo = new THREE.TorusGeometry(0.128, 0.022, 6, 14);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.52;
    group.add(collar);
    disposableGeos.push(legGeo, kurtaGeo, collarGeo);
  }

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

  const rightArm = new THREE.Group();
  rightArm.position.set(0.17, 0.49, 0);
  const rMesh = new THREE.Mesh(armGeo, outfitMat);
  rMesh.position.y = -0.1;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.y = -0.21;
  rightArm.add(rMesh, rHand);
  rightArm.rotation.z = 0.28;
  group.add(rightArm);

  const headGeo = new THREE.SphereGeometry(0.165, 16, 14);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.69;
  group.add(head);
  disposableGeos.push(headGeo);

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

  const cheekGeo = new THREE.SphereGeometry(0.026, 8, 6);
  cheekGeo.scale(1.2, 0.7, 0.4);
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.position.set(-0.095, 0.665, 0.132);
  const cheekR = new THREE.Mesh(cheekGeo, blushMat);
  cheekR.position.set(0.095, 0.665, 0.132);
  group.add(cheekL, cheekR);
  disposableGeos.push(eyeGeo, glintGeo, cheekGeo);

  if (!isFemale && member.generation === 1) {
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

function computeGroveOverviewCamera(layout: ComputedTreeLayout): {
  pos: THREE.Vector3;
  look: THREE.Vector3;
} {
  const centers = Object.values(layout.treeCenters);
  if (centers.length <= 1) {
    const maxY = layout.nodes.length > 0 ? Math.max(...layout.nodes.map((n) => n.y3d)) : 12;
    const cy = (maxY - 4.5) * 0.48 + 2.4;
    return {
      pos: new THREE.Vector3(0, cy + 3.2, 37),
      look: new THREE.Vector3(0, cy, 0)
    };
  }
  const minX = Math.min(...centers.map((c) => c.x - c.radius));
  const maxX = Math.max(...centers.map((c) => c.x + c.radius));
  const spanX = maxX - minX;
  const midX = (minX + maxX) / 2;
  const midZ = centers.reduce((s, c) => s + c.z, 0) / centers.length;
  const dist = Math.max(46, spanX * 0.74);
  return {
    pos: new THREE.Vector3(midX, 16, midZ + dist),
    look: new THREE.Vector3(midX, 4.5, midZ)
  };
}

export function TreeView3D({
  layout,
  selectedMemberId,
  focusedSubTreeId,
  claimedMemberId,
  highlightedIds,
  matchingIds,
  onSelectMember,
  onFocusSubTree
}: TreeView3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoveredLabel, setHoveredLabel] = useState<{ title: string; subtitle?: string; hint: string } | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const hoveredMemberIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(selectedMemberId);
  selectedIdRef.current = selectedMemberId;

  const cameraAnimRef = useRef<{
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    active: boolean;
  }>({
    targetPos: new THREE.Vector3(0, 16, 62),
    targetLook: new THREE.Vector3(0, 4.5, 0),
    active: false
  });
  const onSelectRef = useRef(onSelectMember);
  onSelectRef.current = onSelectMember;
  const onFocusSubTreeRef = useRef(onFocusSubTree);
  onFocusSubTreeRef.current = onFocusSubTree;

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Smooth camera flight when focusedSubTreeId changes (Whole Grove vs Specific Parivar Banyan)
  useEffect(() => {
    if (selectedMemberId) return; // member close-up takes priority
    if (focusedSubTreeId === "all") {
      const overview = computeGroveOverviewCamera(layout);
      cameraAnimRef.current = {
        targetPos: overview.pos,
        targetLook: overview.look,
        active: true
      };
    } else {
      const center = layout.treeCenters[focusedSubTreeId];
      if (!center) return;
      const dist = Math.max(25, center.radius * 2.25);
      cameraAnimRef.current = {
        targetLook: new THREE.Vector3(center.x, Math.min(6, center.height * 0.35), center.z),
        targetPos: new THREE.Vector3(center.x, 8.5, center.z + dist),
        active: true
      };
    }
  }, [focusedSubTreeId, selectedMemberId, layout]);

  // Smooth cozy close-up camera flight onto selected treehouse & character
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
    scene.fog = new THREE.FogExp2(0x130d19, 0.0052);

    const overview = computeGroveOverviewCamera(layout);
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 420);
    camera.position.copy(overview.pos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(overview.look);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.25;
    controls.minDistance = 5.5;
    controls.maxDistance = 165;
    controls.maxPolarAngle = Math.PI * 0.56;
    controlsRef.current = controls;

    const stopAnim = () => {
      cameraAnimRef.current.active = false;
    };
    controls.addEventListener("start", stopAnim);

    // Magical twilight grove lighting
    const hemiLight = new THREE.HemisphereLight(0xffe8bd, 0x261730, 1.2);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffd07a, 1.85);
    sunLight.position.set(24, 42, 30);
    scene.add(sunLight);

    const moonlightRim = new THREE.DirectionalLight(0x6dd4ad, 0.7);
    moonlightRim.position.set(-28, 22, -26);
    scene.add(moonlightRim);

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
    const teakMat = new THREE.MeshStandardMaterial({ color: 0x6b3e24, roughness: 0.78, metalness: 0.06 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3f2213, roughness: 0.82 });
    const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xf4e3c3, roughness: 0.72 });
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
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.55
    });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x9b7646, roughness: 0.92 });
    const fairyLightMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
    const crimsonLanternMat = new THREE.MeshBasicMaterial({ color: 0xe85a4f });
    const aerialRootMat = new THREE.MeshStandardMaterial({ color: 0x633f28, roughness: 0.9 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b2835, roughness: 0.82 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x24422a, roughness: 0.94 });

    disposableMats.push(
      barkMat,
      teakMat,
      darkWoodMat,
      sandstoneMat,
      goldMat,
      sapGlowMat,
      ropeMat,
      fairyLightMat,
      crimsonLanternMat,
      aerialRootMat,
      stoneMat,
      mossMat
    );

    const groundY = -6.8;
    const interactiveObjects: THREE.Object3D[] = [];
    const objectToTarget = new Map<
      THREE.Object3D,
      { kind: "member"; node: LayoutNode } | { kind: "subtree"; subTree: SubTree }
    >();
    const houseHandles: HouseAnimHandle[] = [];
    const canopyGroup = new THREE.Group();
    const aerialGroup = new THREE.Group();
    scene.add(canopyGroup, aerialGroup);

    const foliageSpecs: {
      pos: THREE.Vector3;
      scale: THREE.Vector3;
      rot: THREE.Euler;
      color: THREE.Color;
    }[] = [];
    const leafPalette = [
      new THREE.Color("#1A4D3E"),
      new THREE.Color("#256B44"),
      new THREE.Color("#3D7A48"),
      new THREE.Color("#568B4B"),
      new THREE.Color("#D4942A")
    ];

    const childCountMap = new Map<string, number>();
    for (const e of layout.localParentChildEdges) {
      childCountMap.set(e.fromId, (childCountMap.get(e.fromId) ?? 0) + 1);
    }

    // =========================================================================
    // 1. RENDER EVERY SUB-TREE AS ITS OWN COMPLETE LIVING 3D BANYAN TREE
    // =========================================================================
    const treeCenterList = Object.values(layout.treeCenters);

    for (const center of treeCenterList) {
      const { x: cx, z: cz, subTree, minGen } = center;
      const treeNodes = layout.nodes.filter((n) => n.subTreeId === subTree.id);
      const isMain = subTree.id === treeCenterList[0]?.subTree.id;
      const baseScale = isMain ? 1.0 : 0.78;
      const chabutraR = Math.min(11.6, Math.max(6.8, center.radius * 0.68));

      // Subtle warm glow illuminating each tree's village
      const treeGlow = new THREE.PointLight(0xf0b94b, isMain ? 24 : 18, 42);
      treeGlow.position.set(cx, 5.5, cz + 6);
      scene.add(treeGlow);

      // Octagonal carved sandstone chabutra terrace
      const baseOuterGeo = new THREE.CylinderGeometry(chabutraR, chabutraR + 1.1, 0.7, 8);
      const baseOuter = new THREE.Mesh(baseOuterGeo, stoneMat);
      baseOuter.position.set(cx, groundY - 0.58, cz);
      scene.add(baseOuter);

      const baseInnerGeo = new THREE.CylinderGeometry(chabutraR * 0.82, chabutraR * 0.88, 0.52, 16);
      const baseInner = new THREE.Mesh(baseInnerGeo, stoneMat);
      baseInner.position.set(cx, groundY - 0.14, cz);
      scene.add(baseInner);

      // Accent-colored heritage inlay rings on the terrace
      const accentRingMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(subTree.accentColor || "#D4942A"),
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide
      });
      disposableMats.push(accentRingMat);
      for (const ratio of [0.84, 0.62, 0.42]) {
        const rIn = chabutraR * ratio;
        const rGeo = new THREE.RingGeometry(rIn, rIn + 0.2, 64);
        const rMesh = new THREE.Mesh(rGeo, accentRingMat);
        rMesh.rotation.x = -Math.PI / 2;
        rMesh.position.set(cx, groundY + 0.16, cz);
        scene.add(rMesh);
        disposableGeos.push(rGeo);
      }

      // Mossy earth mound
      const moundR = Math.min(6.2, chabutraR * 0.56);
      const moundGeo = new THREE.SphereGeometry(moundR, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
      moundGeo.scale(1.12, 0.28, 1.05);
      const mound = new THREE.Mesh(moundGeo, mossMat);
      mound.position.set(cx, groundY + 0.08, cz);
      scene.add(mound);
      disposableGeos.push(baseOuterGeo, baseInnerGeo, moundGeo);

      // Sculpted tapering Banyan trunk
      const trunkTopY = -1.2;
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, groundY + 0.2, cz),
        new THREE.Vector3(cx + 0.3 * baseScale, groundY + 2.0, cz + 0.18),
        new THREE.Vector3(cx - 0.2 * baseScale, groundY + 4.0, cz - 0.16),
        new THREE.Vector3(cx, trunkTopY, cz)
      ]);
      const trunkGeo = createTaperedBranchGeometry(
        trunkCurve,
        20,
        1.55 * baseScale,
        0.82 * baseScale,
        12
      );
      scene.add(new THREE.Mesh(trunkGeo, barkMat));
      disposableGeos.push(trunkGeo);

      // Golden heartwood veins spiraling up each trunk
      for (let v = 0; v < 2; v++) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 12; i++) {
          const t = i / 12;
          const p = trunkCurve.getPointAt(t);
          const angle = t * Math.PI * 2.1 + v * Math.PI;
          const r = THREE.MathUtils.lerp(1.5 * baseScale, 0.84 * baseScale, t);
          pts.push(new THREE.Vector3(p.x + Math.cos(angle) * r, p.y, p.z + Math.sin(angle) * r));
        }
        const veinGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.042, 6, false);
        const veinMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(subTree.accentColor || "#F0B94B"),
          transparent: true,
          opacity: 0.55
        });
        scene.add(new THREE.Mesh(veinGeo, veinMat));
        disposableGeos.push(veinGeo);
        disposableMats.push(veinMat);
      }

      // Gnarled spreading roots
      const rootCount = isMain ? 10 : 8;
      for (let i = 0; i < rootCount; i++) {
        const angle = (i / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
        const reach = (4.5 + rand() * 2.8) * baseScale;
        const twist = (rand() - 0.5) * 0.55;
        const rootCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(cx + Math.cos(angle) * 0.55, groundY + 2.4, cz + Math.sin(angle) * 0.55),
          new THREE.Vector3(
            cx + Math.cos(angle + twist * 0.3) * (reach * 0.38),
            groundY + 1.1,
            cz + Math.sin(angle + twist * 0.3) * (reach * 0.38)
          ),
          new THREE.Vector3(
            cx + Math.cos(angle + twist * 0.7) * (reach * 0.72),
            groundY + 0.36,
            cz + Math.sin(angle + twist * 0.7) * (reach * 0.72)
          ),
          new THREE.Vector3(cx + Math.cos(angle + twist) * reach, groundY + 0.06, cz + Math.sin(angle + twist) * reach)
        ]);
        const rGeo = createTaperedBranchGeometry(rootCurve, 12, 0.44 * baseScale, 0.07, 7);
        scene.add(new THREE.Mesh(rGeo, barkMat));
        disposableGeos.push(rGeo);
      }

      // Primary boughs from trunk crown up to this tree's eldest generation
      for (const node of treeNodes) {
        if (node.member.generation === minGen) {
          const start = new THREE.Vector3(cx, trunkTopY - 0.35, cz);
          const end = new THREE.Vector3(node.x3d, node.y3d - 0.22, node.z3d);
          const mid = start.clone().lerp(end, 0.5);
          mid.y += 0.45;
          const bGeo = createTaperedBranchGeometry(
            new THREE.CatmullRomCurve3([start, mid, end]),
            12,
            0.52 * baseScale,
            0.3 * baseScale,
            8
          );
          scene.add(new THREE.Mesh(bGeo, barkMat));
          disposableGeos.push(bGeo);
        }
      }

      // Decorative twigs & foliage puffs for this Banyan tree
      const treeTips: THREE.Vector3[] = [];
      for (const node of treeNodes) {
        const isLeafNode = (childCountMap.get(node.member.id) ?? 0) === 0;
        const twigCount = isLeafNode ? 3 : 2;
        for (let t = 0; t < twigCount; t++) {
          const spreadAngle = (t - (twigCount - 1) / 2) * 1.05 + (rand() - 0.5) * 0.35;
          const len = isLeafNode ? 3.0 + rand() * 1.4 : 2.1 + rand() * 1.1;
          const start = new THREE.Vector3(node.x3d, node.y3d - 0.1, node.z3d - 0.75);
          const end = new THREE.Vector3(
            start.x + Math.sin(spreadAngle) * len + (node.x3d >= cx ? 0.45 : -0.45),
            start.y + 2.0 + rand() * 1.6,
            start.z - 1.7 - rand() * 1.6
          );
          const mid = start.clone().lerp(end, 0.55);
          mid.y += 0.42;
          const tGeo = createTaperedBranchGeometry(
            new THREE.CatmullRomCurve3([start, mid, end]),
            8,
            0.14,
            0.035,
            5
          );
          scene.add(new THREE.Mesh(tGeo, barkMat));
          disposableGeos.push(tGeo);
          treeTips.push(end);
        }

        // Aerial banyan roots (vad-vayi)
        if (node.member.generation >= 2 && node.member.generation <= 3) {
          for (let d = 0; d < 2; d++) {
            const ox = (d === 0 ? -1.1 : 1.1) + (rand() - 0.5) * 0.4;
            const oz = -0.7 - rand() * 0.6;
            const dropLen = 2.1 + rand() * 2.2;
            const start = new THREE.Vector3(node.x3d + ox, node.y3d - 0.3, node.z3d + oz);
            const mid = new THREE.Vector3(start.x + (rand() - 0.5) * 0.2, start.y - dropLen * 0.5, start.z);
            const end = new THREE.Vector3(start.x + (rand() - 0.5) * 0.3, start.y - dropLen, start.z);
            const aGeo = createTaperedBranchGeometry(
              new THREE.CatmullRomCurve3([start, mid, end]),
              7,
              0.042,
              0.012,
              5
            );
            aerialGroup.add(new THREE.Mesh(aGeo, aerialRootMat));
            disposableGeos.push(aGeo);
          }
        }
      }

      for (const tip of treeTips) {
        for (let p = 0; p < 5; p++) {
          const s = 0.85 + rand() * 1.05;
          const colorIdx = rand() > 0.86 ? 4 : Math.floor(rand() * 4);
          foliageSpecs.push({
            pos: new THREE.Vector3(
              tip.x + (rand() - 0.5) * 3.2,
              tip.y + (rand() - 0.25) * 2.0,
              tip.z - 0.55 - rand() * 2.2
            ),
            scale: new THREE.Vector3(s * 1.3, s * 0.85, s * 1.1),
            rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
            color: leafPalette[colorIdx]
          });
        }
      }

      // Overarching dome canopy for this tree (strictly behind its treehouses)
      const treeMaxY = treeNodes.length > 0 ? Math.max(...treeNodes.map((n) => n.y3d)) : 6;
      const crownSpan = Math.max(8, center.radius * 0.92);
      const domePuffs = isMain ? 90 : 52;
      for (let i = 0; i < domePuffs; i++) {
        const u = (rand() - 0.5) * 2;
        const x = cx + u * crownSpan;
        const archY = Math.cos(u * Math.PI * 0.48) * 3.2;
        const y = treeMaxY + 0.4 + archY + (rand() - 0.3) * 2.6;
        const z = cz - 3.6 - rand() * 4.5;
        const s = 1.2 + rand() * 1.35;
        const colorIdx = rand() > 0.84 ? 4 : Math.floor(rand() * 4);
        foliageSpecs.push({
          pos: new THREE.Vector3(x, y, z),
          scale: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.15),
          rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
          color: leafPalette[colorIdx]
        });
      }

      // Clickable Carved Courtyard Parivar Banner at the base of each Banyan tree
      const bannerTex = createSubTreeBannerTexture(
        subTree,
        treeNodes.length,
        focusedSubTreeId === subTree.id
      );
      disposableTextures.push(bannerTex);
      const bannerMat = new THREE.SpriteMaterial({
        map: bannerTex,
        transparent: true,
        depthWrite: false
      });
      const bannerSprite = new THREE.Sprite(bannerMat);
      bannerSprite.position.set(cx, groundY + 1.55, cz + chabutraR * 0.78);
      bannerSprite.scale.set(6.8, 6.8 * (176 / 640), 1);
      bannerSprite.renderOrder = 16;
      scene.add(bannerSprite);
      interactiveObjects.push(bannerSprite);
      objectToTarget.set(bannerSprite, { kind: "subtree", subTree });
      disposableMats.push(bannerMat);
    }

    // =========================================================================
    // 2. INTRA-TREE TAPERED LINEAGE BRANCHES & LOCAL SPOUSE ROPE BRIDGES
    // =========================================================================
    for (const edge of layout.localParentChildEdges) {
      const parent = layout.nodeMap[edge.fromId];
      const child = layout.nodeMap[edge.toId];
      if (!parent || !child) continue;

      const isKinshipEdge = highlightedIds.has(edge.fromId) && highlightedIds.has(edge.toId);
      const isSelectedLink = selectedMemberId === edge.fromId || selectedMemberId === edge.toId;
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

      const bGeo = createTaperedBranchGeometry(curve, 16, rStart, rEnd, 8);
      scene.add(new THREE.Mesh(bGeo, isKinshipEdge ? sapGlowMat : barkMat));
      disposableGeos.push(bGeo);

      if (lit) {
        const glowGeo = new THREE.TubeGeometry(curve, 20, isKinshipEdge ? rStart * 0.55 : 0.045, 6, false);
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

    // Helper to build wooden-plank & rope suspension bridges (both local spouse & grand cross-tree skybridges!)
    const plankGeo = new THREE.BoxGeometry(0.32, 0.06, 0.68);
    const skyPlankGeo = new THREE.BoxGeometry(0.45, 0.08, 0.92);
    const fairyGeo = new THREE.SphereGeometry(0.075, 8, 8);
    const skyLanternGeo = new THREE.OctahedronGeometry(0.16, 0);
    const lanternPostGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.95, 6);
    disposableGeos.push(plankGeo, skyPlankGeo, fairyGeo, skyLanternGeo, lanternPostGeo);

    // Local spouse rope bridges
    for (const edge of layout.localSpouseEdges) {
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

      for (const zOff of [-0.3, 0.3]) {
        const railCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(start.x, start.y + 0.46, start.z + zOff),
          new THREE.Vector3(mid.x, mid.y + 0.46 - sag * 1.1, mid.z + zOff),
          new THREE.Vector3(end.x, end.y + 0.46, end.z + zOff)
        );
        const railGeo = new THREE.TubeGeometry(railCurve, 14, 0.028, 6, false);
        scene.add(new THREE.Mesh(railGeo, ropeMat));
        disposableGeos.push(railGeo);

        if (zOff > 0) {
          for (let f = 1; f <= 5; f++) {
            const fp = railCurve.getPointAt(f / 6);
            const bulb = new THREE.Mesh(fairyGeo, fairyLightMat);
            bulb.position.set(fp.x, fp.y - 0.06, fp.z);
            scene.add(bulb);
          }
        }
      }
    }

    // =========================================================================
    // 3. GRAND GLOWING CROSS-TREE SKYBRIDGES & EARTHEN GROVE PATHWAYS
    // =========================================================================
    const linkedTreePairs = new Set<string>();

    for (const bridge of layout.crossTreeBridges) {
      const a = layout.nodeMap[bridge.fromId];
      const b = layout.nodeMap[bridge.toId];
      if (!a || !b) continue;

      const isPathBridge = highlightedIds.has(bridge.fromId) && highlightedIds.has(bridge.toId);
      const start = new THREE.Vector3(a.x3d, a.y3d + 0.08, a.z3d + 0.15);
      const end = new THREE.Vector3(b.x3d, b.y3d + 0.08, b.z3d + 0.15);
      const dist = start.distanceTo(end);
      const dir = end.clone().sub(start).normalize();
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

      const mid = start.clone().add(end).multiplyScalar(0.5);
      const sag = Math.min(2.6, dist * 0.11);
      const skyCurve = new THREE.QuadraticBezierCurve3(
        start,
        new THREE.Vector3(mid.x, mid.y - sag, mid.z),
        end
      );

      // Wooden skybridge planks spanning across the grove
      const plankCount = Math.max(14, Math.min(34, Math.floor(dist * 1.45)));
      const yaw = Math.atan2(dir.x, dir.z);
      for (let i = 1; i < plankCount; i++) {
        const t = i / plankCount;
        const pt = skyCurve.getPointAt(t);
        const tangent = skyCurve.getTangentAt(t);
        const plank = new THREE.Mesh(skyPlankGeo, isPathBridge ? sapGlowMat : teakMat);
        plank.position.copy(pt);
        plank.rotation.y = yaw + Math.PI / 2;
        plank.rotation.z = Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z)) * 0.6;
        scene.add(plank);
      }

      // Twin suspension handrail ropes + fairy-light bunting & crimson/gold lanterns!
      for (const side of [-0.46, 0.46]) {
        const offset = perp.clone().multiplyScalar(side);
        const railCurve = new THREE.QuadraticBezierCurve3(
          start.clone().add(offset).add(new THREE.Vector3(0, 0.72, 0)),
          new THREE.Vector3(mid.x + offset.x, mid.y + 0.72 - sag * 1.15, mid.z + offset.z),
          end.clone().add(offset).add(new THREE.Vector3(0, 0.72, 0))
        );
        const railGeo = new THREE.TubeGeometry(railCurve, 28, isPathBridge ? 0.065 : 0.042, 6, false);
        scene.add(new THREE.Mesh(railGeo, isPathBridge ? sapGlowMat : ropeMat));
        disposableGeos.push(railGeo);

        // Glowing golden fairy lights & crimson lanterns along the skybridge
        const bulbCount = Math.max(7, Math.min(16, Math.floor(dist * 0.55)));
        for (let f = 1; f < bulbCount; f++) {
          const fp = railCurve.getPointAt(f / bulbCount);
          const isCrimson = f % 3 === 0 && !isPathBridge;
          const bulb = new THREE.Mesh(
            isCrimson ? skyLanternGeo : fairyGeo,
            isCrimson ? crimsonLanternMat : fairyLightMat
          );
          bulb.position.set(fp.x, fp.y - 0.12, fp.z);
          scene.add(bulb);
        }

        // Entrance lantern posts at both ends of the skybridge
        for (const anchor of [start, end]) {
          const post = new THREE.Mesh(lanternPostGeo, darkWoodMat);
          post.position.set(anchor.x + offset.x, anchor.y + 0.45, anchor.z + offset.z);
          const topLamp = new THREE.Mesh(skyLanternGeo, fairyLightMat);
          topLamp.position.set(anchor.x + offset.x, anchor.y + 0.98, anchor.z + offset.z);
          scene.add(post, topLamp);
        }
      }

      // Glowing earthen stone/root pathway connecting the two trees' chabutra bases
      const pairKey = [bridge.fromSubTreeId, bridge.toSubTreeId].sort().join("--");
      if (!linkedTreePairs.has(pairKey)) {
        linkedTreePairs.add(pairKey);
        const cA = layout.treeCenters[bridge.fromSubTreeId];
        const cB = layout.treeCenters[bridge.toSubTreeId];
        if (cA && cB) {
          const gStart = new THREE.Vector3(cA.x, groundY + 0.14, cA.z);
          const gEnd = new THREE.Vector3(cB.x, groundY + 0.14, cB.z);
          const gMid = gStart.clone().add(gEnd).multiplyScalar(0.5);
          gMid.z += 3.2;
          const pathCurve = new THREE.QuadraticBezierCurve3(gStart, gMid, gEnd);
          const pathGeo = new THREE.TubeGeometry(pathCurve, 24, 0.36, 6, false);
          const pathMat = new THREE.MeshStandardMaterial({
            color: 0x6b4730,
            emissive: 0xd4942a,
            emissiveIntensity: 0.32,
            roughness: 0.85
          });
          scene.add(new THREE.Mesh(pathGeo, pathMat));
          disposableGeos.push(pathGeo);
          disposableMats.push(pathMat);
        }
      }
    }

    // =========================================================================
    // 4. HANDCRAFTED 3D GUJARATI TREEHOUSES + CUTE PORCH CHARACTERS + NAMEPLATES
    // =========================================================================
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

    const registerMemberInteractive = (obj: THREE.Object3D, node: LayoutNode) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Sprite) {
          interactiveObjects.push(child);
          objectToTarget.set(child, { kind: "member", node });
        }
      });
    };

    for (const node of layout.nodes) {
      const m = node.member;
      const isSelected = m.id === selectedMemberId;
      const isClaimed = m.id === claimedMemberId;
      const isHighlighted = highlightedIds.has(m.id);
      const isDimmed = matchingIds !== null && !matchingIds.has(m.id);
      const treeCenter = layout.treeCenters[node.subTreeId];

      const houseGroup = new THREE.Group();
      houseGroup.position.set(node.x3d, node.y3d, node.z3d);
      const localX = node.x3d - (treeCenter?.x ?? 0);
      houseGroup.rotation.y = THREE.MathUtils.clamp(-localX * 0.025, -0.32, 0.32);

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

      // Blend sub-tree accent personality with generation roof color
      const baseRoofHex =
        m.generation === 1 && treeCenter?.subTree.accentColor
          ? treeCenter.subTree.accentColor
          : ROOF_COLORS_BY_GEN[Math.min(Math.max(0, m.generation - 1), ROOF_COLORS_BY_GEN.length - 1)];
      const roofMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(baseRoofHex),
        roughness: 0.58,
        metalness: 0.12,
        transparent: isDimmed,
        opacity: isDimmed ? 0.45 : 1
      });
      disposableMats.push(winMat, lanternMat, roofMat);

      const deck = new THREE.Mesh(deckGeo, teakMat);
      deck.position.set(0, 0, 0.15);
      const deckTrim = new THREE.Mesh(deckTrimGeo, isSelected ? sapGlowMat : goldMat);
      deckTrim.position.set(0, -0.09, 0.15);
      houseGroup.add(deck, deckTrim);

      for (const [px, pz] of [
        [-1.0, -0.82],
        [1.0, -0.82],
        [-1.0, 1.12],
        [1.0, 1.12]
      ] as [number, number][]) {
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

      const cabinZ = -0.18;
      const cabin = new THREE.Mesh(cabinGeo, sandstoneMat);
      cabin.position.set(0, 0.63, cabinZ);
      houseGroup.add(cabin);

      const doorFrame = new THREE.Mesh(doorFrameGeo, darkWoodMat);
      doorFrame.position.set(0, 0.43, cabinZ + 0.61);
      const doorArch = new THREE.Mesh(doorArchGeo, darkWoodMat);
      doorArch.rotation.x = Math.PI / 2;
      doorArch.position.set(0, 0.77, cabinZ + 0.61);
      const doorGlow = new THREE.Mesh(winPaneGeo, winMat);
      doorGlow.scale.set(1.15, 1.8, 0.75);
      doorGlow.position.set(0, 0.45, cabinZ + 0.62);
      houseGroup.add(doorFrame, doorArch, doorGlow);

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

      for (const lx of [-0.88, 0.88]) {
        const cord = new THREE.Mesh(lanternCordGeo, darkWoodMat);
        cord.position.set(lx, -0.25, 1.02);
        const bulb = new THREE.Mesh(lanternBodyGeo, lanternMat);
        bulb.position.set(lx, -0.44, 1.02);
        houseGroup.add(cord, bulb);
      }

      const { group: charGroup, rightArm } = buildCuteCharacter(m, disposableGeos, disposableMats);
      const baseCharY = 0.09;
      charGroup.position.set(0, baseCharY, 0.82);
      houseGroup.add(charGroup);

      scene.add(houseGroup);
      registerMemberInteractive(houseGroup, node);

      houseHandles.push({
        memberId: m.id,
        windowMats: [winMat],
        lanternMats: [lanternMat],
        characterGroup: charGroup,
        rightArm,
        baseCharY,
        phase: rand() * Math.PI * 2
      });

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
      objectToTarget.set(plateSprite, { kind: "member", node });
      disposableMats.push(plateMat);
    }

    // =========================================================================
    // 5. INSTANCED CANOPY FOLIAGE ACROSS THE WHOLE GROVE + GOLDEN FIREFLIES
    // =========================================================================
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
      flatShading: true,
      transparent: true,
      opacity: 0.92
    });
    const instancedFoliage = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, foliageSpecs.length));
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

    // Floating golden fireflies spanning the whole grove
    const groveSpanX = Math.max(
      36,
      ...treeCenterList.map((c) => Math.abs(c.x) + c.radius + 10)
    );
    const fireflyCount = 260;
    const ffPositions = new Float32Array(fireflyCount * 3);
    for (let i = 0; i < fireflyCount; i++) {
      ffPositions[i * 3] = (rand() - 0.5) * groveSpanX * 2.2;
      ffPositions[i * 3 + 1] = groundY + 1 + rand() * 30;
      ffPositions[i * 3 + 2] = (rand() - 0.5) * 48;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPositions, 3));
    const ffMat = new THREE.PointsMaterial({
      color: 0xffd166,
      size: 0.22,
      transparent: true,
      opacity: 0.72
    });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    scene.add(fireflies);
    disposableGeos.push(ffGeo);
    disposableMats.push(ffMat);

    // =========================================================================
    // 6. RAYCASTING (TREEHOUSES, CHARACTERS, NAMEPLATES & COURTYARD BANNERS)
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
        const target = objectToTarget.get(hits[0].object);
        renderer.domElement.style.cursor = "pointer";
        if (target?.kind === "member") {
          hoveredMemberIdRef.current = target.node.member.id;
          setHoveredLabel({
            title: `${target.node.member.fullName}'s Treehouse`,
            subtitle: target.node.member.birthPlace,
            hint: "Click to visit"
          });
        } else if (target?.kind === "subtree") {
          hoveredMemberIdRef.current = null;
          setHoveredLabel({
            title: target.subTree.name,
            subtitle: target.subTree.ancestralGam,
            hint: "Click to focus Banyan tree"
          });
        }
      } else {
        renderer.domElement.style.cursor = "grab";
        hoveredMemberIdRef.current = null;
        setHoveredLabel(null);
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveObjects, false);
      if (hits.length > 0) {
        const target = objectToTarget.get(hits[0].object);
        if (target?.kind === "member") {
          onSelectRef.current(target.node.member.id);
        } else if (target?.kind === "subtree") {
          onFocusSubTreeRef.current(target.subTree.id);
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

    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      canopyGroup.rotation.z = Math.sin(elapsed * 0.48) * 0.008;
      canopyGroup.position.y = Math.sin(elapsed * 0.78) * 0.07;
      aerialGroup.rotation.z = Math.sin(elapsed * 0.62) * 0.012;

      fireflies.rotation.y = elapsed * 0.022;
      fireflies.position.y = Math.sin(elapsed * 0.55) * 0.25;

      const hovId = hoveredMemberIdRef.current;
      const selId = selectedIdRef.current;
      for (const h of houseHandles) {
        const active = h.memberId === hovId || h.memberId === selId;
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
        if (camera.position.distanceTo(cameraAnimRef.current.targetPos) < 0.12) {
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
  }, [layout, selectedMemberId, focusedSubTreeId, claimedMemberId, highlightedIds, matchingIds]);

  const resetCamera = () => {
    const overview = computeGroveOverviewCamera(layout);
    onFocusSubTree("all");
    cameraAnimRef.current = {
      targetPos: overview.pos,
      targetLook: overview.look,
      active: true
    };
  };

  const nudgeZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dir = cam.position.clone().sub(ctrl.target);
    dir.multiplyScalar(factor);
    const len = THREE.MathUtils.clamp(dir.length(), 6, 155);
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
            Family Tree — Samaj renders an interactive 3D Banyan Grove using WebGL. Please enable
            hardware acceleration or open Samaj in a WebGL-capable browser.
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
          Whole Grove
        </button>
      </div>

      {/* Hover Tooltip */}
      {hoveredLabel && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#170F1E]/92 border border-[#D4942A]/60 px-4 py-1.5 text-xs text-[#FAF3E6] shadow-xl flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#F0B94B]" />
          <span className="font-heritage font-semibold">{hoveredLabel.title}</span>
          {hoveredLabel.subtitle && (
            <span className="text-[#E6C687]/80">· {hoveredLabel.subtitle}</span>
          )}
          <span className="text-[10px] uppercase tracking-wider text-[#F0B94B]">
            {hoveredLabel.hint}
          </span>
        </div>
      )}

      {/* Legend */}
      <div className="hidden sm:flex absolute bottom-5 right-5 z-10 rounded-xl bg-[#170F1E]/85 border border-[#D4942A]/30 backdrop-blur-md px-3.5 py-2 text-[11px] text-[#E6C687]/85 items-center gap-4">
        <span className="font-heritage text-[#F0B94B]">Vat-Van · Sacred Banyan Grove</span>
        <span className="opacity-75">Click any treehouse or courtyard banner · Drag to orbit</span>
      </div>
    </div>
  );
}
