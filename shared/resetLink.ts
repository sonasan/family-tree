export interface ResetLink {
  familyCode: string;
  displayName: string;
  resetCode: string;
}

/** The details go after the "#", which browsers do not send to the server or to other sites. */
export function buildResetLink(link: ResetLink, site: string): string {
  const params = new URLSearchParams({
    reset: link.resetCode,
    family: link.familyCode,
    name: link.displayName
  });
  return `${site}/#${params}`;
}

export function readResetLink(hash: string): ResetLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const resetCode = params.get("reset");
  const familyCode = params.get("family");
  if (!resetCode || !familyCode) return null;
  return { resetCode, familyCode, displayName: params.get("name") ?? "" };
}
