import React, { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Camera,
  CheckCircle2,
  Edit3,
  Heart,
  Link2,
  MapPin,
  Trash2,
  Unlink,
  UserCheck,
  Trees,
  UserPlus,
  Briefcase,
  Flame,
  Sparkles,
  X
} from "lucide-react";
import {
  formatLifeSpan,
  getChildrenOf,
  getInitials,
  getParentsOf,
  getSiblingsOf,
  getSpousesOf,
  isMemberDeceased,
  nameWithYears,
  resolveCharacterAppearance
} from "../../shared/genealogy.js";
import {
  HERITAGE_AVATAR_COLORS,
  randomMedallionColor,
  type FamilyUser,
  type MemberNode,
  type PublicFamilyState,
  type CharacterAppearance,
  type RelationType
} from "../../shared/types.js";
import { CharacterCustomizer } from "./CharacterCustomizer.js";

interface ProfileDrawerProps {
  member: MemberNode;
  state: PublicFamilyState;
  currentUser: FamilyUser;
  /** Opens the link form with this relationship chosen */
  linkRequest: { relation: RelationType } | null;
  onClose: () => void;
  onSelectMember: (memberId: string) => void;
  onBranchSubTree: (memberId: string) => void;
  onClaimProfile: (memberId: string) => Promise<void>;
  onRemoveClaim: (memberId: string) => Promise<void>;
  onUpdateMember: (memberId: string, patch: Partial<MemberNode>) => Promise<void>;
  photoUrl: (photo?: string) => string | undefined;
  /** Sets the profile photo, or removes it when there is no file */
  onChangePhoto: (memberId: string, file: File | null) => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
  onLinkExisting: (
    sourceMemberId: string,
    targetMemberId: string,
    relationType: RelationType
  ) => Promise<void>;
  onUnlink: (
    sourceMemberId: string,
    targetMemberId: string,
    relationType: RelationType
  ) => Promise<void>;
  onCreateLinkedMember: (
    member: Omit<MemberNode, "id" | "updatedAt" | "updatedBy">,
    linkToMemberId: string,
    relationType: RelationType
  ) => Promise<void>;
}

