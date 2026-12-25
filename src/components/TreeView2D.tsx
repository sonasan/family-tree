import React, { useEffect, useRef, useState } from "react";
import { MapPin, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { formatLifeSpan, getInitials } from "../../shared/genealogy.js";
import type { ComputedTreeLayout } from "../../shared/types.js";

interface TreeView2DProps {
  layout: ComputedTreeLayout;
  selectedMemberId: string | null;
  claimedMemberId?: string;
  highlightedIds: Set<string>;
  matchingIds: Set<string> | null;
  onSelectMember: (memberId: string) => void;
}

const CARD_W = 214;
const CARD_H = 114;

export function TreeView2D({
  layout,
  selectedMemberId,
  claimedMemberId,
  highlightedIds,
  matchingIds,
  onSelectMember
}: TreeView2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.92 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  const fitToView = () => {
    const el = containerRef.current;
    if (!el || layout.nodes.length === 0) return;
    const cw = el.clientWidth || 1000;
    const ch = el.clientHeight || 650;
    const bw = Math.max(layout.bounds2d.width, 400);
    const bh = Math.max(layout.bounds2d.height, 300);
    const scale = Math.min(1.08, Math.max(0.42, Math.min((cw - 96) / bw, (ch - 96) / bh)));
    const centerX = (layout.bounds2d.minX + layout.bounds2d.maxX) / 2;
    const centerY = (layout.bounds2d.minY + layout.bounds2d.maxY) / 2;
    setTransform({
      x: cw / 2 - centerX * scale,
      y: ch / 2 - centerY * scale,
      scale
    });
  };

  useEffect(() => {
    fitToView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.nodes.length]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setTransform((prev) => ({
      ...prev,
      scale: Math.min(1.9, Math.max(0.32, prev.scale * factor))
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
      {/* Transformed Stage */}
      <div
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          transformOrigin: "0 0"
        }}
        className="absolute top-0 left-0"
      >
        {/* SVG Edges Layer */}
        <svg
          className="overflow-visible pointer-events-none absolute top-0 left-0"
          width="1"
          height="1"
        >
          {/* Generation subtle horizontal bands */}
          {layout.generations.map((gen, idx) => {
            const y = idx * 235;
            return (
              <g key={gen}>
                <line
                  x1={layout.bounds2d.minX - 60}
                  y1={y}
                  x2={layout.bounds2d.maxX + 60}
                  y2={y}
                  stroke="#D4942A"
                  strokeOpacity="0.11"
                  strokeDasharray="6 6"
                />
                <text
                  x={layout.bounds2d.minX - 48}
                  y={y - 12}
                  fill="#E6C687"
                  fillOpacity="0.45"
                  fontSize="11"
                  fontFamily="Cinzel, serif"
                  letterSpacing="2"
                >
                  GENERATION {gen}
                </text>
              </g>
            );
          })}

          {/* Parent-Child Golden Bezier Paths */}
          {layout.parentChildEdges.map((edge) => {
            const a = layout.nodeMap[edge.fromId];
            const b = layout.nodeMap[edge.toId];
            if (!a || !b) return null;
            const isPath = highlightedIds.has(edge.fromId) && highlightedIds.has(edge.toId);
            const x1 = a.x2d;
            const y1 = a.y2d + CARD_H / 2;
            const x2 = b.x2d;
            const y2 = b.y2d - CARD_H / 2;
            const midY = (y1 + y2) / 2;
            const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
            return (
              <path
                key={edge.id}
                d={d}
                fill="none"
                stroke={isPath ? "#F0B94B" : "#D4942A"}
                strokeWidth={isPath ? 3.5 : 2}
                strokeOpacity={isPath ? 0.98 : 0.55}
              />
            );
          })}

          {/* Spouse Sindoor Marriage Connectors */}
          {layout.spouseEdges.map((edge) => {
            const a = layout.nodeMap[edge.fromId];
            const b = layout.nodeMap[edge.toId];
            if (!a || !b) return null;
            const mx = (a.x2d + b.x2d) / 2;
            const my = (a.y2d + b.y2d) / 2;
            return (
              <g key={edge.id}>
                <line
                  x1={a.x2d}
                  y1={a.y2d}
                  x2={b.x2d}
                  y2={b.y2d}
                  stroke="#C53B3C"
                  strokeWidth="3"
                  strokeOpacity="0.85"
                />
                <polygon
                  points={`${mx},${my - 7} ${mx + 7},${my} ${mx},${my + 7} ${mx - 7},${my}`}
                  fill="#F0B94B"
                  stroke="#9E2A2B"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        {/* Member Parchment Cards */}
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
                {/* Medallion Initials */}
                <div
                  className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-sm font-heritage font-bold text-[#FAF3E6] border-2 border-[#D4942A] shadow"
                  style={{ backgroundColor: m.avatarColor }}
                >
                  {getInitials(m.fullName)}
                </div>

                {/* Details */}
                <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-heritage text-[13px] font-bold text-[#2E1A0E] truncate">
                        {m.fullName}
                      </span>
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
            setTransform((p) => ({ ...p, scale: Math.max(0.32, p.scale * 0.84) }))
          }
          className="rounded-xl p-2 bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={fitToView}
          className="rounded-xl px-3 py-2 text-xs bg-[#170F1E]/85 border border-[#D4942A]/35 text-[#E6C687] hover:text-white backdrop-blur-md flex items-center gap-1.5 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Fit Tree
        </button>
      </div>

      <div className="hidden sm:flex absolute bottom-5 right-5 z-10 rounded-xl bg-[#170F1E]/85 border border-[#D4942A]/30 backdrop-blur-md px-3.5 py-2 text-[11px] text-[#E6C687]/85 items-center gap-4">
        <span>Drag to pan · Scroll to zoom</span>
      </div>
    </div>
  );
}
