import React, { useState } from "react";
import { Check, ClipboardCheck, Clock, X, XCircle } from "lucide-react";
import type { ApprovalProposal, FamilyUser } from "../../shared/types.js";

interface ApprovalsDrawerProps {
  proposals: ApprovalProposal[];
  currentUser: FamilyUser;
  photoUrl: (photo?: string) => string | undefined;
  onClose: () => void;
  onApprove: (proposalId: string, note?: string) => Promise<void>;
  onReject: (proposalId: string, note?: string) => Promise<void>;
}

export function ApprovalsDrawer({
  proposals,
  currentUser,
  photoUrl,
  onClose,
  onApprove,
  onReject
}: ApprovalsDrawerProps) {
  const [filter, setFilter] = useState<"pending" | "history">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pending = proposals.filter((p) => p.status === "pending");
  const history = proposals.filter((p) => p.status !== "pending");
  const list = filter === "pending" ? pending : history;
  const isMaster = currentUser.role === "master";

  return (
    <aside className="fixed right-0 top-[57px] bottom-0 w-full sm:w-[420px] z-30 bg-[#1B1122]/96 border-l border-[#D4942A]/40 backdrop-blur-xl shadow-2xl flex flex-col">
      <div className="p-5 border-b border-[#D4942A]/25 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#F0B94B]" />
            <h2 className="font-heritage text-base font-bold text-[#FAF3E6]">
              Approval Queue
            </h2>
          </div>
          <p className="text-xs text-[#E6C687]/70 mt-0.5">
            {isMaster
              ? "Review and ratify family suggestions as Kula Pramukh"
              : "Track suggestions awaiting Kula Pramukh approval"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#E6C687]/70 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-5 pt-3">
        <div className="grid grid-cols-2 gap-1.5 bg-[#120B17] p-1 rounded-xl border border-[#D4942A]/25">
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filter === "pending" ? "bg-[#D4942A]/25 text-[#F5CE75]" : "text-[#E6C687]/65"
            }`}
          >
            Pending ({pending.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("history")}
            className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filter === "history" ? "bg-[#D4942A]/25 text-[#F5CE75]" : "text-[#E6C687]/65"
            }`}
          >
            Reviewed ({history.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {list.length === 0 ? (
          <div className="rounded-xl border border-[#D4942A]/20 bg-[#140D19]/60 p-6 text-center text-xs text-[#E6C687]/65">
            {filter === "pending"
              ? "No pending proposals right now. All family edits are up to date."
              : "No reviewed proposals yet."}
          </div>
        ) : (
          list.map((p) => (
            <div
              key={p.id}
              className="rounded-xl bg-[#24172D] border border-[#D4942A]/30 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-[#D4942A]/20 text-[#F5CE75]">
                  {p.action.type.replace("_", " ")}
                </span>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    p.status === "pending"
                      ? "bg-amber-500/20 text-amber-300"
                      : p.status === "approved"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {p.status}
                </span>
              </div>

              <div className="text-sm font-medium text-[#FAF3E6] leading-snug">{p.summary}</div>

              {p.action.type === "update_member" && p.action.payload.patch.photo && (
                <img
                  src={photoUrl(p.action.payload.patch.photo)}
                  alt="Suggested profile photo"
                  className="w-28 h-28 rounded-full object-cover border-2 border-[#F0B94B]"
                />
              )}

              {p.action.type === "claim_profile" && p.status === "pending" && isMaster && (
                <p className="text-xs text-[#E6C687]/85 leading-relaxed">
                  Check with them that this account is really theirs. Once approved, they can edit this
                  profile without asking.
                </p>
              )}

              <div className="flex items-center gap-1.5 text-[11px] text-[#E6C687]/65">
                <Clock className="w-3 h-3" />
                <span>
                  Proposed by <strong className="text-[#E6C687]">{p.submittedByName}</strong> ·{" "}
                  {new Date(p.submittedAt).toLocaleString()}
                </span>
              </div>

              {p.reviewNote && (
                <div className="text-xs italic text-[#E6C687]/80 bg-[#140D19]/60 rounded-lg px-2.5 py-1.5">
                  Note from {p.reviewedByName}: "{p.reviewNote}"
                </div>
              )}

              {p.status === "pending" && isMaster && (
                <div className="pt-2 border-t border-[#D4942A]/20 space-y-2">
                  <input
                    type="text"
                    value={notes[p.id] ?? ""}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="Optional Kula Pramukh review note..."
                    className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/30 px-2.5 py-1.5 text-xs text-[#FAF3E6]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={async () => {
                        setBusyId(p.id);
                        try {
                          await onApprove(p.id, notes[p.id]);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold py-2 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {p.action.type === "claim_profile" ? "Approve Claim" : "Approve & Merge"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={async () => {
                        setBusyId(p.id);
                        try {
                          await onReject(p.id, notes[p.id]);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded-lg bg-[#9E2A2B] hover:bg-[#B83435] text-white text-xs font-semibold py-2 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
