// 独立天气控制器：管理请求生命周期、30 分钟缓存有效期、并发去重、取消与城市切换竞态。
// 阶段 B：通过可注入 WeatherCacheStore 读写 IndexedDB meta 缓存（不直接依赖数据库实现）。
import { parseWeatherSnapshot } from './cache';
import { isValidWeatherPlace } from './cities';
import { toWeatherErrorInfo, type WeatherProvider } from './provider';
import {
  WEATHER_CACHE_TTL_MS,
  type WeatherErrorInfo,
  type WeatherPlace,
  type WeatherSnapshot,
  type WeatherState,
} from './types';

export interface WeatherCacheStore {
  load(): Promise<WeatherSnapshot | null>;
  save(snapshot: WeatherSnapshot): Promise<void>;
}

const IDLE_STATE: WeatherState = {
  status: 'idle',
  place: null,
  snapshot: null,
  error: null,
  refreshing: false,
};

export function isWeatherSnapshotStale(
  snapshot: WeatherSnapshot | null,
  nowMs: number,
  ttlMs: number = WEATHER_CACHE_TTL_MS,
): boolean {
  if (!snapshot) return true;
  const fetchedAt = Date.parse(snapshot.fetchedAt);
  if (!Number.isFinite(fetchedAt)) return true;
  return nowMs - fetchedAt >= ttlMs;
}

interface ActiveRequest {
  placeId: string;
  controller: AbortController;
  promise: Promise<void>;
}

export class WeatherController {
  private state: WeatherState = IDLE_STATE;
  private listeners = new Set<(state: WeatherState) => void>();
  private active: ActiveRequest | null = null;
  private sequence = 0;

  constructor(
    private readonly provider: WeatherProvider,
    private readonly now: () => number = () => Date.now(),
    private readonly ttlMs: number = WEATHER_CACHE_TTL_MS,
    private readonly cache?: WeatherCacheStore,
  ) {}

  getState(): WeatherState {
    return this.state;
  }

