import React, { useState } from "react";
import { Check, Copy, Settings, Shield, X } from "lucide-react";
import { ROLE_META, type FamilyUser, type PublicFamilyState, type Role } from "../../shared/types.js";
import { RoleBadge } from "./HeritageOrnaments.js";

interface SettingsModalProps {
  state: PublicFamilyState;
  currentUser: FamilyUser;
  onClose: () => void;
  onToggleEditorApproval: (requireApproval: boolean) => Promise<void>;
  onChangeUserRole: (userId: string, role: Role) => Promise<void>;
}

export function SettingsModal({
  state,
  currentUser,
  onClose,
  onToggleEditorApproval,
  onChangeUserRole
}: SettingsModalProps) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const isMaster = currentUser.role === "master";

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#1F1426] border border-[#D4942A]/50 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D4942A]/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#F0B94B]" />
            <h3 className="font-heritage text-base font-bold text-[#FAF3E6]">
              Samaj Stewardship &amp; Roles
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

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Invite Box */}
          <div className="rounded-xl bg-[#140D19] border border-[#D4942A]/30 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#E6C687]/70">
                Family Code (Share with Relatives)
              </div>
              <div className="font-mono text-lg font-bold text-[#F0B94B] tracking-widest mt-0.5">
                {state.code}
              </div>
            </div>
            <button
              type="button"
              onClick={copyInvite}
              className="rounded-xl bg-[#D4942A]/20 hover:bg-[#D4942A]/30 border border-[#D4942A]/50 px-3.5 py-2 text-xs font-semibold text-[#F5CE75] flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy Code"}
            </button>
          </div>

          {/* Master Approval Lock Toggle */}
          <div className="rounded-xl bg-[#251830] border border-[#D4942A]/30 p-4 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#FAF3E6]">
                <Shield className="w-4 h-4 text-[#F0B94B]" />
                Strict Kula Pramukh Approval Mode
              </div>
              <p className="text-xs text-[#E6C687]/75 mt-1 leading-relaxed">
                When enabled, even <strong>Vansha Lekhak (Editors)</strong> must submit edits and
                new relative links through the Approval Queue before merging into the master tree.
              </p>
            </div>
            <button
              type="button"
              disabled={!isMaster || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onToggleEditorApproval(!state.requireApprovalForEditors);
                } finally {
                  setBusy(false);
                }
              }}
              className={`shrink-0 rounded-full w-12 h-6 transition relative cursor-pointer disabled:opacity-45 ${
                state.requireApprovalForEditors ? "bg-[#D4942A]" : "bg-[#3A2847]"
              }`}
              aria-label="Toggle strict approval mode"
            >
              <span
                className={`absolute top-0.5 w-5 h-5 rounded-full bg-[#FAF3E6] transition-transform ${
                  state.requireApprovalForEditors ? "left-6" : "left-0.5"
                }`}
              />
            </button>
          </div>

          {/* Member Roles List */}
          <div>
            <div className="text-xs uppercase tracking-wider text-[#E6C687]/75 mb-2.5">
              Registered Family Accounts ({state.users.length})
            </div>
            {isMaster && (
              <p className="text-xs text-[#E6C687]/75 mb-2.5 leading-relaxed">
                Everyone who signs up starts as a Sadasya (Member). You can give them more access here,
                including making them another Kula Pramukh.
              </p>
            )}
            <div className="space-y-2">
              {state.users.map((u) => (
                <div
                  key={u.id}
                  className="rounded-xl bg-[#160E1C] border border-[#D4942A]/20 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#FAF3E6] truncate">
                        {u.displayName}
                        {u.id === currentUser.id && (
                          <span className="ml-2 text-[10px] text-[#7DE2DE]">(You)</span>
                        )}
                      </div>
                      <div className="mt-1">
                        <RoleBadge role={u.role} />
                        {!u.hasPassword && (
                          <span className="ml-2 text-[11px] text-[#F5CE75]">No password yet</span>
                        )}
                      </div>
                    </div>
                    {isMaster && (
                      <div className="shrink-0">
                        <select
                          aria-label={`Role for ${u.displayName}`}
                          value={u.role}
                          disabled={busy}
                          onChange={async (e) => {
                            setBusy(true);
                            try {
                              await onChangeUserRole(u.id, e.target.value as Role);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="rounded-lg bg-[#24172D] border border-[#D4942A]/35 px-2.5 py-1.5 text-xs text-[#FAF3E6]"
                        >
                          {(["master", "editor", "member"] as Role[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_META[r].gujaratiTitle} ({ROLE_META[r].englishSubtitle})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
