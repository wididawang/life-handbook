import { useEffect, useState } from 'react';
import { preparePhoto, readPhoto, removePhoto, savePhoto, type Preset } from '../../core/photos';

const PRESETS: { id: Preset; label: string }[] = [
  { id: 'original', label: '原图' },
  { id: 'natural', label: '自然' },
  { id: 'bright', label: '通透' },
];

interface Pending {
  id: string;
  dataUrl: string;
  preset: Preset;
  /** 原始文件留一份，换美化档时从头重新编码，别在压缩过的图上反复来。 */
  file: File;
}

/** 每一餐下面的一条照片栏：最多 3 张，点「+」拍/选，再选一档美化。 */
export default function PhotoStrip({
  ids,
  onChange,
  label,
}: {
  ids: string[];
  onChange: (next: string[]) => void;
  label: string;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoomed, setZoomed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all(
      ids.map(async (id) => {
        if (urls[id]) return;
        const data = await readPhoto(id);
        if (alive && data) setUrls((prev) => ({ ...prev, [id]: data }));
      }),
    );
    return () => {
      alive = false;
    };
  }, [ids, urls]);

  const pick = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setBusy(true);
    try {
      const photo = await preparePhoto(file, 'natural');
      setPending({ ...photo, preset: 'natural', file });
    } catch {
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const redo = async (preset: Preset): Promise<void> => {
    if (!pending) return;
    setBusy(true);
    try {
      const next = await preparePhoto(pending.file, preset);
      setPending({ ...next, preset, file: pending.file });
    } catch {
      // 换档失败就保持原来那张。
    } finally {
      setBusy(false);
    }
  };

  const save = async (): Promise<void> => {
    if (!pending) return;
    await savePhoto(pending.id, pending.dataUrl);
    setUrls((prev) => ({ ...prev, [pending.id]: pending.dataUrl }));
    onChange([...ids, pending.id].slice(0, 3));
    setPending(null);
  };

  const drop = async (id: string): Promise<void> => {
    // 先更新记录里的引用，再清显示缓存；文件留给孤立照片清理，避免误删共用的图。
    onChange(ids.filter((x) => x !== id));
    await removePhoto(id);
    setUrls((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  return (
    <div className="photo-strip">
      {ids.map((id) => (
        <div key={id} className="photo-thumb">
          <button type="button" className="photo-open" onClick={() => setZoomed(urls[id] ?? null)}>
            {urls[id] ? (
              <img src={urls[id]} alt={label} />
            ) : (
              <span className="photo-loading">…</span>
            )}
          </button>
          <button
            type="button"
            className="photo-del"
            aria-label="删掉这张"
            onClick={() => void drop(id)}
          >
            ×
          </button>
        </div>
      ))}

      {ids.length < 3 && !pending && (
        <label className="photo-add">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              void pick(e.target.files?.[0] ?? undefined);
              e.currentTarget.value = '';
            }}
          />
          {busy ? '处理中…' : '+ 拍照'}
        </label>
      )}

      {pending && (
        <div className="photo-pick">
          <img src={pending.dataUrl} alt="预览" />
          <div className="photo-pick-row">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip${pending.preset === item.id ? ' on' : ''}`}
                onClick={() => void redo(item.id)}
                disabled={busy}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="photo-pick-row">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void save()}>
              存到这一餐
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setPending(null)}>
              不要了
            </button>
          </div>
        </div>
      )}

      {zoomed && (
        <div
          className="photo-zoom"
          role="dialog"
          aria-label="看大图"
          onClick={() => setZoomed(null)}
        >
          <img src={zoomed} alt={label} />
        </div>
      )}
    </div>
  );
}
