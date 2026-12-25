import React, { useState } from "react";
import { History, RotateCcw, X } from "lucide-react";
import type { FamilyUser, TreeVersion } from "../../shared/types.js";

interface VersionsDrawerProps {
  versions: TreeVersion[];
  currentUser: FamilyUser;
  onClose: () => void;
  onRestore: (versionId: string) => Promise<void>;
}

export function VersionsDrawer({
  versions,
  currentUser,
  onClose,
  onRestore
}: VersionsDrawerProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const isMaster = currentUser.role === "master";
  const ordered = [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
  const latestNum = ordered[0]?.versionNumber ?? 1;

  return (
    <aside className="fixed right-0 top-[57px] bottom-0 w-full sm:w-[420px] z-30 bg-[#1B1122]/96 border-l border-[#D4942A]/40 backdrop-blur-xl shadow-2xl flex flex-col">
      <div className="p-5 border-b border-[#D4942A]/25 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#F0B94B]" />
            <h2 className="font-heritage text-base font-bold text-[#FAF3E6]">
              Chronicle Version Control
            </h2>
          </div>
          <p className="text-xs text-[#E6C687]/70 mt-0.5">
            Every approved edit creates an immutable snapshot with one-click rollback.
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

      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {ordered.map((v) => {
          const isLatest = v.versionNumber === latestNum;
          return (
            <div
              key={v.id}
              className={`rounded-xl p-4 border space-y-2 ${
                isLatest
                  ? "bg-[#2C1C38] border-[#F0B94B]/65"
                  : "bg-[#22152B] border-[#D4942A]/25"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#D4942A]/25 text-[#F5CE75]">
                    v{v.versionNumber}
                  </span>
                  {isLatest && (
                    <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full">
                      Live
                    </span>
                  )}
                  {v.restoredFromVersion && (
                    <span className="text-[10px] text-[#E6C687]/80 bg-[#9E2A2B]/30 px-2 py-0.5 rounded-full">
                      Restored from v{v.restoredFromVersion}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-[#E6C687]/60">
                  {v.snapshot.length} members
                </span>
              </div>

              <div className="text-sm font-medium text-[#FAF3E6] leading-snug">{v.summary}</div>

              <div className="text-[11px] text-[#E6C687]/65">
                By <strong className="text-[#E6C687]">{v.authorName}</strong> ·{" "}
                {new Date(v.timestamp).toLocaleString()}
              </div>

              {/* Diff Pills */}
              {(v.diff.added.length > 0 ||
                v.diff.modified.length > 0 ||
                v.diff.removed.length > 0) && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {v.diff.added.map((name) => (
                    <span
                      key={`add-${name}`}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    >
                      + {name}
                    </span>
                  ))}
                  {v.diff.modified.map((name) => (
                    <span
                      key={`mod-${name}`}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30"
                    >
                      ~ {name}
                    </span>
                  ))}
                  {v.diff.removed.map((name) => (
                    <span
                      key={`rem-${name}`}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30"
                    >
                      - {name}
                    </span>
                  ))}
                </div>
              )}

              {!isLatest && isMaster && (
                <div className="pt-2 border-t border-[#D4942A]/20">
                  <button
                    type="button"
                    disabled={busyId === v.id}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `Restore the family tree to v${v.versionNumber}? This will safely create v${
                            latestNum + 1
                          } so nothing is ever lost.`
                        )
                      )
                        return;
                      setBusyId(v.id);
                      try {
                        await onRestore(v.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="rounded-lg bg-[#D4942A]/20 hover:bg-[#D4942A]/35 border border-[#D4942A]/50 text-[#F5CE75] text-xs font-semibold px-3 py-1.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {busyId === v.id ? "Restoring..." : `Restore v${v.versionNumber}`}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
