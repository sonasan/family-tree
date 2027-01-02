import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Plus, ZoomIn, ZoomOut } from "lucide-react";
import { CARD_H, CARD_W, computeFamilyChart, type ChartNode, type ChartRepeat } from "../../shared/familyChart.js";
import { formatLifeSpan, getInitials, isMemberDeceased } from "../../shared/genealogy.js";
import type { MemberNode, RelationType, SubTree } from "../../shared/types.js";

interface TreeView2DProps {
  members: MemberNode[];
  subTrees: SubTree[];
  selectedMemberId: string | null;
  focusedSubTreeId: string | "all";
  claimedMemberId?: string;
  highlightedIds: Set<string>;
  matchingIds: Set<string> | null;
  photoUrl: (photo?: string) => string | undefined;
  drawerOpen: boolean;
  onSelectMember: (memberId: string) => void;
  onAddRelative: (relation: RelationType) => void;
}

interface View {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.03;
const MAX_SCALE = 2;
const DRAWER_W = 410;
const TOP_INSET = 64;
const LEGEND_H = 128;
const PHONE_W = 640;
/** The round photo on each card */
const PHOTO_R = 21;
const PHOTO_X = 29;
const TEXT_X = PHOTO_X + PHOTO_R + 8;

const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
const shorten = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export function TreeView2D({
  members,
  subTrees,
  selectedMemberId,
  focusedSubTreeId,
  claimedMemberId,
  highlightedIds,
  matchingIds,
  photoUrl,
  drawerOpen,
  onSelectMember,
  onAddRelative
}: TreeView2DProps) {
  const chart = useMemo(() => computeFamilyChart(members, subTrees), [members, subTrees]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 0.5 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);

  /** The part of the canvas not covered by the switcher bar, key or profile drawer. */
  const freeArea = useCallback(() => {
    const el = svgRef.current;
    const w = el?.clientWidth || 1000;
    const h = el?.clientHeight || 650;
    const covered = drawerOpen && w > DRAWER_W * 1.6 ? DRAWER_W : 0;
    return { w: w - covered, h: h - TOP_INSET - (w >= PHONE_W ? LEGEND_H : 0) };
  }, [drawerOpen]);

  const fit = useCallback(
    (treeId: string | "all") => {
      const tree = chart.trees.find((t) => t.subTree.id === treeId);
      const box = tree ?? { x: 0, y: 0, width: chart.width, height: chart.height };
      if (!box.width || !box.height) return;
      const { w, h } = freeArea();
      const scale = clampScale(Math.min((w - 48) / box.width, (h - 48) / box.height, 1.1));
      setView({
        scale,
        x: w / 2 - (box.x + box.width / 2) * scale,
        y: TOP_INSET + h / 2 - (box.y + box.height / 2) * scale
      });
    },
    [chart, freeArea]
  );

  // Refit when the user picks a tree, not on every live update from relatives.
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const opened = useRef(false);
  useEffect(() => {
    const firstOpen = !opened.current;
    opened.current = true;
    const width = svgRef.current?.clientWidth ?? 0;
    const main = chart.trees[0];
    if (firstOpen && main && width > 0 && width < PHONE_W) {
      // A whole tree is unreadable on a phone: start at the eldest couple instead.
      const top = chart.nodes.filter((n) => n.subTreeId === main.subTree.id);
      const firstRow = Math.min(...top.map((n) => n.y));
      const elders = top.filter((n) => n.y === firstRow);
      const centre = elders.length
        ? elders.reduce((s, n) => s + n.x, 0) / elders.length
        : main.x + main.width / 2;
      const scale = 0.7;
      setView({ scale, x: width / 2 - centre * scale, y: TOP_INSET + 12 - main.y * scale });
      return;
    }
    fitRef.current(focusedSubTreeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedSubTreeId]);

  const centreOn = (node: ChartNode) => {
    const { w, h } = freeArea();
    setView((v) => {
      const scale = Math.max(v.scale, 0.75);
      return {
        scale,
        x: w / 2 - node.x * scale,
        y: TOP_INSET + h / 2 - (node.y + CARD_H / 2) * scale
      };
    });
  };

  const selected = selectedMemberId ? chart.nodeById.get(selectedMemberId) : undefined;
  useEffect(() => {
    if (selected) centreOn(selected);
    // Only when the selection or its place in the chart changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMemberId, selected?.x, selected?.y]);

  const zoomAt = (px: number, py: number, factor: number) =>
    setView((v) => {
      const scale = clampScale(v.scale * factor);
      const k = scale / v.scale;
      return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });

  const zoomCentre = (factor: number) => {
    const { w, h } = freeArea();
    zoomAt(w / 2, TOP_INSET + h / 2, factor);
  };

  // React attaches wheel listeners as passive, which would let the page scroll.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (pointers.current.size === 0) moved.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    if (!moved.current && Math.hypot(dx, dy) < 5) return;
    if (!moved.current) {
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (others.length === 0) {
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      return;
    }
    const anchor = others[0][1];
    const before = Math.hypot(last.x - anchor.x, last.y - anchor.y);
    const after = Math.hypot(e.clientX - anchor.x, e.clientY - anchor.y);
    const r = e.currentTarget.getBoundingClientRect();
    if (before > 0) zoomAt(anchor.x - r.left, anchor.y - r.top, after / before);
  };

  const handlePointerEnd = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  /** Selects someone and moves to their own card, even if they were already selected. */
  const goTo = (id: string) => {
    const node = chart.nodeById.get(id);
    if (node) centreOn(node);
    onSelectMember(id);
  };

  /** Makes an SVG group work as a button, without reacting to the end of a drag. */
  const button = (label: string, act: () => void) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": label,
    onClick: () => {
      if (!moved.current) act();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        act();
      }
    }
  });

  const isLit = (fromIds: string[], toId: string) =>
    highlightedIds.has(toId) && fromIds.some((id) => highlightedIds.has(id));
  const links = useMemo(
    () =>
      // Marriage lines cover the start of the line to the children.
      [...chart.links].sort(
        (a, b) =>
          Number(a.kind !== "child") - Number(b.kind !== "child") ||
          Number(isLit(a.fromIds, a.toId)) - Number(isLit(b.fromIds, b.toId))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chart, highlightedIds]
  );

  const linkedIds = useMemo(
    () => new Set(chart.links.flatMap((l) => [...l.fromIds, l.toId])),
    [chart]
  );

  // Keep family names readable when zoomed out to a large samaj.
  const titleSize = Math.min(150, Math.max(20, 12 / view.scale));

  const renderCard = (n: ChartNode | ChartRepeat) => {
    const m = n.member;
    const repeat = "where" in n ? n : null;
    const isSelected = m.id === selectedMemberId;
    const lit = highlightedIds.has(m.id);
    const passed = isMemberDeceased(m);
    const dimmed = matchingIds !== null && !matchingIds.has(m.id);
    const years = formatLifeSpan(m);
    const you = m.id === claimedMemberId;
    const photo = photoUrl(m.photo);
    const details =
      linkedIds.has(m.id) || members.length === 1
        ? `${years}${you ? " · You" : ""}`
        : `${you ? "You · " : /\d/.test(years) ? `${years} · ` : ""}Not linked yet`;
    return (
      <g key={repeat?.id ?? m.id} transform={`translate(${n.x - CARD_W / 2} ${n.y})`} opacity={dimmed ? 0.22 : 1}>
        <g
          {...(repeat
            ? button(`${m.fullName}, shown again. Go to their own card, ${repeat.where}`, () => goTo(m.id))
            : button(`${m.fullName}, ${details}`, () => onSelectMember(m.id)))}
          data-member-id={repeat ? undefined : m.id}
          data-repeat-of={repeat ? m.id : undefined}
          aria-pressed={repeat ? undefined : isSelected}
          className="cursor-pointer chart-card"
        >
          <title>{repeat ? `${m.fullName} · ${repeat.where}` : m.fullName}</title>
          <rect
            className="chart-card-box"
            width={CARD_W}
            height={CARD_H}
            rx={m.gender === "male" ? 2 : m.gender === "female" ? CARD_H / 2 : 10}
            fill={isSelected || lit ? "#FFF1CC" : repeat ? "#FAF3E6" : passed ? "#EFE8DB" : "#FFFFFF"}
            stroke={isSelected ? "#9E2A2B" : lit ? "#D4942A" : repeat ? "#1F6E6C" : "#CDB68C"}
            strokeWidth={isSelected || lit ? 3 : repeat ? 1.6 : 1.2}
            strokeDasharray={repeat ? "6 4" : undefined}
          />
          {/* Initials stay underneath in case the photo cannot load. */}
          <circle cx={PHOTO_X} cy={CARD_H / 2} r={PHOTO_R} fill={m.avatarColor} />
          <text x={PHOTO_X} y={CARD_H / 2 + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#FAF3E6">
            {getInitials(m.fullName)}
          </text>
          {photo && (
            <image
              href={photo}
              x={PHOTO_X - PHOTO_R}
              y={CARD_H / 2 - PHOTO_R}
              width={PHOTO_R * 2}
              height={PHOTO_R * 2}
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#chart-photo)"
            />
          )}
          <text x={TEXT_X} y={24} fontSize={14} fontWeight={600} fill="#3B2314">
            {shorten(m.fullName, 19)}
          </text>
          <text x={TEXT_X} y={43} fontSize={12} fill={repeat ? "#1F6E6C" : "#7A6044"}>
            {repeat ? shorten(`${repeat.where} →`, 24) : details}
          </text>
        </g>
        {!repeat && "parentsElsewhere" in n && n.parentsElsewhere.map((p, i, all) => {
          const w = Math.min(150, (CARD_W - 16) / all.length - 4);
          const names = p.parents.map((x) => x.fullName).join(" and ");
          return (
            <g
              key={p.label}
              {...button(`Parents of ${m.fullName}: ${names}. Go to them`, () => goTo(p.parents[0].id))}
              data-parents-of={m.id}
              transform={`translate(${CARD_W / 2 + (i - all.length / 2) * (w + 4) + 2} -20)`}
              className="cursor-pointer chart-card"
            >
              <title>{`Parents: ${names}`}</title>
              <rect className="chart-card-box" width={w} height={18} rx={9} fill="#E4EFEC" stroke="#1F6E6C" strokeWidth={1} />
              <text x={w / 2} y={13} textAnchor="middle" fontSize={11} fontWeight={600} fill="#1F6E6C">
                {shorten(`↑ ${p.label}`, Math.floor((w - 12) / 6.3))}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const add = (relation: RelationType, label: string) => (
    <button
      type="button"
      onClick={() => onAddRelative(relation)}
      className="rounded-full bg-[#9E2A2B] hover:bg-[#B5383A] text-white px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
    >
      <Plus className="w-3 h-3" />
      {label}
    </button>
  );

  return (
    <div className="absolute inset-0 bg-[#FAF3E6]">
      <svg
        ref={svgRef}
        className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
        aria-label="Family tree chart"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
      >
        <clipPath id="chart-photo" clipPathUnits="objectBoundingBox">
          <circle cx={0.5} cy={0.5} r={0.5} />
        </clipPath>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          {chart.trees.map((t) => (
            <g key={t.subTree.id}>
              <rect
                x={t.x - 24}
                y={t.y - 8}
                width={t.width + 48}
                height={t.height + 8}
                rx={18}
                fill={t.subTree.accentColor}
                fillOpacity={0.06}
                stroke={t.subTree.accentColor}
                strokeOpacity={0.35}
              />
              <text
                x={t.x + t.width / 2}
                y={t.y + 28}
                textAnchor="middle"
                fontSize={titleSize}
                fontWeight={700}
                fill={t.subTree.accentColor}
              >
                {t.subTree.name}
              </text>
            </g>
          ))}
          <g fill="none">
            {links.map((l) => {
              const lit = isLit(l.fromIds, l.toId);
              return (
                <React.Fragment key={l.id}>
                  <path
                    d={l.path}
                    stroke={lit ? "#D4942A" : l.kind === "child" ? "#9C7B52" : "#B5445A"}
                    strokeWidth={l.kind === "spouse" ? (lit ? 9 : 6.5) : lit ? 5 : 1.8}
                    strokeDasharray={l.kind === "co-parent" ? "5 4" : undefined}
                  />
                  {l.kind === "spouse" && <path d={l.path} stroke="#FAF3E6" strokeWidth={3} />}
                </React.Fragment>
              );
            })}
          </g>
          {chart.repeats.map(renderCard)}
          {chart.nodes.map(renderCard)}
        </g>
      </svg>

      <div className="absolute left-3 bottom-3 rounded-xl bg-white/90 border border-[#CDB68C] px-3 py-2 text-[11px] text-[#3B2314] space-y-1 pointer-events-none hidden sm:block">
        <LegendRow label="Married">
          <path d="M0 4.5H28M0 9.5H28" stroke="#B5445A" strokeWidth={1.8} />
        </LegendRow>
        {chart.links.some((l) => l.kind === "co-parent") && (
          <LegendRow label="Parents, no marriage recorded">
            <path d="M0 7H28" stroke="#B5445A" strokeWidth={1.8} strokeDasharray="5 4" />
          </LegendRow>
        )}
        <LegendRow label="Parents above, children below">
          <path d="M14 0V7M3 14V7H25V14" stroke="#9C7B52" strokeWidth={1.8} />
        </LegendRow>
        <LegendRow label="Man · Woman">
          <rect x={1} y={2} width={11} height={10} stroke="#8A6D45" strokeWidth={1.5} />
          <rect x={16} y={2} width={11} height={10} rx={5} stroke="#8A6D45" strokeWidth={1.5} />
        </LegendRow>
        {chart.repeats.length > 0 && (
          <LegendRow label="Shown again: click for their own card">
            <rect x={1} y={2} width={26} height={10} rx={2} stroke="#1F6E6C" strokeWidth={1.5} strokeDasharray="4 3" />
          </LegendRow>
        )}
      </div>

      <div
        className={`absolute bottom-3 flex flex-col gap-1.5 ${drawerOpen ? "right-3 sm:right-[422px]" : "right-3"}`}
      >
        <ZoomButton label="Zoom in" onClick={() => zoomCentre(1.3)}>
          <ZoomIn className="w-4 h-4" />
        </ZoomButton>
        <ZoomButton label="Zoom out" onClick={() => zoomCentre(1 / 1.3)}>
          <ZoomOut className="w-4 h-4" />
        </ZoomButton>
        <ZoomButton label="Fit to screen" onClick={() => fit(focusedSubTreeId)}>
          <Maximize2 className="w-4 h-4" />
        </ZoomButton>
      </div>

      {selected && (
        <div
          className={`absolute bottom-16 left-0 flex justify-center pointer-events-none ${drawerOpen ? "right-0 sm:right-[410px]" : "right-0"}`}
        >
          <div className="pointer-events-auto rounded-2xl bg-white border border-[#CDB68C] shadow-lg px-3 py-2 flex flex-col items-center gap-1.5">
            <span className="text-xs text-[#3B2314]">
              Add a relative of <strong>{selected.member.fullName}</strong>
            </span>
            <div className="flex gap-1.5">
              {add("parent", "Parent")}
              {add("spouse", "Spouse")}
              {add("child", "Child")}
              {selected.member.parentIds.length > 0 && add("sibling", "Sibling")}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LegendRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <svg width="28" height="14" fill="none" aria-hidden="true">
        {children}
      </svg>
      {label}
    </div>
  );
}

function ZoomButton({
  label,
  onClick,
  children
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="w-9 h-9 rounded-lg bg-white border border-[#CDB68C] text-[#3B2314] hover:bg-[#FFF1CC] flex items-center justify-center shadow cursor-pointer"
    >
      {children}
    </button>
  );
}
