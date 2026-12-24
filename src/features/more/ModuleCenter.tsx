// 模块中心：先选一个接近你的使用模式，再按需开关；关闭后数据仍留在本机，随时可再开。
import { useState } from 'react';
import {
  applyRolePreset,
  OPTIONAL_MODULES,
  ROLE_PRESETS,
  setModuleEnabled,
  type OptionalModuleId,
  type RoleId,
} from '../../core/lifeos';
import { useLifeOs } from '../../core/useLifeOs';
import './tools.css';

export default function ModuleCenter() {
  const { os, update } = useLifeOs();
  const [note, setNote] = useState('');
  const onCount = OPTIONAL_MODULES.filter((m) => os.modules[m.id]).length;

  const pickRole = (id: RoleId, title: string): void => {
    update((prev) => applyRolePreset(prev, id));
    setNote(`已按「${title}」配好，下面还能单独开关。`);
  };

  const openDiet = (): void => {
    window.dispatchEvent(new CustomEvent('lc-open-tab', { detail: 'diet' }));
  };

  return (
    <>
      <section className="card role-card" aria-label="使用模式">
        <div className="section-head">
          <div>
            <h3>先选一个最接近你的模式</h3>
            <p className="hint">自动配好常用模块和首页顺序，不写死，随时能改。</p>
          </div>
        </div>
        <div className="role-grid">
          {ROLE_PRESETS.map((role) => {
            const active = os.role === role.id;
            return (
              <button
                key={role.id}
                type="button"
                className={`role-item${active ? ' on' : ''}`}
                aria-pressed={active}
                onClick={() => pickRole(role.id, role.title)}
              >
                <b>{role.title}</b>
                <span>{role.desc}</span>
              </button>
            );
          })}
        </div>
        {note && (
          <p className="hint role-note" role="status">
            {note}
          </p>
        )}
      </section>

      <section className="card" id="sec-modules" aria-label="模块中心">
        <div className="section-head">
          <div>
            <h3>功能模块</h3>
            <p className="hint">默认只开核心功能。需要哪个开哪个；关掉不删数据，随时能再开。</p>
          </div>
          <span className="os-pill">
            {onCount} / {OPTIONAL_MODULES.length} 已开启
          </span>
        </div>
        <ul className="module-list">
          {OPTIONAL_MODULES.map((m) => {
            const on = os.modules[m.id];
            const toggle = (id: OptionalModuleId): void => {
              update((prev) => setModuleEnabled(prev, id, !prev.modules[id]));
            };
            return (
              <li key={m.id} className="module-item">
                <div className="module-copy">
                  <p className="module-title">
                    {m.title}
                    {m.privacy && <span className="os-pill">敏感 · 默认关闭</span>}
                  </p>
                  <p className="hint">{m.desc}</p>
                  {m.id === 'diet' && on && (
                    <button type="button" className="btn btn-sm module-open" onClick={openDiet}>
                      打开饮食页
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${on ? '关闭' : '开启'}${m.title}`}
                  className={`module-switch${on ? ' on' : ''}`}
                  onClick={() => toggle(m.id)}
                >
                  <span aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hint module-note">
          任务、日历、目标、项目和习惯属于核心，不需要在这里开；敏感健康与消费数据不会上传。
        </p>
      </section>
    </>
  );
}
