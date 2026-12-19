// 版本号单一来源校验：src/core/version.ts 是唯一来源，另两处必须与它一致（改错任何一处 npm test 先红）。
import { describe, expect, it } from 'vitest';
import gradleRaw from '../../android/app/build.gradle?raw';
import lastRaw from '../../docs/last-version.json?raw';
import pkgRaw from '../../package.json?raw';
import { APP_BUILD, APP_VERSION } from './version';

describe('version single source', () => {
  it('version.ts 的 APP_VERSION 与 package.json、build.gradle versionName 一致', () => {
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    const gradleName = /versionName\s+"([^"]+)"/.exec(gradleRaw)?.[1];
    expect(pkg.version).toBe(APP_VERSION);
    expect(gradleName).toBe(APP_VERSION);
  });

  it('versionCode 是正整数、APP_BUILD 是 YYYY-MM-DD', () => {
    const gradleCode = Number(/versionCode\s+(\d+)/.exec(gradleRaw)?.[1]);
    expect(Number.isInteger(gradleCode) && gradleCode > 0).toBe(true);
    expect(APP_BUILD).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  // docs/last-version.json 记最近一次已发布的版本与 versionCode（发版后更新）。
  // 同版本号时 versionCode 必须与已发布的一致；升了版本号则 versionCode 必须更大，否则装了旧版的人收不到更新。
  it('versionCode 与上次发布的版本对得上：同版本相等，升版本必须递增', () => {
    const last = JSON.parse(lastRaw) as { version?: string; versionCode?: number };
    const gradleCode = Number(/versionCode\s+(\d+)/.exec(gradleRaw)?.[1]);
    expect(last.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Number.isInteger(last.versionCode) && (last.versionCode as number) > 0).toBe(true);
    if (last.version === APP_VERSION) {
      expect(gradleCode).toBe(last.versionCode);
    } else {
      expect(gradleCode).toBeGreaterThan(last.versionCode as number);
    }
  });
});