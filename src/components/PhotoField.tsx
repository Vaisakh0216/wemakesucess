import { useEffect, useRef, useState } from 'react';
import { PHOTO_POSITIONS, PHOTO_SHAPES, PHOTO_SIZES, type PhotoPos, type PhotoShape } from '../shared/resume';
import { NO_CROP, PhotoCropper, type Crop } from './PhotoCropper';

interface Props {
  photo: string;
  shape: PhotoShape;
  size: number;
  onChange: (photo: string) => void;
  onShape: (s: PhotoShape) => void;
  onSize: (px: number) => void;
  /** UAE resume: different advice, and an easy photo-free version. */
  uae?: boolean;
  hidden?: boolean;
  onHidden?: (v: boolean) => void;
  pos?: PhotoPos;
  onPos?: (v: PhotoPos) => void;
}

export function PhotoField({ photo, shape, size, onChange, onShape, onSize, uae, hidden, onHidden, pos, onPos }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  // The original picture stays in memory for this visit, so "Adjust" can zoom back out past the last crop.
  const [source, setSource] = useState<{ url: string; crop: Crop } | null>(null);
  const [editing, setEditing] = useState<{ url: string; crop: Crop } | null>(null);

  const sourceUrl = source?.url;
  useEffect(() => () => {
    if (sourceUrl?.startsWith('blob:')) URL.revokeObjectURL(sourceUrl);
  }, [sourceUrl]);

  const adjust = () => setEditing(source ?? (photo ? { url: photo, crop: NO_CROP } : null));

  return (
    <div className="photo-field">
      <button
        type="button"
        className={`photo-thumb sh-${shape}`}
        onClick={() => (photo ? adjust() : input.current?.click())}
        aria-label={photo ? 'Adjust photo' : 'Add photo'}
      >
        {photo ? <img src={photo} alt="" /> : <span aria-hidden="true">👤</span>}
      </button>
      <div className="photo-body">
        <b>Photo (optional)</b>
        <p className="hint">
          {uae
            ? 'Optional in the UAE. Agencies, SMEs and customer-facing roles often like one; international companies and tech teams usually prefer none. Keep one saved and switch it off for a photo-free version.'
            : 'Many Indian employers like one; ATS ignore it, and some international recruiters prefer none.'}
        </p>
        <div className="row-btns">
          <button className="btn small" type="button" onClick={() => input.current?.click()}>
            {photo ? 'Change photo' : 'Add photo'}
          </button>
          {photo && (
            <>
              <button className="btn small" type="button" onClick={adjust}>
                Adjust
              </button>
              <button
                className="btn ghost small"
                type="button"
                onClick={() => {
                  onChange('');
                  setSource(null);
                }}
              >
                Remove
              </button>
            </>
          )}
        </div>
        {photo && (
          <div className="photo-opts">
            <div className="seg" role="group" aria-label="Photo shape">
              {PHOTO_SHAPES.map((s) => (
                <button key={s.id} type="button" aria-pressed={shape === s.id} onClick={() => onShape(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="Photo size">
              {PHOTO_SIZES.map((s) => (
                <button key={s.px} type="button" aria-pressed={size === s.px} onClick={() => onSize(s.px)}>
                  {s.name}
                </button>
              ))}
            </div>
            {onPos && (
              <div className="seg" role="group" aria-label="Photo position">
                {PHOTO_POSITIONS.map((p) => (
                  <button key={p.id} type="button" aria-pressed={pos === p.id} onClick={() => onPos(p.id)}>
                    Photo {p.name.toLowerCase()}
                  </button>
                ))}
              </div>
            )}
            {onHidden && (
              <div className="seg" role="group" aria-label="Photo on the resume">
                <button type="button" aria-pressed={!hidden} onClick={() => onHidden(false)}>
                  With photo
                </button>
                <button type="button" aria-pressed={!!hidden} onClick={() => onHidden(true)}>
                  Photo-free
                </button>
              </div>
            )}
          </div>
        )}
        {err && <p className="err">{err}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          if (!file.type.startsWith('image/')) return setErr('Choose a JPG, PNG or WebP picture.');
          setErr(null);
          setEditing({ url: URL.createObjectURL(file), crop: NO_CROP });
        }}
      />
      {editing && (
        <PhotoCropper
          src={editing.url}
          start={editing.crop}
          shape={shape}
          onShape={onShape}
          onCancel={() => {
            if (editing.url !== source?.url && editing.url.startsWith('blob:')) URL.revokeObjectURL(editing.url);
            setEditing(null);
          }}
          onSave={(out, crop) => {
            onChange(out);
            if (editing.url.startsWith('blob:')) setSource({ url: editing.url, crop });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
