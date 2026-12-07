import { useId } from 'react';

interface Props {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  area?: boolean;
  rows?: number;
  span?: boolean;
  /** Shown but not editable, with this note under it. */
  locked?: string;
}

export function Field({ label, value, onChange, placeholder, type, area, rows = 4, span, locked }: Props) {
  const id = useId();
  return (
    <div className="field" style={span ? { gridColumn: '1 / -1' } : undefined}>
      <label htmlFor={id}>{label}</label>
      {area ? (
        <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          placeholder={placeholder}
          readOnly={!!locked}
          aria-readonly={!!locked || undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {locked && <small className="field-lock">🔒 {locked}</small>}
    </div>
  );
}
