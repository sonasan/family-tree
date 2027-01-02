import type {
  ApprovalProposal,
  FamilyUser,
  MemberNode,
  PresenceUser,
  PublicFamilyState,
  RelationType,
  Role,
  SessionInfo,
  TreeVersion
} from "../shared/types.js";

async function request<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json"
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  createFamily(payload: {
    code: string;
    name: string;
    ancestralGam?: string;
    description?: string;
    masterPin: string;
    editorPin?: string;
    founderName: string;
    founderGujaratiName?: string;
    founderBirthDate?: string;
    founderBirthPlace?: string;
    founderCurrentCity?: string;
  }) {
    return request<{ session: SessionInfo; state: PublicFamilyState }>("/api/families", {
      method: "POST",
      body: payload
    });
  },

  joinFamily(payload: {
    code: string;
    displayName: string;
    requestedRole: Role;
    pin?: string;
  }) {
    return request<{ session: SessionInfo; state: PublicFamilyState }>("/api/families/join", {
      method: "POST",
      body: payload
    });
  },

  getFamily(code: string, token: string) {
    return request<{ user: FamilyUser; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}`,
      { token }
    );
  },

  updateSettings(
    code: string,
    token: string,
    patch: {
      name?: string;
      ancestralGam?: string;
      description?: string;
      requireApprovalForEditors?: boolean;
    }
  ) {
    return request<{ state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/settings`,
      { method: "PATCH", token, body: patch }
    );
  },

  createSubTree(
    code: string,
    token: string,
    payload: {
      subTree: {
        name: string;
        gujaratiName?: string;
        ancestralGam: string;
        accentColor: string;
      };
      founderMember?: Omit<MemberNode, "id" | "updatedAt" | "updatedBy" | "subTreeId">;
      bridgeFromMemberId?: string;
      relationType?: RelationType;
      forceProposal?: boolean;
    }
  ) {
    return request<{
      applied: boolean;
      createdSubTreeId?: string;
      createdMemberId?: string;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/subtrees`, {
      method: "POST",
      token,
      body: payload
    });
  },

  addMember(
    code: string,
    token: string,
    payload: {
      member: Omit<MemberNode, "id" | "updatedAt" | "updatedBy">;
      linkToMemberId?: string;
      relationType?: RelationType;
      forceProposal?: boolean;
    }
  ) {
    return request<{
      applied: boolean;
      createdMemberId?: string;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/members`, {
      method: "POST",
      token,
      body: payload
    });
  },

  updateMember(
    code: string,
    token: string,
    memberId: string,
    patch: Partial<MemberNode>,
    forceProposal = false
  ) {
    return request<{
      applied: boolean;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}`, {
      method: "PATCH",
      token,
      body: { patch, forceProposal }
    });
  },

  /** Sets someone's profile photo, or removes it when there is no picture. */
  async setPhoto(code: string, token: string, memberId: string, picture: Blob | null) {
    const res = await fetch(
      `/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}/photo`,
      {
        method: picture ? "PUT" : "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(picture ? { "Content-Type": "image/jpeg" } : {})
        },
        body: picture ?? undefined
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data as { applied: boolean; version?: TreeVersion; state: PublicFamilyState };
  },

  photoUrl(code: string, token: string, photoId: string) {
    return `/api/families/${encodeURIComponent(code)}/photos/${encodeURIComponent(
      photoId
    )}?token=${encodeURIComponent(token)}`;
  },

  deleteMember(code: string, token: string, memberId: string) {
    return request<{
      applied: boolean;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}`, {
      method: "DELETE",
      token
    });
  },

  linkRelation(
    code: string,
    token: string,
    payload: {
      sourceMemberId: string;
      targetMemberId: string;
      relationType: RelationType;
      forceProposal?: boolean;
    }
  ) {
    return request<{
      applied: boolean;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/relations`, {
      method: "POST",
      token,
      body: payload
    });
  },

  unlinkRelation(
    code: string,
    token: string,
    payload: {
      sourceMemberId: string;
      targetMemberId: string;
      relationType: RelationType;
    }
  ) {
    return request<{
      applied: boolean;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/relations`, {
      method: "DELETE",
      token,
      body: payload
    });
  },

  claimProfile(code: string, token: string, memberId: string) {
    return request<{ user: FamilyUser; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}/claim`,
      { method: "POST", token }
    );
  },

  updateUserRole(code: string, token: string, userId: string, role: Role) {
    return request<{ updatedUser: FamilyUser; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/users/${encodeURIComponent(userId)}/role`,
      { method: "PATCH", token, body: { role } }
    );
  },

  approveProposal(code: string, token: string, proposalId: string, reviewNote?: string) {
    return request<{
      proposal: ApprovalProposal;
      version: TreeVersion;
      state: PublicFamilyState;
    }>(
      `/api/families/${encodeURIComponent(code)}/proposals/${encodeURIComponent(proposalId)}/approve`,
      { method: "POST", token, body: { reviewNote } }
    );
  },

  rejectProposal(code: string, token: string, proposalId: string, reviewNote?: string) {
    return request<{ proposal: ApprovalProposal; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/proposals/${encodeURIComponent(proposalId)}/reject`,
      { method: "POST", token, body: { reviewNote } }
    );
  },

  restoreVersion(code: string, token: string, versionId: string) {
    return request<{ version: TreeVersion; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: "POST", token }
    );
  },

  updatePresence(
    code: string,
    token: string,
    payload: { activeView?: "2d" | "3d"; selectedMemberId?: string }
  ) {
    return request<{ presence: PresenceUser[] }>(
      `/api/families/${encodeURIComponent(code)}/presence`,
      { method: "POST", token, body: payload }
    );
  },

  subscribeEvents(
    code: string,
    token: string,
    initialView: "2d" | "3d",
    handlers: {
      onState: (state: PublicFamilyState) => void;
      onPresence: (presence: PresenceUser[]) => void;
    }
  ): () => void {
    const url = `/api/families/${encodeURIComponent(code)}/events?token=${encodeURIComponent(
      token
    )}&view=${initialView}`;
    const es = new EventSource(url);

    const handleState = (e: MessageEvent) => {
      try {
        handlers.onState(JSON.parse(e.data) as PublicFamilyState);
      } catch {
        // ignore malformed event
      }
    };

    const handlePresence = (e: MessageEvent) => {
      try {
        const parsed = JSON.parse(e.data) as { presence: PresenceUser[] };
        if (Array.isArray(parsed.presence)) {
          handlers.onPresence(parsed.presence);
        }
      } catch {
        // ignore
      }
    };

    es.addEventListener("tree_updated", handleState);
    es.addEventListener("proposal_updated", handleState);
    es.addEventListener("version_updated", handleState);
    es.addEventListener("presence", handlePresence);
    es.addEventListener("connected", handlePresence);

    return () => {
      es.close();
    };
  }
};
