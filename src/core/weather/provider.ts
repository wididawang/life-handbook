// 天气 Provider 通用接口与 JSON 请求封装：超时、取消、有限重试，不依赖任何第三方库。
import type { WeatherErrorCode, WeatherErrorInfo, WeatherPlace, WeatherSnapshot } from './types';

export class WeatherRequestError extends Error {
  readonly code: WeatherErrorCode;
  readonly status?: number;

  constructor(code: WeatherErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'WeatherRequestError';
    this.code = code;
    this.status = status;
  }
}

export function isWeatherRequestError(error: unknown): error is WeatherRequestError {
  return error instanceof WeatherRequestError;
}

export function toWeatherErrorInfo(error: unknown): WeatherErrorInfo {
  if (error instanceof WeatherRequestError) {
    return error.status === undefined
      ? { code: error.code, message: error.message }
      : { code: error.code, message: error.message, status: error.status };
  }
  return {
    code: 'network',
    message: error instanceof Error ? error.message : '天气请求失败',
  };
}

export interface WeatherProvider {
  readonly id: string;
  readonly name: string;
  fetch(place: WeatherPlace, signal: AbortSignal): Promise<WeatherSnapshot>;
}

export interface JsonRequestOptions {
  fetchImpl: typeof fetch;
  timeoutMs: number;
  retries: number;
  retryDelayMs: number;
}

function delayWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new WeatherRequestError('aborted', '天气请求已取消'));
      return;
    }
    const onAbort = (): void => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      reject(new WeatherRequestError('aborted', '天气请求已取消'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchJsonAttempt(
  url: string,
  options: JsonRequestOptions,
  externalSignal: AbortSignal,
): Promise<unknown> {
  if (externalSignal.aborted) throw new WeatherRequestError('aborted', '天气请求已取消');

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = (): void => controller.abort();
  externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(1, options.timeoutMs));

  try {
    const response = await options.fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new WeatherRequestError('http', `天气服务返回 ${response.status}`, response.status);
    }
    try {
      return (await response.json()) as unknown;
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new WeatherRequestError('invalid-response', '天气数据不是有效 JSON');
    }
  } catch (error) {
    if (error instanceof WeatherRequestError) throw error;
    if (externalSignal.aborted) throw new WeatherRequestError('aborted', '天气请求已取消');
    if (timedOut) throw new WeatherRequestError('timeout', '天气请求超时');
    throw new WeatherRequestError('network', error instanceof Error ? error.message : '天气网络请求失败');
  } finally {
    clearTimeout(timer);
    externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

function isRetryable(error: WeatherRequestError): boolean {
  if (error.code === 'network' || error.code === 'timeout') return true;
  if (error.code === 'http') return error.status === 429 || (error.status !== undefined && error.status >= 500);
  return false;
}

/** JSON GET：单次超时 + 有限重试；外部取消立即终止且不重试。 */
export async function fetchJsonWithTimeoutRetry(
  url: string,
  options: JsonRequestOptions,
  signal: AbortSignal = new AbortController().signal,
): Promise<unknown> {
  const retries = Math.max(0, Math.floor(options.retries));
  let lastError: WeatherRequestError | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetchJsonAttempt(url, options, signal);
    } catch (error) {
      const weatherError = isWeatherRequestError(error)
        ? error
        : new WeatherRequestError('network', error instanceof Error ? error.message : '天气网络请求失败');
      lastError = weatherError;
      if (weatherError.code === 'aborted' || !isRetryable(weatherError) || attempt >= retries) {
        throw weatherError;
      }
      await delayWithAbort(options.retryDelayMs, signal);
    }
  }
  throw lastError ?? new WeatherRequestError('network', '天气网络请求失败');
}