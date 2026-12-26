import React, { useState } from "react";
import { UserPlus, X } from "lucide-react";
import {
  HERITAGE_AVATAR_COLORS,
  type FamilyUser,
  type MemberNode,
  type PublicFamilyState,
  type RelationType
} from "../../shared/types.js";

interface AddMemberModalProps {
  state: PublicFamilyState;
  currentUser: FamilyUser;
  onClose: () => void;
  onSubmit: (
    member: Omit<MemberNode, "id" | "updatedAt" | "updatedBy">,
    linkToMemberId?: string,
    relationType?: RelationType
  ) => Promise<void>;
}

export function AddMemberModal({ state, currentUser, onClose, onSubmit }: AddMemberModalProps) {
  const [fullName, setFullName] = useState("");
  const [gujaratiName, setGujaratiName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [currentCity, setCurrentCity] = useState("");
  const [generation, setGeneration] = useState(3);
  const [subTreeId, setSubTreeId] = useState(state.subTrees[0]?.id ?? "main");
  const [bio, setBio] = useState("");
  const [linkToMemberId, setLinkToMemberId] = useState("");
  const [relationType, setRelationType] = useState<RelationType>("child");
  const [avatarColor, setAvatarColor] = useState<string>(HERITAGE_AVATAR_COLORS[0]);
  const [busy, setBusy] = useState(false);

  const canApplyDirectly =
    currentUser.role === "master" ||
    (currentUser.role === "editor" && !state.requireApprovalForEditors);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setBusy(true);
    try {
      await onSubmit(
        {
          subTreeId,
          fullName: fullName.trim(),
          gujaratiName: gujaratiName.trim() || undefined,
          birthDate: birthDate.trim() || undefined,
          birthPlace: birthPlace.trim() || undefined,
          currentCity: currentCity.trim() || undefined,
          bio: bio.trim() || undefined,
          generation,
          avatarColor,
          parentIds: [],
          spouseIds: []
        },
        linkToMemberId || undefined,
        linkToMemberId ? relationType : undefined
      );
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
            <UserPlus className="w-5 h-5 text-[#F0B94B]" />
            <h3 className="font-heritage text-base font-bold text-[#FAF3E6]">
              Add Family Member
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#E6C687]/70 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
          {!canApplyDirectly && (
            <div className="rounded-lg bg-[#D4942A]/15 border border-[#D4942A]/40 px-3 py-2 text-xs text-[#F5CE75]">
              This addition will be sent to the <strong>Kula Pramukh</strong> Approval Queue.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kush Patel"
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
                placeholder="કુશ પટેલ"
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Birthday
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Birthplace (Gam)
              </label>
              <input
                type="text"
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                placeholder="Anand, Gujarat"
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Current City
              </label>
              <input
                type="text"
                value={currentCity}
                onChange={(e) => setCurrentCity(e.target.value)}
                placeholder="New York, USA"
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Generation (if unlinked)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={generation}
                onChange={(e) => setGeneration(Number(e.target.value))}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
              Family Sub-Tree (Banyan)
            </label>
            <select
              value={subTreeId}
              onChange={(e) => setSubTreeId(e.target.value)}
              className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
            >
              {state.subTrees.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.ancestralGam})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#D4942A]/20">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Link to Existing Relative
              </label>
              <select
                value={linkToMemberId}
                onChange={(e) => setLinkToMemberId(e.target.value)}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              >
                <option value="">Standalone (link later)</option>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (Gen {m.generation})
                  </option>
                ))}
              </select>
            </div>
            {linkToMemberId && (
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  This new person is their...
                </label>
                <select
                  value={relationType}
                  onChange={(e) => setRelationType(e.target.value as RelationType)}
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                >
                  <option value="child">Child</option>
                  <option value="spouse">Spouse</option>
                  <option value="parent">Parent</option>
                  <option value="sibling">Sibling</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
              Medallion Color
            </label>
            <div className="flex gap-2">
              {HERITAGE_AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAvatarColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    avatarColor === c ? "border-white scale-110" : "border-transparent"
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
              Family Story / Bio
            </label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Heritage notes, memories, or hobbies..."
              className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
            />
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
                ? "Saving..."
                : canApplyDirectly
                  ? "Add to Family Tree"
                  : "Submit for Approval"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
