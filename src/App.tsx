import React, { useEffect, useMemo, useState } from "react";
import { computeTreeLayout } from "../shared/genealogy.js";
import type {
  FamilyUser,
  MemberNode,
  PublicFamilyState,
  RelationType,
  Role,
  SessionInfo
} from "../shared/types.js";
import { api } from "./api.js";
import { AddMemberModal } from "./components/AddMemberModal.js";
import { ApprovalsDrawer } from "./components/ApprovalsDrawer.js";
import { EntryPortal } from "./components/EntryPortal.js";
import { KinshipModal } from "./components/KinshipModal.js";
import { ProfileDrawer } from "./components/ProfileDrawer.js";
import { SettingsModal } from "./components/SettingsModal.js";
import { TopBar } from "./components/TopBar.js";
import { TreeView2D } from "./components/TreeView2D.js";
import { TreeView3D } from "./components/TreeView3D.js";
import { VersionsDrawer } from "./components/VersionsDrawer.js";

const SESSION_KEY = "samaj_family_session_v1";

export function App() {
  const [session, setSession] = useState<SessionInfo | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as SessionInfo) : null;
    } catch {
      return null;
    }
  });
  const [state, setState] = useState<PublicFamilyState | null>(null);
  const [viewMode, setViewMode] = useState<"2d" | "3d">("3d");
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<"none" | "approvals" | "versions">("none");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showKinshipModal, setShowKinshipModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [generationFilter, setGenerationFilter] = useState<number | "all">("all");
  const [highlightedPathIds, setHighlightedPathIds] = useState<string[]>([]);
  const [toast, setToast] = useState<{ text: string; tone: "gold" | "error" } | null>(null);

  const showToast = (text: string, tone: "gold" | "error" = "gold") => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  // Restore session on reload
  useEffect(() => {
    if (!session || state) return;
    api
      .getFamily(session.familyCode, session.token)
      .then((res) => {
        setState(res.state);
        setSession((prev) => (prev ? { ...prev, user: res.user } : null));
      })
      .catch(() => {
        sessionStorage.removeItem(SESSION_KEY);
        setSession(null);
      });
  }, [session, state]);

  // Live SSE multiplayer subscription
  useEffect(() => {
    if (!session) return;
    const unsubscribe = api.subscribeEvents(
      session.familyCode,
      session.token,
      viewMode,
      {
        onState: (nextState) => {
          setState(nextState);
          const refreshedUser = nextState.users.find((u) => u.id === session.user.id);
          if (refreshedUser) {
            setSession((prev) => (prev ? { ...prev, user: refreshedUser } : null));
          }
        },
        onPresence: (presence) => {
          setState((prev) => (prev ? { ...prev, presence } : prev));
        }
      }
    );
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, session?.familyCode]);

  // Report active view / selected node to presence hub
  useEffect(() => {
    if (!session) return;
    api
      .updatePresence(session.familyCode, session.token, {
        activeView: viewMode,
        selectedMemberId: selectedMemberId ?? undefined
      })
      .catch(() => {
        // non-fatal
      });
  }, [session, viewMode, selectedMemberId]);

  const handleAuthenticated = (newSession: SessionInfo, initialState: PublicFamilyState) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
    setSession(newSession);
    setState(initialState);
    setSelectedMemberId(null);
    setActiveDrawer("none");
    showToast(`Welcome to ${initialState.name}, ${newSession.user.displayName}!`);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setState(null);
    setSelectedMemberId(null);
    setHighlightedPathIds([]);
  };

  const layout = useMemo(() => {
    return computeTreeLayout(state?.members ?? []);
  }, [state?.members]);

  const matchingIds = useMemo(() => {
    if (!state) return null;
    const q = searchQuery.trim().toLowerCase();
    const hasFilter = q.length > 0 || generationFilter !== "all";
    if (!hasFilter) return null;
    const set = new Set<string>();
    for (const m of state.members) {
      const genOk = generationFilter === "all" || m.generation === generationFilter;
      const textOk =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        (m.gujaratiName?.toLowerCase().includes(q) ?? false) ||
        (m.nickname?.toLowerCase().includes(q) ?? false) ||
        (m.birthPlace?.toLowerCase().includes(q) ?? false) ||
        (m.currentCity?.toLowerCase().includes(q) ?? false);
      if (genOk && textOk) set.add(m.id);
    }
    return set;
  }, [state, searchQuery, generationFilter]);

  const highlightedSet = useMemo(() => new Set(highlightedPathIds), [highlightedPathIds]);

  const currentUser: FamilyUser | null = useMemo(() => {
    if (!session) return null;
    return state?.users.find((u) => u.id === session.user.id) ?? session.user;
  }, [session, state?.users]);

  const selectedMember = useMemo(() => {
    if (!state || !selectedMemberId) return null;
    return state.members.find((m) => m.id === selectedMemberId) ?? null;
  }, [state, selectedMemberId]);

  if (!session || !state || !currentUser) {
    return <EntryPortal onAuthenticated={handleAuthenticated} />;
  }

  const runAction = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#140D19]">
      <TopBar
        state={state}
        currentUser={currentUser}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        generationFilter={generationFilter}
        onGenerationFilterChange={setGenerationFilter}
        generations={layout.generations}
        onOpenApprovals={() => {
          setSelectedMemberId(null);
          setActiveDrawer((d) => (d === "approvals" ? "none" : "approvals"));
        }}
        onOpenVersions={() => {
          setSelectedMemberId(null);
          setActiveDrawer((d) => (d === "versions" ? "none" : "versions"));
        }}
        onOpenKinship={() => setShowKinshipModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenAddMember={() => setShowAddModal(true)}
        onJumpToMyProfile={() => {
          if (currentUser.claimedMemberId) {
            setActiveDrawer("none");
            setSelectedMemberId(currentUser.claimedMemberId);
          } else {
            showToast("Click any member card and press 'Claim as My Profile' to link yourself.");
          }
        }}
        onLogout={handleLogout}
      />

      {/* Main 3D / 2D Stage */}
      <main className="relative flex-1 flex overflow-hidden">
        {viewMode === "3d" ? (
          <TreeView3D
            layout={layout}
            selectedMemberId={selectedMemberId}
            claimedMemberId={currentUser.claimedMemberId}
            highlightedIds={highlightedSet}
            matchingIds={matchingIds}
            onSelectMember={(id) => {
              setActiveDrawer("none");
              setSelectedMemberId(id);
            }}
            onSwitchTo2D={() => setViewMode("2d")}
          />
        ) : (
          <TreeView2D
            layout={layout}
            selectedMemberId={selectedMemberId}
            claimedMemberId={currentUser.claimedMemberId}
            highlightedIds={highlightedSet}
            matchingIds={matchingIds}
            drawerOpen={Boolean(selectedMember || activeDrawer !== "none")}
            onSelectMember={(id) => {
              setActiveDrawer("none");
              setSelectedMemberId(id);
            }}
          />
        )}

        {/* Active Kinship Highlight Pill */}
        {highlightedPathIds.length > 0 && (
          <div className="absolute top-4 left-5 z-20 rounded-full bg-[#9E2A2B]/90 border border-[#F0B94B] px-3.5 py-1.5 text-xs text-[#FAF3E6] flex items-center gap-2 shadow-lg">
            <span>Kinship path highlighted ({highlightedPathIds.length} relatives)</span>
            <button
              type="button"
              onClick={() => setHighlightedPathIds([])}
              className="underline font-semibold hover:text-[#F0B94B] cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {/* Profile Drawer */}
        {selectedMember && activeDrawer === "none" && (
          <ProfileDrawer
            member={selectedMember}
            state={state}
            currentUser={currentUser}
            onClose={() => setSelectedMemberId(null)}
            onSelectMember={(id) => setSelectedMemberId(id)}
            onClaimProfile={(memberId) =>
              runAction(async () => {
                const res = await api.claimProfile(session.familyCode, session.token, memberId);
                setState(res.state);
                setSession((prev) => (prev ? { ...prev, user: res.user } : null));
                showToast("Profile claimed! You can now update your own details directly.");
              })
            }
            onUpdateMember={(memberId, patch) =>
              runAction(async () => {
                const res = await api.updateMember(
                  session.familyCode,
                  session.token,
                  memberId,
                  patch
                );
                setState(res.state);
                showToast(
                  res.applied
                    ? `Saved changes (v${res.version?.versionNumber}).`
                    : "Edit submitted to Kula Pramukh Approval Queue."
                );
              })
            }
            onDeleteMember={(memberId) =>
              runAction(async () => {
                const res = await api.deleteMember(session.familyCode, session.token, memberId);
                setState(res.state);
                if (res.applied) setSelectedMemberId(null);
                showToast(
                  res.applied
                    ? `Member removed (v${res.version?.versionNumber}).`
                    : "Removal proposal sent to Kula Pramukh."
                );
              })
            }
            onLinkExisting={(sourceId, targetId, relType) =>
              runAction(async () => {
                const res = await api.linkRelation(session.familyCode, session.token, {
                  sourceMemberId: sourceId,
                  targetMemberId: targetId,
                  relationType: relType
                });
                setState(res.state);
                showToast(
                  res.applied
                    ? `Relative linked (v${res.version?.versionNumber}).`
                    : "Relationship link submitted for Kula Pramukh approval."
                );
              })
            }
            onCreateLinkedMember={(member, linkToMemberId, relationType) =>
              runAction(async () => {
                const res = await api.addMember(session.familyCode, session.token, {
                  member,
                  linkToMemberId,
                  relationType
                });
                setState(res.state);
                if (res.applied && res.createdMemberId) {
                  setSelectedMemberId(res.createdMemberId);
                }
                showToast(
                  res.applied
                    ? `Added ${member.fullName} (v${res.version?.versionNumber}).`
                    : `Proposal to add ${member.fullName} sent to Kula Pramukh.`
                );
              })
            }
          />
        )}

        {/* Approvals Drawer */}
        {activeDrawer === "approvals" && (
          <ApprovalsDrawer
            proposals={state.proposals}
            currentUser={currentUser}
            onClose={() => setActiveDrawer("none")}
            onApprove={(proposalId, note) =>
              runAction(async () => {
                const res = await api.approveProposal(
                  session.familyCode,
                  session.token,
                  proposalId,
                  note
                );
                setState(res.state);
                showToast(`Approved & merged as v${res.version.versionNumber}.`);
              })
            }
            onReject={(proposalId, note) =>
              runAction(async () => {
                const res = await api.rejectProposal(
                  session.familyCode,
                  session.token,
                  proposalId,
                  note
                );
                setState(res.state);
                showToast("Proposal declined.");
              })
            }
          />
        )}

        {/* Versions Drawer */}
        {activeDrawer === "versions" && (
          <VersionsDrawer
            versions={state.versions}
            currentUser={currentUser}
            onClose={() => setActiveDrawer("none")}
            onRestore={(versionId) =>
              runAction(async () => {
                const res = await api.restoreVersion(
                  session.familyCode,
                  session.token,
                  versionId
                );
                setState(res.state);
                showToast(`Restored snapshot as v${res.version.versionNumber}.`);
              })
            }
          />
        )}
      </main>

      {/* Modals */}
      {showAddModal && (
        <AddMemberModal
          state={state}
          currentUser={currentUser}
          onClose={() => setShowAddModal(false)}
          onSubmit={(member: Omit<MemberNode, "id" | "updatedAt" | "updatedBy">, linkTo?: string, rel?: RelationType) =>
            runAction(async () => {
              const res = await api.addMember(session.familyCode, session.token, {
                member,
                linkToMemberId: linkTo,
                relationType: rel
              });
              setState(res.state);
              if (res.applied && res.createdMemberId) {
                setSelectedMemberId(res.createdMemberId);
              }
              showToast(
                res.applied
                  ? `Added ${member.fullName} (v${res.version?.versionNumber}).`
                  : `Proposal to add ${member.fullName} sent for approval.`
              );
            })
          }
        />
      )}

      {showKinshipModal && (
        <KinshipModal
          members={state.members}
          onClose={() => setShowKinshipModal(false)}
          onHighlightPath={(ids) => setHighlightedPathIds(ids)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          state={state}
          currentUser={currentUser}
          onClose={() => setShowSettingsModal(false)}
          onToggleEditorApproval={(reqApproval) =>
            runAction(async () => {
              const res = await api.updateSettings(session.familyCode, session.token, {
                requireApprovalForEditors: reqApproval
              });
              setState(res.state);
              showToast(
                reqApproval
                  ? "Strict Kula Pramukh approval enabled for Editors."
                  : "Editors can now apply updates directly."
              );
            })
          }
          onChangeUserRole={(userId: string, role: Role) =>
            runAction(async () => {
              const res = await api.updateUserRole(
                session.familyCode,
                session.token,
                userId,
                role
              );
              setState(res.state);
              showToast(`Updated role for ${res.updatedUser.displayName}.`);
            })
          }
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-full px-5 py-2.5 text-xs font-semibold shadow-2xl border backdrop-blur-md ${
            toast.tone === "error"
              ? "bg-[#9E2A2B]/95 border-[#F6B4B5] text-white"
              : "bg-[#22152C]/95 border-[#F0B94B] text-[#FAF3E6]"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default App;
