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

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function readResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

// The browser sends the login cookie with every request by itself.
async function request<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  return readResponse<T>(res);
}

interface LoggedIn {
  session: SessionInfo;
  state: PublicFamilyState;
}

export const api = {
  createFamily(payload: {
    code: string;
    name: string;
    ancestralGam?: string;
    description?: string;
    username: string;
    password: string;
    founderName: string;
    founderGujaratiName?: string;
    founderBirthDate?: string;
    founderBirthPlace?: string;
    founderCurrentCity?: string;
  }) {
    return request<LoggedIn>("/api/families", {
      method: "POST",
      body: payload
    });
  },

  signUp(payload: { code: string; displayName: string; username: string; password: string }) {
    return request<LoggedIn>("/api/families/signup", { method: "POST", body: payload });
  },

  logIn(payload: { username: string; password: string }) {
    return request<LoggedIn>("/api/families/login", { method: "POST", body: payload });
  },

  setMasterPassword(payload: {
    code: string;
    displayName: string;
    masterPin: string;
    username: string;
    password: string;
  }) {
    return request<LoggedIn>("/api/families/master-password", { method: "POST", body: payload });
  },

  /** The username is only for accounts that do not have one yet. */
  resetPassword(payload: { code: string; resetCode: string; username?: string; password: string }) {
    return request<LoggedIn>("/api/families/reset-password", { method: "POST", body: payload });
  },

  getSession() {
    return request<LoggedIn | { session: null }>("/api/session");
  },

  logOut() {
    return request<{ ok: true }>("/api/session", { method: "DELETE" });
  },

  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return request<LoggedIn>("/api/session/password", { method: "POST", body: payload });
  },

  createResetCode(code: string, userId: string) {
    return request<{ displayName: string; username?: string; resetCode: string }>(
      `/api/families/${encodeURIComponent(code)}/users/${encodeURIComponent(userId)}/reset-link`,
      { method: "POST" }
    );
  },

  updateSettings(
    code: string,
    patch: {
      name?: string;
      ancestralGam?: string;
      description?: string;
      requireApprovalForEditors?: boolean;
    }
  ) {
    return request<{ state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/settings`,
      { method: "PATCH", body: patch }
    );
  },

  createSubTree(
    code: string,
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
      body: payload
    });
  },

  addMember(
    code: string,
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
      body: payload
    });
  },

  updateMember(
    code: string,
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
      body: { patch, forceProposal }
    });
  },

  /** Sets someone's profile photo, or removes it when there is no picture. */
  async setPhoto(code: string, memberId: string, picture: Blob | null) {
    const res = await fetch(
      `/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}/photo`,
      {
        method: picture ? "PUT" : "DELETE",
        headers: picture ? { "Content-Type": "image/jpeg" } : undefined,
        body: picture ?? undefined
      }
    );
    return readResponse<{ applied: boolean; version?: TreeVersion; state: PublicFamilyState }>(res);
  },

  photoUrl(code: string, photoId: string) {
    return `/api/families/${encodeURIComponent(code)}/photos/${encodeURIComponent(photoId)}`;
  },

  deleteMember(code: string, memberId: string) {
    return request<{
      applied: boolean;
      proposal?: ApprovalProposal;
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(`/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}`, {
      method: "DELETE"
    });
  },

  linkRelation(
    code: string,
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
      body: payload
    });
  },

  unlinkRelation(
    code: string,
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
      body: payload
    });
  },

  claimProfile(code: string, memberId: string) {
    return request<{ applied: boolean; user: FamilyUser; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}/claim`,
      { method: "POST" }
    );
  },

  /** Gives back the account that had the profile. */
  removeClaim(code: string, memberId: string) {
    return request<{ user: FamilyUser; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}/claim`,
      { method: "DELETE" }
    );
  },

  updateUserRole(code: string, userId: string, role: Role) {
    return request<{ updatedUser: FamilyUser; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/users/${encodeURIComponent(userId)}/role`,
      { method: "PATCH", body: { role } }
    );
  },

  removeUser(code: string, userId: string) {
    return request<{ displayName: string; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/users/${encodeURIComponent(userId)}`,
      { method: "DELETE" }
    );
  },

  approveProposal(code: string, proposalId: string, reviewNote?: string) {
    return request<{
      proposal: ApprovalProposal;
      /** Missing for approved claims, which do not change the tree. */
      version?: TreeVersion;
      state: PublicFamilyState;
    }>(
      `/api/families/${encodeURIComponent(code)}/proposals/${encodeURIComponent(proposalId)}/approve`,
      { method: "POST", body: { reviewNote } }
    );
  },

  rejectProposal(code: string, proposalId: string, reviewNote?: string) {
    return request<{ proposal: ApprovalProposal; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/proposals/${encodeURIComponent(proposalId)}/reject`,
      { method: "POST", body: { reviewNote } }
    );
  },

  restoreVersion(code: string, versionId: string) {
    return request<{ version: TreeVersion; state: PublicFamilyState }>(
      `/api/families/${encodeURIComponent(code)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: "POST" }
    );
  },

  updatePresence(
    code: string,
    payload: { activeView?: "2d" | "3d"; selectedMemberId?: string }
  ) {
    return request<{ presence: PresenceUser[] }>(
      `/api/families/${encodeURIComponent(code)}/presence`,
      { method: "POST", body: payload }
    );
  },

  subscribeEvents(
    code: string,
    initialView: "2d" | "3d",
    handlers: {
      onState: (state: PublicFamilyState) => void;
      onPresence: (presence: PresenceUser[]) => void;
      /** The server refused the connection, usually because the login ended. */
      onRefused: () => void;
    }
  ): () => void {
    const url = `/api/families/${encodeURIComponent(code)}/events?view=${initialView}`;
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
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) handlers.onRefused();
    };

    return () => {
      es.close();
    };
  }
};
