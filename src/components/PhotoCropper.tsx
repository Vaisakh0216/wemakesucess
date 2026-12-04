import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { MAX_PHOTO, type PhotoShape } from '../shared/resume';

const OUT = 360; // saved photo is a 360px square JPEG; the template draws it at 56–120px
const MAX_ZOOM = 4;

export interface Crop {
  zoom: number;
  x: number; // offset of the image centre from the frame centre, as a fraction of the frame
  y: number;
  rot: number; // 0, 90, 180, 270
  bw: boolean;
}
export const NO_CROP: Crop = { zoom: 1, x: 0, y: 0, rot: 0, bw: false };

/** Size of the image (after rotation) when it just covers a frame of side `f`, before zoom. */
function cover(img: { w: number; h: number }, rot: number, f: number) {
  const turned = rot % 180 !== 0;
  const w = turned ? img.h : img.w;
  const h = turned ? img.w : img.h;
  const s = f / Math.min(w, h);
  return { s, w: w * s, h: h * s };
}

/** Keeps the photo covering the whole frame: no empty edges. Offsets are fractions of the frame. */
export function clampCrop(c: Crop, img: { w: number; h: number }): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, c.zoom));
  const { w, h } = cover(img, c.rot, 1);
  const mx = Math.max(0, (w * zoom - 1) / 2);
  const my = Math.max(0, (h * zoom - 1) / 2);
  return { ...c, zoom, x: Math.min(mx, Math.max(-mx, c.x)), y: Math.min(my, Math.max(-my, c.y)) };
}

/** Draws the framed part of the photo into a square JPEG data URL small enough to store. */
export function renderCrop(img: HTMLImageElement, c: Crop): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = OUT;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, OUT, OUT);
  const { s } = cover({ w: img.naturalWidth, h: img.naturalHeight }, c.rot, OUT);
  ctx.translate(OUT / 2 + c.x * OUT, OUT / 2 + c.y * OUT);
  ctx.rotate((c.rot * Math.PI) / 180);
  ctx.scale(s * c.zoom, s * c.zoom);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  if (c.bw) {
    // Done by hand: canvas filters are missing in some Safari versions.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const px = ctx.getImageData(0, 0, OUT, OUT);
    const d = px.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    ctx.putImageData(px, 0, 0);
  }
  for (const q of [0.88, 0.78, 0.65, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= MAX_PHOTO) return url;
  }
  throw new Error('That photo is too large.');
}

interface Props {
  src: string;
  shape: PhotoShape;
  start?: Crop;
  onShape: (s: PhotoShape) => void;
  onCancel: () => void;
  onSave: (photo: string, crop: Crop) => void;
}

