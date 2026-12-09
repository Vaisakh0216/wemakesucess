import { useRef, useState } from 'react';
import { track } from '../analytics';
import { accessToken, useAuth } from '../cloud';
import { createDoc } from '../docs';
import { currentMarket } from '../market';
import { fileToText, IMPORT_ACCEPT } from '../importFile';
import { fetchConfig } from '../payments';
import { navigate } from '../router';
import { limitPath, resumeBlocker } from '../limit';
import { parseResumeText } from '../shared/parse';
import { normalizeResume, TEMPLATES, type Resume, type TemplateId } from '../shared/resume';

const MAX_AI_CHARS = 24_000;

const AI_MESSAGES: Record<string, string> = {
  daily_limit: 'You have used today’s AI uses, so we read your CV the basic way. Check each section.',
  cv_too_long: 'Your CV is very long, so we read it the basic way. Check each section.',
};

type Step = 'idle' | 'reading' | 'ai';

/**
 * "Drop your CV": a drop zone (or file picker) for an existing PDF, Word or text
 * CV. The file is read in the browser and never uploaded. When AI help is on,
 * only the extracted text goes to the server, which maps it into resume fields
 * and tidies it for ATS; otherwise (or if that fails) a built-in reader does it.
 */
export function ImportButton({ compact = false }: { compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const auth = useAuth();
  const [step, setStep] = useState<Step>('idle');
  const [over, setOver] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [template, setTemplate] = useState<TemplateId>('modern');
  const busy = step !== 'idle';

  const run = async (file: File | undefined) => {
    if (!file || busy) return;
    const blocker = await resumeBlocker();
    if (blocker) return navigate(limitPath(blocker));
    setErr(null);
    setStep('reading');
    try {
      const text = await fileToText(file);
      let data: Resume | null = null;
      let note = '';
      const cfg = await fetchConfig().catch(() => null);
      if (cfg?.ai && auth.status === 'in') {
        setStep('ai');
        const got = await aiImport(text);
        data = got.resume;
        note = got.note;
      }
      const how = data ? 'ai' : 'basic';
      data ??= parseResumeText(text);
      const t = TEMPLATES.find((x) => x.id === template)!;
      // The CV's own signs (+971, a visa line) win; otherwise the visitor's chosen market.
      data = { ...data, template: t.id, font: t.font, market: data.market === 'ae' ? 'ae' : currentMarket() };
      const title = file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Imported resume';
      if (how === 'ai') track('ai_used', { kind: 'import' });
      const q = new URLSearchParams({ imported: how });
      if (note) q.set('note', note);
      navigate(`/edit/${createDoc({ data, title, via: 'import' }).id}?${q}`);
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'That file could not be read.');
    } finally {
      setStep('idle');
    }
  };

  return (
    <div className={'import' + (compact ? ' compact' : '')}>
      <div
        className={'dropzone' + (over ? ' over' : '') + (busy ? ' busy' : '')}
        role="button"
        tabIndex={0}
        aria-busy={busy}
        aria-label="Upload your existing CV (PDF or Word)"
        onClick={() => !busy && input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), !busy && input.current?.click())}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          run(e.dataTransfer.files?.[0]);
        }}
      >
        <span className="dz-icon" aria-hidden="true">
          {busy ? <span className="spinner" /> : '⇪'}
        </span>
        <b>
          {step === 'reading'
            ? 'Reading your CV…'
            : step === 'ai'
              ? 'Building your ATS resume… (about 15 seconds)'
              : 'Drop your CV here, or click to choose'}
        </b>
        {!busy && <span className="muted">PDF or Word (.docx). Your file stays on your device.</span>}
      </div>
      {!compact && (
        <div className="dz-templates" role="group" aria-label="Template for your new resume">
          <span className="muted">Template:</span>
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="chip"
              aria-pressed={template === t.id}
              disabled={busy}
              onClick={() => setTemplate(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      {err && <p className="err">{err}</p>}
      <input
        ref={input}
        type="file"
        accept={IMPORT_ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          run(file);
        }}
      />
    </div>
  );
}

/** Ask the server to map the CV text into resume fields. Any failure falls back to the built-in reader. */
async function aiImport(text: string): Promise<{ resume: Resume | null; note: string }> {
  if (text.length > MAX_AI_CHARS) return { resume: null, note: AI_MESSAGES.cv_too_long };
  try {
    const token = await accessToken();
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token ?? ''}` },
      body: JSON.stringify({ kind: 'import', context: { text } }),
    });
    const data = (await res.json().catch(() => ({}))) as { resume?: unknown; error?: string };
    if (res.ok && data.resume) return { resume: normalizeResume(data.resume), note: '' };
    return { resume: null, note: AI_MESSAGES[data.error ?? ''] ?? '' };
  } catch {
    return { resume: null, note: '' };
  }
}
