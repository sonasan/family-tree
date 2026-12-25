import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { formatLifeSpan, getInitials } from "../../shared/genealogy.js";
import type { ComputedTreeLayout } from "../../shared/types.js";

interface TreeView2DProps {
  layout: ComputedTreeLayout;
  selectedMemberId: string | null;
  claimedMemberId?: string;
  highlightedIds: Set<string>;
  matchingIds: Set<string> | null;
  drawerOpen?: boolean;
  onSelectMember: (memberId: string) => void;
}

const CARD_W = 214;
const CARD_H = 114;

/** Builds a filled organic tapered wooden branch ribbon curving upward from (x1,y1) to (x2,y2) */
function buildTaperedBranchPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  wStart: number,
  wEnd: number
): string {
  const midY = (y1 + y2) / 2;
  const cx1 = x1 + (x2 - x1) * 0.16;
  const cy1 = midY + 24;
  const cx2 = x2 - (x2 - x1) * 0.16;
  const cy2 = midY - 24;

  // Left edge going up, right edge coming back down
  return [
    `M ${x1 - wStart} ${y1}`,
    `C ${cx1 - wStart * 0.72} ${cy1}, ${cx2 - wEnd * 1.15} ${cy2}, ${x2 - wEnd} ${y2}`,
    `L ${x2 + wEnd} ${y2}`,
    `C ${cx2 + wEnd * 1.15} ${cy2}, ${cx1 + wStart * 0.72} ${cy1}, ${x1 + wStart} ${y1}`,
    "Z"
  ].join(" ");
}

