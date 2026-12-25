import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Compass, RotateCcw, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { extractBirthYear, getInitials } from "../../shared/genealogy.js";
import type { ComputedTreeLayout, LayoutNode, MemberNode } from "../../shared/types.js";

interface TreeView3DProps {
  layout: ComputedTreeLayout;
  selectedMemberId: string | null;
  claimedMemberId?: string;
  highlightedIds: Set<string>;
  matchingIds: Set<string> | null;
  onSelectMember: (memberId: string) => void;
  onSwitchTo2D: () => void;
}

/** Deterministic PRNG so roots, twigs, and canopy foliage never flicker on re-render */
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Procedural warm teak / sacred Banyan bark texture */
function createBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, "#3A2114");
  grad.addColorStop(0.35, "#53311E");
  grad.addColorStop(0.65, "#422516");
  grad.addColorStop(1, "#3A2114");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const rand = createSeededRandom(1947);
  // Vertical organic bark ridges & fissures
  for (let i = 0; i < 160; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const h = 40 + rand() * 140;
    const w = 1.5 + rand() * 4;
    ctx.fillStyle = rand() > 0.45 ? "rgba(24, 12, 6, 0.45)" : "rgba(128, 82, 46, 0.25)";
    ctx.beginPath();
    ctx.ellipse(x, y, w, h * 0.5, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle warm amber & moss flecks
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

/** Builds a smooth, genuinely tapered 3D wooden tube along any 3D curve */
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
    // Smooth botanical taper with subtle organic swelling near base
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

/** High-DPI luminous parchment lantern / leaf medallion card for each family member */
function createLanternMedallionTexture(
  member: MemberNode,
  opts: { selected: boolean; claimed: boolean; highlighted: boolean; dimmed: boolean }
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 272;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (opts.dimmed) {
    ctx.globalAlpha = 0.28;
  }

  // Soft golden lantern halo behind card
  if (opts.selected || opts.highlighted) {
    const halo = ctx.createRadialGradient(256, 146, 40, 256, 146, 250);
    halo.addColorStop(0, opts.highlighted ? "rgba(240, 185, 75, 0.5)" : "rgba(240, 185, 75, 0.42)");
    halo.addColorStop(1, "rgba(240, 185, 75, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 512, 272);
  }

  // Decorative top golden leaf/lantern crown hook
  ctx.beginPath();
  ctx.moveTo(256, 4);
  ctx.quadraticCurveTo(280, 18, 256, 30);
  ctx.quadraticCurveTo(232, 18, 256, 4);
  ctx.fillStyle = "#F0B94B";
  ctx.fill();
  ctx.strokeStyle = "#9E2A2B";
  ctx.lineWidth = 2;
  ctx.stroke();

  const padX = 16;
  const topY = 26;
  const w = canvas.width - padX * 2;
  const h = canvas.height - topY - 14;
  const r = 26;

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

  // Warm illuminated parchment gradient
  const grad = ctx.createLinearGradient(0, topY, canvas.width, topY + h);
  if (opts.selected) {
    grad.addColorStop(0, "#FFFDF5");
    grad.addColorStop(1, "#F7E2B6");
  } else {
    grad.addColorStop(0, "#FDF7EA");
    grad.addColorStop(1, "#EEDBB7");
  }
  drawRounded(padX, topY, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();

  // Outer antique gold / crimson / teal border
  ctx.lineWidth = opts.selected ? 8 : opts.highlighted ? 7 : 4.5;
  ctx.strokeStyle = opts.selected
    ? "#F0B94B"
    : opts.highlighted
      ? "#C53B3C"
      : opts.claimed
        ? "#1F6E6C"
        : "#C88923";
  ctx.stroke();

  // Fine inner haveli border
  drawRounded(padX + 10, topY + 10, w - 20, h - 20, r - 6);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(180, 120, 32, 0.45)";
  ctx.stroke();

  // Decorative peepal-leaf corner accents
  ctx.fillStyle = "rgba(38, 104, 68, 0.65)";
  ctx.beginPath();
  ctx.arc(padX + 26, topY + 26, 4.5, 0, Math.PI * 2);
  ctx.arc(canvas.width - padX - 26, topY + 26, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Avatar medallion circle
  const cx = 88;
  const cy = topY + h / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fillStyle = member.avatarColor || "#9E2A2B";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#D4942A";
  ctx.stroke();

  ctx.fillStyle = "#FAF3E6";
  ctx.font = "700 32px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(getInitials(member.fullName), cx, cy + 2);

  // Generation pill (top-right)
  ctx.fillStyle = "rgba(38, 104, 68, 0.14)";
  drawRounded(canvas.width - 138, topY + 22, 96, 28, 14);
  ctx.fill();
  ctx.fillStyle = "#1E563B";
  ctx.font = "700 15px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`GEN ${member.generation}`, canvas.width - 90, topY + 37);

  // Member text block
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const tx = 154;

  ctx.fillStyle = "#2E1A0E";
  ctx.font = "700 29px Georgia, serif";
  const displayName =
    member.fullName.length > 20 ? member.fullName.slice(0, 19) + "…" : member.fullName;
  ctx.fillText(displayName, tx, topY + 96);

  if (member.gujaratiName || member.nickname) {
    ctx.fillStyle = "#9E2A2B";
    ctx.font = "600 20px serif";
    const sub = member.gujaratiName || `"${member.nickname}"`;
    ctx.fillText(sub.slice(0, 24), tx, topY + 128);
  }

  const birthYear = extractBirthYear(member.birthDate);
  const life = birthYear
    ? member.deathYear
      ? `${birthYear}–${member.deathYear}`
      : `b. ${birthYear}`
    : "";
  const gam = member.birthPlace || member.currentCity || "";
  const metaLine = [life, gam].filter(Boolean).join(" · ");

  ctx.fillStyle = "#5E3F27";
  ctx.font = "500 18.5px sans-serif";
  ctx.fillText(metaLine.length > 30 ? metaLine.slice(0, 29) + "…" : metaLine, tx, topY + 168);

  if (opts.claimed) {
    ctx.fillStyle = "#1F6E6C";
    drawRounded(tx, topY + 182, 128, 26, 13);
    ctx.fill();
    ctx.fillStyle = "#FAF3E6";
    ctx.font = "700 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("YOUR PROFILE", tx + 64, topY + 200);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function TreeView3D({
  layout,
  selectedMemberId,
  claimedMemberId,
  highlightedIds,
  matchingIds,
  onSelectMember,
  onSwitchTo2D
}: TreeView3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoveredMember, setHoveredMember] = useState<MemberNode | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const cameraAnimRef = useRef<{
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    active: boolean;
  }>({
    targetPos: new THREE.Vector3(0, 5.2, 28),
    targetLook: new THREE.Vector3(0, 3.2, 0),
    active: false
  });
  const onSelectRef = useRef(onSelectMember);
  onSelectRef.current = onSelectMember;

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Smooth camera focus onto selected branch
  useEffect(() => {
    if (!selectedMemberId) return;
    const node = layout.nodeMap[selectedMemberId];
    if (!node) return;
    cameraAnimRef.current = {
      targetLook: new THREE.Vector3(node.x3d, node.y3d, node.z3d),
      targetPos: new THREE.Vector3(node.x3d + 1.4, node.y3d + 1.4, node.z3d + 11.2),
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
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x130d18, 0.0115);

    const maxY3d = layout.nodes.length > 0 ? Math.max(...layout.nodes.map((n) => n.y3d)) : 8;
    const centerTreeY = (maxY3d - 4.5) * 0.45 + 1.8;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 240);
    camera.position.set(0, centerTreeY + 2.4, 29);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, centerTreeY, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.35;
    controls.minDistance = 7;
    controls.maxDistance = 62;
    controls.maxPolarAngle = Math.PI * 0.56;
    controlsRef.current = controls;

    const stopAnim = () => {
      cameraAnimRef.current.active = false;
    };
    controls.addEventListener("start", stopAnim);

    // Warm golden sunlit canopy + haveli dusk lighting
    const hemiLight = new THREE.HemisphereLight(0xffe9be, 0x26182c, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffd27d, 1.9);
    sunLight.position.set(14, 26, 18);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x6bd4a5, 0.65);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    const heartwoodLight = new THREE.PointLight(0xf0b94b, 22, 34);
    heartwoodLight.position.set(0, 1.5, 4);
    scene.add(heartwoodLight);

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];
    const rand = createSeededRandom(2026);

    // Shared organic Banyan bark material
    const barkTexture = createBarkTexture();
    disposableTextures.push(barkTexture);
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTexture,
      color: 0x8b5a3c,
      roughness: 0.88,
      metalness: 0.06
    });
    disposableMaterials.push(barkMat);

    // Glowing golden sap material for active kinship path
    const sapMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf0b94b,
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.6
    });
    disposableMaterials.push(sapMat);

    // =========================================================================
    // 1. CARVED HERITAGE COURTYARD BASE (CHABUTRA) & MOSSY EARTH MOUND
    // =========================================================================
    const groundY = -6.4;

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x3b2835,
      roughness: 0.82,
      metalness: 0.12
    });
    const goldInlayMat = new THREE.MeshBasicMaterial({
      color: 0xd4942a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x24422a,
      roughness: 0.94,
      metalness: 0.02
    });
    disposableMaterials.push(stoneMat, goldInlayMat, mossMat);

    // Octagonal stepped sandstone chabutra
    const baseOuterGeo = new THREE.CylinderGeometry(10.8, 11.8, 0.65, 8);
    const baseOuter = new THREE.Mesh(baseOuterGeo, stoneMat);
    baseOuter.position.y = groundY - 0.55;
    scene.add(baseOuter);

    const baseInnerGeo = new THREE.CylinderGeometry(8.8, 9.5, 0.5, 16);
    const baseInner = new THREE.Mesh(baseInnerGeo, stoneMat);
    baseInner.position.y = groundY - 0.12;
    scene.add(baseInner);

    // Concentric golden lotus/mandala rings on the courtyard
    for (const [rIn, rOut] of [
      [8.95, 9.15],
      [6.8, 6.94],
      [4.5, 4.62]
    ]) {
      const rGeo = new THREE.RingGeometry(rIn, rOut, 64);
      const rMesh = new THREE.Mesh(rGeo, goldInlayMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = groundY + 0.16;
      scene.add(rMesh);
      disposableGeometries.push(rGeo);
    }

    // Soft mossy earth mound cradling the roots
    const moundGeo = new THREE.SphereGeometry(5.6, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    moundGeo.scale(1.15, 0.28, 1.05);
    const mound = new THREE.Mesh(moundGeo, mossMat);
    mound.position.y = groundY + 0.08;
    scene.add(mound);
    disposableGeometries.push(baseOuterGeo, baseInnerGeo, moundGeo);

    // =========================================================================
    // 2. GNARLED SPREADING 3D ROOTS + SCULPTED TAPERING TRUNK
    // =========================================================================
    const trunkTopY = -1.6;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, groundY + 0.2, 0),
      new THREE.Vector3(0.28, groundY + 1.8, 0.18),
      new THREE.Vector3(-0.2, groundY + 3.4, -0.15),
      new THREE.Vector3(0, trunkTopY, 0)
    ]);
    const trunkGeo = createTaperedBranchGeometry(trunkCurve, 22, 1.48, 0.76, 14);
    scene.add(new THREE.Mesh(trunkGeo, barkMat));
    disposableGeometries.push(trunkGeo);

    // Subtle glowing golden heartwood veins spiraling up the trunk
    for (let v = 0; v < 2; v++) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const p = trunkCurve.getPointAt(t);
        const angle = t * Math.PI * 2.2 + v * Math.PI;
        const r = THREE.MathUtils.lerp(1.42, 0.78, t);
        pts.push(new THREE.Vector3(p.x + Math.cos(angle) * r, p.y, p.z + Math.sin(angle) * r));
      }
      const veinCurve = new THREE.CatmullRomCurve3(pts);
      const veinGeo = new THREE.TubeGeometry(veinCurve, 28, 0.042, 6, false);
      const veinMat = new THREE.MeshBasicMaterial({
        color: 0xf0b94b,
        transparent: true,
        opacity: 0.55
      });
      scene.add(new THREE.Mesh(veinGeo, veinMat));
      disposableGeometries.push(veinGeo);
      disposableMaterials.push(veinMat);
    }

    // 10 organic gnarled roots anchoring into the mossy mound & chabutra
    const rootCount = 10;
    for (let i = 0; i < rootCount; i++) {
      const angle = (i / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const reach = 4.6 + rand() * 3.1;
      const twist = (rand() - 0.5) * 0.55;
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(angle) * 0.55, groundY + 2.35, Math.sin(angle) * 0.55),
        new THREE.Vector3(Math.cos(angle + twist * 0.3) * (reach * 0.38), groundY + 1.05, Math.sin(angle + twist * 0.3) * (reach * 0.38)),
        new THREE.Vector3(Math.cos(angle + twist * 0.7) * (reach * 0.72), groundY + 0.35, Math.sin(angle + twist * 0.7) * (reach * 0.72)),
        new THREE.Vector3(Math.cos(angle + twist) * reach, groundY + 0.06, Math.sin(angle + twist) * reach)
      ]);
      const rGeo = createTaperedBranchGeometry(rootCurve, 14, 0.44 + rand() * 0.14, 0.07, 8);
      scene.add(new THREE.Mesh(rGeo, barkMat));
      disposableGeometries.push(rGeo);
    }

    // =========================================================================
    // 3. PRIMARY BOUGHS (TRUNK -> GEN 1) & TAPERED LINEAGE BRANCHES
    // =========================================================================
    const minGen = layout.generations[0] ?? 1;
    const childCountMap = new Map<string, number>();
    for (const e of layout.parentChildEdges) {
      childCountMap.set(e.fromId, (childCountMap.get(e.fromId) ?? 0) + 1);
    }

    // Connect trunk crown to Gen 1 founders (and any unlinked rootless Gen 1 nodes)
    for (const node of layout.nodes) {
      if (node.member.generation === minGen) {
        const start = new THREE.Vector3(0, trunkTopY - 0.35, 0);
        const end = new THREE.Vector3(node.x3d, node.y3d - 0.35, node.z3d - 0.25);
        const mid = start.clone().lerp(end, 0.5);
        mid.y += 0.35;
        const boughCurve = new THREE.CatmullRomCurve3([start, mid, end]);
        const bGeo = createTaperedBranchGeometry(boughCurve, 14, 0.52, 0.28, 10);
        scene.add(new THREE.Mesh(bGeo, barkMat));
        disposableGeometries.push(bGeo);
      }
    }

    // Tapered organic curved branches from every parent up to their children
    const branchTips: THREE.Vector3[] = [];

    for (const edge of layout.parentChildEdges) {
      const parent = layout.nodeMap[edge.fromId];
      const child = layout.nodeMap[edge.toId];
      if (!parent || !child) continue;

      const isPathEdge = highlightedIds.has(edge.fromId) && highlightedIds.has(edge.toId);
      const start = new THREE.Vector3(parent.x3d, parent.y3d - 0.1, parent.z3d - 0.32);
      const end = new THREE.Vector3(child.x3d, child.y3d - 0.2, child.z3d - 0.32);

      // Organic sweeping bow upward and slightly back so branches cradle behind cards
      const ctrl1 = new THREE.Vector3(
        THREE.MathUtils.lerp(start.x, end.x, 0.28),
        THREE.MathUtils.lerp(start.y, end.y, 0.45),
        THREE.MathUtils.lerp(start.z, end.z, 0.35) - 0.55
      );
      const ctrl2 = new THREE.Vector3(
        THREE.MathUtils.lerp(start.x, end.x, 0.72),
        THREE.MathUtils.lerp(start.y, end.y, 0.78),
        THREE.MathUtils.lerp(start.z, end.z, 0.75) - 0.35
      );

      const curve = new THREE.CatmullRomCurve3([start, ctrl1, ctrl2, end]);
      const genScale = Math.max(0.55, 1 - (parent.member.generation - 1) * 0.18);
      const rStart = 0.28 * genScale;
      const rEnd = 0.14 * genScale;

      const bGeo = createTaperedBranchGeometry(curve, 18, rStart, rEnd, 8);
      scene.add(new THREE.Mesh(bGeo, isPathEdge ? sapMat : barkMat));
      disposableGeometries.push(bGeo);

      if (isPathEdge) {
        const glowGeo = new THREE.TubeGeometry(curve, 22, rStart * 0.55, 8, false);
        const glowMat = new THREE.MeshBasicMaterial({
          color: 0xffdf7a,
          transparent: true,
          opacity: 0.75
        });
        scene.add(new THREE.Mesh(glowGeo, glowMat));
        disposableGeometries.push(glowGeo);
        disposableMaterials.push(glowMat);
      }
    }

    // Decorative organic twigs & upper canopy shoots branching out behind & above nodes
    for (const node of layout.nodes) {
      const gen = node.member.generation;
      const isUpper = gen >= minGen + 1;
      const isLeafNode = (childCountMap.get(node.member.id) ?? 0) === 0;
      const twigCount = isLeafNode ? 3 : isUpper ? 2 : 1;

      for (let t = 0; t < twigCount; t++) {
        const spreadAngle = (t - (twigCount - 1) / 2) * 0.95 + (rand() - 0.5) * 0.35;
        const len = isLeafNode ? 2.5 + rand() * 1.4 : 1.9 + rand() * 1.1;
        const start = new THREE.Vector3(node.x3d, node.y3d, node.z3d - 0.35);
        const dirX = Math.sin(spreadAngle) * len + (node.x3d >= 0 ? 0.35 : -0.35);
        const dirY = 1.45 + rand() * 1.35;
        const dirZ = -1.1 - rand() * 1.5; // Always angle twigs behind cards!
        const end = new THREE.Vector3(start.x + dirX, start.y + dirY, start.z + dirZ);
        const mid = start.clone().lerp(end, 0.55);
        mid.y += 0.4;

        const twigCurve = new THREE.CatmullRomCurve3([start, mid, end]);
        const tGeo = createTaperedBranchGeometry(twigCurve, 10, 0.14, 0.035, 6);
        scene.add(new THREE.Mesh(tGeo, barkMat));
        disposableGeometries.push(tGeo);
        branchTips.push(end);
      }
    }

    // =========================================================================
    // 4. SPOUSE CRIMSON & GOLD MARRIAGE VINE + BLOSSOM BRIDGE
    // =========================================================================
    const vineMat = new THREE.MeshStandardMaterial({
      color: 0xc53b3c,
      emissive: 0x8e1f20,
      emissiveIntensity: 0.65,
      roughness: 0.35
    });
    const goldKnotMat = new THREE.MeshStandardMaterial({
      color: 0xf5ce75,
      emissive: 0xd4942a,
      emissiveIntensity: 0.75,
      metalness: 0.75,
      roughness: 0.2
    });
    disposableMaterials.push(vineMat, goldKnotMat);

    for (const edge of layout.spouseEdges) {
      const a = layout.nodeMap[edge.fromId];
      const b = layout.nodeMap[edge.toId];
      if (!a || !b) continue;

      const start = new THREE.Vector3(a.x3d, a.y3d - 0.15, a.z3d - 0.25);
      const end = new THREE.Vector3(b.x3d, b.y3d - 0.15, b.z3d - 0.25);
      const mid = start.clone().add(end).multiplyScalar(0.5);

      const vineCurve = new THREE.QuadraticBezierCurve3(
        start,
        new THREE.Vector3(mid.x, mid.y + 0.35, mid.z - 0.1),
        end
      );
      const vineGeo = new THREE.TubeGeometry(vineCurve, 16, 0.065, 8, false);
      scene.add(new THREE.Mesh(vineGeo, vineMat));
      disposableGeometries.push(vineGeo);

      const knotGeo = new THREE.OctahedronGeometry(0.22, 0);
      const knot = new THREE.Mesh(knotGeo, goldKnotMat);
      knot.position.set(mid.x, mid.y + 0.18, mid.z - 0.08);
      scene.add(knot);
      disposableGeometries.push(knotGeo);
    }

    // =========================================================================
    // 5. LUSH LAYERED CANOPY FOLIAGE (INSTANCEDMESH — NEVER OBSCURES CARDS!)
    // =========================================================================
    const canopyGroup = new THREE.Group();
    scene.add(canopyGroup);

    const leafPalette = [
      new THREE.Color("#1A4D3E"), // Deep sacred peepal emerald
      new THREE.Color("#256B44"), // Rich banyan leaf green
      new THREE.Color("#3D7A48"), // Warm olive-jade
      new THREE.Color("#568B4B"), // Sunlit canopy green
      new THREE.Color("#D4942A")  // Marigold-gold blossom & sun-tipped leaves
    ];

    const foliageSpecs: { pos: THREE.Vector3; scale: THREE.Vector3; rot: THREE.Euler; color: THREE.Color }[] = [];

    // Cluster lush foliage puffs around every decorative branch tip (safely behind & above cards)
    for (const tip of branchTips) {
      const puffs = 6;
      for (let p = 0; p < puffs; p++) {
        const ox = (rand() - 0.5) * 3.0;
        const oy = (rand() - 0.3) * 1.9;
        const oz = -0.35 - rand() * 2.2;
        const s = 0.75 + rand() * 0.95;
        const colorIdx = rand() > 0.87 ? 4 : Math.floor(rand() * 4);
        foliageSpecs.push({
          pos: new THREE.Vector3(tip.x + ox, tip.y + oy, tip.z + oz),
          scale: new THREE.Vector3(s * 1.25, s * 0.82, s * 1.1),
          rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
          color: leafPalette[colorIdx]
        });
      }
    }

    // Grand overarching Banyan dome canopy behind the upper half of the tree
    const crownSpanX = Math.max(10, ...layout.nodes.map((n) => Math.abs(n.x3d) + 3.8));
    const crownTopY = maxY3d + 3.4;
    for (let i = 0; i < 110; i++) {
      const u = (rand() - 0.5) * 2; // -1 to 1
      const x = u * crownSpanX * 1.05;
      const archY = Math.cos(u * Math.PI * 0.48) * 3.2;
      const y = maxY3d - 1.2 + archY + (rand() - 0.3) * 2.6;
      const z = -2.8 - rand() * 4.2; // Strictly behind all cards!
      const s = 1.15 + rand() * 1.35;
      const colorIdx = rand() > 0.85 ? 4 : Math.floor(rand() * 4);
      foliageSpecs.push({
        pos: new THREE.Vector3(x, Math.min(y, crownTopY + 1.5), z),
        scale: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.1),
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
    disposableGeometries.push(leafGeo);
    disposableMaterials.push(leafMat);

    // =========================================================================
    // 6. FLOATING GOLDEN FIREFLIES & MARIGOLD PETALS
    // =========================================================================
    const fireflyCount = 190;
    const ffPositions = new Float32Array(fireflyCount * 3);
    for (let i = 0; i < fireflyCount; i++) {
      ffPositions[i * 3] = (rand() - 0.5) * (crownSpanX * 2.4);
      ffPositions[i * 3 + 1] = groundY + 1 + rand() * (crownTopY - groundY + 3);
      ffPositions[i * 3 + 2] = (rand() - 0.5) * 24;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPositions, 3));
    const ffMat = new THREE.PointsMaterial({
      color: 0xffd166,
      size: 0.18,
      transparent: true,
      opacity: 0.72
    });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    scene.add(fireflies);
    disposableGeometries.push(ffGeo);
    disposableMaterials.push(ffMat);

    // =========================================================================
    // 7. LUMINOUS HANGING PARCHMENT LANTERN MEDALLIONS (ALWAYS CRISP & READABLE)
    // =========================================================================
    const interactiveSprites: THREE.Sprite[] = [];
    const spriteToNode = new Map<THREE.Object3D, LayoutNode>();

    for (const node of layout.nodes) {
      const m = node.member;
      const selected = m.id === selectedMemberId;
      const claimed = m.id === claimedMemberId;
      const highlighted = highlightedIds.has(m.id);
      const dimmed = matchingIds !== null && !matchingIds.has(m.id);

      const tex = createLanternMedallionTexture(m, { selected, claimed, highlighted, dimmed });
      disposableTextures.push(tex);

      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      // Slight forward offset from branch wood so card is never clipped by bark or leaves
      sprite.position.set(node.x3d, node.y3d, node.z3d + 0.45);
      const scale = selected ? 3.65 : highlighted ? 3.35 : 3.0;
      sprite.scale.set(scale, scale * (272 / 512), 1);
      sprite.renderOrder = selected ? 20 : 10;
      scene.add(sprite);
      interactiveSprites.push(sprite);
      spriteToNode.set(sprite, node);
      disposableMaterials.push(mat);

      // Small wooden branch seat / golden lantern clasp right behind the medallion
      const seatGeo = new THREE.SphereGeometry(0.18, 10, 10);
      const seatMesh = new THREE.Mesh(seatGeo, selected || highlighted ? sapMat : goldKnotMat);
      seatMesh.position.set(node.x3d, node.y3d - 0.12, node.z3d - 0.25);
      scene.add(seatMesh);
      disposableGeometries.push(seatGeo);
    }

    // Raycasting for hover & click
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
      const hits = raycaster.intersectObjects(interactiveSprites, false);
      if (hits.length > 0) {
        const hitNode = spriteToNode.get(hits[0].object);
        renderer.domElement.style.cursor = "pointer";
        setHoveredMember(hitNode ? hitNode.member : null);
      } else {
        renderer.domElement.style.cursor = "grab";
        setHoveredMember(null);
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveSprites, false);
      if (hits.length > 0) {
        const hitNode = spriteToNode.get(hits[0].object);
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

    // Living breeze & firefly animation loop
    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      // Gentle canopy breeze sway
      canopyGroup.rotation.z = Math.sin(elapsed * 0.55) * 0.012;
      canopyGroup.position.y = Math.sin(elapsed * 0.85) * 0.08;

      // Drifting golden fireflies
      fireflies.rotation.y = elapsed * 0.035;
      fireflies.position.y = Math.sin(elapsed * 0.6) * 0.25;

      if (cameraAnimRef.current.active) {
        camera.position.lerp(cameraAnimRef.current.targetPos, 0.07);
        controls.target.lerp(cameraAnimRef.current.targetLook, 0.09);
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
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [layout, selectedMemberId, claimedMemberId, highlightedIds, matchingIds]);

  const resetCamera = () => {
    const maxY3d = layout.nodes.length > 0 ? Math.max(...layout.nodes.map((n) => n.y3d)) : 8;
    const centerTreeY = (maxY3d - 4.5) * 0.45 + 1.8;
    cameraAnimRef.current = {
      targetPos: new THREE.Vector3(0, centerTreeY + 2.4, 29),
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
    const len = THREE.MathUtils.clamp(dir.length(), 7, 56);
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
            3D WebGL Unavailable on This Device
          </h3>
          <p className="text-sm text-[#5B3B24] mt-2">
            Your browser could not initialize a 3D WebGL context. You can explore the full illustrated
            2D Tree of Life instead.
          </p>
          <button
            type="button"
            onClick={onSwitchTo2D}
            className="mt-4 rounded-xl bg-[#3B2314] text-[#FAF3E6] px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            Switch to 2D Tree of Life
          </button>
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
          onClick={() => nudgeZoom(0.8)}
          className="rounded-xl p-2 bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => nudgeZoom(1.25)}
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
          <span className="font-heritage font-semibold">{hoveredMember.fullName}</span>
          {hoveredMember.birthPlace && (
            <span className="text-[#E6C687]/80">· {hoveredMember.birthPlace}</span>
          )}
          <span className="text-[10px] uppercase tracking-wider text-[#F0B94B]">Click to inspect</span>
        </div>
      )}

      {/* Legend */}
      <div className="hidden sm:flex absolute bottom-5 right-5 z-10 rounded-xl bg-[#170F1E]/85 border border-[#D4942A]/30 backdrop-blur-md px-3.5 py-2 text-[11px] text-[#E6C687]/85 items-center gap-4">
        <span className="font-heritage text-[#F0B94B]">Vata Vriksha · Tree of Life</span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full bg-[#8B5A3C] inline-block" /> Boughs
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#C53B3C] inline-block" /> Marriage Vine
        </span>
        <span className="opacity-70">Drag to orbit · Scroll to zoom</span>
      </div>
    </div>
  );
}
