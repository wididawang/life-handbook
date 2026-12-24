// 启动动画设置：换背景图 / 头像图（背景图自动生成线稿预览），改标题、小字、字幕，保存后立即预览。
import { useEffect, useRef, useState } from 'react';
import {
  BOOT_CAPTION_MAX,
  BOOT_SUBTITLE_MAX,
  BOOT_TITLE_MAX,
  DEFAULT_BOOT_CONFIG,
  defaultBootImage,
  loadBootConfig,
  processBootImage,
  saveBootConfig,
  type BootConfig,
} from './bootConfig';
import { drawContourPreview, extractContours, type ContourPath } from './bootOutline';
import './boot-settings.css';

interface Props {
  onClose: () => void;
}

export function BootSettings({ onClose }: Props) {
  const [draft, setDraft] = useState<BootConfig>(loadBootConfig);
  const [paths, setPaths] = useState<ContourPath[]>([]);
  const [outlineBusy, setOutlineBusy] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('图片和文字只保存在这台设备，背景图会自动生成线稿。');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const backgroundSrc = draft.background || defaultBootImage();
  const logoSrc = draft.avatar || backgroundSrc;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  useEffect(() => {
    let cancelled = false;
    setOutlineBusy(true);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      try {
        setPaths(extractContours(img));
      } catch {
        setPaths([]);
      }
      setOutlineBusy(false);
    };
    img.onerror = () => {
      if (cancelled) return;
      setPaths([]);
      setOutlineBusy(false);
    };
    img.src = backgroundSrc;
    return () => {
      cancelled = true;
    };
  }, [backgroundSrc]);

  useEffect(() => {
    if (canvasRef.current) drawContourPreview(canvasRef.current, paths);
  }, [paths]);

  const pickFile = async (kind: 'background' | 'avatar', file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setNotice(kind === 'background' ? '正在压缩图片并生成线稿…' : '正在处理头像…');
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const dataUrl = await processBootImage(file, kind);
      setDraft((prev) => ({ ...prev, [kind]: dataUrl }));
      setNotice(kind === 'background' ? '背景已更新，线稿预览已重新生成。' : '头像已更新。');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '图片处理失败，换一张试试。');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setDraft({ ...DEFAULT_BOOT_CONFIG });
    setNotice('已恢复默认图片与文字，点「保存并预览」后生效。');
  };

  const save = () => {
    const result = saveBootConfig(draft);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }
    onClose();
    window.dispatchEvent(new Event('lh-boot-preview'));
  };

  return (
    <div
      className="bootset-mask"
      role="dialog"
      aria-modal="true"
      aria-label="启动动画设置"
      onClick={onClose}
    >
      <div className="bootset-card" onClick={(event) => event.stopPropagation()}>
        <div className="bootset-head">
          <div>
            <p className="bootset-kicker">STARTUP ANIMATION</p>
            <h2>启动动画设置</h2>
          </div>
          <button type="button" className="bootset-close" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="bootset-desc">
          换两张图，改三段文字。背景图会自动生成线稿；点「保存并预览」后马上播放一次。
        </p>

        <div className="bootset-picks">
          <label className="bootset-pick">
            <span className="bootset-pick-title">
              背景图 <small>推荐 3:2 横图 · 自动生成线稿</small>
            </span>
            <img className="bootset-bg-preview" src={backgroundSrc} alt="背景预览" />
            <span className="bootset-pick-action">选择背景图</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              aria-label="选择背景图"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void pickFile('background', file);
              }}
            />
          </label>
          <label className="bootset-pick">
            <span className="bootset-pick-title">
              头像图 <small>方形最合适 · 显示在圆环里</small>
            </span>
            <img className="bootset-avatar-preview" src={logoSrc} alt="头像预览" />
            <span className="bootset-pick-action">选择头像图</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              aria-label="选择头像图"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void pickFile('avatar', file);
              }}
            />
          </label>
        </div>

        <div className="bootset-outline">
          <div className="bootset-outline-head">
            <span>自动生成的线稿</span>
            <small>
              {outlineBusy
                ? '生成中…'
                : paths.length
                  ? `${paths.length} 条轮廓`
                  : '没检测到明显轮廓'}
            </small>
          </div>
          <canvas ref={canvasRef} width={600} height={400} aria-label="背景图线稿预览" />
        </div>

        <div className="bootset-fields">
          <label>
            <span>前半段标题</span>
            <input
              type="text"
              maxLength={BOOT_TITLE_MAX}
              value={draft.title}
              placeholder="留空则隐藏"
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
            />
            <small>最多 {BOOT_TITLE_MAX} 字</small>
          </label>
          <label>
            <span>前半段小字</span>
            <input
              type="text"
              maxLength={BOOT_CAPTION_MAX}
              value={draft.caption}
              placeholder="留空则隐藏"
              onChange={(event) => setDraft((prev) => ({ ...prev, caption: event.target.value }))}
            />
            <small>最多 {BOOT_CAPTION_MAX} 字</small>
          </label>
          <label className="bootset-wide">
            <span>后半段字幕</span>
            <input
              type="text"
              maxLength={BOOT_SUBTITLE_MAX}
              value={draft.subtitle}
              placeholder="留空则隐藏"
              onChange={(event) => setDraft((prev) => ({ ...prev, subtitle: event.target.value }))}
            />
            <small>最多 {BOOT_SUBTITLE_MAX} 字</small>
          </label>
        </div>

        <p className="bootset-status" role="status">
          {notice}
        </p>
        <div className="bootset-actions">
          <button type="button" className="btn" disabled={busy} onClick={reset}>
            恢复默认
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? '处理中…' : '保存并预览'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default BootSettings;
