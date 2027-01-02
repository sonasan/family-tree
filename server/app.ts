import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response
} from "express";
import {
  randomMedallionColor,
  type FamilyTreeRecord,
  type FamilyUser,
  type ProposalAction,
  type RelationType,
  type Role,
  type TreeVersion
} from "../shared/types.js";
import type { Database } from "./database.js";
import { Families } from "./families.js";
import { LocalStore } from "./localStore.js";
import { NeonFamilies } from "./neonFamilies.js";
import { SseHub } from "./sse.js";
import { SESSION_DAYS, StoreError, toPublicState, type FamilyStore, type NewSession } from "./store.js";

const SESSION_COOKIE = "samaj_session";

type ApiRequest = Request<Record<string, string>>;

/** Sends the answer, and tells others about the change. Runs only once the change is saved. */
type Answer = (res: Response) => void | Promise<void>;

/** Does what was asked and returns the answer. It must not send anything itself. */
type Work = (req: ApiRequest, store: FamilyStore) => Answer;

function extractToken(req: ApiRequest): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === SESSION_COOKIE && value) return value;
  }
  return undefined;
}

/** Scripts cannot read the cookie, and other sites cannot make the browser send it with changes. */
function cookieOptions(req: ApiRequest) {
  // Hosts such as Render and Fly.io handle HTTPS themselves and pass it on in this header.
  const https = req.secure || req.headers["x-forwarded-proto"] === "https";
  return { httpOnly: true, sameSite: "lax", secure: https, path: "/api" } as const;
}

