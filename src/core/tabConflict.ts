// 两标签冲突的纯判断：有未落盘改动时，默认保留本地，远程只存快照供用户选择。
export interface RemoteInput {
  pending: boolean;
  localRaw: string | null;
  remoteRaw: string | null;
}

export type RemoteDecision = 'adopt' | 'keep-local' | 'clear';

export function resolveRemote(input: RemoteInput): RemoteDecision {
  if (input.remoteRaw == null) return 'clear';
  if (!input.pending) return 'adopt';
  if (input.localRaw != null && input.localRaw === input.remoteRaw) return 'adopt';
  return 'keep-local';
}
