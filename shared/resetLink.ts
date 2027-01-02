export interface ResetLink {
  familyCode: string;
  displayName: string;
  /** Missing for accounts from before usernames, which choose one when they use the link. */
  username?: string;
  resetCode: string;
}

/** The details go after the "#", which browsers do not send to the server or to other sites. */
export function buildResetLink(link: ResetLink, site: string): string {
  const params = new URLSearchParams({
    reset: link.resetCode,
    family: link.familyCode,
    name: link.displayName
  });
  if (link.username) params.set("user", link.username);
  return `${site}/#${params}`;
}

export function readResetLink(hash: string): ResetLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const resetCode = params.get("reset");
  const familyCode = params.get("family");
  if (!resetCode || !familyCode) return null;
  return {
    resetCode,
    familyCode,
    displayName: params.get("name") ?? "",
    username: params.get("user") ?? undefined
  };
}
