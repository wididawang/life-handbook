export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastItem {
  id: number;
  text: string;
  action?: ToastAction | null;
}

/** 页底的一摞提示；带「撤销」的，删掉的东西几秒内还能拿回来。最多同时两条。 */
export function Toast({ items }: { items: ToastItem[] }) {
  if (!items.length) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <div className="toast" key={item.id}>
          <span>{item.text}</span>
          {item.action && (
            <button type="button" className="toast-action" onClick={item.action.run}>
              {item.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export default Toast;