  subscribe(listener: (state: WeatherState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(next: WeatherState): void {
    this.state = next;
    for (const listener of this.listeners) listener(next);
  }

  private cancelActive(): void {
    this.sequence += 1;
    if (this.active) {
      this.active.controller.abort();
      this.active = null;
    }
  }

  isStale(snapshot: WeatherSnapshot | null = this.state.snapshot): boolean {
    return isWeatherSnapshotStale(snapshot, this.now(), this.ttlMs);
  }

  private async loadCachedSnapshot(place: WeatherPlace): Promise<WeatherSnapshot | null> {
    if (!this.cache) return null;
    try {
      const cached = await this.cache.load();
      if (!cached) return null;
      const valid = parseWeatherSnapshot(cached);
      if (!valid) return null;
      if (valid.placeId !== place.cityId || valid.timezone !== place.timezone) return null;
      return valid;
    } catch {
      return null;
    }
  }

  /** 选择/切换城市：不同城市立即清空旧快照；优先读取匹配城市缓存，过期则后台刷新。 */
  async selectPlace(place: WeatherPlace | null): Promise<void> {
    if (!place) {
      this.cancelActive();
      this.setState({ ...IDLE_STATE });
      return;
    }
    if (!isValidWeatherPlace(place)) {
      this.cancelActive();
      this.setState({
        status: 'error',
        place,
        snapshot: null,
        error: { code: 'invalid-input', message: '天气城市信息无效' },
        refreshing: false,
      });
      return;
    }
    const samePlace = this.state.place?.cityId === place.cityId;
    if (samePlace) {
      const snapshot = this.state.snapshot;
      if (snapshot && snapshot.placeId === place.cityId && !this.isStale(snapshot)) return;
      if (snapshot) {
        await this.fetchPlace(place);
        return;
      }
    }
    if (!samePlace) this.cancelActive();
    if (this.cache) {
      if (
        this.state.status !== 'loading' ||
        this.state.place?.cityId !== place.cityId ||
        this.state.snapshot !== null
      ) {
        this.setState({ status: 'loading', place, snapshot: null, error: null, refreshing: false });
      }
      const sequence = this.sequence;
      const cached = await this.loadCachedSnapshot(place);
      if (sequence !== this.sequence || this.state.place?.cityId !== place.cityId) return;
      if (cached) {
        if (!this.isStale(cached)) {
          this.setState({
            status: 'ready',
            place,
            snapshot: cached,
            error: null,
            refreshing: false,
          });
          return;
        }
        this.setState({ status: 'ready', place, snapshot: cached, error: null, refreshing: true });
        await this.fetchPlace(place);
        return;
      }
    }
    await this.fetchPlace(place);
  }

  /**
   * 页面重新进入（visibilitychange/focus）与网络恢复（online）时调用（3.2）：
   * 未选城市、无快照但已在加载、或快照仍在 30 分钟缓存内时都不发请求。
   */
  async refreshIfStale(): Promise<void> {
    const place = this.state.place;
    if (!place) return;
    if (this.state.status === 'loading') return;
    if (this.state.snapshot && !this.isStale(this.state.snapshot)) return;
    await this.fetchPlace(place);
  }

  /** 手动刷新/后台刷新：同一城市已有进行中请求时复用，不重复并发。 */
  async refresh(): Promise<void> {
    const place = this.state.place;
    if (!place) return;
    await this.fetchPlace(place);
  }

  private fetchPlace(place: WeatherPlace): Promise<void> {
    if (this.active && this.active.placeId === place.cityId) return this.active.promise;
    this.cancelActive();
    const sequence = ++this.sequence;
    const controller = new AbortController();
    const existing =
      this.state.snapshot && this.state.snapshot.placeId === place.cityId
        ? this.state.snapshot
        : null;
    if (existing) {
      if (
        this.state.status !== 'ready' ||
        this.state.place?.cityId !== place.cityId ||
        this.state.snapshot !== existing ||
        !this.state.refreshing ||
        this.state.error !== null
      ) {
        this.setState({
          status: 'ready',
          place,
          snapshot: existing,
          error: null,
          refreshing: true,
        });
      }
    } else if (
      this.state.status !== 'loading' ||
      this.state.place?.cityId !== place.cityId ||
      this.state.snapshot !== null ||
      this.state.error !== null
    ) {
      this.setState({ status: 'loading', place, snapshot: null, error: null, refreshing: false });
    }

    const promise = (async () => {
      try {
        const snapshot = await this.provider.fetch(place, controller.signal);
        if (sequence !== this.sequence || controller.signal.aborted) return;
        if (this.cache) {
          try {
            await this.cache.save(snapshot);
          } catch {
            // 缓存写入失败不影响本次实时天气展示。
          }
        }
        if (sequence !== this.sequence || controller.signal.aborted) return;
        if (this.active?.controller === controller) this.active = null;
        this.setState({ status: 'ready', place, snapshot, error: null, refreshing: false });
      } catch (error) {
        if (sequence !== this.sequence || controller.signal.aborted) return;
        if (this.active?.controller === controller) this.active = null;
        const info: WeatherErrorInfo = toWeatherErrorInfo(error);
        const fallback =
          this.state.snapshot && this.state.snapshot.placeId === place.cityId
            ? this.state.snapshot
            : null;
        if (fallback) {
          this.setState({
            status: 'ready',
            place,
            snapshot: fallback,
            error: info,
            refreshing: false,
          });
        } else {
          this.setState({ status: 'error', place, snapshot: null, error: info, refreshing: false });
        }
      }
    })();

    this.active = { placeId: place.cityId, controller, promise };
    return promise;
  }

  /** 取消当前请求（保留已有快照）；加载中取消则回到 idle。 */
  cancel(): void {
    this.cancelActive();
    if (this.state.status === 'loading') {
      this.setState({ ...this.state, status: 'idle', refreshing: false });
    } else if (this.state.refreshing) {
      this.setState({ ...this.state, refreshing: false });
    }
  }

  dispose(): void {
    this.cancelActive();
    this.listeners.clear();
  }
}