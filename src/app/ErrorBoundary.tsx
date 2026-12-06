import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 兜底：某一页渲染时抛错，整个应用会白屏（开机骨架也被 React 撤掉了）。
 * 这里换成一句人话和「刷新试试」，至少知道发生了什么、能自己恢复。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  componentDidCatch(error: Error): void {
    console.error(error);
    this.setState({ error });
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="banner banner-warn" role="alert">
        这一页出了点问题，刷新一下通常就好了。
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => window.location.reload()}
        >
          刷新试试
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
