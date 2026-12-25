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

function createHeritageCardTexture(
  member: MemberNode,
  opts: { selected: boolean; claimed: boolean; highlighted: boolean; dimmed: boolean }
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (opts.dimmed) {
    ctx.globalAlpha = 0.32;
  }

  // Rounded parchment card
  const pad = 12;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  const r = 24;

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

  // Card background gradient
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  if (opts.selected) {
    grad.addColorStop(0, "#FFF9EC");
    grad.addColorStop(1, "#F5DFB0");
  } else {
    grad.addColorStop(0, "#FCF5E5");
    grad.addColorStop(1, "#EEDDBB");
  }
  drawRounded(pad, pad, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();

  // Outer gold / crimson / teal border
  ctx.lineWidth = opts.selected ? 8 : opts.highlighted ? 7 : 4.5;
  ctx.strokeStyle = opts.selected
    ? "#F0B94B"
    : opts.highlighted
      ? "#C53B3C"
      : opts.claimed
        ? "#1F6E6C"
        : "#C88923";
  ctx.stroke();

  // Inner fine filigree frame
  drawRounded(pad + 10, pad + 10, w - 20, h - 20, r - 6);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(180, 120, 32, 0.45)";
  ctx.stroke();

  // Top decorative sindoor accent bar
  ctx.fillStyle = member.avatarColor || "#9E2A2B";
  drawRounded(pad + 22, pad + 20, 108, 10, 5);
  ctx.fill();

  // Avatar medallion circle
  const cx = 86;
  const cy = 128;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fillStyle = member.avatarColor || "#9E2A2B";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#D4942A";
  ctx.stroke();

  // Initials inside medallion
  ctx.fillStyle = "#FAF3E6";
  ctx.font = "700 32px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(getInitials(member.fullName), cx, cy + 2);

  // Generation pill (top-right)
  const genText = `GEN ${member.generation}`;
  ctx.fillStyle = "rgba(59, 35, 20, 0.1)";
  drawRounded(canvas.width - 134, 34, 96, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#7A4C1E";
  ctx.font = "700 16px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(genText, canvas.width - 86, 50);

  // Text block
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const tx = 152;

  // Full name
  ctx.fillStyle = "#2E1A0E";
  ctx.font = "700 30px Georgia, serif";
  const displayName =
    member.fullName.length > 20 ? member.fullName.slice(0, 19) + "…" : member.fullName;
  ctx.fillText(displayName, tx, 108);

  // Gujarati name or nickname
  if (member.gujaratiName || member.nickname) {
    ctx.fillStyle = "#9E2A2B";
    ctx.font = "600 20px serif";
    const sub = member.gujaratiName || `"${member.nickname}"`;
    ctx.fillText(sub.slice(0, 24), tx, 140);
  }

  // Birth year + Gam
  const birthYear = extractBirthYear(member.birthDate);
  const life = birthYear
    ? member.deathYear
      ? `${birthYear}–${member.deathYear}`
      : `b. ${birthYear}`
    : "";
  const gam = member.birthPlace || member.currentCity || "";
  const metaLine = [life, gam].filter(Boolean).join(" · ");

  ctx.fillStyle = "#5E3F27";
  ctx.font = "500 19px sans-serif";
  ctx.fillText(metaLine.length > 30 ? metaLine.slice(0, 29) + "…" : metaLine, tx, 180);

  // Claimed "YOU" badge
  if (opts.claimed) {
    ctx.fillStyle = "#1F6E6C";
    drawRounded(tx, 194, 128, 28, 14);
    ctx.fill();
    ctx.fillStyle = "#FAF3E6";
    ctx.font = "700 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("YOUR PROFILE", tx + 64, 213);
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
    targetPos: new THREE.Vector3(0, 3, 21),
    targetLook: new THREE.Vector3(0, 0, 0),
    active: false
  });
  const onSelectRef = useRef(onSelectMember);
  onSelectRef.current = onSelectMember;

  // Keep autoRotate synced with OrbitControls
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Fly camera smoothly when selectedMemberId changes
  useEffect(() => {
    if (!selectedMemberId) return;
    const node = layout.nodeMap[selectedMemberId];
    if (!node) return;
    cameraAnimRef.current = {
      targetLook: new THREE.Vector3(node.x3d, node.y3d, node.z3d),
      targetPos: new THREE.Vector3(node.x3d + 1.2, node.y3d + 1.8, node.z3d + 10.5),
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

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 600;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x140d19, 0.016);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 200);
    camera.position.set(0, 4.5, 23);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.45;
    controls.minDistance = 6;
    controls.maxDistance = 55;
    controls.maxPolarAngle = Math.PI * 0.85;
    controlsRef.current = controls;

    // Cancel auto-focus animation if user grabs the camera
    const stopAnim = () => {
      cameraAnimRef.current.active = false;
    };
    controls.addEventListener("start", stopAnim);

    // Warm Haveli lighting
    const ambient = new THREE.AmbientLight(0xffe7c2, 1.1);
    scene.add(ambient);
    const goldLight = new THREE.PointLight(0xf0b94b, 28, 70);
    goldLight.position.set(10, 14, 14);
    scene.add(goldLight);
    const crimsonLight = new THREE.PointLight(0xc53b3c, 16, 60);
    crimsonLight.position.set(-14, -6, 10);
    scene.add(crimsonLight);

    // Generation strata golden rings
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const midGen = (layout.generations.length - 1) / 2;
    layout.generations.forEach((_gen, genIdx) => {
      const y = (midGen - genIdx) * 4.4 - 0.95;
      const radius = 5.5 + genIdx * 3.1;
      const ringGeo = new THREE.RingGeometry(radius - 0.04, radius + 0.04, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xd4942a,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      scene.add(ring);
      disposableGeometries.push(ringGeo);
      disposableMaterials.push(ringMat);
    });

    // Ambient floating marigold gold dust particles
    const particleCount = 160;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 46;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xf0b94b,
      size: 0.14,
      transparent: true,
      opacity: 0.55
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);
    disposableGeometries.push(pGeo);
    disposableMaterials.push(pMat);

    // Parent-child golden curved lineage tubes
    for (const edge of layout.parentChildEdges) {
      const a = layout.nodeMap[edge.fromId];
      const b = layout.nodeMap[edge.toId];
      if (!a || !b) continue;

      const isPathEdge = highlightedIds.has(edge.fromId) && highlightedIds.has(edge.toId);
      const start = new THREE.Vector3(a.x3d, a.y3d - 0.8, a.z3d);
      const end = new THREE.Vector3(b.x3d, b.y3d + 0.8, b.z3d);
      const midY = (start.y + end.y) / 2;
      const curve = new THREE.CubicBezierCurve3(
        start,
        new THREE.Vector3(start.x, midY + 0.5, start.z),
        new THREE.Vector3(end.x, midY - 0.5, end.z),
        end
      );
      const tubeGeo = new THREE.TubeGeometry(curve, 24, isPathEdge ? 0.085 : 0.038, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: isPathEdge ? 0xffd166 : 0xd4942a,
        emissive: isPathEdge ? 0xf0b94b : 0x7c4f0d,
        emissiveIntensity: isPathEdge ? 0.9 : 0.4,
        roughness: 0.3,
        metalness: 0.65,
        transparent: true,
        opacity: isPathEdge ? 0.98 : 0.65
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
      disposableGeometries.push(tubeGeo);
      disposableMaterials.push(tubeMat);
    }

    // Spouse sindoor crimson double connectors + center medallion knot
    for (const edge of layout.spouseEdges) {
      const a = layout.nodeMap[edge.fromId];
      const b = layout.nodeMap[edge.toId];
      if (!a || !b) continue;

      const start = new THREE.Vector3(a.x3d, a.y3d, a.z3d);
      const end = new THREE.Vector3(b.x3d, b.y3d, b.z3d);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const curve = new THREE.QuadraticBezierCurve3(
        start,
        new THREE.Vector3(mid.x, mid.y + 0.25, mid.z + 0.25),
        end
      );
      const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.055, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xc53b3c,
        emissive: 0x9e2a2b,
        emissiveIntensity: 0.75,
        roughness: 0.3
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
      disposableGeometries.push(tubeGeo);
      disposableMaterials.push(tubeMat);

      // Golden marriage knot jewel
      const knotGeo = new THREE.OctahedronGeometry(0.18, 0);
      const knotMat = new THREE.MeshStandardMaterial({
        color: 0xf0b94b,
        emissive: 0xd4942a,
        emissiveIntensity: 0.7,
        metalness: 0.8,
        roughness: 0.2
      });
      const knot = new THREE.Mesh(knotGeo, knotMat);
      knot.position.set(mid.x, mid.y + 0.14, mid.z + 0.14);
      scene.add(knot);
      disposableGeometries.push(knotGeo);
      disposableMaterials.push(knotMat);
    }

    // Heritage Medallion Sprites + Pedestal Rings
    const interactiveSprites: THREE.Sprite[] = [];
    const spriteToNode = new Map<THREE.Object3D, LayoutNode>();

    for (const node of layout.nodes) {
      const m = node.member;
      const selected = m.id === selectedMemberId;
      const claimed = m.id === claimedMemberId;
      const highlighted = highlightedIds.has(m.id);
      const dimmed = matchingIds !== null && !matchingIds.has(m.id);

      const tex = createHeritageCardTexture(m, { selected, claimed, highlighted, dimmed });
      disposableTextures.push(tex);

      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(node.x3d, node.y3d, node.z3d);
      const scale = selected ? 3.55 : highlighted ? 3.3 : 2.95;
      sprite.scale.set(scale, scale * 0.5, 1);
      scene.add(sprite);
      interactiveSprites.push(sprite);
      spriteToNode.set(sprite, node);
      disposableMaterials.push(mat);

      // Subtle glowing halo pedestal below each node
      const haloGeo = new THREE.RingGeometry(0.45, 0.58, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: selected ? 0xf0b94b : highlighted ? 0xc53b3c : 0xd4942a,
        transparent: true,
        opacity: dimmed ? 0.1 : selected ? 0.85 : 0.35,
        side: THREE.DoubleSide
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.set(node.x3d, node.y3d - 0.92, node.z3d);
      scene.add(halo);
      disposableGeometries.push(haloGeo);
      disposableMaterials.push(haloMat);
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
      if (dist > 6) return; // was a drag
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

    // Resize observer
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      particles.rotation.y += 0.00055;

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
    cameraAnimRef.current = {
      targetPos: new THREE.Vector3(0, 4.5, 23),
      targetLook: new THREE.Vector3(0, 0, 0),
      active: true
    };
  };

  const nudgeZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dir = cam.position.clone().sub(ctrl.target);
    dir.multiplyScalar(factor);
    const len = THREE.MathUtils.clamp(dir.length(), 7, 50);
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
            Your browser could not initialize a 3D WebGL context. You can explore the full interactive
            2D heritage tree instead.
          </p>
          <button
            type="button"
            onClick={onSwitchTo2D}
            className="mt-4 rounded-xl bg-[#3B2314] text-[#FAF3E6] px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            Switch to 2D Heritage View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden haveli-pattern">
      <div ref={containerRef} className="w-full h-full" />

      {/* Subtle 3D HUD Controls */}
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
          Reset View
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
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#D4942A] inline-block" /> Lineage
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#C53B3C] inline-block" /> Marriage
        </span>
        <span className="opacity-70">Drag to orbit · Scroll to zoom</span>
      </div>
    </div>
  );
}
