import { SHOW_LEGAL } from '../config';
import { ACCENTS, BLANK, defaultPhotoPos, FONTS, NO_PASSPORT, TEMPLATES, type ListKey, type Resume } from '../shared/resume';
import { AiAssist, type AiContext } from './AiAssist';
import { Field } from './Field';
import { PassportFields } from './PassportFields';
import { PhotoField } from './PhotoField';
import { MarketSwitch } from './MarketPicker';
import { RichField } from './RichField';
import { commaItems, plainItems, richPlain } from '../shared/rich';
import { Thumb } from './Thumb';

/** Scrolls the section tabs sideways so the chosen one is visible (phones show only a few at a time). */
function keepInView(tab: HTMLButtonElement | null) {
  const bar = tab?.parentElement;
  if (!tab || !bar || bar.scrollWidth <= bar.clientWidth) return;
  const left = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
  bar.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
}

export const STEPS = [
  { id: 'design', label: 'Design' },
  { id: 'contact', label: 'Contact' },
  { id: 'summary', label: 'Summary' },
  { id: 'experience', label: 'Experience' },
  { id: 'education', label: 'Education' },
  { id: 'skills', label: 'Skills' },
  { id: 'extras', label: 'Projects' },
  { id: 'more', label: 'More sections' },
] as const;
export type StepId = (typeof STEPS)[number]['id'];

interface Props {
  resume: Resume;
  step: StepId;
  onStep: (s: StepId) => void;
  setPath: (path: string, v: unknown) => void;
  update: (fn: (r: Resume) => void) => void;
  onReset: () => void;
  onDownload: () => void;
  /** Opens the finished-pages preview. */
  onPreview?: () => void;
  priceLabel: string;
  /** Paid resume: the name is fixed to the purchase. */
  nameLocked?: boolean;
}