export function TreeView2D({
  layout,
  selectedMemberId,
  claimedMemberId,
  highlightedIds,
  matchingIds,
  drawerOpen = false,
  onSelectMember
}: TreeView2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.85 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  const fitToView = (isDrawerOpen = drawerOpen) => {
    const el = containerRef.current;
    if (!el || layout.nodes.length === 0) return;
    const rawW = el.clientWidth || 1000;
    const ch = el.clientHeight || 650;
    const rightInset = isDrawerOpen && rawW > 768 ? 420 : 0;
    const cw = Math.max(360, rawW - rightInset);
    const bw = Math.max(layout.bounds2d.width, 520);
    const bh = Math.max(layout.bounds2d.height, 420);
    const scale = Math.min(1.02, Math.max(0.36, Math.min((cw - 72) / bw, (ch - 72) / bh)));
    const centerX = (layout.bounds2d.minX + layout.bounds2d.maxX) / 2;
    const centerY = (layout.bounds2d.minY + layout.bounds2d.maxY) / 2;
    setTransform({
      x: cw / 2 - centerX * scale,
      y: ch / 2 - centerY * scale,
      scale
    });
  };

  useEffect(() => {
    fitToView(drawerOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.nodes.length, drawerOpen]);

  // Compute organic canopy foliage clouds & trunk anchor coordinates
  const treeArt = useMemo(() => {
    if (layout.nodes.length === 0) return null;
    const minGen = layout.generations[0] ?? 1;
    const gen1Nodes = layout.nodes.filter((n) => n.member.generation === minGen);
    const trunkX =
      gen1Nodes.length > 0
        ? gen1Nodes.reduce((s, n) => s + n.x2d, 0) / gen1Nodes.length
        : 0;
    const baseY = Math.max(...layout.nodes.map((n) => n.y2d));
    const topY = Math.min(...layout.nodes.map((n) => n.y2d));
    const minX = Math.min(...layout.nodes.map((n) => n.x2d));
    const maxX = Math.max(...layout.nodes.map((n) => n.x2d));

    // Painterly canopy foliage puffs behind upper generations
    const clouds: { cx: number; cy: number; rx: number; ry: number; fill: string; opacity: number }[] = [];
    const upperNodes = layout.nodes.filter((n) => n.member.generation > minGen);
    upperNodes.forEach((n, idx) => {
      const tones = ["#1A4D3E", "#246642", "#356E44", "#2A5E42"];
      clouds.push({
        cx: n.x2d + (idx % 2 === 0 ? -38 : 38),
        cy: n.y2d - 36,
        rx: 155 + (idx % 3) * 28,
        ry: 105 + (idx % 2) * 22,
        fill: tones[idx % tones.length],
        opacity: 0.36
      });
    });

    // Grand overarching canopy crown clouds
    const span = Math.max(520, maxX - minX + 340);
    const crownCount = 7;
    for (let i = 0; i < crownCount; i++) {
      const t = i / (crownCount - 1);
      const cx = minX - 140 + t * span;
      const arch = Math.sin(t * Math.PI) * 95;
      clouds.push({
        cx,
        cy: topY - 45 - arch * 0.45,
        rx: 195,
        ry: 125,
        fill: i % 2 === 0 ? "#1F5A41" : "#2D6D47",
        opacity: 0.32
      });
    }

    // Scattered sunlit marigold blossoms & golden peepal leaves in the canopy
    const blossoms: { x: number; y: number; r: number; gold: boolean }[] = [];
    for (let i = 0; i < 28; i++) {
      const frac = ((i * 37) % 100) / 100;
      const x = minX - 160 + frac * (span + 60);
      const y = topY - 125 + (((i * 53) % 100) / 100) * Math.max(240, baseY - topY - 60);
      blossoms.push({ x, y, r: 3.5 + (i % 3) * 1.8, gold: i % 3 !== 0 });
    }

    return { trunkX, baseY, topY, gen1Nodes, clouds, blossoms };
  }, [layout]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setTransform((prev) => ({
      ...prev,
      scale: Math.min(1.9, Math.max(0.3, prev.scale * factor))
    }));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-member-card]")) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, tx: transform.x, ty: transform.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setTransform((prev) => ({
      ...prev,
      x: dragStart.current.tx + dx,
      y: dragStart.current.ty + dy
    }));
  };

  const handlePointerUp = () => setDragging(false);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`relative flex-1 w-full h-full overflow-hidden haveli-pattern select-none ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      }`}
    >
      {/* Transformed Illustrated Tree Stage */}
      <div
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          transformOrigin: "0 0"
        }}
        className="absolute top-0 left-0"
      >
        {/* Illustrated SVG Tree of Life Layer */}
        <svg
          className="overflow-visible pointer-events-none absolute top-0 left-0"
          width="1"
          height="1"
        >
          <defs>
            <linearGradient id="samajBarkGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3B2013" />
              <stop offset="45%" stopColor="#6D432A" />
              <stop offset="100%" stopColor="#341B0F" />
            </linearGradient>
            <linearGradient id="samajBranchGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#5C3620" />
              <stop offset="100%" stopColor="#835334" />
            </linearGradient>
            <radialGradient id="samajCanopyGlow" cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#F0B94B" stopOpacity="0.16" />
              <stop offset="55%" stopColor="#256B44" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#140D19" stopOpacity="0" />
            </radialGradient>
            <filter id="softCanopyBlur" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="18" />
            </filter>
          </defs>

          {treeArt && (
            <>
              {/* Warm sunlit halo behind the entire canopy */}
              <ellipse
                cx={treeArt.trunkX}
                cy={(treeArt.topY + treeArt.baseY) / 2 - 60}
                rx={Math.max(480, layout.bounds2d.width * 0.56)}
                ry={Math.max(320, (treeArt.baseY - treeArt.topY) * 0.68)}
                fill="url(#samajCanopyGlow)"
              />

              {/* Painterly Layered Canopy Foliage Clouds */}
              <g filter="url(#softCanopyBlur)">
                {treeArt.clouds.map((c, idx) => (
                  <ellipse
                    key={idx}
                    cx={c.cx}
                    cy={c.cy}
                    rx={c.rx}
                    ry={c.ry}
                    fill={c.fill}
                    fillOpacity={c.opacity}
                  />
                ))}
              </g>

              {/* Crisp Stylized Peepal Leaves & Marigold Canopy Blossoms */}
              <g>
                {treeArt.blossoms.map((b, idx) => (
                  <circle
                    key={idx}
                    cx={b.x}
                    cy={b.y}
                    r={b.r}
                    fill={b.gold ? "#F0B94B" : "#5FA86B"}
                    fillOpacity={b.gold ? 0.45 : 0.4}
                  />
                ))}
              </g>

              {/* Grounded Chabutra Earth Base & Mandala Rings */}
              <g transform={`translate(${treeArt.trunkX}, ${treeArt.baseY + 245})`}>
                <ellipse
                  cx="0"
                  cy="16"
                  rx="360"
                  ry="42"
                  fill="#231629"
                  stroke="#D4942A"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />
                <ellipse
                  cx="0"
                  cy="12"
                  rx="275"
                  ry="28"
                  fill="#1E3524"
                  fillOpacity="0.8"
                  stroke="#D4942A"
                  strokeOpacity="0.3"
                  strokeDasharray="6 5"
                />
                <text
                  x="0"
                  y="44"
                  textAnchor="middle"
                  fill="#E6C687"
                  fillOpacity="0.6"
                  fontSize="11"
                  fontFamily="Cinzel, serif"
                  letterSpacing="3"
                >
                  VATA VRIKSHA · ROOTS OF THE SAMAJ
                </text>
              </g>

              {/* Sculpted Banyan Trunk & Gnarled Spreading Roots */}
              <g>
                {/* Main Trunk */}
                <path
                  d={`M ${treeArt.trunkX - 58} ${treeArt.baseY + 242}
                      C ${treeArt.trunkX - 42} ${treeArt.baseY + 175}, ${treeArt.trunkX - 38} ${treeArt.baseY + 115}, ${treeArt.trunkX - 30} ${treeArt.baseY + 55}
                      L ${treeArt.trunkX + 30} ${treeArt.baseY + 55}
                      C ${treeArt.trunkX + 38} ${treeArt.baseY + 115}, ${treeArt.trunkX + 42} ${treeArt.baseY + 175}, ${treeArt.trunkX + 58} ${treeArt.baseY + 242}
                      Z`}
                  fill="url(#samajBarkGrad)"
                  stroke="#2A150B"
                  strokeWidth="2"
                />
                {/* Glowing Golden Heartwood Sap Vein inside Trunk */}
                <path
                  d={`M ${treeArt.trunkX} ${treeArt.baseY + 240} Q ${treeArt.trunkX - 10} ${treeArt.baseY + 150}, ${treeArt.trunkX} ${treeArt.baseY + 60}`}
                  fill="none"
                  stroke="#F0B94B"
                  strokeOpacity="0.45"
                  strokeWidth="2.5"
                />
                {/* Spreading Left & Right Gnarled Roots */}
                {[
                  { dx: -250, dy: 254, w: 18 },
                  { dx: -165, dy: 262, w: 22 },
                  { dx: -80, dy: 268, w: 16 },
                  { dx: 80, dy: 268, w: 16 },
                  { dx: 165, dy: 262, w: 22 },
                  { dx: 250, dy: 254, w: 18 }
                ].map((r, i) => (
                  <path
                    key={i}
                    d={`M ${treeArt.trunkX + (r.dx < 0 ? -24 : 24)} ${treeArt.baseY + 210}
                        Q ${treeArt.trunkX + r.dx * 0.55} ${treeArt.baseY + 225}, ${treeArt.trunkX + r.dx} ${treeArt.baseY + r.dy}
                        Q ${treeArt.trunkX + r.dx * 0.52} ${treeArt.baseY + 244}, ${treeArt.trunkX + (r.dx < 0 ? -10 : 10)} ${treeArt.baseY + 248} Z`}
                    fill="url(#samajBarkGrad)"
                    stroke="#2A150B"
                    strokeWidth="1.2"
                  />
                ))}

                {/* Primary Boughs from Trunk Crown up to Gen 1 Founders */}
                {treeArt.gen1Nodes.map((n) => (
                  <path
                    key={`bough-${n.member.id}`}
                    d={buildTaperedBranchPath(
                      treeArt.trunkX,
                      treeArt.baseY + 72,
                      n.x2d,
                      n.y2d + CARD_H / 2 - 6,
                      22,
                      10
                    )}
                    fill="url(#samajBranchGrad)"
                    stroke="#331A0E"
                    strokeWidth="1.4"
                  />
                ))}
              </g>
            </>
          )}

          {/* Subtle Generation Labels on Left Edge */}
          {layout.generations.map((gen, idx) => {
            const y = (layout.generations.length - 1 - idx) * 235;
            return (
              <g key={gen}>
                <text
                  x={layout.bounds2d.minX + 18}
                  y={y + 4}
                  fill="#E6C687"
                  fillOpacity="0.45"
                  fontSize="11"
                  fontFamily="Cinzel, serif"
                  letterSpacing="2"
                >
                  GEN {gen}
                </text>
              </g>
            );
          })}

          {/* Tapered Curved Wooden Branches from Parents Upward to Children */}
          {layout.parentChildEdges.map((edge) => {
            const parent = layout.nodeMap[edge.fromId];
            const child = layout.nodeMap[edge.toId];
            if (!parent || !child) return null;
            const isPath = highlightedIds.has(edge.fromId) && highlightedIds.has(edge.toId);
            const x1 = parent.x2d;
            const y1 = parent.y2d - CARD_H / 2 + 8;
            const x2 = child.x2d;
            const y2 = child.y2d + CARD_H / 2 - 8;
            const genThickness = Math.max(4.5, 11.5 - (parent.member.generation - 1) * 2.1);
            const branchD = buildTaperedBranchPath(x1, y1, x2, y2, genThickness, genThickness * 0.45);

            const midY = (y1 + y2) / 2;
            const centerCurve = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

            return (
              <g key={edge.id}>
                <path
                  d={branchD}
                  fill={isPath ? "#D4942A" : "url(#samajBranchGrad)"}
                  fillOpacity={isPath ? 0.95 : 0.88}
                  stroke={isPath ? "#FFE082" : "#2D170C"}
                  strokeWidth={isPath ? 1.8 : 1.1}
                />
                {isPath && (
                  <path
                    d={centerCurve}
                    fill="none"
                    stroke="#FFF0B3"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}

          {/* Spouse Crimson & Gold Woven Marriage Vines */}
          {layout.spouseEdges.map((edge) => {
            const a = layout.nodeMap[edge.fromId];
            const b = layout.nodeMap[edge.toId];
            if (!a || !b) return null;
            const mx = (a.x2d + b.x2d) / 2;
            const my = (a.y2d + b.y2d) / 2;
            return (
              <g key={edge.id}>
                <path
                  d={`M ${a.x2d} ${a.y2d} Q ${mx} ${my - 14}, ${b.x2d} ${b.y2d}`}
                  fill="none"
                  stroke="#C53B3C"
                  strokeWidth="3.2"
                  strokeOpacity="0.9"
                />
                <path
                  d={`M ${a.x2d} ${a.y2d} Q ${mx} ${my + 12}, ${b.x2d} ${b.y2d}`}
                  fill="none"
                  stroke="#F0B94B"
                  strokeWidth="1.6"
                  strokeOpacity="0.85"
                />
                <polygon
                  points={`${mx},${my - 8} ${mx + 8},${my} ${mx},${my + 8} ${mx - 8},${my}`}
                  fill="#F0B94B"
                  stroke="#9E2A2B"
                  strokeWidth="1.6"
                />
              </g>
            );
          })}
        </svg>

        {/* Member Parchment Medallion Cards */}
        {layout.nodes.map((node) => {
          const m = node.member;
          const isSelected = m.id === selectedMemberId;
          const isClaimed = m.id === claimedMemberId;
          const isHighlighted = highlightedIds.has(m.id);
          const isDimmed = matchingIds !== null && !matchingIds.has(m.id);

          return (
            <button
              key={m.id}
              type="button"
              data-member-card="true"
              onClick={() => onSelectMember(m.id)}
              style={{
                width: CARD_W,
                height: CARD_H,
                left: node.x2d - CARD_W / 2,
                top: node.y2d - CARD_H / 2
              }}
              className={`absolute text-left rounded-2xl p-3 transition-all cursor-pointer parchment-card ${
                isSelected
                  ? "ring-4 ring-[#F0B94B] scale-[1.04] z-20"
                  : isHighlighted
                    ? "ring-3 ring-[#C53B3C] z-10"
                    : "hover:scale-[1.02] hover:ring-2 hover:ring-[#D4942A]"
              } ${isDimmed ? "opacity-30" : "opacity-100"}`}
            >
              <div className="flex items-start gap-2.5 h-full">
                <div
                  className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-sm font-heritage font-bold text-[#FAF3E6] border-2 border-[#D4942A] shadow"
                  style={{ backgroundColor: m.avatarColor }}
                >
                  {getInitials(m.fullName)}
                </div>

                <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
                  <div>
                    <div className="font-heritage text-[13px] font-bold text-[#2E1A0E] truncate">
                      {m.fullName}
                    </div>
                    {m.gujaratiName && (
                      <div className="font-gujarati text-[11px] text-[#9E2A2B] truncate leading-tight mt-0.5">
                        {m.gujaratiName}
                      </div>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[11px] font-medium text-[#5E3F27]">
                      {formatLifeSpan(m)}
                    </div>
                    {m.birthPlace && (
                      <div className="text-[10px] text-[#7A5335] flex items-center gap-1 truncate">
                        <MapPin className="w-2.5 h-2.5 shrink-0 text-[#9E2A2B]" />
                        <span className="truncate">{m.birthPlace}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {isClaimed && (
                <span className="absolute -top-2.5 right-3 rounded-full bg-[#1F6E6C] text-[#FAF3E6] text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 shadow">
                  You
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 2D Controls */}
      <div className="absolute bottom-5 left-5 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() =>
            setTransform((p) => ({ ...p, scale: Math.min(1.9, p.scale * 1.18) }))
          }
          className="rounded-xl p-2 bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            setTransform((p) => ({ ...p, scale: Math.max(0.3, p.scale * 0.84) }))
          }
          className="rounded-xl p-2 bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => fitToView(drawerOpen)}
          className="rounded-xl px-3 py-2 text-xs bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md flex items-center gap-1.5 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Fit Tree
        </button>
      </div>

      <div className="hidden sm:flex absolute bottom-5 right-5 z-10 rounded-xl bg-[#170F1E]/85 border border-[#D4942A]/30 backdrop-blur-md px-3.5 py-2 text-[11px] text-[#E6C687]/85 items-center gap-4">
        <span className="font-heritage text-[#F0B94B]">Illustrated Tree of Life</span>
        <span>Drag to pan · Scroll to zoom</span>
      </div>
    </div>
  );
}
