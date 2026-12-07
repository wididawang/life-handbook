/**
 * 「提个意见」：把用户写的想法送到作者手上。
 *
 * 接收端是外部表单服务（Formspree 之类），地址由作者填。
 * 填了就直接 POST；没填或者发不出去，就退回「复制内容」，让用户自己贴给作者——
 * 不能让一条写好的意见因为网络或配置问题凭空消失。
 */
import { APP_VERSION } from './version';
import { IS_NATIVE } from './native';

/** 作者的表单地址（Formspree）。留空时界面会走「复制内容」。 */
export const FEEDBACK_ENDPOINT = 'https://formspree.io/f/mvkrojdd';

export type FeedbackResult = 'sent' | 'offline' | 'nocked';

export function feedbackReady(): boolean {
  return FEEDBACK_ENDPOINT.trim().length > 0;
}

export function buildFeedbackText(idea: string): string {
  return [
    idea.trim(),
    '',
    `—— 来自生活手帐 v${APP_VERSION}（${IS_NATIVE ? 'Android App' : '网页版'}）`,
  ].join('\n');
}

export async function submitFeedback(idea: string): Promise<FeedbackResult> {
  const text = idea.trim();
  if (!text) return 'nocked';
  if (!feedbackReady()) return 'nocked';

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 12000);
  try {
    const response = await fetch(FEEDBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        message: text,
        version: APP_VERSION,
        platform: IS_NATIVE ? 'android' : 'web',
        at: new Date().toISOString(),
      }),
      signal: controller?.signal,
    });
    if (!response.ok) return 'offline';
    return 'sent';
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timer);
  }
}
