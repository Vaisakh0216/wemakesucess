/*
 * ATS score checks of uploaded CVs. A check is kept in this browser (not in My
 * Documents) until it is paid for: the ₹299 unlocks the full report and turns the
 * CV, already rebuilt in an ATS template, into a resume document with the same id,
 * so the purchase also covers its PDF downloads.
 */
import { createDoc, getResume, type ResumeDoc } from './docs';
import type { AtsReport } from './shared/ats';
import type { Resume } from './shared/resume';

export interface CheckRecord {
  /** Also the resume id that the payment unlocks. */
  id: string;
  title: string;
  fileName: string;
  createdAt: string;
  /** The CV as read into our resume model. */
  data: Resume;
  /** Optional job description the CV was matched against. */
  jd: string;
  /** The score of the uploaded file itself (its text, headings and layout), fixed at upload time. */
  report: AtsReport;
}

const KEY = 'wms.checks.v1';
const KEEP = 6;

function all(): CheckRecord[] {
  try {
    const xs = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(xs) ? xs : [];
  } catch {
    return [];
  }
}

export function saveCheck(c: CheckRecord): CheckRecord {
  const xs = [c, ...all().filter((x) => x.id !== c.id)].slice(0, KEEP);
  try {
    localStorage.setItem(KEY, JSON.stringify(xs));
  } catch {
    try {
      localStorage.setItem(KEY, JSON.stringify([c]));
    } catch {
      /* storage blocked: the page keeps it in memory */
    }
  }
  return c;
}

export const getCheck = (id: string): CheckRecord | null => all().find((x) => x.id === id) ?? null;

/** After payment: the checked CV becomes a resume in My Documents (same id, so it is already unlocked). */
export function checkToResume(c: CheckRecord): ResumeDoc {
  return getResume(c.id) ?? createDoc({ id: c.id, data: c.data, title: c.title, via: 'ats_check' });
}
