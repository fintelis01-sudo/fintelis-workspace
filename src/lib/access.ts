// Workspace presentation/access profile. This does NOT change Firebase roles or account status.
export const RESTRICTED_WORKSPACE_EMAILS = new Set([
  'loges6888@gmail.com',
  'sarasarash76@gmail.com',
  'baskar6399@gmail.com',
]);

export function isRestrictedWorkspaceUser(email?: string | null): boolean {
  return RESTRICTED_WORKSPACE_EMAILS.has(String(email || '').trim().toLowerCase());
}
