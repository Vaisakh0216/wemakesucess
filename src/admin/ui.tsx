import { useCallback, useEffect, useState } from 'react';
import { NotAdminError, whatsappLink } from './api';

/** Load data with loading and error state; `reload` runs it again. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(() => {
    let live = true;
    setLoading(true);
    setError(null);
    run()
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e))
      .finally(() => live && setLoading(false));
    return () => void (live = false);
  }, [run]);
  useEffect(reload, [reload]);
  return { data, error, loading, reload };
}

export function ErrorBox({ error, retry, onError }: { error: Error | null; retry: () => void; onError: (e: Error | null) => void }) {
  useEffect(() => onError(error), [error, onError]);
  if (!error || error instanceof NotAdminError) return null;
  return (
    <div className="adm-error" role="alert">
      <span>{error.message}</span>
      <button type="button" className="btn small" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'warn' }) {
  return (
    <div className={'adm-stat' + (tone ? ' ' + tone : '')}>
      <span className="label">{label}</span>
      <b>{value}</b>
      {sub && <span className="sub">{sub}</span>}
    </div>
  );
}


/** Phone numbers from a user's documents, each with a WhatsApp link. */
export function Phones({ phones }: { phones: string[] | null | undefined }) {
  if (!phones?.length) return <span className="adm-muted">—</span>;
  return (
    <div className="adm-phones">
      {phones.map((p) => {
        const wa = whatsappLink(p);
        return (
          <div key={p}>
            <a href={'tel:' + p.replace(/[^\d+]/g, '')}>{p}</a>
            {wa && (
              <a className="adm-wa" href={wa} target="_blank" rel="noreferrer" title={'WhatsApp ' + p}>
                WhatsApp
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
