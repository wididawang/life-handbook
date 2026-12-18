// 模块中心：功能按需开，默认只保留核心；关闭后数据仍留在本机，随时可再开。
import { OPTIONAL_MODULES, setModuleEnabled, type OptionalModuleId } from '../../core/lifeos';
import { useLifeOs } from '../../core/useLifeOs';
import './tools.css';

export default function ModuleCenter() {
  const { os, update } = useLifeOs();
  const onCount = OPTIONAL_MODULES.filter((m) => os.modules[m.id]).length;

  return (
    <section className="card" id="sec-modules" aria-label="模块中心">
      <div className="section-head">
        <div>
          <h3>模块中心</h3>
          <p className="hint">默认只开核心功能。需要哪个开哪个；关掉不删数据，随时能再开。</p>
        </div>
        <span className="os-pill">{onCount} / {OPTIONAL_MODULES.length} 已开启</span>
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
  );
}