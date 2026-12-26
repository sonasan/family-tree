import React, { useMemo, useState } from "react";
import {
  X,
  Users,
  Trees,
  MapPin,
  Cake,
  Heart,
  Clock,
  Flame,
  Sparkles,
  ArrowUpRight
} from "lucide-react";
import type { MemberNode, SubTree } from "../../shared/types";
import { computeFamilyInsights } from "../../shared/genealogy";

interface FamilyInsightsModalProps {
  open: boolean;
  familyName: string;
  members: MemberNode[];
  subTrees: SubTree[];
  onClose: () => void;
  onSelectMember: (memberId: string) => void;
  onFilterByPlace: (placeQuery: string) => void;
}

type InsightsTab = "overview" | "celebrations" | "timeline";

export const FamilyInsightsModal: React.FC<FamilyInsightsModalProps> = ({
  open,
  familyName,
  members,
  subTrees,
  onClose,
  onSelectMember,
  onFilterByPlace
}) => {
  const [tab, setTab] = useState<InsightsTab>("overview");
  const insights = useMemo(() => computeFamilyInsights(members, subTrees), [members, subTrees]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-200/80 bg-[#FDF9F0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-200/70 bg-gradient-to-r from-[#2C1810] via-[#4A2516] to-[#2C1810] px-6 py-4 text-amber-50">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Parivar Atlas · પરિવાર નકશો
            </div>
            <h2 className="font-display mt-0.5 text-xl font-bold text-white">{familyName}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-amber-200 transition hover:bg-white/10 hover:text-white"
            aria-label="Close Parivar Atlas"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-2.5 border-b border-amber-200/70 bg-[#FAF2E1] px-6 py-3.5 sm:grid-cols-4">
          <div className="rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C7560]">
              <Users className="h-3.5 w-3.5 text-[#B84A27]" />
              Total Members
            </div>
            <div className="font-display mt-0.5 text-2xl font-bold text-[#2C1810]">
              {insights.totalMembers}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C7560]">
              <Trees className="h-3.5 w-3.5 text-[#1F6E6C]" />
              Banyan Trees
            </div>
            <div className="font-display mt-0.5 text-2xl font-bold text-[#2C1810]">
              {insights.totalSubTrees}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C7560]">
              <Clock className="h-3.5 w-3.5 text-[#D4942A]" />
              Generations
            </div>
            <div className="font-display mt-0.5 text-2xl font-bold text-[#2C1810]">
              {insights.generationsCount}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C7560]">
              <Flame className="h-3.5 w-3.5 text-amber-600" />
              Living / Smriti
            </div>
            <div className="font-display mt-0.5 text-2xl font-bold text-[#2C1810]">
              {insights.livingCount}
              <span className="text-sm font-medium text-[#8C7560]"> / {insights.ancestorCount}</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-amber-200/70 bg-[#FDF9F0] px-6 pt-2.5">
          {[
            { id: "overview" as const, label: "Gams & Diaspora" },
            {
              id: "celebrations" as const,
              label: `Celebrations (${insights.upcomingCelebrations.length})`
            },
            {
              id: "timeline" as const,
              label: `Decade Timeline (${insights.decadeTimeline.length})`
            }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-t-lg border-b-2 px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "border-[#B84A27] text-[#B84A27]"
                  : "border-transparent text-[#6B5744] hover:text-[#2C1810]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === "overview" && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Top Ancestral Gams */}
              <div className="rounded-xl border border-amber-200/80 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#2C1810]">
                    <MapPin className="h-4 w-4 text-[#B84A27]" />
                    Ancestral Gams (Roots)
                  </h3>
                  <span className="text-[11px] text-[#8C7560]">Click to filter grove</span>
                </div>
                {insights.topGams.length === 0 ? (
                  <p className="text-xs text-[#8C7560]">No ancestral villages recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {insights.topGams.map((item) => {
                      const pct = Math.max(8, Math.round((item.count / Math.max(1, insights.totalMembers)) * 100));
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => {
                            onFilterByPlace(item.name);
                            onClose();
                          }}
                          className="group block w-full rounded-lg border border-amber-100 bg-[#FDF9F0] px-3 py-2 text-left transition hover:border-amber-300 hover:bg-amber-50/70"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-[#2C1810]">
                            <span className="truncate">{item.name}</span>
                            <span className="inline-flex items-center gap-1 text-[#B84A27]">
                              {item.count}
                              <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#D4942A] to-[#B84A27]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top Current Cities */}
              <div className="rounded-xl border border-amber-200/80 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#2C1810]">
                    <MapPin className="h-4 w-4 text-[#1F6E6C]" />
                    Global Diaspora Cities
                  </h3>
                  <span className="text-[11px] text-[#8C7560]">Click to filter grove</span>
                </div>
                {insights.topCities.length === 0 ? (
                  <p className="text-xs text-[#8C7560]">No current cities recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {insights.topCities.map((item) => {
                      const pct = Math.max(8, Math.round((item.count / Math.max(1, insights.totalMembers)) * 100));
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => {
                            onFilterByPlace(item.name);
                            onClose();
                          }}
                          className="group block w-full rounded-lg border border-amber-100 bg-[#FDF9F0] px-3 py-2 text-left transition hover:border-teal-300 hover:bg-teal-50/50"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-[#2C1810]">
                            <span className="truncate">{item.name}</span>
                            <span className="inline-flex items-center gap-1 text-[#1F6E6C]">
                              {item.count}
                              <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#1F6E6C] to-[#3A9A96]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "celebrations" && (
            <div className="space-y-2.5">
              {insights.upcomingCelebrations.length === 0 ? (
                <div className="rounded-xl border border-amber-200/70 bg-white p-6 text-center text-sm text-[#6B5744]">
                  Add birthdays or marriage anniversaries to member profiles to track upcoming family celebrations.
                </div>
              ) : (
                insights.upcomingCelebrations.map((ev) => (
                  <button
                    key={`${ev.kind}-${ev.memberId}`}
                    type="button"
                    onClick={() => {
                      onSelectMember(ev.memberId);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-200/70 bg-white px-4 py-3 text-left transition hover:border-amber-400 hover:bg-amber-50/50"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          ev.kind === "birthday"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {ev.kind === "birthday" ? (
                          <Cake className="h-4 w-4" />
                        ) : (
                          <Heart className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#2C1810]">{ev.fullName}</div>
                        <div className="text-xs text-[#6B5744]">
                          {ev.kind === "birthday" ? "Birthday" : "Anniversary"} · {ev.dateLabel}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        ev.daysAway === 0
                          ? "bg-[#B84A27] text-white"
                          : ev.daysAway <= 14
                            ? "bg-amber-100 text-amber-900"
                            : "bg-stone-100 text-[#6B5744]"
                      }`}
                    >
                      {ev.daysAway === 0 ? "Today!" : `in ${ev.daysAway}d`}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {tab === "timeline" && (
            <div className="space-y-3">
              {insights.decadeTimeline.length === 0 ? (
                <p className="text-sm text-[#6B5744]">Add birth dates to build the generational timeline.</p>
              ) : (
                insights.decadeTimeline.map((bucket) => (
                  <div
                    key={bucket.decade}
                    className="rounded-xl border border-amber-200/70 bg-white px-4 py-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-base font-bold text-[#B84A27]">
                        {bucket.decade}
                      </span>
                      <span className="rounded-full bg-amber-100/80 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        {bucket.count} {bucket.count === 1 ? "member" : "members"} born
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {bucket.highlights.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            onSelectMember(m.id);
                            onClose();
                          }}
                          className="rounded-lg border border-amber-200/70 bg-[#FDF9F0] px-2.5 py-1 text-xs font-medium text-[#2C1810] transition hover:border-[#B84A27] hover:bg-amber-50"
                        >
                          {m.fullName}
                          <span className="ml-1 text-[#8C7560]">({m.year})</span>
                        </button>
                      ))}
                      {bucket.count > bucket.highlights.length && (
                        <span className="px-2 py-1 text-xs text-[#8C7560]">
                          +{bucket.count - bucket.highlights.length} more
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