/** Full-screen photo editor: drag to move, pinch / wheel / slider to zoom, rotate, black and white. */
export function PhotoCropper({ src, shape, start = NO_CROP, onShape, onCancel, onSave }: Props) {
  const imgEl = useRef<HTMLImageElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCropRaw] = useState<Crop>(start);
  const [side, setSide] = useState(280);
  const [err, setErr] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; zoom: number } | null>(null);

  const setCrop = (f: (c: Crop) => Crop) => setCropRaw((c) => (img ? clampCrop(f(c), img) : f(c)));

  // Scrolling over the photo zooms it instead of scrolling the page behind.
  useEffect(() => {
    const el = frame.current;
    const stop = (e: WheelEvent) => e.preventDefault();
    el?.addEventListener('wheel', stop, { passive: false });
    return () => el?.removeEventListener('wheel', stop);
  }, []);

  useEffect(() => {
    const measure = () => frame.current && setSide(frame.current.clientWidth);
    measure();
    addEventListener('resize', measure);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    addEventListener('keydown', esc);
    return () => {
      removeEventListener('resize', measure);
      removeEventListener('keydown', esc);
    };
  }, [onCancel]);

  // Zooming keeps the point under the frame centre in place.
  const zoomTo = (z: number) => setCrop((c) => {
    const zoom = Math.min(MAX_ZOOM, Math.max(1, z));
    const k = zoom / c.zoom;
    return { ...c, zoom, x: c.x * k, y: c.y * k };
  });

  const down = (e: RPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom };
    }
  };
  const move = (e: RPointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()];
      zoomTo((gesture.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.current.dist);
    } else {
      const dx = (e.clientX - prev.x) / side;
      const dy = (e.clientY - prev.y) / side;
      setCrop((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
    }
  };
  const up = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
  };

  const shown = img ? cover(img, crop.rot, side) : null;
  const save = () => {
    if (!imgEl.current) return;
    try {
      onSave(renderCrop(imgEl.current, crop), crop);
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Could not save that photo.');
    }
  };

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="modal crop-modal" role="dialog" aria-modal="true" aria-labelledby="crop-title">
        <div className="crop-head">
          <h2 id="crop-title">Adjust photo</h2>
          <p className="hint">Drag to move. Pinch, scroll or use the slider to zoom.</p>
        </div>
        <div
          ref={frame}
          className={`crop-frame sh-${shape}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => zoomTo(crop.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          onKeyDown={(e) => {
            const step = 0.02;
            const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
            const m = moves[e.key];
            if (m) {
              e.preventDefault();
              setCrop((c) => ({ ...c, x: c.x + m[0], y: c.y + m[1] }));
            } else if (e.key === '+' || e.key === '=') zoomTo(crop.zoom + 0.1);
            else if (e.key === '-') zoomTo(crop.zoom - 0.1);
          }}
          tabIndex={0}
          role="application"
          aria-label="Photo position. Use arrow keys to move and plus or minus to zoom."
        >
          <img
            ref={imgEl}
            src={src}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const t = e.currentTarget;
              const size = { w: t.naturalWidth, h: t.naturalHeight };
              setImg(size);
              setCropRaw((c) => clampCrop(c, size));
            }}
            style={
              img && shown
                ? {
                    width: img.w,
                    height: img.h,
                    left: side / 2 + crop.x * side,
                    top: side / 2 + crop.y * side,
                    transform: `translate(-50%,-50%) rotate(${crop.rot}deg) scale(${shown.s * crop.zoom})`,
                    filter: crop.bw ? 'grayscale(1)' : undefined,
                  }
                : { opacity: 0 }
            }
          />
          <span className="crop-mask" aria-hidden="true" />
        </div>

        <div className="crop-tools">
          <div className="crop-zoom">
            <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoomTo(crop.zoom - 0.2)}>
              −
            </button>
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={crop.zoom}
              aria-label="Zoom"
              onChange={(e) => zoomTo(Number(e.target.value))}
            />
            <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoomTo(crop.zoom + 0.2)}>
              +
            </button>
          </div>
          <div className="seg" role="group" aria-label="Photo shape">
            {(['circle', 'rounded', 'square'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={shape === s} onClick={() => onShape(s)}>
                {s === 'circle' ? 'Circle' : s === 'rounded' ? 'Rounded' : 'Square'}
              </button>
            ))}
          </div>
          <div className="row-btns">
            <button type="button" className="btn small" onClick={() => setCrop((c) => ({ ...c, rot: (c.rot + 90) % 360 }))}>
              ↻ Rotate
            </button>
            <button type="button" className="btn small" aria-pressed={crop.bw} onClick={() => setCrop((c) => ({ ...c, bw: !c.bw }))}>
              {crop.bw ? '✓ ' : ''}Black &amp; white
            </button>
            <button type="button" className="btn ghost small" onClick={() => setCropRaw(img ? clampCrop(NO_CROP, img) : NO_CROP)}>
              Reset
            </button>
          </div>
          {err && <p className="err">{err}</p>}
        </div>

        <div className="crop-foot">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={!img}>
            Use photo
          </button>
        </div>
      </div>
    </div>
  );
}
