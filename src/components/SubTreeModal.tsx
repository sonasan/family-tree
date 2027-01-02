import React, { useState } from "react";
import { Trees, X } from "lucide-react";
import { nameWithYears } from "../../shared/genealogy.js";
import {
  HERITAGE_AVATAR_COLORS,
  type FamilyUser,
  type MemberNode,
  type PublicFamilyState,
  type RelationType
} from "../../shared/types.js";

interface SubTreeModalProps {
  state: PublicFamilyState;
  currentUser: FamilyUser;
  defaultBridgeMemberId?: string;
  onClose: () => void;
  onSubmit: (payload: {
    subTree: {
      name: string;
      gujaratiName?: string;
      ancestralGam: string;
      accentColor: string;
    };
    founderMember?: Omit<MemberNode, "id" | "updatedAt" | "updatedBy" | "subTreeId">;
    bridgeFromMemberId?: string;
    relationType?: RelationType;
  }) => Promise<void>;
}

const GROVE_ACCENTS = [
  { hex: "#1F6E6C", label: "Patola Teal" },
  { hex: "#8B2C5D", label: "Royal Plum" },
  { hex: "#B84A27", label: "Haveli Terracotta" },
  { hex: "#D4942A", label: "Marigold Gold" },
  { hex: "#9E2A2B", label: "Sindoor Crimson" },
  { hex: "#3A6B4C", label: "Peepal Emerald" }
];

export function SubTreeModal({
  state,
  currentUser,
  defaultBridgeMemberId,
  onClose,
  onSubmit
}: SubTreeModalProps) {
  const [name, setName] = useState("");
  const [gujaratiName, setGujaratiName] = useState("");
  const [ancestralGam, setAncestralGam] = useState("");
  const [accentColor, setAccentColor] = useState(GROVE_ACCENTS[0].hex);
  const [bridgeFromMemberId, setBridgeFromMemberId] = useState(defaultBridgeMemberId ?? "");
  const [relationType, setRelationType] = useState<RelationType>("parent");

  // Optional founding member on the new sub-tree
  const [founderName, setFounderName] = useState("");
  const [founderGujaratiName, setFounderGujaratiName] = useState("");
  const [founderGender, setFounderGender] = useState<"male" | "female" | "other">("male");
  const [founderBirthDate, setFounderBirthDate] = useState("");
  const [founderBio, setFounderBio] = useState("");
  const [busy, setBusy] = useState(false);

  const canApplyDirectly =
    currentUser.role === "master" ||
    (currentUser.role === "editor" && !state.requireApprovalForEditors);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({
        subTree: {
          name: name.trim(),
          gujaratiName: gujaratiName.trim() || undefined,
          ancestralGam: ancestralGam.trim() || "Gujarat",
          accentColor
        },
        founderMember: founderName.trim()
          ? {
              fullName: founderName.trim(),
              gujaratiName: founderGujaratiName.trim() || undefined,
              gender: founderGender,
              birthDate: founderBirthDate.trim() || undefined,
              birthPlace: ancestralGam.trim() || undefined,
              bio: founderBio.trim() || undefined,
              generation: 1,
              avatarColor: accentColor || HERITAGE_AVATAR_COLORS[0],
              parentIds: [],
              spouseIds: []
            }
          : undefined,
        bridgeFromMemberId: bridgeFromMemberId || undefined,
        relationType: bridgeFromMemberId ? relationType : undefined
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#1F1426] border border-[#D4942A]/50 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D4942A]/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trees className="w-5 h-5 text-[#F0B94B]" />
            <div>
              <h3 className="font-heritage text-base font-bold text-[#FAF3E6]">
                Plant Companion Sub-Tree (Shakha)
              </h3>
              <p className="text-[11px] text-[#E6C687]/70">
                Add an in-law family (Mosal / Sasural) or branch tree connected by a glowing skybridge
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#E6C687]/70 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
          {!canApplyDirectly && (
            <div className="rounded-lg bg-[#D4942A]/15 border border-[#D4942A]/40 px-3 py-2 text-xs text-[#F5CE75]">
              This new sub-tree will be sent to the <strong>Kula Pramukh</strong> Approval Queue.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Parivar / Sub-Tree Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Shah Parivar"
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Gujarati Name
              </label>
              <input
                type="text"
                value={gujaratiName}
                onChange={(e) => setGujaratiName(e.target.value)}
                placeholder="શાહ પરિવાર"
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Ancestral Gam / City *
              </label>
              <input
                type="text"
                required
                value={ancestralGam}
                onChange={(e) => setAncestralGam(e.target.value)}
                placeholder="e.g. Rajkot, Gujarat"
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Tree Heritage Accent
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                {GROVE_ACCENTS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => setAccentColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      accentColor === c.hex ? "border-white scale-110" : "border-transparent"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Skybridge Connection */}
          <div className="pt-2 border-t border-[#D4942A]/20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F0B94B]">
              Skybridge Connection &amp; First Treehouse
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  Bridge to Existing Member
                </label>
                <select
                  value={bridgeFromMemberId}
                  onChange={(e) => setBridgeFromMemberId(e.target.value)}
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                >
                  <option value="">Standalone Banyan Tree</option>
                  {state.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {nameWithYears(m)}
                    </option>
                  ))}
                </select>
              </div>
              {bridgeFromMemberId && (
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                    New Founder is their...
                  </label>
                  <select
                    value={relationType}
                    onChange={(e) => setRelationType(e.target.value as RelationType)}
                    className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                  >
                    <option value="parent">Parent (Mosal / Sasural)</option>
                    <option value="spouse">Spouse</option>
                    <option value="sibling">Sibling</option>
                    <option value="child">Child (New Branch)</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  Founding Member Name *
                </label>
                <input
                  type="text"
                  required
                  value={founderName}
                  onChange={(e) => setFounderName(e.target.value)}
                  placeholder="e.g. Arvindbhai Shah"
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  Gujarati Name
                </label>
                <input
                  type="text"
                  value={founderGujaratiName}
                  onChange={(e) => setFounderGujaratiName(e.target.value)}
                  placeholder="અરવિંદભાઈ શાહ"
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  Gender (for Character Style)
                </label>
                <select
                  value={founderGender}
                  onChange={(e) =>
                    setFounderGender(e.target.value as "male" | "female" | "other")
                  }
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  Birthday
                </label>
                <input
                  type="date"
                  value={founderBirthDate}
                  onChange={(e) => setFounderBirthDate(e.target.value)}
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Heritage Note
              </label>
              <input
                type="text"
                value={founderBio}
                onChange={(e) => setFounderBio(e.target.value)}
                placeholder="Short story about this branch family..."
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs text-[#E6C687] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] font-semibold px-5 py-2 text-xs shadow cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Planting..."
                : canApplyDirectly
                  ? "Plant Sub-Tree & Build Skybridge"
                  : "Propose Sub-Tree for Approval"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
