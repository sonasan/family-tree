import type { Response } from "express";
import type { PresenceUser, Role } from "../shared/types.js";

interface ClientConnection {
  id: string;
  familyCode: string;
  userId: string;
  displayName: string;
  role: Role;
  activeView: "2d" | "3d";
  selectedMemberId?: string;
  connectedAt: string;
  res: Response;
}

export class SseHub {
  private clients = new Map<string, ClientConnection>();
  private heartbeatTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients.values()) {
        try {
          client.res.write(`: ping ${Date.now()}\n\n`);
        } catch {
          this.removeClient(client.id);
        }
      }
    }, 25_000);
    // Do not keep Node process alive solely for heartbeat in tests
    if (typeof this.heartbeatTimer.unref === "function") {
      this.heartbeatTimer.unref();
    }
  }

  addClient(conn: Omit<ClientConnection, "connectedAt">): string {
    const full: ClientConnection = {
      ...conn,
      connectedAt: new Date().toISOString()
    };
    this.clients.set(conn.id, full);
    this.broadcastPresence(conn.familyCode);
    return conn.id;
  }

  removeClient(clientId: string): void {
    const existing = this.clients.get(clientId);
    if (!existing) return;
    this.clients.delete(clientId);
    this.broadcastPresence(existing.familyCode);
  }

  /** Ends someone's live updates. Browsers that are still logged in reconnect. */
  closeUser(familyCode: string, userId: string): void {
    for (const client of [...this.clients.values()]) {
      if (client.familyCode === familyCode && client.userId === userId) {
        client.res.end();
        this.removeClient(client.id);
      }
    }
  }

  updatePresence(
    familyCode: string,
    userId: string,
    patch: { activeView?: "2d" | "3d"; selectedMemberId?: string }
  ): void {
    let changed = false;
    for (const client of this.clients.values()) {
      if (client.familyCode === familyCode && client.userId === userId) {
        if (patch.activeView) client.activeView = patch.activeView;
        if ("selectedMemberId" in patch) client.selectedMemberId = patch.selectedMemberId;
        changed = true;
      }
    }
    if (changed) {
      this.broadcastPresence(familyCode);
    }
  }

  getPresence(familyCode: string): PresenceUser[] {
    const byUser = new Map<string, PresenceUser>();
    for (const client of this.clients.values()) {
      if (client.familyCode === familyCode) {
        byUser.set(client.userId, {
          userId: client.userId,
          displayName: client.displayName,
          role: client.role,
          activeView: client.activeView,
          selectedMemberId: client.selectedMemberId,
          connectedAt: client.connectedAt
        });
      }
    }
    return Array.from(byUser.values());
  }

  broadcast(
    familyCode: string,
    event: string,
    payload: unknown,
    isFor: (userId: string) => boolean = () => true
  ): void {
    const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients.values()) {
      if (client.familyCode === familyCode && isFor(client.userId)) {
        try {
          client.res.write(data);
        } catch {
          this.removeClient(client.id);
        }
      }
    }
  }

  broadcastPresence(familyCode: string): void {
    this.broadcast(familyCode, "presence", {
      presence: this.getPresence(familyCode)
    });
  }

  close(): void {
    clearInterval(this.heartbeatTimer);
    for (const client of this.clients.values()) {
      try {
        client.res.end();
      } catch {
        // ignore
      }
    }
    this.clients.clear();
  }
}