export function Editor({ resume: r, step, onStep, setPath, update, onReset, onDownload, onPreview, priceLabel, nameLocked }: Props) {
  const f = (path: string, label: string, opts: Partial<Parameters<typeof Field>[0]> = {}) => {
    const value = path.split('.').reduce<any>((o, k) => o?.[k], r) ?? '';
    return <Field key={path} label={label} value={value} onChange={(v) => setPath(path, v)} {...opts} />;
  };
  // Multi-line text gets the rich editor (bold, italic, underline, lists, links).
  const rich = (path: string, label: string, opts: Partial<Parameters<typeof RichField>[0]> = {}) => {
    const value = path.split('.').reduce<any>((o, k) => o?.[k], r) ?? '';
    return <RichField key={path} label={label} value={value} onChange={(v) => setPath(path, v)} {...opts} />;
  };

  const entryHead = (list: ListKey, i: number, title: string) => {
    const n = r[list].length;
    const move = (d: number) =>
      update((x) => {
        const arr = x[list] as unknown[];
        [arr[i], arr[i + d]] = [arr[i + d], arr[i]];
      });
    return (
      <div className="entry-head">
        <strong>{title || 'Untitled'}</strong>
        <button className="icon-btn" type="button" disabled={i === 0} aria-label="Move up" onClick={() => move(-1)}>
          ↑
        </button>
        <button className="icon-btn" type="button" disabled={i === n - 1} aria-label="Move down" onClick={() => move(1)}>
          ↓
        </button>
        <button
          className="icon-btn"
          type="button"
          aria-label="Remove"
          onClick={() => update((x) => void (x[list] as unknown[]).splice(i, 1))}
        >
          ✕
        </button>
      </div>
    );
  };
  const addBtn = (list: ListKey, label: string) => (
    <button className="add" type="button" onClick={() => update((x) => void (x[list] as unknown[]).push({ ...BLANK[list] }))}>
      + {label}
    </button>
  );

  // What AI writing help gets to work from.
  const base = (): AiContext => ({
    title: r.contact.title,
    roles: r.experience
      .filter((e) => e.role)
      .map((e) => [e.role, e.company].filter(Boolean).join(' at '))
      .join('; '),
    skills: commaItems(r.skills).join(', '),
  });
  const appendLine = (path: string, cur: string, line: string) => setPath(path, cur.trim() ? `${cur.replace(/\s+$/, '')}\n${line}` : line);

  const idx = STEPS.findIndex((s) => s.id === step);
  const prev = STEPS[idx - 1];
  const next = STEPS[idx + 1];

  const uae = r.market === 'ae';
  // Switching country also moves the photo to that market's usual side; the user can change it after.
  const setMarket = (m: Resume['market']) =>
    update((x) => {
      x.market = m;
      x.layout.photoPos = defaultPhotoPos(m);
    });

  let body: React.ReactNode = null;
  if (step === 'design') {
    body = (
      <>
        <MarketSwitch value={r.market} onChange={setMarket} />
        <h2>Choose a design</h2>
        <p className="hint">
          All four layouts are single-column with standard headings and real text, so applicant tracking systems read
          them in order.
        </p>
        <div className="tpls">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="tpl"
              aria-pressed={r.template === t.id}
              onClick={() =>
                update((x) => {
                  x.template = t.id;
                  x.font = t.font;
                })
              }
            >
              <Thumb id={t.id} accent={r.accent} />
              <b>{t.name}</b>
              <span>{t.desc}</span>
            </button>
          ))}
        </div>
        <div className="field">
          <span className="label">Accent colour</span>
          <div className="swatches">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className="sw"
                aria-pressed={r.accent === c}
                aria-label={`Accent ${c}`}
                style={{ background: c }}
                onClick={() => setPath('accent', c)}
              />
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Font</span>
          <div className="seg">
            {FONTS.map((x) => (
              <button key={x.id} type="button" aria-pressed={r.font === x.id} onClick={() => setPath('font', x.id)}>
                {x.name}
              </button>
            ))}
          </div>
        </div>
        <button className="btn ghost small" type="button" onClick={onReset} style={{ alignSelf: 'flex-start' }}>
          Start over with the example resume
        </button>
      </>
    );
  } else if (step === 'contact') {
    body = (
      <>
        <h2>Contact details</h2>
        <p className="hint">Keep these in the main body. Some ATS skip text placed in page headers.</p>
        {!uae && (
          <p className="hint mk-nudge">
            Applying for jobs in Dubai, Abu Dhabi or elsewhere in the UAE?{' '}
            <button type="button" className="linkish" onClick={() => setMarket('ae')}>
              Switch this resume to a UAE CV
            </button>
          </p>
        )}
        <div className="grid2">
          {f('contact.name', 'Full name', {
            span: true,
            ...(nameLocked ? { locked: 'This resume is paid for in this name. To fix a spelling, message us on WhatsApp.' } : {}),
          })}
          {f('contact.title', 'Target job title', { span: true, placeholder: 'e.g. Data Analyst' })}
          {f('contact.email', 'Email', { type: 'email' })}
          {f('contact.phone', 'Phone', { type: 'tel', placeholder: uae ? '+971 5X XXX XXXX' : '+91 …' })}
          {f('contact.phone2', 'Second phone (optional)', { type: 'tel', placeholder: 'Leave blank if none' })}
          {uae
            ? f('contact.location', 'Current location', { placeholder: 'Dubai, UAE or Kochi, India' })
            : f('contact.location', 'City, State')}
          {f('contact.linkedin', 'LinkedIn')}
          {f('contact.website', 'Portfolio / GitHub', { span: true })}
        </div>
        {uae && (
          <div className="uae-box">
            <h3 className="sub">UAE hiring details</h3>
            <p className="hint">
              UAE recruiters check these first. They print in one line under your contact details; leave any blank to
              skip it. Date of birth and marital status are not needed.
            </p>
            <div className="grid2">
              {f('contact.nationality', 'Nationality', { placeholder: 'Indian' })}
              {f('contact.visa', 'Visa status', { placeholder: 'Visit visa / Employment visa / Golden visa' })}
              {f('contact.availability', 'Availability / notice period', { placeholder: 'Immediate / 30 days' })}
              {f('contact.licence', 'Driving licence (optional)', { placeholder: 'UAE (light vehicle)' })}
            </div>
            <PassportFields
              resume={r}
              field={f}
              onClear={() => update((x) => void Object.assign(x.contact, NO_PASSPORT))}
            />
          </div>
        )}
        <PhotoField
          uae={uae}
          hidden={r.layout.photoHidden}
          pos={r.layout.photoPos}
          onPos={(v) => setPath('layout.photoPos', v)}
          onHidden={(v) => setPath('layout.photoHidden', v)}
          photo={r.photo}
          shape={r.layout.photoShape}
          size={r.layout.photoSize}
          onChange={(v) => setPath('photo', v)}
          onShape={(v) => setPath('layout.photoShape', v)}
          onSize={(v) => setPath('layout.photoSize', v)}
        />
      </>
    );
  } else if (step === 'summary') {
    body = (
      <>
        <h2>Professional summary</h2>
        {uae ? (
          <p className="hint">
            Two to four sentences: your role and years of experience, your industry and strongest results, then where
            you are based, your visa and when you can join. For example: “Retail Sales Executive with 4 years in
            consumer electronics… Currently based in Dubai on a dependent visa and available to join within 15 days.”
          </p>
        ) : (
          <p className="hint">Two to four sentences: who you are, your strongest result, and the role you want.</p>
        )}
        {rich('summary', 'Summary', { rows: 7 })}
        <div className="ai-row">
          <AiAssist kind="summary" label="Generate with AI" context={base} pickLabel="Use this" onPick={(s) => setPath('summary', s)} />
          {r.summary.trim() && (
            <AiAssist
              kind="improve"
              label="Improve my summary"
              context={() => ({ ...base(), text: richPlain(r.summary) })}
              pickLabel="Use this"
              onPick={(s) => setPath('summary', s)}
            />
          )}
        </div>
      </>
    );
  } else if (step === 'experience') {
    body = (
      <>
        <h2>Work experience</h2>
        <p className="hint">
          Most recent first. One achievement per line; start with a verb and add a number where you can.
          {uae &&
            ' Put the city and country in Location (e.g. “Dubai, UAE”) so any UAE or GCC experience stands out, and show targets met, revenue or savings.'}
        </p>
        {r.experience.map((e, i) => (
          <div className="entry" key={i}>
            {entryHead('experience', i, e.role && e.company ? `${e.role} · ${e.company}` : e.role)}
            <div className="grid2">
              {f(`experience.${i}.role`, 'Job title')}
              {f(`experience.${i}.company`, 'Company')}
              {f(`experience.${i}.start`, 'Start', { placeholder: 'Jan 2022' })}
              {f(`experience.${i}.end`, 'End', { placeholder: 'Present' })}
              {f(`experience.${i}.location`, 'Location', { span: true, placeholder: uae ? 'Dubai, UAE' : undefined })}
            </div>
            {rich(`experience.${i}.bullets`, 'Achievements (one per line)', { list: true, rows: 5 })}
            <div className="ai-row">
              <AiAssist
                kind="bullets"
                label="Suggest achievements"
                context={() => ({ ...base(), role: e.role, company: e.company, text: plainItems(e.bullets).join('\n') })}
                onPick={(s) => appendLine(`experience.${i}.bullets`, r.experience[i]?.bullets ?? '', s)}
              />
              {e.bullets.trim() && (
                <AiAssist
                  kind="improve"
                  label="Improve these"
                  context={() => ({ ...base(), role: e.role, company: e.company, text: plainItems(e.bullets).join('\n') })}
                  pickLabel="Add"
                  onPick={(s) => appendLine(`experience.${i}.bullets`, r.experience[i]?.bullets ?? '', s)}
                  onUseAll={(all) => setPath(`experience.${i}.bullets`, all.join('\n'))}
                />
              )}
            </div>
          </div>
        ))}
        {addBtn('experience', 'Add a job')}
      </>
    );
  } else if (step === 'education') {
    body = (
      <>
        <h2>Education</h2>
        {uae && <p className="hint">Add the country with each institution, e.g. “Kerala, India”. Recruiters may ask for attested certificates later.</p>}
        {r.education.map((e, i) => (
          <div className="entry" key={i}>
            {entryHead('education', i, e.degree)}
            {f(`education.${i}.degree`, 'Degree')}
            {f(`education.${i}.school`, 'College / University')}
            <div className="grid2">
              {f(`education.${i}.start`, 'Start')}
              {f(`education.${i}.end`, 'End')}
              {f(`education.${i}.location`, 'Location', { span: true, placeholder: uae ? 'City, Country' : undefined })}
            </div>
            {rich(`education.${i}.details`, 'CGPA / Percentage / Honours', { rows: 2 })}
          </div>
        ))}
        {addBtn('education', 'Add education')}
      </>
    );
  } else if (step === 'skills') {
    body = (
      <>
        <h2>Skills</h2>
        <p className="hint">
          Separate with commas. Copy the exact wording from the job description, for example “Microsoft Excel” rather
          than “spreadsheets”. To group them, start each line with a bold label, like “Languages: Java, Go”.
        </p>
        {uae && (
          <p className="hint">
            Local know-how helps in the UAE: for example UAE VAT and Corporate Tax for accounts, UAE Labour Law and WPS
            payroll for HR, customs and import/export for logistics, POS and upselling for retail.
          </p>
        )}
        {rich('skills', 'Skills', { rows: 5 })}
        <div className="ai-row">
          <AiAssist
            kind="skills"
            label="Suggest skills"
            context={base}
            onPick={(sk) => setPath('skills', r.skills.trim() ? `${r.skills.replace(/[,\s]+$/, '')}, ${sk}` : sk)}
          />
        </div>
        {f('languages', 'Languages', {
          placeholder: uae ? 'English (Professional), Hindi (Fluent), Arabic (Basic)' : 'English, Hindi',
        })}
      </>
    );
  } else if (step === 'more') {
    body = (
      <>
        <h2>More sections</h2>
        <p className="hint">Optional. Empty sections are left out. Show, hide or reorder them under Layout.</p>
        {rich('certifications', 'Certifications (one per line)', {
          list: true,
          rows: 3,
          ...(uae ? { placeholder: 'e.g. NEBOSH IGC, CMA, PMP, UAE driving licence course' } : {}),
        })}
        {rich('awards', 'Awards and achievements (one per line)', { list: true, rows: 3, placeholder: 'Employee of the Quarter, Q2 2024' })}
        <h3 className="sub">Volunteering</h3>
        {r.volunteering.map((e, i) => (
          <div className="entry" key={i}>
            {entryHead('volunteering', i, e.role && e.company ? `${e.role} · ${e.company}` : e.role)}
            <div className="grid2">
              {f(`volunteering.${i}.role`, 'Role')}
              {f(`volunteering.${i}.company`, 'Organisation')}
              {f(`volunteering.${i}.start`, 'Start')}
              {f(`volunteering.${i}.end`, 'End')}
            </div>
            {rich(`volunteering.${i}.bullets`, 'What you did (one per line)', { list: true, rows: 3 })}
          </div>
        ))}
        {addBtn('volunteering', 'Add volunteering')}
        {f('interests', 'Interests (comma separated)', { placeholder: 'Chess, Marathon running' })}
        <h3 className="sub">Custom sections</h3>
        <p className="hint">Use a clear, standard title such as “Publications” or “Patents” so ATS recognise it.</p>
        {r.custom.map((c, i) => (
          <div className="entry" key={i}>
            {entryHead('custom', i, c.title)}
            {f(`custom.${i}.title`, 'Section title')}
            {rich(`custom.${i}.body`, 'Items (one per line)', { list: true, rows: 3 })}
          </div>
        ))}
        {r.custom.length < 5 && addBtn('custom', 'Add a custom section')}
      </>
    );
  } else {
    body = (
      <>
        <h2>Projects</h2>
        {r.projects.map((p, i) => (
          <div className="entry" key={i}>
            {entryHead('projects', i, p.name)}
            <div className="grid2">
              {f(`projects.${i}.name`, 'Project name')}
              {f(`projects.${i}.link`, 'Link')}
            </div>
            {rich(`projects.${i}.bullets`, 'What you did (one per line)', { list: true, rows: 3 })}
          </div>
        ))}
        {addBtn('projects', 'Add a project')}
      </>
    );
  }

  return (
    <aside className="editor">
      <nav className="steps" role="tablist" aria-label="Resume sections">
        {STEPS.map((s) => (
          <button
            key={s.id}
            className="step"
            role="tab"
            type="button"
            aria-selected={s.id === step}
            ref={s.id === step ? keepInView : undefined}
            onClick={() => onStep(s.id)}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <div className="form" id="form">
        {body}
        <div className="nav">
          {prev ? (
            <button className="btn" type="button" onClick={() => onStep(prev.id)}>
              ← {prev.label}
            </button>
          ) : (
            <span />
          )}
          {next ? (
            <button className="btn primary" type="button" onClick={() => onStep(next.id)}>
              Next: {next.label} →
            </button>
          ) : (
            <span className="nav-end">
              {onPreview && (
                <button className="btn" type="button" onClick={onPreview}>
                  Preview
                </button>
              )}
              <button className="btn primary" type="button" onClick={onDownload}>
                Download PDF · {priceLabel}
              </button>
            </span>
          )}
        </div>
        {SHOW_LEGAL && (
          <footer className="legal">
            <a href="/legal/terms.html">Terms</a>
            <a href="/legal/privacy.html">Privacy</a>
            <a href="/legal/refunds.html">Refunds</a>
            <a href="/legal/delivery.html">Delivery</a>
            <a href="/legal/contact.html">Contact</a>
          </footer>
        )}
      </div>
    </aside>
  );
}
