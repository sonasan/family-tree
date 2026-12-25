import React, { useMemo, useState } from "react";
import { ArrowRight, GitBranch, Sparkles, X } from "lucide-react";
import { findRelationshipPath } from "../../shared/genealogy.js";
import type { MemberNode } from "../../shared/types.js";

interface KinshipModalProps {
  members: MemberNode[];
  onClose: () => void;
  onHighlightPath: (ids: string[]) => void;
}

export function KinshipModal({ members, onClose, onHighlightPath }: KinshipModalProps) {
  const [fromId, setFromId] = useState(members[0]?.id ?? "");
  const [toId, setToId] = useState(members[members.length - 1]?.id ?? "");

  const result = useMemo(() => {
    if (!fromId || !toId) return null;
    return findRelationshipPath(members, fromId, toId);
  }, [members, fromId, toId]);

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#1F1426] border border-[#D4942A]/50 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D4942A]/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-[#F0B94B]" />
            <h3 className="font-heritage text-base font-bold text-[#FAF3E6]">
              Kinship &amp; Lineage Finder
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

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                From Family Member
              </label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (Gen {m.generation})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#E6C687]/75 mb-1">
                To Family Member
              </label>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="w-full rounded-lg bg-[#120B17] border border-[#D4942A]/35 px-3 py-2 text-xs text-[#FAF3E6]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (Gen {m.generation})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {result && (
            <div className="parchment-card rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heritage text-base font-bold text-[#3B2314]">
                  {result.englishLabel}
                </span>
                <span className="font-gujarati text-sm font-semibold text-[#9E2A2B]">
                  {result.gujaratiLabel}
                </span>
              </div>
              <p className="text-xs text-[#5B3B24]">{result.description}</p>

              {result.connected && result.pathIds.length > 1 && (
                <div className="pt-2 border-t border-[#D4942A]/35 flex flex-wrap items-center gap-1.5 text-xs">
                  {result.pathIds.map((id, idx) => (
                    <React.Fragment key={id}>
                      <span className="px-2 py-0.5 rounded-full bg-[#3B2314]/10 text-[#3B2314] font-semibold">
                        {byId.get(id)?.fullName ?? id}
                      </span>
                      {idx < result.pathIds.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-[#9E2A2B]" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                onHighlightPath([]);
                onClose();
              }}
              className="text-xs text-[#E6C687]/75 hover:text-white cursor-pointer"
            >
              Clear Highlight
            </button>
            <button
              type="button"
              disabled={!result?.connected}
              onClick={() => {
                if (result?.connected) {
                  onHighlightPath(result.pathIds);
                  onClose();
                }
              }}
              className="rounded-xl bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] font-semibold px-4 py-2 text-xs flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Highlight Path on Tree
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
