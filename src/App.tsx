import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Box, Network, Plus, Trees } from "lucide-react";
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
import { FamilyInsightsModal } from "./components/FamilyInsightsModal.js";
import { KinshipModal } from "./components/KinshipModal.js";
import { ProfileDrawer } from "./components/ProfileDrawer.js";
import { SettingsModal } from "./components/SettingsModal.js";
import { SubTreeModal } from "./components/SubTreeModal.js";
import { TopBar } from "./components/TopBar.js";
import { TreeView2D } from "./components/TreeView2D.js";
import { toProfilePhoto } from "./photo.js";
import { VersionsDrawer } from "./components/VersionsDrawer.js";

// Three.js is large, so it only loads when someone opens the 3D village.
const TreeView3D = lazy(() =>
  import("./components/TreeView3D.js").then((m) => ({ default: m.TreeView3D }))
);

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
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [linkRequest, setLinkRequest] = useState<{ relation: RelationType } | null>(null);
  const [focusedSubTreeId, setFocusedSubTreeId] = useState<string | "all">("all");
  const [activeDrawer, setActiveDrawer] = useState<"none" | "approvals" | "versions">("none");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSubTreeModal, setShowSubTreeModal] = useState(false);
  const [subTreeBridgeMemberId, setSubTreeBridgeMemberId] = useState<string | undefined>(undefined);
  const [showKinshipModal, setShowKinshipModal] = useState(false);
  const [showAtlasModal, setShowAtlasModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedPathIds, setHighlightedPathIds] = useState<string[]>([]);
  const [toast, setToast] = useState<{ text: string; tone: "gold" | "error" } | null>(null);

  const showToast = (text: string, tone: "gold" | "error" = "gold") => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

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

  useEffect(() => {
    if (!session) return;
    const unsubscribe = api.subscribeEvents(session.familyCode, session.token, view, {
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
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, session?.familyCode]);

  useEffect(() => {
    if (!session) return;
    api
      .updatePresence(session.familyCode, session.token, {
        activeView: view,
        selectedMemberId: selectedMemberId ?? undefined
      })
      .catch(() => {
        // non-fatal
      });
  }, [session, selectedMemberId, view]);

  useEffect(() => {
    setLinkRequest(null);
  }, [selectedMemberId]);

  const handleAuthenticated = (newSession: SessionInfo, initialState: PublicFamilyState) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
    setSession(newSession);
    setState(initialState);
    setSelectedMemberId(null);
    setFocusedSubTreeId("all");
    setActiveDrawer("none");
    showToast(`Welcome to ${initialState.name}, ${newSession.user.displayName}!`);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setState(null);
    setSelectedMemberId(null);
    setFocusedSubTreeId("all");
    setHighlightedPathIds([]);
  };

  const layout = useMemo(() => {
    return computeTreeLayout(state?.members ?? [], state?.subTrees ?? []);
  }, [state?.members, state?.subTrees]);

  const matchingIds = useMemo(() => {
    if (!state) return null;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<string>();
    for (const m of state.members) {
      const matches =
        m.fullName.toLowerCase().includes(q) ||
        (m.gujaratiName?.toLowerCase().includes(q) ?? false) ||
        (m.nickname?.toLowerCase().includes(q) ?? false) ||
        (m.birthPlace?.toLowerCase().includes(q) ?? false) ||
        (m.currentCity?.toLowerCase().includes(q) ?? false);
      if (matches) set.add(m.id);
    }
    return set;
  }, [state, searchQuery]);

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

  const photoUrl = (photo?: string) =>
    photo ? api.photoUrl(session.familyCode, session.token, photo) : undefined;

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
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenApprovals={() => {
          setSelectedMemberId(null);
          setActiveDrawer((d) => (d === "approvals" ? "none" : "approvals"));
        }}
        onOpenVersions={() => {
          setSelectedMemberId(null);
          setActiveDrawer((d) => (d === "versions" ? "none" : "versions"));
        }}
        onOpenKinship={() => setShowKinshipModal(true)}
        onOpenAtlas={() => setShowAtlasModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenAddMember={() => setShowAddModal(true)}
        onJumpToMyProfile={() => {
          if (currentUser.claimedMemberId) {
            setActiveDrawer("none");
            setSelectedMemberId(currentUser.claimedMemberId);
          } else {
            showToast("Click yourself in the tree and press 'Claim as My Profile' to link yourself.");
          }
        }}
        onLogout={handleLogout}
      />

      {/* 2D chart for building the tree, 3D village generated from it */}
      <main className="relative flex-1 flex overflow-hidden">
        {/* Floating Grove Switcher Bar */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] overflow-x-auto flex items-center gap-1.5 rounded-full bg-[#170F1E]/90 border border-[#D4942A]/40 backdrop-blur-md px-2 py-1.5 shadow-2xl">
          <div className="shrink-0 flex rounded-full bg-black/30 p-0.5" role="group" aria-label="View">
            {(["2d", "3d"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`rounded-full px-3 py-1 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  view === v ? "bg-[#FAF3E6] text-[#1A1020]" : "text-[#E6C687] hover:text-white"
                }`}
              >
                {v === "2d" ? <Network className="w-3.5 h-3.5" /> : <Box className="w-3.5 h-3.5" />}
                {v === "2d" ? "2D Tree" : "3D Village"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedMemberId(null);
              setFocusedSubTreeId("all");
            }}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              focusedSubTreeId === "all" && !selectedMemberId
                ? "bg-gradient-to-r from-[#C4811E] to-[#E2A53B] text-[#1A1020] shadow"
                : "text-[#E6C687] hover:text-white hover:bg-white/5"
            }`}
          >
            <Trees className="w-3.5 h-3.5" />
            Whole Grove ({state.subTrees.length})
          </button>

          {state.subTrees.map((st) => {
            const count = state.members.filter(
              (m) => (m.subTreeId || state.subTrees[0]?.id) === st.id
            ).length;
            const active = focusedSubTreeId === st.id && !selectedMemberId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSelectedMemberId(null);
                  setFocusedSubTreeId(st.id);
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer border ${
                  active
                    ? "bg-[#2C1C38] border-[#F0B94B] text-[#FAF3E6]"
                    : "border-transparent text-[#E6C687]/85 hover:text-white hover:bg-white/5"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: st.accentColor }}
                />
                <span className="truncate max-w-[140px]">{st.name}</span>
                <span className="text-[10px] opacity-65">({count})</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setSubTreeBridgeMemberId(undefined);
              setShowSubTreeModal(true);
            }}
            className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-[#F5CE75] bg-[#D4942A]/18 hover:bg-[#D4942A]/30 border border-[#D4942A]/45 flex items-center gap-1 transition cursor-pointer"
            title="Plant a new companion family sub-tree (Mosal / Sasural / Branch)"
          >
            <Plus className="w-3 h-3" />
            Sub-Tree
          </button>
        </div>

        {view === "2d" ? (
          <TreeView2D
            members={state.members}
            subTrees={state.subTrees}
            selectedMemberId={selectedMemberId}
            focusedSubTreeId={focusedSubTreeId}
            claimedMemberId={currentUser.claimedMemberId}
            highlightedIds={highlightedSet}
            matchingIds={matchingIds}
            photoUrl={photoUrl}
            drawerOpen={activeDrawer !== "none" || Boolean(selectedMember)}
            onSelectMember={(id) => {
              setActiveDrawer("none");
              setSelectedMemberId(id);
            }}
            onAddRelative={(relation) => {
              setActiveDrawer("none");
              setLinkRequest({ relation });
            }}
          />
        ) : (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-sm text-[#E6C687]">
                Opening the 3D village…
              </div>
            }
          >
            <TreeView3D
              layout={layout}
              selectedMemberId={selectedMemberId}
              focusedSubTreeId={focusedSubTreeId}
              claimedMemberId={currentUser.claimedMemberId}
              highlightedIds={highlightedSet}
              matchingIds={matchingIds}
              onSelectMember={(id) => {
                setActiveDrawer("none");
                setSelectedMemberId(id);
              }}
              onFocusSubTree={(stId) => {
                setSelectedMemberId(null);
                setFocusedSubTreeId(stId);
              }}
            />
          </Suspense>
        )}

        {highlightedPathIds.length > 0 && (
          <div className="absolute top-16 left-5 z-20 rounded-full bg-[#9E2A2B]/90 border border-[#F0B94B] px-3.5 py-1.5 text-xs text-[#FAF3E6] flex items-center gap-2 shadow-lg">
            <span>Kinship trail ({highlightedPathIds.length} people)</span>
            <button
              type="button"
              onClick={() => setHighlightedPathIds([])}
              className="underline font-semibold hover:text-[#F0B94B] cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {selectedMember && activeDrawer === "none" && (
          <ProfileDrawer
            member={selectedMember}
            state={state}
            currentUser={currentUser}
            linkRequest={linkRequest}
            photoUrl={photoUrl}
            onChangePhoto={(memberId, file) =>
              runAction(async () => {
                const picture = file && (await toProfilePhoto(file));
                const res = await api.setPhoto(session.familyCode, session.token, memberId, picture);
                setState(res.state);
                showToast(
                  !res.applied
                    ? "Photo change submitted to Kula Pramukh Approval Queue."
                    : picture
                      ? `Photo saved (v${res.version?.versionNumber}).`
                      : `Photo removed (v${res.version?.versionNumber}).`
                );
              })
            }
            onClose={() => setSelectedMemberId(null)}
            onSelectMember={(id) => setSelectedMemberId(id)}
            onBranchSubTree={(memberId) => {
              setSubTreeBridgeMemberId(memberId);
              setShowSubTreeModal(true);
            }}
            onClaimProfile={(memberId) =>
              runAction(async () => {
                const res = await api.claimProfile(session.familyCode, session.token, memberId);
                setState(res.state);
                setSession((prev) => (prev ? { ...prev, user: res.user } : null));
                showToast("Treehouse claimed! You can now update your own details directly.");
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
                    ? `Treehouse removed (v${res.version?.versionNumber}).`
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
            onUnlink={(sourceId, targetId, relType) =>
              runAction(async () => {
                const res = await api.unlinkRelation(session.familyCode, session.token, {
                  sourceMemberId: sourceId,
                  targetMemberId: targetId,
                  relationType: relType
                });
                setState(res.state);
                showToast(
                  res.applied
                    ? `Link removed (v${res.version?.versionNumber}).`
                    : "Link removal submitted for Kula Pramukh approval."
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
                    ? `Built treehouse for ${member.fullName} (v${res.version?.versionNumber}).`
                    : `Proposal to add ${member.fullName} sent to Kula Pramukh.`
                );
              })
            }
          />
        )}

        {activeDrawer === "approvals" && (
          <ApprovalsDrawer
            proposals={state.proposals}
            photoUrl={photoUrl}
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
                showToast(`Restored grove snapshot as v${res.version.versionNumber}.`);
              })
            }
          />
        )}
      </main>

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
                  ? `Built treehouse for ${member.fullName} (v${res.version?.versionNumber}).`
                  : `Proposal to add ${member.fullName} sent for approval.`
              );
            })
          }
        />
      )}

      {showSubTreeModal && (
        <SubTreeModal
          state={state}
          currentUser={currentUser}
          defaultBridgeMemberId={subTreeBridgeMemberId}
          onClose={() => setShowSubTreeModal(false)}
          onSubmit={(payload) =>
            runAction(async () => {
              const res = await api.createSubTree(session.familyCode, session.token, payload);
              setState(res.state);
              if (res.applied && res.createdSubTreeId) {
                setSelectedMemberId(null);
                setFocusedSubTreeId(res.createdSubTreeId);
              }
              showToast(
                res.applied
                  ? `Planted ${payload.subTree.name} Banyan tree (v${res.version?.versionNumber})!`
                  : `Sub-tree proposal for ${payload.subTree.name} sent to Kula Pramukh.`
              );
            })
          }
        />
      )}

      {showAtlasModal && (
        <FamilyInsightsModal
          open={showAtlasModal}
          familyName={state.name}
          members={state.members}
          subTrees={state.subTrees ?? []}
          onClose={() => setShowAtlasModal(false)}
          onSelectMember={(memberId) => {
            setSelectedMemberId(memberId);
            const found = state.members.find((m) => m.id === memberId);
            if (found?.subTreeId) setFocusedSubTreeId(found.subTreeId);
          }}
          onFilterByPlace={(placeQuery) => {
            setSearchQuery(placeQuery);
            setFocusedSubTreeId("all");
          }}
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
