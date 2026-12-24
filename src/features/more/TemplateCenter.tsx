// 模板中心：按生活场景给现成做法，并可保存自己的模板。
import { useMemo, useState } from 'react';
import { addOsTask, addUserTemplate, deleteUserTemplate } from '../../core/lifeos';
import { LIFE_TEMPLATES, TEMPLATE_PACKS, packTitle, templatesByPack } from '../../data/templates';
import { useLifeOs } from '../../core/useLifeOs';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import './tools.css';

export default function TemplateCenter() {
  const { os, update } = useLifeOs();
  const [pack, setPack] = useState('basic');
  const [openId, setOpenId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const { items: notices, say: setNotice } = useFlash(2400);

  const list = useMemo(() => templatesByPack(pack), [pack]);

  const applyTemplate = (id: string): void => {
    const tpl = LIFE_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    update((prev) =>
      addOsTask(prev, {
        title: tpl.taskTitle,
        notes: `步骤：\n${tpl.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n最低线：${tpl.minimum}`,
        estimateMin: tpl.minutes,
        status: 'inbox',
      }),
    );
    setNotice(`已把「${tpl.title}」放进收件箱`);
  };

  const saveOwn = (): void => {
    if (!title.trim() || !body.trim()) return;
    update((prev) => addUserTemplate(prev, { title, scene: '我的模板', body }));
    setTitle('');
    setBody('');
    setNotice('模板已保存');
  };

  return (
    <section className="card" id="sec-templates" aria-label="模板中心">
      <div className="section-head">
        <div>
          <h3>模板中心</h3>
          <p className="hint">不用先想怎么做，挑一个顺手的开始；用不上的直接忽略。</p>
        </div>
      </div>

      <div className="os-tabs" aria-label="模板场景">
        {TEMPLATE_PACKS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={pack === p.id ? 'on' : ''}
            aria-pressed={pack === p.id}
            onClick={() => setPack(p.id)}
          >
            {p.title}
          </button>
        ))}
      </div>
      <p className="hint template-who">{TEMPLATE_PACKS.find((p) => p.id === pack)?.desc}</p>

      <ul className="template-list">
        {list.map((tpl) => {
          const open = openId === tpl.id;
          return (
            <li key={tpl.id} className="template-item">
              <div className="template-top">
                <button
                  type="button"
                  className="template-title-btn"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : tpl.id)}
                >
                  <span>{tpl.title}</span>
                  <span className="hint">
                    {tpl.scene} · {tpl.minutes} 分钟 · {packTitle(tpl.pack)}
                  </span>
                </button>
                <button type="button" className="btn btn-sm" onClick={() => applyTemplate(tpl.id)}>
                  用这个
                </button>
              </div>
              {open && (
                <div className="template-body">
                  <ol>
                    {tpl.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  <p className="hint">最低线：{tpl.minimum}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <details className="template-own">
        <summary>我的模板（{os.templates.length}）</summary>
        {os.templates.length > 0 && (
          <ul className="template-list">
            {os.templates.map((t) => (
              <li key={t.id} className="template-item">
                <div className="template-top">
                  <div className="template-title-btn">
                    <span>{t.title}</span>
                    <span className="hint">{t.scene}</span>
                  </div>
                  <div className="os-row">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        update((prev) =>
                          addOsTask(prev, { title: t.title, notes: t.body, status: 'inbox' }),
                        );
                        setNotice(`已把「${t.title}」放进收件箱`);
                      }}
                    >
                      用这个
                    </button>
                    <button
                      type="button"
                      className="os-icon-btn danger"
                      aria-label={`删除模板：${t.title}`}
                      onClick={() => update((prev) => deleteUserTemplate(prev, t.id))}
                    >
                      删
                    </button>
                  </div>
                </div>
                <p className="hint template-own-body">{t.body}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="template-create">
          <label className="os-field">
            <span>模板名字</span>
            <input
              maxLength={80}
              value={title}
              placeholder="例如：我的周日整理"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="os-field">
            <span>内容（会放进任务备注）</span>
            <textarea
              rows={3}
              maxLength={2000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!title.trim() || !body.trim()}
            onClick={saveOwn}
          >
            保存为模板
          </button>
        </div>
      </details>
      <Toast items={notices} />
    </section>
  );
}
