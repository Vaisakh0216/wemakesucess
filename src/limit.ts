import { isAdmin } from './cloud';
import { listDocs, type ResumeDoc } from './docs';
import { loadUnlock } from './payments';

/**
 * One resume at a time: a new resume can only be started once every resume in My Documents is paid for.
 * Returns the unpaid resume that is in the way, or null when a new one may be started. Admins are never blocked.
 */
export async function resumeBlocker(): Promise<ResumeDoc | null> {
  const draft = unpaidResume();
  if (!draft) return null;
  return (await isAdmin().catch(() => false)) ? null : draft;
}

/** The most recently edited resume that has not been bought yet. */
export function unpaidResume(): ResumeDoc | null {
  const drafts = listDocs().filter((d): d is ResumeDoc => d.kind === 'resume' && !loadUnlock(d.id));
  return drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

/** Where to send someone who tried to start another resume: My Documents explains the rule. */
export const limitPath = (d: ResumeDoc) => `/app?limit=${encodeURIComponent(d.id)}`;
