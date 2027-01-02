import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Compass,
  Map as MapIcon,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Clock,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import {
  extractBirthYear,
  isMemberDeceased,
  resolveCharacterAppearance
} from "../../shared/genealogy.js";
import type {
  ComputedTreeLayout,
  LayoutNode,
  MemberNode,
  SubTree,
  TimeOfDay
} from "../../shared/types.js";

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

interface LabelProjection {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  member: MemberNode;
  subTreeAccent: string;
}

interface BannerProjection {
  subTree: SubTree;
  memberCount: number;
  x: number;
  y: number;
  visible: boolean;
}

interface SkyPalette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  groundGlow: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  starOpacity: number;
  fireflyOpacity: number;
  windowGlow: number;
  lanternGlow: number;
  rootGlow: number;
  sunAngle: number; // radians along arc
}

const SKY_PALETTES: Record<Exclude<TimeOfDay, "auto">, SkyPalette> = {
  dawn: {
    zenith: new THREE.Color("#2D2554"),
    horizon: new THREE.Color("#F39C6B"),
    groundGlow: new THREE.Color("#6B3B45"),
    fog: new THREE.Color("#5E3A4A"),
    sunColor: new THREE.Color("#FFB87A"),
    sunIntensity: 1.55,
    hemiSky: new THREE.Color("#FFD2A6"),
    hemiGround: new THREE.Color("#3D2B22"),
    hemiIntensity: 0.95,
    rimColor: new THREE.Color("#F582A7"),
    rimIntensity: 0.65,
    starOpacity: 0.22,
    fireflyOpacity: 0.35,
    windowGlow: 0.65,
    lanternGlow: 0.6,
    rootGlow: 0.72,
    sunAngle: 0.32
  },
  day: {
    zenith: new THREE.Color("#1E6FB8"),
    horizon: new THREE.Color("#D8EEFA"),
    groundGlow: new THREE.Color("#A6C7A3"),
    fog: new THREE.Color("#9BC5DE"),
    sunColor: new THREE.Color("#FFF6DC"),
    sunIntensity: 2.25,
    hemiSky: new THREE.Color("#E8F6FF"),
    hemiGround: new THREE.Color("#546E3C"),
    hemiIntensity: 1.15,
    rimColor: new THREE.Color("#FFE4A3"),
    rimIntensity: 0.55,
    starOpacity: 0.0,
    fireflyOpacity: 0.18,
    windowGlow: 0.16,
    lanternGlow: 0.18,
    rootGlow: 0.52,
    sunAngle: 1.28
  },
  sunset: {
    zenith: new THREE.Color("#271645"),
    horizon: new THREE.Color("#EB6E34"),
    groundGlow: new THREE.Color("#5A232D"),
    fog: new THREE.Color("#4C2332"),
    sunColor: new THREE.Color("#FF9240"),
    sunIntensity: 1.75,
    hemiSky: new THREE.Color("#FFAB6B"),
    hemiGround: new THREE.Color("#361E18"),
    hemiIntensity: 0.82,
    rimColor: new THREE.Color("#FF6B4A"),
    rimIntensity: 0.85,
    starOpacity: 0.35,
    fireflyOpacity: 0.65,
    windowGlow: 1.15,
    lanternGlow: 1.2,
    rootGlow: 0.95,
    sunAngle: 2.78
  },
  night: {
    zenith: new THREE.Color("#070818"),
    horizon: new THREE.Color("#1C1536"),
    groundGlow: new THREE.Color("#161124"),
    fog: new THREE.Color("#110D22"),
    sunColor: new THREE.Color("#9EB8FF"),
    sunIntensity: 0.62,
    hemiSky: new THREE.Color("#4A5C99"),
    hemiGround: new THREE.Color("#1B1410"),
    hemiIntensity: 0.58,
    rimColor: new THREE.Color("#F0B94B"),
    rimIntensity: 0.72,
    starOpacity: 0.98,
    fireflyOpacity: 1.0,
    windowGlow: 1.75,
    lanternGlow: 1.85,
    rootGlow: 1.35,
    sunAngle: 4.55
  }
};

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
  grad.addColorStop(0.35, "#593520");
  grad.addColorStop(0.65, "#422516");
  grad.addColorStop(1, "#341D11");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const rand = createSeededRandom(1947);
  for (let i = 0; i < 160; i++) {
    const x = rand() * 256;
    const w = 1.5 + rand() * 4.5;
    ctx.fillStyle = rand() > 0.5 ? "rgba(22, 11, 6, 0.42)" : "rgba(126, 82, 50, 0.25)";
    ctx.fillRect(x, 0, w, 512);
  }
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = "rgba(30, 16, 8, 0.35)";
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 512, 3 + rand() * 6, 12 + rand() * 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  return tex;
}

function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: SKY_PALETTES.sunset.zenith.clone() },
      uHorizon: { value: SKY_PALETTES.sunset.horizon.clone() },
      uGround: { value: SKY_PALETTES.sunset.groundGlow.clone() }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.58))
          : mix(uHorizon, uGround, pow(clamp(-h * 2.2, 0.0, 1.0), 0.7));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

function createMeadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const cx = 256;
  const cy = 256;
  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 256);
  grad.addColorStop(0, "#4B6334");
  grad.addColorStop(0.28, "#3B5229");
  grad.addColorStop(0.62, "#2A3D21");
  grad.addColorStop(0.88, "#1F2E1A");
  grad.addColorStop(1, "#141D13");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sacred concentric stone/meadow rings
  ctx.strokeStyle = "rgba(224, 185, 107, 0.16)";
  ctx.lineWidth = 2;
  for (const r of [42, 92, 146, 198, 240]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Natural grass & marigold speckling
  const rand = createSeededRandom(500);
  for (let i = 0; i < 650; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 245;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    ctx.fillStyle =
      rand() > 0.92
        ? "rgba(240, 185, 75, 0.22)"
        : rand() > 0.5
          ? "rgba(110, 152, 76, 0.16)"
          : "rgba(20, 32, 16, 0.22)";
    ctx.beginPath();
    ctx.arc(x, y, 1 + rand() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a rich, customizable miniature 3D porch character standing on their treehouse deck,
 * honoring every CharacterAppearance option + optional Smriti Memorial Diya for ancestors.
 */
function buildPorchCharacter(member: MemberNode): THREE.Group {
  const app = resolveCharacterAppearance(member);
  const deceased = isMemberDeceased(member);
  const g = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: app.skinTone, roughness: 0.65 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: app.primaryColor, roughness: 0.58 });
  const accentMat = new THREE.MeshStandardMaterial({ color: app.accentColor, roughness: 0.45 });
  const hairColor = app.hairStyle === "elder-white" ? "#DCD7D0" : app.hairColor;
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.75 });

  // Lower body / attire silhouette
  if (app.attire === "saree" || app.attire === "lehenga") {
    const skirtRadius = app.attire === "lehenga" ? 0.34 : 0.27;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, skirtRadius, 0.52, 10),
      outfitMat
    );
    skirt.position.y = 0.26;
    g.add(skirt);

    // Decorative gold border hem
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(skirtRadius - 0.01, 0.022, 6, 14),
      accentMat
    );
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.03;
    g.add(hem);
  } else {
    const legGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.34, 7);
    const legMat = new THREE.MeshStandardMaterial({
      color: app.attire === "modern" ? "#2E3B4E" : "#EFE6D5",
      roughness: 0.7
    });
    for (const sx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(sx, 0.17, 0);
      g.add(leg);
    }
    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, app.attire === "sherwani" ? 0.24 : 0.2, 0.44, 9),
      outfitMat
    );
    tunic.position.y = 0.46;
    g.add(tunic);
  }

  // Torso / upper body for saree/lehenga
  if (app.attire === "saree" || app.attire === "lehenga") {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.24, 9), outfitMat);
    torso.position.y = 0.6;
    g.add(torso);
  }

  // Diagonal Dupatta / Saree Pallu / Sherwani Stole
  if (app.attire !== "modern") {
    const stole = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.05), accentMat);
    stole.position.set(0.04, 0.56, 0.15);
    stole.rotation.z = -0.45;
    g.add(stole);
  }

  // Arms
  const armGeo = new THREE.CylinderGeometry(0.042, 0.038, 0.28, 7);
  const leftArm = new THREE.Mesh(armGeo, outfitMat);
  leftArm.position.set(-0.22, 0.56, 0.04);
  leftArm.rotation.z = 0.35;
  g.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, outfitMat);
  rightArm.position.set(0.22, 0.56, 0.08);
  rightArm.rotation.z = -0.42;
  rightArm.rotation.x = -0.4;
  g.add(rightArm);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skinMat);
  head.position.y = 0.88;
  g.add(head);

  // Eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#1B1210" });
  for (const sx of [-0.062, 0.062]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
    eye.position.set(sx, 0.9, 0.168);
    g.add(eye);
  }

  // Glasses
  if (app.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: "#2C1D14", metalness: 0.5, roughness: 0.3 });
    for (const sx of [-0.062, 0.062]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.009, 6, 12), frameMat);
      ring.position.set(sx, 0.9, 0.178);
      g.add(ring);
    }
  }

  // Bindi or Tilak
  if (app.bindiOrTilak === "bindi") {
    const bindi = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 6, 6),
      new THREE.MeshBasicMaterial({ color: "#D62828" })
    );
    bindi.position.set(0, 0.945, 0.178);
    g.add(bindi);
  } else if (app.bindiOrTilak === "tilak") {
    const tilak = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.065, 0.014),
      new THREE.MeshBasicMaterial({ color: "#F4A261" })
    );
    tilak.position.set(0, 0.955, 0.178);
    g.add(tilak);
  }

  // Facial hair
  if (app.facialHair === "mustache" || app.facialHair === "beard") {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.03), hairMat);
    stache.position.set(0, 0.835, 0.175);
    g.add(stache);
    if (app.facialHair === "beard") {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), hairMat);
      beard.scale.set(1, 0.85, 0.7);
      beard.position.set(0, 0.77, 0.11);
      g.add(beard);
    }
  }

  // Hair / Paghdi Turban
  if (app.hairStyle === "turban") {
    const paghdi = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.075, 8, 14), accentMat);
    paghdi.rotation.x = Math.PI / 2;
    paghdi.position.y = 1.03;
    g.add(paghdi);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), accentMat);
    cap.scale.set(1, 0.65, 1);
    cap.position.y = 1.05;
    g.add(cap);
    const jewel = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 6, 6),
      new THREE.MeshBasicMaterial({ color: "#FFE082" })
    );
    jewel.position.set(0, 1.05, 0.18);
    g.add(jewel);
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.position.y = 0.91;
    g.add(hairCap);

    if (app.hairStyle === "bun") {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), hairMat);
      bun.position.set(0, 0.92, -0.2);
      g.add(bun);
    } else if (app.hairStyle === "braid") {
      const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.025, 0.42, 7), hairMat);
      braid.position.set(0, 0.68, -0.17);
      g.add(braid);
    } else if (app.hairStyle === "wavy") {
      const sideL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 7), hairMat);
      sideL.position.set(-0.16, 0.82, -0.05);
      const sideR = sideL.clone();
      sideR.position.x = 0.16;
      g.add(sideL, sideR);
    }
  }

  // Porch Accessory
  if (app.accessory === "garland") {
    const garland = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.032, 7, 14),
      new THREE.MeshStandardMaterial({ color: "#F59E0B", roughness: 0.5 })
    );
    garland.position.set(0, 0.68, 0.08);
    garland.rotation.x = 0.65;
    g.add(garland);
  } else if (app.accessory === "chai") {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.036, 0.09, 8),
      new THREE.MeshStandardMaterial({ color: "#B85D3B", roughness: 0.6 })
    );
    cup.position.set(0.28, 0.54, 0.22);
    g.add(cup);
  } else if (app.accessory === "book") {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.2, 0.04),
      new THREE.MeshStandardMaterial({ color: "#8B2C5D", roughness: 0.5 })
    );
    book.position.set(0.26, 0.54, 0.2);
    book.rotation.y = -0.35;
    g.add(book);
  } else if (app.accessory === "diya" || deceased) {
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.04, 0.045, 8),
      new THREE.MeshStandardMaterial({ color: "#C4622D", roughness: 0.6 })
    );
    lamp.position.set(0.26, 0.54, 0.22);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.035, 0.095, 7),
      new THREE.MeshBasicMaterial({ color: "#FFE082" })
    );
    flame.position.set(0.26, 0.61, 0.22);
    g.add(lamp, flame);
  }

  // Smriti Memorial Golden Halo for honored ancestors
  if (deceased) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.018, 8, 20),
      new THREE.MeshBasicMaterial({ color: "#FFD97D", transparent: true, opacity: 0.85 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.2;
    g.add(halo);
  }

  return g;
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
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("sunset");
  const [isTopDown, setIsTopDown] = useState(false);
  const [labels, setLabels] = useState<LabelProjection[]>([]);
  const [banners, setBanners] = useState<BannerProjection[]>([]);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const timeOfDayRef = useRef<TimeOfDay>(timeOfDay);
  timeOfDayRef.current = timeOfDay;
  // The parent passes a new function on every render, which must not rebuild the whole scene.
  const onSelectMemberRef = useRef(onSelectMember);
  onSelectMemberRef.current = onSelectMember;

  // Smooth camera transition target
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const isSuperGrove = layout.nodes.length > 65;
  const treeList = Object.values(layout.treeCenters);
  const groveBoundsRadius = Math.max(
    24,
    ...treeList.map((t) => Math.hypot(t.x, t.z) + t.radius)
  );

  // Compute ideal overview framing for a sub-tree or whole grove
  const computeCameraGoal = (subTreeId: string | "all", topDown = false) => {
    const totalR = groveBoundsRadius;
    if (topDown) {
      if (subTreeId !== "all") {
        const tree = layout.treeCenters[subTreeId];
        if (tree) {
          const span = Math.max(22, tree.radius * 2.5);
          return {
            pos: new THREE.Vector3(tree.x, span * 1.45, tree.z + 0.01),
            target: new THREE.Vector3(tree.x, 4, tree.z)
          };
        }
      }
      return {
        pos: new THREE.Vector3(0, Math.max(48, totalR * 2.05), 0.01),
        target: new THREE.Vector3(0, 2, 0)
      };
    }

    if (subTreeId !== "all") {
      const tree = layout.treeCenters[subTreeId];
      if (tree) {
        const dist = Math.max(24, tree.radius * 2.25);
        return {
          pos: new THREE.Vector3(tree.x, tree.height * 0.65 + 7, tree.z + dist),
          target: new THREE.Vector3(tree.x, tree.height * 0.44 + 2.5, tree.z)
        };
      }
    }

    const dist = Math.max(30, totalR * 1.65);
    const camY = Math.max(18, totalR * 0.72);
    return {
      pos: new THREE.Vector3(0, camY, dist),
      target: new THREE.Vector3(0, 7.5, 0)
    };
  };

  // Trigger camera glide when focusedSubTreeId changes
  useEffect(() => {
    setIsTopDown(false);
    camGoalRef.current = computeCameraGoal(focusedSubTreeId, false);
  }, [focusedSubTreeId, groveBoundsRadius]);

  // Trigger camera glide toward selected member
  useEffect(() => {
    if (!selectedMemberId) return;
    const node = layout.nodes.find((n) => n.member.id === selectedMemberId);
    if (!node) return;
    setIsTopDown(false);
    camGoalRef.current = {
      pos: new THREE.Vector3(node.x3d + 6.5, node.y3d + 4.8, node.z3d + 11.5),
      target: new THREE.Vector3(node.x3d, node.y3d + 0.9, node.z3d)
    };
  }, [selectedMemberId, layout.nodes]);

  const handleToggleTopDown = () => {
    const next = !isTopDown;
    setIsTopDown(next);
    if (next) setAutoRotate(false);
    camGoalRef.current = computeCameraGoal(next ? "all" : focusedSubTreeId, next);
  };

  const handleResetView = () => {
    setIsTopDown(false);
    onFocusSubTree("all");
    camGoalRef.current = computeCameraGoal("all", false);
  };

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    camGoalRef.current = null;
    const dir = new THREE.Vector3().subVectors(cam.position, ctrl.target);
    dir.multiplyScalar(factor);
    const maxDist = Math.max(120, groveBoundsRadius * 4.2);
    if (dir.length() > 6 && dir.length() < maxDist) {
      cam.position.copy(ctrl.target).add(dir);
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 640;
    const groveR = Math.max(24, groveBoundsRadius);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#4C2332", isSuperGrove ? 0.0022 : 0.0046);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.25, groveR * 12 + 420);
    const initialGoal = computeCameraGoal(focusedSubTreeId, false);
    camera.position.copy(initialGoal.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.target.copy(initialGoal.target);
    controls.minDistance = 6;
    controls.maxDistance = Math.max(140, groveR * 4.2);
    controls.maxPolarAngle = Math.PI * 0.495;
    controlsRef.current = controls;

    controls.addEventListener("start", () => {
      camGoalRef.current = null;
    });

    // === 1. DYNAMIC SKY DOME, SUN, CRESCENT MOON & STARFIELD ===
    const skyRadius = groveR * 4.5 + 160;
    const skyMat = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(skyRadius, 32, 20), skyMat);
    scene.add(skyDome);

    // Sun & Corona
    const sunGroup = new THREE.Group();
    const sunCoreMat = new THREE.MeshBasicMaterial({ color: "#FFE8A3" });
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(skyRadius * 0.042, 18, 18), sunCoreMat);
    const sunHaloMat = new THREE.MeshBasicMaterial({
      color: "#FFB35C",
      transparent: true,
      opacity: 0.28
    });
    const sunHalo = new THREE.Mesh(new THREE.SphereGeometry(skyRadius * 0.075, 18, 18), sunHaloMat);
    sunGroup.add(sunCore, sunHalo);
    scene.add(sunGroup);

    // Crescent Moon
    const moonGroup = new THREE.Group();
    const moonMat = new THREE.MeshBasicMaterial({ color: "#F4F6FF" });
    const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(skyRadius * 0.032, 16, 16), moonMat);
    const moonGlowMat = new THREE.MeshBasicMaterial({
      color: "#B7CBFF",
      transparent: true,
      opacity: 0.22
    });
    const moonGlow = new THREE.Mesh(new THREE.SphereGeometry(skyRadius * 0.056, 16, 16), moonGlowMat);
    moonGroup.add(moonDisc, moonGlow);
    scene.add(moonGroup);

    // Starfield
    const starCount = 520;
    const starPos = new Float32Array(starCount * 3);
    const starRand = createSeededRandom(2026);
    for (let i = 0; i < starCount; i++) {
      const theta = starRand() * Math.PI * 2;
      const phi = Math.acos(0.08 + starRand() * 0.92);
      const r = skyRadius * 0.92;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: "#FFF4D6",
      size: Math.max(1.4, skyRadius * 0.0045),
      transparent: true,
      opacity: 0.35,
      depthWrite: false
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // === 2. DYNAMIC LIGHTING RIG ===
    const hemiLight = new THREE.HemisphereLight("#FFAB6B", "#361E18", 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#FF9240", 1.75);
    sunLight.position.set(40, 55, 30);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight("#FF6B4A", 0.8);
    rimLight.position.set(-45, 22, -40);
    scene.add(rimLight);

    // === 3. SACRED MEADOW GROUND DISC & INTERCONNECTED SUPER-TREE ROOT NETWORK (MOOL-JAL) ===
    const meadowTex = createMeadowTexture();
    const meadowRadius = groveR + 36;
    const meadow = new THREE.Mesh(
      new THREE.CircleGeometry(meadowRadius, 64),
      new THREE.MeshStandardMaterial({
        map: meadowTex,
        roughness: 0.92,
        metalness: 0.04
      })
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = -0.18;
    scene.add(meadow);

    // Shared bark & luminous root sap materials
    const barkTex = createBarkTexture();
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      color: "#6B4229",
      roughness: 0.88
    });
    const rootVeinMat = new THREE.MeshStandardMaterial({
      color: "#F0B94B",
      emissive: "#E89B2D",
      emissiveIntensity: 0.95,
      roughness: 0.35
    });

    // Central Grand Root Heart Mandala (under main tree)
    const rootHeart = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.25, 36),
      rootVeinMat
    );
    rootHeart.rotation.x = -Math.PI / 2;
    rootHeart.position.y = 0.02;
    scene.add(rootHeart);

    // Interconnected Super-Tree Root Network connecting every companion tree back to its parent / main tree!
    const treeMap = new Map(treeList.map((t) => [t.subTree.id, t]));
    const mainTree = treeList[0];
    if (mainTree && treeList.length > 1) {
      for (let i = 1; i < treeList.length; i++) {
        const tree = treeList[i];
        const parentTree =
          (tree.subTree.parentSubTreeId && treeMap.get(tree.subTree.parentSubTreeId)) || mainTree;

        const pStart = new THREE.Vector3(parentTree.x, 0.22, parentTree.z);
        const pEnd = new THREE.Vector3(tree.x, 0.22, tree.z);
        const mid = pStart.clone().lerp(pEnd, 0.5);
        const perp = new THREE.Vector3(-(pEnd.z - pStart.z), 0, pEnd.x - pStart.x).normalize();

        // 2 intertwined organic Banyan surface root ridges + 1 luminous golden sap vein!
        for (const offset of [-1.25, 1.25]) {
          const ctrl1 = pStart.clone().lerp(mid, 0.5).addScaledVector(perp, offset * 1.4);
          const ctrl2 = mid.clone().lerp(pEnd, 0.5).addScaledVector(perp, -offset * 1.1);
          ctrl1.y = 0.42;
          ctrl2.y = 0.38;
          const curve = new THREE.CatmullRomCurve3([pStart, ctrl1, ctrl2, pEnd]);
          const rootRidge = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, 0.42, 7, false),
            barkMat
          );
          scene.add(rootRidge);
        }

        const veinMid = mid.clone().addScaledVector(perp, 0.4);
        veinMid.y = 0.52;
        const veinCurve = new THREE.CatmullRomCurve3([pStart, veinMid, pEnd]);
        const sapVein = new THREE.Mesh(
          new THREE.TubeGeometry(veinCurve, 24, 0.14, 6, false),
          rootVeinMat
        );
        scene.add(sapVein);
      }
    }

    // === 4. BANYAN TREES (CHABUTRA, TRUNKS, AERIAL ROOTS, BOUGHS & GPU-INSTANCED FOLIAGE) ===
    const foliagePositions: { x: number; y: number; z: number; s: number; color: THREE.Color }[] = [];
    const foliageColors = [
      new THREE.Color("#2D5A27"),
      new THREE.Color("#3A7231"),
      new THREE.Color("#4B8B3B"),
      new THREE.Color("#244A21"),
      new THREE.Color("#63943A")
    ];

    for (const tree of treeList) {
      const rand = createSeededRandom(hashString(tree.subTree.id) + 1947);
      const accentColor = new THREE.Color(tree.subTree.accentColor || "#D4942A");

      // Heritage Stone Chabutra (courtyard pedestal)
      const chabutraR = Math.max(3.6, Math.min(6.2, tree.radius * 0.36));
      const chabutra = new THREE.Mesh(
        new THREE.CylinderGeometry(chabutraR, chabutraR + 0.65, 0.72, 16),
        new THREE.MeshStandardMaterial({ color: "#B89A74", roughness: 0.85 })
      );
      chabutra.position.set(tree.x, 0.2, tree.z);
      scene.add(chabutra);

      const accentRing = new THREE.Mesh(
        new THREE.TorusGeometry(chabutraR + 0.05, 0.14, 8, 28),
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: accentColor,
          emissiveIntensity: 0.35,
          roughness: 0.45
        })
      );
      accentRing.rotation.x = Math.PI / 2;
      accentRing.position.set(tree.x, 0.56, tree.z);
      scene.add(accentRing);

      // Gnarled Central Banyan Trunk
      const trunkTopY = Math.max(7.5, tree.height * 0.88);
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tree.x, 0.4, tree.z),
        new THREE.Vector3(tree.x + (rand() - 0.5) * 0.9, trunkTopY * 0.42, tree.z + (rand() - 0.5) * 0.9),
        new THREE.Vector3(tree.x + (rand() - 0.5) * 0.7, trunkTopY, tree.z + (rand() - 0.5) * 0.7)
      ]);
      const trunkRadius = tree.memberCount > 30 ? 1.45 : 1.05;
      const trunk = new THREE.Mesh(
        new THREE.TubeGeometry(trunkCurve, 16, trunkRadius, 10, false),
        barkMat
      );
      scene.add(trunk);

      // Hanging Banyan Aerial Prop Roots
      const propCount = tree.memberCount > 30 ? 8 : 5;
      for (let p = 0; p < propCount; p++) {
        const angle = (p / propCount) * Math.PI * 2 + rand() * 0.4;
        const dist = chabutraR * (0.55 + rand() * 0.38);
        const startY = trunkTopY * (0.45 + rand() * 0.4);
        const propCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(tree.x + Math.cos(angle) * dist * 0.75, startY, tree.z + Math.sin(angle) * dist * 0.75),
          new THREE.Vector3(tree.x + Math.cos(angle) * dist * 0.92, startY * 0.5, tree.z + Math.sin(angle) * dist * 0.92),
          new THREE.Vector3(tree.x + Math.cos(angle) * dist, 0.4, tree.z + Math.sin(angle) * dist)
        ]);
        const prop = new THREE.Mesh(
          new THREE.TubeGeometry(propCurve, 8, 0.14 + rand() * 0.08, 6, false),
          barkMat
        );
        scene.add(prop);
      }

      // Canopy Foliage Puffs (collected for a single GPU InstancedMesh!)
      const puffCount = Math.min(46, Math.max(18, Math.floor(tree.memberCount * 0.95) + 14));
      for (let f = 0; f < puffCount; f++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * (tree.radius * 1.05);
        const y = trunkTopY * 0.48 + rand() * (trunkTopY * 0.75 + 2.5);
        const s = 1.65 + rand() * (tree.memberCount > 30 ? 2.4 : 1.75);
        foliagePositions.push({
          x: tree.x + Math.cos(a) * r,
          y,
          z: tree.z + Math.sin(a) * r,
          s,
          color: foliageColors[Math.floor(rand() * foliageColors.length)]
        });
      }
    }

    // Build single InstancedMesh for ALL canopy foliage across the entire grove!
    const foliageGeo = new THREE.IcosahedronGeometry(1, 1);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.85,
      flatShading: true
    });
    const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, foliagePositions.length);
    const dummy = new THREE.Object3D();
    foliagePositions.forEach((fp, idx) => {
      dummy.position.set(fp.x, fp.y, fp.z);
      dummy.scale.set(fp.s * 1.25, fp.s * 0.78, fp.s * 1.25);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.updateMatrix();
      foliageInst.setMatrixAt(idx, dummy.matrix);
      foliageInst.setColorAt(idx, fp.color);
    });
    foliageInst.instanceMatrix.needsUpdate = true;
    if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
    scene.add(foliageInst);

    // === 5. GPU-INSTANCED TREEHOUSES (SUPPORTS 500+ HOUSES SILKY-SMOOTH!) ===
    const nodeCount = Math.max(1, layout.nodes.length);
    const subTreeAccentMap = new Map(
      treeList.map((t) => [t.subTree.id, t.subTree.accentColor || "#D4942A"])
    );

    const deckMat = new THREE.MeshStandardMaterial({ color: "#7B4B2A", roughness: 0.82 });
    const wallMat = new THREE.MeshStandardMaterial({ color: "#FAF0DC", roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.55 });
    const kalashMat = new THREE.MeshStandardMaterial({
      color: "#F0B94B",
      metalness: 0.55,
      roughness: 0.3
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: "#FFE599",
      emissive: "#FFB833",
      emissiveIntensity: 1.15,
      roughness: 0.2
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: "#FFD275",
      emissive: "#FF9F1C",
      emissiveIntensity: 1.2,
      roughness: 0.2
    });

    const deckInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.35, 0.22, 2.25), deckMat, nodeCount);
    const wallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.65, 1.32, 1.45), wallMat, nodeCount);
    const roofInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.55, 0.92, 4), roofMat, nodeCount);
    const kalashInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 8), kalashMat, nodeCount);
    const windowInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.44, 0.08), windowMat, nodeCount);
    const lanternInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 7, 7), lanternMat, nodeCount);

    // Hitboxes for crisp raycasting clicks on all 500 treehouses
    const hitboxInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.5, 2.6, 2.5),
      new THREE.MeshBasicMaterial({ visible: false }),
      nodeCount
    );

    // Lightweight instanced porch avatars for distant trees in 500-member super-groves
    const simpleBodyInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.15, 0.24, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.6 }),
      nodeCount
    );
    const simpleHeadInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.65 }),
      nodeCount
    );

    const activeDetailedTreeId =
      focusedSubTreeId !== "all" ? focusedSubTreeId : treeList[0]?.subTree.id;

    const animatedCharacters: { group: THREE.Group; phase: number; baseY: number }[] = [];
    const nodeById = new Map<string, LayoutNode>();

    layout.nodes.forEach((node, i) => {
      nodeById.set(node.member.id, node);
      const isSelected = node.member.id === selectedMemberId;
      const isHighlighted = highlightedIds.has(node.member.id);
      const isMatch = matchingIds ? matchingIds.has(node.member.id) : true;
      const scale = isSelected ? 1.16 : isHighlighted ? 1.1 : isMatch ? 1.0 : 0.82;

      // Deck
      dummy.position.set(node.x3d, node.y3d, node.z3d);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      deckInst.setMatrixAt(i, dummy.matrix);

      // Cabin Wall (set slightly back so character stands on front porch)
      dummy.position.set(node.x3d, node.y3d + 0.76 * scale, node.z3d - 0.22 * scale);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      // Heritage Roof tinted by avatarColor or highlight
      dummy.position.set(node.x3d, node.y3d + 1.84 * scale, node.z3d - 0.22 * scale);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);
      const roofCol = new THREE.Color(
        isSelected
          ? "#F5CE75"
          : isHighlighted
            ? "#FF9F1C"
            : isMatch
              ? node.member.avatarColor || "#B84A27"
              : "#4A3E4C"
      );
      roofInst.setColorAt(i, roofCol);

      // Golden Kalash Spire
      dummy.position.set(node.x3d, node.y3d + 2.34 * scale, node.z3d - 0.22 * scale);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      kalashInst.setMatrixAt(i, dummy.matrix);

      // Glowing Jharokha Window
      dummy.position.set(node.x3d, node.y3d + 0.86 * scale, node.z3d + 0.51 * scale);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      windowInst.setMatrixAt(i, dummy.matrix);

      // Porch Lantern
      dummy.position.set(node.x3d - 0.82 * scale, node.y3d + 1.15 * scale, node.z3d + 0.82 * scale);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      lanternInst.setMatrixAt(i, dummy.matrix);

      // Click Hitbox
      dummy.position.set(node.x3d, node.y3d + 1.1 * scale, node.z3d);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      hitboxInst.setMatrixAt(i, dummy.matrix);

      // Selection halo ring
      if (isSelected || isHighlighted || node.member.id === claimedMemberId) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.58 * scale, 0.075, 8, 28),
          new THREE.MeshBasicMaterial({
            color: isSelected ? "#FFF1B8" : isHighlighted ? "#FF9F1C" : "#5EEAD4"
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(node.x3d, node.y3d + 0.05, node.z3d);
        scene.add(ring);
      }

      // Character LOD: full customizable 3D character for <= 65 members OR focused/selected/highlighted/matched
      const showDetailedChar =
        !isSuperGrove ||
        node.subTreeId === activeDetailedTreeId ||
        isSelected ||
        isHighlighted ||
        (matchingIds !== null && matchingIds.has(node.member.id) && matchingIds.size <= 35);

      const app = resolveCharacterAppearance(node.member);
      if (showDetailedChar) {
        const charGroup = buildPorchCharacter(node.member);
        const charY = node.y3d + 0.12 * scale;
        charGroup.position.set(node.x3d + 0.25 * scale, charY, node.z3d + 0.78 * scale);
        charGroup.scale.setScalar(0.86 * scale);
        scene.add(charGroup);
        animatedCharacters.push({ group: charGroup, phase: i * 1.17, baseY: charY });

        // Hide simple instanced stand-in
        dummy.position.set(0, -9999, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        simpleBodyInst.setMatrixAt(i, dummy.matrix);
        simpleHeadInst.setMatrixAt(i, dummy.matrix);
      } else {
        dummy.position.set(node.x3d + 0.22, node.y3d + 0.44, node.z3d + 0.76);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.85 * scale);
        dummy.updateMatrix();
        simpleBodyInst.setMatrixAt(i, dummy.matrix);
        simpleBodyInst.setColorAt(i, new THREE.Color(app.primaryColor));

        dummy.position.set(node.x3d + 0.22, node.y3d + 0.86, node.z3d + 0.76);
        dummy.updateMatrix();
        simpleHeadInst.setMatrixAt(i, dummy.matrix);
        simpleHeadInst.setColorAt(i, new THREE.Color(app.skinTone));
      }
    });

    for (const inst of [
      deckInst,
      wallInst,
      roofInst,
      kalashInst,
      windowInst,
      lanternInst,
      hitboxInst,
      simpleBodyInst,
      simpleHeadInst
    ]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      scene.add(inst);
    }

    // === 6. PARENT BRANCHES, SPOUSE ROPE BRIDGES & GLOWING CROSS-TREE SKYBRIDGES ===
    const parentLineMat = new THREE.LineBasicMaterial({
      color: "#A87B4F",
      transparent: true,
      opacity: isSuperGrove ? 0.42 : 0.65
    });
    const spouseBridgeMat = new THREE.MeshStandardMaterial({ color: "#9C6639", roughness: 0.78 });
    const skybridgeMat = new THREE.MeshStandardMaterial({
      color: "#F0B94B",
      emissive: "#E88D2A",
      emissiveIntensity: 0.9,
      roughness: 0.35
    });

    const parentPts: number[] = [];

    for (const bridgeEdge of layout.crossTreeBridges) {
      const a = nodeById.get(bridgeEdge.fromId);
      const b = nodeById.get(bridgeEdge.toId);
      if (!a || !b) continue;
      const p1 = new THREE.Vector3(a.x3d, a.y3d + 0.35, a.z3d);
      const p2 = new THREE.Vector3(b.x3d, b.y3d + 0.35, b.z3d);
      const mid = p1.clone().lerp(p2, 0.5);
      mid.y = Math.max(p1.y, p2.y) + 2.8;
      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      const arch = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.22, 7, false), skybridgeMat);
      scene.add(arch);
    }

    for (const edge of layout.localSpouseEdges) {
      const a = nodeById.get(edge.fromId);
      const b = nodeById.get(edge.toId);
      if (!a || !b) continue;
      const p1 = new THREE.Vector3(a.x3d, a.y3d + 0.08, a.z3d);
      const p2 = new THREE.Vector3(b.x3d, b.y3d + 0.08, b.z3d);
      const mid = p1.clone().lerp(p2, 0.5);
      mid.y -= 0.22;
      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      const bridge = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.12, 5, false), spouseBridgeMat);
      scene.add(bridge);
    }

    for (const edge of layout.localParentChildEdges) {
      const a = nodeById.get(edge.fromId);
      const b = nodeById.get(edge.toId);
      if (!a || !b) continue;
      parentPts.push(a.x3d, a.y3d + 0.4, a.z3d, b.x3d, b.y3d + 0.1, b.z3d);
    }

    if (parentPts.length > 0) {
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(parentPts, 3));
      scene.add(new THREE.LineSegments(lineGeo, parentLineMat));
    }

    // === 7. DRIFTING FIREFLIES / GOLDEN POLLEN MOTES ===
    const fireflyCount = isSuperGrove ? 260 : 120;
    const ffPos = new Float32Array(fireflyCount * 3);
    const ffRand = createSeededRandom(999);
    for (let i = 0; i < fireflyCount; i++) {
      const a = ffRand() * Math.PI * 2;
      const r = Math.sqrt(ffRand()) * (groveR * 1.15);
      ffPos[i * 3] = Math.cos(a) * r;
      ffPos[i * 3 + 1] = 1.5 + ffRand() * 22;
      ffPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({
      color: "#FFE28A",
      size: isSuperGrove ? 0.55 : 0.36,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    scene.add(fireflies);

    // === 8. RAYCASTING FOR CLICK & HOVER ===
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getHitMemberId = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(hitboxInst, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        return layout.nodes[hits[0].instanceId]?.member.id ?? null;
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y) > 6) return;
      const hitId = getHitMemberId(ev);
      if (hitId) onSelectMemberRef.current(hitId);
    };
    const onPointerMove = (ev: PointerEvent) => {
      const hitId = getHitMemberId(ev);
      renderer.domElement.style.cursor = hitId ? "pointer" : "grab";
      setHoveredMemberId((prev) => (prev === hitId ? prev : hitId));
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    // === 9. ANIMATION LOOP (DAY/NIGHT CYCLE + CAMERA GLIDE + LOD LABELS) ===
    const clock = new THREE.Clock();
    let rafId = 0;
    let frameCount = 0;
    const projVec = new THREE.Vector3();

    const curZenith = SKY_PALETTES.sunset.zenith.clone();
    const curHorizon = SKY_PALETTES.sunset.horizon.clone();
    const curGround = SKY_PALETTES.sunset.groundGlow.clone();
    const curFog = SKY_PALETTES.sunset.fog.clone();
    const curSunCol = SKY_PALETTES.sunset.sunColor.clone();
    const curHemiSky = SKY_PALETTES.sunset.hemiSky.clone();
    const curHemiGround = SKY_PALETTES.sunset.hemiGround.clone();
    const curRimCol = SKY_PALETTES.sunset.rimColor.clone();

    const cycleOrder: Exclude<TimeOfDay, "auto">[] = ["dawn", "day", "sunset", "night"];

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      frameCount++;

      // Smooth Day / Night Cycle Interpolation
      const mode = timeOfDayRef.current;
      let targetA: SkyPalette;
      let targetB: SkyPalette;
      let blend = 0;

      if (mode === "auto") {
        // 48-second smooth full day-night cycle
        const phase = ((t * 0.083) % 4 + 4) % 4;
        const idxA = Math.floor(phase) % 4;
        const idxB = (idxA + 1) % 4;
        targetA = SKY_PALETTES[cycleOrder[idxA]];
        targetB = SKY_PALETTES[cycleOrder[idxB]];
        blend = phase - Math.floor(phase);
      } else {
        targetA = SKY_PALETTES[mode];
        targetB = targetA;
        blend = 0;
      }

      const lerpRate = Math.min(1, dt * 2.6);
      const goalZenith = targetA.zenith.clone().lerp(targetB.zenith, blend);
      const goalHorizon = targetA.horizon.clone().lerp(targetB.horizon, blend);
      const goalGround = targetA.groundGlow.clone().lerp(targetB.groundGlow, blend);
      const goalFog = targetA.fog.clone().lerp(targetB.fog, blend);
      const goalSunCol = targetA.sunColor.clone().lerp(targetB.sunColor, blend);
      const goalHemiSky = targetA.hemiSky.clone().lerp(targetB.hemiSky, blend);
      const goalHemiGround = targetA.hemiGround.clone().lerp(targetB.hemiGround, blend);
      const goalRimCol = targetA.rimColor.clone().lerp(targetB.rimColor, blend);

      curZenith.lerp(goalZenith, lerpRate);
      curHorizon.lerp(goalHorizon, lerpRate);
      curGround.lerp(goalGround, lerpRate);
      curFog.lerp(goalFog, lerpRate);
      curSunCol.lerp(goalSunCol, lerpRate);
      curHemiSky.lerp(goalHemiSky, lerpRate);
      curHemiGround.lerp(goalHemiGround, lerpRate);
      curRimCol.lerp(goalRimCol, lerpRate);

      skyMat.uniforms.uZenith.value.copy(curZenith);
      skyMat.uniforms.uHorizon.value.copy(curHorizon);
      skyMat.uniforms.uGround.value.copy(curGround);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.copy(curFog);

      const sunInt = THREE.MathUtils.lerp(targetA.sunIntensity, targetB.sunIntensity, blend);
      const hemiInt = THREE.MathUtils.lerp(targetA.hemiIntensity, targetB.hemiIntensity, blend);
      const rimInt = THREE.MathUtils.lerp(targetA.rimIntensity, targetB.rimIntensity, blend);
      const starOp = THREE.MathUtils.lerp(targetA.starOpacity, targetB.starOpacity, blend);
      const ffOp = THREE.MathUtils.lerp(targetA.fireflyOpacity, targetB.fireflyOpacity, blend);
      const winGlow = THREE.MathUtils.lerp(targetA.windowGlow, targetB.windowGlow, blend);
      const lanGlow = THREE.MathUtils.lerp(targetA.lanternGlow, targetB.lanternGlow, blend);
      const rtGlow = THREE.MathUtils.lerp(targetA.rootGlow, targetB.rootGlow, blend);
      const sunAngle = THREE.MathUtils.lerp(targetA.sunAngle, targetB.sunAngle, blend);

      sunLight.color.copy(curSunCol);
      sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, sunInt, lerpRate);
      hemiLight.color.copy(curHemiSky);
      hemiLight.groundColor.copy(curHemiGround);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, hemiInt, lerpRate);
      rimLight.color.copy(curRimCol);
      rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, rimInt, lerpRate);

      starMat.opacity = THREE.MathUtils.lerp(starMat.opacity, starOp, lerpRate);
      ffMat.opacity = THREE.MathUtils.lerp(ffMat.opacity, ffOp, lerpRate);
      windowMat.emissiveIntensity = THREE.MathUtils.lerp(windowMat.emissiveIntensity, winGlow, lerpRate);
      lanternMat.emissiveIntensity = THREE.MathUtils.lerp(lanternMat.emissiveIntensity, lanGlow, lerpRate);
      rootVeinMat.emissiveIntensity =
        THREE.MathUtils.lerp(rootVeinMat.emissiveIntensity, rtGlow, lerpRate) + Math.sin(t * 2.1) * 0.14;

      // Arc Sun & Crescent Moon across the sky dome
      const orbitDist = skyRadius * 0.84;
      const sunX = Math.cos(sunAngle) * orbitDist;
      const sunY = Math.sin(sunAngle) * orbitDist;
      sunGroup.position.set(sunX, sunY, -orbitDist * 0.28);
      sunGroup.visible = sunY > -orbitDist * 0.18;

      const moonX = Math.cos(sunAngle + Math.PI) * orbitDist;
      const moonY = Math.sin(sunAngle + Math.PI) * orbitDist;
      moonGroup.position.set(moonX, moonY, -orbitDist * 0.28);
      moonGroup.visible = moonY > -orbitDist * 0.15;

      sunLight.position.set(
        sunY > 0 ? sunX * 0.35 : moonX * 0.35,
        Math.max(18, Math.abs(sunY) * 0.4),
        orbitDist * 0.18
      );

      // Gentle sway on detailed porch characters + drifting fireflies
      for (const ch of animatedCharacters) {
        ch.group.position.y = ch.baseY + Math.sin(t * 2.0 + ch.phase) * 0.035;
        ch.group.rotation.y = Math.sin(t * 0.9 + ch.phase) * 0.18;
      }
      fireflies.rotation.y = t * 0.018;
      fireflies.position.y = Math.sin(t * 0.7) * 0.45;

      // Smooth camera glide
      if (camGoalRef.current) {
        camera.position.lerp(camGoalRef.current.pos, Math.min(1, dt * 4.5));
        controls.target.lerp(camGoalRef.current.target, Math.min(1, dt * 4.5));
        if (
          camera.position.distanceTo(camGoalRef.current.pos) < 0.25 &&
          controls.target.distanceTo(camGoalRef.current.target) < 0.25
        ) {
          camGoalRef.current = null;
        }
      }

      controls.autoRotate = autoRotateRef.current && !camGoalRef.current;
      controls.autoRotateSpeed = isSuperGrove ? 0.35 : 0.55;
      controls.update();

      renderer.render(scene, camera);

      // Project HUD labels & Courtyard Parivar Banners every 3rd frame
      if (frameCount % 3 === 0) {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;

        const nextBanners: BannerProjection[] = treeList.map((tree) => {
          projVec.set(tree.x, 0.9, tree.z);
          projVec.project(camera);
          const visible = projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05;
          return {
            subTree: tree.subTree,
            memberCount: tree.memberCount,
            x: (projVec.x * 0.5 + 0.5) * w,
            y: (-projVec.y * 0.5 + 0.5) * h,
            visible
          };
        });
        setBanners(nextBanners);

        // Nameplate LOD: prevent clutter on 500-member super-groves!
        const nextLabels: LabelProjection[] = [];
        const largeGrove = layout.nodes.length > 40;
        let shownCount = 0;

        for (const node of layout.nodes) {
          const isImportant =
            node.member.id === selectedMemberId ||
            node.member.id === hoveredMemberId ||
            highlightedIds.has(node.member.id) ||
            (matchingIds !== null && matchingIds.has(node.member.id));

          if (largeGrove && !isImportant) {
            if (focusedSubTreeId === "all") continue;
            if (node.subTreeId !== focusedSubTreeId || shownCount >= 34) continue;
          }

          projVec.set(node.x3d, node.y3d + 2.6, node.z3d);
          projVec.project(camera);
          const visible = projVec.z < 1 && projVec.x > -0.98 && projVec.x < 0.98 && projVec.y > -0.98 && projVec.y < 0.98;
          if (!visible) continue;
          shownCount++;
          nextLabels.push({
            id: node.member.id,
            x: (projVec.x * 0.5 + 0.5) * w,
            y: (-projVec.y * 0.5 + 0.5) * h,
            visible: true,
            member: node.member,
            subTreeAccent: subTreeAccentMap.get(node.subTreeId) || "#D4942A"
          });
        }
        setLabels(nextLabels);
      }
    };

    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      controls.dispose();
      renderer.dispose();
    };
  }, [
    layout,
    selectedMemberId,
    focusedSubTreeId,
    claimedMemberId,
    highlightedIds,
    matchingIds
  ]);

  const timeModes: { id: TimeOfDay; label: string; icon: React.ReactNode }[] = [
    { id: "dawn", label: "Dawn", icon: <Sunrise className="w-3.5 h-3.5" /> },
    { id: "day", label: "Day", icon: <Sun className="w-3.5 h-3.5" /> },
    { id: "sunset", label: "Sunset", icon: <Sunset className="w-3.5 h-3.5" /> },
    { id: "night", label: "Night", icon: <Moon className="w-3.5 h-3.5" /> },
    { id: "auto", label: "Auto", icon: <Clock className="w-3.5 h-3.5" /> }
  ];

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full" />

      {/* Courtyard Parivar Banners */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {banners.map(
          (b) =>
            b.visible && (
              <button
                key={b.subTree.id}
                type="button"
                onClick={() => onFocusSubTree(b.subTree.id)}
                style={{
                  transform: `translate(-50%, -50%) translate(${b.x}px, ${b.y}px)`,
                  borderColor: b.subTree.accentColor
                }}
                className={`pointer-events-auto absolute left-0 top-0 rounded-full border-2 px-3 py-1 text-[11px] font-bold shadow-lg backdrop-blur-md transition hover:scale-105 cursor-pointer ${
                  focusedSubTreeId === b.subTree.id
                    ? "bg-[#2C1810]/95 text-[#FFF4D6] ring-2 ring-[#F0B94B]/70"
                    : "bg-[#1A1020]/85 text-[#FAF3E6]/95"
                }`}
              >
                <span>{b.subTree.name}</span>
                <span className="ml-1.5 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  {b.memberCount}
                </span>
              </button>
            )
        )}

        {/* Member Treehouse Nameplates (LOD-managed) */}
        {labels.map((lbl) => {
          const isSelected = lbl.id === selectedMemberId;
          const isHovered = lbl.id === hoveredMemberId;
          const birthYear = extractBirthYear(lbl.member.birthDate);
          const deceased = isMemberDeceased(lbl.member);
          return (
            <button
              key={lbl.id}
              type="button"
              onClick={() => onSelectMember(lbl.id)}
              style={{
                transform: `translate(-50%, -100%) translate(${lbl.x}px, ${lbl.y}px)`
              }}
              className={`pointer-events-auto absolute left-0 top-0 rounded-lg border px-2 py-0.5 text-[10px] font-semibold shadow-md backdrop-blur-sm transition cursor-pointer ${
                isSelected || isHovered
                  ? "z-20 border-[#F5CE75] bg-[#2C1810]/95 text-[#FFF6DC] scale-105"
                  : "z-10 border-[#D4942A]/45 bg-[#170F1E]/82 text-[#FAF3E6]/90 hover:border-[#F0B94B]"
              }`}
            >
              <span className="whitespace-nowrap">
                {deceased ? "🪔 " : ""}
                {lbl.member.fullName}
              </span>
              {birthYear && (
                <span className="ml-1 text-[9px] text-[#E6C687]/80">({birthYear})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Top-Right Time-of-Day Pill (Day / Night Cycle) */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-1 rounded-full border border-[#D4942A]/40 bg-[#170F1E]/85 p-1 backdrop-blur-md shadow-xl">
        {timeModes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setTimeOfDay(m.id)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              timeOfDay === m.id
                ? "bg-gradient-to-r from-[#D4942A] to-[#B84A27] text-white shadow-sm"
                : "text-[#E6C687]/80 hover:bg-white/10 hover:text-white"
            }`}
            title={`Switch sky to ${m.label}`}
          >
            {m.icon}
            <span className="hidden sm:inline">{m.label}</span>
          </button>
        ))}
      </div>

      {/* Bottom Camera & Super-Grove Map HUD */}
      <div className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#D4942A]/40 bg-[#170F1E]/88 px-3 py-1.5 backdrop-blur-md shadow-2xl">
        <button
          type="button"
          onClick={handleResetView}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-[#F5CE75] hover:bg-white/10 transition cursor-pointer"
          title="Show all trees"
        >
          <Compass className="w-3.5 h-3.5" />
          All Trees
        </button>

        <button
          type="button"
          onClick={handleToggleTopDown}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
            isTopDown
              ? "bg-gradient-to-r from-[#1F6E6C] to-[#2E9490] text-white shadow"
              : "text-[#E6C687] hover:bg-white/10"
          }`}
          title="Fly straight overhead for an aerial Top-Down Super-Tree Map shot"
        >
          <MapIcon className="w-3.5 h-3.5" />
          Top-Down Map
        </button>

        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
            autoRotate
              ? "bg-[#D4942A]/25 text-[#F5CE75]"
              : "text-[#E6C687]/75 hover:bg-white/10"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {autoRotate ? "Orbiting" : "Paused"}
        </button>

        <div className="h-4 w-px bg-[#D4942A]/30" />

        <button
          type="button"
          onClick={() => handleZoom(0.76)}
          className="rounded-full p-1.5 text-[#E6C687] hover:bg-white/10 transition cursor-pointer"
          title="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleZoom(1.32)}
          className="rounded-full p-1.5 text-[#E6C687] hover:bg-white/10 transition cursor-pointer"
          title="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          className="rounded-full p-1.5 text-[#E6C687] hover:bg-white/10 transition cursor-pointer"
          title="Reset camera"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
