import { useState, type ReactNode } from 'react';
import { hasPassport, type Resume } from '../shared/resume';

interface Props {
  resume: Resume;
  field: (path: string, label: string, opts?: { placeholder?: string }) => ReactNode;
  onClear: () => void;
}

/** Optional passport details for UAE resumes. Closed until asked for, because most CVs should not carry them. */
export function PassportFields({ resume, field, onClear }: Props) {
  const [opened, setOpened] = useState(false);
  if (!opened && !hasPassport(resume))
    return (
      <button className="add" type="button" onClick={() => setOpened(true)}>
        + Add passport details (optional)
      </button>
    );
  return (
    <>
      <h3 className="sub">Passport details</h3>
      <p className="hint">
        Add these only if the job or agency asks for them, because everyone you send this CV to can read them. Leave any
        blank to skip it.
      </p>
      <div className="grid2">
        {field('contact.passportNo', 'Passport number', { placeholder: 'A1234567' })}
        {field('contact.passportPlace', 'Place of issue', { placeholder: 'Kochi' })}
        {field('contact.passportIssued', 'Date of issue', { placeholder: '12 Mar 2020' })}
        {field('contact.passportExpiry', 'Date of expiry', { placeholder: '11 Mar 2030' })}
      </div>
      <button
        className="linkish"
        type="button"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => {
          onClear();
          setOpened(false);
        }}
      >
        Remove passport details
      </button>
    </>
  );
}
