import { useEffect, useMemo, useRef, useState } from 'react';
import { useLifeApp, useStoredImage, type ListPickerSeed, type WishPreset } from './app-context';
import { Modal, PhotoThumb, PhotoViewer } from './common';
import { CATEGORY_MAP, MOODS, assetUrl } from '../../content/categories';
import { relatedContents, searchContent } from '../../core/v3/discovery';
import { formatDateTime, todayKey } from '../../core/time';
import { formatWishMeta, wishCategoryLabel } from './lifeBits';
import { MAX_IMAGE_FILES } from '../../core/v3/images';
import type { ListCategory, LifeMoment, LifestyleContent, WishCategory, Wishlist } from '../../core/v3/types';
import { LIST_CATEGORIES, WISH_CATEGORIES } from '../../core/v3/types';

function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(/[\s,，#]+/)) {
    const tag = raw.trim().slice(0, 12);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      out.push(tag);
    }
  }
  return out.slice(0, 10);
}

function FilePreview({
  file,
  onRemove,
}: {
  file: { file: File; url: string };
  onRemove: () => void;
}) {
  return (
    <div className="v3-edit-photo">
      <img src={file.url} alt="待上传图片预览" />
      <button type="button" className="v3-edit-photo-x" aria-label="移除这张图片" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

// —— 生活片段编辑 ——
export function MomentEditor({ moment, onClose }: { moment?: LifeMoment; onClose: () => void }) {
  const { service, toast } = useLifeApp();
  const [text, setText] = useState(moment?.text ?? '');
  const [date, setDate] = useState(moment?.date ?? todayKey());
  const [mood, setMood] = useState<LifeMoment['mood']>(moment?.mood ?? null);
  const [tagsInput, setTagsInput] = useState(moment?.tags.join(' ') ?? '');
  const [existingIds, setExistingIds] = useState<string[]>(moment?.imageIds ?? []);
  const [newFiles, setNewFiles] = useState<{ file: File; url: string }[]>([]);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const previewUrls = useRef<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      for (const url of previewUrls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setError('');
    const incoming = Array.from(list);
    const next = [...newFiles];
    for (const file of incoming) {
      if (!file.type.startsWith('image/')) {
        setError('只能添加图片文件');
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        setError('单张图片不能超过 20 MB');
        continue;
      }
      if (existingIds.length + next.length >= MAX_IMAGE_FILES) {
        setError(`最多添加 ${MAX_IMAGE_FILES} 张图片`);
        break;
      }
      const url = URL.createObjectURL(file);
      previewUrls.current.push(url);
      next.push({ file, url });
    }
    setNewFiles(next);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeNew = (index: number) => {
    const target = newFiles[index];
    if (target) {
      URL.revokeObjectURL(target.url);
      previewUrls.current = previewUrls.current.filter((u) => u !== target.url);
    }
    setNewFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const save = async () => {
    setError('');
    setBusy(true);
    try {
      const tags = parseTags(tagsInput);
      if (moment) {
        await service.updateMoment(moment.id, {
          text,
          mood,
          tags,
          date,
          newFiles: newFiles.map((p) => p.file),
          keepImageIds: existingIds,
        });
        toast('生活片段已更新');
      } else {
        await service.addMoment({
          text,
          files: newFiles.map((p) => p.file),
          mood,
          tags,
          date,
        });
        toast('已保存到生活片段');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const removeMoment = async () => {
    if (!moment) return;
    setBusy(true);
    try {
      await service.deleteMoment(moment.id);
      toast('生活片段已删除');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={moment ? '编辑生活片段' : '记录生活'}
      onClose={onClose}
      footer={
        confirmDelete ? (
          <div className="v3-confirm-row">
            <span>删除这条生活片段？图片也会一并清理。</span>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
              再想想
            </button>
            <button type="button" className="btn btn-sm v3-danger-btn" disabled={busy} onClick={() => void removeMoment()}>
              确认删除
            </button>
          </div>
        ) : (
          <div className="v3-modal-actions">
            {moment && (
              <button type="button" className="v3-text-danger" onClick={() => setConfirmDelete(true)}>
                删除
              </button>
            )}
            <span className="v3-grow" />
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              {busy ? '保存中…' : '保存'}
            </button>
          </div>
        )
      }
    >
      <div className="v3-form">
        <div className="field">
          <span>照片（可选，最多 {MAX_IMAGE_FILES} 张）</span>
          <div className="v3-photo-grid">
            {existingIds.map((id) => (
              <div key={id} className="v3-edit-photo">
                <PhotoThumb id={id} alt="生活片段图片" onClick={() => setLightbox(id)} />
                <button
                  type="button"
                  className="v3-edit-photo-x"
                  aria-label="移除这张图片"
                  onClick={() => setExistingIds((prev) => prev.filter((x) => x !== id))}
                >
                  ×
                </button>
              </div>
            ))}
            {newFiles.map((item, index) => (
              <FilePreview key={item.url} file={item} onRemove={() => removeNew(index)} />
            ))}
            {existingIds.length + newFiles.length < MAX_IMAGE_FILES && (
              <button
                type="button"
                className="v3-add-photo"
                onClick={() => fileInputRef.current?.click()}
                aria-label="添加照片"
              >
                <span aria-hidden="true">＋</span>
                <small>添加照片</small>
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => addFiles(event.target.files)}
          />
        </div>

        <label className="field">
          <span>写点什么（也可以只发照片）</span>
          <textarea
            rows={4}
            maxLength={1000}
            value={text}
            placeholder="今天的一个小瞬间…"
            onChange={(event) => setText(event.target.value)}
          />
        </label>

        <div className="v3-form-row">
          <label className="field">
            <span>日期</span>
            <input type="date" value={date} max="2100-12-31" onChange={(event) => setDate(event.target.value || todayKey())} />
          </label>
          <label className="field">
            <span>标签（空格或逗号分隔）</span>
            <input
              type="text"
              value={tagsInput}
              maxLength={80}
              placeholder="周末 散步 晚霞"
              onChange={(event) => setTagsInput(event.target.value)}
            />
          </label>
        </div>

        <div className="field">
          <span>今天的心情（可不选）</span>
          <div className="v3-chip-wrap">
            {MOODS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip${mood === item.id ? ' on' : ''}`}
                aria-pressed={mood === item.id}
                onClick={() => setMood(mood === item.id ? null : item.id)}
              >
                <span aria-hidden="true">{item.glyph}</span> {item.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="v3-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {lightbox && <PhotoViewer id={lightbox} onClose={() => setLightbox(null)} />}
    </Modal>
  );
}

// —— 心愿编辑 ——
export function WishEditor({
  wish,
  preset,
  onClose,
}: {
  wish?: Wishlist;
  preset?: WishPreset;
  onClose: () => void;
}) {
  const { service, toast } = useLifeApp();
  const [title, setTitle] = useState(wish?.title ?? preset?.title ?? '');
  const [category, setCategory] = useState<WishCategory>(
    wish?.category ?? preset?.category ?? 'experience',
  );
  const [note, setNote] = useState(wish?.note ?? preset?.note ?? '');
  const [customCategory, setCustomCategory] = useState(wish?.customCategory ?? '');
  const [targetDate, setTargetDate] = useState(wish?.targetDate ?? '');
  const existingImageId = wish?.imageId ?? null;
  const [removeImage, setRemoveImage] = useState(false);
  const [newFile, setNewFile] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (newFile) URL.revokeObjectURL(newFile.url);
    };
    // 只在卸载时清理当时的预览地址；替换时手动 revoke。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('只能添加图片文件');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('单张图片不能超过 20 MB');
      return;
    }
    if (newFile) URL.revokeObjectURL(newFile.url);
    setNewFile({ file, url: URL.createObjectURL(file) });
    setRemoveImage(false);
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const save = async () => {
    setError('');
    setBusy(true);
    try {
      const payload = {
        title,
        category,
        note,
        targetDate: targetDate || null,
        imageFile: newFile?.file ?? null,
        removeImage,
        linkedFavoriteId: wish?.linkedFavoriteId ?? preset?.linkedFavoriteId ?? null,
        customCategory: category === 'other' ? customCategory : null,
      };
      if (wish) {
        await service.updateWish(wish.id, payload);
        toast('心愿已更新');
      } else {
        await service.addWish(payload);
        toast('已加入心愿清单');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const removeWish = async () => {
    if (!wish) return;
    setBusy(true);
    try {
      await service.deleteWish(wish.id);
      toast('心愿已删除');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={wish ? '编辑心愿' : '添加心愿'}
      onClose={onClose}
      footer={
        confirmDelete ? (
          <div className="v3-confirm-row">
            <span>删除这个心愿？</span>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
              再想想
            </button>
            <button type="button" className="btn btn-sm v3-danger-btn" disabled={busy} onClick={() => void removeWish()}>
              确认删除
            </button>
          </div>
        ) : (
          <div className="v3-modal-actions">
            {wish && (
              <button type="button" className="v3-text-danger" onClick={() => setConfirmDelete(true)}>
                删除
              </button>
            )}
            <span className="v3-grow" />
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              {busy ? '保存中…' : '保存'}
            </button>
          </div>
        )
      }
    >
      <div className="v3-form">
        <label className="field">
          <span>心愿名称</span>
          <input
            type="text"
            maxLength={60}
            value={title}
            placeholder="比如：去海边看一次日出"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <div className="v3-form-row">
          <label className="field">
            <span>分类</span>
            <select value={category} onChange={(event) => setCategory(event.target.value as WishCategory)}>
              {WISH_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>目标日期（可选）</span>
            <input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
          </label>
        </div>
        {category === 'other' && (
          <label className="field">
            <span>自定义分类名称（可选）</span>
            <input
              type="text"
              maxLength={20}
              value={customCategory}
              placeholder="比如：想养成的习惯"
              onChange={(event) => setCustomCategory(event.target.value)}
            />
          </label>
        )}
        <label className="field">
          <span>备注（可选）</span>
          <textarea
            rows={3}
            maxLength={300}
            value={note}
            placeholder="想和谁一起去、为什么想完成它…"
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <div className="field">
          <span>配图（可选）</span>
          <div className="v3-photo-grid">
            {(newFile || (existingImageId && !removeImage)) && (
              <div className="v3-edit-photo">
                {newFile ? (
                  <img src={newFile.url} alt="心愿配图预览" />
                ) : (
                  <PhotoThumb id={existingImageId} alt="心愿配图" />
                )}
                <button
                  type="button"
                  className="v3-edit-photo-x"
                  aria-label="移除配图"
                  onClick={() => {
                    if (newFile) {
                      URL.revokeObjectURL(newFile.url);
                      setNewFile(null);
                    } else {
                      setRemoveImage(true);
                    }
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <button type="button" className="v3-add-photo" onClick={() => fileRef.current?.click()}>
              <span aria-hidden="true">＋</span>
              <small>选择图片</small>
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => chooseFile(event.target.files?.[0])}
          />
        </div>
        {error && (
          <p className="v3-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// —— 内容详情 ——
export function ContentDetail({
  content,
  snapshot,
  favoriteId,
  onClose,
}: {
  content: LifestyleContent | null;
  snapshot?: ContentSnapshotLike;
  favoriteId?: string;
  onClose: () => void;
}) {
  const { service, state, toast, openWish, openListPicker } = useLifeApp();
  const title = content?.title ?? snapshot?.title ?? '';
  const summary = content?.summary ?? snapshot?.summary ?? '';
  const body = content?.body ?? snapshot?.body ?? summary;
  const categoryId = content?.category ?? snapshot?.category;
  const cat = categoryId ? CATEGORY_MAP[categoryId] : null;
  const tags = content?.tags ?? snapshot?.tags ?? [];
  const sourceName = content?.source.name ?? snapshot?.sourceName ?? '生活手帐编辑部';
  const sourceUrl = content?.source.url ?? snapshot?.sourceUrl;
  const updatedAt = content?.source.updatedAt ?? snapshot?.updatedAt;
  const cover = content?.cover ?? snapshot?.cover ?? (categoryId ? `covers/${categoryId}.svg` : 'covers/style.svg');
  const favKey = content ? `content:${content.id}` : favoriteId ?? '';
  const favorited = state.favorites.some((f) => f.id === favKey);
  const pool = service.contentPool();
  const related = useMemo(() => (content ? relatedContents(pool, content, 4) : []), [content, pool]);
  const paragraphs = body.split(/\n{1,}/).map((p) => p.trim()).filter(Boolean);

  useEffect(() => {
    if (!content) return;
    void service.markViewed(content.id).catch(() => undefined);
  }, [content, service]);

  const toggleFav = async () => {
    try {
      if (content) {
        const added = await service.toggleContentFavorite(content);
        toast(added ? '已收藏，可在「生活 · 我的收藏」查看' : '已取消收藏');
      } else if (favoriteId) {
        await service.removeFavorite(favoriteId);
        toast('已取消收藏');
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败');
    }
  };

  return (
    <Modal title="灵感详情" onClose={onClose} wide>
      <article
        className="v3-detail"
        style={
          cat
            ? { ['--cat-accent' as string]: cat.accent, ['--cat-soft' as string]: cat.soft }
            : undefined
        }
      >
        <div className="v3-detail-hero">
          <img src={assetUrl(cover)} alt="" />
          <div className="v3-detail-hero-meta">
            {cat && <span className="v3-cat-badge">{cat.name}</span>}
            <span className="v3-detail-source">
              {content?.source.kind === 'network' ? '网络精选' : content ? '内置精选' : '收藏快照'}
            </span>
          </div>
        </div>

        <h1 className="v3-detail-title">{title}</h1>
        <p className="v3-detail-summary">{summary}</p>

        <div className="v3-detail-actions">
          <button type="button" className={`btn${favorited ? ' btn-primary' : ''}`} onClick={() => void toggleFav()}>
            {favorited ? '★ 已收藏' : '☆ 收藏'}
          </button>
          {content && (
            <button
              type="button"
              className="btn"
              onClick={() => openListPicker({ title: content.title, summary: content.summary })}
            >
              ＋ 加入生活清单
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() =>
              openWish(undefined, {
                title: title.slice(0, 40),
                note: summary.slice(0, 120),
                linkedFavoriteId: favorited && favKey ? favKey : null,
              })
            }
          >
            ♡ 加入心愿
          </button>
        </div>

        {!content && (
          <p className="v3-notice">
            这条网络内容已超出缓存有效期，以下为收藏时保存的完整快照，仍可继续查看。
          </p>
        )}

        <div className="v3-detail-body">
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>

        {tags.length > 0 && (
          <div className="v3-detail-tags">
            {tags.map((tag) => (
              <span key={tag} className="v3-mini-tag">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="v3-source-box">
          <div>
            <strong>来源：{sourceName}</strong>
            {updatedAt && <span>更新于 {formatDateTime(updatedAt)}</span>}
            {content?.source.fetchedAt && content.source.kind === 'network' && (
              <span>获取于 {formatDateTime(content.source.fetchedAt)}</span>
            )}
          </div>
          {sourceUrl && (
            <a href={sourceUrl} target="_blank" rel="noreferrer">
              查看原始来源 ↗
            </a>
          )}
        </div>

        {related.length > 0 && (
          <section className="v3-related">
            <h3>你可能也会喜欢</h3>
            <div className="v3-related-list">
              {related.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="v3-related-item"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('v3-open-content', { detail: item.id }),
                    )
                  }
                >
                  <img src={assetUrl(item.cover)} alt="" />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{CATEGORY_MAP[item.category].short} · {item.summary.slice(0, 28)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </article>
    </Modal>
  );
}

export interface ContentSnapshotLike {
  title: string;
  summary: string;
  body: string;
  category?: LifestyleContent['category'];
  cover?: string;
  tags: string[];
  sourceName: string;
  sourceUrl?: string;
  updatedAt?: string;
}

// —— 从灵感创建/加入生活清单 ——
export function ListPickerModal({ seed, onClose }: { seed: ListPickerSeed; onClose: () => void }) {
  const { service, state, toast } = useLifeApp();
  const [mode, setMode] = useState<'existing' | 'new'>(state.lists.length ? 'existing' : 'new');
  const [listId, setListId] = useState(state.lists[0]?.id ?? '');
  const [name, setName] = useState(seed.title.slice(0, 40));
  const [category, setCategory] = useState<ListCategory>('custom');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const addExisting = async () => {
    const list = state.lists.find((l) => l.id === listId);
    if (!list) {
      setError('先选择或新建一个清单');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await service.addListItem(list.id, seed.title);
      toast(`已加入清单「${list.name}」`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '加入失败');
    } finally {
      setBusy(false);
    }
  };

  const createNew = async () => {
    setBusy(true);
    setError('');
    try {
      const list = await service.addList(name, category, [seed.title]);
      toast(`已创建清单「${list.name}」`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="加入生活清单"
      onClose={onClose}
      footer={
        <div className="v3-modal-actions">
          <span className="v3-grow" />
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void (mode === 'existing' ? addExisting() : createNew())}
          >
            {busy ? '处理中…' : mode === 'existing' ? '加入所选清单' : '创建清单并加入'}
          </button>
        </div>
      }
    >
      <div className="v3-form">
        <div className="v3-seed-box">
          <small>要加入的内容</small>
          <strong>{seed.title}</strong>
        </div>
        <div className="segmented">
          <button type="button" className={mode === 'existing' ? 'on' : ''} onClick={() => setMode('existing')}>
            加入已有清单
          </button>
          <button type="button" className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>
            新建清单
          </button>
        </div>
        {mode === 'existing' ? (
          state.lists.length ? (
            <label className="field">
              <span>选择清单</span>
              <select value={listId} onChange={(event) => setListId(event.target.value)}>
                {state.lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}（{state.listItems.filter((i) => i.listId === list.id).length} 项）
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="v3-notice">还没有生活清单，切到「新建清单」创建一个吧。</p>
          )
        ) : (
          <>
            <label className="field">
              <span>清单名称</span>
              <input type="text" maxLength={50} value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="field">
              <span>清单分类</span>
              <select value={category} onChange={(event) => setCategory(event.target.value as ListCategory)}>
                {LIST_CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {error && (
          <p className="v3-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// —— 全局快捷记录 ——
export function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const { service, state, toast, openMoment, openWish } = useLifeApp();
  const [mode, setMode] = useState<'menu' | 'todo' | 'save'>('menu');
  const [todoText, setTodoText] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const pool = service.contentPool();
  const picks = useMemo(() => searchContent(pool, query).slice(0, 10), [pool, query]);

  const addTodo = async () => {
    if (!todoText.trim()) return;
    setBusy(true);
    try {
      await service.addTodo({ title: todoText.trim(), date: todayKey() });
      toast('已添加到今天的待办');
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : '添加失败');
    } finally {
      setBusy(false);
    }
  };

  const saveInspiration = async (content: LifestyleContent) => {
    try {
      const added = await service.toggleContentFavorite(content);
      toast(added ? '已收藏到「我的收藏」' : '已取消收藏');
    } catch (err) {
      toast(err instanceof Error ? err.message : '收藏失败');
    }
  };

  return (
    <Modal title={mode === 'menu' ? '快捷记录' : mode === 'todo' ? '添加待办' : '收藏灵感'} onClose={onClose}>
      {mode === 'menu' && (
        <div className="v3-quick-grid">
          <button type="button" className="v3-quick-item" onClick={() => openMoment()}>
            <span className="v3-quick-ico">◐</span>
            <strong>记录生活</strong>
            <small>发张照片或写一句话</small>
          </button>
          <button type="button" className="v3-quick-item" onClick={() => setMode('todo')}>
            <span className="v3-quick-ico">✎</span>
            <strong>添加待办</strong>
            <small>放到今天的工作台</small>
          </button>
          <button type="button" className="v3-quick-item" onClick={() => setMode('save')}>
            <span className="v3-quick-ico">☆</span>
            <strong>收藏或保存灵感</strong>
            <small>快速收进我的收藏</small>
          </button>
          <button type="button" className="v3-quick-item" onClick={() => openWish()}>
            <span className="v3-quick-ico">♡</span>
            <strong>添加心愿</strong>
            <small>记下未来想完成的事</small>
          </button>
        </div>
      )}

      {mode === 'todo' && (
        <div className="v3-form">
          <label className="field">
            <span>今天要做的待办</span>
            <input
              type="text"
              maxLength={80}
              value={todoText}
              placeholder="比如：下班后去公园走一圈"
              onChange={(event) => setTodoText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && todoText.trim()) void addTodo();
              }}
            />
          </label>
          <div className="v3-modal-actions">
            <button type="button" className="btn" onClick={() => setMode('menu')}>
              返回
            </button>
            <span className="v3-grow" />
            <button type="button" className="btn btn-primary" disabled={busy || !todoText.trim()} onClick={() => void addTodo()}>
              添加
            </button>
          </div>
        </div>
      )}

      {mode === 'save' && (
        <div className="v3-quick-save">
          <label className="field">
            <span>搜索灵感</span>
            <input
              type="search"
              value={query}
              placeholder="搜标题、标签或分类…"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="v3-quick-save-list">
            {picks.map((item) => {
              const fav = state.favorites.some((f) => f.id === `content:${item.id}`);
              return (
                <div key={item.id} className="v3-quick-save-row">
                  <div>
                    <strong>{item.title}</strong>
                    <small>{CATEGORY_MAP[item.category].short} · {item.summary.slice(0, 30)}</small>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm${fav ? '' : ' btn-primary'}`}
                    onClick={() => void saveInspiration(item)}
                  >
                    {fav ? '已收藏' : '收藏'}
                  </button>
                </div>
              );
            })}
            {!picks.length && <p className="v3-empty-hint">没有找到相关内容，换个关键词试试。</p>}
          </div>
          <div className="v3-modal-actions">
            <button type="button" className="btn" onClick={() => setMode('menu')}>
              返回
            </button>
            <span className="v3-grow" />
            <button type="button" className="btn btn-primary" onClick={onClose}>
              完成
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export { formatWishMeta, wishCategoryLabel };

export function useContentFavorited(contentId: string): boolean {
  const { state } = useLifeApp();
  return state.favorites.some((f) => f.id === `content:${contentId}`);
}

export function WishImage({ wishId }: { wishId: string | null }) {
  const url = useStoredImage(wishId);
  if (!url) return null;
  return <img className="v3-wish-img" src={url} alt="心愿配图" loading="lazy" />;
}

export function ContentHeroImage({ content }: { content: LifestyleContent }) {
  return <img className="v3-detail-hero-img" src={assetUrl(content.cover)} alt="" />;
}