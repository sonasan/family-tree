import React, { useState } from "react";
import { Check, Copy, KeyRound, Settings, Shield, Unlink, UserMinus, X } from "lucide-react";
import { MIN_PASSWORD_LENGTH, ROLE_META, type FamilyUser, type PublicFamilyState, type Role } from "../../shared/types.js";
import { RoleBadge } from "./HeritageOrnaments.js";

interface SettingsModalProps {
  state: PublicFamilyState;
  currentUser: FamilyUser;
  onClose: () => void;
  onToggleEditorApproval: (requireApproval: boolean) => Promise<void>;
  onChangeUserRole: (userId: string, role: Role) => Promise<void>;
  /** Unlinks a person in the tree from the account that claimed them. */
  onRemoveClaim: (memberId: string) => Promise<void>;
  onRemoveUser: (userId: string) => Promise<void>;
  /** Gives back the link, or null if it could not be made. */
  onCreateResetLink: (userId: string) => Promise<string | null>;
  /** Gives back whether the password was changed. */
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
}

const passwordInputClass =
  "w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]";

export function SettingsModal({
  state,
  currentUser,
  onClose,
  onToggleEditorApproval,
  onChangeUserRole,
  onRemoveClaim,
  onRemoveUser,
  onCreateResetLink,
  onChangePassword
}: SettingsModalProps) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [resetLink, setResetLink] = useState<{ userId: string; url: string } | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const isMaster = currentUser.role === "master";

  const copy = async (what: "code" | "link", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (await onChangePassword(currentPassword, newPassword)) {
        setCurrentPassword("");
        setNewPassword("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#1F1426] border border-[#D4942A]/50 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D4942A]/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#F0B94B]" />
            <h3 className="font-heritage text-base font-bold text-[#FAF3E6]">
              Family Settings &amp; Roles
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
              onClick={() => copy("code", state.code)}
              className="rounded-xl bg-[#D4942A]/20 hover:bg-[#D4942A]/30 border border-[#D4942A]/50 px-3.5 py-2 text-xs font-semibold text-[#F5CE75] flex items-center gap-1.5 cursor-pointer"
            >
              {copied === "code" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === "code" ? "Copied" : "Copy Code"}
            </button>
          </div>

          {/* Admin Approval Lock Toggle */}
          <div className="rounded-xl bg-[#251830] border border-[#D4942A]/30 p-4 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#FAF3E6]">
                <Shield className="w-4 h-4 text-[#F0B94B]" />
                Strict Family Admin Approval Mode
              </div>
              <p className="text-xs text-[#E6C687]/75 mt-1 leading-relaxed">
                When enabled, even <strong>Editors</strong> must submit edits and
                new relative links through the Approval Queue before merging into the main tree.
                Everyone can still update the profile they claimed.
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

          {/* Own password */}
          <form
            onSubmit={submitPassword}
            className="rounded-xl bg-[#251830] border border-[#D4942A]/30 p-4 space-y-3"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#FAF3E6]">
              <KeyRound className="w-4 h-4 text-[#F0B94B]" />
              Change My Password
            </div>
            {currentUser.username && (
              <p className="text-xs text-[#E6C687]/80">
                You log in as <span className="font-mono text-[#FAF3E6]">{currentUser.username}</span>
              </p>
            )}
            <input type="hidden" autoComplete="username" value={currentUser.username ?? ""} readOnly />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-[#E6C687]/80 space-y-1">
                <span>Current password</span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={passwordInputClass}
                />
              </label>
              <label className="text-xs text-[#E6C687]/80 space-y-1">
                <span>New password (at least {MIN_PASSWORD_LENGTH} characters)</span>
                <input
                  type="password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={passwordInputClass}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#D4942A]/20 hover:bg-[#D4942A]/30 border border-[#D4942A]/50 px-3.5 py-2 text-xs font-semibold text-[#F5CE75] cursor-pointer disabled:opacity-45"
            >
              Change Password
            </button>
          </form>

          {/* Member Roles List */}
          <div>
            <div className="text-xs uppercase tracking-wider text-[#E6C687]/75 mb-2.5">
              Registered Family Accounts ({state.users.length})
            </div>
            {isMaster && (
              <p className="text-xs text-[#E6C687]/75 mb-2.5 leading-relaxed">
                Everyone who signs up starts as a Member. You can give them more access here,
                including making them another Family Admin. If someone forgets their password, send them
                a password link.
              </p>
            )}
            <div className="space-y-2">
              {state.users.map((u) => {
                const person = state.members.find((m) => m.id === u.claimedMemberId);
                return (
                  <div
                    key={u.id}
                    className="rounded-xl bg-[#160E1C] border border-[#D4942A]/20 px-3.5 py-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#FAF3E6] truncate">
                          {u.displayName}
                          {u.id === currentUser.id && (
                            <span className="ml-2 text-[10px] text-[#7DE2DE]">(You)</span>
                          )}
                        </div>
                        {u.username && (
                          <div className="font-mono text-[11px] text-[#E6C687]/85 truncate">{u.username}</div>
                        )}
                        <div className="mt-1">
                          <RoleBadge role={u.role} />
                          {!u.hasPassword && (
                            <span className="ml-2 text-[11px] text-[#F5CE75]">No password yet</span>
                          )}
                        </div>
                        <div className="mt-1.5 text-[11px] text-[#E6C687]/85">
                          {person ? `Linked to ${person.fullName} in the tree` : "Not linked to anyone in the tree"}
                        </div>
                        {isMaster && person && (
                          <button
                            type="button"
                            aria-label={`Unlink ${u.displayName} from ${person.fullName}`}
                            disabled={busy}
                            onClick={async () => {
                              const question = `Unlink the account of ${u.displayName} from ${person.fullName}? The account and the person both stay.`;
                              if (!window.confirm(question)) return;
                              setBusy(true);
                              try {
                                await onRemoveClaim(person.id);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="mt-1.5 rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/35 px-2.5 py-1.5 text-xs text-[#F5CE75] flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            Unlink
                          </button>
                        )}
                      </div>
                      {isMaster && (
                        <div className="shrink-0 flex flex-col items-start sm:items-end gap-2">
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const url = await onCreateResetLink(u.id);
                                  setResetLink(url ? { userId: u.id, url } : null);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="rounded-lg bg-[#24172D] hover:bg-[#2F1E3B] border border-[#D4942A]/35 px-2.5 py-1.5 text-xs text-[#F5CE75] flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              Password Link
                            </button>
                          )}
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
                                {ROLE_META[r].title}
                              </option>
                            ))}
                          </select>
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              aria-label={`Remove the account of ${u.displayName}`}
                              disabled={busy}
                              onClick={async () => {
                                const question = `Remove the account of ${u.displayName}? They are logged out and lose access. Their person in the tree and the changes they made stay. Anyone who has the Family Code can still sign up again as a new member.`;
                                if (!window.confirm(question)) return;
                                setBusy(true);
                                try {
                                  await onRemoveUser(u.id);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="rounded-lg border border-[#9E2A2B]/70 hover:bg-[#9E2A2B]/30 px-2.5 py-1.5 text-xs text-[#F6B4B5] flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              Remove Account
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {resetLink?.userId === u.id && (
                      <div className="mt-2.5 border-t border-[#D4942A]/20 pt-2.5">
                        <p className="text-xs text-[#E6C687]/85">
                          Send this only to {u.displayName}. Whoever opens it can use their account. It works
                          once, for 3 days.
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <input
                            readOnly
                            aria-label={`Password link for ${u.displayName}`}
                            value={resetLink.url}
                            onFocus={(e) => e.target.select()}
                            className={`${passwordInputClass} font-mono text-xs`}
                          />
                          <button
                            type="button"
                            onClick={() => copy("link", resetLink.url)}
                            className="shrink-0 rounded-lg bg-[#D4942A]/20 hover:bg-[#D4942A]/30 border border-[#D4942A]/50 px-3 py-2 text-xs font-semibold text-[#F5CE75] cursor-pointer"
                          >
                            {copied === "link" ? "Copied" : "Copy Link"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