export function createApp(options?: { storePath?: string; webDir?: string; database?: Database }) {
  const app = express();
  const store = new LocalStore(options?.storePath);
  const neon = options?.database && new NeonFamilies(options.database);
  const families = new Families(store, neon);
  const sse = new SseHub();

  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

  const stateFor = (family: FamilyTreeRecord, user: FamilyUser) =>
    toPublicState(family, user.role, sse.getPresence(family.code));

  /** Only admins get the version history, so the two groups are sent different copies. */
  const broadcastState = (family: FamilyTreeRecord, event: string) => {
    const presence = sse.getPresence(family.code);
    // Roles can change while someone is connected, so they are looked up each time.
    const admins = new Set(family.users.filter((u) => u.role === "master").map((u) => u.id));
    sse.broadcast(family.code, event, toPublicState(family, "master", presence), (id) => admins.has(id));
    sse.broadcast(family.code, event, toPublicState(family, "member", presence), (id) => !admins.has(id));
  };

  /** Answers a change that was either made (200 or 201) or sent for approval (202). */
  const sendChange = (
    res: Response,
    family: FamilyTreeRecord,
    user: FamilyUser,
    result: { applied: boolean; version?: TreeVersion },
    appliedStatus = 200
  ) => {
    const { version, ...rest } = result;
    res.status(result.applied ? appliedStatus : 202).json({
      ...rest,
      version: user.role === "master" ? version : undefined,
      state: stateFor(family, user)
    });
  };

  const sendSession = (req: ApiRequest, res: Response, { token, family, user }: NewSession, status = 200) => {
    res.cookie(SESSION_COOKIE, token, {
      ...cookieOptions(req),
      maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000
    });
    res.status(status).json({
      session: { familyCode: family.code, user },
      state: stateFor(family, user)
    });
  };

  type Route = RequestHandler<Record<string, string>>;
  const reads = (work: Work): Route => async (req, res) => {
    const answer = await families.read(extractToken(req), (from) => work(req, from));
    await answer(res);
  };
  const changes = (work: Work): Route => async (req, res) => {
    const answer = await families.change(extractToken(req), (from) => work(req, from));
    await answer(res);
  };
  /** For people who are not logged in yet: the Family Code they typed says which family it is. */
  const changesByCode = (work: Work): Route => async (req, res) => {
    const { code, username } = req.body ?? {};
    const answer = await families.changeByCode(code, (from) => work(req, from), username);
    await answer(res);
  };
  const changesByUsername = (work: Work): Route => async (req, res) => {
    const answer = await families.changeByUsername(req.body?.username, (from) => work(req, from));
    await answer(res);
  };

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, app: "Family Tree · Samaj", timestamp: new Date().toISOString() });
  });

  app.post(
    "/api/families",
    changesByCode((req, store) => {
      const created = store.createFamily(req.body ?? {});
      return (res) => {
        sendSession(req, res, created, 201);
      };
    })
  );

  app.post(
    "/api/families/signup",
    changesByCode((req, store) => {
      const created = store.signUp(req.body ?? {});
      return (res) => {
        broadcastState(created.family, "tree_updated");
        sendSession(req, res, created, 201);
      };
    })
  );

  app.post(
    "/api/families/login",
    changesByUsername((req, store) => {
      const loggedIn = store.logIn(req.body ?? {});
      return (res) => {
        sendSession(req, res, loggedIn);
      };
    })
  );

  app.post(
    "/api/families/master-password",
    changesByCode((req, store) => {
      const changed = store.setMasterPassword(req.body ?? {});
      return (res) => {
        broadcastState(changed.family, "tree_updated");
        sendSession(req, res, changed);
      };
    })
  );

  app.post(
    "/api/families/reset-password",
    changesByCode((req, store) => {
      const changed = store.resetPassword(req.body ?? {});
      return (res) => {
        sse.closeUser(changed.family.code, changed.user.id);
        broadcastState(changed.family, "tree_updated");
        sendSession(req, res, changed);
      };
    })
  );

  // Who is logged in on this browser. Not being logged in is a normal answer, not an error.
  app.get(
    "/api/session",
    reads((req, store) => {
      try {
        const { family, user } = store.authenticate(extractToken(req));
        return (res) => {
          res.json({
            session: { familyCode: family.code, user },
            state: stateFor(family, user)
          });
        };
      } catch (err) {
        if (!(err instanceof StoreError && err.status === 401)) throw err;
        return (res) => {
          res.json({ session: null });
        };
      }
    })
  );

  app.delete(
    "/api/session",
    changes((req, store) => {
      const token = extractToken(req);
      let owner: { family: FamilyTreeRecord; user: FamilyUser } | undefined;
      try {
        owner = store.authenticate(token);
      } catch {
        // Already logged out or expired
      }
      store.logOut(token);
      return (res) => {
        // Their other devices reconnect by themselves.
        if (owner) sse.closeUser(owner.family.code, owner.user.id);
        res.clearCookie(SESSION_COOKIE, cookieOptions(req));
        res.json({ ok: true });
      };
    })
  );

  app.post(
    "/api/session/password",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req));
      const changed = store.changePassword(family, user, req.body ?? {});
      return (res) => {
        sendSession(req, res, changed);
        sse.closeUser(family.code, user.id);
      };
    })
  );

  app.get(
    "/api/families/:code",
    reads((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      return (res) => {
        res.json({
          user,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.patch(
    "/api/families/:code/settings",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      store.updateSettings(family, user, req.body);
      return (res) => {
        broadcastState(family, "tree_updated");
        res.json({ state: stateFor(family, user) });
      };
    })
  );

  // Create a new connected Sub-Tree (Shakha / Parivar)
  app.post(
    "/api/families/:code/subtrees",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { subTree, founderMember, bridgeFromMemberId, relationType, forceProposal } = req.body;
      if (!subTree?.name?.trim()) {
        throw new StoreError("Sub-tree family name is required.", 400);
      }

      const bridgeMember = bridgeFromMemberId
        ? family.members.find((m) => m.id === bridgeFromMemberId)
        : undefined;
      const summary = bridgeMember
        ? `Plant sub-tree "${subTree.name.trim()}" (${subTree.ancestralGam?.trim() || "Gujarat"}) bridged to ${bridgeMember.fullName}`
        : `Plant sub-tree "${subTree.name.trim()}" (${subTree.ancestralGam?.trim() || "Gujarat"})`;

      const action: ProposalAction = {
        type: "create_subtree",
        payload: {
          subTree: {
            name: subTree.name.trim(),
            gujaratiName: subTree.gujaratiName?.trim() || undefined,
            ancestralGam: subTree.ancestralGam?.trim() || "Gujarat",
            accentColor: subTree.accentColor || "#1F6E6C",
            parentSubTreeId: bridgeMember?.subTreeId || family.subTrees[0]?.id || "main"
          },
          founderMember: founderMember?.fullName?.trim()
            ? {
                fullName: founderMember.fullName.trim(),
                gujaratiName: founderMember.gujaratiName?.trim() || undefined,
                gender: founderMember.gender,
                birthDate: founderMember.birthDate?.trim() || undefined,
                birthPlace:
                  founderMember.birthPlace?.trim() || subTree.ancestralGam?.trim() || undefined,
                currentCity: founderMember.currentCity?.trim() || undefined,
                bio: founderMember.bio?.trim() || undefined,
                generation: Number(founderMember.generation) || 1,
                avatarColor: founderMember.avatarColor || randomMedallionColor(),
                parentIds: [],
                spouseIds: []
              }
            : undefined,
          bridgeFromMemberId: bridgeMember?.id,
          relationType: bridgeMember ? relationType || "spouse" : undefined
        }
      };

      const result = store.executeOrPropose(family, user, action, summary, Boolean(forceProposal));
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result, 201);
      };
    })
  );

  app.post(
    "/api/families/:code/members",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { member, linkToMemberId, relationType, forceProposal } = req.body;
      if (!member?.fullName?.trim()) {
        throw new StoreError("Member full name is required.", 400);
      }

      const linkedTarget = linkToMemberId
        ? family.members.find((m) => m.id === linkToMemberId)
        : undefined;
      const summary = linkedTarget && relationType
        ? `Add ${member.fullName.trim()} as ${relationType} of ${linkedTarget.fullName}`
        : `Add family member ${member.fullName.trim()}`;

      const action: ProposalAction = {
        type: "create_member",
        payload: {
          member: {
            subTreeId: member.subTreeId || linkedTarget?.subTreeId || family.subTrees[0]?.id || "main",
            fullName: member.fullName.trim(),
            gujaratiName: member.gujaratiName?.trim() || undefined,
            nickname: member.nickname?.trim() || undefined,
            gender: member.gender,
            birthDate: member.birthDate?.trim() || undefined,
            birthPlace: member.birthPlace?.trim() || undefined,
            currentCity: member.currentCity?.trim() || undefined,
            deathYear: member.deathYear?.trim() || undefined,
            passedYear: member.passedYear?.trim() || member.deathYear?.trim() || undefined,
            isDeceased: Boolean(member.isDeceased || member.passedYear || member.deathYear),
            anniversary: member.anniversary?.trim() || undefined,
            profession: member.profession?.trim() || undefined,
            avatar: member.avatar || undefined,
            bio: member.bio?.trim() || undefined,
            generation: Number(member.generation) || 1,
            avatarColor: member.avatarColor || randomMedallionColor(),
            parentIds: Array.isArray(member.parentIds) ? member.parentIds : [],
            spouseIds: Array.isArray(member.spouseIds) ? member.spouseIds : []
          },
          linkToMemberId,
          relationType
        }
      };

      const result = store.executeOrPropose(family, user, action, summary, Boolean(forceProposal));
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result, 201);
      };
    })
  );

  app.patch(
    "/api/families/:code/members/:memberId",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const target = family.members.find((m) => m.id === req.params.memberId);
      if (!target) {
        throw new StoreError("Member not found.", 404);
      }

      const { patch: requested, forceProposal } = req.body.patch
        ? req.body
        : { patch: req.body, forceProposal: false };
      // Photos and claims only change through their own routes, which check them.
      const { photo: _photo, claimedByUserId: _claim, ...patch } = requested;
      const summary = `Update profile of ${target.fullName}`;
      const action: ProposalAction = {
        type: "update_member",
        payload: { memberId: target.id, patch }
      };

      const result = store.executeOrPropose(family, user, action, summary, Boolean(forceProposal));
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result);
      };
    })
  );

  const changePhoto = (req: ApiRequest, store: FamilyStore, remove: boolean): Answer => {
    const { family, user } = store.authenticate(extractToken(req), req.params.code);
    const target = family.members.find((m) => m.id === req.params.memberId);
    if (!target) {
      throw new StoreError("Member not found.", 404);
    }
    const photo = remove ? "" : store.savePhoto(family, req.body);
    const action: ProposalAction = {
      type: "update_member",
      payload: { memberId: target.id, patch: { photo } }
    };
    const verb = remove ? "Remove photo" : target.photo ? "Change photo" : "Add photo";
    const result = store.executeOrPropose(family, user, action, `${verb} of ${target.fullName}`);
    return (res) => {
      broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
      sendChange(res, family, user, result);
    };
  };

  app.put(
    "/api/families/:code/members/:memberId/photo",
    express.raw({ type: "image/jpeg", limit: "1mb" }),
    changes((req, store) => changePhoto(req, store, false))
  );

  app.delete(
    "/api/families/:code/members/:memberId/photo",
    changes((req, store) => changePhoto(req, store, true))
  );

  app.get(
    "/api/families/:code/photos/:photoId",
    reads((req, store) => {
      const { family } = store.authenticate(extractToken(req), req.params.code);
      return async (res) => {
        const image = await store.readPhoto(family, req.params.photoId);
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
        res.send(image);
      };
    })
  );

  app.delete(
    "/api/families/:code/members/:memberId",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const target = family.members.find((m) => m.id === req.params.memberId);
      if (!target) {
        throw new StoreError("Member not found.", 404);
      }

      const action: ProposalAction = {
        type: "delete_member",
        payload: { memberId: target.id }
      };
      const result = store.executeOrPropose(family, user, action, `Remove ${target.fullName} from tree`);
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result);
      };
    })
  );

  app.post(
    "/api/families/:code/relations",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { sourceMemberId, targetMemberId, relationType, forceProposal } = req.body as {
        sourceMemberId: string;
        targetMemberId: string;
        relationType: RelationType;
        forceProposal?: boolean;
      };
      const source = family.members.find((m) => m.id === sourceMemberId);
      const target = family.members.find((m) => m.id === targetMemberId);
      if (!source || !target) {
        throw new StoreError("Both family members must exist to link them.", 404);
      }
      if (source.id === target.id) {
        throw new StoreError("Cannot link a member to themselves.", 400);
      }

      const action: ProposalAction = {
        type: "link_relation",
        payload: { sourceMemberId, targetMemberId, relationType }
      };
      const summary = `Link ${source.fullName} as ${relationType} of ${target.fullName}`;
      const result = store.executeOrPropose(family, user, action, summary, Boolean(forceProposal));
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result);
      };
    })
  );

  app.delete(
    "/api/families/:code/relations",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { sourceMemberId, targetMemberId, relationType } = req.body as {
        sourceMemberId: string;
        targetMemberId: string;
        relationType: RelationType;
      };
      const source = family.members.find((m) => m.id === sourceMemberId);
      const target = family.members.find((m) => m.id === targetMemberId);
      if (!source || !target) {
        throw new StoreError("Both family members must exist.", 404);
      }

      const action: ProposalAction = {
        type: "unlink_relation",
        payload: { sourceMemberId, targetMemberId, relationType }
      };
      const summary = `Unlink ${relationType} relation between ${source.fullName} and ${target.fullName}`;
      const result = store.executeOrPropose(family, user, action, summary);
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result);
      };
    })
  );

  app.post(
    "/api/families/:code/members/:memberId/claim",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const result = store.claimProfile(family, user, req.params.memberId);
      return (res) => {
        broadcastState(family, result.applied ? "tree_updated" : "proposal_updated");
        sendChange(res, family, user, result);
      };
    })
  );

  app.delete(
    "/api/families/:code/members/:memberId/claim",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const holder = store.removeClaim(family, user, req.params.memberId);
      return (res) => {
        broadcastState(family, "tree_updated");
        res.json({
          user: holder,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.patch(
    "/api/families/:code/users/:userId/role",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { role } = req.body as { role: Role };
      if (!["master", "editor", "member"].includes(role)) {
        throw new StoreError("Invalid role.", 400);
      }
      const updated = store.updateUserRole(family, user, req.params.userId, role);
      return (res) => {
        broadcastState(family, "tree_updated");
        res.json({
          updatedUser: updated,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.delete(
    "/api/families/:code/users/:userId",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const removed = store.removeUser(family, user, req.params.userId);
      return (res) => {
        sse.closeUser(family.code, removed.id);
        broadcastState(family, "tree_updated");
        res.json({ displayName: removed.displayName, state: stateFor(family, user) });
      };
    })
  );

  app.post(
    "/api/families/:code/users/:userId/reset-link",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      if (user.role !== "master") {
        throw new StoreError("Only a Family Admin can make password links.", 403);
      }
      const { user: target, resetCode } = store.createResetCode(family, req.params.userId);
      return (res) => {
        res.status(201).json({
          displayName: target.displayName,
          username: target.username,
          resetCode
        });
      };
    })
  );

  app.post(
    "/api/families/:code/proposals",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { action, summary } = req.body as { action: ProposalAction; summary: string };
      if (!action || !summary) {
        throw new StoreError("Proposal action and summary are required.", 400);
      }
      // Claims have their own route, which writes the description the admin sees.
      if ((action as { type: string }).type === "claim_profile") {
        throw new StoreError("Claim a profile from the profile itself.", 400);
      }
      const result = store.executeOrPropose(family, user, action, summary, true);
      return (res) => {
        broadcastState(family, "proposal_updated");
        res.status(202).json({
          ...result,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.post(
    "/api/families/:code/proposals/:proposalId/approve",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const { proposal, version } = store.approveProposal(
        family,
        user,
        req.params.proposalId,
        req.body?.reviewNote
      );
      return (res) => {
        broadcastState(family, "tree_updated");
        res.json({
          proposal,
          version,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.post(
    "/api/families/:code/proposals/:proposalId/reject",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const proposal = store.rejectProposal(
        family,
        user,
        req.params.proposalId,
        req.body?.reviewNote
      );
      return (res) => {
        broadcastState(family, "proposal_updated");
        res.json({
          proposal,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.get(
    "/api/families/:code/versions",
    reads((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      if (user.role !== "master") {
        throw new StoreError("Only a Family Admin can see the version history.", 403);
      }
      return (res) => {
        res.json({ versions: family.versions });
      };
    })
  );

  app.post(
    "/api/families/:code/versions/:versionId/restore",
    changes((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      const version = store.restoreVersion(family, user, req.params.versionId);
      return (res) => {
        broadcastState(family, "version_updated");
        res.json({
          version,
          state: stateFor(family, user)
        });
      };
    })
  );

  app.post(
    "/api/families/:code/presence",
    reads((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      return (res) => {
        sse.updatePresence(family.code, user.id, {
          activeView: req.body?.activeView,
          selectedMemberId: req.body?.selectedMemberId
        });
        res.json({ presence: sse.getPresence(family.code) });
      };
    })
  );

  app.get(
    "/api/families/:code/events",
    reads((req, store) => {
      const { family, user } = store.authenticate(extractToken(req), req.params.code);
      return (res) => {
        // The browser can be gone by the time the login was looked up.
        if (res.destroyed) return;
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders();

        const clientId = crypto.randomBytes(8).toString("hex");
        const activeView = req.query.view === "2d" ? "2d" : "3d";

        sse.addClient({
          id: clientId,
          familyCode: family.code,
          userId: user.id,
          displayName: user.displayName,
          role: user.role,
          activeView,
          res
        });

        res.write(
          `event: connected\ndata: ${JSON.stringify({
            clientId,
            presence: sse.getPresence(family.code)
          })}\n\n`
        );

        res.on("close", () => {
          sse.removeClient(clientId);
        });
      };
    })
  );

  const distDir = options?.webDir ?? path.resolve(process.cwd(), "dist");
  const servesWeb = Boolean(options?.webDir) || process.env.NODE_ENV === "production";
  if (servesWeb && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    // Each deploy renames these files. Sending the page in place of an old one hides that it is gone.
    app.use("/assets", (_req, res) => {
      res.status(404).type("text").send("This file is not part of the current version.");
    });
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof StoreError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : "Internal server error";
    res.status(500).json({ error: message });
  });

  return { app, store, families, neon, sse };
}
