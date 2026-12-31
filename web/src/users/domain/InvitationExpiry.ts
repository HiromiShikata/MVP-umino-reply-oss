export const isInvitationUsable = (expiresAt: string, nowIso: string): boolean =>
  Date.parse(nowIso) < Date.parse(expiresAt);
