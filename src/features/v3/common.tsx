import { useEffect, type ReactNode } from 'react';
import { useLifeApp, useStoredImage } from './app-context';
import { CATEGORY_MAP, assetUrl } from '../../content/categories';
import { formatDateLabel } from '../../core/time';
import type { LifestyleContent } from '../../core/v3/types';

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="v3-modal-mask"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`v3-modal${wide ? ' is-wide' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="v3-modal-head">
          <h2>{title}</h2>
          <button type="button" className="v3-icon-btn" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="v3-modal-body">{children}</div>
        {footer && <footer className="v3-modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="v3-empty">
      <div className="v3-empty-mark" aria-hidden="true">
        ✦
      </div>
      <p className="v3-empty-title">{title}</p>
      {hint && <p className="v3-empty-hint">{hint}</p>}
      {action && <div className="v3-empty-action">{action}</div>}
    </div>
  );
}

export function PhotoThumb({
  id,
  alt,
  onClick,
  className = '',
}: {
  id: string | null | undefined;
  alt: string;
  onClick?: () => void;
  className?: string;
}) {
  const url = useStoredImage(id);
  if (!url) {
    return <span className={`v3-photo-placeholder ${className}`} aria-label={alt} />;
  }
  if (onClick) {
    return (
      <button type="button" className={`v3-photo-btn ${className}`} onClick={onClick} aria-label={`查看图片：${alt}`}>
        <img src={url} alt={alt} loading="lazy" />
      </button>
    );
  }
  return <img className={className} src={url} alt={alt} loading="lazy" />;
}

export function PhotoViewer({ id, onClose }: { id: string; onClose: () => void }) {
  const url = useStoredImage(id);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="v3-lightbox" role="dialog" aria-modal="true" aria-label="图片预览" onClick={onClose}>
      <button type="button" className="v3-lightbox-close" onClick={onClose}>
        关闭
      </button>
      {url ? <img src={url} alt="生活片段图片预览" onClick={(e) => e.stopPropagation()} /> : <p>图片加载中…</p>}
    </div>
  );
}

export function ContentCard({
  content,
  onOpen,
  compact = false,
}: {
  content: LifestyleContent;
  onOpen: () => void;
  compact?: boolean;
}) {
  const { service, state, toast } = useLifeApp();
  const cat = CATEGORY_MAP[content.category];
  const favId = `content:${content.id}`;
  const favorited = state.favorites.some((f) => f.id === favId);

  const toggleFavorite = async () => {
    try {
      const added = await service.toggleContentFavorite(content);
      toast(added ? '已收藏，可在「生活 · 我的收藏」查看' : '已取消收藏');
    } catch (error) {
      toast(error instanceof Error ? error.message : '收藏操作失败');
    }
  };

  return (
    <article className={`v3-content-card${compact ? ' is-compact' : ''}`} style={{ ['--cat-accent' as string]: cat.accent, ['--cat-soft' as string]: cat.soft }}>
      <button type="button" className="v3-content-cover" onClick={onOpen} aria-label={`阅读：${content.title}`}>
        <img src={assetUrl(content.cover)} alt="" loading="lazy" />
        <span className="v3-cat-badge">{cat.short}</span>
        {content.source.kind === 'network' && <span className="v3-source-badge">网络精选</span>}
      </button>
      <div className="v3-content-body">
        <div className="v3-content-chips">
          <span className="v3-cat-text">{cat.name}</span>
          {content.tags.slice(0, 2).map((tag) => (
            <span key={tag} className="v3-mini-tag">
              {tag}
            </span>
          ))}
        </div>
        <button type="button" className="v3-content-title-btn" onClick={onOpen}>
          <h3>{content.title}</h3>
        </button>
        <p className="v3-content-summary">{content.summary}</p>
        <div className="v3-content-meta">
          <span>{content.source.name}</span>
          <button
            type="button"
            className={`v3-fav-btn${favorited ? ' on' : ''}`}
            aria-label={favorited ? '取消收藏' : '收藏'}
            aria-pressed={favorited}
            onClick={() => void toggleFavorite()}
          >
            <span aria-hidden="true">{favorited ? '★' : '☆'}</span>
            {favorited ? '已收藏' : '收藏'}
          </button>
        </div>
      </div>
    </article>
  );
}

export function DateChip({ date }: { date: string }) {
  return <span className="v3-date-chip">{formatDateLabel(date)}</span>;
}

export function SectionTitle({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="v3-section-title">
      <div>
        <h2>{title}</h2>
        {hint && <p>{hint}</p>}
      </div>
      {action}
    </div>
  );
}