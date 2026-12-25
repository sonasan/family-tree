import React, { useState } from "react";
import {
  Box,
  Check,
  ClipboardCheck,
  Copy,
  GitBranch,
  History,
  LogOut,
  Network,
  Plus,
  Search,
  Settings,
  UserCircle2
} from "lucide-react";
import { getInitials } from "../../shared/genealogy.js";
import type { FamilyUser, PublicFamilyState } from "../../shared/types.js";
import { MandalaCrest, RoleBadge } from "./HeritageOrnaments.js";

interface TopBarProps {
  state: PublicFamilyState;
  currentUser: FamilyUser;
  viewMode: "2d" | "3d";
  onViewModeChange: (mode: "2d" | "3d") => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  generationFilter: number | "all";
  onGenerationFilterChange: (g: number | "all") => void;
  generations: number[];
  onOpenApprovals: () => void;
  onOpenVersions: () => void;
  onOpenKinship: () => void;
  onOpenSettings: () => void;
  onOpenAddMember: () => void;
  onJumpToMyProfile: () => void;
  onLogout: () => void;
}

export function TopBar({
  state,
  currentUser,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
  generationFilter,
  onGenerationFilterChange,
  generations,
  onOpenApprovals,
  onOpenVersions,
  onOpenKinship,
  onOpenSettings,
  onOpenAddMember,
  onJumpToMyProfile,
  onLogout
}: TopBarProps) {
  const [copied, setCopied] = useState(false);

  const pendingCount = state.proposals.filter((p) => p.status === "pending").length;
  const latestVersion = state.versions[state.versions.length - 1]?.versionNumber ?? 1;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#D4942A]/30 bg-[#170F1E]/95 backdrop-blur-md">
      <div className="px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand & Family Code */}
        <div className="flex items-center gap-3 min-w-0">
          <MandalaCrest className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-heritage text-sm sm:text-base font-bold tracking-wider text-[#FAF3E6] truncate">
                {state.name}
              </span>
              <span className="hidden sm:inline font-gujarati text-xs text-[#F0B94B]">સમાજ</span>
              {state.isSample && (
                <span className="hidden md:inline text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#9E2A2B]/30 border border-[#9E2A2B]/60 text-[#F8BDBD]">
                  Sample
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#E6C687]/75">
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 font-mono text-[#F5CE75] hover:text-[#FAF3E6] transition cursor-pointer"
                title="Copy Family Code to invite relatives"
              >
                {state.code}
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 opacity-70" />}
              </button>
              <span className="opacity-40">•</span>
              <span className="truncate max-w-[180px] sm:max-w-[260px]">{state.ancestralGam}</span>
            </div>
          </div>
        </div>

        {/* Center: 3D/2D Switcher + Search + Generation Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#110A16] p-1 border border-[#D4942A]/35">
            <button
              type="button"
              onClick={() => onViewModeChange("3d")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === "3d"
                  ? "bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] shadow"
                  : "text-[#E6C687]/75 hover:text-[#FAF3E6]"
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Tree
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("2d")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === "2d"
                  ? "bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] shadow"
                  : "text-[#E6C687]/75 hover:text-[#FAF3E6]"
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              2D Tree
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#E6C687]/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name or Gam..."
              className="w-40 sm:w-52 rounded-lg bg-[#110A16] border border-[#D4942A]/30 pl-8 pr-3 py-1.5 text-xs text-[#FAF3E6] placeholder:text-[#E6C687]/45 focus:outline-none focus:border-[#F0B94B]"
            />
          </div>

          {/* Generation Filter */}
          <select
            value={generationFilter}
            onChange={(e) =>
              onGenerationFilterChange(e.target.value === "all" ? "all" : Number(e.target.value))
            }
            aria-label="Filter by generation"
            className="rounded-lg bg-[#110A16] border border-[#D4942A]/30 px-2.5 py-1.5 text-xs text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
          >
            <option value="all">All Gens ({state.members.length})</option>
            {generations.map((g) => (
              <option key={g} value={g}>
                Gen {g}
              </option>
            ))}
          </select>
        </div>

        {/* Right: Actions + Presence + User */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Live Presence Avatars */}
          {state.presence.length > 0 && (
            <div
              className="hidden xl:flex items-center -space-x-1.5 mr-1"
              title={`Online now: ${state.presence.map((p) => `${p.displayName} (${p.activeView.toUpperCase()})`).join(", ")}`}
            >
              {state.presence.slice(0, 4).map((p) => (
                <div
                  key={p.userId}
                  className="w-7 h-7 rounded-full bg-[#2A1B33] border-2 border-[#D4942A] text-[10px] font-bold text-[#F5CE75] flex items-center justify-center relative"
                >
                  {getInitials(p.displayName)}
                  <span className="w-2 h-2 rounded-full bg-emerald-400 border border-[#170F1E] absolute -bottom-0.5 -right-0.5" />
                </div>
              ))}
              {state.presence.length > 4 && (
                <div className="w-7 h-7 rounded-full bg-[#2A1B33] border border-[#D4942A]/60 text-[10px] text-[#E6C687] flex items-center justify-center">
                  +{state.presence.length - 4}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenAddMember}
            className="rounded-lg bg-[#D4942A]/20 hover:bg-[#D4942A]/30 border border-[#D4942A]/55 px-2.5 py-1.5 text-xs font-semibold text-[#F5CE75] flex items-center gap-1 transition cursor-pointer"
            title="Add or propose a new family member"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Node</span>
          </button>

          <button
            type="button"
            onClick={onOpenKinship}
            className="rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/30 px-2.5 py-1.5 text-xs text-[#E6C687] flex items-center gap-1.5 transition cursor-pointer"
            title="Trace relationship between any two relatives"
          >
            <GitBranch className="w-3.5 h-3.5 text-[#F0B94B]" />
            <span className="hidden md:inline">Kinship</span>
          </button>

          <button
            type="button"
            onClick={onOpenApprovals}
            className="relative rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/30 px-2.5 py-1.5 text-xs text-[#E6C687] flex items-center gap-1.5 transition cursor-pointer"
            title="Approval Queue"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-[#F0B94B]" />
            <span className="hidden md:inline">Approvals</span>
            {pendingCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#C53B3C] text-white text-[10px] font-bold">
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenVersions}
            className="rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/30 px-2.5 py-1.5 text-xs text-[#E6C687] flex items-center gap-1.5 transition cursor-pointer"
            title="Version Control & Rollback"
          >
            <History className="w-3.5 h-3.5 text-[#F0B94B]" />
            <span className="font-mono text-[11px] text-[#F5CE75]">v{latestVersion}</span>
          </button>

          <button
            type="button"
            onClick={onJumpToMyProfile}
            className="rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/30 px-2 py-1.5 text-xs text-[#E6C687] flex items-center gap-1 transition cursor-pointer"
            title={
              currentUser.claimedMemberId
                ? "Jump to your claimed profile"
                : "Select a node to claim as your personal profile"
            }
          >
            <UserCircle2 className="w-3.5 h-3.5 text-[#F0B94B]" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/30 p-1.5 text-[#E6C687] transition cursor-pointer"
            title="Roles & Family Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <div className="hidden lg:block">
            <RoleBadge role={currentUser.role} compact />
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg bg-[#24172D] hover:bg-[#9E2A2B]/40 border border-[#D4942A]/25 p-1.5 text-[#E6C687]/80 hover:text-white transition cursor-pointer"
            title="Switch Family or Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