export function ProfileDrawer({
  member,
  state,
  currentUser,
  linkRequest,
  onClose,
  onSelectMember,
  onBranchSubTree,
  onClaimProfile,
  onRemoveClaim,
  onUpdateMember,
  photoUrl,
  onChangePhoto,
  onDeleteMember,
  onLinkExisting,
  onUnlink,
  onCreateLinkedMember
}: ProfileDrawerProps) {
  const [tab, setTab] = useState<"details" | "avatar" | "edit" | "link">("details");
  const [busy, setBusy] = useState(false);

  // Edit form state
  const [fullName, setFullName] = useState(member.fullName);
  const [gujaratiName, setGujaratiName] = useState(member.gujaratiName ?? "");
  const [nickname, setNickname] = useState(member.nickname ?? "");
  const [birthDate, setBirthDate] = useState(member.birthDate ?? "");
  const [deathYear, setDeathYear] = useState(member.deathYear ?? "");
  const [birthPlace, setBirthPlace] = useState(member.birthPlace ?? "");
  const [currentCity, setCurrentCity] = useState(member.currentCity ?? "");
  const [bio, setBio] = useState(member.bio ?? "");
  const [avatarColor, setAvatarColor] = useState(member.avatarColor);
  const [profession, setProfession] = useState(member.profession ?? "");
  const [anniversary, setAnniversary] = useState(member.anniversary ?? "");
  const [isDeceased, setIsDeceased] = useState(isMemberDeceased(member));
  const [avatarDraft, setAvatarDraft] = useState<CharacterAppearance>(() =>
    resolveCharacterAppearance(member)
  );

  // Link relative state
  const [linkMode, setLinkMode] = useState<"create" | "existing">("create");
  const [relationType, setRelationType] = useState<RelationType>("child");
  const [existingId, setExistingId] = useState("");
  const [newName, setNewName] = useState("");
  const [newGujaratiName, setNewGujaratiName] = useState("");
  const [newBirthDate, setNewBirthDate] = useState("");
  const [newBirthPlace, setNewBirthPlace] = useState("");
  const [newCurrentCity, setNewCurrentCity] = useState("");
  const [newBio, setNewBio] = useState("");

  useEffect(() => {
    setTab("details");
    setFullName(member.fullName);
    setGujaratiName(member.gujaratiName ?? "");
    setNickname(member.nickname ?? "");
    setBirthDate(member.birthDate ?? "");
    setDeathYear(member.deathYear ?? "");
    setBirthPlace(member.birthPlace ?? "");
    setCurrentCity(member.currentCity ?? "");
    setBio(member.bio ?? "");
    setAvatarColor(member.avatarColor);
    setProfession(member.profession ?? "");
    setAnniversary(member.anniversary ?? "");
    setIsDeceased(isMemberDeceased(member));
    setAvatarDraft(resolveCharacterAppearance(member));
  }, [member]);

  useEffect(() => {
    if (!linkRequest) return;
    setTab("link");
    setLinkMode("create");
    setRelationType(linkRequest.relation);
  }, [linkRequest]);

  const parents = getParentsOf(state.members, member.id);
  const spouses = getSpousesOf(state.members, member.id);
  const children = getChildrenOf(state.members, member.id);
  const siblings = getSiblingsOf(state.members, member.id);

  const handleUnlink = async (rel: MemberNode, relation: RelationType) => {
    const question = canLinkDirectly
      ? `Remove the link between ${member.fullName} and ${rel.fullName}? Both people stay in the tree.`
      : `Ask the Kula Pramukh to remove the link between ${member.fullName} and ${rel.fullName}?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      await onUnlink(rel.id, member.id, relation);
    } finally {
      setBusy(false);
    }
  };

  const isOwnProfile = currentUser.claimedMemberId === member.id;
  const claimPending = state.proposals.some(
    (p) =>
      p.status === "pending" &&
      p.action.type === "claim_profile" &&
      p.action.payload.memberId === member.id &&
      p.submittedByUserId === currentUser.id
  );
  const claimHolder = state.users.find((u) => u.claimedMemberId === member.id);

  const canEditDirectly =
    currentUser.role === "master" ||
    (currentUser.role === "editor" && !state.requireApprovalForEditors) ||
    isOwnProfile;

  const canLinkDirectly =
    currentUser.role === "master" ||
    (currentUser.role === "editor" && !state.requireApprovalForEditors);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onUpdateMember(member.id, {
        fullName: fullName.trim(),
        gujaratiName: gujaratiName.trim() || undefined,
        nickname: nickname.trim() || undefined,
        birthDate: birthDate.trim() || undefined,
        deathYear: deathYear.trim() || undefined,
        passedYear: deathYear.trim() || undefined,
        isDeceased: isDeceased || Boolean(deathYear.trim()),
        anniversary: anniversary.trim() || undefined,
        profession: profession.trim() || undefined,
        birthPlace: birthPlace.trim() || undefined,
        currentCity: currentCity.trim() || undefined,
        bio: bio.trim() || undefined,
        avatarColor
      });
      setTab("details");
    } finally {
      setBusy(false);
    }
  };

  const photoInput = useRef<HTMLInputElement | null>(null);
  const changePhoto = async (file: File | null) => {
    setBusy(true);
    try {
      await onChangePhoto(member.id, file);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAvatar = async () => {
    setBusy(true);
    try {
      await onUpdateMember(member.id, { avatar: avatarDraft });
      setTab("details");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (linkMode === "existing") {
        if (!existingId) return;
        await onLinkExisting(existingId, member.id, relationType);
      } else {
        if (!newName.trim()) return;
        const inferredGen =
          relationType === "parent"
            ? Math.max(1, member.generation - 1)
            : relationType === "child"
              ? member.generation + 1
              : member.generation;
        await onCreateLinkedMember(
          {
            fullName: newName.trim(),
            gujaratiName: newGujaratiName.trim() || undefined,
            birthDate: newBirthDate.trim() || undefined,
            birthPlace: newBirthPlace.trim() || undefined,
            currentCity: newCurrentCity.trim() || undefined,
            bio: newBio.trim() || undefined,
            generation: inferredGen,
            avatarColor: randomMedallionColor(),
            parentIds: [],
            spouseIds: []
          },
          member.id,
          relationType
        );
        setNewName("");
        setNewGujaratiName("");
        setNewBirthDate("");
        setNewBirthPlace("");
        setNewCurrentCity("");
        setNewBio("");
      }
      setTab("details");
    } finally {
      setBusy(false);
    }
  };

  const otherMembers = state.members.filter((m) => m.id !== member.id);

  return (
    <aside className="fixed right-0 top-[57px] bottom-0 w-full sm:w-[410px] z-30 bg-[#1B1122]/96 border-l border-[#D4942A]/40 backdrop-blur-xl shadow-2xl flex flex-col">
      {/* Header Banner */}
      <div className="p-5 border-b border-[#D4942A]/25 bg-gradient-to-br from-[#281933] to-[#1A1021]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <Portrait
              member={member}
              src={photoUrl(member.photo)}
              className="w-16 h-16 text-xl border-2 border-[#F0B94B] shadow-lg"
            />
            <div className="min-w-0">
              <h2 className="font-heritage text-lg font-bold text-[#FAF3E6] truncate">
                {member.fullName}
              </h2>
              {member.gujaratiName && (
                <div className="font-gujarati text-sm text-[#F0B94B]">{member.gujaratiName}</div>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#E6C687]/80">
                <span>{formatLifeSpan(member)}</span>
                {member.nickname && (
                  <>
                    <span>•</span>
                    <span className="italic">"{member.nickname}"</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#E6C687]/70 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Claim Profile Action */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          {isOwnProfile ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DE2DE] bg-[#1F6E6C]/25 border border-[#1F6E6C]/60 rounded-full px-3 py-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Claimed as Your Personal Profile
            </span>
          ) : claimHolder ? (
            <span className="text-[11px] text-[#E6C687]/85">
              Profile claimed by {claimHolder.displayName}
            </span>
          ) : claimPending ? (
            <span className="text-[11px] text-[#F5CE75]">
              Your claim is waiting for a Kula Pramukh to approve it
            </span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onClaimProfile(member.id);
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1020] bg-[#F0B94B] hover:bg-[#F5CE75] rounded-full px-3 py-1 transition cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Claim as My Profile
            </button>
          )}
          {claimHolder && currentUser.role === "master" && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const question = isOwnProfile
                  ? "Unlink your account from this profile?"
                  : `Unlink the account of ${claimHolder.displayName} from this profile? They will need approval to change it again. Changes they already made stay.`;
                if (!window.confirm(question)) return;
                setBusy(true);
                try {
                  await onRemoveClaim(member.id);
                } finally {
                  setBusy(false);
                }
              }}
              className="text-xs font-semibold text-[#F6B4B5] border border-[#9E2A2B]/70 hover:bg-[#9E2A2B]/30 rounded-full px-3 py-1 transition cursor-pointer disabled:opacity-50"
            >
              {isOwnProfile ? "Unlink My Account" : "Unlink Account"}
            </button>
          )}
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs">
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label={`Photo of ${member.fullName}`}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so that the same file can be chosen again
              if (file) void changePhoto(file);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => photoInput.current?.click()}
            className="inline-flex items-center gap-1.5 font-semibold text-[#F5CE75] hover:text-white cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
            {canEditDirectly
              ? member.photo
                ? "Change photo"
                : "Add photo"
              : member.photo
                ? "Suggest a new photo"
                : "Suggest a photo"}
          </button>
          {member.photo && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const question = canEditDirectly
                  ? `Remove the photo of ${member.fullName}?`
                  : `Ask the Kula Pramukh to remove the photo of ${member.fullName}?`;
                if (window.confirm(question)) void changePhoto(null);
              }}
              className="text-[#F6B4B5] hover:text-white cursor-pointer disabled:opacity-50"
            >
              {canEditDirectly ? "Remove photo" : "Suggest removing it"}
            </button>
          )}
        </div>

        {/* Sub-tabs */}
        <div className="grid grid-cols-4 gap-1 mt-4 bg-[#120B17] p-1 rounded-xl border border-[#D4942A]/25">
          <button
            type="button"
            onClick={() => setTab("details")}
            className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === "details"
                ? "bg-[#D4942A]/25 text-[#F5CE75]"
                : "text-[#E6C687]/65 hover:text-[#FAF3E6]"
            }`}
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => setTab("avatar")}
            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              tab === "avatar"
                ? "bg-[#D4942A]/25 text-[#F5CE75]"
                : "text-[#E6C687]/65 hover:text-[#FAF3E6]"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Avatar
          </button>
          <button
            type="button"
            onClick={() => setTab("edit")}
            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              tab === "edit"
                ? "bg-[#D4942A]/25 text-[#F5CE75]"
                : "text-[#E6C687]/65 hover:text-[#FAF3E6]"
            }`}
          >
            <Edit3 className="w-3 h-3" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setTab("link")}
            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              tab === "link"
                ? "bg-[#D4942A]/25 text-[#F5CE75]"
                : "text-[#E6C687]/65 hover:text-[#FAF3E6]"
            }`}
          >
            <Link2 className="w-3 h-3" />
            Link Kin
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {tab === "details" && (
          <>
            {/* Heritage Metadata Card */}
            <div className="parchment-card rounded-xl p-4 space-y-2.5 text-sm">
              <div className="flex items-center gap-2 text-[#3B2314]">
                <Calendar className="w-4 h-4 text-[#9E2A2B] shrink-0" />
                <span className="font-semibold">Birthday:</span>
                <span>{member.birthDate || "Not yet recorded"}</span>
              </div>
              {member.anniversary && (
                <div className="flex items-center gap-2 text-[#3B2314]">
                  <Heart className="w-4 h-4 text-[#B84A27] shrink-0" />
                  <span className="font-semibold">Anniversary:</span>
                  <span>{member.anniversary}</span>
                </div>
              )}
              {member.profession && (
                <div className="flex items-center gap-2 text-[#3B2314]">
                  <Briefcase className="w-4 h-4 text-[#1F6E6C] shrink-0" />
                  <span className="font-semibold">Profession:</span>
                  <span>{member.profession}</span>
                </div>
              )}
              {isMemberDeceased(member) && (
                <div className="flex items-center gap-2 text-amber-900 bg-amber-100/80 rounded-lg px-2.5 py-1.5 border border-amber-300/60">
                  <Flame className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="font-semibold text-xs">
                    Smriti Memorial Diya lit on porch
                    {member.passedYear || member.deathYear ? ` (Passed ${member.passedYear || member.deathYear})` : ""}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 text-[#3B2314]">
                <MapPin className="w-4 h-4 text-[#9E2A2B] shrink-0" />
                <span className="font-semibold">Birthplace (Gam):</span>
                <span>{member.birthPlace || "Not yet recorded"}</span>
              </div>
              {member.currentCity && (
                <div className="flex items-center gap-2 text-[#3B2314]">
                  <MapPin className="w-4 h-4 text-[#1F6E6C] shrink-0" />
                  <span className="font-semibold">Current City:</span>
                  <span>{member.currentCity}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#D4942A]/25 text-xs text-[#3B2314]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Trees className="w-3.5 h-3.5 text-[#1F6E6C]" />
                  {state.subTrees.find((s) => s.id === (member.subTreeId || state.subTrees[0]?.id))?.name ?? "Main Parivar"}
                </span>
                <button
                  type="button"
                  onClick={() => onBranchSubTree(member.id)}
                  className="text-[11px] font-semibold text-[#9E2A2B] hover:underline cursor-pointer"
                >
                  + Branch Sub-Tree
                </button>
              </div>
              {member.bio && (
                <p className="pt-2 border-t border-[#D4942A]/35 text-xs leading-relaxed text-[#4F321E] font-serif-editorial text-base">
                  {member.bio}
                </p>
              )}
            </div>

            {/* Family Links */}
            <div className="space-y-3.5">
              <RelationSection
                title="Spouse · જીવનસાથી"
                items={spouses}
                icon={<Heart className="w-3.5 h-3.5 text-[#C53B3C]" />}
                photoUrl={photoUrl}
                onSelect={onSelectMember}
                onUnlink={(rel) => handleUnlink(rel, "spouse")}
              />
              <RelationSection
                title="Parents · માતા-પિતા"
                items={parents}
                photoUrl={photoUrl}
                onSelect={onSelectMember}
                onUnlink={(rel) => handleUnlink(rel, "parent")}
              />
              <RelationSection
                title="Children · સંતાન"
                items={children}
                photoUrl={photoUrl}
                onSelect={onSelectMember}
                onUnlink={(rel) => handleUnlink(rel, "child")}
              />
              <RelationSection
                title="Siblings · ભાઈ-બહેન"
                items={siblings}
                photoUrl={photoUrl}
                onSelect={onSelectMember}
              />
            </div>

            <div className="pt-3 border-t border-[#D4942A]/20 flex items-center justify-between text-[11px] text-[#E6C687]/55">
              <span>Last updated by {member.updatedBy}</span>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (
                    !window.confirm(
                      canLinkDirectly
                        ? `Remove ${member.fullName} from the tree?`
                        : `Submit a proposal to remove ${member.fullName}?`
                    )
                  )
                    return;
                  setBusy(true);
                  try {
                    await onDeleteMember(member.id);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 text-[#F6B4B5] hover:text-white cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                {canLinkDirectly ? "Remove" : "Propose Removal"}
              </button>
            </div>
          </>
        )}

        {tab === "avatar" && (
          <div className="space-y-4">
            <div className="parchment-card rounded-xl p-3.5">
              <CharacterCustomizer
                value={avatarDraft}
                onChange={setAvatarDraft}
                onReset={() => setAvatarDraft(resolveCharacterAppearance({ ...member, avatar: undefined }))}
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveAvatar}
              className="w-full rounded-xl bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] font-semibold py-2.5 text-xs shadow cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Updating 3D Character..."
                : canEditDirectly
                  ? "Save 3D Character & Sync Grove"
                  : "Submit Character Look for Kula Pramukh Approval"}
            </button>
          </div>
        )}

        {tab === "edit" && (
          <form onSubmit={handleSaveEdit} className="space-y-3">
            {!canEditDirectly && (
              <div className="rounded-lg bg-[#D4942A]/15 border border-[#D4942A]/45 px-3 py-2 text-xs text-[#F5CE75]">
                Your edit will be submitted to the <strong>Kula Pramukh</strong> Approval Queue.
              </div>
            )}
            <Field label="Full Name *" value={fullName} onChange={setFullName} required />
            <div className="grid grid-cols-2 gap-2.5">
              <Field
                label="Gujarati Name"
                value={gujaratiName}
                onChange={setGujaratiName}
                placeholder="ગુજરાતી નામ"
              />
              <Field label="Nickname" value={nickname} onChange={setNickname} placeholder="e.g. Ba, Kaka" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Birthday" type="date" value={birthDate} onChange={setBirthDate} />
              <Field label="Passing Year (if any)" value={deathYear} onChange={setDeathYear} placeholder="e.g. 2015" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field
                label="Birthplace (Gam)"
                value={birthPlace}
                onChange={setBirthPlace}
                placeholder="Anand, Gujarat"
              />
              <Field
                label="Current City"
                value={currentCity}
                onChange={setCurrentCity}
                placeholder="Edison, NJ"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field
                label="Profession"
                value={profession}
                onChange={setProfession}
                placeholder="Architect, Physician..."
              />
              <Field
                label="Anniversary (MM-DD)"
                value={anniversary}
                onChange={setAnniversary}
                placeholder="11-26"
              />
            </div>
            <label className="flex items-center gap-2 rounded-lg bg-[#120B17] border border-[#D4942A]/30 px-3 py-2 text-xs text-[#F5CE75] cursor-pointer">
              <input
                type="checkbox"
                checked={isDeceased}
                onChange={(e) => setIsDeceased(e.target.checked)}
                className="accent-[#F0B94B]"
              />
              <span>Honor as Smriti Ancestor (lights golden Memorial Diya on 3D porch)</span>
            </label>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Medallion Hue
              </label>
              <div className="flex flex-wrap gap-1.5">
                {HERITAGE_AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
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
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] font-semibold py-2.5 text-xs shadow cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Saving..."
                : canEditDirectly
                  ? "Save Profile & Record Version"
                  : "Submit Edit for Kula Pramukh Approval"}
            </button>
          </form>
        )}

        {tab === "link" && (
          <form onSubmit={handleSubmitLink} className="space-y-3.5">
            {!canLinkDirectly && (
              <div className="rounded-lg bg-[#D4942A]/15 border border-[#D4942A]/45 px-3 py-2 text-xs text-[#F5CE75]">
                This relationship link will be queued for <strong>Kula Pramukh</strong> approval.
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 bg-[#120B17] p-1 rounded-xl border border-[#D4942A]/25">
              <button
                type="button"
                onClick={() => setLinkMode("create")}
                className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  linkMode === "create"
                    ? "bg-[#D4942A]/25 text-[#F5CE75]"
                    : "text-[#E6C687]/65"
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                New Relative
              </button>
              <button
                type="button"
                onClick={() => setLinkMode("existing")}
                className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  linkMode === "existing"
                    ? "bg-[#D4942A]/25 text-[#F5CE75]"
                    : "text-[#E6C687]/65"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                Existing Node
              </button>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                Relationship to {member.fullName}
              </label>
              <select
                value={relationType}
                onChange={(e) => setRelationType(e.target.value as RelationType)}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              >
                <option value="child">Child of {member.fullName}</option>
                <option value="spouse">Spouse of {member.fullName}</option>
                <option value="parent">Parent of {member.fullName}</option>
                <option value="sibling" disabled={parents.length === 0}>
                  Sibling of {member.fullName}
                  {parents.length === 0 ? " (add a parent first)" : ""}
                </option>
              </select>
            </div>

            {linkMode === "existing" ? (
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                  Select Existing Family Member
                </label>
                <select
                  required
                  value={existingId}
                  onChange={(e) => setExistingId(e.target.value)}
                  className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                >
                  <option value="">Choose a relative...</option>
                  {otherMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {nameWithYears(m)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <Field label="Relative's Full Name *" value={newName} onChange={setNewName} required />
                <Field
                  label="Gujarati Name"
                  value={newGujaratiName}
                  onChange={setNewGujaratiName}
                  placeholder="ગુજરાતી નામ"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Birthday" type="date" value={newBirthDate} onChange={setNewBirthDate} />
                  <Field
                    label="Birthplace (Gam)"
                    value={newBirthPlace}
                    onChange={setNewBirthPlace}
                    placeholder="Surat, Gujarat"
                  />
                </div>
                <Field
                  label="Current City"
                  value={newCurrentCity}
                  onChange={setNewCurrentCity}
                  placeholder="Ahmedabad, Gujarat"
                />
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                    Short Note / Story
                  </label>
                  <textarea
                    rows={2}
                    value={newBio}
                    onChange={(e) => setNewBio(e.target.value)}
                    className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] font-semibold py-2.5 text-xs shadow cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Linking..."
                : canLinkDirectly
                  ? "Link Relative & Save Version"
                  : "Submit Relative Link for Approval"}
            </button>
          </form>
        )}
      </div>
    </aside>
  );
}

/** Someone's photo, or their initials if there is none */
function Portrait({ member, src, className }: { member: MemberNode; src?: string; className: string }) {
  const shape = `rounded-full shrink-0 ${className}`;
  if (src) return <img src={src} alt={member.fullName} className={`object-cover ${shape}`} />;
  return (
    <span
      className={`flex items-center justify-center font-heritage font-bold text-[#FAF3E6] ${shape}`}
      style={{ backgroundColor: member.avatarColor }}
    >
      {getInitials(member.fullName)}
    </span>
  );
}

function RelationSection({
  title,
  items,
  icon,
  photoUrl,
  onSelect,
  onUnlink
}: {
  photoUrl: (photo?: string) => string | undefined;
  title: string;
  items: MemberNode[];
  icon?: React.ReactNode;
  onSelect: (id: string) => void;
  onUnlink?: (rel: MemberNode) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-[#E6C687]/70 mb-1.5 flex items-center gap-1.5">
        {icon}
        {title}
      </div>
      <div className="space-y-1.5">
        {items.map((rel) => (
          <div key={rel.id} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelect(rel.id)}
              className="flex-1 min-w-0 text-left rounded-xl bg-[#251830] hover:bg-[#31203F] border border-[#D4942A]/25 px-3 py-2 flex items-center gap-2.5 transition cursor-pointer"
            >
              <Portrait
                member={rel}
                src={photoUrl(rel.photo)}
                className="w-7 h-7 text-[11px] border border-[#D4942A]"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#FAF3E6] truncate">{rel.fullName}</div>
                <div className="text-[10px] text-[#E6C687]/65 truncate">
                  {rel.birthPlace || formatLifeSpan(rel)}
                </div>
              </div>
            </button>
            {onUnlink && (
              <button
                type="button"
                aria-label={`Remove link to ${rel.fullName}`}
                title="Remove this link"
                onClick={() => onUnlink(rel)}
                className="p-2 rounded-lg text-[#E6C687]/60 hover:text-white hover:bg-[#9E2A2B]/50 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
        {label}
      </label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
      />
    </div>
  );
}
